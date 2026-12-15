import { useRoleTabs } from '@/components/BottomBar';
import { RoleTabs } from '@/components/RoleTabs';

export default function YardLayout() {
  return <RoleTabs roles={['yard', 'staff']} tabs={useRoleTabs()?.tabs ?? []} />;
}
