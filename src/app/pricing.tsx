import { Stack } from 'expo-router';
import React from 'react';

import { AllPrices } from '@/components/AllPrices';
import { only } from '@/components/guards';
import { Screen } from '@/components/ui';

/** The price list by itself, from Billing and Today. It's in the yard's settings too. */
function Pricing() {
  return (
    <>
      <Stack.Screen options={{ title: 'Prices' }} />
      <Screen>
        <AllPrices />
      </Screen>
    </>
  );
}

export default only(['yard'], Pricing);
