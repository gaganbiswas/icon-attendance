// The attendance rules: turns a day's facts into a status. Pure, no database access.
import { DateTime } from 'luxon';

/** An open clock-in older than this can no longer be clocked out by the employee. */
export const MAX_OPEN_HOURS = 16;

export type Status =
  | 'present' | 'half_day' | 'absent' | 'leave' | 'holiday' | 'week_off'
  | 'working' // clocked in, not out yet
  | 'pending' // today, shift not over, not clocked in yet
  | 'upcoming' // future working day
  | 'none'; // before joining or after leaving

export interface Schedule {
  effective_from: string;
  shift_start: string;
  shift_end: string;
  min_minutes: number;
  week_off: number[];
}
export interface DayInput {
  date: string;
  timezone: string;
  now: DateTime;
  schedule: Schedule;
  joinedOn: string | null;
  leftOn: string | null;
  record?: { clock_in: Date; clock_out: Date | null; grace_minutes: number; half_day_minutes: number };
  holiday?: string;
  leaveType?: string;
}
export interface DayResult {
  status: Status;
  workedMinutes: number;
  lateMinutes: number;
  late: boolean;
  earlyMinutes: number;
  overtimeMinutes: number;
  missedClockOut: boolean;
  /** Worked on a holiday or week off. */
  offDay: boolean;
  /** 0, 0.5 or 1. */
  paidDays: number;
}

/** The schedule in force on a date (schedules in any order). */
export function scheduleOn(schedules: Schedule[], date: string): Schedule {
  const sorted = [...schedules].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  return sorted.findLast((s) => s.effective_from <= date) ?? sorted[0];
}

export function shiftTimes(date: string, s: Pick<Schedule, 'shift_start' | 'shift_end'>, timezone: string) {
  const start = DateTime.fromISO(`${date}T${s.shift_start}`, { zone: timezone });
  const end = DateTime.fromISO(`${date}T${s.shift_end}`, { zone: timezone });
  return { start, end: s.shift_end <= s.shift_start ? end.plus({ days: 1 }) : end };
}

/** Which attendance date a clock-in belongs to. After midnight in a night shift it is still the previous day. */
export function attendanceDate(now: DateTime, schedules: Schedule[]): string {
  const today = now.toISODate()!;
  const yesterday = now.minus({ days: 1 }).toISODate()!;
  const s = scheduleOn(schedules, yesterday);
  const overnight = s.shift_end <= s.shift_start;
  return overnight && now < shiftTimes(yesterday, s, now.zoneName!).end ? yesterday : today;
}

/**
 * When to remind somebody who is still clocked in: 10 minutes, 1 hour and 3 hours after they were due to leave,
 * and an hour before the clock-out closes. Whoever started after the shift ended is due once the minimum hours are done.
 */
export function reminderTimes(clockIn: Date, date: string, schedule: Schedule, timezone: string): DateTime[] {
  const start = DateTime.fromJSDate(clockIn, { zone: timezone });
  const shiftEnd = shiftTimes(date, schedule, timezone).end;
  const due = start < shiftEnd ? shiftEnd : start.plus({ minutes: schedule.min_minutes });
  const last = start.plus({ hours: MAX_OPEN_HOURS - 1 });
  return [...[10, 60, 180].map((minutes) => due.plus({ minutes })).filter((t) => t < last), last];
}

export const isOpen = (clockIn: Date, now: DateTime) =>
  now.toMillis() - clockIn.getTime() < MAX_OPEN_HOURS * 3_600_000;

export function computeDay(input: DayInput): DayResult {
  const { date, now, schedule, record, holiday, leaveType } = input;
  const result: DayResult = {
    status: 'none', workedMinutes: 0, lateMinutes: 0, late: false, earlyMinutes: 0,
    overtimeMinutes: 0, missedClockOut: false, offDay: false, paidDays: 0,
  };
  const today = now.toISODate()!;
  const isWeekOff = schedule.week_off.includes(DateTime.fromISO(date).weekday % 7); // 0 = Sunday
  const off: Status | null = holiday ? 'holiday' : isWeekOff ? 'week_off' : null;

  if (record) {
    const shift = shiftTimes(date, schedule, input.timezone);
    result.offDay = off !== null;
    if (!off) {
      result.lateMinutes = Math.max(0, Math.floor((record.clock_in.getTime() - shift.start.toMillis()) / 60_000));
      result.late = result.lateMinutes > record.grace_minutes;
    }
    if (!record.clock_out) {
      if (isOpen(record.clock_in, now)) {
        result.status = 'working';
        result.workedMinutes = Math.max(0, Math.floor((now.toMillis() - record.clock_in.getTime()) / 60_000));
        return result;
      }
      result.missedClockOut = true;
      result.status = off ?? 'absent';
      result.paidDays = off ? 1 : 0;
      return result;
    }
    const worked = Math.floor((record.clock_out.getTime() - record.clock_in.getTime()) / 60_000);
    result.workedMinutes = worked;
    // Arriving within the grace time must not cost a full day, so those minutes are forgiven.
    const forgiven = result.late ? 0 : result.lateMinutes;
    result.status =
      worked >= schedule.min_minutes - forgiven ? 'present'
      : worked >= record.half_day_minutes ? 'half_day'
      : (off ?? 'absent');
    if (off) {
      result.overtimeMinutes = worked;
      result.paidDays = 1;
    } else {
      result.earlyMinutes = Math.max(0, Math.floor((shift.end.toMillis() - record.clock_out.getTime()) / 60_000));
      result.overtimeMinutes = Math.max(0, worked - schedule.min_minutes);
      result.paidDays = result.status === 'present' ? 1 : result.status === 'half_day' ? 0.5 : 0;
    }
    return result;
  }

  if ((input.joinedOn && date < input.joinedOn) || (input.leftOn && date > input.leftOn)) return result;
  if (off) return { ...result, status: off, paidDays: 1 };
  if (leaveType) return { ...result, status: 'leave', paidDays: leaveType === 'unpaid' ? 0 : 1 };
  if (date > today) return { ...result, status: 'upcoming' };
  if (now < shiftTimes(date, schedule, input.timezone).end) return { ...result, status: 'pending' };
  return { ...result, status: 'absent' };
}
