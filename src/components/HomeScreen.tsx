import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, View } from 'react-native';

import { useStore } from '@/data/store';
import { space } from '@/theme';

import { Sheet } from './Sheet';
import { toast } from './Toast';
import { Button, Card, IconBadge, IconButton, type IconName, ListItem, Row, Small, Strong } from './ui';

/**
 * Keeping the web app on a phone's home screen, where it has its own icon and opens full screen like any other app.
 * Android can do it in one tap. On an iPhone people do it themselves from Safari's Share button, so it shows them how.
 */

/** What Chrome sends when the app can be added, to be used when the person asks. */
type Offer = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
let offer: Offer | undefined;
const listeners = new Set<() => void>();
const changed = (next: Offer | undefined) => {
  offer = next;
  listeners.forEach((l) => l());
};
if (isWeb) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    changed(e as Offer);
  });
  window.addEventListener('appinstalled', () => changed(undefined));
  // The page looks for the icon at the top of the site. When the app is in a folder of its own there, so is the icon.
  const folder = process.env.EXPO_BASE_URL;
  if (folder)
    document.querySelectorAll('link[rel="manifest"], link[rel="apple-touch-icon"]').forEach((link) => {
      link.setAttribute('href', folder + link.getAttribute('href'));
    });
}

/** Which phone it's open in the browser of, or nothing if it's already on the home screen (or this isn't the web). */
function phone(): 'iPhone' | 'Android' | undefined {
  if (!isWeb) return undefined;
  const { userAgent, maxTouchPoints } = navigator;
  if (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone)
    return undefined;
  if (/Android/.test(userAgent)) return 'Android';
  // An iPad says it's a Mac, but Macs don't have touch screens.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1) ? 'iPhone' : undefined;
}

/** Whether to offer it here, what to do when it's tapped, and the steps to show if the phone can't do it by itself. */
export function useHomeScreen() {
  const ready = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => offer,
    () => undefined,
  );
  const [showing, setShowing] = useState(false);
  const on = phone();
  const add = async () => {
    if (!ready) return setShowing(true);
    await ready.prompt();
    const { outcome } = await ready.userChoice;
    changed(undefined);
    if (outcome === 'accepted') toast('Look for Hoof & Home on your home screen');
  };
  return { can: !!on || !!ready, add, steps: showing ? <HowTo on={on} onClose={() => setShowing(false)} /> : null };
}

function HowTo({ on, onClose }: { on?: 'iPhone' | 'Android'; onClose: () => void }) {
  const steps: { icon: IconName; title: string; text?: string }[] =
    on === 'Android'
      ? [
          { icon: 'more-vertical', title: 'Tap the three dots at the top of your browser' },
          { icon: 'plus-square', title: 'Tap “Add to Home screen”', text: 'It might say “Install app” instead.' },
          { icon: 'check', title: 'Tap Add or Install' },
        ]
      : [
          { icon: 'share', title: 'Tap the Share button in Safari', text: 'Can’t see it? Tap the three dots first.' },
          { icon: 'plus-square', title: 'Tap “Add to Home Screen”', text: 'You may need to scroll down a little.' },
          { icon: 'check', title: 'Tap Add', text: 'You’ll log in once more the first time you open it from there.' },
        ];
  return (
    <Sheet
      onClose={onClose}
      title="Keep it on your home screen"
      note="It gets its own icon, and opens full screen like any other app."
      footer={<Button label="Got it" onPress={onClose} />}
    >
      <View style={{ gap: space.lg, paddingBottom: space.sm }}>
        {steps.map((s, i) => (
          <Row key={s.title} gap={14} style={{ alignItems: 'center' }}>
            <IconBadge name={s.icon} size={44} />
            <View style={{ flex: 1 }}>
              <Strong>
                {i + 1}. {s.title}
              </Strong>
              {!!s.text && <Small>{s.text}</Small>}
            </View>
          </Row>
        ))}
      </View>
    </Sheet>
  );
}

const KEY = 'hoofandhome:home-screen';

/** On the home page, once someone has finished setting up: offers it until they've done it or closed it. */
export function HomeScreenOffer() {
  const { tour } = useStore();
  const { can, add, steps } = useHomeScreen();
  const [closed, setClosed] = useState(true);
  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((v) => setClosed(v === 'no'));
  }, []);
  if (!can || closed || tour.on) return steps;
  const close = () => {
    setClosed(true);
    void AsyncStorage.setItem(KEY, 'no');
  };
  return (
    <Card style={{ marginBottom: space.lg, paddingVertical: 4, paddingRight: 6 }}>
      <ListItem
        last
        title="Add to your home screen"
        subtitle="Opens in one tap, like any app"
        left={<IconBadge name="smartphone" size={40} />}
        onPress={add}
        side={<IconButton name="x" size={18} label="No thanks" onPress={close} />}
      />
      {steps}
    </Card>
  );
}
