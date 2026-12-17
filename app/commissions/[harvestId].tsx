import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Button, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { CommissionEditor } from '@/components/CommissionEditor';
import { KV, Row, SectionCard } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { setCommissionStatus } from '@/features/finance';
import { updateHarvestTerms } from '@/features/harvest';
import { byId, commissionsOf, isHarvestLocked, liveSnapshot } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import type { CommissionConfig } from '@/types';

const NONE: CommissionConfig = { method: 'FIXED', value: '0' };

export default function Commissions() {
  const { t } = useTranslation();
  const { harvestId } = useLocalSearchParams<{ harvestId: string }>();
  const run = useRun();
  const data = useData();
  const canEdit = useCan('editHarvestTerms');
  const canPay = useCan('recordPayment');
  const harvest = byId(data.harvests, harvestId);
  const locked = harvest ? isHarvestLocked(data, harvest.id) : true;

  const [broker, setBroker] = useState<CommissionConfig>(NONE);
  const [incharge, setIncharge] = useState<CommissionConfig>(NONE);

  const stored = harvest ? commissionsOf(data, harvest.id) : {};
  useEffect(() => {
    if (!stored.broker && !stored.incharge) return;
    setBroker(stored.broker ? { method: stored.broker.method, value: stored.broker.value } : NONE);
    setIncharge(stored.incharge ? { method: stored.incharge.method, value: stored.incharge.value } : NONE);
    // hydrate when the stored rows change (after save)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored.broker?.id, stored.incharge?.id, stored.broker?.value, stored.incharge?.value, stored.broker?.method, stored.incharge?.method]);

  const live = useMemo(() => (harvest ? liveSnapshot(data, harvest) : undefined), [data, harvest]);

  if (!harvest || !live) {
    return (
      <Screen title={t('commission.title')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const disabled = !canEdit || locked;
  const save = async () => {
    const ok = await run(async () => {
      await updateHarvestTerms(harvest.id, { brokerCommission: broker, inchargeCommission: incharge });
      return true;
    });
    if (ok) router.back();
  };

  const statusRow = (row: typeof stored.broker, net: string) =>
    row ? (
      <SectionCard>
        <KV label={t('commission.netAfterExpenses')} value={formatRupees(net)} bold />
        {locked ? (
          <Row>
            <Switch value={row.status === 'PAID'} disabled={!canPay} onValueChange={(paid) => void run(() => setCommissionStatus(row.id, paid ? 'PAID' : 'PENDING'))} />
            <Text>{row.status === 'PAID' ? t('commission.paid') : t('commission.pending')}</Text>
          </Row>
        ) : null}
      </SectionCard>
    ) : null;

  return (
    <Screen
      title={`${harvest.code} · ${t('commission.title')}`}
      footer={
        <Button mode="contained" onPress={save} disabled={disabled}>
          {t('common.save')}
        </Button>
      }
    >
      <CommissionEditor title={t('commission.broker')} value={broker} onChange={setBroker} disabled={disabled} preview={formatRupees(live.brokerCommission)} />
      {statusRow(stored.broker, live.brokerNetCommission)}
      <CommissionEditor title={t('commission.incharge')} value={incharge} onChange={setIncharge} disabled={disabled} preview={formatRupees(live.inchargeCommission)} />
      {statusRow(stored.incharge, live.inchargeNetCommission)}
      <Text variant="bodySmall">{t('commission.saveHint')}</Text>
    </Screen>
  );
}
