import { useRouter } from 'expo-router';
import { useState } from 'react';
import { api, message } from '../lib/api';
import { useMe, useSession } from '../lib/session';
import { Button, ErrorText, Field, Screen, useToast } from '../ui/kit';

export default function ChangePassword() {
  const { user } = useMe();
  const { refresh, signOut } = useSession();
  const router = useRouter();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const forced = user.must_change_password;
  const submit = async () => {
    setError(null);
    try {
      await api('POST', '/me/password', { current, password });
      await refresh();
      toast('Password changed');
      if (forced) router.replace('/'); else if (router.canGoBack()) router.back(); else router.replace('/');
    } catch (e) { setError(message(e)); }
  };
  return (
    <Screen back={!forced} title={forced ? `Welcome, ${user.name.split(' ')[0]}` : 'Change password'} subtitle={forced ? 'Choose your own password to continue.' : 'Your other devices will be signed out.'}>
      <Field label={forced ? 'Temporary password' : 'Current password'} value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
      <Field label="New password" hint="At least 8 characters" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <ErrorText>{error}</ErrorText>
      <Button title="Save password" onPress={submit} disabled={!current || password.length < 8} />
      {forced && <Button title="Sign out" kind="soft" onPress={signOut} />}
    </Screen>
  );
}
