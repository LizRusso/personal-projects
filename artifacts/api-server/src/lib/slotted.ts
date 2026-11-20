import { clerkClient, getAuth } from "@clerk/express";
import type { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { db, businessesTable, membersTable } from "@workspace/db";

export type Member = typeof membersTable.$inferSelect;

export type ClerkProfile = {
  userId: string;
  email: string;
  name: string;
};

export function currentUserId(req: Request): string | null {
  return getAuth(req).userId ?? null;
}

export function rejectUnauthenticated(
  req: Request,
  res: Response,
): string | null {
  const userId = currentUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in to continue." });
    return null;
  }
  return userId;
}

export async function getClerkProfile(userId: string): Promise<ClerkProfile> {
  const user = await clerkClient.users.getUser(userId);
  const email =
    user.primaryEmailAddress?.emailAddress ??
    user.emailAddresses[0]?.emailAddress ??
    "";
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(" ") ||
    email.split("@")[0] ||
    "ReMise teammate";

  return { userId, email: email.toLowerCase(), name };
}

export async function findMemberForUser(userId: string): Promise<Member | null> {
  const [member] = await db
    .select()
    .from(membersTable)
    .where(eq(membersTable.clerkUserId, userId))
    .limit(1);
  return member ?? null;
}

export async function requireMember(
  userId: string,
  res: Response,
  role?: "manager" | "employee",
): Promise<Member | null> {
  const member = await findMemberForUser(userId);
  if (!member) {
    res.status(403).json({ error: "Join or create a business to continue." });
    return null;
  }
  if (role && member.role !== role) {
    res.status(403).json({ error: "You do not have permission for this action." });
    return null;
  }
  return member;
}

export async function currentSession(userId: string) {
  const profile = await getClerkProfile(userId);
  const member = await findMemberForUser(userId);
  const [business] = member
    ? await db
        .select()
        .from(businessesTable)
        .where(
          and(
            eq(businessesTable.id, member.businessId),
          ),
        )
        .limit(1)
    : [];

  return {
    userId,
    email: profile.email,
    name: member?.name ?? profile.name,
    business: business
      ? { id: business.id, name: business.name, isDemo: business.isDemo }
      : null,
    role: member?.role === "manager" || member?.role === "employee" ? member.role : null,
  };
}

export function weekStartFor(value: string | Date): string {
  const date =
    value instanceof Date
      ? new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()))
      : new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid calendar date.");
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - mondayOffset);
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, count: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function timeRangeHours(startTime: string, endTime: string): number {
  const [startHours, startMinutes] = startTime.split(":").map(Number);
  const [endHours, endMinutes] = endTime.split(":").map(Number);
  let duration = endHours * 60 + endMinutes - (startHours * 60 + startMinutes);
  if (duration <= 0) duration += 24 * 60;
  return duration / 60;
}

export function shiftResponse(
  row: {
    id: number;
    memberId: number | null;
    date: string;
    startTime: string;
    endTime: string;
    position: string;
    note: string | null;
    published: boolean;
    isOpen: boolean;
    isUrgent: boolean;
    claimedAt: Date | null;
  },
  memberName: string | null,
) {
  return {
    id: row.id,
    memberId: row.memberId,
    memberName,
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    position: row.position,
    note: row.note,
    published: row.published,
    isOpen: row.isOpen,
    isUrgent: row.isUrgent,
    claimedAt: row.claimedAt?.toISOString() ?? null,
  };
}
