import { Platform } from 'react-native';

import { toast } from '@/components/Toast';
import { colors } from '@/theme';

import { shownLines } from './billing';
import type { DB, Invoice } from './types';
import { formatDate, invoiceOutstanding, invoicePaid, invoiceTotal, money, personName } from './util';

/** In a web browser an invoice opens as a page of its own, ready to print or save as a PDF. */
export const canPrint = Platform.OS === 'web';

const safe = (s: string | undefined) =>
  (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const paragraphs = (s: string) => safe(s).replace(/\n/g, '<br>');

/** The invoice on a sheet of A4: the yard's name (and logo) at the top, the lines, the total and how to pay. */
function page(db: DB, inv: Invoice, logo: string | undefined): string {
  const pay = db.yard.payment ?? {};
  const owner = db.users.find((u) => u.id === inv.ownerId);
  const total = invoiceTotal(inv);
  const paid = invoicePaid(db, inv);
  const left = invoiceOutstanding(db, inv);
  const date = (d: string) => formatDate(d, { year: true, weekday: false });
  const row = (label: string, value: string | undefined) =>
    value ? `<tr><th scope="row">${label}</th><td>${safe(value)}</td></tr>` : '';
  const lines = shownLines(inv)
    .map(
      (l) =>
        `<tr><td>${safe(l.description)}</td><td class="n">${l.qty}</td><td class="n each">${money(l.unitPrice)}</td><td class="n">${money(l.qty * l.unitPrice)}</td></tr>`,
    )
    .join('');
  // The app's own fonts, which are only in the page's style sheet, not in the words of its <style>.
  const loaded = document.getElementById('expo-generated-fonts') as HTMLStyleElement | null;
  const fonts = Array.from(loaded?.sheet?.cssRules ?? [], (rule) => rule.cssText).join('\n');
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(`${db.yard.name} invoice ${inv.number}`)}</title>
<style>
${fonts}
* { box-sizing: border-box; }
body { margin: 0; background: #efe4d4; color: ${colors.ink}; font: 14px/1.5 Montserrat_400Regular, system-ui, sans-serif; }
b, th, .strong { font-family: Montserrat_600SemiBold, system-ui, sans-serif; font-weight: 600; }
h1 { margin: 0; font: 500 24px/1.3 HoofHomeSerif_500Medium, Georgia, serif; color: ${colors.forest}; }
.bar { position: sticky; top: 0; display: flex; gap: 12px; justify-content: center; padding: 14px; background: ${colors.forest}; }
.bar button { font: 600 15px Montserrat_600SemiBold, system-ui, sans-serif; border: 0; border-radius: 4px; padding: 12px 22px; background: #f5e7d6; color: #1f2a22; cursor: pointer; }
.bar .quiet { background: transparent; color: #f5e7d6; }
main { max-width: 760px; margin: 24px auto; background: #fff; padding: 44px 48px; border-radius: 6px; }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-bottom: 30px; padding-bottom: 22px; border-bottom: 1px solid ${colors.brass}; }
.yard { display: flex; gap: 14px; align-items: center; }
.yard img { width: 60px; height: 60px; object-fit: contain; }
.yard .strong { font: 500 24px/1.3 HoofHomeSerif_500Medium, Georgia, serif; color: ${colors.forest}; }
.soft { color: ${colors.muted}; }
.right { text-align: right; }
.meta { display: flex; justify-content: space-between; gap: 32px; flex-wrap: wrap; margin-bottom: 30px; }
.meta table { border-collapse: collapse; }
.meta th, .pay th { text-align: left; padding: 3px 22px 3px 0; color: ${colors.muted}; font-family: Montserrat_400Regular, system-ui, sans-serif; font-weight: 400; }
.meta td, .pay td { padding: 3px 0; }
.lines { width: 100%; border-collapse: collapse; }
.lines thead th { text-align: left; padding: 9px 10px 9px 0; border-bottom: 1.5px solid ${colors.ink}; }
.lines td { padding: 11px 10px 11px 0; border-bottom: 1px solid #e4dacb; vertical-align: top; }
.lines .n { text-align: right; white-space: nowrap; font-variant-numeric: lining-nums tabular-nums; padding-right: 0; padding-left: 14px; }
.sums { margin: 14px 0 0 auto; border-collapse: collapse; font-variant-numeric: lining-nums tabular-nums; }
.sums td { padding: 5px 0 5px 34px; text-align: right; }
.sums .big td { font: 600 18px Montserrat_600SemiBold, system-ui, sans-serif; }
.note { margin-top: 28px; padding: 14px 16px; background: #f8f1e7; border-radius: 8px; }
.pay { margin-top: 30px; padding-top: 20px; border-top: 1px solid #e4dacb; }
.pay h2 { margin: 0 0 8px; font: 600 15px Montserrat_600SemiBold, system-ui, sans-serif; }
@media (max-width: 600px) {
  main { margin: 0; padding: 28px 20px; border-radius: 0; }
  header, .meta { flex-direction: column; align-items: flex-start; gap: 18px; }
  .right { text-align: left; }
  .lines .each { display: none; }
}
@media print {
  @page { size: A4; margin: 16mm; }
  body, .note { background: #fff; }
  .note { border: 1px solid #e4dacb; }
  .bar { display: none; }
  main { margin: 0; padding: 0; max-width: none; }
}
</style>
</head>
<body>
<div class="bar"><button onclick="window.print()">Print or save as a PDF</button><button class="quiet" onclick="window.close()">Close</button></div>
<main>
<header>
<div class="yard">${logo ? `<img src="${safe(logo)}" alt="">` : ''}<div><div class="strong">${safe(db.yard.name)}</div><div class="soft">${paragraphs(db.yard.address)}</div></div></div>
<div class="right"><h1>Invoice</h1><div class="soft">${safe(inv.number)}${inv.status === 'Draft' ? ' · draft' : left <= 0.005 ? ' · paid' : ''}</div></div>
</header>
<div class="meta">
<div><div class="soft">To</div><div class="strong">${safe(personName(db, inv.ownerId))}</div>${owner?.email ? `<div>${safe(owner.email)}</div>` : ''}</div>
<table>${row('Date', date(inv.issued))}${row('To be paid by', date(inv.due))}</table>
</div>
<table class="lines">
<thead><tr><th>What it’s for</th><th class="n">Qty</th><th class="n each">Each</th><th class="n">Amount</th></tr></thead>
<tbody>${lines}</tbody>
</table>
<table class="sums">
${paid > 0.005 ? `<tr><td>Total</td><td>${money(total)}</td></tr><tr><td>Paid</td><td>${money(-paid)}</td></tr>` : ''}
<tr class="big"><td>${paid > 0.005 ? 'Left to pay' : 'Total'}</td><td>${money(paid > 0.005 ? left : total)}</td></tr>
</table>
${inv.note ? `<div class="note">${paragraphs(inv.note)}</div>` : ''}
${
  left > 0.005 && pay.sortCode && pay.accountNumber
    ? `<div class="pay"><h2>How to pay</h2><table>${row('Account name', pay.accountName)}${row('Sort code', pay.sortCode)}${row('Account number', pay.accountNumber)}${row('Reference', inv.number)}</table></div>`
    : ''
}
</main>
</body>
</html>`;
}

/** Opens the invoice in a new tab and brings up the print box, which can also save it as a PDF. */
export function printInvoice(db: DB, inv: Invoice, logo?: string) {
  const tab = window.open('', '_blank');
  if (!tab) return toast('Your browser stopped the new page. Allow pop-ups and try again', { icon: 'info' });
  tab.document.write(page(db, inv, logo));
  tab.document.close();
  // Once the logo and fonts are in, or they'd be missing from the print.
  tab.addEventListener('load', () => tab.document.fonts.ready.then(() => tab.print()));
}
