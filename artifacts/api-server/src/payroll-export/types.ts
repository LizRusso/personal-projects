export interface PayrollExportSourceShift {
  memberId: number;
  employeeName: string;
  email: string;
  hourlyRateCents: number | null;
  date: string | Date;
  startTime: string;
  endTime: string;
  position: string;
}

export interface PayrollTimesheetShift {
  date: string;
  startTime: string;
  endTime: string;
  position: string;
  hours: number;
  regularHours: number;
  overtimeHours: number;
  costCents: number | null;
}

export interface PayrollTimesheetEmployee {
  memberId: number;
  employeeName: string;
  email: string;
  hourlyRateCents: number | null;
  shifts: PayrollTimesheetShift[];
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  costCents: number | null;
}

export interface PayrollTimesheetData {
  weekStart: string;
  employees: PayrollTimesheetEmployee[];
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  costCents: number;
}

export interface PayrollExportFormat {
  readonly id: string;
  readonly contentType: string;
  readonly extension: string;
  render(data: PayrollTimesheetData): string;
}
