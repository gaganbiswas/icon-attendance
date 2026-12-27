import { Redirect } from 'expo-router';
import { useSession } from '../lib/session';

export default function Index() {
  const { me } = useSession();
  if (!me) return <Redirect href="/login" />;
  if (me.user.must_change_password) return <Redirect href="/change-password" />;
  return <Redirect href={me.user.role === 'superadmin' ? '/admin' : '/employee'} />;
}
