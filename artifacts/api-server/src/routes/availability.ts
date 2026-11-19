import { and, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetAvailabilityQueryParams,
  GetAvailabilityResponse,
  UpdateAvailabilityBody,
  UpdateAvailabilityResponse,
} from "@workspace/api-zod";
import { availabilityTable, db } from "@workspace/db";
import {
  addDays,
  rejectUnauthenticated,
  requireMember,
  weekStartFor,
} from "../lib/slotted";

const router: IRouter = Router();

router.get("/availability", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;

  const params = GetAvailabilityQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const rows = await db
    .select({ date: availabilityTable.date, status: availabilityTable.status })
    .from(availabilityTable)
    .where(
      and(
        eq(availabilityTable.businessId, employee.businessId),
        eq(availabilityTable.memberId, employee.id),
        eq(availabilityTable.weekStart, params.data.weekStart),
      ),
    );
  res.json(
    GetAvailabilityResponse.parse(
      rows.map((row) => ({
        date: row.date,
        status: row.status === "unavailable" ? "unavailable" : "available",
      })),
    ),
  );
});

router.put("/availability", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const employee = await requireMember(userId, res, "employee");
  if (!employee) return;

  const body = UpdateAvailabilityBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const { weekStart, days } = body.data;
  const weekEnd = addDays(weekStart, 6);
  if (
    days.some(
      (day) =>
        day.date < weekStart ||
        day.date > weekEnd ||
        weekStartFor(day.date) !== weekStart,
    )
  ) {
    res.status(400).json({ error: "Availability dates must belong to the selected week." });
    return;
  }

  await db.transaction(async (tx) => {
    for (const day of days) {
      await tx
        .insert(availabilityTable)
        .values({
          businessId: employee.businessId,
          memberId: employee.id,
          weekStart,
          date: day.date,
          status: day.status,
        })
        .onConflictDoUpdate({
          target: [availabilityTable.memberId, availabilityTable.date],
          set: { status: day.status, weekStart, businessId: employee.businessId },
        });
    }
  });

  const rows = await db
    .select({ date: availabilityTable.date, status: availabilityTable.status })
    .from(availabilityTable)
    .where(
      and(
        eq(availabilityTable.businessId, employee.businessId),
        eq(availabilityTable.memberId, employee.id),
        eq(availabilityTable.weekStart, weekStart),
      ),
    );
  res.json(
    UpdateAvailabilityResponse.parse(
      rows.map((row) => ({
        date: row.date,
        status: row.status === "unavailable" ? "unavailable" : "available",
      })),
    ),
  );
});

export default router;
