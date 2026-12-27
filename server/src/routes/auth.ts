import type { FastifyInstance, FastifyRequest } from 'fastify';
import { IANAZone } from 'luxon';
import { z } from 'zod';
import { hashPassword, hashToken, newResetCode, newToken, safeEqual, verifyPassword } from '../crypto.ts';
import { row, rows, tx, type Db } from '../db.ts';
import { AppError, isUniqueViolation, requireUser, zEmail, zPassword, zText } from '../http.ts';
import { sendResetCode } from '../mail.ts';

async function startSession(userId: string, db?: Db) {
  const token = newToken();
  await rows('DELETE FROM sessions WHERE user_id = $1 AND expires_at < now()', [userId], db);
  await rows(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '30 days')`, [hashToken(token), userId], db);
  return token;
}

const limit = (max: number, timeWindow: string) => ({
  rateLimit: {
    max, timeWindow, hook: 'preHandler' as const,
    // Per address and account, so one office network does not lock everybody out.
    keyGenerator: (req: FastifyRequest) => `${req.ip}|${String((req.body as any)?.email ?? '').toLowerCase()}`,
  },
});

export function authRoutes(app: FastifyInstance) {
  app.post('/auth/register', { config: limit(10, '1 hour') }, async (req) => {
    const body = z.object({
      organization: zText(120), name: zText(120), email: zEmail, password: zPassword,
      timezone: z.string().refine((v) => IANAZone.isValidZone(v), 'Unknown timezone.'),
    }).parse(req.body);
    const hash = await hashPassword(body.password);
    try {
      return await tx(async (db) => {
        const org = await row('INSERT INTO organizations (name, timezone) VALUES ($1, $2) RETURNING id', [body.organization, body.timezone], db);
        const user = await row(
          `INSERT INTO users (org_id, role, name, email, password_hash) VALUES ($1, 'superadmin', $2, $3, $4) RETURNING id`,
          [org.id, body.name, body.email, hash], db);
        return { token: await startSession(user.id, db) };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_key')) throw new AppError(409, 'An account with this email already exists.');
      throw error;
    }
  });

  app.post('/auth/login', { config: limit(10, '5 minutes') }, async (req) => {
    const body = z.object({ email: zEmail, password: z.string().max(200) }).parse(req.body);
    const user = await row('SELECT id, password_hash, active FROM users WHERE lower(email) = $1', [body.email]);
    if (!(await verifyPassword(body.password, user?.password_hash))) throw new AppError(401, 'Wrong email or password.');
    if (!user.active) throw new AppError(403, 'This account is deactivated. Contact your administrator.');
    return { token: await startSession(user.id) };
  });

  app.post('/auth/forgot', { config: limit(3, '15 minutes') }, async (req) => {
    const { email } = z.object({ email: zEmail }).parse(req.body);
    const user = await row('SELECT id, name FROM users WHERE lower(email) = $1 AND active', [email]);
    if (user) {
      const code = newResetCode();
      await rows(
        `INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES ($1, $2, now() + interval '15 minutes')
         ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0`,
        [user.id, hashToken(code)]);
      void sendResetCode(email, user.name, code); // not awaited: timing must not reveal whether the account exists
    }
    return { ok: true };
  });

  app.post('/auth/reset', { config: limit(10, '15 minutes') }, async (req) => {
    const body = z.object({ email: zEmail, code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'), password: zPassword }).parse(req.body);
    const reset = await row(
      `UPDATE password_resets r SET attempts = attempts + 1 FROM users u
       WHERE u.id = r.user_id AND lower(u.email) = $1 AND u.active AND r.expires_at > now() AND r.attempts < 5
       RETURNING r.user_id, r.code_hash`, [body.email]);
    if (!reset || !safeEqual(reset.code_hash, hashToken(body.code))) throw new AppError(400, 'That code is wrong or has expired.');
    const hash = await hashPassword(body.password);
    return tx(async (db) => {
      await rows('DELETE FROM password_resets WHERE user_id = $1', [reset.user_id], db);
      await rows('UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1', [reset.user_id, hash], db);
      await rows('DELETE FROM sessions WHERE user_id = $1', [reset.user_id], db);
      return { token: await startSession(reset.user_id, db) };
    });
  });

  app.post('/auth/logout', { preHandler: requireUser(undefined, true) }, async (req) => {
    await rows('DELETE FROM sessions WHERE token_hash = $1', [req.tokenHash]);
    return { ok: true };
  });

  app.get('/me', { preHandler: requireUser(undefined, true) }, async (req) => ({ user: req.user, org: req.org }));

  app.post('/me/password', { preHandler: requireUser(undefined, true) }, async (req) => {
    const body = z.object({ current: z.string().max(200), password: zPassword }).parse(req.body);
    const user = await row('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!(await verifyPassword(body.current, user.password_hash))) throw new AppError(400, 'Your current password is wrong.');
    if (body.current === body.password) throw new AppError(400, 'Choose a password different from the current one.');
    await rows('UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1', [req.user.id, await hashPassword(body.password)]);
    await rows('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [req.user.id, req.tokenHash]);
    return { ok: true };
  });
}
