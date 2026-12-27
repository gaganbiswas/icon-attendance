import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { duration } from '../../../lib/dates';
import { useMe, useSession } from '../../../lib/session';
import { Avatar, Button, Card, Row, Screen, T } from '../../../ui/kit';

export default function Organisation() {
  const router = useRouter();
  const { user, org } = useMe();
  const { signOut } = useSession();
  return (
    <Screen title="Organisation">
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={org.name} size={56} />
        <View style={{ flex: 1 }}><T v="heading">{org.name}</T><T v="small">{user.name} · Super admin</T><T v="small">{user.email}</T></View>
      </Card>
      <Card style={{ paddingVertical: 6 }}>
        <Row icon="download-outline" title="Excel report" subtitle="All employees for any month" onPress={() => router.push('/admin/export')} />
        <Row icon="sparkles-outline" title="Holidays" subtitle="The holiday list for each year" onPress={() => router.push('/admin/holidays')} />
        <Row icon="options-outline" title="Attendance rules" subtitle={`Grace ${org.grace_minutes} min · half day from ${duration(org.half_day_minutes)}`} onPress={() => router.push('/admin/settings')} />
        <Row icon="key-outline" title="Change password" onPress={() => router.push('/change-password')} />
      </Card>
      <Button title="Sign out" kind="danger" onPress={signOut} />
    </Screen>
  );
}
