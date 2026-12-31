import { router } from 'expo-router';

import { Tip } from '@/components/help';
import { Diary, agendaFor } from '@/components/shared';
import { Screen } from '@/components/ui';
import { on } from '@/data/features';
import { useMe, useStore } from '@/data/store';

export default function YardDiary() {
  const { db } = useStore();
  const me = useMe();
  // Staff can see the diary; planning lessons, arenas, events and visits stays with the yard owner.
  const staff = me.role === 'staff';
  return (
    <Screen roomy>
      <Tip screen="diary" />
      <Diary
        items={agendaFor(db, { yardView: staff ? 'staff' : 'yard' })}
        upcoming={14}
        onRequests={(date) => router.push({ pathname: '/requests', params: { date } })}
        add={(date) =>
          staff
            ? []
            : [
                on(db, 'events') && {
                  icon: 'flag',
                  label: 'Yard event',
                  hint: 'A show, clinic, social or yard day',
                  onPress: () => router.push({ pathname: '/event/edit', params: { date } }),
                },
                {
                  icon: 'farrier',
                  label: 'Farrier, vet or other visit',
                  hint: 'Owners can add their own horses to it',
                  onPress: () => router.push({ pathname: '/yard-visit', params: { date } }),
                },
                on(db, 'lessons') && {
                  icon: 'lesson',
                  label: 'Lesson times',
                  hint: 'Offer times for owners to book',
                  onPress: () => router.push({ pathname: '/lessons', params: { date } }),
                },
                on(db, 'arenas') && {
                  icon: 'clock',
                  label: 'Arena time',
                  hint: 'Hired out, maintenance or yard use',
                  onPress: () => router.push({ pathname: '/booking', params: { date } }),
                },
              ]
        }
      />
    </Screen>
  );
}
