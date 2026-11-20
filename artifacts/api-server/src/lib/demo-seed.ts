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
        name: "Juniper & Co. Café",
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
          email: "mina@juniper.example.com",
          role: "manager",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Leah Morgan",
          email: "leah@juniper.example.com",
          role: "employee",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Mateo Rivera",
          email: "mateo@juniper.example.com",
          role: "employee",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Priya Shah",
          email: "priya@juniper.example.com",
          role: "employee",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Jonah Reed",
          email: "jonah@juniper.example.com",
          role: "employee",
          status: "active",
        },
        {
          businessId: business.id,
          name: "Sam Chen",
          email: "sam@juniper.example.com",
          role: "employee",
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
      { member: 1, day: 0, startTime: "07:00", endTime: "13:00", position: "Barista" },
      { member: 2, day: 0, startTime: "13:00", endTime: "19:00", position: "Counter" },
      { member: 5, day: 0, startTime: "10:00", endTime: "16:00", position: "Barista" },
      { member: 2, day: 1, startTime: "08:00", endTime: "14:00", position: "Barista" },
      { member: 3, day: 1, startTime: "13:00", endTime: "19:00", position: "Counter" },
      { member: 1, day: 2, startTime: "09:00", endTime: "15:00", position: "Shift lead" },
      { member: 4, day: 2, startTime: "14:00", endTime: "20:00", position: "Counter" },
      { member: 3, day: 3, startTime: "08:00", endTime: "14:00", position: "Barista" },
      { member: 5, day: 3, startTime: "13:00", endTime: "19:00", position: "Counter" },
      { member: 1, day: 4, startTime: "08:00", endTime: "14:00", position: "Barista" },
      { member: 4, day: 4, startTime: "14:00", endTime: "20:00", position: "Shift lead" },
      { member: 4, day: 5, startTime: "12:00", endTime: "18:00", position: "Counter" },
      { member: 2, day: 5, startTime: "10:00", endTime: "16:00", position: "Barista" },
      { member: 3, day: 6, startTime: "09:00", endTime: "15:00", position: "Shift lead" },
      { member: 5, day: 6, startTime: "11:00", endTime: "17:00", position: "Counter" },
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
