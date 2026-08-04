export type HolidayType = "PUBLIC" | "RELIGIOUS" | "COMPANY" | "OTHER";

export interface HolidayCalendarEntry {
  id: number;
  date: string;
  year: number;
  name: string;
  type: HolidayType;
  paid: boolean;
  active: boolean;
  source_label: string | null;
  created_at: string;
  updated_at: string;
}

export interface ImportHolidaysResult {
  year: number;
  imported: number;
  replaced: boolean;
}

export interface MonthlyCalendarSummary {
  year: number;
  month: number;
  policy: {
    labor_days: "MONDAY_TO_FRIDAY";
    saturdays: "EXCLUDED";
    payable_non_working_days: "SUNDAYS_AND_PAID_ACTIVE_WEEKDAY_HOLIDAYS";
  };
  labor_days_count: number;
  sundays_count: number;
  saturdays_excluded_count: number;
  paid_weekday_holidays_count: number;
  ignored_saturday_holidays_count: number;
  payable_non_working_days_count: number;
  labor_days: string[];
  sundays: string[];
  saturdays_excluded: string[];
  paid_weekday_holidays: HolidayCalendarEntry[];
  ignored_saturday_holidays: HolidayCalendarEntry[];
  payable_non_working_days: string[];
}
