import { Stack, router } from 'expo-router';
import React, { useState } from 'react';

import {
  Body,
  Button,
  Card,
  Field,
  ListItem,
  PersonAvatar,
  Pill,
  Screen,
  Section,
  Small,
  Spacer,
  confirm,
} from '@/components/ui';
import { DownloadMyData } from '@/components/YardData';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import type { Role } from '@/data/types';
import { homeFor } from '@/data/util';
import { colors, space } from '@/theme';

export default function Profile() {
  const { db, mutate, signOut, resetDemo, myYards, switchYard, leaveYard } = useStore();
  const me = useMe();
  const [form, setForm] = useState({
    name: me.name,
    email: me.email,
    phone: me.phone,
  });
  const [emergency, setEmergency] = useState({
    name: me.emergency?.name ?? '',
    phone: me.emergency?.phone ?? '',
    relation: me.emergency?.relation ?? '',
  });
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = () => {
    mutate((d) => {
      const u = d.users.find((x) => x.id === me.id);
      if (u) {
        Object.assign(u, form);
        if (u.role === 'owner') {
          const e = {
            name: emergency.name.trim(),
            phone: emergency.phone.trim(),
            relation: emergency.relation.trim() || undefined,
          };
          u.emergency = e.name || e.phone ? e : undefined;
          u.emergencyContact = undefined;
        }
      }
    });
    goBack();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'My profile' }} />
      <Screen>
        <Section title="About you">
          <Field label="Name" value={form.name} onChangeText={set('name')} />
          <Field
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={form.email}
            onChangeText={set('email')}
          />
          <Field label="Mobile" keyboardType="phone-pad" value={form.phone} onChangeText={set('phone')} />
        </Section>
        {me.role === 'owner' && (
          <Section title="Your next of kin">
            <Small style={{ marginBottom: space.md }}>
              You're the emergency contact for your horses. If the yard can't reach you, they'll call your next of kin.
            </Small>
            <Field label="Name" value={emergency.name} onChangeText={(v) => setEmergency({ ...emergency, name: v })} />
            <Field
              label="Phone"
              keyboardType="phone-pad"
              value={emergency.phone}
              onChangeText={(v) => setEmergency({ ...emergency, phone: v })}
            />
            <Field
              label="Relationship"
              value={emergency.relation}
              onChangeText={(v) => setEmergency({ ...emergency, relation: v })}
              placeholder="e.g. Partner, Mum, Friend"
            />
          </Section>
        )}
        <Button label="Save" onPress={save} />
        <Spacer h={space.xl} />
        <PasswordSection />
        {me.role === 'yard' && (
          <>
            <Button variant="secondary" icon="settings" label="Yard settings" onPress={() => router.push('/yard-settings')} />
            <Spacer h={space.md} />
            <Button
              variant="secondary"
              icon="users"
              label="Users & access"
              onPress={() => router.push('/yard-settings?tab=Users')}
            />
            <Spacer h={space.md} />
            <Button variant="secondary" icon="bar-chart-2" label="Reports" onPress={() => router.push('/reports')} />
            <Spacer h={space.md} />
            <Button variant="secondary" icon="tag" label="Pricing" onPress={() => router.push('/pricing')} />
            <Spacer h={space.md} />
            <Button variant="secondary" icon="sliders" label="Features" onPress={() => router.push('/features')} />
            <Spacer h={space.md} />
          </>
        )}
        <Button variant="secondary" icon="help-circle" label="Help & support" onPress={() => router.push('/help')} />
        <Spacer h={space.md} />
        {me.role === 'owner' && (
          <Section title="Your data">
            <Card>
              <Small style={{ marginBottom: space.md }}>
                Everything {db.yard.name} holds about you and your horses (care records, requests, invoices, payments, lessons and
                messages) in one CSV file. Download it whenever you like.
              </Small>
              <DownloadMyData />
            </Card>
          </Section>
        )}
        <Section title="Your yards">
          <Card style={{ paddingVertical: 0, marginBottom: space.md }}>
            {myYards.map((y, i) => (
              <ListItem
                key={y.id}
                last={i === myYards.length - 1}
                title={y.name}
                subtitle={y.role === 'yard' ? 'Yard owner' : y.role === 'staff' ? 'Staff' : 'Horse owner'}
                right={y.id === db.yard.id ? <Pill tone="moss" label="Signed in" /> : undefined}
                onPress={
                  y.id === db.yard.id
                    ? undefined
                    : () => {
                        switchYard(y.id);
                        router.replace(homeFor(y.role));
                      }
                }
              />
            ))}
          </Card>
          <Button variant="secondary" icon="plus" label="Join another yard" onPress={() => router.push('/join')} />
          {me.role !== 'yard' && (
            <>
              <Spacer h={space.md} />
              <Button
                variant="ghost"
                icon="log-out"
                label={`Leave ${db.yard.name}`}
                onPress={() => {
                  const horses = db.horses.filter((h) => h.ownerId === me.id).map((h) => h.name);
                  confirm(
                    [
                      `Leave ${db.yard.name}? You won't see the yard any more, and the yard owner will be told.`,
                      horses.length ? `${horses.join(' & ')} will come off the yard's list.` : '',
                      'Any invoices stay with the yard. Download your data first if you want a copy.',
                    ]
                      .filter(Boolean)
                      .join(' '),
                    () => {
                      const next = leaveYard();
                      router.replace(next ? homeFor(next.role) : '/join');
                    },
                    'Leave yard',
                  );
                }}
              />
            </>
          )}
        </Section>
        <SwitchAccount />
        <Spacer h={space.md} />
        <Button
          variant="secondary"
          icon="log-out"
          label="Log out"
          onPress={() => {
            signOut();
            router.replace('/');
          }}
        />
        <Spacer h={space.md} />
        <Button
          variant="danger"
          label="Reset demo data"
          onPress={() =>
            confirm(
              'Reset every change back to the sample yard?',
              () => {
                resetDemo();
                goBack();
              },
              'Reset',
            )
          }
        />
        <Spacer h={space.sm} />
        <Small style={{ textAlign: 'center' }}>Demo mode — data is saved on this device only.</Small>
      </Screen>
    </>
  );
}

/** Change your password: type the current one, then the new one twice. */
function PasswordSection() {
  const { changePassword } = useStore();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const save = () => {
    const p = f.next !== f.again ? "The new passwords don't match." : changePassword(f.current, f.next);
    setProblem(p ?? '');
    if (p) return;
    setDone(true);
    setOpen(false);
    setF({ current: '', next: '', again: '' });
  };
  return (
    <Section title="Password">
      {done && !open && (
        <Card tone="moss" style={{ marginBottom: space.md }}>
          <Body>Your password has been changed.</Body>
        </Card>
      )}
      {open ? (
        <>
          <Field label="Current password" secureTextEntry autoCapitalize="none" value={f.current} onChangeText={set('current')} />
          <Field
            label="New password"
            hint="At least 8 characters."
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={f.next}
            onChangeText={set('next')}
          />
          <Field label="New password again" secureTextEntry autoCapitalize="none" value={f.again} onChangeText={set('again')} />
          {!!problem && (
            <Card tone="rose" style={{ marginBottom: space.md }}>
              <Body style={{ color: colors.rose }}>{problem}</Body>
            </Card>
          )}
          <Button label="Change password" onPress={save} />
          <Spacer h={space.sm} />
          <Button variant="ghost" label="Cancel" onPress={() => (setOpen(false), setProblem(''))} />
        </>
      ) : (
        <Button variant="secondary" icon="lock" label="Reset password" onPress={() => (setOpen(true), setDone(false))} />
      )}
      <Spacer h={space.md} />
    </Section>
  );
}

const ROLE_LABEL: Record<Role, string> = { yard: 'Yard owner', staff: 'Staff', owner: 'Horse owner' };
const ROLE_ORDER: Record<Role, number> = { yard: 0, staff: 1, owner: 2 };

/** Demo: jump straight to anyone else's account, without logging out and back in. */
function SwitchAccount() {
  const { yards, signIn } = useStore();
  const me = useMe();
  const [open, setOpen] = useState(false);
  if (!open) return <Button variant="secondary" icon="users" label="Switch account" onPress={() => setOpen(true)} />;
  return (
    <Section title="Switch account">
      {yards.map((y) => {
        const people = y.users.filter((u) => u.id !== me.id).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
        if (!people.length) return null;
        return (
          <Card key={y.yard.id} style={{ paddingVertical: 0, marginBottom: space.md }}>
            {people.map((u, i) => (
              <ListItem
                key={u.id}
                last={i === people.length - 1}
                title={u.name}
                subtitle={`${ROLE_LABEL[u.role]} · ${y.yard.name}`}
                left={<PersonAvatar name={u.name} />}
                onPress={() => {
                  signIn(u.id, y.yard.id);
                  router.replace(homeFor(u.role));
                }}
              />
            ))}
          </Card>
        );
      })}
      <Button variant="ghost" label="Cancel" onPress={() => setOpen(false)} />
    </Section>
  );
}
