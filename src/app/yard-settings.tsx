import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { AllPrices } from '@/components/AllPrices';
import { Barns } from '@/components/Barns';
import { Branding } from '@/components/Branding';
import { CardPayments } from '@/components/CardPayments';
import { JoiningCode, StaffInvite } from '@/components/codes';
import { FeatureList } from '@/components/FeatureList';
import { only } from '@/components/guards';
import { Support } from '@/components/help';
import { MoreMenu } from '@/components/MoreMenu';
import { type PayDetails, PaymentFields, payDetails, tidyPay } from '@/components/PaymentFields';
import { checklistSummary } from '@/components/people';
import { LessonPrice } from '@/components/PriceList';
import { type Press, eased } from '@/components/press';
import { QuietHours } from '@/components/QuietHours';
import { useRemove } from '@/components/RemovalNotice';
import { SavingField } from '@/components/SavingField';
import { Sheet } from '@/components/Sheet';
import { Subscription } from '@/components/Subscription';
import { toast } from '@/components/Toast';
import {
  Button,
  Card,
  Columns,
  Field,
  Icon,
  ListItem,
  NameList,
  PersonAvatar,
  Row,
  Screen,
  Section,
  Segmented,
  Select,
  Small,
  Strong,
  Toggle,
  confirm,
} from '@/components/ui';
import { useWide } from '@/components/useWide';
import { RemoveYard } from '@/components/YardData';
import { type YardSection, yardSection, yardSections } from '@/components/yardSections';
import { on } from '@/data/features';
import { useMe, useStore } from '@/data/store';
import type { User } from '@/data/types';
import { formatDate, hourLabel, renameArena, uid } from '@/data/util';
import { colors, fonts, space } from '@/theme';

/** Said by a page of Stripe's as it sends them back here: that they've paid Hoof & Home, or how setting up card payments went. */
type Back = { paid?: string; cards?: string };

/** What each section holds. Quiet hours and getting in touch are on other pages now, but older links still open them here. */
function Contents({ section, paid, cards }: { section: string } & Back) {
  switch (section) {
    case 'Branding':
      return <Branding />;
    case 'Users':
      return <Users />;
    case 'Barns':
      return <Barns />;
    case 'Turnout':
      return <Turnout />;
    case 'Prices':
      return <AllPrices />;
    case 'Payments':
      return (
        <>
          <Payments />
          <CardPayments back={cards} />
        </>
      );
    case 'Subscription':
      return <Subscription justPaid={paid === '1'} />;
    case 'Features':
      return <FeatureList />;
    case 'Lessons':
      return <Lessons />;
    case 'Your data':
      return <RemoveYard />;
    case 'Notifications':
      return <QuietHours />;
    case 'Support':
      return <Support />;
    default:
      return <About />;
  }
}

/**
 * One section of the yard owner's settings, opened from the list on the Settings page. On a computer the list is down the side
 * as well, to go from one to the next.
 */
function YardSettings() {
  const { db } = useStore();
  const wide = useWide();
  const params = useLocalSearchParams<{ tab?: string } & Back>();
  const [chosen, setChosen] = useState(params.tab);
  const now = yardSection(db, chosen);
  const page = <Contents section={now.key} paid={params.paid} cards={params.cards} />;
  if (!wide)
    return (
      <>
        <Stack.Screen options={{ title: now.title }} />
        <Screen>{page}</Screen>
      </>
    );
  return (
    <>
      <Stack.Screen options={{ title: 'Yard settings' }} />
      <Screen roomy>
        <View style={{ flexDirection: 'row', gap: 56, alignItems: 'flex-start' }}>
          <View style={{ width: 226, marginLeft: -14 }} accessibilityRole="tablist" accessibilityLabel="Yard settings">
            {yardSections(db).map((g, i) => (
              <View
                key={g.title}
                style={i > 0 && { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line }}
              >
                {g.sections.map((s) => (
                  <MenuTab key={s.key} section={s} active={s.key === now.key} onPress={() => setChosen(s.key)} />
                ))}
              </View>
            ))}
          </View>
          <View style={{ flex: 1, maxWidth: 640 }}>{page}</View>
        </View>
      </Screen>
    </>
  );
}

function MenuTab({ section, active, onPress }: { section: YardSection; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      aria-selected={active}
      style={({ pressed, hovered }: Press) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 13,
          minHeight: 44,
          paddingHorizontal: 12,
          borderLeftWidth: 2,
          borderLeftColor: active ? colors.brass : 'transparent',
        },
        eased,
        (hovered || active) && { backgroundColor: colors.paper },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Icon name={section.icon} size={20} color={active ? colors.forest : colors.muted} />
      <Text
        style={{
          fontFamily: active ? fonts.sansBold : fonts.sansMedium,
          fontSize: 14.5,
          lineHeight: 20,
          color: active ? colors.forest : colors.ink,
        }}
      >
        {section.title}
      </Text>
    </Pressable>
  );
}

/** Name, address, description, arenas and opening hours. */
function About() {
  const { db, mutate } = useStore();
  const { yard } = db;
  const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => hourLabel(from + i));
  const hour = (label: string) => Number(label.slice(0, 2));
  return (
    <>
      <SavingField
        label="Yard name"
        value={yard.name}
        required
        onSave={(v) =>
          mutate((d) => {
            d.yard.name = v;
          })
        }
      />
      <SavingField
        label="Address"
        value={yard.address}
        onSave={(v) =>
          mutate((d) => {
            d.yard.address = v;
          })
        }
      />
      <SavingField
        label="About the yard"
        hint="Horse owners see this."
        multiline
        value={yard.about}
        onSave={(v) =>
          mutate((d) => {
            d.yard.about = v;
          })
        }
      />
      {on(db, 'arenas') && (
        <>
          <NameList
            label="Arenas"
            items={yard.arenas}
            placeholder="e.g. Indoor arena"
            onChange={(arenas) =>
              mutate((d) => {
                d.yard.arenas = arenas;
                if (!arenas.includes(d.yard.lessonArena)) d.yard.lessonArena = arenas[0] ?? '';
              })
            }
            onRename={(from, to) => mutate((d) => renameArena(d, from, to))}
          />
          <Columns min={140}>
            <Select
              label="Arenas open"
              value={hourLabel(yard.arenaOpenHour)}
              options={hours(0, yard.arenaCloseHour - 1)}
              onChange={(v) =>
                mutate((d) => {
                  d.yard.arenaOpenHour = hour(v);
                })
              }
            />
            <Select
              label="Arenas close"
              value={hourLabel(yard.arenaCloseHour)}
              options={hours(yard.arenaOpenHour + 1, 24)}
              onChange={(v) =>
                mutate((d) => {
                  d.yard.arenaCloseHour = hour(v);
                })
              }
            />
          </Columns>
        </>
      )}
    </>
  );
}

/** The bank details and card link that go on every invoice. */
function Payments() {
  const { db, mutate } = useStore();
  const [pay, setPay] = useState<PayDetails>(() => payDetails(db.yard));
  const changed = JSON.stringify(tidyPay(pay)) !== JSON.stringify(tidyPay(payDetails(db.yard)));
  return (
    <Section title="How owners pay you" note="These go on every invoice.">
      <PaymentFields value={pay} onChange={setPay} />
      {/* Bank details are worth a second look, so these wait for a button. */}
      <Button
        label={changed ? 'Save payment details' : 'Saved'}
        icon={changed ? undefined : 'check'}
        disabled={!changed}
        onPress={() => {
          mutate((d) => {
            d.yard.payment = tidyPay(pay);
          });
          toast('Payment details saved');
        }}
      />
    </Section>
  );
}

const ACCESS = {
  owner: 'Sees and edits only their own horses, their bills and messages.',
  staff: 'Sees every horse’s care, needs attention and owner requests. No passports, vaccinations or billing.',
} as const;

/** Everyone at the yard: invite them, change what they can see, and remove them. */
function Users() {
  const { db, mutate } = useStore();
  const me = useMe();
  const [adding, setAdding] = useState(false);
  const { remove, sheet } = useRemove();
  const staff = db.users.filter((u) => u.role === 'staff');
  const owners = db.users.filter((u) => u.role === 'owner');
  const horsesOf = (id: string) => db.horses.filter((h) => h.ownerId === id).map((h) => h.name);

  const setRole = (u: User, role: 'owner' | 'staff') => {
    const horses = horsesOf(u.id);
    confirm(
      role === 'staff'
        ? `Make ${u.name} staff? ${ACCESS.staff}` +
            (horses.length ? ` They’ll still see ${horses.join(' & ')} but no longer edit them or see their own bills.` : '')
        : `Make ${u.name} a horse owner? They lose staff access and see only their own horses.`,
      () =>
        mutate((d) => {
          const x = d.users.find((y) => y.id === u.id);
          if (!x) return;
          x.role = role;
          // Making them staff means they're staying.
          delete x.notice;
        }),
      role === 'staff' ? 'Make staff' : 'Make horse owner',
    );
  };

  const row = (u: User, last: boolean) => (
    <ListItem
      key={u.id}
      title={u.name}
      subtitle={
        [
          u.role === 'owner' && u.notice && `Leaving ${formatDate(u.notice.until)}`,
          horsesOf(u.id).join(' & ') || (u.role === 'owner' ? 'No horses yet' : u.email || 'Yard staff'),
          checklistSummary(db, u),
        ]
          .filter(Boolean)
          .join(' · ') || undefined
      }
      left={<PersonAvatar name={u.name} />}
      last={last}
      onPress={u.role === 'owner' ? () => router.push(`/client/${u.id}`) : undefined}
      side={
        <MoreMenu
          title={u.name}
          label={`More for ${u.name}`}
          items={[
            !!u.phone && { icon: 'phone', label: 'Call', hint: u.phone, onPress: () => Linking.openURL(`tel:${u.phone}`) },
            !!u.email && { icon: 'mail', label: 'Email', hint: u.email, onPress: () => Linking.openURL(`mailto:${u.email}`) },
            u.role === 'owner'
              ? { icon: 'users', label: 'Make them staff', hint: ACCESS.staff, onPress: () => setRole(u, 'staff') }
              : { icon: 'horse', label: 'Make them a horse owner', hint: ACCESS.owner, onPress: () => setRole(u, 'owner') },
            u.role === 'owner' && u.notice
              ? {
                  icon: 'clock',
                  label: 'Their notice',
                  hint: 'Keep them, or change what they can ask for',
                  onPress: () => router.push(`/client/${u.id}`),
                }
              : { icon: 'user-x', label: 'Remove from the yard', danger: true, onPress: () => remove(u) },
          ]}
        />
      }
    />
  );

  return (
    <>
      <JoiningCode />
      <StaffInvite />
      <Section
        title="Horse owners"
        action={{ label: 'Add by hand', icon: 'user-plus', onPress: () => setAdding(true) }}
        style={{ marginTop: space.xl }}
      >
        <Card list>
          {owners.map((u, i) => row(u, i === owners.length - 1))}
          {!owners.length && <Small style={{ paddingVertical: space.lg, textAlign: 'center' }}>Nobody has joined yet.</Small>}
        </Card>
      </Section>
      <Section title="Yard team">
        <Card list>
          <ListItem
            title={me.name}
            subtitle="You · yard owner"
            left={<PersonAvatar name={me.name} />}
            last={!staff.length}
            onPress={() => router.push('/profile')}
          />
          {staff.map((u, i) => row(u, i === staff.length - 1))}
        </Card>
      </Section>
      <Checklist />
      {adding && <AddPerson onClose={() => setAdding(false)} />}
      {sheet}
    </>
  );
}

/** Things to tick off for each new horse owner. They're ticked on the owner's page, and owners don't see them. */
function Checklist() {
  const { db, mutate } = useStore();
  const items = db.yard.checklist ?? [];
  return (
    <Section
      title="New owner checklist"
      note="For things like their induction and contract. Tick them off on each owner’s page. Owners don’t see it."
    >
      <NameList
        label=""
        items={items.map((i) => i.label)}
        placeholder="e.g. Gate code given"
        onChange={(labels) =>
          mutate((d) => {
            const was = d.yard.checklist ?? [];
            d.yard.checklist = labels.map((label) => was.find((i) => i.label === label) ?? { id: uid('ck'), label });
          })
        }
        onRename={(from, to) =>
          mutate((d) => {
            const i = d.yard.checklist?.find((x) => x.label === from);
            if (i) i.label = to;
          })
        }
      />
    </Section>
  );
}

/** For someone who won't be joining by themselves yet. If they join later with the same email, it's all waiting for them. */
function AddPerson({ onClose }: { onClose: () => void }) {
  const { db, mutate } = useStore();
  const [person, setPerson] = useState({ name: '', email: '', phone: '', role: 'owner' as 'owner' | 'staff' });
  const name = person.name.trim();
  const taken = db.users.some((u) => u.name.toLowerCase() === name.toLowerCase());
  const add = () => {
    if (!name || taken) return;
    mutate((d) => {
      d.users.push({
        id: uid('u'),
        name,
        email: person.email.trim(),
        phone: person.phone.trim(),
        role: person.role,
      });
    });
    onClose();
    toast(`${name} added`);
  };
  return (
    <Sheet
      onClose={onClose}
      title="Add someone by hand"
      note="Most people are quicker to invite with your code. This is for anyone you’d rather set up yourself."
      footer={<Button label="Add them" onPress={add} disabled={!name || taken} />}
    >
      <Segmented
        label="What they are"
        options={[
          { key: 'owner', label: 'Horse owner' },
          { key: 'staff', label: 'Yard staff' },
        ]}
        value={person.role}
        onChange={(role) => setPerson({ ...person, role })}
      />
      <Field
        label="Name"
        value={person.name}
        onChangeText={(v) => setPerson({ ...person, name: v })}
        placeholder="e.g. Amy Green"
        autoCapitalize="words"
        problem={name && taken ? `${name} is already on the list.` : undefined}
      />
      <Field
        label="Email"
        optional
        hint="If they join later with this email, their horses and bills are waiting for them."
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        value={person.email}
        onChangeText={(v) => setPerson({ ...person, email: v })}
      />
      <Field
        label="Phone"
        optional
        keyboardType="phone-pad"
        value={person.phone}
        onChangeText={(v) => setPerson({ ...person, phone: v })}
      />
    </Sheet>
  );
}

/** Turnout fields: add, describe, rest and remove them. Which horses are in each is on the Horses page. */
function Turnout() {
  const { db, mutate } = useStore();
  const setField = (id: string, patch: Partial<(typeof db.paddocks)[number]>) =>
    mutate((d) => {
      const x = d.paddocks.find((y) => y.id === id);
      if (x) Object.assign(x, patch);
    });
  const [name, setName] = useState('');
  const add = () => {
    if (!name.trim()) return;
    mutate((d) => {
      d.paddocks.push({ id: uid('p'), name: name.trim(), notes: '', resting: false });
    });
    toast(`${name.trim()} added`);
    setName('');
  };
  return (
    <Section title="Your fields" note="Choose who goes in which, and when, under Turnout on the Horses page.">
      {db.paddocks.map((p) => {
        const horses = db.horses.filter((h) => h.paddockId === p.id).map((h) => h.name);
        return (
          <Card key={p.id} style={{ marginBottom: space.md }}>
            <Row style={{ alignItems: 'flex-start', marginBottom: space.md }}>
              <View style={{ flex: 1 }}>
                <Strong style={{ fontSize: 16 }}>{p.name}</Strong>
                <Small>{horses.length ? horses.join(', ') : p.resting ? 'Resting' : 'Empty'}</Small>
              </View>
              <MoreMenu
                title={p.name}
                label={`More for ${p.name}`}
                items={[
                  {
                    icon: 'trash-2',
                    label: 'Remove field',
                    danger: true,
                    onPress: () =>
                      confirm(
                        horses.length ? `Remove ${p.name}? ${horses.join(', ')} will need a new field.` : `Remove ${p.name}?`,
                        () =>
                          mutate((d) => {
                            d.paddocks = d.paddocks.filter((x) => x.id !== p.id);
                            for (const h of d.horses) if (h.paddockId === p.id) h.paddockId = undefined;
                          }),
                        'Remove field',
                      ),
                  },
                ]}
              />
            </Row>
            <SavingField
              label="Notes"
              optional
              value={p.notes}
              onSave={(v) => setField(p.id, { notes: v })}
              placeholder="e.g. Geldings, electric fence"
            />
            <View style={{ marginBottom: -space.md }}>
              <Toggle label="Resting" value={p.resting} onChange={(v) => setField(p.id, { resting: v })} />
            </View>
          </Card>
        );
      })}
      <Row gap={10} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field
            label=""
            accessibilityLabel="New field"
            value={name}
            onChangeText={setName}
            onSubmitEditing={add}
            placeholder="e.g. Bottom paddock"
          />
        </View>
        <Button variant="secondary" label="Add field" onPress={add} disabled={!name.trim()} style={{ paddingHorizontal: 20 }} />
      </Row>
    </Section>
  );
}

/** Who teaches, where, and the price. */
function Lessons() {
  const { db, mutate } = useStore();
  return (
    <>
      <SavingField
        label="Instructor"
        value={db.yard.instructor}
        required
        onSave={(v) =>
          mutate((d) => {
            d.yard.instructor = v;
          })
        }
      />
      {db.yard.arenas.length > 0 && (
        <Select
          label="Lessons are held in"
          options={db.yard.arenas}
          value={db.yard.lessonArena || undefined}
          onChange={(a) =>
            mutate((d) => {
              d.yard.lessonArena = a;
            })
          }
        />
      )}
      <LessonPrice />
      <Button variant="secondary" icon="calendar" label="Offer lesson times" onPress={() => router.push('/lessons')} />
    </>
  );
}

export default only(['yard'], YardSettings);
