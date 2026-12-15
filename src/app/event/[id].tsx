import { Stack, router, useLocalSearchParams } from 'expo-router';

import { Body, Button, Card, Empty, Eyebrow, Icon, Row, Screen, Spacer, Title, confirm } from '@/components/ui';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import { eventTime, formatDate, relativeDay } from '@/data/util';
import { colors, space } from '@/theme';
import { on } from '@/data/features';

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, mutate } = useStore();
  const me = useMe();
  const e = db.events.find((x) => x.id === id);
  if (!e)
    return (
      <Screen>
        <Empty text="This event has been removed." />
      </Screen>
    );

  return (
    <>
      <Stack.Screen options={{ title: e.kind }} />
      <Screen>
        <Eyebrow>{relativeDay(e.date)}</Eyebrow>
        <Title style={{ marginTop: 4 }}>{e.title}</Title>
        <Spacer h={space.lg} />
        <Card style={{ gap: space.md }}>
          <Row>
            <Icon name="calendar" color={colors.saddle} />
            <Body>
              {formatDate(e.date, { year: true })}
              {eventTime(e) ? ` · ${eventTime(e)}` : ''}
            </Body>
          </Row>
          {!!e.arena && (
            <Row>
              <Icon name="square" color={colors.saddle} />
              <Body>{e.arena}</Body>
            </Row>
          )}
          {!!e.location && (
            <Row>
              <Icon name="map-pin" color={colors.saddle} />
              <Body>{e.location}</Body>
            </Row>
          )}
          <Row>
            <Icon name="tag" color={colors.saddle} />
            <Body>{e.kind}</Body>
          </Row>
        </Card>
        {!!e.description && (
          <>
            <Spacer h={space.lg} />
            <Body>{e.description}</Body>
          </>
        )}
        <Spacer h={space.xl} />
        {me.role === 'yard' ? (
          <>
            <Button icon="edit-2" label="Edit event" onPress={() => router.push(`/event/edit?id=${e.id}`)} />
            <Spacer h={space.md} />
            <Button
              variant="danger"
              label="Delete event"
              onPress={() =>
                confirm(`Delete “${e.title}”?`, () => {
                  mutate((d) => {
                    d.events = d.events.filter((x) => x.id !== e.id);
                  });
                  goBack();
                })
              }
            />
          </>
        ) : !on(db, 'messages') ? null : (
          <Button
            variant="secondary"
            icon="message-circle"
            label="Ask the yard about this"
            onPress={() => router.push(`/thread/${me.id}`)}
          />
        )}
      </Screen>
    </>
  );
}
