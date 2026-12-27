import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { api, message } from '../../../lib/api';
import type { Request } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { Button, Empty, Pending, Screen, useToast } from '../../../ui/kit';
import { RequestCard } from '../../../ui/requests';

export default function Requests() {
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload, refresh, refreshing } = useLoad<{ requests: Request[] }>('/requests');
  const withdraw = async (id: string) => {
    try { await api('DELETE', `/requests/${id}`); toast('Request withdrawn'); } catch (e) { toast(message(e)); }
    await reload();
  };
  return (
    <Screen title="Requests" onRefresh={refresh} refreshing={refreshing}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Apply for leave" icon="airplane-outline" onPress={() => router.push('/employee/new-request?kind=leave')} style={{ flex: 1 }} />
        <Button title="Correction" kind="soft" icon="create-outline" onPress={() => router.push('/employee/new-request?kind=correction')} style={{ flex: 1 }} />
      </View>
      {!data ? <Pending error={error} retry={reload} /> : data.requests.length === 0
        ? <Empty icon="document-text-outline" title="No requests yet" text="Leave and correction requests appear here with their status." />
        : data.requests.map((r) => <RequestCard key={r.id} request={r}>{r.status === 'pending' && <Button title="Withdraw" kind="soft" onPress={() => withdraw(r.id)} />}</RequestCard>)}
    </Screen>
  );
}
