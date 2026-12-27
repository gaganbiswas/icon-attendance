import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api, message } from '../../lib/api';
import { duration } from '../../lib/dates';
import { useMe, useSession } from '../../lib/session';
import { Button, Card, ErrorText, Field, Screen, Stepper, T, useToast } from '../../ui/kit';
import { ScheduleFields, type ScheduleForm } from '../../ui/schedule';

export default function Settings() {
  const { org } = useMe();
  const { refresh } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(org.name);
  const [timezone, setTimezone] = useState(org.timezone);
  const [graceMinutes, setGrace] = useState(org.grace_minutes);
  const [halfDayMinutes, setHalfDay] = useState(org.half_day_minutes);
  const [defaults, setDefaults] = useState<ScheduleForm>({ shiftStart: org.default_shift_start, shiftEnd: org.default_shift_end, minMinutes: org.default_min_minutes, weekOff: org.default_week_off });
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    try {
      await api('PUT', '/admin/org', { name, timezone, graceMinutes, halfDayMinutes, defaults });
      await refresh();
      toast('Rules saved');
      if (router.canGoBack()) router.back(); else router.replace('/admin/organisation');
    } catch (e) { setError(message(e)); }
  };
  return (
    <Screen back title="Attendance rules" subtitle="Changes count from today. Earlier days stay as they are." footer={<Button title="Save" onPress={save} />}>
      <Card style={{ gap: 18 }}>
        <Stepper label="Grace time" hint="Arriving this late is still on time" value={graceMinutes} onChange={setGrace} step={5} min={0} max={240} format={(v) => `${v} min`} />
        <Stepper label="Half day from" hint="Fewer hours than this is absent" value={halfDayMinutes} onChange={setHalfDay} step={15} min={30} max={720} format={duration} />
      </Card>
      <T v="heading">Defaults for new employees</T>
      <Card><ScheduleFields value={defaults} onChange={setDefaults} /></Card>
      <T v="heading">Organisation</T>
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Timezone" value={timezone} onChangeText={setTimezone} autoCapitalize="none" autoCorrect={false} hint="For example Asia/Kolkata" />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
