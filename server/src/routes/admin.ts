import type { FastifyInstance } from 'fastify';
import { DateTime, IANAZone } from 'luxon';
import { z } from 'zod';
import { loadDays, loadSchedules, summarize, todayIn } from '../attendance.ts';
import { hashPassword, temporaryPassword } from '../crypto.ts';
import { row, rows, tx, type Db } from '../db.ts';
import { buildWorkbook } from '../export.ts';
import {
  AppError, isUniqueViolation, monthRange, requireUser, USER_COLUMNS, zDate, zEmail, zId, zMonth, zOptional, zText, zTime, zWeekOff,
  type Org, type User,
} from '../http.ts';
import { sendCredentials } from '../mail.ts';
import { scheduleOn } from '../rules.ts';

const zSchedule = z.object({ shiftStart: zTime, shiftEnd: zTime, minMinutes: z.number().int().min(30).max(960), weekOff: zWeekOff })
  .refine((s) => s.shiftStart !== s.shiftEnd, 'The shift cannot start and end at the same time.')
  .refine((s) => {
    const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    return s.minMinutes <= (m(s.shiftEnd) - m(s.shiftStart) + 1440) % 1440;
  }, 'Minimum working hours are longer than the shift.');
const zEmployee = z.object({
  name: zText(120), email: zEmail, employeeCode: zText(40), phone: zOptional(30), designation: zOptional(80), department: zOptional(80),
  joinedOn: zDate, schedule: zSchedule,
});

async function findEmployee(org: Org, id: string) {
  const user = await row<User>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1 AND org_id = $2 AND role = 'employee'`, [id, org.id]);
  if (!user) throw new AppError(404, 'Employee not found.');
  return user;
}

const saveSchedule = (userId: string, from: string, s: z.infer<typeof zSchedule>, db: Db) =>
  rows(
    `INSERT INTO employee_schedules (user_id, effective_from, shift_start, shift_end, min_minutes, week_off) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (user_id, effective_from) DO UPDATE SET shift_start = excluded.shift_start, shift_end = excluded.shift_end,
       min_minutes = excluded.min_minutes, week_off = excluded.week_off`,
    [userId, from, s.shiftStart, s.shiftEnd, s.minMinutes, s.weekOff], db);

function duplicateMessage(error: unknown): never {
  if (isUniqueViolation(error, 'users_email_key')) throw new AppError(409, 'This email already has an account.');
  if (isUniqueViolation(error, 'users_code_key')) throw new AppError(409, 'This employee ID is already used.');
  throw error;
}

/** Sets a day's times by hand and keeps the previous values. A clock-out before the clock-in means the next day. */
async function setAttendance(db: Db, org: Org, admin: User, userId: string, date: string, clockIn: string, clockOut: string | null, note: string) {
  const at = (time: string) => DateTime.fromISO(`${date}T${time}`, { zone: org.timezone });
  const start = at(clockIn);
  let end = clockOut ? at(clockOut) : null;
  if (end && end <= start) end = end.plus({ days: 1 });
  if (start > DateTime.now() || (end && end > DateTime.now())) throw new AppError(400, 'Attendance times cannot be in the future.');
  const old = await row('SELECT clock_in, clock_out FROM attendance WHERE user_id = $1 AND date = $2 FOR UPDATE', [userId, date], db);
  const times = [start.toJSDate(), end?.toJSDate() ?? null];
  await rows(
    `INSERT INTO attendance (org_id, user_id, date, clock_in, clock_out, grace_minutes, half_day_minutes, edited_at, edit_note)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8)
     ON CONFLICT (user_id, date) DO UPDATE SET clock_in = excluded.clock_in, clock_out = excluded.clock_out, edited_at = now(), edit_note = excluded.edit_note`,
    [org.id, userId, date, ...times, org.grace_minutes, org.half_day_minutes, note], db);
  await rows(
    `INSERT INTO attendance_edits (org_id, user_id, date, edited_by, old_clock_in, old_clock_out, new_clock_in, new_clock_out, note)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [org.id, userId, date, admin.id, old?.clock_in ?? null, old?.clock_out ?? null, ...times, note], db);
}

export function adminRoutes(app: FastifyInstance) {
  const auth = { preHandler: requireUser('superadmin') };

  app.get('/admin/dashboard', auth, async (req) => {
    const date = z.object({ date: zDate.optional() }).parse(req.query).date ?? todayIn(req.org);
    const users = await rows<User>(
      `SELECT ${USER_COLUMNS} FROM users WHERE org_id = $1 AND role = 'employee' AND (left_on IS NULL OR left_on >= $2) ORDER BY name`, [req.org.id, date]);
    const days = await loadDays(req.org, users, date, date);
    const pending = await row(`SELECT count(*)::int AS n FROM requests WHERE org_id = $1 AND status = 'pending'`, [req.org.id]);
    const holiday = await row('SELECT name FROM holidays WHERE org_id = $1 AND date = $2', [req.org.id, date]);
    return {
      date, today: todayIn(req.org), holiday: holiday?.name ?? null, pendingRequests: pending.n,
      employees: users.map((u) => ({ id: u.id, name: u.name, designation: u.designation, employeeCode: u.employee_code, day: days.get(u.id)![0] }))
        .filter((e) => e.day.status !== 'none'),
    };
  });

  app.get('/admin/employees', auth, async (req) => {
    const users = await rows<User>(`SELECT ${USER_COLUMNS} FROM users WHERE org_id = $1 AND role = 'employee' ORDER BY active DESC, name`, [req.org.id]);
    const schedules = await loadSchedules(users.map((u) => u.id));
    return { employees: users.map((u) => ({ ...u, schedule: scheduleOn(schedules.get(u.id)!, todayIn(req.org)) })) };
  });

  app.post('/admin/employees', auth, async (req) => {
    const body = zEmployee.parse(req.body);
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    const id = await tx(async (db) => {
      const user = await row(
        `INSERT INTO users (org_id, role, name, email, password_hash, must_change_password, employee_code, phone, designation, department, joined_on)
         VALUES ($1, 'employee', $2, $3, $4, true, $5, $6, $7, $8, $9) RETURNING id`,
        [req.org.id, body.name, body.email, hash, body.employeeCode, body.phone, body.designation, body.department, body.joinedOn], db);
      await saveSchedule(user.id, body.joinedOn, body.schedule, db);
      return user.id as string;
    }).catch(duplicateMessage);
    return { id, email: body.email, password, emailSent: await sendCredentials(body.email, body.name, req.org.name, password, false) };
  });

  app.get('/admin/employees/:id', auth, async (req) => {
    const user = await findEmployee(req.org, zId.parse(req.params).id);
    const schedules = (await loadSchedules([user.id])).get(user.id)!;
    return { employee: { ...user, schedule: scheduleOn(schedules, todayIn(req.org)) } };
  });

  app.put('/admin/employees/:id', auth, async (req) => {
    const user = await findEmployee(req.org, zId.parse(req.params).id);
    const body = zEmployee.extend({ scheduleFrom: zDate }).parse(req.body);
    await tx(async (db) => {
      await rows(
        `UPDATE users SET name = $2, email = $3, employee_code = $4, phone = $5, designation = $6, department = $7, joined_on = $8 WHERE id = $1`,
        [user.id, body.name, body.email, body.employeeCode, body.phone, body.designation, body.department, body.joinedOn], db);
      const current = scheduleOn((await loadSchedules([user.id])).get(user.id)!, body.scheduleFrom);
      const s = body.schedule;
      const same = current.shift_start === s.shiftStart && current.shift_end === s.shiftEnd &&
        current.min_minutes === s.minMinutes && current.week_off.join() === s.weekOff.join();
      if (!same) await saveSchedule(user.id, body.scheduleFrom, s, db);
    }).catch(duplicateMessage);
    return { ok: true };
  });

  app.post('/admin/employees/:id/active', auth, async (req) => {
    const user = await findEmployee(req.org, zId.parse(req.params).id);
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    await tx(async (db) => {
      await rows('UPDATE users SET active = $2, left_on = $3 WHERE id = $1', [user.id, active, active ? null : todayIn(req.org)], db);
      if (!active) await rows('DELETE FROM sessions WHERE user_id = $1', [user.id], db);
    });
    return { ok: true };
  });

  app.post('/admin/employees/:id/reset-password', auth, async (req) => {
    const user = await findEmployee(req.org, zId.parse(req.params).id);
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    await tx(async (db) => {
      await rows('UPDATE users SET password_hash = $2, must_change_password = true WHERE id = $1', [user.id, hash], db);
      await rows('DELETE FROM sessions WHERE user_id = $1', [user.id], db);
    });
    return { email: user.email, password, emailSent: await sendCredentials(user.email, user.name, req.org.name, password, true) };
  });

  app.get('/admin/employees/:id/month', auth, async (req) => {
    const user = await findEmployee(req.org, zId.parse(req.params).id);
    const { month } = z.object({ month: zMonth }).parse(req.query);
    const { from, to } = monthRange(month);
    const days = (await loadDays(req.org, [user], from, to)).get(user.id)!;
    return { days, summary: summarize(days, todayIn(req.org)) };
  });

  const zDay = z.object({ id: z.uuid(), date: zDate });
  app.put('/admin/employees/:id/attendance/:date', auth, async (req) => {
    const { id, date } = zDay.parse(req.params);
    const user = await findEmployee(req.org, id);
    const body = z.object({ clockIn: zTime, clockOut: zTime.nullable(), note: zText(300) }).parse(req.body);
    await tx((db) => setAttendance(db, req.org, req.user, user.id, date, body.clockIn, body.clockOut, body.note));
    return { ok: true };
  });

  app.get('/admin/requests', auth, async (req) => ({
    requests: await rows(
      `SELECT r.*, u.name AS employee_name, u.employee_code FROM requests r JOIN users u ON u.id = r.user_id
       WHERE r.org_id = $1 ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 300`, [req.org.id]),
  }));

  app.post('/admin/requests/:id/decision', auth, async (req) => {
    const { id } = zId.parse(req.params);
    const body = z.object({ approve: z.boolean(), note: zOptional(300) }).parse(req.body);
    await tx(async (db) => {
      const request = await row('SELECT * FROM requests WHERE id = $1 AND org_id = $2 FOR UPDATE', [id, req.org.id], db);
      if (!request) throw new AppError(404, 'Request not found.');
      // Approved leave may still be cancelled later; an applied correction is changed by editing the day.
      const cancelling = request.kind === 'leave' && request.status === 'approved' && !body.approve;
      if (request.status !== 'pending' && !cancelling) throw new AppError(409, 'This request has already been decided.');
      if (body.approve && request.kind === 'correction') {
        await setAttendance(db, req.org, req.user, request.user_id, request.from_date, request.clock_in, request.clock_out, `Correction request: ${request.reason}`);
      }
      await rows('UPDATE requests SET status = $2, admin_note = $3, decided_at = now() WHERE id = $1', [id, body.approve ? 'approved' : 'rejected', body.note], db);
    });
    return { ok: true };
  });

  app.post('/admin/holidays', auth, async (req) => {
    const { holidays } = z.object({ holidays: z.array(z.object({ date: zDate, name: zText(100) })).min(1).max(100) }).parse(req.body);
    await tx(async (db) => {
      for (const h of holidays) {
        await rows('INSERT INTO holidays (org_id, date, name) VALUES ($1, $2, $3) ON CONFLICT (org_id, date) DO UPDATE SET name = excluded.name', [req.org.id, h.date, h.name], db);
      }
    });
    return { ok: true };
  });
  app.delete('/admin/holidays/:id', auth, async (req) => {
    await rows('DELETE FROM holidays WHERE id = $1 AND org_id = $2', [zId.parse(req.params).id, req.org.id]);
    return { ok: true };
  });

  app.put('/admin/org', auth, async (req) => {
    const body = z.object({
      name: zText(120), timezone: z.string().refine((v) => IANAZone.isValidZone(v), 'Unknown timezone. Example: Asia/Kolkata'),
      graceMinutes: z.number().int().min(0).max(240), halfDayMinutes: z.number().int().min(30).max(720), defaults: zSchedule,
    }).refine((b) => b.halfDayMinutes < b.defaults.minMinutes, 'Half-day hours must be less than the full-day minimum.').parse(req.body);
    await tx(async (db) => {
      await rows(
        `UPDATE organizations SET name = $2, timezone = $3, grace_minutes = $4, half_day_minutes = $5,
           default_shift_start = $6, default_shift_end = $7, default_min_minutes = $8, default_week_off = $9 WHERE id = $1`,
        [req.org.id, body.name, body.timezone, body.graceMinutes, body.halfDayMinutes,
          body.defaults.shiftStart, body.defaults.shiftEnd, body.defaults.minMinutes, body.defaults.weekOff], db);
      // New rules count from today; earlier days keep the rules they were recorded under.
      await rows('UPDATE attendance SET grace_minutes = $2, half_day_minutes = $3 WHERE org_id = $1 AND date >= $4',
        [req.org.id, body.graceMinutes, body.halfDayMinutes, todayIn(req.org)], db);
    });
    return { ok: true };
  });

  app.get('/admin/export', auth, async (req, reply) => {
    const { month } = z.object({ month: zMonth }).parse(req.query);
    const { from, to } = monthRange(month);
    const users = await rows<User>(
      `SELECT ${USER_COLUMNS} FROM users WHERE org_id = $1 AND role = 'employee' AND (joined_on IS NULL OR joined_on <= $3)
       AND (left_on IS NULL OR left_on >= $2) ORDER BY name`, [req.org.id, from, to]);
    const data = await buildWorkbook(req.org, users, await loadDays(req.org, users, from, to), month, todayIn(req.org));
    return reply
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('content-disposition', `attachment; filename="attendance-${month}.xlsx"`)
      .send(data);
  });
}
