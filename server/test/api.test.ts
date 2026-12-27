// Runs against TEST_DATABASE_URL, which is wiped first.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import ExcelJS from 'exceljs';
import { DateTime } from 'luxon';

assert.match(process.env.TEST_DATABASE_URL ?? '', /_test$/);
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.STORAGE_DIR = mkdtempSync(path.join(tmpdir(), 'attendance-'));
process.env.SMTP_HOST = '';
const { migrate, pool, rows } = await import('../src/db.ts');
const { buildApp } = await import('../src/app.ts');

const zone = 'Asia/Kolkata';
const now = DateTime.now().setZone(zone);
const today = now.toISODate()!;
const month = today.slice(0, 7);
const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]).toString('base64');
const here = { photo, lat: 22.57, lng: 88.36, accuracy: 12, address: 'Salt Lake, Kolkata' };
// A shift around the current time with no week off, so the test passes at any hour.
const schedule = { shiftStart: '00:00', shiftEnd: '23:59', minMinutes: 480, weekOff: [] as number[] };

let app: Awaited<ReturnType<typeof buildApp>>;
async function call(method: string, url: string, token?: string, payload?: object) {
  const res = await app.inject({ method: method as any, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.statusCode, body: res.headers['content-type']?.includes('json') ? res.json() : res.rawPayload };
}
const register = async (email: string) =>
  (await call('POST', '/auth/register', undefined, { organization: 'Acme', name: 'Owner', email, password: 'password1', timezone: zone })).body.token as string;
async function hire(admin: string, email: string, code: string) {
  const made = await call('POST', '/admin/employees', admin, { name: 'Asha', email, employeeCode: code, joinedOn: now.minus({ days: 40 }).toISODate(), schedule });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const { token } = (await call('POST', '/auth/login', undefined, { email, password: made.body.password })).body;
  return { id: made.body.id as string, token: token as string, password: made.body.password as string };
}

before(async () => {
  await rows('DROP SCHEMA public CASCADE');
  await rows('CREATE SCHEMA public');
  await migrate();
  app = await buildApp({ rateLimit: false });
});
after(async () => { await app.close(); await pool.end(); });

test('full flow: hire, forced password change, clock in and out, photo, export', async () => {
  const admin = await register('owner@acme.test');
  const e = await hire(admin, 'asha@acme.test', 'E1');
  assert.equal((await call('GET', '/attendance/today', e.token)).body.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal((await call('POST', '/me/password', e.token, { current: e.password, password: 'my-own-pass' })).status, 200);

  assert.equal((await call('POST', '/attendance/clock', e.token, { action: 'out', ...here })).status, 409);
  assert.equal((await call('POST', '/attendance/clock', e.token, { action: 'in', lat: 1, lng: 1 })).status, 400);
  assert.equal((await call('POST', '/attendance/clock', e.token, { action: 'in', ...here, photo: 'x'.repeat(200) })).status, 400);
  const twice = await Promise.all([1, 2].map(() => call('POST', '/attendance/clock', e.token, { action: 'in', ...here })));
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 409]);

  const state = (await call('GET', '/attendance/today', e.token)).body.day;
  assert.equal(state.status, 'working');
  assert.equal(state.in.address, 'Salt Lake, Kolkata');
  assert.equal((await call('GET', state.in.photoUrl)).status, 200);
  assert.equal((await call('GET', state.in.photoUrl.replace(/s=.{4}/, 's=0000'))).status, 403);

  assert.ok((await call('GET', '/attendance/today', e.token)).body.reminders.length > 0);
  const out = await call('POST', '/attendance/clock', e.token, { action: 'out', ...here });
  assert.deepEqual([out.status, out.body.reminders], [200, []]);
  assert.equal((await call('POST', '/attendance/clock', e.token, { action: 'in', ...here })).status, 409);

  const file = await call('GET', `/admin/export?month=${month}`, admin);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(file.body);
  assert.deepEqual(book.worksheets.map((s) => s.name), ['Summary', 'Register', 'Daily log']);
  assert.equal(book.getWorksheet('Register')!.getRow(3).getCell(2).value, 'Asha');
});

test('manual edits, corrections, leave and holidays change the calendar', async () => {
  const admin = await register('owner2@acme.test');
  const e = await hire(admin, 'ravi@acme.test', 'E1');
  await call('POST', '/me/password', e.token, { current: e.password, password: 'my-own-pass' });
  const d = (n: number) => now.minus({ days: n }).toISODate()!;
  const status = async (date: string) =>
    (await call('GET', `/attendance/month?month=${date.slice(0, 7)}`, e.token)).body.days.find((x: any) => x.date === date);

  assert.equal((await status(d(2))).status, 'absent');
  assert.equal((await call('PUT', `/admin/employees/${e.id}/attendance/${d(2)}`, admin, { clockIn: '09:00', clockOut: '18:00', note: 'Forgot phone' })).status, 200);
  assert.deepEqual([(await status(d(2))).status, (await status(d(2))).edited], ['present', true]);

  const fix = { kind: 'correction', date: d(3), clockIn: '09:00', clockOut: '14:00', reason: 'Client visit' };
  assert.equal((await call('POST', '/requests', e.token, fix)).status, 200);
  assert.equal((await call('POST', '/requests', e.token, fix)).status, 409);
  assert.equal((await call('POST', '/requests', e.token, { kind: 'leave', from: d(5), to: d(4), leaveType: 'sick', reason: 'Fever' })).status, 200);
  const { requests } = (await call('GET', '/admin/requests', admin)).body;
  assert.equal(requests.length, 2);
  for (const r of requests) assert.equal((await call('POST', `/admin/requests/${r.id}/decision`, admin, { approve: true })).status, 200);
  assert.equal((await status(d(3))).status, 'half_day');
  assert.equal((await status(d(4))).status, 'leave');

  await call('POST', '/admin/holidays', admin, { holidays: [{ date: d(6), name: 'Festival' }] });
  assert.equal((await status(d(6))).holiday, 'Festival');
});

test('organisations are isolated and roles enforced', async () => {
  const a = await register('a@iso.test');
  const b = await register('b@iso.test');
  const e = await hire(a, 'emp@iso.test', 'X1');
  assert.equal((await call('GET', `/admin/employees/${e.id}`, b)).status, 404);
  assert.equal((await call('POST', `/admin/employees/${e.id}/reset-password`, b)).status, 404);
  assert.equal((await call('PUT', `/admin/employees/${e.id}/attendance/${today}`, b, { clockIn: '00:00', clockOut: null, note: 'x' })).status, 404);
  assert.equal((await call('GET', '/admin/employees', b)).body.employees.length, 0);
  assert.equal((await call('GET', '/admin/employees', e.token)).status, 403);
  assert.equal((await call('GET', '/admin/employees')).status, 401);
  assert.equal((await call('POST', `/admin/employees/${e.id}/active`, a, { active: false })).status, 200);
  assert.equal((await call('GET', '/me', e.token)).status, 401);
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'emp@iso.test', password: e.password })).status, 403);
});

test('settings and schedule changes do not rewrite the past', async () => {
  const admin = await register('owner3@acme.test');
  const e = await hire(admin, 'mina@acme.test', 'M1');
  const day = now.minus({ days: 2 }).toISODate()!;
  await call('PUT', `/admin/employees/${e.id}/attendance/${day}`, admin, { clockIn: '09:00', clockOut: '14:00', note: 'x' });
  const org = (extra: object) => ({ name: 'Acme', timezone: zone, graceMinutes: 5, halfDayMinutes: 360, defaults: schedule, ...extra });
  assert.equal((await call('PUT', '/admin/org', admin, org({}))).status, 200);
  assert.equal((await call('PUT', '/admin/org', admin, org({ halfDayMinutes: 500 }))).status, 400);
  const edit = await call('PUT', `/admin/employees/${e.id}`, admin, {
    name: 'Mina', email: 'mina@acme.test', employeeCode: 'M1', joinedOn: now.minus({ days: 40 }).toISODate(), scheduleFrom: today, schedule: { ...schedule, minMinutes: 240 },
  });
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  const { days } = (await call('GET', `/admin/employees/${e.id}/month?month=${day.slice(0, 7)}`, admin)).body;
  assert.equal(days.find((x: any) => x.date === day).status, 'half_day');
});
