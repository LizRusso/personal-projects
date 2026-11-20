import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateShiftBody,
  CreateShiftResponse,
  CreateOpenShiftBody,
  CreateOpenShiftResponse,
  ListOpenShiftsResponse,
  ClaimOpenShiftParams,
  ClaimOpenShiftResponse,
  MarkShiftOpenParams,
  MarkShiftOpenBody,
  MarkShiftOpenResponse,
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
  availabilityTable,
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

  const [employees, shiftRows, unavailableRows] = await Promise.all([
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
      .leftJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
      .where(
        and(
          eq(shiftsTable.businessId, businessId),
          gte(shiftsTable.date, weekStart),
          lte(shiftsTable.date, weekEnd),
        ),
      )
      .orderBy(shiftsTable.date, shiftsTable.startTime),
    db
      .select({ memberId: availabilityTable.memberId, date: availabilityTable.date })
      .from(availabilityTable)
      .where(and(
        eq(availabilityTable.businessId, businessId),
        eq(availabilityTable.status, "unavailable"),
        gte(availabilityTable.date, weekStart),
        lte(availabilityTable.date, weekEnd),
      )),
  ]);
  const unavailableKeys = new Set(unavailableRows.map((row) => `${row.memberId}:${row.date}`));

  return {
    weekStart,
    published: week?.published ?? false,
    employees: employees.map((employee) => ({
      id: employee.id,
      name: employee.name,
      email: employee.email,
      role: "employee" as const,
      hourlyRate: employee.hourlyRateCents === null ? null : employee.hourlyRateCents / 100,
      status: employee.status === "invited" ? ("invited" as const) : ("active" as const),
    })),
    shifts: shiftRows.map(({ shift, memberName }) => ({
      ...shiftResponse(shift, memberName),
      availabilityConflict: unavailableKeys.has(`${shift.memberId}:${shift.date}`),
    })),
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

async function getEmployee(businessId: number, memberId: number) {
  const [member] = await db
    .select({ id: membersTable.id, name: membersTable.name })
    .from(membersTable)
    .where(
      and(
        eq(membersTable.id, memberId),
        eq(membersTable.businessId, businessId),
        eq(membersTable.role, "employee"),
      ),
    )
    .limit(1);
  return member ?? null;
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function shiftIntervalsOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const startAMinutes = toMinutes(startA);
  const startBMinutes = toMinutes(startB);
  let endAMinutes = toMinutes(endA);
  let endBMinutes = toMinutes(endB);
  if (endAMinutes <= startAMinutes) endAMinutes += 24 * 60;
  if (endBMinutes <= startBMinutes) endBMinutes += 24 * 60;
  return startAMinutes < endBMinutes && startBMinutes < endAMinutes;
}

async function findOverlappingShift(
  businessId: number,
  memberId: number,
  date: string,
  startTime: string,
  endTime: string,
  ignoreId?: number,
) {
  const existingShifts = await db
    .select()
    .from(shiftsTable)
    .where(and(
      eq(shiftsTable.businessId, businessId),
      eq(shiftsTable.memberId, memberId),
      eq(shiftsTable.date, date),
    ))
    .orderBy(shiftsTable.startTime);
  return existingShifts.find((item) =>
    item.id !== ignoreId
    && shiftIntervalsOverlap(startTime, endTime, item.startTime, item.endTime),
  ) ?? null;
}

async function isUnavailable(businessId: number, memberId: number, date: string): Promise<boolean> {
  const [row] = await db
    .select({ id: availabilityTable.id })
    .from(availabilityTable)
    .where(and(
      eq(availabilityTable.businessId, businessId),
      eq(availabilityTable.memberId, memberId),
      eq(availabilityTable.date, date),
      eq(availabilityTable.status, "unavailable"),
    ))
    .limit(1);
  return Boolean(row);
}

function conflictResponse(
  code: "EMPLOYEE_UNAVAILABLE" | "SHIFT_OVERLAP" | "OPEN_SHIFT_CLAIMED" | "SHIFT_HAS_PENDING_REQUESTS",
  message: string,
  employeeName: string | null,
  date: string | null,
  overlapStartTime: string | null = null,
  overlapEndTime: string | null = null,
) {
  return { code, error: message, employeeName, date, overlapStartTime, overlapEndTime };
}

function hoursForShifts(shifts: Array<{ startTime: string; endTime: string }>): number {
  return shifts.reduce((total, shift) => total + timeRangeHours(shift.startTime, shift.endTime), 0);
}

function overtimeWarning(employeeName: string, weeklyHours: number) {
  if (weeklyHours <= 40) return null;
  const overtimeHours = Math.round((weeklyHours - 40) * 100) / 100;
  const hoursLabel = Number(weeklyHours.toFixed(2));
  const overtimeLabel = Number(overtimeHours.toFixed(2));
  return {
    employeeName,
    weeklyHours: hoursLabel,
    overtimeHours: overtimeLabel,
    message: `${employeeName} is at ${hoursLabel} hrs, ${overtimeLabel} hrs of overtime.`,
  };
}

async function weeklyHoursForMember(businessId: number, memberId: number, weekStart: string): Promise<number> {
  const weekEnd = addDays(weekStart, 6);
  const memberShifts = await db.select({
    startTime: shiftsTable.startTime,
    endTime: shiftsTable.endTime,
  }).from(shiftsTable).where(and(
    eq(shiftsTable.businessId, businessId),
    eq(shiftsTable.memberId, memberId),
    eq(shiftsTable.isOpen, false),
    gte(shiftsTable.date, weekStart),
    lte(shiftsTable.date, weekEnd),
  ));
  return hoursForShifts(memberShifts);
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
  const teamMembers = await db.select({
    id: membersTable.id,
    hourlyRateCents: membersTable.hourlyRateCents,
  }).from(membersTable).where(and(
    eq(membersTable.businessId, manager.businessId),
    eq(membersTable.role, "employee"),
    eq(membersTable.status, "active"),
  ));
  const assignedShifts = weeklyShifts.filter((shift) => shift.memberId !== null && !shift.isOpen);
  const totalHours = hoursForShifts(assignedShifts);
  const unfilledHours = hoursForShifts(weeklyShifts.filter((shift) => shift.isOpen && shift.memberId === null));
  const hoursByMember = new Map<number, number>();
  for (const shift of assignedShifts) {
    if (shift.memberId === null) continue;
    hoursByMember.set(shift.memberId, (hoursByMember.get(shift.memberId) ?? 0) + timeRangeHours(shift.startTime, shift.endTime));
  }
  const overtimeHours = [...hoursByMember.values()].reduce((total, hours) => total + Math.max(0, hours - 40), 0);
  let laborCostCents = 0;
  let missingRateCount = 0;
  for (const employee of teamMembers) {
    const hours = hoursByMember.get(employee.id) ?? 0;
    if (hours <= 0) continue;
    if (employee.hourlyRateCents === null) {
      missingRateCount += 1;
      continue;
    }
    const regularHours = Math.min(hours, 40);
    const overtime = Math.max(hours - 40, 0);
    laborCostCents += Math.round(regularHours * employee.hourlyRateCents + overtime * employee.hourlyRateCents * 1.5);
  }
  const [requestCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(requestsTable)
    .where(
      and(
        eq(requestsTable.businessId, manager.businessId),
        eq(requestsTable.status, "pending"),
      ),
    );
  const urgentOpenCount = weeklyShifts.filter((shift) => shift.isOpen && shift.memberId === null && shift.isUrgent).length;
  const recentClaims = await db
    .select({ shift: shiftsTable, memberName: membersTable.name })
    .from(shiftsTable)
    .innerJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
    .where(and(
      eq(shiftsTable.businessId, manager.businessId),
      gte(shiftsTable.date, weekStart),
      lte(shiftsTable.date, weekEnd),
      isNotNull(shiftsTable.claimedAt),
    ))
    .orderBy(desc(shiftsTable.claimedAt))
    .limit(5);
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
    openShiftCount: weeklyShifts.filter((shift) => shift.isOpen && shift.memberId === null).length,
    urgentOpenShiftCount: urgentOpenCount,
    recentClaims: recentClaims.map(({ shift, memberName }) => ({
      shiftId: shift.id, memberName, date: shift.date, startTime: shift.startTime,
      endTime: shift.endTime, position: shift.position, claimedAt: shift.claimedAt!.toISOString(),
    })),
    totalHours: Math.round(totalHours * 100) / 100,
    overtimeHours: Math.round(overtimeHours * 100) / 100,
    unfilledHours: Math.round(unfilledHours * 100) / 100,
    laborCostCents,
    missingRateCount,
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

router.get("/open-shifts", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const member = await requireMember(userId, res);
  if (!member) return;
  const rows = await db
    .select({ shift: shiftsTable, memberName: membersTable.name })
    .from(shiftsTable)
    .leftJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
    .where(and(
      eq(shiftsTable.businessId, member.businessId),
      eq(shiftsTable.isOpen, true),
      isNull(shiftsTable.memberId),
    ))
    .orderBy(desc(shiftsTable.isUrgent), shiftsTable.date, shiftsTable.startTime);
  const items = await Promise.all(rows.map(async ({ shift, memberName }) => ({
    ...shiftResponse(shift, memberName),
    availabilityWarning: member.role === "employee"
      ? await isUnavailable(member.businessId, member.id, shift.date)
      : false,
  })));
  res.json(ListOpenShiftsResponse.parse(items));
});

router.post("/open-shifts", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;
  const body = CreateOpenShiftBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (!shiftTimesAreValid(body.data.startTime, body.data.endTime)) {
    res.status(400).json({ error: "A shift must have a non-zero duration." });
    return;
  }
  const [shift] = await db.insert(shiftsTable).values({
    businessId: manager.businessId,
    memberId: null,
    weekStart: weekStartFor(body.data.date),
    date: body.data.date,
    startTime: body.data.startTime,
    endTime: body.data.endTime,
    position: body.data.position.trim(),
    note: body.data.note?.trim() || null,
    published: true,
    isOpen: true,
    isUrgent: body.data.isUrgent ?? false,
  }).returning();
  res.status(201).json(CreateOpenShiftResponse.parse(shiftResponse(shift, null)));
});

router.post("/open-shifts/:id/claim", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;
  const params = ClaimOpenShiftParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [openShift] = await db.select().from(shiftsTable).where(and(
    eq(shiftsTable.id, params.data.id),
    eq(shiftsTable.businessId, employee.businessId),
    eq(shiftsTable.isOpen, true),
    isNull(shiftsTable.memberId),
  )).limit(1);
  if (!openShift) {
    res.status(409).json(conflictResponse("OPEN_SHIFT_CLAIMED", "This open shift has already been claimed.", null, null));
    return;
  }
  const overlap = await findOverlappingShift(
    employee.businessId, employee.id, openShift.date, openShift.startTime, openShift.endTime,
  );
  if (overlap) {
    res.status(409).json(conflictResponse(
      "SHIFT_OVERLAP",
      `You already have a shift from ${overlap.startTime} to ${overlap.endTime} that overlaps this opening.`,
      employee.name,
      openShift.date,
      overlap.startTime,
      overlap.endTime,
    ));
    return;
  }
  const availabilityWarning = await isUnavailable(employee.businessId, employee.id, openShift.date);
  const [claimed] = await db.update(shiftsTable).set({
    memberId: employee.id,
    isOpen: false,
    claimedAt: new Date(),
  }).where(and(
    eq(shiftsTable.id, openShift.id),
    eq(shiftsTable.businessId, employee.businessId),
    eq(shiftsTable.isOpen, true),
    isNull(shiftsTable.memberId),
  )).returning();
  if (!claimed) {
    res.status(409).json(conflictResponse("OPEN_SHIFT_CLAIMED", "This open shift has already been claimed.", null, null));
    return;
  }
  const weeklyHours = await weeklyHoursForMember(employee.businessId, employee.id, openShift.weekStart);
  res.json(ClaimOpenShiftResponse.parse({
    shift: shiftResponse(claimed, employee.name),
    availabilityWarning,
    overtimeWarning: overtimeWarning(employee.name, weeklyHours),
  }));
});

router.post("/shifts/:id/open", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;
  const params = MarkShiftOpenParams.safeParse(req.params);
  const body = MarkShiftOpenBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Choose a valid shift and urgent setting." });
    return;
  }
  const [existing] = await db.select().from(shiftsTable).where(and(
    eq(shiftsTable.id, params.data.id),
    eq(shiftsTable.businessId, manager.businessId),
  )).limit(1);
  if (!existing || existing.memberId === null) {
    res.status(404).json({ error: "Assigned shift not found." });
    return;
  }
  const [pendingTrade] = await db.select({ id: requestsTable.id }).from(requestsTable).where(and(
    eq(requestsTable.shiftId, existing.id),
    eq(requestsTable.status, "pending"),
    eq(requestsTable.type, "trade"),
  )).limit(1);
  if (pendingTrade) {
    res.status(409).json(conflictResponse("SHIFT_HAS_PENDING_REQUESTS", "Resolve the pending shift request before opening this shift.", null, existing.date));
    return;
  }
  const [opened] = await db.update(shiftsTable).set({
    memberId: null,
    isOpen: true,
    isUrgent: body.data.isUrgent,
    claimedAt: null,
    published: true,
  }).where(eq(shiftsTable.id, existing.id)).returning();
  res.json(MarkShiftOpenResponse.parse(shiftResponse(opened, null)));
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
  const employee = await getEmployee(manager.businessId, body.data.memberId);
  if (!employee) {
    res.status(400).json({ error: "Choose an employee on this team." });
    return;
  }

  const overlap = await findOverlappingShift(
    manager.businessId, body.data.memberId, body.data.date, body.data.startTime, body.data.endTime,
  );
  if (overlap) {
    res.status(409).json(conflictResponse(
      "SHIFT_OVERLAP",
      `This overlaps another shift from ${overlap.startTime} to ${overlap.endTime}.`,
      employee.name,
      body.data.date,
      overlap.startTime,
      overlap.endTime,
    ));
    return;
  }
  if (!body.data.overrideAvailability && await isUnavailable(manager.businessId, body.data.memberId, body.data.date)) {
    res.status(409).json(conflictResponse(
      "EMPLOYEE_UNAVAILABLE",
      `${employee.name} marked themselves unavailable that day.`,
      employee.name,
      body.data.date,
    ));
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
    .where(eq(membersTable.id, shift.memberId ?? body.data.memberId))
    .limit(1);
  const warning = await weeklyHoursForMember(manager.businessId, employee.id, weekStart);
  res.status(201).json(
    CreateShiftResponse.parse({
      ...shiftResponse(shift, member?.name ?? employee.name),
      ...(overtimeWarning(employee.name, warning) ? { overtimeWarning: overtimeWarning(employee.name, warning)! } : {}),
    }),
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
  if (existing.memberId === null) {
    res.status(400).json({ error: "Open shifts must be claimed or converted before editing." });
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
  const employee = await getEmployee(manager.businessId, memberId);
  if (!employee) {
    res.status(400).json({ error: "Choose an employee on this team." });
    return;
  }

  const overlap = await findOverlappingShift(
    manager.businessId, memberId, date, startTime, endTime, existing.id,
  );
  if (overlap) {
    res.status(409).json(conflictResponse(
      "SHIFT_OVERLAP",
      `This overlaps another shift from ${overlap.startTime} to ${overlap.endTime}.`,
      employee.name,
      date,
      overlap.startTime,
      overlap.endTime,
    ));
    return;
  }
  if (!body.data.overrideAvailability && await isUnavailable(manager.businessId, memberId, date)) {
    res.status(409).json(conflictResponse(
      "EMPLOYEE_UNAVAILABLE",
      `${employee.name} marked themselves unavailable that day.`,
      employee.name,
      date,
    ));
    return;
  }

  const { overrideAvailability: _overrideAvailability, ...shiftChanges } = body.data;
  void _overrideAvailability;
  const update = {
    ...shiftChanges,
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
    .where(eq(membersTable.id, shift.memberId ?? memberId))
    .limit(1);
  const warningHours = await weeklyHoursForMember(manager.businessId, employee.id, update.weekStart);
  const warning = overtimeWarning(employee.name, warningHours);
  res.json(UpdateShiftResponse.parse({
    ...shiftResponse(shift, member?.name ?? employee.name),
    ...(warning ? { overtimeWarning: warning } : {}),
  }));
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
