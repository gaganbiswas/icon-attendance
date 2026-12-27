import { LinearGradient } from 'expo-linear-gradient';
import { Image, Linking, Pressable, View } from 'react-native';
import { API_URL } from '../lib/api';
import { addMonths, clock, dateLabel, duration, monthLabel } from '../lib/dates';
import type { Day, MonthData, Punch, Status, Summary } from '../lib/types';
import { Badge, Card, Grid, Icon, IconButton, s, StatusBadge, T } from './kit';
import { C, SPLIT, STATUS } from './theme';

function Swatch({ status, children, outline }: { status: Status; children?: React.ReactNode; outline?: boolean }) {
  const style = {
    flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderWidth: outline ? 2.5 : 0, borderColor: C.ink,
  } as const;
  return status === 'half_day'
    ? <LinearGradient colors={SPLIT.colors} locations={SPLIT.locations} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>{children}</LinearGradient>
    : <View style={[style, { backgroundColor: STATUS[status].bg }]}>{children}</View>;
}

export function AttendanceCalendar({ month, onMonth, data, today, onDay }: {
  month: string; onMonth: (month: string) => void; data?: MonthData; today: string; onDay: (day: Day) => void;
}) {
  const byDate = new Map(data?.days.map((d) => [d.date, d]));
  return (
    <Card style={{ gap: 14, padding: 14 }}>
      <View style={s.between}>
        <IconButton name="chevron-back" label="Previous month" onPress={() => onMonth(addMonths(month, -1))} />
        <T v="heading">{monthLabel(month)}</T>
        <IconButton name="chevron-forward" label="Next month" onPress={() => onMonth(addMonths(month, 1))} />
      </View>
      <Grid month={month} renderDay={(date) => {
        const day = byDate.get(date);
        const status = day?.status ?? 'none';
        return (
          <Pressable style={{ flex: 1 }} disabled={!day} onPress={() => onDay(day!)} accessibilityRole="button" accessibilityLabel={`${dateLabel(date)}, ${STATUS[status].label}`}>
            <Swatch status={status} outline={date === today}>
              <T v="strong" color={STATUS[status].fg}>{Number(date.slice(8))}</T>
              {(day?.late || day?.missedClockOut) && <View style={{ position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: STATUS[status].fg }} />}
            </Swatch>
          </Pressable>
        );
      }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 8 }}>
        {(['present', 'half_day', 'absent', 'leave', 'holiday', 'week_off'] as const).map((k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 14, height: 14, borderRadius: 5, overflow: 'hidden' }}><Swatch status={k} /></View>
            <T v="small">{STATUS[k].label}</T>
          </View>
        ))}
        <T v="small">•  Late or missed clock-out</T>
      </View>
    </Card>
  );
}

export function SummaryCard({ summary }: { summary: Summary }) {
  const hours = (minutes: number) => `${Math.round(minutes / 6) / 10} h`;
  const items: [string, string | number][] = [
    ['Present', summary.present], ['Half day', summary.halfDay], ['Absent', summary.absent], ['Leave', summary.leave], ['Late', summary.late],
    ['Paid days', summary.paidDays], ['Hours', hours(summary.workedMinutes)], ['Overtime', hours(summary.overtimeMinutes)],
  ];
  return (
    <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 }}>
      {items.map(([label, value]) => <View key={label} style={{ width: '25%', paddingRight: 6 }}><T v="heading" numberOfLines={1} adjustsFontSizeToFit>{value}</T><T v="small">{label}</T></View>)}
    </Card>
  );
}

function PunchCard({ title, time, punch }: { title: string; time: string | null; punch: Punch | null }) {
  const located = punch?.lat != null;
  return (
    <Card style={{ flexDirection: 'row', gap: 14, padding: 14 }}>
      {punch?.photoUrl
        ? <Image source={{ uri: API_URL + punch.photoUrl }} style={{ width: 76, height: 96, borderRadius: 14, backgroundColor: C.fill }} accessibilityLabel={`${title} photo`} />
        : <View style={{ width: 76, height: 96, borderRadius: 14, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' }}><Icon name="person-outline" color={C.faint} /></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label">{title}</T><T v="heading">{clock(time)}</T>
        {located ? (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${punch.lat},${punch.lng}`)}>
            <T v="small" color={C.blue} numberOfLines={3}>{punch.address ?? `${punch.lat!.toFixed(5)}, ${punch.lng!.toFixed(5)}`}{punch.accuracy ? ` (±${Math.round(punch.accuracy)} m)` : ''}</T>
          </Pressable>
        ) : time && <T v="small">No location recorded</T>}
        {punch?.mocked && <Badge label="Mock location" bg={C.redSoft} fg={C.red} />}
      </View>
    </Card>
  );
}

export function DayDetail({ day }: { day: Day }) {
  const facts = [
    day.workedMinutes > 0 && `Worked ${duration(day.workedMinutes)}`,
    day.late && `Late by ${duration(day.lateMinutes)}`,
    day.earlyMinutes > 0 && `Left ${duration(day.earlyMinutes)} early`,
    day.overtimeMinutes > 0 && `Overtime ${duration(day.overtimeMinutes)}`,
    day.offDay && 'Worked on a day off',
    day.missedClockOut && 'Missed clock-out',
  ].filter(Boolean) as string[];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <StatusBadge status={day.status} />
        {day.holiday && <Badge label={day.holiday} bg={C.purpleSoft} fg={C.purpleText} />}
        {day.leaveType && <Badge label={`${day.leaveType} leave`} bg={C.blueSoft} fg={C.blue} />}
      </View>
      <T color={C.sub}>Shift {clock(day.shift.start)} – {clock(day.shift.end)}, minimum {duration(day.shift.minMinutes)}</T>
      {facts.length > 0 && <T v="strong">{facts.join('  ·  ')}</T>}
      {day.clockIn && <><PunchCard title="Clock in" time={day.inTime} punch={day.in} /><PunchCard title="Clock out" time={day.outTime} punch={day.out} /></>}
      {day.edited && <T v="small">Edited by admin: {day.editNote}</T>}
    </View>
  );
}
