import type { FastifyInstance } from 'fastify';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { loadDays, loadSchedules, summarize, todayIn } from '../attendance.ts';
import { row, rows } from '../db.ts';
import { AppError, isUniqueViolation, monthRange, requireUser, zDate, zId, zMonth, zText, zTime, type Org, type User } from '../http.ts';
import { deletePhoto, savePhoto } from '../photos.ts';
import { attendanceDate, isOpen, reminderTimes, scheduleOn } from '../rules.ts';

/** The record to clock out of, or else the date a new clock-in would belong to. */
async function currentState(org: Org, user: User) {
  const now = DateTime.now().setZone(org.timezone);
  const open = await row(
    'SELECT id, date, clock_in FROM attendance WHERE user_id = $1 AND clock_out IS NULL ORDER BY clock_in DESC LIMIT 1', [user.id]);
  if (open && isOpen(open.clock_in, now)) return { open, date: open.date as string };
  const schedules = (await loadSchedules([user.id])).get(user.id)!;
  return { open: undefined, date: attendanceDate(now, schedules) };
}

/** Future clock-out reminders for the phone to schedule; empty unless clocked in. */
async function clockOutReminders(org: Org, user: User) {
  const { open, date } = await currentState(org, user);
  if (!open) return [];
  const schedules = (await loadSchedules([user.id])).get(user.id)!;
  return reminderTimes(open.clock_in, date, scheduleOn(schedules, date), org.timezone)
    .filter((t) => t > DateTime.now()).map((t) => t.toUTC().toISO()!);
}

export function employeeRoutes(app: FastifyInstance) {
  const auth = { preHandler: requireUser('employee') };

  app.get('/attendance/today', auth, async (req) => {
    const { date } = await currentState(req.org, req.user);
    const day = (await loadDays(req.org, [req.user], date, date)).get(req.user.id)![0];
    const schedules = (await loadSchedules([req.user.id])).get(req.user.id)!;
    return { now: new Date().toISOString(), day, weekOff: scheduleOn(schedules, date).week_off, reminders: await clockOutReminders(req.org, req.user) };
  });

  app.post('/attendance/clock', { ...auth, bodyLimit: 8 * 1024 * 1024 }, async (req) => {
    const body = z.object({
      action: z.enum(['in', 'out']),
      photo: z.string().min(100, 'A photo is required.'),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracy: z.number().nonnegative().nullish(),
      address: z.string().trim().max(300).nullish(),
      mocked: z.boolean().default(false),
    }).parse(req.body);
    const { org, user } = req;
    const { open, date } = await currentState(org, user);
    if (body.action === 'in' && open) throw new AppError(409, 'You are already clocked in.');
    if (body.action === 'out' && !open) throw new AppError(409, 'You are not clocked in.');
    if (user.joined_on && date < user.joined_on) throw new AppError(409, `Your joining date is ${user.joined_on}.`);

    const photo = await savePhoto(body.photo);
    const place = [photo, body.lat, body.lng, body.accuracy ?? null, body.address || null, body.mocked];
    try {
      const saved = open
        ? await row(
            `UPDATE attendance SET clock_out = now(), out_photo = $2, out_lat = $3, out_lng = $4, out_accuracy = $5, out_address = $6, out_mocked = $7
             WHERE id = $1 AND clock_out IS NULL RETURNING id`, [open.id, ...place])
        : await row(
            `INSERT INTO attendance (org_id, user_id, date, grace_minutes, half_day_minutes, clock_in, in_photo, in_lat, in_lng, in_accuracy, in_address, in_mocked)
             VALUES ($1, $2, $3, $4, $5, now(), $6, $7, $8, $9, $10, $11) RETURNING id`,
            [org.id, user.id, date, org.grace_minutes, org.half_day_minutes, ...place]);
      if (!saved) throw new AppError(409, 'You have already clocked out.');
    } catch (error) {
      await deletePhoto(photo);
      if (isUniqueViolation(error)) throw new AppError(409, 'Your attendance for today is already complete.');
      throw error;
    }
    return { reminders: await clockOutReminders(org, user) };
  });

  app.get('/attendance/month', auth, async (req) => {
    const { month } = z.object({ month: zMonth }).parse(req.query);
    const { from, to } = monthRange(month);
    const days = (await loadDays(req.org, [req.user], from, to)).get(req.user.id)!;
    return { days, summary: summarize(days, todayIn(req.org)) };
  });

  app.get('/requests', auth, async (req) => ({
    requests: await rows('SELECT * FROM requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200', [req.user.id]),
  }));

  app.post('/requests', auth, async (req) => {
    const body = z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('leave'), from: zDate, to: zDate, leaveType: z.enum(['casual', 'sick', 'earned', 'unpaid']), reason: zText(500),
      }).refine((b) => b.to >= b.from, 'The end date is before the start date.')
        .refine((b) => DateTime.fromISO(b.to).diff(DateTime.fromISO(b.from), 'days').days < 180, 'Leave can be at most 180 days.'),
      z.object({ kind: z.literal('correction'), date: zDate, clockIn: zTime, clockOut: zTime, reason: zText(500) })
        .refine((b) => b.clockIn !== b.clockOut, 'Clock-in and clock-out cannot be the same.'),
    ]).parse(req.body);
    if (body.kind === 'correction') {
      if (body.date > todayIn(req.org)) throw new AppError(400, 'You can only correct past days.');
      const duplicate = await row(
        `SELECT 1 FROM requests WHERE user_id = $1 AND kind = 'correction' AND from_date = $2 AND status = 'pending'`, [req.user.id, body.date]);
      if (duplicate) throw new AppError(409, 'You already have a pending correction for this day.');
      await rows(
        `INSERT INTO requests (org_id, user_id, kind, from_date, to_date, clock_in, clock_out, reason) VALUES ($1, $2, 'correction', $3, $3, $4, $5, $6)`,
        [req.org.id, req.user.id, body.date, body.clockIn, body.clockOut, body.reason]);
    } else {
      const overlap = await row(
        `SELECT 1 FROM requests WHERE user_id = $1 AND kind = 'leave' AND status <> 'rejected' AND from_date <= $3 AND to_date >= $2`,
        [req.user.id, body.from, body.to]);
      if (overlap) throw new AppError(409, 'You already have a leave request covering some of these days.');
      await rows(
        `INSERT INTO requests (org_id, user_id, kind, from_date, to_date, leave_type, reason) VALUES ($1, $2, 'leave', $3, $4, $5, $6)`,
        [req.org.id, req.user.id, body.from, body.to, body.leaveType, body.reason]);
    }
    return { ok: true };
  });

  app.delete('/requests/:id', auth, async (req) => {
    const { id } = zId.parse(req.params);
    const gone = await row(`DELETE FROM requests WHERE id = $1 AND user_id = $2 AND status = 'pending' RETURNING id`, [id, req.user.id]);
    if (!gone) throw new AppError(409, 'Only pending requests can be withdrawn.');
    return { ok: true };
  });

  app.get('/holidays', { preHandler: requireUser() }, async (req) => {
    const { year } = z.object({ year: z.coerce.number().int().min(2000).max(2099) }).parse(req.query);
    return { holidays: await rows('SELECT id, date, name FROM holidays WHERE org_id = $1 AND date BETWEEN $2 AND $3 ORDER BY date', [req.org.id, `${year}-01-01`, `${year}-12-31`]) };
  });
}
