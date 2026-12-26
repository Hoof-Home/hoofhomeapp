import { Stack, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { MoreMenu } from '@/components/MoreMenu';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Empty,
  Eyebrow,
  IconBadge,
  type IconName,
  Row,
  Screen,
  Small,
  Strong,
  Title,
  confirm,
} from '@/components/ui';
import { on } from '@/data/features';
import { goBack } from '@/data/nav';
import { useMe, useStore } from '@/data/store';
import { eventTime, formatDate, relativeDay } from '@/data/util';
import { colors, space } from '@/theme';

/** Something on at the yard: when, where and what to know. */
export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const e = db.events.find((x) => x.id === id);
  if (!e)
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Event' }} />
        <Empty icon="calendar" text="This event isn’t in the diary any more." />
      </Screen>
    );

  const near = relativeDay(e.date);
  const facts: { icon: IconName; text: string; note?: string }[] = [
    {
      icon: 'calendar',
      text: near === formatDate(e.date) ? formatDate(e.date, { year: true }) : `${near}, ${formatDate(e.date)}`,
      note: eventTime(e) || undefined,
    },
    ...(e.location || e.arena
      ? [{ icon: 'map-pin' as const, text: e.location || e.arena!, note: e.location ? e.arena : undefined }]
      : []),
  ];
  const remove = () =>
    confirm(`Delete “${e.title}”?`, () => {
      mutate((d) => {
        d.events = d.events.filter((x) => x.id !== e.id);
      });
      goBack();
      toast('Event deleted', { undo: () => mutate((d) => void d.events.push(e)) });
    });

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Event',
          headerRight:
            me.role === 'yard'
              ? () => (
                  <MoreMenu
                    title={e.title}
                    label="More for this event"
                    items={[
                      { icon: 'edit-2', label: 'Change this event', onPress: () => router.push(`/event/edit?id=${e.id}`) },
                      { icon: 'trash-2', label: 'Delete this event', danger: true, onPress: remove },
                    ]}
                  />
                )
              : undefined,
        }}
      />
      <Screen>
        <Eyebrow>{e.kind}</Eyebrow>
        <Title style={{ marginTop: 4, marginBottom: space.lg }}>{e.title}</Title>
        <Card style={{ gap: space.md }}>
          {facts.map((f) => (
            <Row key={f.icon} gap={space.md}>
              <IconBadge name={f.icon} size={40} />
              <View style={{ flex: 1 }}>
                <Strong>{f.text}</Strong>
                {!!f.note && <Small>{f.note}</Small>}
              </View>
            </Row>
          ))}
        </Card>
        {!!e.description && <Body style={{ marginTop: space.xl, color: colors.ink }}>{e.description}</Body>}
        {me.role === 'owner' && on(db, 'messages') && (
          <Button
            variant="secondary"
            icon="message-circle"
            label="Ask the yard about this"
            onPress={() => router.push(`/thread/${me.id}`)}
            style={{ marginTop: space.xl }}
          />
        )}
      </Screen>
    </>
  );
}
