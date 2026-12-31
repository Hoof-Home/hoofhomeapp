import { Platform, Share } from 'react-native';

import { daysInMonth, shownLines } from './billing';
import type { DB, Invoice } from './types';
import { invoiceOutstanding, invoicePaid, invoiceTotal, personName } from './util';

/** Which accounting package the yard owner is sending to. */
export const ACCOUNT_FORMATS = ['Xero', 'QuickBooks', 'Spreadsheet'] as const;
export type AccountFormat = (typeof ACCOUNT_FORMATS)[number];

/** The yard's accounting settings: the sales account invoices go to, and whether prices include VAT. */
export type AccountSettings = {
  salesAccount: string;
  item: string;
  vat: boolean;
  taxYearStart?: string;
  /** The package picked last time. */
  format?: AccountFormat;
};
export const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = { salesAccount: '200', item: 'Livery', vat: false };

/** YYYY-MM-DD to DD/MM/YYYY, the UK date both Xero and QuickBooks read. */
export function ukDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const amount = (n: number) => n.toFixed(2);

/** The last day of a month: "2026-02" gives 2026-02-28. */
export const monthEnd = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;

/** The yard's name as the start of a file's name: "willowbrook-farm". */
export const fileName = (db: DB) =>
  db.yard.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'yard';

/** Sent invoices issued between `from` and `to` (inclusive), oldest first. Drafts never go to the accounts. */
export function invoicesBetween(db: DB, from: string, to: string): Invoice[] {
  return db.invoices
    .filter((i) => i.status === 'Sent' && i.issued >= from && i.issued <= to)
    .sort((a, b) => (a.issued === b.issued ? a.number.localeCompare(b.number) : a.issued < b.issued ? -1 : 1));
}

const email = (db: DB, id: string) => db.users.find((u) => u.id === id)?.email ?? '';

/** One row per invoice line, in Xero's sales invoice import layout. */
export function xeroRows(db: DB, invoices: Invoice[], s: AccountSettings): string[][] {
  const head = [
    '*ContactName',
    'EmailAddress',
    '*InvoiceNumber',
    'Reference',
    '*InvoiceDate',
    '*DueDate',
    '*Description',
    '*Quantity',
    '*UnitAmount',
    '*AccountCode',
    '*TaxType',
    'Currency',
  ];
  const rows = invoices.flatMap((inv) =>
    shownLines(inv).map((l) => [
      personName(db, inv.ownerId),
      email(db, inv.ownerId),
      inv.number,
      inv.period ? `Livery ${inv.period}` : '',
      ukDate(inv.issued),
      ukDate(inv.due),
      l.description,
      String(l.qty),
      amount(l.unitPrice),
      s.salesAccount,
      s.vat ? '20% (VAT on Income)' : 'No VAT',
      'GBP',
    ]),
  );
  return [head, ...rows];
}

/** One row per invoice line, in QuickBooks Online's invoice import layout. */
export function quickbooksRows(db: DB, invoices: Invoice[], s: AccountSettings): string[][] {
  const head = [
    'InvoiceNo',
    'Customer',
    'InvoiceDate',
    'DueDate',
    'Memo',
    'Item(Product/Service)',
    'ItemDescription',
    'ItemQuantity',
    'ItemRate',
    'ItemAmount',
    'ItemTaxCode',
  ];
  const rows = invoices.flatMap((inv) =>
    shownLines(inv).map((l) => [
      inv.number,
      personName(db, inv.ownerId),
      ukDate(inv.issued),
      ukDate(inv.due),
      inv.note ?? '',
      s.item,
      l.description,
      String(l.qty),
      amount(l.unitPrice),
      amount(l.qty * l.unitPrice),
      s.vat ? '20.0% S' : 'No VAT',
    ]),
  );
  return [head, ...rows];
}

/** One row per invoice, for any other package, a spreadsheet or the accountant. */
export function summaryRows(db: DB, invoices: Invoice[]): string[][] {
  const head = ['Invoice number', 'Customer', 'Email', 'Invoice date', 'Due date', 'Total', 'Paid', 'Outstanding', 'Lines'];
  const rows = invoices.map((inv) => [
    inv.number,
    personName(db, inv.ownerId),
    email(db, inv.ownerId),
    ukDate(inv.issued),
    ukDate(inv.due),
    amount(invoiceTotal(inv)),
    amount(invoicePaid(db, inv)),
    amount(invoiceOutstanding(db, inv)),
    shownLines(inv)
      .map((l) => `${l.qty} × ${l.description} @ ${amount(l.unitPrice)}`)
      .join('; '),
  ]);
  return [head, ...rows];
}

/** Payments received between the dates, for matching against the bank. */
export function paymentRows(db: DB, from: string, to: string): string[][] {
  const head = ['Date', 'Customer', 'Invoice number', 'Amount', 'Method'];
  const rows = db.payments
    .filter((p) => p.date >= from && p.date <= to)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((p) => [
      ukDate(p.date),
      personName(db, p.ownerId),
      db.invoices.find((i) => i.id === p.invoiceId)?.number ?? '',
      amount(p.amount),
      p.method,
    ]);
  return [head, ...rows];
}

export function toCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\n\r]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Saves the file on the web; shares it on a phone. */
export async function saveCsv(name: string, rows: string[][]) {
  const csv = toCsv(rows);
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    // A byte-order mark so Excel reads the £ and × correctly.
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    a.click();
  } else {
    await Share.share({ title: name, message: csv });
  }
}
