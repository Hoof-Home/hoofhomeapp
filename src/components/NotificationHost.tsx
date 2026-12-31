import * as Notifications from 'expo-notifications';
import { type Href, router, usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { toldTo, upcomingVaccineReminders } from '@/data/notify';
import { rulesDue } from '@/data/rules';
import { useStore } from '@/data/store';
import type { AppNotification } from '@/data/types';
import { inQuietHours } from '@/data/util';
import { colors, fonts, radius, shadow, space } from '@/theme';
import { on } from '@/data/features';

import { type Press, eased } from './press';

const native = Platform.OS !== 'web';

/** How long news stays up. It's in the inbox after that. */
const SHOWN = 5000;

/** The picture for each kind of notification, here and in the inbox. */
export function notificationIcon(kind: AppNotification['kind']): IconName {
  const icons: Record<AppNotification['kind'], IconName> = {
    vaccination: 'syringe',
    payment: 'credit-card',
    farrier: 'farrier',
    join: 'user-plus',
    left: 'user-x',
    setup: 'clipboard',
    message: 'message-circle',
    closing: 'alert-triangle',
    lessons: 'lesson',
    request: 'check-square',
  };
  return icons[kind] ?? 'bell';
}

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

async function canNotify(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Sends notifications to the person signed in on this device.
 * - Checks every hour for vaccination reminders that have fallen due.
 * - Pushes each new notification to the phone (on the web, it pops up over the page instead: see ToastHost, which it goes in).
 * - On a phone, also schedules the coming vaccination reminders so they arrive with the app closed.
 */
export function NotificationHost() {
  const { ready, db, me, mutate, backend, tour, signal } = useStore();
  // Nothing from the sample yard should buzz someone's real phone.
  const push = native && !tour.on;
  const [banner, setBanner] = useState<AppNotification | undefined>();
  const [slide] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!banner) return;
    slide.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    const timer = setTimeout(() => setBanner(undefined), SHOWN);
    return () => clearTimeout(timer);
  }, [banner, slide]);
  // The latest of each, for the work below that happens later on. This comes first, so it's up to date by then.
  const at = usePathname();
  const path = useRef(at);
  const dbRef = useRef(db);
  useEffect(() => {
    path.current = at;
    dbRef.current = db;
  }, [at, db]);

  // Calendar rules (vaccinations, overdue invoices, farrier visits, what the yard pays us): on start, on changes, and hourly.
  // With the server, each person runs only the rules they may (see rules.ts); the demo runs them all.
  const role = backend === 'server' ? (me?.role ?? 'staff') : undefined;
  // Not from an old copy of the yard: an invoice that looks overdue may have been paid since.
  const upToDate = ready && (!signal || (signal.state === 'ok' && !signal.old));
  useEffect(() => {
    if (!upToDate) return;
    const sweep = () => {
      const due = rulesDue(dbRef.current, undefined, role);
      if (due.length) mutate((d) => due.forEach((rule) => rule(d)));
    };
    sweep();
    const id = setInterval(sweep, 60 * 60 * 1000);
    return () => clearInterval(id);
  }, [
    upToDate,
    db.horses,
    db.visits,
    db.invoices,
    db.payments,
    db.yard.features,
    db.yard.autoInvoice,
    db.yard.plan,
    mutate,
    role,
  ]);

  // Deliver anything new for the signed-in person.
  const pending = me ? toldTo(db, me.id).filter((n) => !n.delivered) : [];
  const pendingKey = pending.map((n) => n.id).join(',');
  useEffect(() => {
    if (!upToDate || !pending.length) return;
    const ids = pending.map((n) => n.id);
    const deliver = async () => {
      // In the person's quiet hours, notifications go quietly into the inbox: no push, no banner.
      if (inQuietHours(me?.quiet)) {
        // Silenced: marked delivered below, so it doesn't pop up later either.
      } else if (push) {
        if (await canNotify()) {
          for (const n of pending) {
            await Notifications.scheduleNotificationAsync({
              content: { title: n.title, body: n.body, data: { href: n.href ?? '' } },
              trigger: null,
            });
          }
        }
      } else if (['/notifications', pending[pending.length - 1].href?.split('?')[0]].includes(path.current)) {
        // It's about the page they're already looking at, or they're reading the list it's in.
      } else {
        setBanner(pending[pending.length - 1]);
      }
      mutate((d) => {
        for (const n of d.notifications) if (ids.includes(n.id)) n.delivered = true;
      });
    };
    // Let any change of page finish first: signing up goes straight to the page the first one is about.
    const wait = setTimeout(() => void deliver(), 600);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upToDate, pendingKey]);

  // On a phone: schedule this owner's coming vaccination reminders, and open the right screen when one is tapped.
  const myHorses = me ? db.horses.filter((h) => h.ownerId === me.id) : [];
  const vaccKey = myHorses.map((h) => `${h.id}:${h.vaccinations.map((v) => v.nextDue).join('|')}`).join(',');
  useEffect(() => {
    if (!push || !ready || !me || me.role !== 'owner') return;
    (async () => {
      if (!(await canNotify())) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!on(dbRef.current, 'vaccineReminders')) return;
      for (const r of upcomingVaccineReminders(dbRef.current, me.id).slice(0, 60)) {
        await Notifications.scheduleNotificationAsync({
          content: { title: r.title, body: r.body, data: { href: r.href } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
        });
      }
    })();
  }, [push, ready, me, vaccKey, db.yard.features]);

  useEffect(() => {
    if (!native) return;
    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      const href = res.notification.request.content.data?.href;
      if (typeof href === 'string' && href) router.push(href as Href);
    });
    return () => sub.remove();
  }, []);

  if (!banner) return null;
  const open = () => {
    setBanner(undefined);
    mutate((d) => {
      const n = d.notifications.find((x) => x.id === banner.id);
      if (n) n.read = true;
    });
    if (banner.href) router.push(banner.href as Href);
  };
  return (
    <Animated.View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        maxWidth: 440,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.brass,
        backgroundColor: colors.paper,
        boxShadow: shadow.float,
        overflow: 'hidden',
        opacity: slide,
        transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
      }}
    >
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${banner.title}. ${banner.body}`}
        style={({ pressed, hovered }: Press) => [
          { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, paddingLeft: 15 },
          eased,
          (pressed || hovered) && { opacity: 0.8 },
        ]}
      >
        <Icon name={notificationIcon(banner.kind)} color={colors.saddle} size={22} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sansBold, fontSize: 14, lineHeight: 19, color: colors.ink }}>
            {banner.title}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: colors.muted }}>
            {banner.body}
          </Text>
        </View>
      </Pressable>
      <Pressable
        onPress={() => setBanner(undefined)}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: space.xs }}
      >
        <Icon name="x" color={colors.muted} size={17} />
      </Pressable>
    </Animated.View>
  );
}
