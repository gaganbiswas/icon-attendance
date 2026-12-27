import { View } from 'react-native';
import { clock, dateLabel, shortDate } from '../lib/dates';
import type { Request } from '../lib/types';
import { Badge, Card, s, T } from './kit';
import { C } from './theme';

const LOOK = {
  pending: { label: 'Pending', bg: C.fill, fg: C.sub }, approved: { label: 'Approved', bg: C.greenSoft, fg: C.greenText }, rejected: { label: 'Rejected', bg: C.redSoft, fg: C.red },
};
export function RequestCard({ request: r, children }: { request: Request; children?: React.ReactNode }) {
  const what = r.kind === 'leave' ? `${r.leave_type![0].toUpperCase()}${r.leave_type!.slice(1)} leave` : 'Attendance correction';
  return (
    <Card style={{ gap: 10 }}>
      <View style={s.between}>
        <View style={{ flex: 1 }}>{r.employee_name && <T v="heading">{r.employee_name}</T>}<T v="strong">{what}</T></View>
        <Badge {...LOOK[r.status]} />
      </View>
      <T color={C.sub}>{r.kind === 'correction' ? `${dateLabel(r.from_date)}: ${clock(r.clock_in)} – ${clock(r.clock_out)}` : r.from_date === r.to_date ? dateLabel(r.from_date) : `${shortDate(r.from_date)} – ${dateLabel(r.to_date)}`}</T>
      <T>{r.reason}</T>
      {r.admin_note && <T v="small">Admin: {r.admin_note}</T>}
      {children}
    </Card>
  );
}
