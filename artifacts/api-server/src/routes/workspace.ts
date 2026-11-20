import { and, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  AcceptTeamInviteBody,
  AcceptTeamInviteResponse,
  ClaimDemoWorkspaceResponse,
  CreateBusinessBody,
  CreateBusinessResponse,
  CreateTeamInviteBody,
  CreateTeamInviteResponse,
  GetCurrentUserResponse,
  ListTeamResponse,
  UpdateTeamMemberTitleBody,
  UpdateTeamMemberTitleParams,
  UpdateTeamMemberTitleResponse,
} from "@workspace/api-zod";
import {
  db,
  businessesTable,
  membersTable,
} from "@workspace/db";
import {
  currentSession,
  findMemberForUser,
  getClerkProfile,
  rejectUnauthenticated,
  requireMember,
} from "../lib/slotted";

const router: IRouter = Router();

function memberResponse(member: typeof membersTable.$inferSelect, includeRate = false) {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role === "manager" ? "manager" : "employee",
    jobTitle: member.role === "manager" ? "Management" : member.jobTitle,
    ...(includeRate ? { hourlyRate: member.hourlyRateCents === null ? null : member.hourlyRateCents / 100 } : {}),
    status: member.status === "invited" ? "invited" : "active",
  };
}

router.get("/me", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  res.json(GetCurrentUserResponse.parse(await currentSession(userId)));
});

router.post("/businesses", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;

  const body = CreateBusinessBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (await findMemberForUser(userId)) {
    res.status(409).json({ error: "You already belong to a business." });
    return;
  }

  const profile = await getClerkProfile(userId);
  if (!profile.email) {
    res.status(400).json({ error: "Your account needs a verified email address." });
    return;
  }

  await db.transaction(async (tx) => {
    const [business] = await tx
      .insert(businessesTable)
      .values({ name: body.data.name.trim() })
      .returning();
    await tx.insert(membersTable).values({
      businessId: business.id,
      clerkUserId: userId,
      name: profile.name,
      email: profile.email,
      role: "manager",
      jobTitle: "Management",
      status: "active",
    });
  });

  res.status(201).json(
    CreateBusinessResponse.parse(await currentSession(userId)),
  );
});

router.post("/demo/claim", async (req, res): Promise<void> => {
  if (process.env.NODE_ENV !== "development") {
    res.status(404).json({ error: "Demo workspace is available in Preview only." });
    return;
  }
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  if (await findMemberForUser(userId)) {
    res.status(409).json({ error: "You already belong to a business." });
    return;
  }

  const [demoBusiness] = await db
    .select()
    .from(businessesTable)
    .where(eq(businessesTable.isDemo, true))
    .limit(1);
  if (!demoBusiness) {
    res.status(503).json({ error: "Demo workspace is not ready yet." });
    return;
  }

  const [demoManager] = await db
    .select()
    .from(membersTable)
    .where(
      and(
        eq(membersTable.businessId, demoBusiness.id),
        eq(membersTable.role, "manager"),
      ),
    )
    .limit(1);
  if (!demoManager) {
    res.status(503).json({ error: "Demo manager is not available." });
    return;
  }
  if (demoManager.clerkUserId && demoManager.clerkUserId !== userId) {
    res.status(409).json({ error: "The demo manager is already connected to another account." });
    return;
  }

  const profile = await getClerkProfile(userId);
  await db
    .update(membersTable)
    .set({ clerkUserId: userId, name: profile.name, email: profile.email, jobTitle: "Management" })
    .where(eq(membersTable.id, demoManager.id));

  res.json(ClaimDemoWorkspaceResponse.parse(await currentSession(userId)));
});

router.get("/team", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const member = await requireMember(userId, res);
  if (!member) return;

  const members = await db
    .select()
    .from(membersTable)
    .where(eq(membersTable.businessId, member.businessId))
    .orderBy(membersTable.name);

  res.json(ListTeamResponse.parse(members.map((entry) => memberResponse(entry, member.role === "manager"))));
});

router.patch("/team/:id", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;
  const params = UpdateTeamMemberTitleParams.safeParse(req.params);
  const body = UpdateTeamMemberTitleBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Choose a valid employee and job title." });
    return;
  }
  const changes: { jobTitle?: string; hourlyRateCents?: number | null } = {};
  if (body.data.jobTitle !== undefined) changes.jobTitle = body.data.jobTitle;
  if (body.data.hourlyRate !== undefined) {
    changes.hourlyRateCents = body.data.hourlyRate === null ? null : Math.round(body.data.hourlyRate * 100);
  }
  if (!Object.keys(changes).length) {
    res.status(400).json({ error: "Choose a job title or enter an hourly rate." });
    return;
  }
  const [updated] = await db
    .update(membersTable)
    .set(changes)
    .where(and(
      eq(membersTable.id, params.data.id),
      eq(membersTable.businessId, manager.businessId),
      eq(membersTable.role, "employee"),
    ))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Employee not found." });
    return;
  }
  res.json(UpdateTeamMemberTitleResponse.parse(memberResponse(updated, true)));
});

router.post("/team/invites", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const body = CreateTeamInviteBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const email = body.data.email.trim().toLowerCase();
  const [existing] = await db
    .select()
    .from(membersTable)
    .where(
      and(
        eq(membersTable.businessId, manager.businessId),
        eq(membersTable.email, email),
      ),
    )
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "That email is already on this team." });
    return;
  }

  const inviteCode = crypto.randomUUID();
  const [invite] = await db
    .insert(membersTable)
    .values({
      businessId: manager.businessId,
      name: body.data.name.trim(),
      email,
      role: "employee",
      jobTitle: body.data.jobTitle,
      status: "invited",
      inviteCode,
    })
    .returning();

  res.status(201).json(
    CreateTeamInviteResponse.parse({
      ...memberResponse(invite, true),
      inviteCode,
    }),
  );
});

router.post("/team/invites/accept", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const body = AcceptTeamInviteBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (await findMemberForUser(userId)) {
    res.status(409).json({ error: "You already belong to a business." });
    return;
  }

  const profile = await getClerkProfile(userId);
  const [invite] = await db
    .select()
    .from(membersTable)
    .where(eq(membersTable.inviteCode, body.data.inviteCode))
    .limit(1);
  if (!invite || invite.status !== "invited") {
    res.status(404).json({ error: "This invitation is no longer available." });
    return;
  }
  if (invite.email.toLowerCase() !== profile.email.toLowerCase()) {
    res.status(403).json({ error: "Sign in with the email address this invitation was sent to." });
    return;
  }

  await db
    .update(membersTable)
    .set({ clerkUserId: userId, status: "active", inviteCode: null })
    .where(eq(membersTable.id, invite.id));
  res.json(AcceptTeamInviteResponse.parse(await currentSession(userId)));
});

export default router;
