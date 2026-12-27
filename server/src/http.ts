import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { DateTime } from 'luxon';
import { row } from './db.ts';
import { hashToken } from './crypto.ts';

export class AppError extends Error {
  statusCode: number;
  code?: string;
  constructor(statusCode: number, message: string, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface Org {
  id: string; name: string; timezone: string; grace_minutes: number; half_day_minutes: number;
  default_shift_start: string; default_shift_end: string; default_min_minutes: number; default_week_off: number[];
}
export interface User {
  id: string; org_id: string; role: 'superadmin' | 'employee'; name: string; email: string;
  must_change_password: boolean; active: boolean; employee_code: string | null; phone: string | null;
  designation: string | null; department: string | null; joined_on: string | null; left_on: string | null;
}
declare module 'fastify' {
  interface FastifyRequest { user: User; org: Org; tokenHash: string }
}

export const USER_COLUMNS = `id, org_id, role, name, email, must_change_password, active, employee_code, phone,
  designation, department, joined_on, left_on`;

/** Loads the signed-in user and their organisation; every later query is scoped to req.org.id. */
export function requireUser(role?: User['role'], allowTemporaryPassword = false) {
  return async (req: FastifyRequest) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new AppError(401, 'Please sign in.');
    req.tokenHash = hashToken(token);
    const session = await row(
      `UPDATE sessions SET expires_at = now() + interval '30 days'
       WHERE token_hash = $1 AND expires_at > now() RETURNING user_id`, [req.tokenHash]);
    const user = session && (await row<User>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1 AND active`, [session.user_id]));
    if (!user) throw new AppError(401, 'Your session has ended. Please sign in again.');
    if (role && user.role !== role) throw new AppError(403, 'You do not have access to this.');
    if (user.must_change_password && !allowTemporaryPassword) {
      throw new AppError(403, 'Choose a new password first.', 'PASSWORD_CHANGE_REQUIRED');
    }
    req.user = user;
    req.org = (await row<Org>('SELECT * FROM organizations WHERE id = $1', [user.org_id]))!;
  };
}

export const isUniqueViolation = (error: any, constraint?: string) =>
  error?.code === '23505' && (!constraint || error.constraint === constraint);

export const zText = (max: number) => z.string().trim().min(1).max(max);
export const zOptional = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const zEmail = z.string().trim().toLowerCase().pipe(z.email().max(200));
export const zPassword = z.string().min(8, 'Use at least 8 characters.').max(200);
export const zDate = z.string().refine((v) => /^20\d\d-\d\d-\d\d$/.test(v) && DateTime.fromISO(v).isValid, 'Not a valid date.');
export const zMonth = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/, 'Use YYYY-MM.');
export const zTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM.');
export const zWeekOff = z.array(z.number().int().min(0).max(6)).max(6).transform((v) => [...new Set(v)].sort());
export const zId = z.object({ id: z.uuid() });

export function monthRange(month: string) {
  const start = DateTime.fromISO(`${month}-01`);
  return { from: start.toISODate()!, to: start.endOf('month').toISODate()! };
}
