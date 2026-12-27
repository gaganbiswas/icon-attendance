import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, message } from '../../lib/api';
import { todayIn } from '../../lib/dates';
import { useMe } from '../../lib/session';
import { Button, DateField, ErrorText, Field, Screen, Segmented, TimeField, useToast } from '../../ui/kit';

const TYPES = [{ key: 'casual', label: 'Casual' }, { key: 'sick', label: 'Sick' }, { key: 'earned', label: 'Earned' }, { key: 'unpaid', label: 'Unpaid' }] as const;

export default function NewRequest() {
  const params = useLocalSearchParams<{ kind: string; date?: string }>();
  const leave = params.kind === 'leave';
  const { org } = useMe();
  const router = useRouter();
  const toast = useToast();
  const [from, setFrom] = useState(params.date ?? todayIn(org.timezone));
  const [to, setTo] = useState(from);
  const [leaveType, setLeaveType] = useState<(typeof TYPES)[number]['key']>('casual');
  const [clockIn, setClockIn] = useState(org.default_shift_start);
  const [clockOut, setClockOut] = useState(org.default_shift_end);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      await api('POST', '/requests', leave ? { kind: 'leave', from, to, leaveType, reason } : { kind: 'correction', date: from, clockIn, clockOut, reason });
      toast('Request sent');
      if (router.canGoBack()) router.back(); else router.replace('/employee/requests');
    } catch (e) { setError(message(e)); }
  };
  return (
    <Screen back title={leave ? 'Apply for leave' : 'Request a correction'} subtitle={leave ? undefined : 'Enter the times you actually worked.'}>
      {leave ? <>
        <Segmented options={TYPES} value={leaveType} onChange={setLeaveType} />
        <DateField label="First day" value={from} onChange={(d) => { setFrom(d); if (to < d) setTo(d); }} />
        <DateField label="Last day" value={to} onChange={(d) => { setTo(d); if (d < from) setFrom(d); }} />
      </> : <>
        <DateField label="Date" value={from} onChange={setFrom} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><TimeField label="Clock in" value={clockIn} onChange={setClockIn} /></View>
          <View style={{ flex: 1 }}><TimeField label="Clock out" value={clockOut} onChange={setClockOut} /></View>
        </View>
      </>}
      <Field label="Reason" value={reason} onChangeText={setReason} multiline maxLength={500} style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <ErrorText>{error}</ErrorText>
      <Button title="Send request" onPress={submit} disabled={!reason.trim()} />
    </Screen>
  );
}
