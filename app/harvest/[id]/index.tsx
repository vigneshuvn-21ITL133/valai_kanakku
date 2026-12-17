import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatKg, formatRupees } from '@/calculations/decimal';
import { isSettlementStale } from '@/calculations/settlement';
import { KV, SectionCard, StatusChip } from '@/components/Display';
import { EmptyState, useConfirm } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { completeHarvest, reopenHarvest } from '@/features/harvest';
import {
  activeSettlement,
  byId,
  isHarvestLocked,
  liveSnapshot,
  varietyName,
} from '@/features/queries';
import { useCan, useData, useLang, useRun } from '@/hooks/useApp';
import { formatDate } from '@/utils/dates';

export default function HarvestHub() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  const lang = useLang();
  const run = useRun();
  const confirm = useConfirm();
  const canClose = useCan('closeHarvest');
  const canEdit = useCan('editHarvestTerms');

  const harvest = byId(data.harvests, id);
  const live = useMemo(() => (harvest ? liveSnapshot(data, harvest) : undefined), [data, harvest]);

  if (!harvest || !live) {
    return (
      <Screen title={t('nav.harvest')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const farm = byId(data.farms, harvest.farmId);
  const settlement = activeSettlement(data, harvest.id);
  const locked = isHarvestLocked(data, harvest.id);
  const stale = settlement ? isSettlementStale(live, settlement.snapshot) : false;

  const finish = async () => {
    const ok = await confirm({ title: t('harvest.completeTitle'), message: t('harvest.completeMessage'), confirmLabel: t('harvest.complete') });
    if (ok) await run(() => completeHarvest(harvest.id));
  };
  const reopen = async () => {
    const ok = await confirm({ title: t('harvest.reopenTitle'), message: t('harvest.reopenMessage') });
    if (ok) await run(() => reopenHarvest(harvest.id));
  };

  return (
    <Screen title={harvest.code}>
      <SectionCard title={farm?.name ?? '—'} right={<StatusChip label={t(`harvestStatus.${harvest.status}`)} tone={harvest.status === 'SETTLED' ? 'success' : harvest.status === 'OPEN' ? 'warning' : 'neutral'} />}>
        <KV label={t('harvest.farmOwner')} value={farm?.ownerName ?? '—'} />
        <KV label={t('harvest.date')} value={formatDate(harvest.date)} />
        <KV label={t('harvest.variety')} value={varietyName(byId(data.varieties, harvest.varietyId), lang)} />
        <KV label={t('harvest.broker')} value={byId(data.brokers, harvest.brokerId)?.name ?? '—'} />
        <KV label={t('harvest.incharge')} value={byId(data.incharges, harvest.inchargeId)?.name ?? '—'} />
        <KV label={t('rate.perKg')} value={formatRupees(harvest.ratePerKg)} />
        <KV label={t('harvest.deductionRule')} value={`${harvest.deduction.name} · ${harvest.deduction.kgPerThaar} KG`} />
        {harvest.cuttingTeam ? <KV label={t('harvest.cuttingTeam')} value={harvest.cuttingTeam} /> : null}
        {harvest.notes ? <KV label={t('common.notes')} value={harvest.notes} /> : null}
      </SectionCard>

      <SectionCard title={t('harvest.liveTotals')}>
        <KV label={t('settlement.totalSlots')} value={String(live.slotCount)} />
        <KV label={t('settlement.totalThaars')} value={String(live.thaarCount)} />
        <KV label={t('settlement.grossWeight')} value={formatKg(live.grossKg)} />
        <KV label={t('settlement.totalDeduction')} value={formatKg(live.deductionKg)} />
        <KV label={t('settlement.netWeight')} value={formatKg(live.netKg)} bold />
        <KV label={t('settlement.bananaValue')} value={formatRupees(live.bananaValue)} />
        <KV label={t('settlement.finalAmount')} value={formatRupees(live.finalAmount)} bold />
      </SectionCard>

      {settlement ? (
        <SectionCard title={t('settlement.title')} right={<StatusChip label={t(`status.${settlement.status}`)} tone={settlement.status === 'APPROVED' ? 'success' : settlement.status === 'DISPUTED' ? 'danger' : 'warning'} />}>
          <KV label={t('settlement.revision')} value={String(settlement.revision)} />
          <KV label={t('settlement.finalAmount')} value={formatRupees(settlement.snapshot.finalAmount)} />
          {stale ? <Text style={{ color: '#B3261E' }}>{t('settlement.stale')}</Text> : null}
        </SectionCard>
      ) : null}

      <List.Item title={t('harvest.weighing')} description={t('harvest.weighingHint')} left={(p) => <List.Icon {...p} icon="scale" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => router.push(`/slots/${harvest.id}`)} />
      <List.Item title={t('expense.title')} left={(p) => <List.Icon {...p} icon="cash-minus" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => router.push(`/expenses/${harvest.id}`)} />
      <List.Item title={t('commission.title')} left={(p) => <List.Icon {...p} icon="percent" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => router.push(`/commissions/${harvest.id}`)} />
      <List.Item title={t('settlement.title')} left={(p) => <List.Icon {...p} icon="calculator-variant" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => router.push(`/settlements/${harvest.id}`)} />
      {canEdit && !locked ? (
        <List.Item title={t('harvest.editTerms')} left={(p) => <List.Icon {...p} icon="pencil" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => router.push(`/harvest/${harvest.id}/edit`)} />
      ) : null}

      {canClose && !locked && harvest.status === 'OPEN' ? (
        <Button mode="contained" icon="check-all" onPress={finish}>
          {t('harvest.complete')}
        </Button>
      ) : null}
      {canClose && !locked && harvest.status === 'COMPLETED' ? (
        <Button mode="outlined" icon="lock-open-variant" onPress={reopen}>
          {t('harvest.reopen')}
        </Button>
      ) : null}
    </Screen>
  );
}
