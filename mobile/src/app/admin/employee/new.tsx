import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api } from '../../../lib/api';
import type { Credentials } from '../../../lib/types';
import { CredentialsSheet, EmployeeForm } from '../../../ui/employee-form';

export default function NewEmployee() {
  const router = useRouter();
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  return <>
    <EmployeeForm onSave={async (body) => setCredentials(await api<Credentials>('POST', '/admin/employees', body))} />
    <CredentialsSheet credentials={credentials} onClose={() => { setCredentials(null); router.replace('/admin/employees'); }} />
  </>;
}
