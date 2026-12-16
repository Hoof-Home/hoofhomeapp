import { Redirect, router } from 'expo-router';
import { Image, ImageBackground, Text, View } from 'react-native';

import { PolicyLinks } from '@/components/PolicyLinks';
import { Body, Button, Card, Eyebrow, Heading, ListItem, PersonAvatar, Screen, Small, Spacer } from '@/components/ui';
import { useStore } from '@/data/store';
import type { DB, Role } from '@/data/types';
import { DEMO_PASSWORD } from '@/data/auth';
import { homeFor } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const ROLE_ORDER: Record<Role, number> = { yard: 0, staff: 1, owner: 2 };

export default function Welcome() {
  const { yards, accounts, me, account, signIn, backend } = useStore();
  const demo = backend === 'demo';
  if (me) return <Redirect href={homeFor(me.role)} />;
  if (account) return <Redirect href="/join" />;

  const go = (id: string, yard: DB | undefined, role?: Role) => {
    signIn(id, yard?.yard.id);
    router.replace(role ? homeFor(role) : '/join');
  };
  const sample = yards[0];
  const noYard = accounts.filter((a) => !yards.some((y) => y.users.some((u) => u.id === a.id)));

  return (
    <Screen edges={['top']}>
      <ImageBackground
        source={require('../../assets/arch-pattern.png')}
        resizeMode="cover"
        imageStyle={{ opacity: 0.09 }}
        style={{
          backgroundColor: colors.forest,
          borderRadius: 24,
          overflow: 'hidden',
          paddingVertical: space.xxl + 12,
          paddingHorizontal: space.lg,
          alignItems: 'center',
        }}
      >
        <Image
          source={require('../../assets/logo-cream.png')}
          style={{ width: 240, height: 240 * (429 / 900) }}
          resizeMode="contain"
          accessibilityLabel="Hoof & Home"
        />
        <Spacer h={space.lg} />
        <Text style={{ fontFamily: fonts.sansMedium, fontSize: 9, letterSpacing: 2.2, color: colors.cream, textAlign: 'center' }}>
          HORSE MANAGEMENT | PEOPLE | YARDS
        </Text>
      </ImageBackground>
      <Spacer h={space.xl} />

      {demo && (
        <Card tone="moss">
          <Eyebrow>Demo</Eyebrow>
          <Spacer h={6} />
          <Body>
            Try the app as anyone below, or create your own account. Horse owners join their yard with the code their yard owner
            gives them{sample ? ` (try ${sample.yard.code} for ${sample.yard.name})` : ''}. Changes are saved on this device.
          </Body>
        </Card>
      )}
      <Spacer h={space.lg} />
      <Button icon="log-in" label="Log in" onPress={() => router.push('/login')} />
      <Spacer h={space.sm} />
      <Button variant="secondary" icon="user-plus" label="Create an account" onPress={() => router.push('/signup')} />
      {demo && (
        <>
          <Spacer h={space.xl} />
          <Eyebrow>Or try a sample account</Eyebrow>
          <Spacer h={6} />
          <Small>Tap a name to go straight in. To try logging in, use their email with the password {DEMO_PASSWORD}.</Small>

          {yards.map((y) => {
            const people = [...y.users].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
            return (
              <View key={y.yard.id}>
                <Spacer h={space.xl} />
                <Heading>{y.yard.name}</Heading>
                <Spacer h={space.sm} />
                <Card style={{ paddingVertical: 0 }}>
                  {people.map((u, i) => {
                    const horses = y.horses.filter((h) => h.ownerId === u.id).map((h) => h.name);
                    return (
                      <ListItem
                        key={u.id}
                        last={i === people.length - 1}
                        title={u.name}
                        subtitle={
                          u.role === 'yard'
                            ? `Yard owner · ${y.yard.name}`
                            : u.role === 'staff'
                              ? 'Yard staff · horse care, no passports, vaccinations or billing'
                              : `Horse owner · ${horses.join(' & ') || 'no horses yet'}`
                        }
                        left={<PersonAvatar name={u.name} />}
                        onPress={() => go(u.id, y, u.role)}
                      />
                    );
                  })}
                </Card>
              </View>
            );
          })}

          {noYard.length > 0 && (
            <>
              <Spacer h={space.xl} />
              <Heading>Not in a yard yet</Heading>
              <Spacer h={space.sm} />
              <Card style={{ paddingVertical: 0 }}>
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
              </Card>
            </>
          )}
          <Spacer h={space.lg} />
          <Small style={{ textAlign: 'center' }}>
            Demo: passwords are checked on this device until the app is connected to a server.
          </Small>
        </>
      )}
      <Spacer h={space.lg} />
      <PolicyLinks />
    </Screen>
  );
}
