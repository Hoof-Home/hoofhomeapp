import React from 'react';

import { on } from '@/data/features';
import { useStore } from '@/data/store';
import { space } from '@/theme';

import { LessonPrice, LiveryPrices, ServicePrices } from './PriceList';
import { Body, Small } from './ui';
import { WhoPays } from './WhoPays';

/**
 * The yard's price list. Livery prices go with each horse's livery type, unless its owner has a price of their own; everything
 * else is an item with a category. Invoices add these with one tap, and horse owners can ask for the ones marked for them.
 */
export function AllPrices() {
  const { db } = useStore();
  return (
    <>
      <Body muted style={{ marginBottom: space.xl }}>
        Set these once and your invoices fill themselves in. They save by themselves.
      </Body>
      <LiveryPrices />
      {on(db, 'billing') && <WhoPays />}
      {on(db, 'lessons') && <LessonPrice />}
      <ServicePrices />
      <Small>Invoices you’ve already sent keep the prices they were sent with.</Small>
    </>
  );
}
