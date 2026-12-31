import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { calculateSheet, DEDUCTION_OPTIONS, isFinalWeightAllowed, validateRow, type SheetRowInput } from '@/calculations/sheet';
import { formatKg, formatRupees } from '@/calculations/decimal';
import { KV, Row, SectionCard } from '@/components/Display';
import { useConfirm, useToast } from '@/components/Feedback';
import { ChoiceChips, DateField, DecimalField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { confirmSheet } from '@/features/sheets';
import { useCan, useRun } from '@/hooks/useApp';
import { pickSheetPhoto, type PickedPhoto } from '@/services/sheets/sheetPhotos';
import type { SheetDeduction, SheetQuality } from '@/types';
import { todayISO } from '@/utils/dates';

interface DraftRow extends SheetRowInput {
  key: number;
}

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

let nextKey = 1;
const blankRow = (): DraftRow => ({ key: nextKey++, count: '', thaarCount: '', weightKg: '', quality: 'FIRST' });

export default function UploadAndCalculate() {
  const { t } = useTranslation();
  const run = useRun();
  const toast = useToast();
  const confirm = useConfirm();
  const canWeigh = useCan('weigh');

  const [photo, setPhoto] = useState<PickedPhoto | undefined>();
  const [landName, setLandName] = useState('');
  const [landOwner, setLandOwner] = useState('');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTime());
  const [brokerName, setBrokerName] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([blankRow()]);
  const [deduction, setDeduction] = useState<SheetDeduction>('2');
  const [rate, setRate] = useState('');

  const result = useMemo(() => calculateSheet(rows, deduction, rate), [rows, deduction, rate]);

  const negative = !isFinalWeightAllowed(result.finalKg);

  const patchRow = (key: number, patch: Partial<DraftRow>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const choosePhoto = async () => {
    const picked = await run(() => pickSheetPhoto());
    if (picked) setPhoto(picked);
  };

  const review = async () => {
    if (!photo) return void toast(t('err.sheetPhotoRequired'));
    if (rows.some((r) => validateRow(r).length > 0)) return void toast(t('err.sheetRowInvalid'));
    const ok = await confirm({
      title: t('upload.confirmTitle'),
      message: t('upload.confirmMessage', {
        land: landName.trim(),
        weight: formatKg(result.finalKg),
        price: formatRupees(result.finalPrice),
      }),
      confirmLabel: t('upload.confirmSave'),
    });
    if (!ok) return;
    const saved = await run(() =>
      confirmSheet({ photo, landName, landOwner, date, time, brokerName, vehicleNo, rows, deductionPerCount: deduction, ratePerKg: rate }),
    );
    if (saved) {
      toast(t('upload.saved'));
      router.replace(`/upload/${saved.id}` as never);
    }
  };

  if (!canWeigh) {
    return (
      <Screen title={t('upload.title')}>
        <Text>{t('common.noPermission')}</Text>
      </Screen>
    );
  }

  return (
    <Screen title={t('upload.title')}>
      <SectionCard title={t('upload.photo')}>
        {photo ? <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 220, borderRadius: 8 }} resizeMode="contain" /> : null}
        <Button mode="outlined" icon="camera-image" onPress={choosePhoto}>
          {photo ? t('upload.changePhoto') : t('upload.choosePhoto')}
        </Button>
        <Text variant="bodySmall" style={{ opacity: 0.7 }}>{t('upload.photoHint')}</Text>
      </SectionCard>

      <SectionCard title={t('upload.details')}>
        <TextField label={t('upload.landName')} value={landName} onChangeText={setLandName} />
        <TextField label={t('upload.landOwner')} value={landOwner} onChangeText={setLandOwner} />
        <DateField label={t('common.date')} value={date} onChangeText={setDate} />
        <TextField label={t('upload.time')} value={time} onChangeText={setTime} placeholder="HH:MM" />
        <TextField label={t('upload.brokerName')} value={brokerName} onChangeText={setBrokerName} />
        <TextField label={t('upload.vehicleNo')} value={vehicleNo} onChangeText={setVehicleNo} />
      </SectionCard>

      <SectionCard title={t('upload.rows')}>
        {rows.map((r, i) => {
          const issues = validateRow(r);
          const touched = r.count !== '' || r.thaarCount !== '' || r.weightKg !== '';
          return (
            <View key={r.key} style={{ gap: 6 }}>
              <Row>
                <Text variant="titleSmall">{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <TextField label={t('upload.count')} value={r.count} keyboardType="number-pad" error={touched && issues.includes('count') ? t('err.sheetWhole') : undefined} onChangeText={(v) => patchRow(r.key, { count: v })} />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField label={t('upload.thaarCount')} value={r.thaarCount} keyboardType="number-pad" error={touched && issues.includes('thaarCount') ? t('err.sheetWhole') : undefined} onChangeText={(v) => patchRow(r.key, { thaarCount: v })} />
                </View>
              </Row>
              <Row>
                <View style={{ flex: 1 }}>
                  <DecimalField label={t('weighing.weightKg')} value={r.weightKg} error={touched && issues.includes('weight') ? t('err.weightInvalid') : undefined} onChangeText={(v) => patchRow(r.key, { weightKg: v })} />
                </View>
                <IconButton icon="delete-outline" disabled={rows.length === 1} onPress={() => setRows((l) => l.filter((x) => x.key !== r.key))} accessibilityLabel={t('common.remove')} />
              </Row>
              <ChoiceChips
                value={r.quality}
                options={[
                  { value: 'FIRST', label: t('upload.first') },
                  { value: 'SECOND', label: t('upload.second') },
                ]}
                onChange={(v) => patchRow(r.key, { quality: v as SheetQuality })}
              />
            </View>
          );
        })}
        <Button mode="outlined" icon="plus" onPress={() => setRows((l) => [...l, blankRow()])}>
          {t('upload.addRow')}
        </Button>
      </SectionCard>

      <SectionCard title={t('upload.deductionRate')}>
        <Text variant="bodyMedium">{t('upload.deductionPerCount')}</Text>
        <ChoiceChips
          value={deduction}
          options={DEDUCTION_OPTIONS.map((d) => ({ value: d, label: `${d} KG` }))}
          onChange={(v) => setDeduction(v as SheetDeduction)}
        />
        <DecimalField label={t('rate.perKg')} value={rate} onChangeText={setRate} />
      </SectionCard>

      <SectionCard title={t('upload.calculation')}>
        <KV label={t('upload.totalCount')} value={result.totalCount} />
        <KV label={t('upload.totalThaarCount')} value={result.totalThaarCount} />
        <KV label={t('upload.grossWeight')} value={formatKg(result.grossKg)} />
        <KV label={t('upload.firstWeight')} value={formatKg(result.firstKg)} />
        <KV label={t('upload.secondWeight')} value={`${formatKg(result.secondKg)} → ${formatKg(result.secondCountedKg)}`} />
        <KV label={t('upload.adjustedGross')} value={formatKg(result.adjustedGrossKg)} />
        <KV label={t('upload.deduction')} value={`${result.totalCount} × ${deduction} = ${formatKg(result.deductionKg)}`} />
        <KV label={t('upload.finalWeight')} value={formatKg(result.finalKg)} bold />
        <KV label={t('upload.finalPrice')} value={formatRupees(result.finalPrice)} bold />
      </SectionCard>

      {negative ? <Text style={{ color: '#B3261E' }}>{t('err.negativeFinalWeight')}</Text> : null}
      <Button mode="contained" icon="check" disabled={negative} onPress={review}>
        {t('upload.review')}
      </Button>
    </Screen>
  );
}
