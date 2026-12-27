import { AppTabs } from '../../../ui/tabs';
export default function EmployeeTabs() {
  return <AppTabs tabs={[
    { name: 'index', title: 'Today', icon: 'time' }, { name: 'calendar', title: 'Calendar', icon: 'calendar' },
    { name: 'requests', title: 'Requests', icon: 'document-text' }, { name: 'profile', title: 'Profile', icon: 'person' },
  ]} />;
}
