import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, message } from '../../../../lib/api';
import { clock, dateLabel, duration, todayIn, weekOffLabel } from '../../../../lib/dates';
import { useMe } from '../../../../lib/session';
import type { Credentials, Day, Employee, MonthData } from '../../../../lib/types';
import { useLoad } from '../../../../lib/use-load';
import { AttendanceCalendar, DayDetail, SummaryCard } from '../../../../ui/attendance';
import { CredentialsSheet } from '../../../../ui/employee-form';
import { Avatar, Badge, Button, Card, ErrorText, Field, IconButton, Pending, Row, Screen, Segmented, Sheet, T, TimeField, useToast } from '../../../../ui/kit';
import { C } from '../../../../ui/theme';

function EditDay({ day, employeeId, onDone }: { day: Day; employeeId: string; onDone: () => void }) {
  const [clockIn, setClockIn] = useState(day.inTime ?? day.shift.start);
  const [clockOut, setClockOut] = useState(day.outTime ?? day.shift.end);
  const [out, setOut] = useState<'yes' | 'no'>(day.status === 'working' ? 'no' : 'yes');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    try {
      await api('PUT', `/admin/employees/${employeeId}/attendance/${day.date}`, { clockIn, clockOut: out === 'yes' ? clockOut : null, note });
      onDone();
    } catch (e) { setError(message(e)); }
  };
  return (
    <View style={{ gap: 14 }}>
      <Segmented options={[{ key: 'yes', label: 'Clocked out' }, { key: 'no', label: 'No clock-out' }]} value={out} onChange={setOut} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><TimeField label="Clock in" value={clockIn} onChange={setClockIn} /></View>
        {out === 'yes' && <View style={{ flex: 1 }}><TimeField label="Clock out" value={clockOut} onChange={setClockOut} /></View>}
      </View>
      <Field label="Reason" hint="The employee can see this. The original times are kept." value={note} onChangeText={setNote} maxLength={300} />
      <ErrorText>{error}</ErrorText>
      <Button title="Save attendance" onPress={save} disabled={!note.trim()} />
    </View>
  );
}

export default function EmployeeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const today = todayIn(useMe().org.timezone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<Day | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'reset' | 'active' | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const person = useLoad<{ employee: Employee }>(`/admin/employees/${id}`);
  const attendance = useLoad<MonthData>(`/admin/employees/${id}/month?month=${month}`);
  const e = person.data?.employee;
  if (!e) return <Screen back><Pending error={person.error} retry={person.reload} /></Screen>;

  const confirmed = async () => {
    try {
      if (confirm === 'reset') setCredentials(await api<Credentials>('POST', `/admin/employees/${id}/reset-password`));
      else {
        await api('POST', `/admin/employees/${id}/active`, { active: !e.active });
        toast(e.active ? 'Employee deactivated' : 'Employee reactivated');
        await Promise.all([person.reload(), attendance.reload()]);
      }
    } catch (error) { toast(message(error)); }
    setConfirm(null);
  };
  return (
    <Screen back>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={e.name} size={56} />
        <View style={{ flex: 1 }}><T v="title">{e.name}</T><T v="small">{[e.employee_code, e.designation, e.department].filter(Boolean).join(' · ')}</T></View>
        <IconButton name="create-outline" label="Edit employee" onPress={() => router.push(`/admin/employee/${id}/edit`)} />
      </View>
      {!e.active && <Badge label="Inactive" bg={C.redSoft} fg={C.red} />}
      <AttendanceCalendar month={month} onMonth={setMonth} data={attendance.data} today={today} onDay={(d) => { setEditing(false); setDay(d); }} />
      {attendance.data ? <SummaryCard summary={attendance.data.summary} /> : <Pending error={attendance.error} retry={attendance.reload} />}
      <Card style={{ paddingVertical: 6 }}>
        <Row icon="time-outline" title={`${clock(e.schedule.shift_start)} – ${clock(e.schedule.shift_end)}`} subtitle={`Minimum ${duration(e.schedule.min_minutes)} · Off ${weekOffLabel(e.schedule.week_off)}`} />
        <Row icon="mail-outline" title={e.email} subtitle={e.phone} />
        {e.active && <Row icon="key-outline" title="Reset password" onPress={() => setConfirm('reset')} />}
        <Row icon={e.active ? 'person-remove-outline' : 'person-add-outline'} title={e.active ? 'Deactivate' : 'Reactivate'} onPress={() => setConfirm('active')} />
      </Card>
      <Sheet open={day !== null} onClose={() => setDay(null)} title={day ? dateLabel(day.date) : ''}>
        {day && (editing
          ? <EditDay day={day} employeeId={id} onDone={() => { setDay(null); toast('Attendance saved'); void attendance.reload(); }} />
          : <><DayDetail day={day} />{day.date <= today && day.status !== 'none' && <Button title="Edit attendance" kind="soft" icon="create-outline" onPress={() => setEditing(true)} />}</>)}
      </Sheet>
      <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === 'reset' ? 'Reset password?' : e.active ? `Deactivate ${e.name}?` : `Reactivate ${e.name}?`}>
        <T>{confirm === 'reset' ? 'They are signed out everywhere and get a new temporary password by email.' : e.active ? 'They can no longer sign in. Their attendance history is kept.' : 'They can sign in again with their password.'}</T>
        <Button title={confirm === 'reset' ? 'Reset password' : e.active ? 'Deactivate' : 'Reactivate'} kind={confirm === 'active' && e.active ? 'danger' : 'primary'} onPress={confirmed} />
      </Sheet>
      <CredentialsSheet credentials={credentials} onClose={() => setCredentials(null)} />
    </Screen>
  );
}
