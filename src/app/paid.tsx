import { Redirect, router } from 'expo-router';
import React from 'react';

import { FrontDoor } from '@/components/FrontDoor';
import { Button } from '@/components/ui';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';

/**
 * Where Stripe sends a yard owner who has set up their payment. Usually that's straight on to their settings, which say how
 * it stands. But an iPhone opens Stripe on top of an app that's on the home screen, and nobody is signed in up there: all
 * they have to do is close it.
 */
export default function Paid() {
  const { me } = useStore();
  if (me) return <Redirect href={me.role === 'yard' ? '/yard-settings?tab=Subscription&paid=1' : homeFor(me.role)} />;
  return (
    <FrontDoor
      back={false}
      title="Thank you"
      note="If you’ve just set up your payment, that’s all done. You can close this page and go back to Hoof & Home."
    >
      <Button variant="secondary" label="Log in here instead" onPress={() => router.replace('/login')} />
    </FrontDoor>
  );
}
