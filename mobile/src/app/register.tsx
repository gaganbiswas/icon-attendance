import { useState } from 'react';
import { api, message } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, ErrorText, Field, Screen } from '../ui/kit';

export default function Register() {
  const { signIn } = useSession();
  const [form, setForm] = useState({ organization: '', name: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const submit = async () => {
    setError(null);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const { token } = await api<{ token: string }>('POST', '/auth/register', { ...form, timezone });
      await signIn(token);
    } catch (e) { setError(message(e)); }
  };
  return (
    <Screen back title="Register your organisation" subtitle="You will be its super admin and can add employees next.">
      <Field label="Organisation name" value={form.organization} onChangeText={set('organization')} autoComplete="organization" />
      <Field label="Your name" value={form.name} onChangeText={set('name')} autoComplete="name" />
      <Field label="Email" value={form.email} onChangeText={set('email')} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <Field label="Password" hint="At least 8 characters" value={form.password} onChangeText={set('password')} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <ErrorText>{error}</ErrorText>
      <Button title="Create organisation" onPress={submit} disabled={!form.organization || !form.name || !form.email || form.password.length < 8} />
    </Screen>
  );
}
