import { Stack } from 'expo-router';
import React from 'react';

import { only } from '@/components/guards';
import { LessonPrice, LiveryPrices, ServicePrices } from '@/components/PriceList';
import { WhoPays } from '@/components/WhoPays';
import { Body, Icon, Row, Screen, Small } from '@/components/ui';
import { on } from '@/data/features';
import { useStore } from '@/data/store';
import { colors, space } from '@/theme';

/**
 * The yard's price list. Livery prices go with each horse's livery type, unless its
 * owner has a price of their own; everything else is an item
 * with a category. Invoices add these with one tap, and requestable items appear for owners to ask for.
 */
function Pricing() {
  const { db } = useStore();
  return (
    <>
      <Stack.Screen options={{ title: 'Prices' }} />
      <Screen>
        <Body muted style={{ marginBottom: space.xl }}>
          Set these once and your invoices fill themselves in. Changes save by themselves.
        </Body>

        <LiveryPrices />
        {on(db, 'billing') && <WhoPays />}

        {on(db, 'lessons') && <LessonPrice />}

        <ServicePrices />
        <Row gap={8}>
          <Icon name="info" size={14} color={colors.muted} />
          <Small style={{ flex: 1 }}>Invoices you’ve already sent keep the prices they were sent with.</Small>
        </Row>
      </Screen>
    </>
  );
}

export default only(['yard'], Pricing);
