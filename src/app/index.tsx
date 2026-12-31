import { type Href, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Image, ImageBackground, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PolicyLinks } from '@/components/PolicyLinks';
import { Preview } from '@/components/Preview';
import { Sheet } from '@/components/Sheet';
import { ViewChoices, useLookRound } from '@/components/TourBar';
import {
  Body,
  Button,
  Columns,
  Heading,
  IconBadge,
  type IconName,
  LinkText,
  ListItem,
  PersonAvatar,
  Row,
  Section,
  Small,
  Strong,
  level,
} from '@/components/ui';
import { useBarColour, usePageTitle } from '@/components/usePageTitle';
import { useWide } from '@/components/useWide';
import { DEMO_PASSWORD } from '@/data/auth';
import { SHOWS_PRICE, priceWords } from '@/data/plan';
import { useStore } from '@/data/store';
import type { DB, Role } from '@/data/types';
import { homeFor } from '@/data/util';
import { colors, fonts, lining, radius, space } from '@/theme';

/** What the app takes off a yard owner's hands. Everything here is something the app does today. */
const DOES: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'check-square',
    title: 'Requests, not texts',
    text: '“Can he stay in tomorrow?” arrives in one list. Accept it, tick it off, and the owner knows.',
  },
  {
    icon: 'horse',
    title: 'Every horse, up to date',
    text: 'Feeds, rugs, turnout, vet and farrier visits, passports and vaccinations, all on one page.',
  },
  {
    icon: 'calendar',
    title: 'One diary for the yard',
    text: 'Farrier days, lessons, arena times and events, shared with the people they affect.',
  },
  {
    icon: 'credit-card',
    title: 'Invoices in one go',
    text: 'Livery, lessons and extras added up for you and sent to everyone at once.',
  },
  {
    icon: 'message-circle',
    title: 'One message, every livery',
    text: 'Write to one owner, one barn or the whole yard, and pin what matters to the noticeboard.',
  },
  {
    icon: 'syringe',
    title: 'Boosters remembered',
    text: 'Owners get a reminder before a vaccination is due, and you can see who’s late.',
  },
];

const STEPS: { title: string; text: string }[] = [
  { title: 'Set up your yard', text: 'Your barns, stables and prices, one short step at a time.' },
  { title: 'Send your yard code', text: 'One link for your horse owners, and one for your staff.' },
  { title: 'They do the rest', text: 'Owners add their own horses, so you don’t have to type a thing.' },
];

/** The logo's arches, faint behind the dark green. */
const PATTERN = { opacity: 0.055, width: '100%', height: '100%' } as const;

/** Sends someone who's signed in on to their own pages, once this page is the one showing. */
function SendTo({ href, here }: { href: Href; here: boolean }) {
  useEffect(() => {
    if (here) router.replace(href);
  }, [href, here]);
  return null;
}

export default function Welcome() {
  const { me, account, backend } = useStore();
  // Not useIsFocused (nor Redirect, which uses it): when someone is logged out or taken out of their yard with the app
  // open, this is the page that's left, and the router doesn't tell it that it's showing.
  const here = usePathname() === '/';
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const { width } = useWindowDimensions();
  const look = useLookRound();
  usePageTitle('The app for livery yards', here);
  useBarColour(colors.forest, here);
  if (me) return <SendTo here={here} href={homeFor(me.role)} />;
  if (account) return <SendTo here={here} href="/join" />;

  const side = wide ? 48 : 20;
  const column = { width: '100%', maxWidth: 1080, alignSelf: 'center' } as const;
  const price = SHOWS_PRICE
    ? priceWords()
    : { title: 'Ready to start?', text: 'Set up your yard in a few short steps, or join one with the code it gave you.' };

  return (
    <View style={{ flex: 1, backgroundColor: colors.linen }}>
      {/* White clock and battery over the dark green, only while this page is the one showing. */}
      {here && <StatusBar style="light" />}
      <ScrollView>
        <ImageBackground
          source={require('../../assets/arch-pattern.png')}
          resizeMode="cover"
          imageStyle={PATTERN}
          style={{
            backgroundColor: colors.forest,
            overflow: 'hidden',
            paddingTop: insets.top + (wide ? 28 : 14),
            paddingHorizontal: side,
          }}
        >
          <View style={column}>
            <Row gap={12} style={{ minHeight: 44 }}>
              <Image source={require('../../assets/mark-cream.png')} style={{ width: 32, height: 32 }} resizeMode="contain" />
              <Text style={{ fontFamily: fonts.sansMedium, letterSpacing: 3.6, fontSize: 13.5, color: colors.cream }}>
                HOOF & HOME
              </Text>
            </Row>
            <View
              style={
                wide
                  ? { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 56, paddingTop: 28 }
                  : { paddingTop: 34 }
              }
            >
              <View style={wide ? { flex: 1, maxWidth: 540, alignSelf: 'center', paddingBottom: 72 } : undefined}>
                <Text
                  accessibilityRole="header"
                  {...level(1)}
                  style={[
                    { fontFamily: fonts.serif, color: colors.cream },
                    // Two lines, down to the smallest phones.
                    wide
                      ? { fontSize: 62, lineHeight: 70 }
                      : width < 360
                        ? { fontSize: 38, lineHeight: 44 }
                        : { fontSize: 43, lineHeight: 49 },
                    lining,
                  ]}
                >
                  The whole yard,{'\n'}in one place.
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.sans,
                    fontSize: wide ? 18 : 16,
                    lineHeight: wide ? 29 : 25,
                    color: colors.cream,
                    opacity: 0.86,
                    marginTop: 16,
                    maxWidth: 510,
                  }}
                >
                  Horse care, requests, the diary, messages and livery bills, shared by you, your team and your horse owners.
                </Text>
                <Row gap={10} style={{ marginTop: 26 }}>
                  <Button
                    variant="cream"
                    label="Get started"
                    onPress={() => router.push('/signup')}
                    style={{ flex: wide ? undefined : 1, paddingHorizontal: wide ? 34 : 12 }}
                  />
                  <Button
                    variant="glass"
                    label="Log in"
                    onPress={() => router.push('/login')}
                    style={{ flex: wide ? undefined : 1, paddingHorizontal: wide ? 34 : 12 }}
                  />
                </Row>
                <Button
                  variant="glass"
                  icon="eye"
                  label="Look round a sample yard"
                  onPress={() => look('yard')}
                  style={{
                    marginTop: 6,
                    borderColor: 'transparent',
                    backgroundColor: 'transparent',
                    alignSelf: wide ? 'flex-start' : 'stretch',
                    paddingHorizontal: wide ? 0 : 12,
                  }}
                />
              </View>
              <View style={{ alignItems: 'center', marginTop: wide ? 0 : 22 }}>
                <Preview width={wide ? 380 : Math.min(width - 58, 372)} />
              </View>
            </View>
          </View>
        </ImageBackground>

        <View style={{ paddingHorizontal: side, paddingTop: wide ? 72 : 44, paddingBottom: insets.bottom + 40 }}>
          <View style={column}>
            <Block
              title="Come and look round"
              text={`Willowbrook Farm is a made-up yard, full of horses, requests and bills. See it from every side. ${
                backend === 'demo' ? 'What you change stays on this device.' : 'Nothing you do there is kept.'
              }`}
            >
              <ViewChoices across={wide} onChoose={look} />
            </Block>

            <Block title="Less chasing, more riding">
              <Columns min={wide ? 300 : 280} gap={wide ? 44 : 24}>
                {DOES.map((d) => (
                  <Row key={d.title} gap={14} style={{ alignItems: 'flex-start', marginBottom: wide ? 34 : 24 }}>
                    <IconBadge name={d.icon} size={44} />
                    <View style={{ flex: 1 }}>
                      <Strong style={{ fontSize: 16, lineHeight: 23 }}>{d.title}</Strong>
                      <Body muted>{d.text}</Body>
                    </View>
                  </Row>
                ))}
              </Columns>
            </Block>

            <Block title="Ready in three steps">
              <Columns min={wide ? 300 : 280} gap={wide ? 44 : 24}>
                {STEPS.map((s, i) => (
                  <Row key={s.title} gap={16} style={{ alignItems: 'flex-start', marginBottom: wide ? 0 : 20 }}>
                    <Text
                      style={[{ fontFamily: fonts.serif, fontSize: 40, lineHeight: 46, width: 32, color: colors.taupe }, lining]}
                    >
                      {i + 1}
                    </Text>
                    <View style={{ flex: 1, paddingTop: 4 }}>
                      <Strong style={{ fontSize: 16, lineHeight: 23 }}>{s.title}</Strong>
                      <Body muted>{s.text}</Body>
                    </View>
                  </Row>
                ))}
              </Columns>
            </Block>

            <ImageBackground
              source={require('../../assets/arch-pattern.png')}
              resizeMode="cover"
              imageStyle={PATTERN}
              style={{
                backgroundColor: colors.forest,
                borderRadius: radius.lg,
                overflow: 'hidden',
                paddingVertical: wide ? 52 : 34,
                paddingHorizontal: 24,
                alignItems: 'center',
              }}
            >
              <Text
                accessibilityRole="header"
                {...level(2)}
                style={[
                  { fontFamily: fonts.serif, fontSize: 32, lineHeight: 40, color: colors.cream, textAlign: 'center' },
                  lining,
                ]}
              >
                {price.title}
              </Text>
              <Body style={{ color: colors.cream, opacity: 0.86, textAlign: 'center', marginTop: 6, maxWidth: 430 }}>
                {price.text}
              </Body>
              <Button
                variant="cream"
                label="Get started"
                onPress={() => router.push('/signup')}
                style={{ marginTop: 22, paddingHorizontal: 38 }}
              />
            </ImageBackground>

            <View style={{ alignItems: 'center', marginTop: 34 }}>
              {backend === 'demo' && <SampleAccounts />}
              <Text style={{ fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 2.2, color: colors.muted }}>
                HORSE MANAGEMENT | PEOPLE | YARDS
              </Text>
              <PolicyLinks />
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/** One part of the page, with a large title. */
function Block({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  const wide = useWide();
  return (
    <View style={{ marginBottom: wide ? 76 : 44 }}>
      <Text
        accessibilityRole="header"
        {...level(2)}
        style={[
          { fontFamily: fonts.serif, color: colors.ink, marginBottom: text ? 8 : wide ? 28 : 20 },
          wide ? { fontSize: 36, lineHeight: 46 } : { fontSize: 28, lineHeight: 36 },
          lining,
        ]}
      >
        {title}
      </Text>
      {!!text && (
        <Body muted style={{ marginBottom: wide ? 24 : 18, maxWidth: 620, fontSize: 15.5, lineHeight: 24 }}>
          {text}
        </Body>
      )}
      {children}
    </View>
  );
}

const ROLE_ORDER: Record<Role, number> = { yard: 0, staff: 1, owner: 2 };

/** The demo only: every sample person, to go straight in as, for trying things out between more than one of them. */
function SampleAccounts() {
  const { yards, accounts, signIn } = useStore();
  const [open, setOpen] = useState(false);
  const go = (id: string, yard: DB | undefined, role?: Role) => {
    setOpen(false);
    signIn(id, yard?.yard.id);
    router.replace(role ? homeFor(role) : '/join');
  };
  const noYard = accounts.filter((a) => !yards.some((y) => y.users.some((u) => u.id === a.id)));
  const about = (y: DB, id: string, role: Role) => {
    if (role === 'yard') return 'Yard owner';
    if (role === 'staff') return 'Yard staff';
    const horses = y.horses.filter((h) => h.ownerId === id).map((h) => h.name);
    return `Horse owner · ${horses.join(' & ') || 'no horses yet'}`;
  };
  return (
    <>
      <LinkText icon="users" label="All the sample accounts" onPress={() => setOpen(true)} style={{ marginBottom: space.lg }} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Sample accounts" note="Tap a name to go straight in.">
        {yards.map((y) => {
          const people = [...y.users].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
          return (
            <Section key={y.yard.id} title={y.yard.name} note={`Yard code ${y.yard.code}`} style={{ marginBottom: 20 }}>
              {people.map((u, i) => (
                <ListItem
                  key={u.id}
                  last={i === people.length - 1}
                  title={u.name}
                  subtitle={about(y, u.id, u.role)}
                  left={<PersonAvatar name={u.name} />}
                  onPress={() => go(u.id, y, u.role)}
                />
              ))}
            </Section>
          );
        })}
        {noYard.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <Heading>Not in a yard yet</Heading>
            {noYard.map((a, i) => (
              <ListItem
                key={a.id}
                last={i === noYard.length - 1}
                title={a.name}
                subtitle="Needs a yard code"
                left={<PersonAvatar name={a.name} />}
                onPress={() => go(a.id, undefined)}
              />
            ))}
          </View>
        )}
        <Small>
          To try logging in, use their email with the password {DEMO_PASSWORD}. This is the demo, so everything is saved on this
          device.
        </Small>
      </Sheet>
    </>
  );
}
