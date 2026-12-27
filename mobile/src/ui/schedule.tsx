import { View } from 'react-native';
import { duration } from '../lib/dates';
import { Stepper, TimeField, WeekOffField } from './kit';

export interface ScheduleForm { shiftStart: string; shiftEnd: string; minMinutes: number; weekOff: number[] }
export function ScheduleFields({ value, onChange }: { value: ScheduleForm; onChange: (value: ScheduleForm) => void }) {
  const set = (patch: Partial<ScheduleForm>) => onChange({ ...value, ...patch });
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}><TimeField label="Clock in" value={value.shiftStart} onChange={(shiftStart) => set({ shiftStart })} /></View>
        <View style={{ flex: 1 }}><TimeField label="Clock out" value={value.shiftEnd} onChange={(shiftEnd) => set({ shiftEnd })} /></View>
      </View>
      <Stepper label="Minimum hours" hint="Needed for a full day" value={value.minMinutes} onChange={(minMinutes) => set({ minMinutes })} step={15} min={30} max={960} format={duration} />
      <WeekOffField value={value.weekOff} onChange={(weekOff) => set({ weekOff })} />
    </View>
  );
}
