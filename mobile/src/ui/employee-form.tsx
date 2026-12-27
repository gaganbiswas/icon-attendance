import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { message } from '../lib/api';
import { todayIn } from '../lib/dates';
import { useMe } from '../lib/session';
import type { Credentials, Employee } from '../lib/types';
import { Button, Card, DateField, ErrorText, Field, Screen, Sheet, T, useToast } from './kit';
import { ScheduleFields, type ScheduleForm } from './schedule';
import { C } from './theme';

export function EmployeeForm({ employee, onSave }: { employee?: Employee; onSave: (body: object) => Promise<void> }) {
  const { org } = useMe();
  const today = todayIn(org.timezone);
  const [form, setForm] = useState({
    name: employee?.name ?? '', email: employee?.email ?? '', employeeCode: employee?.employee_code ?? '', phone: employee?.phone ?? '',
    designation: employee?.designation ?? '', department: employee?.department ?? '', joinedOn: employee?.joined_on ?? today,
  });
  const from = employee?.schedule;
  const [schedule, setSchedule] = useState<ScheduleForm>({
    shiftStart: from?.shift_start ?? org.default_shift_start, shiftEnd: from?.shift_end ?? org.default_shift_end,
    minMinutes: from?.min_minutes ?? org.default_min_minutes, weekOff: from?.week_off ?? org.default_week_off,
  });
  const [scheduleFrom, setScheduleFrom] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const save = async () => {
    setError(null);
    try { await onSave({ ...form, schedule, ...(employee && { scheduleFrom }) }); } catch (e) { setError(message(e)); }
  };
  return (
    <Screen back title={employee ? 'Edit employee' : 'Add employee'} subtitle={employee ? undefined : 'They get an email with a temporary password.'}
      footer={<View style={{ gap: 10 }}><ErrorText>{error}</ErrorText><Button title={employee ? 'Save changes' : 'Add employee'} onPress={save} disabled={!form.name.trim() || !form.email.trim() || !form.employeeCode.trim()} /></View>}>
      <Field label="Full name" value={form.name} onChangeText={set('name')} />
      <Field label="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Employee ID" value={form.employeeCode} onChangeText={set('employeeCode')} autoCapitalize="characters" />
      <Field label="Phone (optional)" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      <Field label="Designation (optional)" value={form.designation} onChangeText={set('designation')} />
      <Field label="Department (optional)" value={form.department} onChangeText={set('department')} />
      <DateField label="Joining date" value={form.joinedOn} onChange={set('joinedOn')} />
      <T v="heading">Working hours</T>
      <Card style={{ gap: 16 }}>
        <ScheduleFields value={schedule} onChange={setSchedule} />
        {employee && <DateField label="Changed hours apply from" value={scheduleFrom} onChange={setScheduleFrom} />}
      </Card>
    </Screen>
  );
}

/** The temporary password is only ever shown here and in the email. */
export function CredentialsSheet({ credentials, onClose }: { credentials: Credentials | null; onClose: () => void }) {
  const toast = useToast();
  const text = credentials ? `ICON Attendance sign-in\nEmail: ${credentials.email}\nTemporary password: ${credentials.password}` : '';
  return (
    <Sheet open={credentials !== null} onClose={onClose} title="Sign-in details">
      {credentials && <>
        <T color={credentials.emailSent ? C.sub : C.orangeText}>{credentials.emailSent ? `Emailed to ${credentials.email}. You can also share them yourself.` : 'The email could not be sent. Share these details yourself.'}</T>
        <Card style={{ gap: 4 }}><T v="label">Email</T><T v="strong" selectable>{credentials.email}</T><T v="label" style={{ marginTop: 10 }}>Temporary password</T><T v="title" selectable>{credentials.password}</T></Card>
        <T v="small">This password will not be shown again. A new one can be created at any time.</T>
        <Button title="Copy" icon="copy-outline" kind="soft" onPress={async () => { await Clipboard.setStringAsync(text); toast('Copied'); }} />
        {Platform.OS !== 'web' && <Button title="Share" icon="share-outline" kind="soft" onPress={() => Share.share({ message: text })} />}
        <Button title="Done" onPress={onClose} />
      </>}
    </Sheet>
  );
}
