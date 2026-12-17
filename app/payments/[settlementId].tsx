import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { paymentSummary } from '@/calculations/payment';
import { KV, SectionCard, StatusChip } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { ChoiceChips, DateField, DecimalField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { PAYMENT_MODES } from '@/constants/enums';
import { addPayment } from '@/features/finance';
import { byId, paymentsOf } from '@/features/queries';
import { useActiveUser, useCan, useData, useRun } from '@/hooks/useApp';
import type { PaymentMode } from '@/types';
import { formatDate, todayISO } from '@/utils/dates';

export default function Payments() {
  const { t } = useTranslation();
  const { settlementId } = useLocalSearchParams<{ settlementId: string }>();
  const data = useData();
  const run = useRun();
  const user = useActiveUser();
  const canPay = useCan('recordPayment');

  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(todayISO());
  const [receivedBy, setReceivedBy] = useState('');
  const [notes, setNotes] = useState('');

  const settlement = byId(data.settlements, settlementId);
  const payments = settlement ? paymentsOf(data, settlement.id) : [];
  const summary = settlement ? paymentSummary(settlement.snapshot.finalAmount, payments) : undefined;

  // Suggest the remaining balance whenever it changes.
  useEffect(() => {
    if (summary) setAmount(Number(summary.balance) > 0 ? summary.balance : '');
  }, [summary?.balance]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!settlement || !summary) {
    return (
      <Screen title={t('payment.title')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const approved = settlement.status === 'APPROVED';
  const tone = summary.status === 'PAID' ? 'success' : summary.status === 'PARTIAL' ? 'warning' : 'danger';

  const save = async () => {
    const saved = await run(() =>
      addPayment({
        settlementId: settlement.id,
        amount,
        mode,
        reference,
        date,
        receivedBy: receivedBy.trim() === '' ? (settlement.parties.ownerName || user?.name || '') : receivedBy,
        notes,
      }),
    );
    if (saved) {
      setReference('');
      setNotes('');
    }
  };

  return (
    <Screen title={`${settlement.parties.harvestCode} · ${t('payment.title')}`}>
      <SectionCard title={t('payment.summary')} right={<StatusChip label={t(`payStatus.${summary.status}`)} tone={tone} />}>
        <KV label={t('settlement.finalAmount')} value={formatRupees(settlement.snapshot.finalAmount)} />
        <KV label={t('payment.received')} value={formatRupees(summary.paid)} />
        <KV label={t('payment.balance')} value={formatRupees(summary.balance)} bold />
      </SectionCard>

      {!approved ? <Text style={{ color: '#B3261E' }}>{t('err.notApproved')}</Text> : null}

      {approved && canPay && Number(summary.balance) > 0 ? (
        <SectionCard title={t('payment.add')}>
          <DecimalField label={t('common.amount')} value={amount} onChangeText={setAmount} />
          <ChoiceChips value={mode} options={PAYMENT_MODES.map((m) => ({ value: m, label: t(`paymentMode.${m}`) }))} onChange={(v) => setMode(v as PaymentMode)} />
          <TextField label={t('payment.reference')} value={reference} onChangeText={setReference} />
          <DateField label={t('payment.date')} value={date} onChangeText={setDate} />
          <TextField label={t('payment.receivedBy')} value={receivedBy} onChangeText={setReceivedBy} placeholder={settlement.parties.ownerName} />
          <TextField label={t('common.notes')} value={notes} onChangeText={setNotes} multiline />
          <Button mode="contained" icon="cash-plus" onPress={save}>
            {t('payment.record')}
          </Button>
        </SectionCard>
      ) : null}

      <Text variant="titleMedium">{t('payment.history')}</Text>
      {payments.length === 0 ? <Text>{t('payment.empty')}</Text> : null}
      {payments.map((p) => (
        <List.Item
          key={p.id}
          title={`${formatRupees(p.amount)} · ${t(`paymentMode.${p.mode}`)}`}
          description={`${formatDate(p.date)} · ${p.receivedBy}${p.reference ? ` · ${p.reference}` : ''}`}
          left={(x) => <List.Icon {...x} icon="cash" />}
        />
      ))}
    </Screen>
  );
}
