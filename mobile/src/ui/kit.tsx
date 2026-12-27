import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { createContext, use, useCallback, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addMonths, dateLabel, monthDates, monthLabel, weekday, WEEKDAYS } from '../lib/dates';
import type { Status } from '../lib/types';
import { C, F, STATUS } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = ({ name, size = 20, color = C.ink }: { name: IconName; size?: number; color?: string }) => <Ionicons name={name} size={size} color={color} />;

const TEXT = {
  hero: { fontFamily: F.heavy, fontSize: 30, lineHeight: 38, letterSpacing: -0.6 },
  title: { fontFamily: F.heavy, fontSize: 24, lineHeight: 31, letterSpacing: -0.4 },
  heading: { fontFamily: F.bold, fontSize: 17, lineHeight: 23 },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 22 },
  strong: { fontFamily: F.bold, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.sub },
  label: { fontFamily: F.semi, fontSize: 13, lineHeight: 18, color: C.sub },
} satisfies Record<string, TextStyle>;
export const T = ({ v = 'body', color, style, ...rest }: TextProps & { v?: keyof typeof TEXT; color?: string }) => (
  <Text {...rest} style={[{ color: C.ink }, TEXT[v], color ? { color } : null, style]} />
);

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.card, style]}>{children}</View>;

export function Screen({ title, subtitle, back, right, children, footer, onRefresh, refreshing = false }: {
  title?: string; subtitle?: string; back?: boolean; right?: ReactNode; children: ReactNode; footer?: ReactNode; onRefresh?: () => void; refreshing?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding">
      <ScrollView
        style={{ marginTop: insets.top }}
        contentContainerStyle={[s.page, { paddingTop: 16, paddingBottom: footer ? 24 : insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh && <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.sub} />}
      >
        {back && <IconButton name="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
        {title && (
          <View style={s.between}>
            <View style={{ flex: 1 }}>
              <T v="title" accessibilityRole="header">{title}</T>
              {subtitle && <T color={C.sub}>{subtitle}</T>}
            </View>
            {right}
          </View>
        )}
        {children}
      </ScrollView>
      {footer && <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}><View style={s.footerInner}>{footer}</View></View>}
    </KeyboardAvoidingView>
  );
}

export const IconButton = ({ name, label, onPress, disabled }: { name: IconName; label: string; onPress: () => void; disabled?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={6}
    style={({ pressed }) => [s.iconButton, (pressed || disabled) && { opacity: disabled ? 0.35 : 0.6 }]}>
    <Icon name={name} />
  </Pressable>
);

const BUTTON = {
  primary: { bg: C.ink, fg: '#fff' }, blue: { bg: C.blue, fg: '#fff' }, soft: { bg: C.fill, fg: C.ink }, danger: { bg: C.redSoft, fg: C.red },
};
/** Shows a spinner and ignores further taps until an async onPress settles. */
export function Button({ title, onPress, kind = 'primary', icon, disabled, style }: {
  title: string; onPress: () => unknown; kind?: keyof typeof BUTTON; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const { bg, fg } = BUTTON[kind];
  const press = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try { await onPress(); } finally { running.current = false; setBusy(false); }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled }} disabled={disabled || busy} onPress={press}
      style={({ pressed }) => [s.button, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <>{icon && <Icon name={icon} color={fg} />}<T v="strong" color={fg} numberOfLines={1}>{title}</T></>}
    </Pressable>
  );
}

export function Field({ label, hint, style, secureTextEntry, ...rest }: ComponentProps<typeof TextInput> & { label: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={s.field}>
      <T v="label">{label}</T>
      <View style={[s.input, focused && { borderColor: C.blue }]}>
        <TextInput {...rest} accessibilityLabel={label} secureTextEntry={secureTextEntry && hidden} placeholderTextColor={C.faint}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[s.inputText, style]} />
        {secureTextEntry && (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden(!hidden)} hitSlop={10}>
            <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} color={C.sub} />
          </Pressable>
        )}
      </View>
      {hint && <T v="small">{hint}</T>}
    </View>
  );
}

export function Segmented<K extends string>({ options, value, onChange }: { options: readonly { key: K; label: string }[]; value: K; onChange: (key: K) => void }) {
  return (
    <View style={s.segments}>
      {options.map((o) => (
        <Pressable key={o.key} accessibilityRole="button" accessibilityState={{ selected: o.key === value }} onPress={() => onChange(o.key)}
          style={[s.segment, o.key === value && s.segmentOn]}>
          <T v="label" color={o.key === value ? C.ink : C.sub} numberOfLines={1}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** 24-hour 'HH:MM' value, typed as hour, minute and AM/PM. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [h, m] = value.split(':').map(Number);
  const [hour, setHour] = useState(String(h % 12 || 12));
  const [minute, setMinute] = useState(String(m).padStart(2, '0'));
  const pm = h >= 12;
  const commit = (hText: string, mText: string, isPm: boolean) => {
    const hh = Math.min(12, Math.max(1, Number(hText) || 12));
    const mm = Math.min(59, Number(mText) || 0);
    onChange(`${String((hh % 12) + (isPm ? 12 : 0)).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  };
  const digits = (t: string) => t.replace(/\D/g, '').slice(0, 2);
  const normalise = () => { setHour(String(h % 12 || 12)); setMinute(String(m).padStart(2, '0')); };
  return (
    <View style={s.field}>
      <T v="label">{label}</T>
      <View style={[s.input, { gap: 4 }]}>
        <TextInput accessibilityLabel={`${label} hour`} value={hour} keyboardType="number-pad" selectTextOnFocus onBlur={normalise} style={s.timeText}
          onChangeText={(t) => { setHour(digits(t)); commit(digits(t), minute, pm); }} />
        <T v="strong">:</T>
        <TextInput accessibilityLabel={`${label} minute`} value={minute} keyboardType="number-pad" selectTextOnFocus onBlur={normalise} style={s.timeText}
          onChangeText={(t) => { setMinute(digits(t)); commit(hour, digits(t), pm); }} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${pm ? 'PM' : 'AM'}, tap to switch`} onPress={() => commit(hour, minute, !pm)} style={s.meridiem}>
          <T v="label" color={C.blue}>{pm ? 'PM' : 'AM'}</T>
        </Pressable>
      </View>
    </View>
  );
}

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(value.slice(0, 7));
  return (
    <View style={s.field}>
      <T v="label">{label}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${dateLabel(value)}`} onPress={() => { setMonth(value.slice(0, 7)); setOpen(true); }} style={s.input}>
        <T style={{ flex: 1 }}>{dateLabel(value)}</T>
        <Icon name="calendar-outline" color={C.sub} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View style={s.between}>
          <IconButton name="play-back-outline" label="Previous year" onPress={() => setMonth(addMonths(month, -12))} />
          <IconButton name="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
          <T v="strong" style={{ flex: 1, textAlign: 'center' }}>{monthLabel(month)}</T>
          <IconButton name="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
          <IconButton name="play-forward-outline" label="Next year" onPress={() => setMonth(addMonths(month, 12))} />
        </View>
        <Grid month={month} renderDay={(date) => (
          <Pressable accessibilityRole="button" accessibilityLabel={dateLabel(date)} onPress={() => { onChange(date); setOpen(false); }}
            style={[s.pick, date === value && { backgroundColor: C.blue }]}>
            <T v="strong" color={date === value ? '#fff' : C.ink}>{Number(date.slice(8))}</T>
          </Pressable>
        )} />
      </Sheet>
    </View>
  );
}

/** Seven-column month grid, Sunday first. */
export function Grid({ month, renderDay }: { month: string; renderDay: (date: string) => ReactNode }) {
  const dates = monthDates(month);
  const cells: (string | null)[] = [...Array(weekday(dates[0])).fill(null), ...dates];
  while (cells.length % 7) cells.push(null);
  return (
    <View style={{ gap: 6 }}>
      <View style={s.week}>{WEEKDAYS.map((d) => <T key={d} v="small" style={s.weekday}>{d}</T>)}</View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={s.week}>
          {cells.slice(w * 7, w * 7 + 7).map((date, i) => <View key={i} style={s.cell}>{date && renderDay(date)}</View>)}
        </View>
      ))}
    </View>
  );
}

export function WeekOffField({ label = 'Week off', value, onChange }: { label?: string; value: number[]; onChange: (value: number[]) => void }) {
  return (
    <View style={s.field}>
      <T v="label">{label}</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {WEEKDAYS.map((name, i) => {
          const on = value.includes(i);
          return (
            <Pressable key={name} accessibilityRole="checkbox" accessibilityLabel={name} accessibilityState={{ checked: on }}
              onPress={() => onChange(on ? value.filter((d) => d !== i) : [...value, i].sort())}
              style={[s.dayChip, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
              <T v="label" color={on ? '#fff' : C.sub}>{name}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Stepper({ label, hint, value, onChange, step, min, max, format }: {
  label: string; hint?: string; value: number; onChange: (value: number) => void; step: number; min: number; max: number; format: (value: number) => string;
}) {
  return (
    <View style={[s.between, { gap: 12 }]}>
      <View style={{ flex: 1 }}><T v="strong">{label}</T>{hint && <T v="small">{hint}</T>}</View>
      <IconButton name="remove" label={`Less: ${label}`} disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
      <T v="strong" style={{ minWidth: 62, textAlign: 'center' }}>{format(value)}</T>
      <IconButton name="add" label={`More: ${label}`} disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
    </View>
  );
}

export const Badge = ({ label, bg, fg }: { label: string; bg: string; fg: string }) => (
  <View style={[s.badge, { backgroundColor: bg }]}><T v="label" color={fg} style={{ fontSize: 12 }}>{label}</T></View>
);
export const StatusBadge = ({ status }: { status: Status }) => <Badge label={STATUS[status].label} bg={STATUS[status].soft} fg={STATUS[status].softText} />;

export const Avatar = ({ name, size = 42 }: { name: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.blueSoft, alignItems: 'center', justifyContent: 'center' }}>
    <T v="strong" color={C.blue} style={{ fontSize: size * 0.36 }}>{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</T>
  </View>
);

export function Row({ icon, title, subtitle, right, onPress, left }: { icon?: IconName; left?: ReactNode; title: string; subtitle?: string | null; right?: ReactNode; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
      {left ?? (icon && <View style={s.rowIcon}><Icon name={icon} /></View>)}
      <View style={{ flex: 1 }}><T v="strong" numberOfLines={1}>{title}</T>{subtitle ? <T v="small" numberOfLines={2}>{subtitle}</T> : null}</View>
      {right ?? (onPress && <Icon name="chevron-forward" size={18} color={C.faint} />)}
    </Pressable>
  );
}

export const Empty = ({ icon, title, text }: { icon: IconName; title: string; text: string }) => (
  <Card style={{ alignItems: 'center', paddingVertical: 36, gap: 6 }}>
    <Icon name={icon} size={30} color={C.faint} /><T v="heading">{title}</T><T color={C.sub} style={{ textAlign: 'center' }}>{text}</T>
  </Card>
);
/** Stands in for content that is loading or failed to load. */
export const Pending = ({ error, retry }: { error?: string; retry: () => unknown }) => error
  ? <Card style={{ gap: 12 }}><T>{error}</T><Button title="Try again" kind="soft" onPress={retry} /></Card>
  : <ActivityIndicator color={C.sub} style={{ marginVertical: 48 }} />;

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={s.backdrop} behavior="padding">
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <View style={[s.between, { padding: 20, paddingBottom: 8 }]}>
            <T v="heading" style={{ flex: 1 }}>{title}</T><IconButton name="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: insets.bottom + 24, gap: 16 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const ToastContext = createContext<(text: string) => void>(() => {});
export const useToast = () => use(ToastContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), 3500);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      {text && <View pointerEvents="none" style={[s.toastWrap, { bottom: insets.bottom + 84 }]}><View accessibilityLiveRegion="polite" style={s.toast}><T v="strong" color="#fff">{text}</T></View></View>}
    </ToastContext>
  );
}
export const ErrorText = ({ children }: { children: string | null }) => children
  ? <View accessibilityRole="alert" style={s.error}><Icon name="alert-circle" size={18} color={C.red} /><T color={C.red} style={{ flex: 1 }}>{children}</T></View> : null;

export const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, gap: 16 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18 },
  footer: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, paddingHorizontal: 20 },
  footerInner: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 52, borderRadius: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  field: { gap: 6, flexGrow: 1 },
  input: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14 },
  inputText: { flex: 1, minWidth: 0, fontFamily: F.regular, fontSize: 16, color: C.ink, paddingVertical: 12, ...Platform.select({ web: { outlineStyle: 'none' } as object }) },
  timeText: { width: 32, fontFamily: F.bold, fontSize: 17, color: C.ink, textAlign: 'center', paddingVertical: 12, ...Platform.select({ web: { outlineStyle: 'none' } as object }) },
  meridiem: { marginLeft: 'auto', backgroundColor: C.blueSoft, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8 },
  segments: { flexDirection: 'row', backgroundColor: C.fill, borderRadius: 14, padding: 4 },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11, paddingHorizontal: 4 },
  segmentOn: { backgroundColor: C.card },
  week: { flexDirection: 'row', gap: 6 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12 },
  cell: { flex: 1, aspectRatio: 1, maxHeight: 64 },
  pick: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  dayChip: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card },
  badge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 9 },
  rowIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.fill, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(16,20,30,0.5)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '90%', backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  toastWrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  toast: { backgroundColor: C.ink, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 12 },
  error: { flexDirection: 'row', gap: 8, backgroundColor: C.redSoft, borderRadius: 14, padding: 14 },
});
