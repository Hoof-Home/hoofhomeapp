import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { only } from '@/components/guards';
import { Sheet } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import {
  Body,
  Button,
  Card,
  Chips,
  Columns,
  DateField,
  Field,
  Figure,
  FieldLabel,
  LinkText,
  Row,
  Screen,
  Section,
  Segmented,
  Select,
  Small,
  Spacer,
  Stepper,
  Toggle,
} from '@/components/ui';
import {
  ACCOUNT_FORMATS,
  type AccountFormat,
  DEFAULT_ACCOUNT_SETTINGS,
  fileName,
  invoicesBetween,
  monthEnd,
  paymentRows,
  quickbooksRows,
  saveCsv,
  summaryRows,
  xeroRows,
} from '@/data/accounts';
import { lastMonth, monthOf } from '@/data/billing';
import { useStore } from '@/data/store';
import { addDays, formatDate, invoiceTotal, money, plural, today } from '@/data/util';
import { colors, fonts, space } from '@/theme';

const PERIODS = ['This month', 'Last month', 'This tax year', 'Last tax year', 'Everything', 'Choose dates'] as const;
type Period = (typeof PERIODS)[number];

const MONTHS = [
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
const taxDay = (start: string) => `${Number(start.slice(3))} ${MONTHS[Number(start.slice(0, 2)) - 1]}`;

/** The first and last day of a period. Tax years start on the yard's day (MM-DD), 6 April unless changed. */
function range(p: Period, taxStart: string): [string, string] {
  const t = today();
  const month = monthOf(t);
  if (p === 'Last month') return [`${lastMonth(month)}-01`, monthEnd(lastMonth(month))];
  if (p === 'Everything') return ['0000-01-01', '9999-12-31'];
  if (p === 'This tax year' || p === 'Last tax year') {
    const year = Number(t.slice(0, 4));
    const began = t >= `${year}-${taxStart}` ? year : year - 1;
    const y = p === 'This tax year' ? began : began - 1;
    return [`${y}-${taxStart}`, addDays(`${y + 1}-${taxStart}`, -1)];
  }
  return [`${month}-01`, monthEnd(month)];
}

const STEPS: Record<AccountFormat, string[]> = {
  Xero: [
    'In Xero, go to Business, then Invoices, then Import.',
    'Choose the invoices file you’ve just downloaded.',
    'Pick “Tax inclusive” if your prices include VAT, or “No tax” if they don’t.',
    'Check them over, then approve. Payments match up from your bank feed.',
  ],
  QuickBooks: [
    'In QuickBooks, go to Settings, then Import data, then Invoices.',
    'Choose the invoices file and the date format dd/mm/yyyy.',
    'Check the columns match (they’re already named the QuickBooks way), then import.',
    'Payments match up from your bank feed, or use the payments file to tick them off.',
  ],
  Spreadsheet: [
    'It’s one row an invoice: the total, what’s been paid and what’s still owed.',
    'It opens in Excel, Numbers or Google Sheets.',
    'Send it to your accountant with the payments file, or bring it into Sage, FreeAgent and the like.',
  ],
};

/** Yard owners send their invoices and payments to their accounts package, or their accountant. */
function Accounts() {
  const { db, mutate } = useStore();
  const settings = db.yard.accounts ?? DEFAULT_ACCOUNT_SETTINGS;
  const set = (patch: Partial<typeof settings>) =>
    mutate((d) => {
      d.yard.accounts = { ...(d.yard.accounts ?? DEFAULT_ACCOUNT_SETTINGS), ...patch };
    });
  const format = settings.format ?? 'Xero';
  const taxStart = settings.taxYearStart ?? UK_TAX_YEAR;
  const [period, setPeriod] = useState<Period>('Last month');
  const [chosen, setChosen] = useState<[string, string]>(() => range('Last month', taxStart));
  const [changingTax, setChangingTax] = useState(false);

  const [from, to] = period === 'Choose dates' ? chosen : range(period, taxStart);
  const invoices = invoicesBetween(db, from, to);
  const payments = db.payments.filter((p) => p.date >= from && p.date <= to);
  const drafts = db.invoices.filter((i) => i.status === 'Draft' && i.issued >= from && i.issued <= to).length;
  const label = period === 'Everything' ? 'all' : `${from}-to-${to}`;

  const downloadInvoices = () => {
    const rows =
      format === 'Xero'
        ? xeroRows(db, invoices, settings)
        : format === 'QuickBooks'
          ? quickbooksRows(db, invoices, settings)
          : summaryRows(db, invoices);
    void saveCsv(`${fileName(db)}-invoices-${format.toLowerCase()}-${label}.csv`, rows);
    toast(`${plural(invoices.length, 'invoice')} downloaded`);
  };
  const downloadPayments = () => {
    void saveCsv(`${fileName(db)}-payments-${label}.csv`, paymentRows(db, from, to));
    toast(`${plural(payments.length, 'payment')} downloaded`);
  };

  const stat = (k: string, v: string) => (
    <View style={{ flex: 1 }}>
      <Small>{k}</Small>
      <Figure size={22}>{v}</Figure>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Export for accounts' }} />
      <Screen
        footer={
          <Row>
            <Button
              variant="secondary"
              label={payments.length ? `Payments · ${payments.length}` : 'Payments'}
              onPress={downloadPayments}
              disabled={!payments.length}
            />
            <Button
              icon="download"
              label={invoices.length ? `Invoices · ${invoices.length}` : 'Invoices'}
              onPress={downloadInvoices}
              disabled={!invoices.length}
              style={{ flex: 1 }}
            />
          </Row>
        }
      >
        <Body muted style={{ marginBottom: space.lg }}>
          Get your invoices and payments as files your accounts package can read, so nothing’s typed in twice.
        </Body>

        <Section title="Which dates?">
          <Chips options={PERIODS} value={period} onChange={setPeriod} />
          {period === 'Choose dates' ? (
            <Columns min={200}>
              <DateField label="From" value={from} onChange={(v) => setChosen([v, v > to ? v : to])} />
              <DateField label="To" value={to} onChange={(v) => setChosen([v < from ? v : from, v])} />
            </Columns>
          ) : (
            period !== 'Everything' && (
              <Small style={{ marginTop: -space.sm, marginBottom: space.md }}>
                {formatDate(from, { year: true, weekday: false })} to {formatDate(to, { year: true, weekday: false })}
              </Small>
            )
          )}
          {(period === 'This tax year' || period === 'Last tax year') && (
            <Row gap={space.md} style={{ marginTop: -space.xs, marginBottom: space.md }}>
              <Small style={{ flex: 1 }}>Your tax year starts on {taxDay(taxStart)}.</Small>
              <LinkText label="Change" onPress={() => setChangingTax(true)} />
            </Row>
          )}
          <Card>
            <Row>
              {stat('Invoices', String(invoices.length))}
              {stat('Invoiced', money(invoices.reduce((n, i) => n + invoiceTotal(i), 0)))}
              {stat('Received', money(payments.reduce((n, p) => n + p.amount, 0)))}
            </Row>
            {drafts > 0 && (
              <Small style={{ marginTop: space.sm, color: colors.rose }}>
                {drafts === 1 ? '1 draft is' : `${drafts} drafts are`} left out until you send {drafts === 1 ? 'it' : 'them'}.
              </Small>
            )}
            {!invoices.length && !drafts && (
              <Small style={{ marginTop: space.sm }}>You didn’t send any invoices in these dates.</Small>
            )}
          </Card>
        </Section>

        <Section title="Where’s it going?">
          <Segmented
            label="Your accounts package"
            options={ACCOUNT_FORMATS.map((f) => ({ key: f, label: f }))}
            value={format}
            onChange={(f) => set({ format: f })}
            style={{ marginBottom: space.lg }}
          />
          {format === 'Xero' && (
            <Field
              label="Sales account code"
              hint="Where your yard’s income goes in Xero. 200 is its usual Sales account."
              value={settings.salesAccount}
              onChangeText={(v) => set({ salesAccount: v.trim() })}
            />
          )}
          {format === 'QuickBooks' && (
            <Field
              label="Product or service"
              hint="What every line goes under in QuickBooks. It’s made for you if it isn’t there yet."
              value={settings.item}
              onChangeText={(v) => set({ item: v })}
            />
          )}
          {format !== 'Spreadsheet' && (
            <Toggle
              label="Prices include VAT"
              hint="Only if your yard is VAT registered. Each line is then marked as 20% VAT."
              value={settings.vat}
              onChange={(v) => set({ vat: v })}
            />
          )}
        </Section>

        <Section title={format === 'Spreadsheet' ? 'What you get' : `Then, in ${format}`}>
          <Card>
            {STEPS[format].map((s, i, all) => (
              <Row key={s} gap={space.md} style={{ alignItems: 'flex-start', marginBottom: i === all.length - 1 ? 0 : space.md }}>
                <View
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.moss,
                  }}
                >
                  <Text style={{ fontFamily: fonts.sansBold, fontSize: 13, color: colors.forest }}>{i + 1}</Text>
                </View>
                <Body style={{ flex: 1, paddingTop: 2 }}>{s}</Body>
              </Row>
            ))}
          </Card>
        </Section>
        <Spacer h={space.lg} />
      </Screen>
      {changingTax && (
        <TaxYear
          start={taxStart}
          onClose={() => setChangingTax(false)}
          onSave={(taxYearStart) => {
            set({ taxYearStart });
            setChangingTax(false);
            toast(`Tax year starts on ${taxDay(taxYearStart)}`);
          }}
        />
      )}
    </>
  );
}

function TaxYear({ start, onClose, onSave }: { start: string; onClose: () => void; onSave: (start: string) => void }) {
  const [month, setMonth] = useState(Number(start.slice(0, 2)));
  const [day, setDay] = useState(Number(start.slice(3)));
  const chosen = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return (
    <Sheet
      onClose={onClose}
      title="When does your tax year start?"
      note="6 April for most yards. If you’re a limited company, use the start of your financial year."
      footer={<Button label="Save" onPress={() => onSave(chosen)} />}
    >
      <Select
        label="Month"
        options={MONTHS}
        value={MONTHS[month - 1]}
        onChange={(v) => {
          const m = MONTHS.indexOf(v) + 1;
          setMonth(m);
          setDay(Math.min(day, monthDays(m)));
        }}
      />
      <FieldLabel>Day</FieldLabel>
      <Row>
        <Stepper label="Day" value={day} onChange={setDay} min={1} max={monthDays(month)} />
        {chosen !== UK_TAX_YEAR && (
          <LinkText
            label="Back to 6 April"
            onPress={() => {
              setMonth(4);
              setDay(6);
            }}
          />
        )}
      </Row>
    </Sheet>
  );
}

export default only(['yard'], Accounts, 'billing');
