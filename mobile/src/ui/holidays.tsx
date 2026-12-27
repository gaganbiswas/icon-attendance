import { useState } from 'react';
import { View } from 'react-native';
import { api, message } from '../lib/api';
import { dateLabel, todayIn } from '../lib/dates';
import { useMe } from '../lib/session';
import type { Holiday } from '../lib/types';
import { useLoad } from '../lib/use-load';
import { Button, Card, DateField, Empty, ErrorText, Field, IconButton, Pending, Row, s, Screen, Segmented, Sheet, T, useToast } from './kit';

/** One holiday per line: "2027-01-26 Republic Day" or "26/01/2027, Republic Day". */
export function parseHolidays(text: string) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = /^(?:(\d{4})-(\d\d?)-(\d\d?)|(\d\d?)[/.-](\d\d?)[/.-](\d{4}))[\s,;:–-]+(.+)$/.exec(line);
    if (!m) throw new Error(`Could not read "${line}". Write a date, then the name.`);
    const [y, mo, d] = m[1] ? [m[1], m[2], m[3]] : [m[6], m[5], m[4]];
    return { date: `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`, name: m[7].trim() };
  });
}

export function HolidaysScreen({ editable }: { editable?: boolean }) {
  const today = todayIn(useMe().org.timezone);
  const toast = useToast();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const { data, error, reload } = useLoad<{ holidays: Holiday[] }>(`/holidays?year=${year}`);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'one' | 'list'>('one');
  const [date, setDate] = useState(today);
  const [name, setName] = useState('');
  const [list, setList] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const add = async () => {
    setProblem(null);
    try {
      const holidays = mode === 'one' ? [{ date, name }] : parseHolidays(list);
      await api('POST', '/admin/holidays', { holidays });
      setOpen(false); setName(''); setList('');
      toast(holidays.length === 1 ? 'Holiday added' : `${holidays.length} holidays added`);
      const addedYear = Number(holidays[0].date.slice(0, 4));
      if (addedYear === year) await reload(); else setYear(addedYear);
    } catch (e) { setProblem(message(e)); }
  };
  const remove = async (h: Holiday) => {
    try { await api('DELETE', `/admin/holidays/${h.id}`); toast(`${h.name} removed`); } catch (e) { toast(message(e)); }
    await reload();
  };
  return (
    <Screen back title="Holidays">
      <View style={s.between}>
        <IconButton name="chevron-back" label="Previous year" onPress={() => setYear(year - 1)} />
        <T v="heading">{year}</T>
        <IconButton name="chevron-forward" label="Next year" onPress={() => setYear(year + 1)} />
      </View>
      {editable && <Button title="Add holidays" icon="add" onPress={() => { setDate(year === Number(today.slice(0, 4)) ? today : `${year}-01-01`); setProblem(null); setOpen(true); }} />}
      {!data ? <Pending error={error} retry={reload} /> : data.holidays.length === 0
        ? <Empty icon="sparkles-outline" title={`No holidays in ${year}`} text={editable ? 'Added holidays count as days off for everyone.' : 'Your organisation has not added any yet.'} />
        : <Card style={{ paddingVertical: 6 }}>{data.holidays.map((h) => (
            <Row key={h.id} icon="sparkles-outline" title={h.name} subtitle={dateLabel(h.date)} right={editable ? <IconButton name="trash-outline" label={`Remove ${h.name}`} onPress={() => void remove(h)} /> : <View />} />
          ))}</Card>}
      <Sheet open={open} onClose={() => setOpen(false)} title="Add holidays">
        <Segmented options={[{ key: 'one', label: 'One holiday' }, { key: 'list', label: 'Paste a list' }]} value={mode} onChange={setMode} />
        {mode === 'one'
          ? <><DateField key={date} label="Date" value={date} onChange={setDate} /><Field label="Name" value={name} onChangeText={setName} maxLength={100} /></>
          : <Field label="Holidays" hint="One per line: date (YYYY-MM-DD or DD/MM/YYYY), then the name." placeholder={`${year}-01-26 Republic Day\n15/08/${year} Independence Day`} value={list} onChangeText={setList} multiline style={{ minHeight: 160, textAlignVertical: 'top' }} />}
        <ErrorText>{problem}</ErrorText>
        <Button title="Add" onPress={add} disabled={mode === 'one' ? !name.trim() : !list.trim()} />
      </Sheet>
    </Screen>
  );
}
