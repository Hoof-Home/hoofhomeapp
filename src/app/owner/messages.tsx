import { Tip } from '@/components/help';
import { ThreadView } from '@/components/ThreadView';
import { useMe } from '@/data/store';
import { only } from '@/components/guards';

// Horse owners have one conversation: with the yard team.
function OwnerMessages() {
  const me = useMe();
  return (
    <>
      <Tip screen="messages" />
      <ThreadView ownerId={me.id} />
    </>
  );
}

export default only(['owner'], OwnerMessages, 'messages');
