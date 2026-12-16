import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Body, Button, Card, Chips, Field, IconButton, Row, Screen, Section, Small, Spacer, Toggle } from '@/components/ui';
import {
  ACCOUNT_FORMATS,
  type AccountFormat,
  DEFAULT_ACCOUNT_SETTINGS,
  invoicesBetween,
  paymentRows,
  quickbooksRows,
  saveCsv,
  summaryRows,
  xeroRows,
} from '@/data/accounts';
import { useStore } from '@/data/store';
import { formatDate, invoiceTotal, money, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const PERIODS = ['This month', 'Last month', 'This tax year', 'Last tax year', 'Everything'] as const;
type Period = (typeof PERIODS)[number];

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** The UK tax year starts on 6 April. */
const UK_TAX_YEAR = '04-06';
/** Days in a month, in a year that isn't a leap year (so 29 February can't be picked). */
const monthDays = (m: number) => new Date(2025, m, 0).getDate();

/** The first and last day of the period. Tax years start on the yard's day (MM-DD), 6 April unless changed. */
function range(p: Period, taxStart: string): [string, string] {
  const t = today();
  const [y, m] = t.split('-').map(Number);
  if (p === 'This month') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
  if (p === 'Last month') return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m - 1, 0))];
  if (p === 'Everything') return ['0000-01-01', '9999-12-31'];
  const [sm, sd] = taxStart.split('-').map(Number);
  const start = t >= `${y}-${taxStart}` ? y : y - 1;
  const s = p === 'This tax year' ? start : start - 1;
  return [`${s}-${taxStart}`, iso(new Date(s + 1, sm - 1, sd - 1))];
}

const STEPS: Record<AccountFormat, string[]> = {
  Xero: [
    'In Xero, go to Business › Invoices › Import.',
    'Choose the invoices file you downloaded.',
    'Pick "Tax inclusive" if your prices include VAT, else "No tax".',
    'Check them over, then approve. Payments match up from your bank feed.',
  ],
  QuickBooks: [
    'In QuickBooks, go to Settings ⚙ › Import data › Invoices.',
    'Upload the invoices file and choose the date format dd/mm/yyyy.',
    'Match the columns (they are named the QuickBooks way), then import.',
    'Payments match up from your bank feed, or use the payments file to tick them off.',
  ],
  Spreadsheet: [
    'One row per invoice, with totals, what has been paid and what is still owed.',
    'Opens in Excel, Numbers or Google Sheets.',
    'Send it, with the payments file, to your accountant, or import into Sage, FreeAgent or similar.',
  ],
};

/** Yard owners send their invoices and payments to their accounts package, or their accountant. */
function Accounts() {
  const { db, mutate } = useStore();
  const [period, setPeriod] = useState<Period>('Last month');
  const [format, setFormat] = useState<AccountFormat>('Xero');
  const settings = db.yard.accounts ?? DEFAULT_ACCOUNT_SETTINGS;
  const set = (patch: Partial<typeof settings>) =>
    mutate((d) => {
      d.yard.accounts = { ...(d.yard.accounts ?? DEFAULT_ACCOUNT_SETTINGS), ...patch };
    });

  const taxStart = settings.taxYearStart ?? UK_TAX_YEAR;
  const [taxMonth, taxDay] = taxStart.split('-').map(Number);
  const [editingTax, setEditingTax] = useState(false);
  const setTaxStart = (month: number, day: number) =>
    set({
      taxYearStart: `${String(month).padStart(2, '0')}-${String(Math.min(Math.max(day, 1), monthDays(month))).padStart(2, '0')}`,
    });
  const [from, to] = range(period, taxStart);
  const invoices = invoicesBetween(db, from, to);
  const payments = paymentRows(db, from, to).length - 1;
  const invoiced = invoices.reduce((n, i) => n + invoiceTotal(i), 0);
  const received = db.payments.filter((p) => p.date >= from && p.date <= to).reduce((n, p) => n + p.amount, 0);
  const drafts = db.invoices.filter((i) => i.status === 'Draft' && i.issued >= from && i.issued <= to).length;
  const label = period === 'Everything' ? 'all' : `${from}-to-${to}`;
  const slug = db.yard.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const downloadInvoices = () => {
    const rows =
      format === 'Xero'
        ? xeroRows(db, invoices, settings)
        : format === 'QuickBooks'
          ? quickbooksRows(db, invoices, settings)
          : summaryRows(db, invoices);
    saveCsv(`${slug}-invoices-${format.toLowerCase()}-${label}.csv`, rows);
  };

  const stat = (k: string, v: string) => (
    <View style={{ flex: 1 }}>
      <Small>{k}</Small>
      <Text style={{ fontFamily: fonts.serif, fontSize: 22, color: colors.forest }}>{v}</Text>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Export for accounts' }} />
      <Screen>
        <Small style={{ marginBottom: space.md }}>
          Download your invoices and payments as files that Xero, QuickBooks and other accounts packages can import, so you don't
          type anything twice.
        </Small>
        <Chips label="Period" options={PERIODS} value={period} onChange={setPeriod} />
        {period !== 'Everything' && (
          <Small style={{ marginTop: -space.sm, marginBottom: space.md }}>
            {formatDate(from, { year: true, weekday: false })} to {formatDate(to, { year: true, weekday: false })}
          </Small>
        )}
        <Card style={{ marginBottom: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Small>Tax year starts</Small>
              <Body style={{ color: colors.ink }}>
                {taxDay} {MONTH_NAMES[taxMonth - 1]}
                {taxStart === UK_TAX_YEAR ? ' (UK tax year)' : ''}
              </Body>
            </View>
            <Button
              small
              variant="secondary"
              icon={editingTax ? 'check' : 'edit-2'}
              label={editingTax ? 'Done' : 'Edit'}
              onPress={() => setEditingTax((e) => !e)}
            />
          </Row>
          {editingTax && (
            <>
              <Spacer h={space.md} />
              <Chips
                label="Month"
                options={MONTHS}
                value={MONTHS[taxMonth - 1]}
                onChange={(mo) => setTaxStart(MONTHS.indexOf(mo) + 1, taxDay)}
              />
              <Small>Day</Small>
              <Row style={{ gap: space.sm, marginTop: 4 }}>
                <IconButton name="minus" label="Day before" onPress={() => setTaxStart(taxMonth, taxDay - 1)} />
                <Text style={{ fontFamily: fonts.serif, fontSize: 22, color: colors.forest, minWidth: 32, textAlign: 'center' }}>
                  {taxDay}
                </Text>
                <IconButton name="plus" label="Day after" onPress={() => setTaxStart(taxMonth, taxDay + 1)} />
              </Row>
              <Small style={{ marginTop: space.sm }}>
                Use the start of your yard's financial year if your accountant uses a different one. “This tax year” and “Last tax
                year” follow it.
              </Small>
              {taxStart !== UK_TAX_YEAR && (
                <Button
                  small
                  variant="ghost"
                  label="Back to 6 April (UK tax year)"
                  onPress={() => set({ taxYearStart: UK_TAX_YEAR })}
                />
              )}
            </>
          )}
        </Card>
        <Card style={{ marginBottom: space.md }}>
          <Row>
            {stat('Invoices', String(invoices.length))}
            {stat('Invoiced', money(invoiced))}
            {stat('Received', money(received))}
          </Row>
          {drafts > 0 && (
            <Small style={{ marginTop: space.sm, color: colors.rose }}>
              {drafts === 1 ? '1 draft invoice is' : `${drafts} draft invoices are`} left out until sent.
            </Small>
          )}
        </Card>

        <Section title="Your accounts package">
          <Chips options={ACCOUNT_FORMATS} value={format} onChange={setFormat} />
          {format === 'Xero' && (
            <Field
              label="Sales account code"
              hint="The Xero account your yard income goes to. 200 is Xero's standard Sales account."
              value={settings.salesAccount}
              onChangeText={(v) => set({ salesAccount: v.trim() })}
            />
          )}
          {format === 'QuickBooks' && (
            <Field
              label="Product/service"
              hint="The QuickBooks product or service every line goes under. It's made for you if it doesn't exist."
              value={settings.item}
              onChangeText={(v) => set({ item: v })}
            />
          )}
          {format !== 'Spreadsheet' && (
            <Toggle
              label="Prices include VAT"
              hint="Only if the yard is VAT registered. Lines are marked 20% VAT; otherwise No VAT."
              value={settings.vat}
              onChange={(v) => set({ vat: v })}
            />
          )}
          <Card style={{ marginBottom: space.md }}>
            {STEPS[format].map((s, i) => (
              <Row key={i} style={{ alignItems: 'flex-start', marginBottom: i === STEPS[format].length - 1 ? 0 : 6 }}>
                <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: colors.saddle, width: 18 }}>{i + 1}</Text>
                <Body style={{ flex: 1 }}>{s}</Body>
              </Row>
            ))}
          </Card>
          <Button
            icon="download"
            label={`Download invoices for ${format === 'Spreadsheet' ? 'a spreadsheet' : format}`}
            onPress={downloadInvoices}
            disabled={!invoices.length}
          />
          <Spacer h={space.sm} />
          <Button
            variant="secondary"
            icon="download"
            label={`Download payments (${payments})`}
            onPress={() => saveCsv(`${slug}-payments-${label}.csv`, paymentRows(db, from, to))}
            disabled={!payments}
          />
          {!invoices.length && (
            <Small style={{ marginTop: space.sm, textAlign: 'center' }}>No sent invoices in this period.</Small>
          )}
        </Section>
        <Spacer h={space.xl} />
      </Screen>
    </>
  );
}

export default only(['yard'], Accounts);
