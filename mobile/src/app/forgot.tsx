import { useState } from 'react';
import { api, message } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, ErrorText, Field, Screen } from '../ui/kit';

export default function Forgot() {
  const { signIn } = useSession();
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const attempt = (work: () => Promise<void>) => async () => {
    setError(null);
    try { await work(); } catch (e) { setError(message(e)); }
  };
  if (!sent) {
    return (
      <Screen back title="Forgot password" subtitle="We will email you a 6-digit code.">
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
        <ErrorText>{error}</ErrorText>
        <Button title="Send code" disabled={!email} onPress={attempt(async () => { await api('POST', '/auth/forgot', { email }); setSent(true); })} />
      </Screen>
    );
  }
  return (
    <Screen back title="Enter your code" subtitle={`If ${email} has an account, a code is on its way.`}>
      <Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" />
      <Field label="New password" hint="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <ErrorText>{error}</ErrorText>
      <Button title="Set new password" disabled={code.length !== 6 || password.length < 8}
        onPress={attempt(async () => signIn((await api<{ token: string }>('POST', '/auth/reset', { email, code, password })).token))} />
      <Button title="Use a different email" kind="soft" onPress={() => { setSent(false); setCode(''); setError(null); }} />
    </Screen>
  );
}
