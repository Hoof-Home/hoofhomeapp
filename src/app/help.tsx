import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';

import { Faqs, HowTo, Support } from '@/components/help';
import { PolicyLinks } from '@/components/PolicyLinks';
import { Screen, Segmented } from '@/components/ui';

const TABS = [
  { key: 'How to use', label: 'How to' },
  { key: 'FAQs', label: 'Questions' },
  { key: 'Contact us', label: 'Contact us' },
] as const;
type Tab = (typeof TABS)[number]['key'];

/** Help & support for everyone: the how-to guide, the FAQs and a way to contact Hoof & Home. */
export default function Help() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.find((t) => t.key === params.tab)?.key ?? 'How to use');
  return (
    <>
      <Stack.Screen options={{ title: 'Help and support' }} />
      <Screen>
        <Segmented label="Help" options={TABS} value={tab} onChange={setTab} />
        {tab === 'How to use' && <HowTo />}
        {tab === 'FAQs' && <Faqs />}
        {tab === 'Contact us' && <Support />}
        <PolicyLinks />
      </Screen>
    </>
  );
}
