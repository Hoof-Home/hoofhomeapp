import { Tip } from '@/components/help';
import { router } from 'expo-router';

import { Diary, agendaFor } from '@/components/shared';
import { Button, Screen } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { on } from '@/data/features';

export default function YardDiary() {
  const { db } = useStore();
  const me = useMe();
  // Staff can see the diary; planning lessons, arenas, events and visits stays with the yard owner.
  const staff = me.role === 'staff';
  return (
    <Screen>
      <Tip screen="diary" />
      <Diary
        items={agendaFor(db, { yardView: staff ? 'staff' : 'yard' })}
        onRequests={(date) => router.push({ pathname: '/requests', params: { date } })}
        actions={
          staff ? null : (
            <>
              {on(db, 'events') && <Button small icon="plus" label="Add event" onPress={() => router.push('/event/edit')} />}
              {on(db, 'lessons') && (
                <Button small variant="secondary" icon="user-check" label="Lessons" onPress={() => router.push('/lessons')} />
              )}
              {on(db, 'arenas') && (
                <Button small variant="secondary" icon="clock" label="Arenas" onPress={() => router.push('/booking')} />
              )}
              <Button
                small
                variant="secondary"
                icon="tool"
                label="Add a visit"
                onPress={() => router.push('/horse/record?type=visit')}
              />
            </>
          )
        }
      />
    </Screen>
  );
}
