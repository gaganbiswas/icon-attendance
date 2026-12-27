import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { clock, dateLabel, duration, weekOffLabel } from '../../../lib/dates';
import { useMe, useSession } from '../../../lib/session';
import type { Day } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { Avatar, Button, Card, Row, Screen, T } from '../../../ui/kit';
import { C } from '../../../ui/theme';

export default function Profile() {
  const { user, org } = useMe();
  const { signOut } = useSession();
  const router = useRouter();
  const { data } = useLoad<{ day: Day; weekOff: number[] }>('/attendance/today');
  const facts = [
    ['Employee ID', user.employee_code], ['Department', user.department], ['Phone', user.phone], ['Joined', user.joined_on && dateLabel(user.joined_on)],
    ['Shift', data && `${clock(data.day.shift.start)} – ${clock(data.day.shift.end)}`], ['Minimum hours', data && duration(data.day.shift.minMinutes)],
    ['Week off', data && weekOffLabel(data.weekOff)], ['Grace time', `${org.grace_minutes} min`], ['Half day from', duration(org.half_day_minutes)],
  ].filter(([, value]) => value);
  return (
    <Screen title="Profile">
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={user.name} size={56} />
        <View style={{ flex: 1 }}><T v="heading">{user.name}</T><T v="small">{[user.designation, org.name].filter(Boolean).join(' · ')}</T><T v="small">{user.email}</T></View>
      </Card>
      <Card style={{ gap: 12 }}>
        {facts.map(([label, value]) => <View key={label} style={{ flexDirection: 'row', gap: 12 }}><T color={C.sub} style={{ flex: 1 }}>{label}</T><T v="strong" style={{ flexShrink: 1, textAlign: 'right' }}>{value}</T></View>)}
      </Card>
      <Card style={{ paddingVertical: 6 }}>
        <Row icon="sparkles-outline" title="Holidays" onPress={() => router.push('/employee/holidays')} />
        <Row icon="key-outline" title="Change password" onPress={() => router.push('/change-password')} />
      </Card>
      <Button title="Sign out" kind="danger" onPress={signOut} />
    </Screen>
  );
}
