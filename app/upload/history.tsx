import { router } from 'expo-router';
import { List } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { EmptyState } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { useData } from '@/hooks/useApp';
import { formatDate } from '@/utils/dates';

export default function UploadedSheetHistory() {
  const { t } = useTranslation();
  const data = useData();
  const sheets = [...data.uploadedSheets].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Screen title={t('upload.history')}>
      {sheets.length === 0 ? (
        <EmptyState title={t('upload.empty')} hint={t('upload.emptyHint')} />
      ) : (
        sheets.map((s) => (
          <List.Item
            key={s.id}
            title={`${s.landName} · ${s.landOwner}`}
            description={`${formatDate(s.date)} ${s.time} · ${s.result.finalKg} KG · ${formatRupees(s.result.finalPrice)}`}
            left={(p) => <List.Icon {...p} icon="file-image" />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => router.push(`/upload/${s.id}` as never)}
          />
        ))
      )}
    </Screen>
  );
}
