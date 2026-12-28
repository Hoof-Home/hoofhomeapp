import React from 'react';

import type { Yard } from '@/data/types';

import { Columns, Field } from './ui';

/** How horse owners pay the yard: the details that go on every invoice. */
export type PayDetails = { accountName: string; sortCode: string; accountNumber: string; cardLink: string };

export const payDetails = ({ payment: p }: Yard): PayDetails => ({
  accountName: p?.accountName ?? '',
  sortCode: p?.sortCode ?? '',
  accountNumber: p?.accountNumber ?? '',
  cardLink: p?.cardLink ?? '',
});

/** What to save: blanks left out. */
export const tidyPay = (p: PayDetails): Yard['payment'] => ({
  accountName: p.accountName.trim() || undefined,
  sortCode: p.sortCode.trim() || undefined,
  accountNumber: p.accountNumber.trim() || undefined,
  cardLink: p.cardLink.trim() || undefined,
});

const digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n);

export function PaymentFields({ value, onChange }: { value: PayDetails; onChange: (p: PayDetails) => void }) {
  const set = (patch: Partial<PayDetails>) => onChange({ ...value, ...patch });
  const link = value.cardLink.trim();
  return (
    <>
      <Field
        label="Account name"
        value={value.accountName}
        onChangeText={(v) => set({ accountName: v })}
        placeholder="e.g. Oakfield Livery Ltd"
      />
      <Columns min={140}>
        <Field
          label="Sort code"
          keyboardType="number-pad"
          placeholder="00-00-00"
          value={value.sortCode}
          // The dashes go in by themselves.
          onChangeText={(v) => set({ sortCode: digits(v, 6).replace(/(\d{2})(?=\d)/g, '$1-') })}
        />
        <Field
          label="Account number"
          keyboardType="number-pad"
          placeholder="12345678"
          value={value.accountNumber}
          onChangeText={(v) => set({ accountNumber: digits(v, 8) })}
        />
      </Columns>
      <Field
        label="Card payment link"
        optional
        hint="Make a Payment Link in your Stripe account and paste it here. Owners then get a Pay by card button."
        problem={link && !/^https:\/\/\S+$/.test(link) ? 'The link should start with https://' : undefined}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://buy.stripe.com/…"
        value={value.cardLink}
        onChangeText={(v) => set({ cardLink: v })}
      />
    </>
  );
}
