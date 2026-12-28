import { Stack, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useHomeScreen } from '@/components/HomeScreen';
import { QuietHours } from '@/components/QuietHours';
import { SavingField } from '@/components/SavingField';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Columns,
  Field,
  IconBadge,
  type IconName,
  ListItem,
  Notice,
  PersonAvatar,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Strong,
  confirm,
} from '@/components/ui';
import { saveCsv } from '@/data/accounts';
import { amIAdmin } from '@/data/admin';
import { dataFileName, ownerDataRows } from '@/data/export';
import { goBack } from '@/data/nav';
import { useMe, useStore } from '@/data/store';
import type { Role, User } from '@/data/types';
import { homeFor, today } from '@/data/util';
import { colors, space } from '@/theme';

const ROLE_LABEL: Record<Role, string> = { yard: 'Yard owner', staff: 'Yard team', owner: 'Horse owner' };

/** Settings for the person signed in, from the cog on every page: their details, their yards and their account. */
export default function Profile() {
  const { db, mutate, signOut, resetDemo, myYards, switchYard, leaveYard, deleteAccount, backend, tour, account, settle } =
    useStore();
  const me = useMe();
  const [sheet, setSheet] = useState<'password' | 'delete' | 'switch' | undefined>();
  // Only the people who run Hoof & Home see the Admin button; the server decides who they are.
  const [admin, setAdmin] = useState(false);
  const homeScreen = useHomeScreen();
  useEffect(() => {
    let live = true;
    amIAdmin().then((yes) => live && setAdmin(yes));
    return () => {
      live = false;
    };
  }, []);

  const change = (f: (u: User) => void) =>
    mutate((d) => {
      const u = d.users.find((x) => x.id === me.id);
      if (u) f(u);
    });
  const kin = (patch: Partial<NonNullable<User['emergency']>>) =>
    change((u) => {
      const e = { name: '', phone: '', ...u.emergency, ...patch };
      u.emergency = e.name || e.phone ? { ...e, relation: e.relation || undefined } : undefined;
      u.emergencyContact = undefined;
    });

  const logOut = async () => {
    const go = () => {
      signOut();
      router.replace('/');
    };
    const unsaved = await settle();
    if (!unsaved) return go();
    confirm(
      unsaved === 1
        ? 'There’s no signal, so the last change you made hasn’t been saved yet. If you log out now, it will be lost.'
        : `There’s no signal, so the last ${unsaved} changes you made haven’t been saved yet. If you log out now, they’ll be lost.`,
      go,
      'Log out anyway',
    );
  };
  const leave = () => {
    const horses = db.horses.filter((h) => h.ownerId === me.id).map((h) => h.name);
    confirm(
      [
        `Leave ${db.yard.name}? You won’t see the yard any more, and the yard owner will be told.`,
        horses.length ? `${horses.join(' and ')} will come off the yard’s list.` : '',
        'Any invoices stay with the yard.',
      ]
        .filter(Boolean)
        .join(' '),
      async () => {
        const { problem, next } = await leaveYard();
        if (problem) return toast(problem, { icon: 'alert-circle' });
        router.replace(next ? homeFor(next.role) : '/join');
      },
      'Leave yard',
    );
  };

  const row = (
    icon: IconName,
    title: string,
    onPress: () => void,
    more: { note?: string; last?: boolean; rose?: boolean } = {},
  ) => (
    <ListItem
      key={title}
      title={title}
      subtitle={more.note}
      left={<IconBadge name={icon} tone={more.rose ? 'rose' : 'moss'} size={36} />}
      onPress={onPress}
      last={more.last}
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Screen>
        <Row gap={space.lg} style={{ marginBottom: space.xl }}>
          <PersonAvatar name={me.name} size={60} />
          <View style={{ flex: 1 }}>
            <Strong style={{ fontSize: 18, lineHeight: 25 }}>{me.name}</Strong>
            <Small>
              {ROLE_LABEL[me.role]} · {db.yard.name}
            </Small>
          </View>
        </Row>

        {me.role === 'yard' && (
          <Section title="Your yard">
            <Card style={{ paddingVertical: 4 }}>
              {row('home', 'Yard settings', () => router.push('/yard-settings'), {
                note: 'Details, branding, barns, payments and subscription',
              })}
              {row('users', 'People and access', () => router.push('/yard-settings?tab=Users'), {
                note: 'Your joining code, horse owners and staff',
              })}
              {row('tag', 'Prices', () => router.push('/pricing'), { note: 'Livery, lessons and extras' })}
              {row('sliders', 'Features', () => router.push('/features'), { note: 'Switch off anything you don’t use' })}
              {row('bar-chart-2', 'Reports', () => router.push('/reports'), { last: true })}
            </Card>
          </Section>
        )}

        <Section title="Your details" note="These save by themselves.">
          <SavingField
            label="Name"
            value={me.name}
            required
            autoComplete="name"
            autoCapitalize="words"
            onSave={(name) => change((u) => void (u.name = name))}
          />
          <Columns min={220}>
            <SavingField
              label="Mobile"
              value={me.phone}
              keyboardType="phone-pad"
              autoComplete="tel"
              onSave={(phone) => change((u) => void (u.phone = phone))}
            />
            <SavingField
              label="Email"
              value={me.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              // On the server the log-in email is kept apart from the one the yard sees.
              hint={
                backend === 'server' && account && account.email !== me.email
                  ? `The one the yard sees. You log in with ${account.email}.`
                  : undefined
              }
              check={(v) => (/^\S+@\S+\.\S+$/.test(v) ? undefined : 'Needs to look like name@example.com.')}
              onSave={(email) => change((u) => void (u.email = email))}
            />
          </Columns>
        </Section>

        {me.role === 'owner' && (
          <Section
            title="Your next of kin"
            note="You’re the emergency contact for your horses. If the yard can’t reach you, this is who they’ll call."
          >
            <SavingField
              label="Their name"
              value={me.emergency?.name ?? ''}
              autoCapitalize="words"
              onSave={(name) => kin({ name })}
            />
            <Columns min={220}>
              <SavingField
                label="Their phone"
                value={me.emergency?.phone ?? ''}
                keyboardType="phone-pad"
                onSave={(phone) => kin({ phone })}
              />
              <SavingField
                label="They’re your…"
                value={me.emergency?.relation ?? ''}
                placeholder="e.g. Partner, Mum, Friend"
                onSave={(relation) => kin({ relation })}
              />
            </Columns>
          </Section>
        )}

        <QuietHours />

        <Section title="Your yards">
          <Card style={{ paddingVertical: 4 }}>
            {myYards.map((y) => (
              <ListItem
                key={y.id}
                title={y.name}
                subtitle={ROLE_LABEL[y.role]}
                left={<IconBadge name="home" tone={y.id === db.yard.id ? 'forest' : 'moss'} size={36} />}
                right={y.id === db.yard.id ? <Pill tone="moss" label="You’re here" /> : undefined}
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
            {row('plus', 'Join another yard', () => router.push('/join'), { last: me.role === 'yard' })}
            {me.role !== 'yard' && row('user-minus', `Leave ${db.yard.name}`, leave, { last: true, rose: true })}
          </Card>
        </Section>

        <Section title="Your account">
          <Card style={{ paddingVertical: 4 }}>
            {row('help-circle', 'Help and support', () => router.push('/help'))}
            {homeScreen.can &&
              row('smartphone', 'Keep it on your home screen', homeScreen.add, { note: 'Opens full screen, like any other app' })}
            {row('lock', 'Change your password', () => setSheet('password'))}
            {row('download', 'Download your data', () => saveCsv(dataFileName(me.name, today()), ownerDataRows(db, me)), {
              note: 'Your details, horses, care records, requests and invoices, in a file that opens in Excel or Google Sheets. Messages aren’t in it.',
            })}
            {admin && row('shield', 'Admin', () => router.push('/admin'))}
            {backend === 'demo' &&
              row('users', 'Switch account', () => setSheet('switch'), { note: 'See the app as someone else' })}
            {row('log-out', tour.on ? 'Leave the sample yard' : 'Log out', logOut, { last: true })}
          </Card>
        </Section>

        <Row gap={space.md} style={{ flexWrap: 'wrap' }}>
          <Button small variant="danger" icon="trash-2" label="Delete my account" onPress={() => setSheet('delete')} />
          {backend === 'demo' && (
            <Button
              small
              variant="ghost"
              icon="rotate-ccw"
              label="Reset the sample yard"
              onPress={() =>
                confirm(
                  'Put everything back to how the sample yard started?',
                  () => {
                    resetDemo();
                    goBack();
                  },
                  'Reset',
                )
              }
            />
          )}
        </Row>
        {backend === 'demo' && !tour.on && (
          <Small style={{ marginTop: space.md }}>This is a demo: what you add is only saved on this device.</Small>
        )}
      </Screen>

      {homeScreen.steps}
      {sheet === 'password' && <PasswordSheet onClose={() => setSheet(undefined)} />}
      {sheet === 'switch' && <SwitchAccount onClose={() => setSheet(undefined)} />}
      {sheet === 'delete' && (
        <DeleteAccount
          onClose={() => setSheet(undefined)}
          runsYard={myYards.filter((y) => y.role === 'yard').map((y) => y.name)}
          onDelete={async () => {
            const problem = await deleteAccount();
            if (!problem) router.replace('/');
            return problem;
          }}
        />
      )}
    </>
  );
}

/** Change your password: type the current one, then the new one. */
function PasswordSheet({ onClose }: { onClose: () => void }) {
  const { changePassword } = useStore();
  const [f, setF] = useState({ current: '', next: '' });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setProblem('');
  };
  const save = async () => {
    if (busy || !f.current || !f.next) return;
    setBusy(true);
    const p = await changePassword(f.current, f.next);
    setBusy(false);
    if (p) return setProblem(p);
    onClose();
    toast('Your password has been changed');
  };
  return (
    <Sheet
      onClose={onClose}
      title="Change your password"
      footer={<Button label="Change password" busy={busy} disabled={!f.current || !f.next} onPress={save} />}
    >
      <Field
        label="Current password"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        value={f.current}
        onChangeText={set('current')}
      />
      <Field
        label="New password"
        hint="At least 8 characters. Tap the eye to check what you’ve typed."
        problem={problem || undefined}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        value={f.next}
        onChangeText={set('next')}
        onSubmitEditing={save}
      />
    </Sheet>
  );
}

const ROLE_ORDER: Record<Role, number> = { yard: 0, staff: 1, owner: 2 };

/** Demo: jump straight to anyone else's account, without logging out and back in. */
function SwitchAccount({ onClose }: { onClose: () => void }) {
  const { yards, signIn } = useStore();
  const me = useMe();
  return (
    <Sheet onClose={onClose} title="Switch account" note="See the app the way someone else does.">
      {yards.map((y) => {
        const people = y.users.filter((u) => u.id !== me.id).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
        return people.map((u, i) => (
          <ListItem
            key={`${y.yard.id}${u.id}`}
            last={i === people.length - 1}
            title={u.name}
            subtitle={`${ROLE_LABEL[u.role]} · ${y.yard.name}`}
            left={<PersonAvatar name={u.name} />}
            onPress={() => {
              onClose();
              signIn(u.id, y.yard.id);
              router.replace(homeFor(u.role));
            }}
          />
        ));
      })}
    </Sheet>
  );
}

/** Delete my account: explains what happens, then asks them to type DELETE before the button works. */
function DeleteAccount({
  runsYard,
  onDelete,
  onClose,
}: {
  runsYard: string[];
  onDelete: () => Promise<string | undefined>;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();
  const sure = typed.trim().toUpperCase() === 'DELETE';
  return (
    <Sheet
      onClose={onClose}
      title="Delete your account?"
      footer={
        <Row gap={10}>
          <Button variant="ghost" label="Keep it" onPress={onClose} style={{ flex: 1 }} />
          <Button
            variant="dangerSolid"
            label="Delete for good"
            busy={busy}
            disabled={!sure}
            style={{ flex: 1 }}
            onPress={async () => {
              setBusy(true);
              const p = await onDelete();
              setBusy(false);
              setProblem(p);
            }}
          />
        </Row>
      }
    >
      {runsYard.length > 0 && (
        <Notice
          icon="alert-circle"
          tone="rose"
          title={`You run ${runsYard.join(' and ')}`}
          text="Remove the yard first, in Yard settings under Your data."
        />
      )}
      <Body style={{ marginBottom: space.sm }}>
        You’ll leave every yard you belong to and won’t be able to log in again. This can’t be undone.
      </Body>
      <Small style={{ marginBottom: space.lg }}>
        Your horses, their records and your requests are deleted, and any lessons you’ve booked are cancelled. The yard owner is
        told. Invoices and payments stay with the yard, as it has to keep them for its accounts. You may want to download your
        data first.
      </Small>
      <Field
        label="To confirm, type DELETE"
        value={typed}
        onChangeText={(v) => {
          setTyped(v);
          setProblem(undefined);
        }}
        problem={problem}
        autoCapitalize="characters"
        autoCorrect={false}
        style={{ color: colors.rose }}
      />
    </Sheet>
  );
}
