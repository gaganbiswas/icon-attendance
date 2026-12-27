// Loads a date range for employees and applies the rules to each day.
import { DateTime } from 'luxon';
import { rows } from './db.ts';
import type { Org, User } from './http.ts';
import { photoUrl } from './photos.ts';
import { computeDay, scheduleOn, type DayResult, type Schedule } from './rules.ts';

export interface Punch { photoUrl: string | null; lat: number | null; lng: number | null; accuracy: number | null; address: string | null; mocked: boolean }
export interface Day extends DayResult {
  date: string;
  clockIn: string | null; clockOut: string | null; // ISO instants
  inTime: string | null; outTime: string | null; // HH:MM in the organisation's timezone
  in: Punch | null; out: Punch | null;
  holiday: string | null; leaveType: string | null;
  edited: boolean; editNote: string | null;
  shift: { start: string; end: string; minMinutes: number };
}

const punch = (r: any, side: 'in' | 'out'): Punch => ({
  photoUrl: photoUrl(r[`${side}_photo`]), lat: r[`${side}_lat`], lng: r[`${side}_lng`],
  accuracy: r[`${side}_accuracy`], address: r[`${side}_address`], mocked: r[`${side}_mocked`] ?? false,
});

export async function loadSchedules(userIds: string[]) {
  const map = new Map<string, Schedule[]>();
  for (const s of await rows('SELECT * FROM employee_schedules WHERE user_id = ANY($1) ORDER BY effective_from', [userIds])) {
    map.set(s.user_id, [...(map.get(s.user_id) ?? []), s]);
  }
  return map;
}

export async function loadDays(org: Org, users: User[], from: string, to: string, now = DateTime.now()) {
  const local = now.setZone(org.timezone);
  const ids = users.map((u) => u.id);
  const [schedules, records, holidays, leaves] = await Promise.all([
    loadSchedules(ids),
    rows('SELECT * FROM attendance WHERE org_id = $1 AND user_id = ANY($2) AND date BETWEEN $3 AND $4', [org.id, ids, from, to]),
    rows('SELECT date, name FROM holidays WHERE org_id = $1 AND date BETWEEN $2 AND $3', [org.id, from, to]),
    rows(`SELECT user_id, from_date, to_date, leave_type FROM requests WHERE org_id = $1 AND user_id = ANY($2)
          AND kind = 'leave' AND status = 'approved' AND from_date <= $4 AND to_date >= $3`, [org.id, ids, from, to]),
  ]);
  const recordAt = new Map(records.map((r) => [`${r.user_id} ${r.date}`, r]));
  const holidayAt = new Map(holidays.map((h) => [h.date, h.name as string]));
  const dates: string[] = [];
  for (let d = DateTime.fromISO(from); d.toISODate()! <= to; d = d.plus({ days: 1 })) dates.push(d.toISODate()!);
  const time = (v: Date | null) => (v ? DateTime.fromJSDate(v, { zone: org.timezone }).toFormat('HH:mm') : null);

  return new Map(users.map((user) => {
    const own = schedules.get(user.id)!;
    const ownLeaves = leaves.filter((l) => l.user_id === user.id);
    return [user.id, dates.map((date): Day => {
      const record = recordAt.get(`${user.id} ${date}`);
      const schedule = scheduleOn(own, date);
      const holiday = holidayAt.get(date);
      const leaveType = ownLeaves.find((l) => l.from_date <= date && date <= l.to_date)?.leave_type;
      return {
        date,
        ...computeDay({ date, timezone: org.timezone, now: local, schedule, joinedOn: user.joined_on, leftOn: user.left_on, record, holiday, leaveType }),
        clockIn: record?.clock_in.toISOString() ?? null,
        clockOut: record?.clock_out?.toISOString() ?? null,
        inTime: time(record?.clock_in ?? null),
        outTime: time(record?.clock_out ?? null),
        in: record ? punch(record, 'in') : null,
        out: record?.clock_out ? punch(record, 'out') : null,
        holiday: holiday ?? null,
        leaveType: leaveType ?? null,
        edited: Boolean(record?.edited_at),
        editNote: record?.edit_note ?? null,
        shift: { start: schedule.shift_start, end: schedule.shift_end, minMinutes: schedule.min_minutes },
      };
    })] as const;
  }));
}

/** Totals up to and including `today`. */
export function summarize(days: Day[], today: string) {
  const past = days.filter((d) => d.date <= today);
  const count = (status: Day['status']) => past.filter((d) => d.status === status).length;
  const sum = (key: 'workedMinutes' | 'overtimeMinutes' | 'paidDays') => past.reduce((n, d) => n + d[key], 0);
  return {
    present: count('present'), halfDay: count('half_day'), absent: count('absent'), leave: count('leave'),
    holiday: count('holiday'), weekOff: count('week_off'),
    late: past.filter((d) => d.late).length,
    missedClockOut: past.filter((d) => d.missedClockOut).length,
    workedMinutes: sum('workedMinutes'), overtimeMinutes: sum('overtimeMinutes'), paidDays: sum('paidDays'),
  };
}
export const todayIn = (org: Org) => DateTime.now().setZone(org.timezone).toISODate()!;
