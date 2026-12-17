import * as Print from 'expo-print';
import { copyInto, invoicesDir, shareFile } from '@/services/export/files';
import { activityLogger } from '@/services/logger/activityLogger';
import { paymentSummaryFor, byId, confirmationsOf } from '@/features/queries';
import { commit, getData, requireActor } from '@/features/context';
import type { Invoice, InvoiceLanguage } from '@/types';
import { AppError } from '@/utils/errors';
import { nextInvoiceNumber } from '@/utils/codes';
import { newId, nowISO } from '@/utils/id';
import { buildInvoiceHtml } from './invoiceHtml';

/**
 * Create a PDF invoice from an APPROVED settlement. Every generation is a new
 * invoice record, so earlier versions and languages stay in the history.
 */
export async function generateInvoice(
  settlementId: string,
  language: InvoiceLanguage,
): Promise<Invoice> {
  const actor = requireActor();
  const data = getData();
  const settlement = byId(data.settlements, settlementId);
  if (!settlement) throw new AppError('err.notFound');
  if (settlement.status !== 'APPROVED') throw new AppError('err.notApproved');

  const previous = data.invoices
    .filter((i) => i.settlementId === settlementId)
    .sort((a, b) => a.revision - b.revision);
  const revision = (previous[previous.length - 1]?.revision ?? 0) + 1;
  const year = Number(nowISO().slice(0, 4));
  const number = nextInvoiceNumber(
    year,
    data.invoices.map((i) => i.number),
    revision,
    previous[0] ? previous[0].number.replace(/-R\d+$/, '') : undefined,
  );

  const generatedAt = nowISO();
  const html = buildInvoiceHtml({
    number,
    revision,
    language,
    settlement,
    confirmations: confirmationsOf(data, settlementId),
    payment: paymentSummaryFor(data, settlement),
    generatedAt,
  });

  const printed = await Print.printToFileAsync({ html });
  const fileName = `${number}-${language}.pdf`;
  const fileUri = copyInto(invoicesDir(), fileName, printed.uri);

  const invoice: Invoice = {
    id: newId(),
    number,
    settlementId,
    harvestId: settlement.harvestId,
    revision,
    language,
    fileUri,
    createdBy: actor.id,
    createdAt: generatedAt,
  };
  await commit({ invoices: [...data.invoices, invoice] });
  await activityLogger.log({
    action: 'INVOICE_GENERATED',
    module: 'INVOICE',
    description: `Invoice ${number} (${language}) generated for ${settlement.parties.harvestCode}`,
    entityId: invoice.id,
  });
  return invoice;
}

/** Open the share sheet (WhatsApp, Drive, etc. appear when installed). */
export async function shareInvoice(invoice: Invoice): Promise<void> {
  if (!invoice.fileUri) throw new AppError('err.fileMissing');
  await shareFile(invoice.fileUri, 'application/pdf', invoice.number);
}

/** Send the system print dialog for an invoice file. */
export async function printInvoice(invoice: Invoice): Promise<void> {
  if (!invoice.fileUri) throw new AppError('err.fileMissing');
  await Print.printAsync({ uri: invoice.fileUri });
}
