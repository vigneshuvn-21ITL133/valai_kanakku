import { formatKg, formatRupees } from '@/calculations/decimal';
import type { PaymentSummary } from '@/calculations/payment';
import en from '@/localization/en.json';
import ta from '@/localization/ta.json';
import type { Confirmation, InvoiceLanguage, Settlement } from '@/types';
import { formatDate, formatDateTime } from '@/utils/dates';
import { escapeHtml as h } from '@/utils/html';

export interface InvoiceData {
  number: string;
  revision: number;
  language: InvoiceLanguage;
  settlement: Settlement;
  confirmations: Confirmation[];
  payment: PaymentSummary;
  generatedAt: string;
}

type Dict = Record<string, unknown>;

function lookup(dict: Dict, path: string): string | undefined {
  let cur: unknown = dict;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Dict)[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

/** Label in the invoice language; bilingual invoices show `English / தமிழ்`. */
export function invoiceLabel(language: InvoiceLanguage, key: string): string {
  const e = lookup(en as Dict, key) ?? key;
  const t = lookup(ta as Dict, key) ?? e;
  if (language === 'en') return e;
  if (language === 'ta') return t;
  return e === t ? e : `${e} / ${t}`;
}

const CSS = `
  body { font-family: sans-serif; color: #1b1b1b; font-size: 12px; margin: 24px; }
  h1 { font-size: 22px; margin: 0; color: #2e7d32; }
  h2 { font-size: 14px; margin: 18px 0 6px; color: #2e7d32; border-bottom: 1px solid #c8e6c9; padding-bottom: 3px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; }
  .meta { text-align: right; font-size: 11px; color: #444; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th, td { border: 1px solid #d6d6d6; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f1f8e9; font-weight: 600; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  tr.total td { font-weight: 700; background: #fffde7; }
  tr.final td { font-weight: 700; font-size: 14px; background: #e8f5e9; }
  .note { margin-top: 14px; font-size: 10.5px; color: #555; }
`;

export function buildInvoiceHtml(d: InvoiceData): string {
  const L = (key: string) => h(invoiceLabel(d.language, key));
  const s = d.settlement;
  const p = s.parties;
  const n = s.snapshot;

  const variety =
    d.language === 'en'
      ? p.varietyEn
      : d.language === 'ta'
        ? (p.varietyTa ?? p.varietyEn)
        : p.varietyTa && p.varietyTa !== p.varietyEn
          ? `${p.varietyEn} / ${p.varietyTa}`
          : p.varietyEn;

  const info = (label: string, value: string) =>
    `<tr><th>${L(label)}</th><td>${h(value)}</td></tr>`;

  const slotRows = n.slots
    .map(
      (slot) => `<tr>
        <td>${h(slot.slotNo)}</td>
        <td>${slot.thaars.map((t) => `${h(t.thaarNo)}: ${h(t.weightKg)}`).join(' &nbsp; ')}</td>
        <td class="num">${h(formatKg(slot.grossKg))}</td>
        <td class="num">${h(formatKg(slot.deductionKg))}</td>
        <td class="num">${h(formatKg(slot.netKg))}</td>
      </tr>`,
    )
    .join('');

  const calc = (label: string, value: string, cls = '') =>
    `<tr class="${cls}"><td>${label}</td><td class="num">${h(value)}</td></tr>`;

  const expenseRows =
    n.expenses.length === 0
      ? ''
      : `<h2>${L('invoice.expenses')}</h2>
        <table>
          <tr>
            <th>${L('invoice.category')}</th><th>${L('invoice.paidTo')}</th>
            <th>${L('invoice.allocation')}</th><th class="num">${L('invoice.amount')}</th>
          </tr>
          ${n.expenses
            .map(
              (e) => `<tr>
                <td>${h(invoiceLabel(d.language, `expenseCategory.${e.category}`))}</td>
                <td>${h(e.paidTo)}</td>
                <td>${h(invoiceLabel(d.language, `allocation.${e.allocation}`))}</td>
                <td class="num">${h(formatRupees(e.amount))}</td>
              </tr>`,
            )
            .join('')}
          <tr class="total"><td colspan="3">${L('invoice.totalExpenses')}</td>
            <td class="num">${h(formatRupees(n.expenseTotal))}</td></tr>
        </table>`;

  const confirmRows = d.confirmations
    .filter((c) => c.settlementId === s.id && c.decision === 'CONFIRMED')
    .map(
      (c) => `<tr>
        <td>${h(invoiceLabel(d.language, `party.${c.party}`))}</td>
        <td>${h(c.userName)}</td>
        <td>${h(formatDateTime(c.at))}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${CSS}</style></head>
<body>
  <div class="head">
    <div>
      <h1>🍌 VazhaiKanakku</h1>
      <div>${L('invoice.title')}</div>
    </div>
    <div class="meta">
      <div><b>${L('invoice.number')}:</b> ${h(d.number)}</div>
      <div><b>${L('invoice.revision')}:</b> ${h(d.revision)}</div>
      <div><b>${L('invoice.date')}:</b> ${h(formatDate(d.generatedAt.slice(0, 10)))}</div>
    </div>
  </div>

  <h2>${L('invoice.details')}</h2>
  <table>
    ${info('invoice.harvestId', p.harvestCode)}
    ${info('invoice.harvestDate', formatDate(p.harvestDate))}
    ${info('invoice.farm', p.farmName)}
    ${info('invoice.owner', p.ownerName + (p.ownerPhone ? ` (${p.ownerPhone})` : ''))}
    ${p.village ? info('invoice.village', p.village) : ''}
    ${info('invoice.variety', variety)}
    ${info('invoice.broker', p.brokerName)}
    ${info('invoice.incharge', p.inchargeName)}
  </table>

  <h2>${L('invoice.weighing')}</h2>
  <table>
    <tr>
      <th>${L('invoice.slot')}</th><th>${L('invoice.thaarWeights')}</th>
      <th class="num">${L('invoice.gross')}</th><th class="num">${L('invoice.deduction')}</th>
      <th class="num">${L('invoice.net')}</th>
    </tr>
    ${slotRows}
  </table>

  <h2>${L('invoice.settlement')}</h2>
  <table>
    ${calc(L('invoice.totalSlots'), String(n.slotCount))}
    ${calc(L('invoice.totalThaars'), String(n.thaarCount))}
    ${calc(L('invoice.grossWeight'), formatKg(n.grossKg))}
    ${calc(`${L('invoice.deductionPerThaar')} (${h(formatKg(n.kgPerThaar))} × ${h(n.thaarCount)})`, formatKg(n.slotDeductionKg))}
    ${n.manualAdjustmentKg !== '0' ? calc(L('invoice.manualAdjustment'), formatKg(n.manualAdjustmentKg)) : ''}
    ${calc(L('invoice.totalDeduction'), formatKg(n.deductionKg))}
    ${calc(L('invoice.netWeight'), formatKg(n.netKg), 'total')}
    ${calc(L('invoice.ratePerKg'), formatRupees(n.ratePerKg))}
    ${calc(L('invoice.bananaValue'), formatRupees(n.bananaValue), 'total')}
    ${calc(L('invoice.brokerCommission'), `- ${formatRupees(n.brokerCommission)}`)}
    ${calc(L('invoice.inchargeCommission'), `- ${formatRupees(n.inchargeCommission)}`)}
    ${calc(L('invoice.farmerExpenses'), `- ${formatRupees(n.farmerExpenses)}`)}
    ${n.farmerCredits !== '0.00' ? calc(L('invoice.credits'), `+ ${formatRupees(n.farmerCredits)}`) : ''}
    ${calc(L('invoice.finalAmount'), formatRupees(n.finalAmount), 'final')}
  </table>

  ${expenseRows}

  <h2>${L('invoice.payment')}</h2>
  <table>
    ${calc(L('invoice.paymentStatus'), invoiceLabel(d.language, `payStatus.${d.payment.status}`))}
    ${calc(L('invoice.paid'), formatRupees(d.payment.paid))}
    ${calc(L('invoice.balance'), formatRupees(d.payment.balance))}
  </table>

  ${
    confirmRows
      ? `<h2>${L('invoice.confirmations')}</h2>
         <table><tr><th>${L('invoice.party')}</th><th>${L('invoice.confirmedBy')}</th><th>${L('invoice.confirmedOn')}</th></tr>${confirmRows}</table>`
      : ''
  }
  <div class="note">${L('invoice.digitalNote')}</div>
</body></html>`;
}
