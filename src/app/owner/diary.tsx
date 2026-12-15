import { Tip } from '@/components/help';
import { router } from 'expo-router';

import { Diary, agendaFor } from '@/components/shared';
import { Button, Screen } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { on } from '@/data/features';

export default function OwnerDiary() {
  const { db } = useStore();
  const me = useMe();
  const horseIds = db.horses.filter((h) => h.ownerId === me.id).map((h) => h.id);
  // Owners see yard events, their own horses' visits and lessons, and times an arena is unavailable.
  const items = agendaFor(db, { horseIds, ownerId: me.id });
  return (
    <Screen>
      <Tip screen="diary" />
      <Diary
        items={items}
        upcoming
        actions={
          <>
            {on(db, 'lessons') && (
              <Button small icon="user-check" label="Book a lesson" onPress={() => router.push('/lessons')} />
            )}
            <Button
              small
              variant="secondary"
              icon="plus"
              label="Add a visit"
              onPress={() => router.push('/horse/record?type=visit')}
            />
          </>
        }
      />
    </Screen>
  );
}
