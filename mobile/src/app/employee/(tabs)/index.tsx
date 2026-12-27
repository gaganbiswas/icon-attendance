import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { clock, duration, longDate, shortDate, todayIn } from '../../../lib/dates';
import { setReminders } from '../../../lib/reminders';
import { useMe } from '../../../lib/session';
import type { Day, Holiday, MonthData } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { SummaryCard } from '../../../ui/attendance';
import { Avatar, Button, Card, Pending, Row, Screen, StatusBadge, T } from '../../../ui/kit';
import { C } from '../../../ui/theme';

const SIZE = 188, STROKE = 14, R = (SIZE - STROKE) / 2, LENGTH = 2 * Math.PI * R;

function Ring({ progress, children }: { progress: number; children: React.ReactNode }) {
  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke="#2B3342" strokeWidth={STROKE} fill="none" />
        {progress > 0 && <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={C.green} strokeWidth={STROKE} strokeLinecap="round" fill="none"
          strokeDasharray={[LENGTH, LENGTH]} strokeDashoffset={LENGTH * (1 - Math.min(1, progress))} />}
      </Svg>
      {children}
    </View>
  );
}

export default function Today() {
  const router = useRouter();
  const { user, org } = useMe();
  const today = todayIn(org.timezone);
  const state = useLoad<{ now: string; day: Day; reminders: string[] }>('/attendance/today');
  const month = useLoad<MonthData>(`/attendance/month?month=${today.slice(0, 7)}`);
  const holidays = useLoad<{ holidays: Holiday[] }>(`/holidays?year=${today.slice(0, 4)}`);
  const [tick, setTick] = useState(Date.now());
  // The server's clock decides; this is how far the phone's clock is off.
  const [offset, setOffset] = useState(0);
  useEffect(() => { if (state.data) setOffset(Date.parse(state.data.now) - Date.now()); }, [state.data]);
  useEffect(() => { const t = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(t); }, []);

  // Also covers clock-ins, corrections and shift changes made elsewhere.
  const [canRemind, setCanRemind] = useState(true);
  const reminders = state.data?.reminders;
  useEffect(() => { if (reminders) setReminders(reminders).then(setCanRemind, () => setCanRemind(false)); }, [reminders]);

  const day = state.data?.day;
  const nextHoliday = holidays.data?.holidays.find((h) => h.date >= today);
  const seconds = !day?.clockIn ? 0 : Math.max(0, Math.floor(((day.clockOut ? Date.parse(day.clockOut) : tick + offset) - Date.parse(day.clockIn)) / 1000));
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  const working = day?.status === 'working';
  const facts: [string, string][] = day ? [['Clock in', clock(day.inTime)], ['Clock out', clock(day.outTime)], ['Shift', `${clock(day.shift.start)} – ${clock(day.shift.end)}`]] : [];

  return (
    <Screen onRefresh={() => { void state.refresh(); void month.reload(); }} refreshing={state.refreshing}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={user.name} size={48} />
        <View style={{ flex: 1 }}><T v="heading" numberOfLines={1}>Hi, {user.name.split(' ')[0]}</T><T v="small">{longDate(today)} · {org.name}</T></View>
      </View>
      {!day ? <Pending error={state.error} retry={state.reload} /> : (
        <View style={{ backgroundColor: C.ink, borderRadius: 28, padding: 22, alignItems: 'center', gap: 20 }}>
          <Ring progress={seconds / 60 / day.shift.minMinutes}>
            <T v="hero" color="#fff" style={{ fontVariant: ['tabular-nums'] }}>{two(seconds / 3600)}:{two((seconds / 60) % 60)}:{two(seconds % 60)}</T>
            <T v="small" color="#A9B3C4">of {duration(day.shift.minMinutes)}</T>
          </Ring>
          <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
            {facts.map(([label, value], i) => (
              <View key={label} style={{ flex: i === 2 ? 1.7 : 1, alignItems: 'center' }}><T v="small" color="#A9B3C4">{label}</T><T v="strong" color="#fff" numberOfLines={1} adjustsFontSizeToFit>{value}</T></View>
            ))}
          </View>
          {day.clockOut || day.missedClockOut
            ? <View style={{ alignItems: 'center', gap: 8 }}><View style={{ flexDirection: 'row' }}><StatusBadge status={day.status} /></View><T color="#D5DBE6">{day.missedClockOut ? 'You missed the clock-out. Ask for a correction.' : 'You are done for today.'}</T></View>
            : <View style={{ alignSelf: 'stretch', gap: 10 }}>
                {day.status !== 'working' && day.status !== 'pending' && <View style={{ flexDirection: 'row', justifyContent: 'center' }}><StatusBadge status={day.status} /></View>}
                {day.late && <T color="#FFC58A" style={{ textAlign: 'center' }}>Late by {duration(day.lateMinutes)}</T>}
                <Button title={working ? 'Clock out' : 'Clock in'} icon="camera" kind="blue" onPress={() => router.push(`/employee/clock?action=${working ? 'out' : 'in'}`)} />
              </View>}
        </View>
      )}
      {working && !canRemind && <Card style={{ paddingVertical: 6, backgroundColor: C.orangeSoft }}>
        <Row icon="notifications-off-outline" title="Reminders are off" subtitle="Allow notifications to be reminded if you forget to clock out." onPress={() => Linking.openSettings()} /></Card>}
      <T v="heading">This month</T>
      {month.data ? <SummaryCard summary={month.data.summary} /> : <Pending error={month.error} retry={month.reload} />}
      {nextHoliday && <Card style={{ paddingVertical: 6 }}><Row icon="sparkles-outline" title={nextHoliday.name} subtitle={`Next holiday · ${shortDate(nextHoliday.date)}`} onPress={() => router.push('/employee/holidays')} /></Card>}
    </Screen>
  );
}
