export type Status = 'present' | 'half_day' | 'absent' | 'leave' | 'holiday' | 'week_off' | 'working' | 'pending' | 'upcoming' | 'none';
export interface Punch { photoUrl: string | null; lat: number | null; lng: number | null; accuracy: number | null; address: string | null; mocked: boolean }
export interface Day {
  date: string; status: Status; workedMinutes: number; lateMinutes: number; late: boolean; earlyMinutes: number; overtimeMinutes: number;
  missedClockOut: boolean; offDay: boolean; clockIn: string | null; clockOut: string | null; inTime: string | null; outTime: string | null;
  in: Punch | null; out: Punch | null; holiday: string | null; leaveType: string | null; edited: boolean; editNote: string | null;
  shift: { start: string; end: string; minMinutes: number };
}
export interface Summary {
  present: number; halfDay: number; absent: number; leave: number; holiday: number; weekOff: number; late: number;
  missedClockOut: number; workedMinutes: number; overtimeMinutes: number; paidDays: number;
}
export interface MonthData { days: Day[]; summary: Summary }
export interface Schedule { shift_start: string; shift_end: string; min_minutes: number; week_off: number[] }
export interface User {
  id: string; role: 'superadmin' | 'employee'; name: string; email: string; must_change_password: boolean; active: boolean;
  employee_code: string | null; phone: string | null; designation: string | null; department: string | null; joined_on: string | null;
}
export interface Employee extends User { schedule: Schedule }
export interface Org {
  id: string; name: string; timezone: string; grace_minutes: number; half_day_minutes: number;
  default_shift_start: string; default_shift_end: string; default_min_minutes: number; default_week_off: number[];
}
export interface Holiday { id: string; date: string; name: string }
export interface Request {
  id: string; kind: 'leave' | 'correction'; from_date: string; to_date: string; leave_type: string | null; clock_in: string | null;
  clock_out: string | null; reason: string; status: 'pending' | 'approved' | 'rejected'; admin_note: string | null;
  employee_name?: string; employee_code?: string;
}
export interface Credentials { email: string; password: string; emailSent: boolean }
