import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { clock, duration, longDate } from '../../../lib/dates';
import { useMe } from '../../../lib/session';
import type { Day } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { DayDetail } from '../../../ui/attendance';
import { Avatar, Button, Card, DateField, Empty, Pending, Row, Screen, Sheet, StatusBadge, T } from '../../../ui/kit';
import { C } from '../../../ui/theme';

interface Person { id: string; name: string; designation: string | null; employeeCode: string; day: Day }
interface Dashboard { date: string; today: string; holiday: string | null; pendingRequests: number; employees: Person[] }

const FILTERS: { key: string; label: string; color: string; test: (d: Day) => boolean }[] = [
  { key: 'in', label: 'Came in', color: C.green, test: (d) => d.clockIn !== null },
  { key: 'working', label: 'Working now', color: C.green, test: (d) => d.status === 'working' },
  { key: 'late', label: 'Late', color: C.orange, test: (d) => d.late },
  { key: 'absent', label: 'Absent', color: C.orange, test: (d) => d.status === 'absent' },
  { key: 'pending', label: 'Not in yet', color: C.faint, test: (d) => d.status === 'pending' },
  { key: 'off', label: 'Leave or off', color: C.blue, test: (d) => ['leave', 'holiday', 'week_off'].includes(d.status) },
];

export default function TodayScreen() {
  const router = useRouter();
  const { org } = useMe();
  const [date, setDate] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<Person | null>(null);
  const { data, error, reload, refresh, refreshing } = useLoad<Dashboard>(`/admin/dashboard${date ? `?date=${date}` : ''}`);
  const active = FILTERS.find((f) => f.key === filter);
  const people = data?.employees.filter((e) => !active || active.test(e.day)) ?? [];
  return (
    <Screen title={org.name} subtitle={data && `${longDate(data.date)}${data.holiday ? ` · ${data.holiday}` : ''}`} onRefresh={refresh} refreshing={refreshing}>
      {!data ? <Pending error={error} retry={reload} /> : <>
        <DateField key={data.date} label="Date" value={data.date} onChange={(d) => setDate(d === data.today ? null : d)} />
        {data.pendingRequests > 0 && <Card style={{ paddingVertical: 4, backgroundColor: C.blueSoft }}>
          <Row icon="document-text-outline" title={`${data.pendingRequests} ${data.pendingRequests === 1 ? 'request' : 'requests'} waiting`} onPress={() => router.push('/admin/requests')} /></Card>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable key={f.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setFilter(on ? null : f.key)}
                style={{ width: '31%', flexGrow: 1, backgroundColor: on ? C.ink : C.card, borderRadius: 18, padding: 14, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: f.color }} />
                  <T v="title" color={on ? '#fff' : C.ink}>{data.employees.filter((e) => f.test(e.day)).length}</T>
                </View>
                <T v="small" color={on ? '#D5DBE6' : C.sub}>{f.label}</T>
              </Pressable>
            );
          })}
        </View>
        {data.employees.length === 0
          ? <><Empty icon="people-outline" title="No employees on this day" text="Add your team and their attendance shows up here." /><Button title="Add employee" icon="person-add-outline" onPress={() => router.push('/admin/employee/new')} /></>
          : <Card style={{ paddingVertical: 6 }}>
              {people.length === 0 && <T color={C.sub} style={{ paddingVertical: 14 }}>Nobody in this group.</T>}
              {people.map((e) => (
                <Row key={e.id} left={<Avatar name={e.name} />} title={e.name} onPress={() => setSelected(e)} right={<StatusBadge status={e.day.status} />}
                  subtitle={e.day.clockIn ? `${clock(e.day.inTime)} – ${e.day.outTime ? clock(e.day.outTime) : e.day.status === 'working' ? 'now' : 'missed'}${e.day.late ? ` · late ${duration(e.day.lateMinutes)}` : ''}` : e.designation ?? e.employeeCode} />
              ))}
            </Card>}
      </>}
      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={selected?.name ?? ''}>
        {selected && <><DayDetail day={selected.day} /><Button title="Open calendar" kind="soft" icon="calendar-outline" onPress={() => { setSelected(null); router.push(`/admin/employee/${selected.id}`); }} /></>}
      </Sheet>
    </Screen>
  );
}
