import { timeRangeHours } from "../lib/slotted";
import type {
  PayrollExportSourceShift,
  PayrollTimesheetData,
  PayrollTimesheetEmployee,
  PayrollTimesheetShift,
} from "./types";

function dateOnly(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function compareShifts(a: PayrollExportSourceShift, b: PayrollExportSourceShift): number {
  return dateOnly(a.date).localeCompare(dateOnly(b.date))
    || a.startTime.localeCompare(b.startTime)
    || a.endTime.localeCompare(b.endTime);
}

function allocateShiftCosts(
  shifts: PayrollTimesheetShift[],
  rawCosts: number[],
  employeeCostCents: number,
): void {
  if (shifts.length === 0) return;

  const roundedDown = rawCosts.map(Math.floor);
  let centsToAllocate = employeeCostCents - roundedDown.reduce((total, cents) => total + cents, 0);
  const allocationOrder = rawCosts
    .map((cost, index) => ({ index, fraction: cost - Math.floor(cost) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const item of allocationOrder) {
    if (centsToAllocate <= 0) break;
    roundedDown[item.index] += 1;
    centsToAllocate -= 1;
  }
  shifts.forEach((shift, index) => {
    shift.costCents = roundedDown[index];
  });
}

export function buildPayrollTimesheet(
  weekStart: string,
  sourceShifts: PayrollExportSourceShift[],
): PayrollTimesheetData {
  const grouped = new Map<number, PayrollExportSourceShift[]>();
  for (const shift of sourceShifts) {
    const employeeShifts = grouped.get(shift.memberId) ?? [];
    employeeShifts.push(shift);
    grouped.set(shift.memberId, employeeShifts);
  }

  const employees: PayrollTimesheetEmployee[] = [...grouped.entries()]
    .map(([memberId, shifts]) => {
      const sorted = [...shifts].sort(compareShifts);
      const hourlyRateCents = sorted[0]?.hourlyRateCents ?? null;
      let elapsedHours = 0;
      const timesheetShifts = sorted.map((shift): PayrollTimesheetShift => {
        const hours = timeRangeHours(shift.startTime, shift.endTime);
        const regularHours = Math.min(hours, Math.max(0, 40 - elapsedHours));
        const overtimeHours = hours - regularHours;
        elapsedHours += hours;
        const date = dateOnly(shift.date);
        return {
          date,
          startTime: shift.startTime.slice(0, 5),
          endTime: shift.endTime.slice(0, 5),
          position: shift.position,
          hours,
          regularHours,
          overtimeHours,
          costCents: null,
        };
      });
      const totalHours = timesheetShifts.reduce((total, shift) => total + shift.hours, 0);
      const regularHours = Math.min(totalHours, 40);
      const overtimeHours = Math.max(totalHours - 40, 0);
      const lastShift = timesheetShifts[timesheetShifts.length - 1];
      const regularDifference = regularHours - timesheetShifts.reduce((total, shift) => total + shift.regularHours, 0);
      lastShift.regularHours += regularDifference;
      lastShift.overtimeHours = lastShift.hours - lastShift.regularHours;
      const costCents = hourlyRateCents === null
        ? null
        : Math.round(regularHours * hourlyRateCents + overtimeHours * hourlyRateCents * 1.5);
      if (costCents !== null && hourlyRateCents !== null) {
        const rawShiftCosts = timesheetShifts.map((shift) =>
          shift.regularHours * hourlyRateCents
          + shift.overtimeHours * hourlyRateCents * 1.5,
        );
        allocateShiftCosts(timesheetShifts, rawShiftCosts, costCents);
      }

      return {
        memberId,
        employeeName: sorted[0].employeeName,
        email: sorted[0].email,
        hourlyRateCents,
        shifts: timesheetShifts,
        totalHours,
        regularHours,
        overtimeHours,
        costCents,
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName, undefined, { sensitivity: "base" })
      || a.memberId - b.memberId);

  return {
    weekStart,
    employees,
    totalHours: employees.reduce((total, employee) => total + employee.totalHours, 0),
    regularHours: employees.reduce((total, employee) => total + employee.regularHours, 0),
    overtimeHours: employees.reduce((total, employee) => total + employee.overtimeHours, 0),
    costCents: employees.reduce((total, employee) => total + (employee.costCents ?? 0), 0),
  };
}
