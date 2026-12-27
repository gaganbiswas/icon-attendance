import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SessionProvider, useSession } from '../lib/session';
import { Button, T, ToastProvider } from '../ui/kit';
import { C } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { me, loading, error, refresh, signOut } = useSession();
  const [fontsLoaded, fontError] = useFonts({ Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const ready = !loading && (fontsLoaded || Boolean(fontError));
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;
  if (error && !me) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 14, backgroundColor: C.bg, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
        <T v="title">Can't connect</T><T color={C.sub}>{error}</T>
        <Button title="Try again" onPress={refresh} /><Button title="Sign out" kind="soft" onPress={signOut} />
      </View>
    );
  }
  const settled = me !== null && !me.user.must_change_password;
  // Signing in or out replaces a screen that is no longer allowed with this route, in the same render.
  const home = !me ? 'login' : me.user.must_change_password ? 'change-password' : me.user.role === 'superadmin' ? 'admin' : 'employee';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Screen name="index" />
      <Stack.Protected redirectTo={home} guard={!me}>
        <Stack.Screen name="login" /><Stack.Screen name="register" /><Stack.Screen name="forgot" />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={me !== null}><Stack.Screen name="change-password" /></Stack.Protected>
      <Stack.Protected redirectTo={home} guard={settled && me.user.role === 'employee'}><Stack.Screen name="employee" /></Stack.Protected>
      <Stack.Protected redirectTo={home} guard={settled && me.user.role === 'superadmin'}><Stack.Screen name="admin" /></Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return <SessionProvider><ToastProvider><StatusBar style="dark" /><Navigation /></ToastProvider></SessionProvider>;
}
