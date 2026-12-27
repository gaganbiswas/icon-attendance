import type { Status } from '../lib/types';

export const C = {
  bg: '#F3F5F8', card: '#FFFFFF', ink: '#161B26', sub: '#5F6878', faint: '#98A1B0', line: '#E4E8EE', fill: '#EDF0F5',
  blue: '#2F5BEA', blueSoft: '#E6ECFF', green: '#22A565', greenSoft: '#DFF5E8', greenText: '#137244',
  orange: '#F58A1F', orangeSoft: '#FFEBD6', orangeText: '#A35103', red: '#D43B3B', redSoft: '#FCE6E6',
  purpleSoft: '#ECE3FC', purpleText: '#6A3FB5',
};
export const F = { regular: 'Manrope_500Medium', semi: 'Manrope_600SemiBold', bold: 'Manrope_700Bold', heavy: 'Manrope_800ExtraBold' };

/** Hard-edged diagonal split for half days. */
export const SPLIT = { colors: [C.green, C.green, C.orange, C.orange], locations: [0, 0.5, 0.5, 1] } as const;

export const STATUS: Record<Status, { label: string; bg: string; fg: string; soft: string; softText: string }> = {
  present: { label: 'Present', bg: C.green, fg: '#fff', soft: C.greenSoft, softText: C.greenText },
  half_day: { label: 'Half day', bg: C.orange, fg: '#fff', soft: C.orangeSoft, softText: C.orangeText },
  absent: { label: 'Absent', bg: C.orange, fg: '#fff', soft: C.orangeSoft, softText: C.orangeText },
  leave: { label: 'Leave', bg: C.blueSoft, fg: C.blue, soft: C.blueSoft, softText: C.blue },
  holiday: { label: 'Holiday', bg: C.purpleSoft, fg: C.purpleText, soft: C.purpleSoft, softText: C.purpleText },
  week_off: { label: 'Week off', bg: C.fill, fg: C.sub, soft: C.fill, softText: C.sub },
  working: { label: 'Working', bg: C.greenSoft, fg: C.greenText, soft: C.greenSoft, softText: C.greenText },
  pending: { label: 'Not in yet', bg: 'transparent', fg: C.ink, soft: C.fill, softText: C.sub },
  upcoming: { label: 'Upcoming', bg: 'transparent', fg: C.faint, soft: C.fill, softText: C.sub },
  none: { label: 'Not employed', bg: 'transparent', fg: '#C9CFD9', soft: C.fill, softText: C.sub },
};
