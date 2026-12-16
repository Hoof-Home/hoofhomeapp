import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Faqs, HowTo, Support } from '@/components/help';
import { PolicyLinks } from '@/components/PolicyLinks';
import { Chips, Screen, Spacer } from '@/components/ui';

const TABS = ['How to use', 'FAQs', 'Contact us'] as const;
type Tab = (typeof TABS)[number];

/** Help & support for everyone: the how-to guide, the FAQs and a way to contact Hoof & Home. */
export default function Help() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.find((t) => t === params.tab) ?? 'How to use');
  return (
    <>
      <Stack.Screen options={{ title: 'Help & support' }} />
      <Screen>
        <Chips options={TABS} value={tab} onChange={setTab} />
        {tab === 'How to use' && <HowTo />}
        {tab === 'FAQs' && <Faqs />}
        {tab === 'Contact us' && <Support />}
        <PolicyLinks />
        <Spacer h={90} />
      </Screen>
    </>
  );
}
