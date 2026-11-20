import type { PayrollExportFormat, PayrollTimesheetData } from "./types";

const headers = [
  "Employee",
  "Email",
  "Date",
  "Position",
  "Start",
  "End",
  "Hours",
  "Hourly rate",
  "Regular hours",
  "Overtime hours",
  "Cost",
];

function csvField(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function hours(value: number): string {
  return value.toFixed(2);
}

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

function row(values: Array<string | number>): string {
  return values.map(csvField).join(",");
}

function renderTimesheet(data: PayrollTimesheetData): string {
  const rows = [row(headers)];
  for (const employee of data.employees) {
    const rate = employee.hourlyRateCents === null ? "" : money(employee.hourlyRateCents);
    for (const shift of employee.shifts) {
      rows.push(row([
        employee.employeeName,
        employee.email,
        shift.date,
        shift.position,
        shift.startTime,
        shift.endTime,
        hours(shift.hours),
        rate,
        hours(shift.regularHours),
        hours(shift.overtimeHours),
        shift.costCents === null ? "" : money(shift.costCents),
      ]));
    }
    rows.push(row([
      `${employee.employeeName} subtotal`,
      "",
      "",
      "",
      "",
      "",
      hours(employee.totalHours),
      "",
      hours(employee.regularHours),
      hours(employee.overtimeHours),
      employee.costCents === null ? "" : money(employee.costCents),
    ]));
  }
  rows.push(row([
    "Grand total",
    "",
    "",
    "",
    "",
    "",
    hours(data.totalHours),
    "",
    hours(data.regularHours),
    hours(data.overtimeHours),
    money(data.costCents),
  ]));
  return `${rows.join("\r\n")}\r\n`;
}

export const csvPayrollExport: PayrollExportFormat = {
  id: "csv",
  contentType: "text/csv; charset=utf-8",
  extension: "csv",
  render: renderTimesheet,
};
