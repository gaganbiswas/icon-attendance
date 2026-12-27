import { useState } from 'react';
import { View } from 'react-native';
import { api, message } from '../../../lib/api';
import type { Request } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { Button, Empty, ErrorText, Field, Pending, Screen, Segmented, Sheet, useToast } from '../../../ui/kit';
import { RequestCard } from '../../../ui/requests';

export default function AdminRequests() {
  const toast = useToast();
  const [tab, setTab] = useState<'pending' | 'done'>('pending');
  const [rejecting, setRejecting] = useState<Request | null>(null);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error, reload, refresh, refreshing } = useLoad<{ requests: Request[] }>('/admin/requests');
  const list = data?.requests.filter((r) => (r.status === 'pending') === (tab === 'pending')) ?? [];
  const approve = async (r: Request) => {
    try { await api('POST', `/admin/requests/${r.id}/decision`, { approve: true }); toast('Request approved'); } catch (e) { toast(message(e)); }
    await reload();
  };
  const reject = async () => {
    setProblem(null);
    try {
      await api('POST', `/admin/requests/${rejecting!.id}/decision`, { approve: false, note });
      setRejecting(null);
      toast('Request rejected');
      await reload();
    } catch (e) { setProblem(message(e)); }
  };
  const startReject = (r: Request) => { setNote(''); setProblem(null); setRejecting(r); };
  return (
    <Screen title="Requests" onRefresh={refresh} refreshing={refreshing}>
      <Segmented options={[{ key: 'pending', label: 'Waiting' }, { key: 'done', label: 'Decided' }]} value={tab} onChange={setTab} />
      {!data ? <Pending error={error} retry={reload} /> : list.length === 0
        ? <Empty icon="checkmark-done-outline" title={tab === 'pending' ? 'Nothing waiting' : 'Nothing decided yet'} text="Leave and correction requests from employees appear here." />
        : list.map((r) => (
          <RequestCard key={r.id} request={r}>
            {r.status === 'pending' && <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Reject" kind="soft" onPress={() => startReject(r)} style={{ flex: 1 }} /><Button title="Approve" onPress={() => approve(r)} style={{ flex: 1 }} />
            </View>}
            {r.status === 'approved' && r.kind === 'leave' && <Button title="Cancel this leave" kind="soft" onPress={() => startReject(r)} />}
          </RequestCard>
        ))}
      <Sheet open={rejecting !== null} onClose={() => setRejecting(null)} title={rejecting?.status === 'approved' ? 'Cancel leave' : 'Reject request'}>
        <Field label="Note to the employee (optional)" value={note} onChangeText={setNote} maxLength={300} />
        <ErrorText>{problem}</ErrorText>
        <Button title={rejecting?.status === 'approved' ? 'Cancel leave' : 'Reject'} kind="danger" onPress={reject} />
      </Sheet>
    </Screen>
  );
}
