import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { allocateExpenses } from '@/calculations/expenses';
import { formatRupees } from '@/calculations/decimal';
import { KV, Row, SectionCard, StatusChip } from '@/components/Display';
import { EmptyState, useConfirm } from '@/components/Feedback';
import { ChoiceChips, DecimalField, SelectField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { ALLOCATIONS, EXPENSE_CATEGORIES } from '@/constants/enums';
import { deleteExpense, saveExpense } from '@/features/finance';
import { byId, expensesOf, isHarvestLocked, slotsOf } from '@/features/queries';
import { useActiveUser, useCan, useData, useRun } from '@/hooks/useApp';
import type { Expense, ExpenseAllocation, ExpenseCategory } from '@/types';
import { formatDateTime } from '@/utils/dates';

export default function Expenses() {
  const { t } = useTranslation();
  const { harvestId } = useLocalSearchParams<{ harvestId: string }>();
  const data = useData();
  const run = useRun();
  const confirm = useConfirm();
  const user = useActiveUser();
  const canManage = useCan('manageExpenses');

  const [editing, setEditing] = useState<Expense | undefined>();
  const [category, setCategory] = useState<ExpenseCategory>('TEA');
  const [amount, setAmount] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [allocation, setAllocation] = useState<ExpenseAllocation>('FARMER');
  const [slotId, setSlotId] = useState<string | undefined>();
  const [notes, setNotes] = useState('');

  const harvest = byId(data.harvests, harvestId);
  if (!harvest) {
    return (
      <Screen title={t('expense.title')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const locked = isHarvestLocked(data, harvest.id);
  const list = expensesOf(data, harvest.id);
  const totals = allocateExpenses(list);
  const slots = slotsOf(data, harvest.id);
  const slotNo = (id?: string) => (id ? byId(data.slots, id)?.slotNo : undefined);

  const reset = () => {
    setEditing(undefined);
    setCategory('TEA');
    setAmount('');
    setPaidTo('');
    setPaidBy('');
    setAllocation('FARMER');
    setSlotId(undefined);
    setNotes('');
  };

  const save = async () => {
    const saved = await run(() =>
      saveExpense({
        id: editing?.id,
        harvestId: harvest.id,
        slotId,
        category,
        amount,
        paidTo,
        paidBy: paidBy.trim() === '' ? (user?.name ?? '') : paidBy,
        allocation,
        notes,
      }),
    );
    if (saved) reset();
  };

  const edit = (e: Expense) => {
    setEditing(e);
    setCategory(e.category);
    setAmount(e.amount);
    setPaidTo(e.paidTo);
    setPaidBy(e.paidBy);
    setAllocation(e.allocation);
    setSlotId(e.slotId);
    setNotes(e.notes ?? '');
  };

  const remove = async (e: Expense) => {
    const ok = await confirm({
      title: t('expense.removeTitle'),
      message: `${t(`expenseCategory.${e.category}`)} · ${formatRupees(e.amount)}`,
      confirmLabel: t('common.remove'),
      destructive: true,
    });
    if (ok) {
      await run(() => deleteExpense(e.id));
      if (editing?.id === e.id) reset();
    }
  };

  return (
    <Screen title={`${harvest.code} · ${t('expense.title')}`}>
      <SectionCard title={t('expense.totals')}>
        <KV label={t('allocation.FARMER')} value={formatRupees(totals.farmer)} />
        <KV label={t('allocation.BROKER')} value={formatRupees(totals.broker)} />
        <KV label={t('allocation.INCHARGE')} value={formatRupees(totals.incharge)} />
        <KV label={t('allocation.NONE')} value={formatRupees(totals.separate)} />
        <KV label={t('common.total')} value={formatRupees(totals.total)} bold />
      </SectionCard>

      {locked ? <Text style={{ color: '#B3261E' }}>{t('err.harvestLocked')}</Text> : null}

      {canManage && !locked ? (
        <SectionCard title={editing ? t('common.edit') : t('expense.add')}>
          <ChoiceChips
            value={category}
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expenseCategory.${c}`) }))}
            onChange={(v) => setCategory(v as ExpenseCategory)}
          />
          <DecimalField label={t('common.amount')} value={amount} onChangeText={setAmount} />
          <TextField label={t('expense.paidTo')} value={paidTo} onChangeText={setPaidTo} />
          <TextField label={t('expense.paidBy')} value={paidBy} onChangeText={setPaidBy} placeholder={user?.name} />
          <Text variant="labelLarge">{t('expense.deductFrom')}</Text>
          <ChoiceChips
            value={allocation}
            options={ALLOCATIONS.map((a) => ({ value: a, label: t(`allocation.${a}`) }))}
            onChange={(v) => setAllocation(v as ExpenseAllocation)}
          />
          <Text variant="bodySmall">{t('expense.onceHint')}</Text>
          {slots.length > 0 ? (
            <SelectField
              label={t('expense.slotOptional')}
              value={slotId ?? ''}
              options={[{ value: '', label: t('expense.noSlot') }, ...slots.map((s) => ({ value: s.id, label: `${t('slot.slot')} ${String(s.slotNo).padStart(2, '0')}` }))]}
              onChange={(v) => setSlotId(v === '' ? undefined : v)}
            />
          ) : null}
          <TextField label={t('common.notes')} value={notes} onChangeText={setNotes} multiline />
          <Row>
            <Button mode="contained" onPress={save}>
              {t('common.save')}
            </Button>
            {editing ? <Button onPress={reset}>{t('common.cancel')}</Button> : null}
          </Row>
        </SectionCard>
      ) : null}

      {list.length === 0 ? <Text>{t('expense.empty')}</Text> : null}
      {list.map((e) => (
        <List.Item
          key={e.id}
          title={`${t(`expenseCategory.${e.category}`)} · ${formatRupees(e.amount)}`}
          description={`${e.paidBy} → ${e.paidTo} · ${formatDateTime(e.at)}${slotNo(e.slotId) ? ` · ${t('slot.slot')} ${slotNo(e.slotId)}` : ''}`}
          right={() => <StatusChip label={t(`allocation.${e.allocation}`)} tone={e.allocation === 'NONE' ? 'neutral' : 'warning'} />}
          onPress={canManage && !locked ? () => edit(e) : undefined}
          onLongPress={canManage && !locked ? () => remove(e) : undefined}
        />
      ))}
      {list.length > 0 && canManage && !locked ? <Text variant="bodySmall">{t('expense.longPressHint')}</Text> : null}
    </Screen>
  );
}
