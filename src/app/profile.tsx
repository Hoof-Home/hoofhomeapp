import { Stack, router } from 'expo-router';
import React, { useEffect, useState } from 'react';

import {
  Body,
  Button,
  Card,
  Field,
  ListItem,
  PersonAvatar,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  confirm,
} from '@/components/ui';
import { DownloadMyData } from '@/components/YardData';
import { amIAdmin } from '@/data/admin';
import { useMe, useStore } from '@/data/store';
import { goBack } from '@/data/nav';
import type { Role } from '@/data/types';
import { homeFor } from '@/data/util';
import { colors, space } from '@/theme';

export default function Profile() {
  const { db, mutate, signOut, resetDemo, myYards, switchYard, leaveYard, deleteAccount, backend } = useStore();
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
  // Only the people who run Hoof & Home see the Admin button; the server decides who they are.
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    amIAdmin().then((yes) => live && setAdmin(yes));
    return () => {
      live = false;
    };
  }, []);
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
        {admin && (
          <>
            <Button variant="secondary" icon="shield" label="Admin" onPress={() => router.push('/admin')} />
            <Spacer h={space.md} />
          </>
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
                      'Any invoices stay with the yard.',
                    ]
                      .filter(Boolean)
                      .join(' '),
                    async () => {
                      const next = await leaveYard();
                      router.replace(next ? homeFor(next.role) : '/join');
                    },
                    'Leave yard',
                  );
                }}
              />
            </>
          )}
        </Section>
        <Section title="Your data">
          <Small style={{ marginBottom: space.sm }}>
            {me.role === 'owner'
              ? "Your details, your horses, their health and care records (vaccinations, farrier, vet and other visits), your service requests, invoices and payments, in one CSV file that opens in Excel or Google Sheets. Messages aren't included."
              : "Your details, any horses of your own, their health and care records, requests, invoices and payments, in one CSV file that opens in Excel or Google Sheets. Messages aren't included."}
          </Small>
          <Row>
            <DownloadMyData />
          </Row>
        </Section>
        {backend === 'demo' && <SwitchAccount />}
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
        <Spacer h={space.xl} />
        <DeleteAccount
          runsYard={myYards.filter((y) => y.role === 'yard').map((y) => y.name)}
          onDelete={async () => {
            const problem = await deleteAccount();
            if (!problem) router.replace('/');
            return problem;
          }}
        />
        {backend === 'demo' && (
          <>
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
          </>
        )}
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
  const save = async () => {
    const p = f.next !== f.again ? "The new passwords don't match." : await changePassword(f.current, f.next);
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

/** Delete my account: explains what happens, then asks them to type DELETE before the button works. */
function DeleteAccount({ runsYard, onDelete }: { runsYard: string[]; onDelete: () => Promise<string | undefined> }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();
  const sure = typed.trim().toUpperCase() === 'DELETE';

  if (!open) {
    return <Button variant="ghost" icon="trash-2" label="Delete my account" onPress={() => setOpen(true)} />;
  }
  return (
    <Card>
      <Body style={{ fontWeight: '600', color: colors.rose }}>Delete your account?</Body>
      <Spacer h={space.sm} />
      <Body>This can&apos;t be undone. You&apos;ll leave every yard you belong to and won&apos;t be able to log in again.</Body>
      <Spacer h={space.sm} />
      <Small>
        Your horses, their records and your requests are deleted, and any lessons you&apos;ve booked are cancelled. The yard owner
        is told. Invoices and payments stay with the yard, as it has to keep them for its accounts. You may want to download your
        data first, under Your data above.
      </Small>
      {runsYard.length > 0 && (
        <>
          <Spacer h={space.sm} />
          <Small style={{ color: colors.rose }}>
            You run {runsYard.join(' and ')}. Remove the yard first, in Yard settings under Your data.
          </Small>
        </>
      )}
      <Spacer h={space.md} />
      <Field
        label="To confirm, type DELETE"
        value={typed}
        onChangeText={(v) => {
          setTyped(v);
          setProblem(undefined);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {!!problem && <Small style={{ color: colors.rose, marginBottom: space.sm }}>{problem}</Small>}
      <Button
        variant="danger"
        label={busy ? 'Deleting…' : 'Delete my account for good'}
        disabled={!sure || busy}
        onPress={async () => {
          setBusy(true);
          const p = await onDelete();
          setBusy(false);
          setProblem(p);
        }}
      />
      <Spacer h={space.sm} />
      <Button
        variant="ghost"
        label="Keep my account"
        onPress={() => {
          setOpen(false);
          setTyped('');
          setProblem(undefined);
        }}
      />
    </Card>
  );
}
