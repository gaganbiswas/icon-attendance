// Creates the attendance databases on the PostgreSQL server that icon-services runs, and writes server/.env.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import pg from 'pg';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
const sourceFile = fileURLToPath(new URL('../../../icon-services/.env', import.meta.url));

if (existsSync(envFile)) {
  console.log('server/.env already exists, nothing to do.');
  process.exit(0);
}
const adminUrl = process.env.ADMIN_DATABASE_URL ?? parseEnv(readFileSync(sourceFile, 'utf8')).DATABASE_URL;
if (!adminUrl) throw new Error('No DATABASE_URL found in icon-services/.env');

const url = new URL(adminUrl);
url.search = '';
const role = 'icon_attendance';
const password = randomBytes(24).toString('hex');
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
const roleExists = (await db.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])).rowCount;
// The password is hex, so it is safe inside the literal (role DDL takes no parameters).
await db.query(`${roleExists ? 'ALTER' : 'CREATE'} ROLE ${role} LOGIN PASSWORD '${password}'`);
for (const name of [role, `${role}_test`]) {
  const exists = (await db.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])).rowCount;
  if (!exists) await db.query(`CREATE DATABASE ${name} OWNER ${role}`);
}
await db.end();

const link = (name: string) => `postgresql://${role}:${password}@${url.host}/${name}`;
writeFileSync(
  envFile,
  `PORT=4100
DATABASE_URL=${link(role)}
TEST_DATABASE_URL=${link(`${role}_test`)}
# Signs the short-lived links to clock-in photos.
PHOTO_SECRET=${randomBytes(32).toString('hex')}
STORAGE_DIR=./storage
# Mailpit from icon-services (inbox: http://localhost:8025). Use a real SMTP account to reach employees.
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM="ICON Attendance <no-reply@example.test>"
`,
  { mode: 0o600 },
);
console.log(`Databases ready on ${url.host}; wrote server/.env`);
