import { eq } from "drizzle-orm";
import {
  db,
  businessesTable,
  membersTable,
  requestsTable,
  scheduleWeeksTable,
  shiftsTable,
} from "@workspace/db";
import { addDays, weekStartFor } from "./slotted";

export async function ensureDemoSeed(): Promise<void> {
  if (process.env.NODE_ENV !== "development") return;

  const [existing] = await db
    .select({ id: businessesTable.id })
    .from(businessesTable)
    .where(eq(businessesTable.isDemo, true))
    .limit(1);
  if (existing) return;

  const weekStart = weekStartFor(new Date());
  await db.transaction(async (tx) => {
    const [business] = await tx
      .insert(businessesTable)
      .values({
        name: "The Back Bar",
        isDemo: true,
        timezone: "America/Chicago",
      })
      .returning();

    const members = await tx
      .insert(membersTable)
      .values([
        {
          businessId: business.id,
          name: "Mina Park",
          email: "mina+clerk_test@example.com",
          role: "manager",
          jobTitle: "Management",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Leah Morgan",
          email: "leah+clerk_test@example.com",
          role: "employee",
          jobTitle: "Bartender",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Mateo Rivera",
          email: "mateo+clerk_test@example.com",
          role: "employee",
          jobTitle: "Barback",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Priya Shah",
          email: "priya+clerk_test@example.com",
          role: "employee",
          jobTitle: "Bartender",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Jonah Reed",
          email: "jonah+clerk_test@example.com",
          role: "employee",
          jobTitle: "Barback",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Sam Chen",
          email: "sam+clerk_test@example.com",
          role: "employee",
          jobTitle: "Bartender",
          status: "active",
        },
      ])
      .returning();

    await tx.insert(scheduleWeeksTable).values({
      businessId: business.id,
      weekStart,
      published: true,
      publishedAt: new Date(),
    });

    const sampleShifts = [
      { member: 1, day: 0, startTime: "18:00", endTime: "02:00", position: "Bartender" },
      { member: 2, day: 0, startTime: "18:00", endTime: "00:00", position: "Barback" },
      { member: 5, day: 0, startTime: "11:00", endTime: "17:00", position: "Server" },
      { member: 2, day: 1, startTime: "10:00", endTime: "16:00", position: "Bartender" },
      { member: 3, day: 1, startTime: "20:00", endTime: "02:00", position: "Door" },
      { member: 1, day: 2, startTime: "18:00", endTime: "02:00", position: "Bartender" },
      { member: 4, day: 2, startTime: "14:00", endTime: "20:00", position: "Server" },
      { member: 3, day: 3, startTime: "10:00", endTime: "16:00", position: "Server" },
      { member: 5, day: 3, startTime: "19:00", endTime: "02:00", position: "Barback" },
      { member: 1, day: 4, startTime: "12:00", endTime: "18:00", position: "Server" },
      { member: 4, day: 4, startTime: "18:00", endTime: "02:00", position: "Bartender" },
      { member: 4, day: 5, startTime: "12:00", endTime: "18:00", position: "Barback" },
      { member: 2, day: 5, startTime: "20:00", endTime: "02:00", position: "Door" },
      { member: 3, day: 6, startTime: "11:00", endTime: "17:00", position: "Server" },
      { member: 5, day: 6, startTime: "18:00", endTime: "02:00", position: "Door" },
    ];

    const insertedShifts = await tx
      .insert(shiftsTable)
      .values(
        sampleShifts.map((shift) => ({
          businessId: business.id,
          memberId: members[shift.member].id,
          weekStart,
          date: addDays(weekStart, shift.day),
          startTime: shift.startTime,
          endTime: shift.endTime,
          position: shift.position,
          published: true,
        })),
      )
      .returning();

    await tx.insert(requestsTable).values([
      {
        businessId: business.id,
        requesterId: members[1].id,
        type: "time_off",
        status: "pending",
        startDate: addDays(weekStart, 2),
        endDate: addDays(weekStart, 2),
        reason: "Family appointment",
      },
      {
        businessId: business.id,
        requesterId: members[2].id,
        type: "trade",
        status: "pending",
        startDate: insertedShifts[12].date,
        endDate: insertedShifts[12].date,
        shiftId: insertedShifts[12].id,
      },
    ]);
  });
}
