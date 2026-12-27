import { Stack } from 'expo-router';
import { C } from '../../ui/theme';
export default function EmployeeLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />;
}
