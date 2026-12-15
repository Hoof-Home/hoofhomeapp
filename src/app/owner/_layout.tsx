import { useRoleTabs } from '@/components/BottomBar';
import { RoleTabs } from '@/components/RoleTabs';

export default function OwnerLayout() {
  return <RoleTabs roles={['owner']} tabs={useRoleTabs()?.tabs ?? []} />;
}
