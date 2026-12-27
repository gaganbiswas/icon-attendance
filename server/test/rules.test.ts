import assert from 'node:assert/strict';
import test from 'node:test';
import { DateTime } from 'luxon';
import { attendanceDate, computeDay, reminderTimes, scheduleOn, type DayInput, type Schedule } from '../src/rules.ts';

const zone = 'Asia/Kolkata';
const at = (v: string) => DateTime.fromISO(v, { zone });
const nine: Schedule = { effective_from: '2026-01-01', shift_start: '09:00', shift_end: '18:00', min_minutes: 480, week_off: [0] };
const night: Schedule = { ...nine, shift_start: '22:00', shift_end: '06:00', min_minutes: 420 };
// 2026-03-04 is a Wednesday, 2026-03-08 a Sunday.
const day = (over: Partial<DayInput> = {}, times?: [string, string | null]) =>
  computeDay({
    date: '2026-03-04', timezone: zone, now: at('2026-03-20T12:00'), schedule: nine, joinedOn: '2026-01-01', leftOn: null, ...over,
    record: times && { clock_in: at(times[0]).toJSDate(), clock_out: times[1] ? at(times[1]).toJSDate() : null, grace_minutes: 15, half_day_minutes: 240 },
  });

test('present, half day and absent by hours worked', () => {
  assert.equal(day({}, ['2026-03-04T09:00', '2026-03-04T17:00']).status, 'present');
  assert.equal(day({}, ['2026-03-04T09:00', '2026-03-04T16:59']).status, 'half_day');
  assert.equal(day({}, ['2026-03-04T09:00', '2026-03-04T13:00']).status, 'half_day');
  assert.equal(day({}, ['2026-03-04T09:00', '2026-03-04T12:59']).status, 'absent');
  assert.equal(day().status, 'absent');
});
test('grace time: on-time within it, late after it, and it never costs a full day', () => {
  const full = { schedule: { ...nine, min_minutes: 540 } };
  const within = day(full, ['2026-03-04T09:15', '2026-03-04T18:00']);
  assert.deepEqual([within.late, within.status], [false, 'present']);
  const after = day(full, ['2026-03-04T09:16', '2026-03-04T18:00']);
  assert.deepEqual([after.late, after.lateMinutes, after.status], [true, 16, 'half_day']);
});
test('days off, leave, and working on a day off', () => {
  assert.equal(day({ date: '2026-03-08' }).status, 'week_off');
  assert.equal(day({ holiday: 'Holi' }).status, 'holiday');
  assert.deepEqual([day({ leaveType: 'sick' }).status, day({ leaveType: 'sick' }).paidDays], ['leave', 1]);
  assert.equal(day({ leaveType: 'unpaid' }).paidDays, 0);
  assert.equal(day({ date: '2026-03-08', leaveType: 'unpaid' }).status, 'week_off');
  const worked = day({ holiday: 'Holi' }, ['2026-03-04T10:00', '2026-03-04T15:00']);
  assert.deepEqual([worked.status, worked.offDay, worked.paidDays, worked.overtimeMinutes, worked.late], ['half_day', true, 1, 300, false]);
});
test('missed clock-out', () => {
  assert.equal(day({ now: at('2026-03-04T20:00') }, ['2026-03-04T09:00', null]).status, 'working');
  const missed = day({}, ['2026-03-04T09:00', null]);
  assert.deepEqual([missed.status, missed.missedClockOut], ['absent', true]);
});
test('today, future and outside employment', () => {
  assert.equal(day({ now: at('2026-03-04T10:00') }).status, 'pending');
  assert.equal(day({ now: at('2026-03-04T18:00') }).status, 'absent');
  assert.equal(day({ now: at('2026-03-03T10:00') }).status, 'upcoming');
  assert.equal(day({ joinedOn: '2026-03-05' }).status, 'none');
  assert.equal(day({ leftOn: '2026-03-03' }).status, 'none');
});
test('night shift crosses midnight', () => {
  assert.equal(attendanceDate(at('2026-03-05T02:00'), [night]), '2026-03-04');
  assert.equal(attendanceDate(at('2026-03-05T21:50'), [night]), '2026-03-05');
  assert.equal(attendanceDate(at('2026-03-05T02:00'), [nine]), '2026-03-05');
  const r = day({ schedule: night }, ['2026-03-04T22:05', '2026-03-05T06:00']);
  assert.deepEqual([r.status, r.workedMinutes, r.earlyMinutes, r.late], ['present', 475, 0, false]);
});
test('schedules are effective-dated', () => {
  const later = { ...nine, effective_from: '2026-03-10', shift_start: '11:00' };
  assert.equal(scheduleOn([later, nine], '2026-03-09').shift_start, '09:00');
  assert.equal(scheduleOn([later, nine], '2026-03-10').shift_start, '11:00');
  assert.equal(scheduleOn([later, nine], '2025-01-01').shift_start, '09:00');
});
test('clock-out reminders follow the shift and stop at the cutoff', () => {
  const times = (clockIn: string, date: string, s: Schedule) => reminderTimes(at(clockIn).toJSDate(), date, s, zone).map((t) => t.toFormat('dd HH:mm'));
  assert.deepEqual(times('2026-03-04T09:00', '2026-03-04', nine), ['04 18:10', '04 19:00', '04 21:00', '05 00:00']);
  assert.deepEqual(times('2026-03-04T22:00', '2026-03-04', night), ['05 06:10', '05 07:00', '05 09:00', '05 13:00']);
  assert.deepEqual(times('2026-03-04T19:00', '2026-03-04', nine), ['05 03:10', '05 04:00', '05 06:00', '05 10:00']);
  assert.deepEqual(times('2026-03-04T03:30', '2026-03-04', nine), ['04 18:10', '04 18:30']);
});
