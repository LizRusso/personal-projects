import { and, eq, gte, inArray, lte, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Router, type IRouter } from "express";
import {
  ClaimTradeParams,
  ClaimTradeResponse,
  CreateTimeOffRequestBody,
  CreateTimeOffRequestResponse,
  CreateTradeRequestBody,
  CreateTradeRequestResponse,
  DecideRequestBody,
  DecideRequestParams,
  DecideRequestResponse,
  ListRequestsResponse,
  ListTradeEligibleShiftsResponse,
} from "@workspace/api-zod";
import { db, membersTable, requestsTable, shiftsTable } from "@workspace/db";
import {
  addDays,
  rejectUnauthenticated,
  requireMember,
  shiftResponse,
} from "../lib/slotted";

const router: IRouter = Router();
const claimantMembers = alias(membersTable, "claimant_members");
const counterShifts = alias(shiftsTable, "counter_shifts");
const counterMembers = alias(membersTable, "counter_members");
const recipientMembers = alias(membersTable, "recipient_members");

function scheduleRequestResponse(
  request: typeof requestsTable.$inferSelect,
  requesterName: string,
  shift: typeof shiftsTable.$inferSelect | null,
  claimantName: string | null,
  overlapShifts: ReturnType<typeof shiftResponse>[] = [],
  counterShift: typeof shiftsTable.$inferSelect | null = null,
  counterMemberName: string | null = null,
  recipientName: string | null = null,
) {
  return {
    id: request.id,
    type: request.type === "trade" ? "trade" : "time_off",
    status:
      request.status === "approved" || request.status === "denied"
        ? request.status
        : "pending",
    requesterId: request.requesterId,
    requesterName,
    startDate: request.startDate,
    endDate: request.endDate,
    reason: request.reason,
    shiftId: request.shiftId,
    shiftDate: shift?.date ?? null,
    shiftStartTime: shift?.startTime ?? null,
    shiftEndTime: shift?.endTime ?? null,
    shiftPosition: shift?.position ?? null,
    claimantId: request.claimantId,
    claimantName,
    tradeMode: request.type === "trade" ? request.tradeMode : null,
    counterShiftId: request.counterShiftId,
    counterShiftDate: counterShift?.date ?? null,
    counterShiftStartTime: counterShift?.startTime ?? null,
    counterShiftEndTime: counterShift?.endTime ?? null,
    counterShiftPosition: counterShift?.position ?? null,
    counterMemberId: counterShift?.memberId ?? null,
    counterMemberName,
    recipientId: request.recipientId,
    recipientName,
    createdAt: request.createdAt.toISOString(),
    overlapShifts,
  };
}

async function getScheduleRequest(
  requestId: number,
  businessId: number,
) {
  const [row] = await db
    .select({
      request: requestsTable,
      requesterName: membersTable.name,
      shift: shiftsTable,
      counterShift: counterShifts,
      claimant: {
        id: claimantMembers.id,
        name: claimantMembers.name,
      },
      counterMember: { name: counterMembers.name },
      recipient: { name: recipientMembers.name },
    })
    .from(requestsTable)
    .innerJoin(membersTable, eq(requestsTable.requesterId, membersTable.id))
    .leftJoin(shiftsTable, eq(requestsTable.shiftId, shiftsTable.id))
    .leftJoin(counterShifts, eq(requestsTable.counterShiftId, counterShifts.id))
    .leftJoin(counterMembers, eq(counterShifts.memberId, counterMembers.id))
    .leftJoin(recipientMembers, eq(requestsTable.recipientId, recipientMembers.id))
    .leftJoin(
      claimantMembers,
      eq(requestsTable.claimantId, claimantMembers.id),
    )
    .where(
      and(
        eq(requestsTable.id, requestId),
        eq(requestsTable.businessId, businessId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const overlapShifts =
    row.request.type === "time_off"
      ? await overlappingShifts(
          businessId,
          row.request.requesterId,
          row.request.startDate,
          row.request.endDate,
        )
      : [];
  return scheduleRequestResponse(
    row.request,
    row.requesterName,
    row.shift,
    row.claimant?.name ?? null,
    overlapShifts,
    row.counterShift,
    row.counterMember?.name ?? null,
    row.recipient?.name ?? null,
  );
}

async function overlappingShifts(
  businessId: number,
  memberId: number,
  startDate: string,
  endDate: string,
  excludedShiftId?: number,
) {
  const rows = await db
    .select({ shift: shiftsTable, memberName: membersTable.name })
    .from(shiftsTable)
    .innerJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
    .where(
      and(
        eq(shiftsTable.businessId, businessId),
        eq(shiftsTable.memberId, memberId),
        gte(shiftsTable.date, addDays(startDate, -1)),
        lte(shiftsTable.date, endDate),
      ),
    );
  // Names are joined separately because the swap and handoff members are distinct.
  return rows
    .filter(
      ({ shift }) =>
        shift.id !== excludedShiftId &&
        (shift.date >= startDate || shift.endTime <= shift.startTime),
    )
    .map(({ shift, memberName }) => shiftResponse(shift, memberName));
}

function overlapsShifts(
  first: { date: string; startTime: string; endTime: string },
  second: { date: string; startTime: string; endTime: string },
): boolean {
  const minutes = (time: string) => {
    const [hours, mins] = time.split(":").map(Number);
    return hours * 60 + mins;
  };
  const dayMinutes = (date: string) =>
    Date.parse(`${date}T00:00:00.000Z`) / 60_000;
  const interval = (shift: { date: string; startTime: string; endTime: string }) => {
    const day = dayMinutes(shift.date);
    const start = day + minutes(shift.startTime);
    let end = day + minutes(shift.endTime);
    if (end <= start) end += 24 * 60;
    return { start, end };
  };
  const firstInterval = interval(first);
  const secondInterval = interval(second);
  return (
    firstInterval.start < secondInterval.end &&
    secondInterval.start < firstInterval.end
  );
}

router.get("/requests", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const member = await requireMember(userId, res);
  if (!member) return;

  const visibility =
    member.role === "manager"
      ? undefined
      : or(
          eq(requestsTable.requesterId, member.id),
          and(
            eq(requestsTable.type, "trade"),
            eq(requestsTable.status, "pending"),
          ),
        );

  const rows = await db
    .select({
      request: requestsTable,
      requesterName: membersTable.name,
      shift: shiftsTable,
      counterShift: counterShifts,
      claimant: {
        id: claimantMembers.id,
        name: claimantMembers.name,
      },
      counterMember: { name: counterMembers.name },
      recipient: { name: recipientMembers.name },
    })
    .from(requestsTable)
    .innerJoin(membersTable, eq(requestsTable.requesterId, membersTable.id))
    .leftJoin(shiftsTable, eq(requestsTable.shiftId, shiftsTable.id))
    .leftJoin(counterShifts, eq(requestsTable.counterShiftId, counterShifts.id))
    .leftJoin(counterMembers, eq(counterShifts.memberId, counterMembers.id))
    .leftJoin(
      claimantMembers,
      eq(requestsTable.claimantId, claimantMembers.id),
    )
    .leftJoin(recipientMembers, eq(requestsTable.recipientId, recipientMembers.id))
    .where(
      visibility
        ? and(
            eq(requestsTable.businessId, member.businessId),
            visibility,
          )
        : eq(requestsTable.businessId, member.businessId),
    )
    .orderBy(requestsTable.createdAt);

  res.json(
    ListRequestsResponse.parse(
      await Promise.all(rows.map(async ({ request, requesterName, shift, counterShift, claimant, counterMember, recipient }) => {
        const overlapShifts =
          request.type === "time_off"
            ? await overlappingShifts(
                member.businessId,
                request.requesterId,
                request.startDate,
                request.endDate,
              )
            : [];
        return scheduleRequestResponse(
          request,
          requesterName,
          shift,
          claimant?.name ?? null,
          overlapShifts,
          counterShift,
          counterMember?.name ?? null,
          recipient?.name ?? null,
        );
      })),
    ),
  );
});

router.post("/requests/time-off", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;

  const body = CreateTimeOffRequestBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (body.data.endDate < body.data.startDate) {
    res.status(400).json({ error: "End date must be on or after the start date." });
    return;
  }

  const [request] = await db
    .insert(requestsTable)
    .values({
      businessId: employee.businessId,
      requesterId: employee.id,
      type: "time_off",
      status: "pending",
      startDate: body.data.startDate,
      endDate: body.data.endDate,
      reason: body.data.reason.trim(),
    })
    .returning();
  const [member] = await db
    .select({ name: membersTable.name })
    .from(membersTable)
    .where(eq(membersTable.id, employee.id))
    .limit(1);
  res.status(201).json(
    CreateTimeOffRequestResponse.parse(
      scheduleRequestResponse(request, member?.name ?? "Employee", null, null),
    ),
  );
});

router.get("/requests/trades/shifts", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;
  const rows = await db
    .select({
      shift: shiftsTable,
      memberId: membersTable.id,
      memberName: membersTable.name,
    })
    .from(shiftsTable)
    .innerJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
    .where(
      and(
        eq(shiftsTable.businessId, employee.businessId),
        eq(shiftsTable.published, true),
        eq(membersTable.role, "employee"),
        eq(membersTable.status, "active"),
        gte(shiftsTable.date, new Date().toISOString().slice(0, 10)),
      ),
    );
  res.json(ListTradeEligibleShiftsResponse.parse(rows
    .filter(({ shift }) => shift.memberId !== employee.id)
    .map(({ shift, memberId, memberName }) => ({
      id: shift.id,
      memberId,
      memberName,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      position: shift.position,
    }))));
});

router.post("/requests/trades", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;

  const body = CreateTradeRequestBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [shift] = await db
    .select()
    .from(shiftsTable)
    .where(
      and(
        eq(shiftsTable.id, body.data.shiftId),
        eq(shiftsTable.businessId, employee.businessId),
        eq(shiftsTable.memberId, employee.id),
        eq(shiftsTable.published, true),
      ),
    )
    .limit(1);
  if (!shift) {
    res.status(404).json({ error: "Choose one of your published shifts." });
    return;
  }
  const { mode, counterShiftId, recipientId } = body.data;
  if (
    (mode === "swap" && (!counterShiftId || recipientId)) ||
    (mode === "handoff" && (!recipientId || counterShiftId)) ||
    (mode === "open_pickup" && (recipientId || counterShiftId))
  ) {
    res.status(400).json({ error: "Choose the required details for this shift request." });
    return;
  }
  let counterShift: typeof shift | null = null;
  if (mode === "swap" && counterShiftId) {
    [counterShift] = await db
      .select()
      .from(shiftsTable)
      .where(and(
        eq(shiftsTable.id, counterShiftId),
        eq(shiftsTable.businessId, employee.businessId),
        eq(shiftsTable.published, true),
      ))
      .limit(1);
    if (!counterShift || counterShift.memberId === employee.id) {
      res.status(400).json({ error: "Choose another teammate’s published shift." });
      return;
    }
  }
  if (mode === "handoff" && recipientId) {
    const [recipient] = await db.select().from(membersTable).where(and(
      eq(membersTable.id, recipientId),
      eq(membersTable.businessId, employee.businessId),
      eq(membersTable.role, "employee"),
      eq(membersTable.status, "active"),
    )).limit(1);
    if (!recipient || recipient.id === employee.id) {
      res.status(400).json({ error: "Choose another active teammate." });
      return;
    }
  }
  const involvedShiftIds = [shift.id, ...(counterShift ? [counterShift.id] : [])];
  const [existing] = await db
    .select({ id: requestsTable.id })
    .from(requestsTable)
    .where(
      and(
        eq(requestsTable.status, "pending"),
        or(
          inArray(requestsTable.shiftId, involvedShiftIds),
          inArray(requestsTable.counterShiftId, involvedShiftIds),
        ),
      ),
    )
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "That shift is already offered for trade." });
    return;
  }

  const [request] = await db
    .insert(requestsTable)
    .values({
      businessId: employee.businessId,
      requesterId: employee.id,
      type: "trade",
      tradeMode: mode,
      counterShiftId: counterShift?.id ?? null,
      recipientId: recipientId ?? null,
      reason: body.data.reason?.trim() || null,
      status: "pending",
      startDate: shift.date,
      endDate: shift.date,
      shiftId: shift.id,
    })
    .returning();
  const [member] = await db
    .select({ name: membersTable.name })
    .from(membersTable)
    .where(eq(membersTable.id, employee.id))
    .limit(1);
  res.status(201).json(
    CreateTradeRequestResponse.parse(
      scheduleRequestResponse(request, member?.name ?? "Employee", shift, null),
    ),
  );
});

router.post("/requests/:id/claim", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;

  const params = ClaimTradeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [request] = await db
    .select()
    .from(requestsTable)
    .where(
      and(
        eq(requestsTable.id, params.data.id),
        eq(requestsTable.businessId, employee.businessId),
        eq(requestsTable.type, "trade"),
        eq(requestsTable.status, "pending"),
      ),
    )
    .limit(1);
  if (
    !request ||
    request.requesterId === employee.id ||
    request.tradeMode !== "open_pickup"
  ) {
    res.status(404).json({ error: "This trade is no longer available." });
    return;
  }
  if (request.claimantId && request.claimantId !== employee.id) {
    res.status(409).json({ error: "Another employee has already claimed this shift." });
    return;
  }
  const [shift] = request.shiftId
    ? await db
        .select()
        .from(shiftsTable)
        .where(
          and(
            eq(shiftsTable.id, request.shiftId),
            eq(shiftsTable.businessId, employee.businessId),
          ),
        )
        .limit(1)
    : [];
  if (!shift) {
    res.status(404).json({ error: "The offered shift is no longer available." });
    return;
  }

  const conflicts = await overlappingShifts(
    employee.businessId,
    employee.id,
    shift.date,
    shift.date,
  );
  if (
    conflicts.some((conflict) =>
      overlapsShifts(conflict, shift),
    )
  ) {
    res.status(409).json({ error: "You already have a shift at that time." });
    return;
  }

  await db
    .update(requestsTable)
    .set({ claimantId: employee.id, updatedAt: new Date() })
    .where(eq(requestsTable.id, request.id));
  const result = await getScheduleRequest(request.id, employee.businessId);
  res.json(ClaimTradeResponse.parse(result));
});

router.patch("/requests/:id", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const params = DecideRequestParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = DecideRequestBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [request] = await db
    .select()
    .from(requestsTable)
    .where(
      and(
        eq(requestsTable.id, params.data.id),
        eq(requestsTable.businessId, manager.businessId),
        eq(requestsTable.status, "pending"),
      ),
    )
    .limit(1);
  if (!request) {
    res.status(404).json({ error: "Pending request not found." });
    return;
  }

  let overlapShifts: Awaited<ReturnType<typeof overlappingShifts>> = [];
  if (body.data.status === "approved" && request.type === "time_off") {
    overlapShifts = await overlappingShifts(
      manager.businessId,
      request.requesterId,
      request.startDate,
      request.endDate,
    );
  }

  if (body.data.status === "approved" && request.type === "trade" && request.shiftId) {
    const [shift] = await db
      .select()
      .from(shiftsTable)
      .where(
        and(
          eq(shiftsTable.id, request.shiftId),
          eq(shiftsTable.businessId, manager.businessId),
        ),
      )
      .limit(1);
    if (shift && request.tradeMode === "swap" && request.counterShiftId) {
      const [counterShift] = await db.select().from(shiftsTable).where(and(
        eq(shiftsTable.id, request.counterShiftId),
        eq(shiftsTable.businessId, manager.businessId),
      )).limit(1);
      if (!counterShift || counterShift.memberId === null || shift.memberId === null || counterShift.memberId === shift.memberId) {
        res.status(409).json({ error: "One of the shifts changed before approval." });
        return;
      }
      const requesterConflicts = await overlappingShifts(manager.businessId, request.requesterId, counterShift.date, counterShift.date, counterShift.id);
      const counterConflicts = await overlappingShifts(manager.businessId, counterShift.memberId, shift.date, shift.date, shift.id);
      if (
        requesterConflicts.some(candidate => candidate.id !== shift.id && overlapsShifts(candidate, counterShift)) ||
        counterConflicts.some(candidate => overlapsShifts(candidate, shift))
      ) {
        res.status(409).json({ error: "The swap would create overlapping shifts." });
        return;
      }
      await db.transaction(async tx => {
        await tx.update(shiftsTable).set({ memberId: counterShift.memberId }).where(eq(shiftsTable.id, shift.id));
        await tx.update(shiftsTable).set({ memberId: request.requesterId }).where(eq(shiftsTable.id, counterShift.id));
      });
    } else if (shift) {
      const targetMemberId =
        request.tradeMode === "open_pickup" ? request.claimantId :
        request.tradeMode === "handoff" ? request.recipientId : null;
      if (!targetMemberId) {
        res.status(409).json({ error: "A teammate must be selected before this request can be approved." });
        return;
      }
      overlapShifts = await overlappingShifts(
        manager.businessId,
        targetMemberId,
        shift.date,
        shift.date,
        shift.id,
      );
      const conflict = overlapShifts.some((candidate) =>
        overlapsShifts(candidate, shift),
      );
      if (conflict) {
        res.status(409).json({ error: "The employee who claimed this shift is already scheduled at that time." });
        return;
      }
      await db
        .update(shiftsTable)
        .set({ memberId: targetMemberId })
        .where(eq(shiftsTable.id, shift.id));
    }
  }

  await db
    .update(requestsTable)
    .set({ status: body.data.status, updatedAt: new Date() })
    .where(eq(requestsTable.id, request.id));
  const updated = await getScheduleRequest(request.id, manager.businessId);
  res.json(
    DecideRequestResponse.parse({
      request: updated,
      overlapShifts,
    }),
  );
});

export default router;
