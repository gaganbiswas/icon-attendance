import nodemailer from 'nodemailer';
import { config } from './config.ts';

const { smtp } = config;
const transport = smtp.host
  ? nodemailer.createTransport({
      host: smtp.host, port: smtp.port, secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
    })
  : null;

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Returns whether the mail server accepted the message; a mail failure never breaks the caller. */
async function send(to: string, subject: string, lines: string[], facts: [string, string][]) {
  if (!transport) return false;
  const text = [...lines.slice(0, 1), '', ...facts.map(([k, v]) => `${k}: ${v}`), '', ...lines.slice(1)].join('\n');
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#15181e;line-height:1.55">
    <p>${escape(lines[0])}</p>
    <table style="background:#f1f3f6;border-radius:12px;padding:16px;width:100%">${facts
      .map(([k, v]) => `<tr><td style="color:#667;padding:4px 12px 4px 0">${escape(k)}</td><td style="font-weight:600;font-family:ui-monospace,monospace">${escape(v)}</td></tr>`)
      .join('')}</table>${lines.slice(1).map((l) => `<p>${escape(l)}</p>`).join('')}</div>`;
  try {
    await transport.sendMail({ from: smtp.from, to, subject: subject.replace(/[\r\n]+/g, ' '), text, html });
    return true;
  } catch (error) {
    console.error('Email could not be sent:', (error as Error).message);
    return false;
  }
}

export const sendCredentials = (to: string, name: string, org: string, password: string, isReset: boolean) =>
  send(to, isReset ? `Your new ${org} attendance password` : `Your ${org} attendance account`,
    [isReset ? `Hi ${name}, your password was reset by ${org}.` : `Hi ${name}, ${org} has added you to ICON Attendance.`,
      'Sign in to the ICON Attendance app with these details. You will choose your own password the first time.'],
    [['Email', to], ['Temporary password', password]]);

export const sendResetCode = (to: string, name: string, code: string) =>
  send(to, `${code} is your ICON Attendance code`,
    [`Hi ${name}, use this code to set a new password.`, 'It works for 15 minutes. If you did not ask for it, ignore this email.'],
    [['Code', code]]);
