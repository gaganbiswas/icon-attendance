import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, message } from '../lib/api';
import { useSession } from '../lib/session';
import { Button, ErrorText, Field, Icon, Screen, T } from '../ui/kit';
import { C } from '../ui/theme';

export default function Login() {
  const router = useRouter();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      const { token } = await api<{ token: string }>('POST', '/auth/login', { email, password });
      await signIn(token);
    } catch (e) { setError(message(e)); }
  };
  return (
    <Screen>
      <View style={{ marginTop: 48, marginBottom: 12, gap: 14 }}>
        <View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="finger-print" size={32} color="#fff" /></View>
        <View><T v="hero" accessibilityRole="header">ICON Attendance</T><T color={C.sub}>Sign in with the email and password your organisation gave you.</T></View>
      </View>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" onSubmitEditing={submit} />
      <ErrorText>{error}</ErrorText>
      <Button title="Sign in" onPress={submit} disabled={!email || !password} />
      <Button title="Forgot password" kind="soft" onPress={() => router.push('/forgot')} />
      <View style={{ alignItems: 'center', gap: 10, marginTop: 20 }}>
        <T color={C.sub}>Setting up attendance for a company?</T>
        <Button title="Register your organisation" kind="soft" icon="business-outline" onPress={() => router.push('/register')} style={{ alignSelf: 'stretch' }} />
      </View>
    </Screen>
  );
}
