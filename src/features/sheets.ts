import { calculateSheet, isFinalWeightAllowed, isValidTime, validateRow, type SheetRowInput } from '@/calculations/sheet';
import { formatRupees, parseDecimal, D } from '@/calculations/decimal';
import { activityLogger } from '@/services/logger/activityLogger';
import { discardSheetPhoto, storeSheetPhoto, type PickedPhoto } from '@/services/sheets/sheetPhotos';
import { upserted } from '@/stores/dataStore';
import type { SheetDeduction, UploadedSheet } from '@/types';
import { isValidDate } from '@/utils/dates';
import { AppError } from '@/utils/errors';
import { newId, nowISO } from '@/utils/id';
import { commit, getData, optionalText, requireActor, requireText } from './context';

export interface SheetInput {
  photo?: PickedPhoto;
  landName: string;
  landOwner: string;
  date: string;
  time: string;
  brokerName: string;
  vehicleNo: string;
  rows: SheetRowInput[];
  deductionPerCount: SheetDeduction;
  ratePerKg: string;
}

/** Validate, store the photo privately, save the confirmed calculation and log it. */
export async function confirmSheet(input: SheetInput): Promise<UploadedSheet> {
  const actor = requireActor('weigh');
  if (!input.photo) throw new AppError('err.sheetPhotoRequired');
  const landName = requireText(input.landName);
  const landOwner = requireText(input.landOwner);
  if (!isValidDate(input.date)) throw new AppError('err.dateInvalid');
  if (!isValidTime(input.time)) throw new AppError('err.timeInvalid');
  const rate = parseDecimal(input.ratePerKg, { maxDecimals: 2 });
  if (rate === null || D(rate).lte(0)) throw new AppError('err.rateInvalid');
  if (input.rows.length === 0) throw new AppError('err.sheetNoRows');
  for (const row of input.rows) {
    if (validateRow(row).length > 0) throw new AppError('err.sheetRowInvalid');
  }

  const id = newId();
  const result = calculateSheet(input.rows, input.deductionPerCount, rate);
  if (!isFinalWeightAllowed(result.finalKg)) throw new AppError('err.negativeFinalWeight');
  const photoFile = storeSheetPhoto(id, input.photo);
  const sheet: UploadedSheet = {
    id,
    photoFile,
    landName,
    landOwner,
    date: input.date,
    time: input.time.trim(),
    brokerName: optionalText(input.brokerName),
    vehicleNo: optionalText(input.vehicleNo),
    rows: input.rows.map((r) => ({
      id: newId(),
      count: r.count.trim(),
      thaarCount: r.thaarCount.trim(),
      weightKg: parseDecimal(r.weightKg) as string,
      quality: r.quality,
    })),
    deductionPerCount: input.deductionPerCount,
    ratePerKg: rate,
    result,
    createdBy: actor.id,
    createdAt: nowISO(),
  };
  try {
    await commit({ uploadedSheets: upserted(getData().uploadedSheets, sheet) });
  } catch (e) {
    discardSheetPhoto(photoFile);
    throw e;
  }
  await activityLogger.log({
    action: 'SHEET_CONFIRMED',
    module: 'SHEET',
    description: `Uploaded sheet confirmed for ${landName} (${landOwner}) on ${sheet.date}`,
    newValue: `${result.finalKg} KG = ${formatRupees(result.finalPrice)}`,
    entityId: sheet.id,
  });
  return sheet;
}
