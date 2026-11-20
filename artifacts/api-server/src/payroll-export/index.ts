import { csvPayrollExport } from "./csv";
import type { PayrollExportFormat } from "./types";

const formats: Record<string, PayrollExportFormat> = {
  csv: csvPayrollExport,
};

export function getPayrollExportFormat(formatId: string): PayrollExportFormat | undefined {
  return formats[formatId];
}

export { buildPayrollTimesheet } from "./build-timesheet";
export type {
  PayrollExportFormat,
  PayrollExportSourceShift,
  PayrollTimesheetData,
} from "./types";
