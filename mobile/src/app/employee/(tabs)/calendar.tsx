import { useRouter } from 'expo-router';
import { useState } from 'react';
import { dateLabel, todayIn } from '../../../lib/dates';
import { useMe } from '../../../lib/session';
import type { Day, MonthData } from '../../../lib/types';
import { useLoad } from '../../../lib/use-load';
import { AttendanceCalendar, DayDetail, SummaryCard } from '../../../ui/attendance';
import { Button, Pending, Screen, Sheet } from '../../../ui/kit';

export default function Calendar() {
  const router = useRouter();
  const today = todayIn(useMe().org.timezone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<Day | null>(null);
  const { data, error, reload, refresh, refreshing } = useLoad<MonthData>(`/attendance/month?month=${month}`);
  const canCorrect = day && day.date <= today && !['none', 'working', 'pending'].includes(day.status);
  return (
    <Screen title="My attendance" onRefresh={refresh} refreshing={refreshing}>
      <AttendanceCalendar month={month} onMonth={setMonth} data={data} today={today} onDay={setDay} />
      {data ? <SummaryCard summary={data.summary} /> : <Pending error={error} retry={reload} />}
      <Sheet open={day !== null} onClose={() => setDay(null)} title={day ? dateLabel(day.date) : ''}>
        {day && <DayDetail day={day} />}
        {canCorrect && <Button title="Request a correction" kind="soft" icon="create-outline" onPress={() => { setDay(null); router.push(`/employee/new-request?kind=correction&date=${day.date}`); }} />}
      </Sheet>
    </Screen>
  );
}
