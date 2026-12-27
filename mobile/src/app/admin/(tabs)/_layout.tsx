import { AppTabs } from '../../../ui/tabs';
export default function AdminTabs() {
  return <AppTabs tabs={[
    { name: 'index', title: 'Today', icon: 'today' }, { name: 'employees', title: 'Employees', icon: 'people' },
    { name: 'requests', title: 'Requests', icon: 'document-text' }, { name: 'organisation', title: 'Organisation', icon: 'business' },
  ]} />;
}
