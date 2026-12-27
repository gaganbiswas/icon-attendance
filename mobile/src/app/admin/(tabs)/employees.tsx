import { useRouter } from 'expo-router';
import { useState } from 'react';
import { clock, weekOffLabel } from '../../../lib/dates';
import type { Employee } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { Avatar, Badge, Button, Card, Empty, Field, Pending, Row, Screen, T } from '../../../ui/kit';
import { C } from '../../../ui/theme';

export default function Employees() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const { data, error, reload, refresh, refreshing } = useLoad<{ employees: Employee[] }>('/admin/employees');
  const q = query.trim().toLowerCase();
  const list = data?.employees.filter((e) => [e.name, e.email, e.employee_code, e.department, e.designation].some((v) => v?.toLowerCase().includes(q))) ?? [];
  return (
    <Screen title="Employees" subtitle={data && `${data.employees.filter((e) => e.active).length} active`} onRefresh={refresh} refreshing={refreshing}>
      <Button title="Add employee" icon="person-add-outline" onPress={() => router.push('/admin/employee/new')} />
      {!data ? <Pending error={error} retry={reload} /> : data.employees.length === 0
        ? <Empty icon="people-outline" title="No employees yet" text="Each person you add gets an email with their sign-in details." />
        : <>
            {data.employees.length > 5 && <Field label="Search" value={query} onChangeText={setQuery} placeholder="Name, ID or department" />}
            <Card style={{ paddingVertical: 6 }}>
              {list.length === 0 && <T color={C.sub} style={{ paddingVertical: 14 }}>No matches.</T>}
              {list.map((e) => (
                <Row key={e.id} left={<Avatar name={e.name} />} title={e.name} onPress={() => router.push(`/admin/employee/${e.id}`)}
                  subtitle={`${e.employee_code} · ${clock(e.schedule.shift_start)} – ${clock(e.schedule.shift_end)} · Off ${weekOffLabel(e.schedule.week_off)}`}
                  right={e.active ? undefined : <Badge label="Inactive" bg={C.fill} fg={C.sub} />} />
              ))}
            </Card>
          </>}
    </Screen>
  );
}
