import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { isSettlementStale } from '@/calculations/settlement';
import { KV, SectionCard, StatusChip } from '@/components/Display';
import { EmptyState, useConfirm } from '@/components/Feedback';
import { DecimalField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { SettlementView } from '@/components/SettlementView';
import { generateSettlement } from '@/features/finance';
import { activeSettlement, byId, liveSnapshot, settlementsOf } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import { formatDateTime } from '@/utils/dates';

export default function Settlements() {
  const { t } = useTranslation();
  const { harvestId } = useLocalSearchParams<{ harvestId: string }>();
  const data = useData();
  const run = useRun();
  const confirm = useConfirm();
  const canGenerate = useCan('generateSettlement');
  const [credits, setCredits] = useState('');

  const harvest = byId(data.harvests, harvestId);
  const live = useMemo(() => (harvest ? liveSnapshot(data, harvest) : undefined), [data, harvest]);

  if (!harvest || !live) {
    return (
      <Screen title={t('settlement.title')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const current = activeSettlement(data, harvest.id);
  const history = settlementsOf(data, harvest.id);
  const approved = current?.status === 'APPROVED';
  const stale = current ? isSettlementStale(live, current.snapshot) : false;
  const shown = current?.snapshot ?? live;

  const generate = async () => {
    if (current) {
      const ok = await confirm({
        title: t('settlement.reviseTitle'),
        message: t('settlement.reviseMessage'),
        confirmLabel: t('settlement.revise'),
      });
      if (!ok) return;
    }
    const created = await run(() => generateSettlement(harvest.id, credits.trim() === '' ? (current?.snapshot.farmerCredits ?? '0') : credits));
    if (created) {
      setCredits('');
      router.push(`/confirmations/${created.id}`);
    }
  };

  return (
    <Screen
      title={`${harvest.code} · ${t('settlement.title')}`}
      footer={
        canGenerate && !approved ? (
          <Button mode="contained" icon="calculator-variant" onPress={generate}>
            {current ? t('settlement.revise') : t('settlement.generate')}
          </Button>
        ) : undefined
      }
    >
      {current ? (
        <SectionCard
          title={`${t('settlement.revision')} ${current.revision}`}
          right={<StatusChip label={t(`status.${current.status}`)} tone={current.status === 'APPROVED' ? 'success' : current.status === 'DISPUTED' ? 'danger' : 'warning'} />}
        >
          <KV label={t('settlement.finalAmount')} value={formatRupees(current.snapshot.finalAmount)} bold />
          {stale ? <Text style={{ color: '#B3261E' }}>{t('settlement.stale')}</Text> : null}
          <Button mode="outlined" icon="check-decagram" onPress={() => router.push(`/confirmations/${current.id}`)}>
            {t('confirmation.title')}
          </Button>
          {approved ? (
            <>
              <Button mode="outlined" icon="file-pdf-box" onPress={() => router.push(`/invoices/${current.id}`)}>
                {t('invoice.title')}
              </Button>
              <Button mode="outlined" icon="cash-check" onPress={() => router.push(`/payments/${current.id}`)}>
                {t('payment.title')}
              </Button>
            </>
          ) : null}
        </SectionCard>
      ) : (
        <Text variant="bodyMedium">{t('settlement.previewHint')}</Text>
      )}

      {canGenerate && !approved ? (
        <DecimalField
          label={`${t('settlement.credits')} (₹)`}
          value={credits}
          onChangeText={setCredits}
          placeholder={current ? current.snapshot.farmerCredits : '0'}
        />
      ) : null}

      <SettlementView snapshot={shown} />

      {history.length > 1 ? (
        <SectionCard title={t('settlement.history')}>
          {history.map((s) => (
            <List.Item
              key={s.id}
              title={`${t('settlement.revision')} ${s.revision} · ${formatRupees(s.snapshot.finalAmount)}`}
              description={`${formatDateTime(s.createdAt)} · ${t(`status.${s.status}`)}`}
              onPress={() => router.push(`/confirmations/${s.id}`)}
            />
          ))}
        </SectionCard>
      ) : null}
    </Screen>
  );
}
