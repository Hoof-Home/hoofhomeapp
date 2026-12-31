import { router } from 'expo-router';

import { Tip } from '@/components/help';
import { Diary, agendaFor } from '@/components/shared';
import { Screen } from '@/components/ui';
import { on } from '@/data/features';
import { useMe, useStore } from '@/data/store';

export default function OwnerDiary() {
  const { db } = useStore();
  const me = useMe();
  const horseIds = db.horses.filter((h) => h.ownerId === me.id).map((h) => h.id);
  // Owners see yard events, their own horses' visits and lessons, and times an arena is unavailable.
  const items = agendaFor(db, { horseIds, ownerId: me.id });
  return (
    <Screen roomy>
      <Tip screen="diary" />
      <Diary
        items={items}
        upcoming={366}
        add={(date) => [
          on(db, 'lessons') && {
            icon: 'lesson',
            label: 'Book a lesson',
            hint: 'Pick from the times the yard has free',
            onPress: () => router.push({ pathname: '/lessons', params: { date } }),
          },
          horseIds.length > 0 && {
            icon: 'farrier',
            label: 'Farrier, vet or other visit',
            hint: 'The yard sees it too',
            onPress: () => router.push({ pathname: '/horse/record', params: { type: 'visit', date } }),
          },
        ]}
      />
    </Screen>
  );
}
