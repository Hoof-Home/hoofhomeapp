import { Redirect, router, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { FrontDoor } from '@/components/FrontDoor';
import { Button } from '@/components/ui';
import { useStore } from '@/data/store';
import { homeFor } from '@/data/util';

/**
 * Where Stripe sends a yard owner who has set up their payment, or a horse owner who has paid an invoice. Usually that's straight on to their settings or the
 * invoice, which say how it stands. But an iPhone opens Stripe on top of an app that's on the home screen, and nobody is signed in up there: all
 * they have to do is close it.
 */
export default function Paid() {
  const { me } = useStore();
  const { invoice } = useLocalSearchParams<{ invoice?: string }>();
  if (me && invoice) return <Redirect href={{ pathname: '/invoice/[id]', params: { id: invoice, card: 'paid' } }} />;
  if (me) return <Redirect href={me.role === 'yard' ? '/yard-settings?tab=Subscription&paid=1' : homeFor(me.role)} />;
  return (
    <FrontDoor
      back={false}
      title="Thank you"
      note={`${invoice ? 'If you’ve just paid, the yard will be told.' : 'If you’ve just set up your payment, that’s all done.'} You can close this page and go back to Hoof & Home.`}
    >
      <Button variant="secondary" label="Log in here instead" onPress={() => router.replace('/login')} />
    </FrontDoor>
  );
}
