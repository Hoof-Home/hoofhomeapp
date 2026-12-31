import { router } from 'expo-router';
import React from 'react';
import { Linking } from 'react-native';

import { on } from '@/data/features';
import { inviteOwners } from '@/data/invites';
import { useMe, useStore } from '@/data/store';
import { balance, money } from '@/data/util';
import { space } from '@/theme';

import { Button, Card, Empty, IconButton, ListItem, PersonAvatar, Small, matches } from './ui';

/** Everyone with a horse at the yard, and how to reach them. Staff don't see what anyone owes. */
export function Owners({ q }: { q: string }) {
  const { db } = useStore();
  const me = useMe();
  const staff = me.role === 'staff';
  const showMoney = !staff && on(db, 'billing');
  const horsesOf = (id: string) => db.horses.filter((h) => h.ownerId === id).map((h) => h.name);
  const all = db.users.filter((u) => u.role === 'owner');
  const owners = all.filter((o) => matches(q, o.name, ...horsesOf(o.id))).sort((a, b) => a.name.localeCompare(b.name));
  if (!all.length)
    return (
      <Empty
        icon="users"
        title="No horse owners yet"
        text={
          staff
            ? 'They’ll show here once they join the yard.'
            : 'Send your horse owners an invite and they’ll show here when they join.'
        }
        action={staff ? undefined : { label: 'Invite horse owners', icon: 'send', onPress: () => inviteOwners(db) }}
      />
    );
  return (
    <>
      {owners.length > 0 && (
        <Card list>
          {owners.map((o, i) => {
            const owed = showMoney ? balance(db, o.id) : 0;
            return (
              <ListItem
                key={o.id}
                last={i === owners.length - 1}
                title={o.name}
                subtitle={horsesOf(o.id).join(', ') || 'No horses yet'}
                note={owed > 0.005 ? `${money(owed)} to pay` : undefined}
                left={<PersonAvatar name={o.name} size={46} />}
                onPress={() => router.push(`/client/${o.id}`)}
                side={
                  !!o.phone && (
                    <IconButton
                      name="phone"
                      label={`Call ${o.name}`}
                      onPress={() => Linking.openURL(`tel:${o.phone.replace(/[^\d+]/g, '')}`)}
                    />
                  )
                }
              />
            );
          })}
        </Card>
      )}
      {!!q.trim() && !owners.length && <Small>No horses or owners match “{q.trim()}”.</Small>}
      {!staff && (
        <Button
          variant="secondary"
          icon="send"
          label="Invite horse owners"
          onPress={() => inviteOwners(db)}
          style={{ marginTop: space.xl }}
        />
      )}
    </>
  );
}
