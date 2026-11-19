import { and, eq, gte, lte, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateShiftBody,
  CreateShiftResponse,
  DeleteShiftParams,
  DeleteShiftResponse,
  GetDashboardSummaryResponse,
  GetDashboardSummaryQueryParams,
  GetScheduleQueryParams,
  GetScheduleResponse,
  ListMyShiftsQueryParams,
  ListMyShiftsResponse,
  PublishScheduleBody,
  PublishScheduleResponse,
  UpdateShiftBody,
  UpdateShiftParams,
  UpdateShiftResponse,
} from "@workspace/api-zod";
import {
  db,
  membersTable,
  requestsTable,
  scheduleWeeksTable,
  shiftsTable,
} from "@workspace/db";
import {
  addDays,
  rejectUnauthenticated,
  requireMember,
  shiftResponse,
  timeRangeHours,
  weekStartFor,
} from "../lib/slotted";

const router: IRouter = Router();

function shiftTimesAreValid(startTime: string, endTime: string): boolean {
  return startTime !== endTime;
}

async function getSchedulePayload(businessId: number, weekStart: string) {
  const weekEnd = addDays(weekStart, 6);
  const [week] = await db
    .select()
    .from(scheduleWeeksTable)
    .where(
      and(
        eq(scheduleWeeksTable.businessId, businessId),
        eq(scheduleWeeksTable.weekStart, weekStart),
      ),
    )
    .limit(1);

  const [employees, shiftRows] = await Promise.all([
    db
      .select()
      .from(membersTable)
      .where(
        and(
          eq(membersTable.businessId, businessId),
          eq(membersTable.role, "employee"),
        ),
      )
      .orderBy(membersTable.name),
    db
      .select({ shift: shiftsTable, memberName: membersTable.name })
      .from(shiftsTable)
      .innerJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
      .where(
        and(
          eq(shiftsTable.businessId, businessId),
          gte(shiftsTable.date, weekStart),
          lte(shiftsTable.date, weekEnd),
        ),
      )
      .orderBy(shiftsTable.date, shiftsTable.startTime),
  ]);

  return {
    weekStart,
    published: week?.published ?? false,
    employees: employees.map((employee) => ({
      id: employee.id,
      name: employee.name,
      email: employee.email,
      role: "employee" as const,
      status: employee.status === "invited" ? ("invited" as const) : ("active" as const),
    })),
    shifts: shiftRows.map(({ shift, memberName }) => shiftResponse(shift, memberName)),
  };
}

async function setWeekDraft(businessId: number, weekStart: string): Promise<void> {
  await db
    .insert(scheduleWeeksTable)
    .values({ businessId, weekStart, published: false })
    .onConflictDoUpdate({
      target: [scheduleWeeksTable.businessId, scheduleWeeksTable.weekStart],
      set: { published: false },
    });
}

async function memberIsEmployee(businessId: number, memberId: number): Promise<boolean> {
  const [member] = await db
    .select({ id: membersTable.id })
    .from(membersTable)
    .where(
      and(
        eq(membersTable.id, memberId),
        eq(membersTable.businessId, businessId),
        eq(membersTable.role, "employee"),
      ),
    )
    .limit(1);
  return Boolean(member);
}

router.get("/dashboard", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const params = GetDashboardSummaryQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const { weekStart } = params.data;
  const weekEnd = addDays(weekStart, 6);
  const [week] = await db
    .select()
    .from(scheduleWeeksTable)
    .where(
      and(
        eq(scheduleWeeksTable.businessId, manager.businessId),
        eq(scheduleWeeksTable.weekStart, weekStart),
      ),
    )
    .limit(1);
  const weeklyShifts = await db
    .select()
    .from(shiftsTable)
    .where(
      and(
        eq(shiftsTable.businessId, manager.businessId),
        gte(shiftsTable.date, weekStart),
        lte(shiftsTable.date, weekEnd),
      ),
    );
  const [employeeCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(membersTable)
    .where(
      and(
        eq(membersTable.businessId, manager.businessId),
        eq(membersTable.role, "employee"),
        eq(membersTable.status, "active"),
      ),
    );
  const [requestCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(requestsTable)
    .where(
      and(
        eq(requestsTable.businessId, manager.businessId),
        eq(requestsTable.status, "pending"),
      ),
    );
  const result = {
    weekStart,
    published: week?.published ?? false,
    shiftCount: weeklyShifts.length,
    scheduledHours: weeklyShifts.reduce(
      (total, shift) => total + timeRangeHours(shift.startTime, shift.endTime),
      0,
    ),
    employeeCount: employeeCount?.count ?? 0,
    pendingRequests: requestCount?.count ?? 0,
  };
  res.json(GetDashboardSummaryResponse.parse(result));
});

router.get("/schedule", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const params = GetScheduleQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  res.json(
    GetScheduleResponse.parse(
      await getSchedulePayload(manager.businessId, params.data.weekStart),
    ),
  );
});

router.post("/schedule/publish", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const body = PublishScheduleBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const { weekStart } = body.data;
  const weekEnd = addDays(weekStart, 6);
  await db.transaction(async (tx) => {
    await tx
      .update(shiftsTable)
      .set({ published: true })
      .where(
        and(
          eq(shiftsTable.businessId, manager.businessId),
          gte(shiftsTable.date, weekStart),
          lte(shiftsTable.date, weekEnd),
        ),
      );
    await tx
      .insert(scheduleWeeksTable)
      .values({
        businessId: manager.businessId,
        weekStart,
        published: true,
        publishedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [scheduleWeeksTable.businessId, scheduleWeeksTable.weekStart],
        set: { published: true, publishedAt: new Date() },
      });
  });

  res.json(
    PublishScheduleResponse.parse(
      await getSchedulePayload(manager.businessId, weekStart),
    ),
  );
});

router.post("/shifts", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const body = CreateShiftBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!shiftTimesAreValid(body.data.startTime, body.data.endTime)) {
    res.status(400).json({ error: "A shift must have a non-zero duration." });
    return;
  }
  if (!(await memberIsEmployee(manager.businessId, body.data.memberId))) {
    res.status(400).json({ error: "Choose an employee on this team." });
    return;
  }

  const weekStart = weekStartFor(body.data.date);
  const [shift] = await db
    .insert(shiftsTable)
    .values({
      businessId: manager.businessId,
      memberId: body.data.memberId,
      weekStart,
      date: body.data.date,
      startTime: body.data.startTime,
      endTime: body.data.endTime,
      position: body.data.position.trim(),
      note: body.data.note?.trim() || null,
      published: false,
    })
    .returning();
  await setWeekDraft(manager.businessId, weekStart);

  const [member] = await db
    .select()
    .from(membersTable)
    .where(eq(membersTable.id, shift.memberId))
    .limit(1);
  res.status(201).json(
    CreateShiftResponse.parse(shiftResponse(shift, member?.name ?? "Employee")),
  );
});

router.patch("/shifts/:id", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const params = UpdateShiftParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateShiftBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [existing] = await db
    .select()
    .from(shiftsTable)
    .where(
      and(
        eq(shiftsTable.id, params.data.id),
        eq(shiftsTable.businessId, manager.businessId),
      ),
    )
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Shift not found." });
    return;
  }

  const memberId = body.data.memberId ?? existing.memberId;
  const date = body.data.date ?? existing.date;
  const startTime = body.data.startTime ?? existing.startTime;
  const endTime = body.data.endTime ?? existing.endTime;
  if (!shiftTimesAreValid(startTime, endTime)) {
    res.status(400).json({ error: "A shift must have a non-zero duration." });
    return;
  }
  if (!(await memberIsEmployee(manager.businessId, memberId))) {
    res.status(400).json({ error: "Choose an employee on this team." });
    return;
  }

  const update = {
    ...body.data,
    memberId,
    date,
    weekStart: weekStartFor(date),
    position: body.data.position?.trim(),
    note: body.data.note === undefined ? existing.note : body.data.note?.trim() || null,
  };
  const [shift] = await db
    .update(shiftsTable)
    .set(update)
    .where(eq(shiftsTable.id, existing.id))
    .returning();
  await setWeekDraft(manager.businessId, existing.weekStart);
  if (existing.weekStart !== update.weekStart) {
    await setWeekDraft(manager.businessId, update.weekStart);
  }

  const [member] = await db
    .select()
    .from(membersTable)
    .where(eq(membersTable.id, shift.memberId))
    .limit(1);
  res.json(UpdateShiftResponse.parse(shiftResponse(shift, member?.name ?? "Employee")));
});

router.delete("/shifts/:id", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const params = DeleteShiftParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [shift] = await db
    .delete(shiftsTable)
    .where(
      and(
        eq(shiftsTable.id, params.data.id),
        eq(shiftsTable.businessId, manager.businessId),
      ),
    )
    .returning();
  if (!shift) {
    res.status(404).json({ error: "Shift not found." });
    return;
  }
  await setWeekDraft(manager.businessId, shift.weekStart);
  res.status(204).json(DeleteShiftResponse.parse(undefined));
});

router.get("/my-shifts", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;

  const params = ListMyShiftsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const shifts = await db
    .select({ shift: shiftsTable, memberName: membersTable.name })
    .from(shiftsTable)
    .innerJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
    .where(
      and(
        eq(shiftsTable.businessId, employee.businessId),
        eq(shiftsTable.memberId, employee.id),
        eq(shiftsTable.published, true),
        gte(shiftsTable.date, params.data.fromDate),
      ),
    )
    .orderBy(shiftsTable.date, shiftsTable.startTime);
  res.json(
    ListMyShiftsResponse.parse(
      shifts.map(({ shift, memberName }) => shiftResponse(shift, memberName)),
    ),
  );
});

export default router;
