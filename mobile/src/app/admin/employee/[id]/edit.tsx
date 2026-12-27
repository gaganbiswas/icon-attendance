import { useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../../../lib/api';
import type { Employee } from '../../../../lib/types';
import { useLoad } from '../../../../lib/use-load';
import { EmployeeForm } from '../../../../ui/employee-form';
import { Pending, Screen, useToast } from '../../../../ui/kit';

export default function EditEmployee() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useLoad<{ employee: Employee }>(`/admin/employees/${id}`);
  if (!data) return <Screen back title="Edit employee"><Pending error={error} retry={reload} /></Screen>;
  return <EmployeeForm employee={data.employee} onSave={async (body) => {
    await api('PUT', `/admin/employees/${id}`, body);
    toast('Changes saved');
    if (router.canGoBack()) router.back(); else router.replace(`/admin/employee/${id}`);
  }} />;
}
