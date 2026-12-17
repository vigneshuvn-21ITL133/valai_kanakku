import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Button, Dialog, List, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { isSettlementStale } from '@/calculations/settlement';
import { KV, SectionCard, StatusChip } from '@/components/Display';
import { EmptyState, useConfirm } from '@/components/Feedback';
import { TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { SettlementView } from '@/components/SettlementView';
import { PARTIES } from '@/constants/enums';
import { confirmSettlement } from '@/features/finance';
import { byId, confirmationsOf, liveSnapshot } from '@/features/queries';
import { useActiveUser, useData, useRun } from '@/hooks/useApp';
import { formatDateTime } from '@/utils/dates';
import { confirmPartyForRole } from '@/utils/permissions';

export default function Confirmations() {
  const { t } = useTranslation();
  const { settlementId } = useLocalSearchParams<{ settlementId: string }>();
  const data = useData();
  const run = useRun();
  const confirm = useConfirm();
  const user = useActiveUser();

  const [disputing, setDisputing] = useState(false);
  const [note, setNote] = useState('');

  const settlement = byId(data.settlements, settlementId);
  const harvest = byId(data.harvests, settlement?.harvestId);
  const live = useMemo(() => (harvest ? liveSnapshot(data, harvest) : undefined), [data, harvest]);

  if (!settlement || !harvest || !live) {
    return (
      <Screen title={t('confirmation.title')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const here = confirmationsOf(data, settlement.id);
  const history = data.confirmations
    .filter((c) => c.harvestId === harvest.id)
    .sort((a, b) => a.at.localeCompare(b.at));
  const myParty = confirmPartyForRole(user?.role);
  const iActed = myParty ? here.some((c) => c.party === myParty) : false;
  const pending = settlement.status === 'PENDING';
  const stale = pending && isSettlementStale(live, settlement.snapshot);

  const approve = async () => {
    const ok = await confirm({
      title: t('confirmation.confirmTitle'),
      message: t('confirmation.confirmMessage', { amount: formatRupees(settlement.snapshot.finalAmount) }),
      confirmLabel: t('confirmation.confirm'),
    });
    if (ok) await run(() => confirmSettlement(settlement.id, 'CONFIRMED'));
  };

  const dispute = async () => {
    const ok = await run(async () => {
      await confirmSettlement(settlement.id, 'DISPUTED', note);
      return true;
    });
    if (ok) {
      setDisputing(false);
      setNote('');
    }
  };

  return (
    <Screen title={`${harvest.code} · ${t('confirmation.title')}`}>
      <SectionCard
        title={`${t('settlement.revision')} ${settlement.revision}`}
        right={<StatusChip label={t(`status.${settlement.status}`)} tone={settlement.status === 'APPROVED' ? 'success' : settlement.status === 'DISPUTED' ? 'danger' : 'warning'} />}
      >
        <KV label={t('settlement.finalAmount')} value={formatRupees(settlement.snapshot.finalAmount)} bold />
        <KV label={t('settlement.generatedOn')} value={formatDateTime(settlement.createdAt)} />
        {stale ? <Text style={{ color: '#B3261E' }}>{t('settlement.stale')}</Text> : null}
      </SectionCard>

      <SectionCard title={t('confirmation.parties')}>
        {PARTIES.map((party) => {
          const c = here.find((x) => x.party === party);
          const label = c ? (c.decision === 'CONFIRMED' ? t('status.CONFIRMED') : t('status.DISPUTED')) : t('status.PENDING');
          return (
            <List.Item
              key={party}
              title={t(`party.${party}`)}
              description={c ? `${c.userName} · ${formatDateTime(c.at)}${c.note ? ` · ${c.note}` : ''}` : t('confirmation.waiting')}
              right={() => <StatusChip label={label} tone={c ? (c.decision === 'CONFIRMED' ? 'success' : 'danger') : 'warning'} />}
            />
          );
        })}
      </SectionCard>

      {pending && myParty && !iActed ? (
        <SectionCard title={t('confirmation.yourTurn', { party: t(`party.${myParty}`) })}>
          <Button mode="contained" icon="check" onPress={approve} disabled={stale}>
            {t('confirmation.confirm')}
          </Button>
          <Button icon="alert-circle-outline" onPress={() => setDisputing(true)}>
            {t('confirmation.dispute')}
          </Button>
        </SectionCard>
      ) : pending ? (
        <Text variant="bodyMedium">{myParty ? t('confirmation.alreadyActed') : t('confirmation.switchProfile')}</Text>
      ) : null}

      {settlement.status === 'DISPUTED' ? (
        <SectionCard>
          <Text>{t('confirmation.disputedHint')}</Text>
          <Button mode="outlined" icon="calculator-variant" onPress={() => router.push(`/settlements/${harvest.id}`)}>
            {t('settlement.revise')}
          </Button>
        </SectionCard>
      ) : null}
      {settlement.status === 'APPROVED' ? (
        <Button mode="contained" icon="file-pdf-box" onPress={() => router.push(`/invoices/${settlement.id}`)}>
          {t('invoice.title')}
        </Button>
      ) : null}

      <SettlementView snapshot={settlement.snapshot} />

      {history.length > 0 ? (
        <SectionCard title={t('confirmation.history')}>
          {history.map((c) => (
            <List.Item
              key={c.id}
              title={`${t(`party.${c.party}`)} · ${t(`status.${c.decision}`)} · ${t('settlement.revision')} ${c.revision}`}
              description={`${c.userName} · ${formatDateTime(c.at)}${c.note ? ` · ${c.note}` : ''}`}
            />
          ))}
        </SectionCard>
      ) : null}

      <Portal>
        <Dialog visible={disputing} onDismiss={() => setDisputing(false)}>
          <Dialog.Title>{t('confirmation.dispute')}</Dialog.Title>
          <Dialog.Content>
            <TextField label={t('common.reason')} value={note} onChangeText={setNote} multiline autoFocus />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDisputing(false)}>{t('common.cancel')}</Button>
            <Button mode="contained" buttonColor="#B3261E" onPress={dispute}>
              {t('confirmation.dispute')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}
