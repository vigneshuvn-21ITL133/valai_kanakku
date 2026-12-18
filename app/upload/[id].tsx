import { useLocalSearchParams } from 'expo-router';
import { Image } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatKg, formatRupees } from '@/calculations/decimal';
import { KV, SectionCard } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { byId } from '@/features/queries';
import { useData } from '@/hooks/useApp';
import { sheetPhotoExists, sheetPhotoUri } from '@/services/sheets/sheetPhotos';
import { formatDate, formatDateTime } from '@/utils/dates';

export default function UploadedSheetDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  const s = byId(data.uploadedSheets, id);
  if (!s) {
    return (
      <Screen title={t('upload.history')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }
  const r = s.result;
  const hasPhoto = sheetPhotoExists(s.photoFile);
  return (
    <Screen title={`${s.landName}`}>
      <SectionCard title={t('upload.photo')}>
        {hasPhoto ? (
          <Image source={{ uri: sheetPhotoUri(s.photoFile) }} style={{ width: '100%', height: 320 }} resizeMode="contain" />
        ) : (
          <Text>{t('upload.photoMissing')}</Text>
        )}
      </SectionCard>
      <SectionCard title={t('upload.details')}>
        <KV label={t('upload.landName')} value={s.landName} />
        <KV label={t('upload.landOwner')} value={s.landOwner} />
        <KV label={t('common.date')} value={`${formatDate(s.date)} ${s.time}`} />
        {s.brokerName ? <KV label={t('upload.brokerName')} value={s.brokerName} /> : null}
        {s.vehicleNo ? <KV label={t('upload.vehicleNo')} value={s.vehicleNo} /> : null}
        <KV label={t('upload.savedOn')} value={formatDateTime(s.createdAt)} />
      </SectionCard>
      <SectionCard title={t('upload.rows')}>
        {s.rows.map((row, i) => (
          <KV
            key={row.id}
            label={`${i + 1}. ${t('upload.count')} ${row.count} · ${t('upload.thaarCount')} ${row.thaarCount}`}
            value={`${formatKg(row.weightKg)} (${row.quality === 'FIRST' ? t('upload.first') : t('upload.second')})`}
          />
        ))}
      </SectionCard>
      <SectionCard title={t('upload.calculation')}>
        <KV label={t('upload.totalCount')} value={r.totalCount} />
        <KV label={t('upload.totalThaarCount')} value={r.totalThaarCount} />
        <KV label={t('upload.grossWeight')} value={formatKg(r.grossKg)} />
        <KV label={t('upload.firstWeight')} value={formatKg(r.firstKg)} />
        <KV label={t('upload.secondWeight')} value={`${formatKg(r.secondKg)} → ${formatKg(r.secondCountedKg)}`} />
        <KV label={t('upload.adjustedGross')} value={formatKg(r.adjustedGrossKg)} />
        <KV label={t('upload.deduction')} value={`${r.totalCount} × ${s.deductionPerCount} = ${formatKg(r.deductionKg)}`} />
        <KV label={t('rate.perKg')} value={formatRupees(s.ratePerKg)} />
        <KV label={t('upload.finalWeight')} value={formatKg(r.finalKg)} bold />
        <KV label={t('upload.finalPrice')} value={formatRupees(r.finalPrice)} bold />
      </SectionCard>
    </Screen>
  );
}
