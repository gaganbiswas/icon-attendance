import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { downloadExcel, message } from '../../lib/api';
import { monthLabel, todayIn } from '../../lib/dates';
import { useMe } from '../../lib/session';
import { Button, Card, ErrorText, IconButton, s, Screen, T } from '../../ui/kit';
import { C } from '../../ui/theme';

export default function Export() {
  const now = todayIn(useMe().org.timezone).slice(0, 7);
  const [month, setMonth] = useState(now);
  const [error, setError] = useState<string | null>(null);
  const year = Number(month.slice(0, 4));
  const pick = (y: number, m: string) => setMonth(`${y}-${m}` > now ? now : `${y}-${m}`);
  return (
    <Screen back title="Excel report" subtitle="Attendance of all employees for one month.">
      <Card style={{ gap: 14 }}>
        <View style={s.between}>
          <IconButton name="chevron-back" label="Previous year" onPress={() => pick(year - 1, month.slice(5))} />
          <T v="heading">{year}</T>
          <IconButton name="chevron-forward" label="Next year" disabled={year >= Number(now.slice(0, 4))} onPress={() => pick(year + 1, month.slice(5))} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => {
            const on = month.endsWith(`-${m}`), future = `${year}-${m}` > now;
            return (
              <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: on, disabled: future }} disabled={future} onPress={() => pick(year, m)}
                style={{ width: '22%', flexGrow: 1, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.ink : C.fill, opacity: future ? 0.4 : 1 }}>
                <T v="strong" color={on ? '#fff' : C.ink}>{monthLabel(`${year}-${m}`).slice(0, 3)}</T>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <T color={C.sub}>The file has a summary per employee, a colour-coded register, and a daily log with times and locations.</T>
      <ErrorText>{error}</ErrorText>
      <Button title={`Download ${monthLabel(month)}`} icon="download-outline" onPress={async () => { setError(null); try { await downloadExcel(month); } catch (e) { setError(message(e)); } }} />
    </Screen>
  );
}
