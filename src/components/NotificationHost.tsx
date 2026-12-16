import * as Notifications from 'expo-notifications';
import { type Href, router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import { upcomingVaccineReminders } from '@/data/notify';
import { dailyRules, hasRulesDue } from '@/data/rules';
import { useStore } from '@/data/store';
import type { AppNotification } from '@/data/types';
import { inQuietHours } from '@/data/util';
import { colors, fonts, radius, space } from '@/theme';
import { on } from '@/data/features';

const native = Platform.OS !== 'web';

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
 * - Pushes each new notification to the phone (on the web, shows a banner at the top instead).
 * - On a phone, also schedules the coming vaccination reminders so they arrive with the app closed.
 */
export function NotificationHost() {
  const { ready, db, me, mutate, backend } = useStore();
  const insets = useSafeAreaInsets();
  const [banner, setBanner] = useState<AppNotification | undefined>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dbRef = useRef(db);
  dbRef.current = db;

  // Calendar rules (vaccinations, overdue invoices, farrier visits, old screenshots): on start, on changes, and hourly.
  // With the server, each person runs only the rules they may (see rules.ts); the demo runs them all.
  const role = backend === 'server' ? (me?.role ?? 'staff') : undefined;
  useEffect(() => {
    if (!ready) return;
    const sweep = () => {
      if (hasRulesDue(dbRef.current, undefined, role)) mutate((d) => void dailyRules(d, undefined, role));
    };
    sweep();
    const id = setInterval(sweep, 60 * 60 * 1000);
    return () => clearInterval(id);
  }, [ready, db.horses, db.visits, db.invoices, db.payments, db.yard.features, db.yard.autoInvoice, mutate, role]);

  // Deliver anything new for the signed-in person.
  const pending = me ? db.notifications.filter((n) => n.userId === me.id && !n.delivered) : [];
  const pendingKey = pending.map((n) => n.id).join(',');
  useEffect(() => {
    if (!ready || !pending.length) return;
    const ids = pending.map((n) => n.id);
    (async () => {
      // In the person's quiet hours, notifications go quietly into the inbox: no push, no banner.
      if (inQuietHours(me?.quiet)) {
        // Silenced: marked delivered below, so it doesn't pop up later either.
      } else if (native) {
        if (await canNotify()) {
          for (const n of pending) {
            await Notifications.scheduleNotificationAsync({
              content: { title: n.title, body: n.body, data: { href: n.href ?? '' } },
              trigger: null,
            });
          }
        }
      } else {
        setBanner(pending[pending.length - 1]);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setBanner(undefined), 7000);
      }
      mutate((d) => {
        for (const n of d.notifications) if (ids.includes(n.id)) n.delivered = true;
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pendingKey]);

  // On a phone: schedule this owner's coming vaccination reminders, and open the right screen when one is tapped.
  const myHorses = me ? db.horses.filter((h) => h.ownerId === me.id) : [];
  const vaccKey = myHorses.map((h) => `${h.id}:${h.vaccinations.map((v) => v.nextDue).join('|')}`).join(',');
  useEffect(() => {
    if (!native || !ready || !me || me.role !== 'owner') return;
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
  }, [ready, me, vaccKey, db.yard.features]);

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
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + space.sm, left: space.md, right: space.md }}>
      <Pressable
        onPress={open}
        accessibilityRole="alert"
        style={{
          flexDirection: 'row',
          gap: space.md,
          alignItems: 'center',
          padding: space.md,
          borderRadius: radius.md,
          backgroundColor: colors.forest,
          shadowColor: '#000',
          shadowOpacity: 0.18,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
          maxWidth: 520,
          alignSelf: 'center',
          width: '100%',
        }}
      >
        <Icon
          name={
            banner.kind === 'vaccination'
              ? 'shield'
              : banner.kind === 'payment'
                ? 'credit-card'
                : banner.kind === 'farrier'
                  ? 'tool'
                  : banner.kind === 'join'
                    ? 'user-plus'
                    : banner.kind === 'left'
                      ? 'user-minus'
                      : banner.kind === 'setup'
                        ? 'clipboard'
                        : banner.kind === 'message'
                          ? 'message-circle'
                          : banner.kind === 'closing'
                            ? 'alert-triangle'
                            : 'user-check'
          }
          color={colors.cream}
          size={20}
        />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: colors.cream }}>{banner.title}</Text>
          <Text style={{ fontFamily: fonts.sans, fontSize: 12, color: colors.cream, opacity: 0.85 }}>{banner.body}</Text>
        </View>
        <Pressable onPress={() => setBanner(undefined)} hitSlop={10} accessibilityLabel="Dismiss">
          <Icon name="x" color={colors.cream} size={16} />
        </Pressable>
      </Pressable>
    </View>
  );
}
