import { and, eq, gte, isNotNull, lte } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { ExportTimesheetCsvQueryParams } from "@workspace/api-zod";
import { db, membersTable, shiftsTable } from "@workspace/db";
import { addDays, rejectUnauthenticated, requireMember } from "../lib/slotted";
import { buildPayrollTimesheet, getPayrollExportFormat } from "../payroll-export";

const router: IRouter = Router();

router.get("/timesheets/export.csv", async (req, res): Promise<void> => {
  const userId = rejectUnauthenticated(req, res);
  if (!userId) return;
  const manager = await requireMember(userId, res, "manager");
  if (!manager) return;

  const params = ExportTimesheetCsvQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const { weekStart } = params.data;
  const weekEnd = addDays(weekStart, 6);
  const assignedShifts = await db
    .select({
      memberId: membersTable.id,
      employeeName: membersTable.name,
      email: membersTable.email,
      hourlyRateCents: membersTable.hourlyRateCents,
      date: shiftsTable.date,
      startTime: shiftsTable.startTime,
      endTime: shiftsTable.endTime,
      position: shiftsTable.position,
    })
    .from(shiftsTable)
    .innerJoin(membersTable, eq(shiftsTable.memberId, membersTable.id))
    .where(and(
      eq(shiftsTable.businessId, manager.businessId),
      eq(shiftsTable.isOpen, false),
      isNotNull(shiftsTable.memberId),
      gte(shiftsTable.date, weekStart),
      lte(shiftsTable.date, weekEnd),
    ));
  const format = getPayrollExportFormat("csv");
  if (!format) {
    res.status(500).json({ error: "The CSV timesheet format is unavailable." });
    return;
  }

  const data = buildPayrollTimesheet(weekStart, assignedShifts);
  const csv = format.render(data);
  res
    .status(200)
    .setHeader("Content-Type", format.contentType)
    .setHeader(
      "Content-Disposition",
      `attachment; filename="remise-timesheet-${weekStart}.${format.extension}"`,
    )
    .send(csv);
});

export default router;
