import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, Share, Text, View } from 'react-native';

import { only } from '@/components/guards';
import { LessonPrice, LiveryPrices, ServicePrices } from '@/components/PriceList';
import {
  Button,
  Card,
  Chips,
  Field,
  IconButton,
  ListItem,
  PersonAvatar,
  Pill,
  Row,
  Screen,
  Section,
  Small,
  Spacer,
  Toggle,
  confirm,
} from '@/components/ui';
import { on } from '@/data/features';
import { useMe, useStore } from '@/data/store';
import { makeCode } from '@/data/yards';
import { StaffInvite, checklistSummary, confirmRemove } from '@/components/people';
import { Support } from '@/components/help';
import { QuietHours } from '@/components/QuietHours';
import { Subscription } from '@/components/Subscription';
import { Branding } from '@/components/Branding';
import { RemoveYard } from '@/components/YardData';
import { newSetupFee } from '@/data/billing';
import { barnsOf, formatDate, horseBarn, setStableCount, uid } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';

export const SETTINGS_TABS = [
  'About',
  'Users',
  'Livery Types',
  'Barns',
  'Turnout',
  'Lessons',
  'Services',
  'Notifications',
  'Subscription',
  'Support',
  'Your data',
] as const;
type Tab = (typeof SETTINGS_TABS)[number];

const TAB_ICONS: Record<Tab, React.ComponentProps<typeof Feather>['name']> = {
  About: 'home',
  Users: 'users',
  'Livery Types': 'tag',
  Barns: 'grid',
  Turnout: 'sun',
  Lessons: 'award',
  Services: 'scissors',
  Notifications: 'bell',
  Subscription: 'credit-card',
  Support: 'help-circle',
  'Your data': 'download',
};

/**
 * The settings sections, in a drop-down behind a hamburger button: it shows the section you're on, and opens to a
 * list of all of them, so nothing needs scrolling sideways.
 */
function SettingsMenu({ tab, onTab, tabs }: { tab: Tab; onTab: (t: Tab) => void; tabs: readonly Tab[] }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: space.lg, zIndex: 10 }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityLabel="Settings menu"
        accessibilityState={{ expanded: open }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: radius.md,
          backgroundColor: colors.paper,
          borderWidth: 0.5,
          borderColor: colors.stone,
        }}
      >
        <Feather name={open ? 'x' : 'menu'} size={20} color={colors.forest} />
        <Feather name={TAB_ICONS[tab]} size={16} color={colors.saddle} />
        <Text style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 15, color: colors.ink }}>{tab}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} />
      </Pressable>
      {open && (
        <View
          accessibilityRole="tablist"
          style={{
            marginTop: 6,
            borderRadius: radius.md,
            backgroundColor: colors.paper,
            borderWidth: 0.5,
            borderColor: colors.stone,
            overflow: 'hidden',
          }}
        >
          {tabs.map((t, i) => {
            const active = t === tab;
            return (
              <Pressable
                key={t}
                onPress={() => {
                  onTab(t);
                  setOpen(false);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  backgroundColor: active ? colors.forest : 'transparent',
                  borderTopWidth: i ? 0.5 : 0,
                  borderTopColor: colors.stone,
                }}
              >
                <Feather name={TAB_ICONS[t]} size={16} color={active ? colors.cream : colors.saddle} />
                <Text style={{ flex: 1, fontFamily: fonts.sansMedium, fontSize: 14, color: active ? colors.cream : colors.ink }}>
                  {t}
                </Text>
                {active && <Feather name="check" size={16} color={colors.cream} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** Name, address, description, arenas and opening hours. */
function About() {
  const { db, mutate } = useStore();
  const [yard, setYard] = useState({ ...db.yard, arenasText: db.yard.arenas.join(', ') });
  const [payment, setPayment] = useState({ accountName: '', sortCode: '', accountNumber: '', cardLink: '', ...db.yard.payment });
  const [saved, setSaved] = useState(false);
  const edit = (patch: Partial<typeof yard>) => {
    setYard({ ...yard, ...patch });
    setSaved(false);
  };
  const save = () => {
    const arenas = yard.arenasText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    mutate((d) => {
      d.yard = {
        ...d.yard, // keeps barns, features, prices and lesson settings
        name: yard.name,
        address: yard.address,
        about: yard.about,
        arenas,
        arenaOpenHour: Math.min(23, Number(yard.arenaOpenHour) || 7),
        arenaCloseHour: Math.min(24, Number(yard.arenaCloseHour) || 20),
        lessonArena: arenas.includes(d.yard.lessonArena) ? d.yard.lessonArena : (arenas[0] ?? ''),
        payment: {
          accountName: payment.accountName.trim() || undefined,
          sortCode: payment.sortCode.trim() || undefined,
          accountNumber: payment.accountNumber.trim() || undefined,
          cardLink: payment.cardLink.trim() || undefined,
        },
      };
    });
    setSaved(true);
  };
  return (
    <>
      <Field label="Yard name" value={yard.name} onChangeText={(v) => edit({ name: v })} />
      <Field label="Address" value={yard.address} onChangeText={(v) => edit({ address: v })} />
      <Field label="About" multiline value={yard.about} onChangeText={(v) => edit({ about: v })} />
      <Field label="Arenas (comma separated)" value={yard.arenasText} onChangeText={(v) => edit({ arenasText: v })} />
      <Row>
        <View style={{ flex: 1 }}>
          <Field
            label="Arena opens (hour)"
            keyboardType="number-pad"
            value={String(yard.arenaOpenHour)}
            onChangeText={(v) => edit({ arenaOpenHour: Number(v.replace(/\D/g, '')) })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Arena closes (hour)"
            keyboardType="number-pad"
            value={String(yard.arenaCloseHour)}
            onChangeText={(v) => edit({ arenaCloseHour: Number(v.replace(/\D/g, '')) })}
          />
        </View>
      </Row>
      <Section title="Payment details on invoices">
        <Small style={{ marginBottom: space.md }}>
          Your bank details show on every invoice. To take card payments, create a Payment Link in your Stripe account and paste
          it below; owners then get a Pay by card button. Leave it empty to keep card payments as a demo.
        </Small>
        <Field
          label="Account name"
          value={payment.accountName}
          onChangeText={(v) => {
            setPayment({ ...payment, accountName: v });
            setSaved(false);
          }}
        />
        <Row>
          <View style={{ flex: 1 }}>
            <Field
              label="Sort code"
              keyboardType="number-pad"
              value={payment.sortCode}
              placeholder="00-00-00"
              onChangeText={(v) => {
                setPayment({ ...payment, sortCode: v });
                setSaved(false);
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Account number"
              keyboardType="number-pad"
              value={payment.accountNumber}
              onChangeText={(v) => {
                setPayment({ ...payment, accountNumber: v });
                setSaved(false);
              }}
            />
          </View>
        </Row>
        <Field
          label="Stripe payment link (optional)"
          autoCapitalize="none"
          keyboardType="url"
          value={payment.cardLink}
          placeholder="https://buy.stripe.com/…"
          onChangeText={(v) => {
            setPayment({ ...payment, cardLink: v });
            setSaved(false);
          }}
        />
      </Section>
      <Button label={saved ? 'Saved' : 'Save yard details'} icon={saved ? 'check' : undefined} onPress={save} />
    </>
  );
}

/** One barn: its stable count, which you can type to add or remove numbered stables, and a remove button. */
function BarnRow({ barn: b, last }: { barn: string; last: boolean }) {
  const { db, mutate } = useStore();
  const stables = db.stables.filter((s) => s.block === b);
  const horses = db.horses.filter((h) => horseBarn(db, h) === b);
  const [count, setCount] = useState(String(stables.length));
  const [problem, setProblem] = useState('');
  const wanted = Math.min(200, Number(count) || 0);
  const apply = () => {
    let blocked: string[] = [];
    mutate((d) => {
      blocked = setStableCount(d, b, wanted);
    });
    setProblem(
      blocked.length
        ? `${blocked.join(', ')} ${blocked.length === 1 ? 'has a horse' : 'have horses'} in. Move them before lowering the number.`
        : '',
    );
    if (blocked.length) setCount(String(stables.length));
  };
  return (
    <View style={{ paddingVertical: 12, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.stone }}>
      <Row>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{b}</Text>
          <Small>
            {stables.length} stable{stables.length === 1 ? '' : 's'} · {horses.length} horse{horses.length === 1 ? '' : 's'}
            {stables.length
              ? ` · ${stables.length - stables.filter((s) => db.horses.some((h) => h.stableId === s.id)).length} empty`
              : ''}
          </Small>
        </View>
        <IconButton
          name="trash-2"
          color={colors.faint}
          onPress={() =>
            confirm(
              stables.length || horses.length
                ? `Remove ${b}? Its ${stables.length} stables go too, and its horses will need a new barn.`
                : `Remove ${b}?`,
              () =>
                mutate((d) => {
                  const ids = d.stables.filter((s) => s.block === b).map((s) => s.id);
                  d.stables = d.stables.filter((s) => s.block !== b);
                  for (const h of d.horses) {
                    if (h.barn === b || (h.stableId && ids.includes(h.stableId))) {
                      h.barn = undefined;
                      h.stableId = undefined;
                    }
                  }
                  d.yard.barns = barnsOf(d).filter((x) => x !== b);
                }),
              'Remove barn',
            )
          }
        />
      </Row>
      <Row style={{ marginTop: space.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Number of stables"
            keyboardType="number-pad"
            value={count}
            onChangeText={(v) => {
              setCount(v.replace(/\D/g, ''));
              setProblem('');
            }}
            accessibilityLabel={`Number of stables in ${b}`}
          />
        </View>
        <View style={{ marginBottom: space.md }}>
          <Button small label="Set" disabled={wanted === stables.length} onPress={apply} />
        </View>
      </Row>
      {!!problem && <Small style={{ color: colors.rose }}>{problem}</Small>}
    </View>
  );
}

const LEVELS = { owner: 'Horse owner', staff: 'Staff' } as const;
const ACCESS = {
  owner: 'Sees and edits only their own horses, their bills and messages.',
  staff: "Sees every horse's care, needs attention and owner requests. No passports, vaccinations or billing.",
} as const;

/** Everyone at the yard: change a person's access level, add people and remove them. */
/** The code horse owners type in to join this yard: shown big, shareable, and changeable by the yard owner. */
export function JoiningCode() {
  const { db, yards, accounts, setYardCode } = useStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(db.yard.code);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState(false);
  const message = `Join ${db.yard.name} on Hoof & Home: download the app, create an account and enter the yard code ${db.yard.code}`;

  const save = (code: string) => {
    const p = setYardCode(code);
    setProblem(p ?? '');
    if (!p) {
      setEditing(false);
      setSaved(true);
    }
  };

  return (
    <Card style={{ marginBottom: space.lg }}>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>Yard code</Text>
      <Small style={{ marginTop: 4 }}>
        Share this with horse owners. They enter it when they sign up to join {db.yard.name}, and only ever see this yard and
        their own horses.
      </Small>
      <Spacer h={space.md} />
      {editing ? (
        <>
          <Field
            label="New yard code"
            hint="4 to 16 letters, numbers or hyphens. Not case sensitive."
            autoCapitalize="characters"
            autoCorrect={false}
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              setProblem('');
            }}
          />
          {!!problem && <Small style={{ color: colors.rose, marginBottom: space.md }}>{problem}</Small>}
          <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
            <Button small label="Save code" onPress={() => save(draft)} />
            <Button
              small
              variant="secondary"
              label="Make one up"
              onPress={() => setDraft(makeCode({ yards, accounts }, db.yard.name, db.yard.id))}
            />
            <Button
              small
              variant="ghost"
              label="Cancel"
              onPress={() => {
                setEditing(false);
                setDraft(db.yard.code);
                setProblem('');
              }}
            />
          </Row>
          <Spacer h={space.sm} />
          <Small>People already in the yard stay in it. The old code just stops working for new sign-ups.</Small>
        </>
      ) : (
        <>
          <Text
            selectable
            accessibilityLabel={`Yard code ${db.yard.code}`}
            style={{ fontFamily: fonts.sansBold, fontSize: 26, letterSpacing: 3, color: colors.forest, textAlign: 'center' }}
          >
            {db.yard.code}
          </Text>
          {saved && <Small style={{ textAlign: 'center', marginTop: 4 }}>Code changed. Share the new one with new owners.</Small>}
          <Spacer h={space.md} />
          <Row style={{ gap: space.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button small icon="share" label="Share code" onPress={() => Share.share({ message }).catch(() => {})} />
            <Button
              small
              variant="secondary"
              icon="edit-2"
              label="Change code"
              onPress={() => {
                setDraft(db.yard.code);
                setSaved(false);
                setEditing(true);
              }}
            />
          </Row>
        </>
      )}
    </Card>
  );
}

/** The yard's checklist for new horse owners: add, rename and remove items. Ticked on each owner's page. */
function ChecklistSettings() {
  const { db, mutate } = useStore();
  const [label, setLabel] = useState('');
  const items = db.yard.checklist ?? [];
  const setItems = (fn: (list: NonNullable<typeof db.yard.checklist>) => typeof items) =>
    mutate((d) => {
      d.yard.checklist = fn(d.yard.checklist ?? []);
    });
  const add = () => {
    if (!label.trim()) return;
    setItems((l) => [...l, { id: uid('ck'), label: label.trim() }]);
    setLabel('');
  };
  return (
    <Card style={{ marginBottom: space.lg }}>
      <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>New owner checklist</Text>
      <Small style={{ marginTop: 4, marginBottom: space.md }}>
        Things you tick off for each horse owner, like their induction and contract. Tick them on the owner's page (tap their name
        in the Yard tab). Owners don't see this.
      </Small>
      {items.map((i) => (
        <Row key={i.id} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Checklist item"
              accessibilityLabel={`Checklist item ${i.label}`}
              value={i.label}
              onChangeText={(v) => setItems((l) => l.map((x) => (x.id === i.id ? { ...x, label: v } : x)))}
            />
          </View>
          <View style={{ paddingTop: 26 }}>
            <IconButton
              name="trash-2"
              color={colors.faint}
              label={`Remove ${i.label}`}
              onPress={() => setItems((l) => l.filter((x) => x.id !== i.id))}
            />
          </View>
        </Row>
      ))}
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Add an item"
            value={label}
            onChangeText={setLabel}
            placeholder="e.g. Gate code given"
            onSubmitEditing={add}
          />
        </View>
        <View style={{ paddingBottom: space.md }}>
          <Button small label="Add" onPress={add} />
        </View>
      </Row>
    </Card>
  );
}

function Users() {
  const { db, mutate } = useStore();
  const me = useMe();
  const [person, setPerson] = useState({ name: '', email: '', phone: '', role: 'owner' as 'owner' | 'staff' });
  const [problem, setProblem] = useState('');
  const people = db.users.filter((u) => u.role !== 'yard');
  const horsesOf = (id: string) => db.horses.filter((h) => h.ownerId === id);

  const setRole = (id: string, role: 'owner' | 'staff') => {
    const u = db.users.find((x) => x.id === id);
    if (!u || u.role === role) return;
    const horses = horsesOf(id).map((h) => h.name);
    const message =
      role === 'staff'
        ? `Give ${u.name} staff access? ${ACCESS.staff}` +
          (horses.length ? ` As staff they can see ${horses.join(' & ')} but no longer edit them or see their own bills.` : '')
        : `Change ${u.name} to a horse owner? They lose staff access and see only their own horses.`;
    confirm(
      message,
      () =>
        mutate((d) => {
          const x = d.users.find((y) => y.id === id);
          if (x) x.role = role;
        }),
      role === 'staff' ? 'Make staff' : 'Make horse owner',
    );
  };

  return (
    <>
      <JoiningCode />
      <StaffInvite db={db} />
      <ChecklistSettings />
      <Small style={{ marginBottom: space.md }}>
        Choose each person's access level. Only you, the yard owner, can change these.
      </Small>
      <Card style={{ paddingVertical: 0, marginBottom: space.lg }}>
        <ListItem
          title={me.name}
          subtitle="Yard owner · everything, including settings, billing and users"
          left={<PersonAvatar name={me.name} />}
          last={!people.length}
        />
        {people.map((u, i) => {
          const horses = horsesOf(u.id);
          return (
            <View
              key={u.id}
              style={{
                paddingVertical: 12,
                borderBottomWidth: i === people.length - 1 ? 0 : 0.5,
                borderBottomColor: colors.stone,
              }}
            >
              <Row>
                <PersonAvatar name={u.name} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 15, color: colors.ink }}>{u.name}</Text>
                  <Small>
                    {[
                      u.notice ? `Leaving ${formatDate(u.notice.until)}` : '',
                      u.email,
                      horses.length ? horses.map((h) => h.name).join(' & ') : '',
                      checklistSummary(db, u),
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'No details'}
                  </Small>
                </View>
                <IconButton
                  name="user-x"
                  color={colors.faint}
                  label={`Remove ${u.name}`}
                  onPress={() => (u.role === 'owner' ? router.push(`/client/${u.id}?remove=1`) : confirmRemove(db, u, mutate))}
                />
              </Row>
              <View style={{ marginTop: space.sm }}>
                <Chips
                  label="Access level"
                  options={['Horse owner', 'Staff'] as const}
                  value={LEVELS[u.role as 'owner' | 'staff']}
                  onChange={(v) => setRole(u.id, v === 'Staff' ? 'staff' : 'owner')}
                />
                <Small style={{ marginTop: -6 }}>{ACCESS[u.role as 'owner' | 'staff']}</Small>
              </View>
            </View>
          );
        })}
      </Card>

      <Section title="Add a person">
        <Field
          label="Name"
          value={person.name}
          onChangeText={(v) => setPerson({ ...person, name: v })}
          placeholder="e.g. Amy Green"
        />
        <Field
          label="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          value={person.email}
          onChangeText={(v) => setPerson({ ...person, email: v })}
        />
        <Field
          label="Phone"
          keyboardType="phone-pad"
          value={person.phone}
          onChangeText={(v) => setPerson({ ...person, phone: v })}
        />
        <Chips
          label="Access level"
          options={['Horse owner', 'Staff'] as const}
          value={LEVELS[person.role]}
          onChange={(v) => setPerson({ ...person, role: v === 'Staff' ? 'staff' : 'owner' })}
        />
        <Button
          icon="user-plus"
          label="Add person"
          disabled={!person.name.trim()}
          onPress={() => {
            const name = person.name.trim();
            if (db.users.some((u) => u.name.toLowerCase() === name.toLowerCase())) {
              setProblem(`${name} is already on the list.`);
              return;
            }
            mutate((d) => {
              d.users.push({
                id: uid('u'),
                name,
                email: person.email.trim(),
                phone: person.phone.trim(),
                role: person.role,
                setupFee: person.role === 'owner' ? newSetupFee(d) : undefined,
              });
            });
            setPerson({ name: '', email: '', phone: '', role: 'owner' });
            setProblem('');
          }}
        />
        {!!problem && <Small style={{ color: colors.rose, marginTop: 6 }}>{problem}</Small>}
        <Small style={{ marginTop: space.sm }}>
          In this demo, new people appear on the sign-in screen. Real invitations by email arrive with the server.
        </Small>
      </Section>
    </>
  );
}

/** Add and remove barns. */
export function Barns() {
  const { db, mutate } = useStore();
  const [barnName, setBarnName] = useState('');
  const barns = barnsOf(db);
  return (
    <>
      <Section title="Barns">
        <Card style={{ paddingVertical: 0 }}>
          {barns.map((b, i) => (
            <BarnRow key={b} barn={b} last={i === barns.length - 1} />
          ))}
        </Card>
        <Spacer h={space.sm} />
        <Row>
          <View style={{ flex: 1 }}>
            <Field label="New barn" value={barnName} onChangeText={setBarnName} placeholder="e.g. Top Barn, Mews Stables" />
          </View>
          <Button
            small
            icon="plus"
            label="Add"
            disabled={!barnName.trim() || barns.includes(barnName.trim())}
            onPress={() => {
              mutate((d) => {
                d.yard.barns = [...barnsOf(d), barnName.trim()];
              });
              setBarnName('');
            }}
          />
        </Row>
        <Small>
          Type how many stables each barn has and tap Set: they're numbered for you (Top 1, Top 2…). Then choose each horse's barn
          and stable from the drop-downs on its edit screen, or with the move button on the Yard tab.
        </Small>
      </Section>
    </>
  );
}

/** Turnout fields: add, describe, rest and remove them. Each horse's winter and summer routine is on its own page. */
function Turnout() {
  const { db, mutate } = useStore();
  const [name, setName] = useState('');
  const setField = (id: string, patch: Partial<(typeof db.paddocks)[number]>) =>
    mutate((d) => {
      const x = d.paddocks.find((y) => y.id === id);
      if (x) Object.assign(x, patch);
    });
  return (
    <>
      <Small style={{ marginBottom: space.md }}>
        Your turnout fields. Put a horse in a field from its page; owners and you both set its winter and summer turnout.
      </Small>
      {db.paddocks.map((p) => {
        const horses = db.horses.filter((h) => h.paddockId === p.id);
        return (
          <Card key={p.id} style={{ marginBottom: space.md }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: space.sm }}>
              <Text style={{ fontFamily: fonts.serif, fontSize: 20, color: colors.ink, flex: 1 }}>{p.name}</Text>
              <Pill
                tone={p.resting ? 'saddle' : 'moss'}
                label={p.resting ? 'Resting' : `${horses.length} ${horses.length === 1 ? 'horse' : 'horses'}`}
              />
              <IconButton
                name="trash-2"
                color={colors.faint}
                onPress={() =>
                  confirm(
                    horses.length
                      ? `Remove ${p.name}? ${horses.map((h) => h.name).join(', ')} will need a new field.`
                      : `Remove ${p.name}?`,
                    () =>
                      mutate((d) => {
                        d.paddocks = d.paddocks.filter((x) => x.id !== p.id);
                        for (const h of d.horses) if (h.paddockId === p.id) h.paddockId = undefined;
                      }),
                    'Remove field',
                  )
                }
              />
            </Row>
            <Field
              label="Notes"
              value={p.notes}
              onChangeText={(v) => setField(p.id, { notes: v })}
              placeholder="e.g. Geldings, electric fence"
            />
            <Toggle label="Resting" value={p.resting} onChange={(v) => setField(p.id, { resting: v })} />
          </Card>
        );
      })}
      <Row>
        <View style={{ flex: 1 }}>
          <Field label="New field" value={name} onChangeText={setName} placeholder="e.g. Bottom paddock" />
        </View>
        <Button
          small
          label="Add"
          icon="plus"
          disabled={!name.trim()}
          onPress={() => {
            mutate((d) => {
              d.paddocks.push({ id: uid('p'), name: name.trim(), notes: '', resting: false });
            });
            setName('');
          }}
        />
      </Row>
    </>
  );
}

/** Who teaches, where, and the price. */
function Lessons() {
  const { db, mutate } = useStore();
  const [instructor, setInstructor] = useState(db.yard.instructor);
  return (
    <>
      <Field
        label="Instructor"
        value={instructor}
        onChangeText={setInstructor}
        onBlur={() =>
          mutate((d) => {
            d.yard.instructor = instructor.trim() || d.yard.instructor;
          })
        }
      />
      <Chips
        label="Lessons are held in"
        options={db.yard.arenas}
        value={db.yard.lessonArena}
        onChange={(a) =>
          mutate((d) => {
            d.yard.lessonArena = a;
          })
        }
      />
      <LessonPrice />
      <Button variant="secondary" icon="calendar" label="Offer lesson times" onPress={() => router.push('/lessons')} />
    </>
  );
}

/** The yard owner's settings, in tabs. */
function YardSettings() {
  const { db } = useStore();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tabs = SETTINGS_TABS.filter((t) => (t === 'Lessons' ? on(db, 'lessons') : true));
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t === params.tab) ?? 'About');
  return (
    <>
      <Stack.Screen options={{ title: 'Yard settings' }} />
      <Screen>
        <SettingsMenu tab={tab} onTab={setTab} tabs={tabs} />
        {tab === 'About' && (
          <>
            <About />
            <Branding />
          </>
        )}
        {tab === 'Livery Types' && (
          <>
            <Small style={{ marginBottom: space.md }}>
              Monthly price for each livery type. The yard owner sets each horse's livery on its page. Changes save as you type.
            </Small>
            <LiveryPrices />
          </>
        )}
        {tab === 'Users' && <Users />}
        {tab === 'Barns' && <Barns />}
        {tab === 'Turnout' && <Turnout />}
        {tab === 'Lessons' && <Lessons />}
        {tab === 'Services' && (
          <>
            <Small style={{ marginBottom: space.md }}>
              Extras you charge for. They fill in invoices with one tap; ones marked “owners can request” appear for owners.
            </Small>
            <ServicePrices />
          </>
        )}
        {tab === 'Notifications' && <QuietHours />}
        {tab === 'Subscription' && <Subscription />}
        {tab === 'Support' && (
          <>
            <Support />
            <Spacer h={space.md} />
            <Button variant="secondary" icon="help-circle" label="How to use & FAQs" onPress={() => router.push('/help')} />
          </>
        )}
        {tab === 'Your data' && <RemoveYard />}
        <Spacer h={space.xl} />
      </Screen>
    </>
  );
}

export default only(['yard'], YardSettings);
