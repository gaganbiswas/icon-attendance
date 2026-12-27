import ExcelJS from 'exceljs';
import { DateTime } from 'luxon';
import { summarize, type Day } from './attendance.ts';
import type { Org, User } from './http.ts';

const GREEN = 'FF22A565', ORANGE = 'FFF58A1F', INK = 'FF161B26';
const solid = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const CODES: Partial<Record<Day['status'], { code: string; label: string; fill: ExcelJS.Fill; light?: boolean }>> = {
  present: { code: 'P', label: 'Present', fill: solid(GREEN) },
  half_day: {
    code: 'HD', label: 'Half day',
    fill: { type: 'gradient', gradient: 'angle', degree: 0, stops: [{ position: 0, color: { argb: GREEN } }, { position: 1, color: { argb: ORANGE } }] },
  },
  absent: { code: 'A', label: 'Absent', fill: solid(ORANGE) },
  leave: { code: 'L', label: 'Leave', fill: solid('FFCFE0FF'), light: true },
  holiday: { code: 'H', label: 'Holiday', fill: solid('FFE6D9FB'), light: true },
  week_off: { code: 'WO', label: 'Week off', fill: solid('FFE4E7EC'), light: true },
  working: { code: 'IN', label: 'Clocked in now', fill: solid('FFD5F2E1'), light: true },
};
const hours = (minutes: number) => minutes / 1440; // Excel duration, shown as [h]:mm
const place = (p: Day['in']) => (p?.lat == null ? '' : p.address ? `${p.address} (${p.lat.toFixed(5)}, ${p.lng!.toFixed(5)})` : `${p.lat.toFixed(5)}, ${p.lng!.toFixed(5)}`);

function header(sheet: ExcelJS.Worksheet, rowNumber: number) {
  const row = sheet.getRow(rowNumber);
  row.height = 22;
  row.eachCell((cell) => {
    cell.fill = solid(INK);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
}

export async function buildWorkbook(org: Org, users: User[], days: Map<string, readonly Day[]>, month: string, today: string) {
  const title = `${org.name} · Attendance · ${DateTime.fromISO(`${month}-01`).setLocale('en').toFormat('LLLL yyyy')}`;
  const book = new ExcelJS.Workbook();
  const titled = (name: string, frozenColumns: number) => {
    const sheet = book.addWorksheet(name, {
      views: [{ state: 'frozen', xSplit: frozenColumns, ySplit: 2 }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    sheet.addRow([title]).font = { bold: true, size: 14 };
    return sheet;
  };

  const summary = titled('Summary', 2);
  summary.addRow(['Employee ID', 'Name', 'Department', 'Designation', 'Present', 'Half day', 'Absent', 'Leave', 'Holiday', 'Week off', 'Late', 'Missed clock-out', 'Hours worked', 'Overtime', 'Paid days']);
  header(summary, 2);
  for (const u of users) {
    const s = summarize([...days.get(u.id)!], today);
    const row = summary.addRow([u.employee_code, u.name, u.department, u.designation, s.present, s.halfDay, s.absent, s.leave, s.holiday, s.weekOff, s.late, s.missedClockOut, hours(s.workedMinutes), hours(s.overtimeMinutes), s.paidDays]);
    row.getCell(13).numFmt = row.getCell(14).numFmt = '[h]:mm';
  }
  [14, 26, 18, 20, 9, 9, 9, 9, 9, 9, 9, 12, 12, 11, 10].forEach((w, i) => (summary.getColumn(i + 1).width = w));

  const register = titled('Register', 2);
  const dates = DateTime.fromISO(`${month}-01`).daysInMonth!;
  register.addRow(['Employee ID', 'Name', ...Array.from({ length: dates }, (_, i) =>
    `${i + 1}\n${DateTime.fromISO(`${month}-01`).plus({ days: i }).setLocale('en').toFormat('ccc')}`)]);
  header(register, 2);
  register.getRow(2).height = 32;
  for (const u of users) {
    const own = days.get(u.id)!;
    const row = register.addRow([u.employee_code, u.name, ...own.map((d) => CODES[d.status]?.code ?? '')]);
    own.forEach((d, i) => {
      const style = CODES[d.status];
      const cell = row.getCell(i + 3);
      cell.alignment = { horizontal: 'center' };
      if (style) {
        cell.fill = style.fill;
        cell.font = { bold: true, color: { argb: style.light ? INK : 'FFFFFFFF' } };
      }
    });
  }
  register.getColumn(1).width = 14;
  register.getColumn(2).width = 26;
  for (let i = 0; i < dates; i++) register.getColumn(i + 3).width = 5.5;
  register.addRow([]);
  for (const c of Object.values(CODES)) {
    const row = register.addRow([c.code, c.label]);
    row.getCell(1).fill = c.fill;
    row.getCell(1).font = { bold: true, color: { argb: c.light ? INK : 'FFFFFFFF' } };
    row.getCell(1).alignment = { horizontal: 'center' };
  }

  const log = titled('Daily log', 3);
  log.addRow(['Date', 'Employee ID', 'Name', 'Status', 'Shift', 'Clock in', 'Clock out', 'Hours worked', 'Late (min)', 'Left early (min)', 'Overtime', 'Clock-in location', 'Clock-out location', 'Remarks']);
  header(log, 2);
  for (const u of users) {
    for (const d of days.get(u.id)!) {
      const style = CODES[d.status];
      if (!style || (d.date > today && !d.holiday)) continue;
      const remarks = [
        d.holiday, d.leaveType && `${d.leaveType} leave`, d.offDay && 'Worked on a day off', d.missedClockOut && 'Missed clock-out',
        (d.in?.mocked || d.out?.mocked) && 'Mock location detected', d.edited && `Edited: ${d.editNote}`,
      ].filter(Boolean).join('; ');
      const row = log.addRow([d.date, u.employee_code, u.name, style.label, `${d.shift.start}–${d.shift.end}`, d.inTime, d.outTime,
        d.workedMinutes ? hours(d.workedMinutes) : null, d.late ? d.lateMinutes : null, d.earlyMinutes || null,
        d.overtimeMinutes ? hours(d.overtimeMinutes) : null, place(d.in), place(d.out), remarks]);
      row.getCell(8).numFmt = row.getCell(11).numFmt = '[h]:mm';
    }
  }
  log.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: 14 } };
  [12, 14, 26, 14, 14, 10, 10, 12, 10, 12, 10, 44, 44, 40].forEach((w, i) => (log.getColumn(i + 1).width = w));

  return Buffer.from(await book.xlsx.writeBuffer());
}
