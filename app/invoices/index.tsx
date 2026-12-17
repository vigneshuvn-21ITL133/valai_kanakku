import { router } from 'expo-router';
import { IconButton, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { Screen } from '@/components/Screen';
import { useData, useRun } from '@/hooks/useApp';
import { shareInvoice } from '@/services/invoice/invoiceService';
import { formatDateTime } from '@/utils/dates';

export default function Invoices() {
  const { t } = useTranslation();
  const data = useData();
  const run = useRun();

  const ready = data.settlements.filter(
    (s) => s.status === 'APPROVED' && !data.invoices.some((i) => i.settlementId === s.id),
  );
  const invoices = [...data.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Screen title={t('more.invoices')}>
      {ready.length > 0 ? (
        <>
          <Text variant="titleMedium">{t('invoice.ready')}</Text>
          {ready.map((s) => (
            <List.Item
              key={s.id}
              title={`${s.parties.harvestCode} · ${formatRupees(s.snapshot.finalAmount)}`}
              description={s.parties.farmName}
              left={(p) => <List.Icon {...p} icon="file-plus-outline" />}
              onPress={() => router.push(`/invoices/${s.id}`)}
            />
          ))}
        </>
      ) : null}

      <Text variant="titleMedium">{t('invoice.history')}</Text>
      {invoices.length === 0 ? <Text>{t('invoice.empty')}</Text> : null}
      {invoices.map((inv) => {
        const settlement = data.settlements.find((s) => s.id === inv.settlementId);
        return (
          <List.Item
            key={inv.id}
            title={`${inv.number} · ${settlement?.parties.harvestCode ?? ''}`}
            description={`${t('invoice.revision')} ${inv.revision} · ${formatDateTime(inv.createdAt)}`}
            left={(p) => <List.Icon {...p} icon="file-pdf-box" />}
            right={() => <IconButton icon="share-variant" onPress={() => run(() => shareInvoice(inv))} />}
            onPress={() => router.push(`/invoices/${inv.settlementId}`)}
          />
        );
      })}
    </Screen>
  );
}
