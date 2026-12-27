import { Platform } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Icon, type IconName } from './kit';
import { C, F } from './theme';

export function AppTabs({ tabs }: { tabs: { name: string; title: string; icon: string }[] }) {
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: C.blue, tabBarInactiveTintColor: C.sub, sceneStyle: { backgroundColor: C.bg },
      tabBarLabelStyle: { fontFamily: F.semi, fontSize: 11 }, tabBarStyle: { backgroundColor: C.card, borderTopColor: C.line, ...(Platform.OS === 'web' && { height: 64, paddingBottom: 6 }) },
    }}>
      {tabs.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title, tabBarIcon: ({ color, focused }) => <Icon name={(focused ? t.icon : `${t.icon}-outline`) as IconName} size={23} color={String(color)} /> }} />
      ))}
    </Tabs>
  );
}
