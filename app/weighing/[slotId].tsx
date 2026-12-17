import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, List, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatKg, kg } from '@/calculations/decimal';
import { THAARS_PER_SLOT, slotGross, thaarRange } from '@/calculations/weighing';
import { KV, Row, SectionCard, StatusChip } from '@/components/Display';
import { EmptyState, useConfirm } from '@/components/Feedback';
import { DecimalField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import {
  addSlot,
  addThaar,
  closeSlotIncomplete,
  completeSlot,
  deleteEmptySlot,
  deleteLastThaar,
  reopenSlot,
  updateThaar,
} from '@/features/harvest';
import { byId, isHarvestLocked, slotsOf, thaarsOfSlot } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import type { ThaarEntry } from '@/types';

const pad = (n: number) => String(n).padStart(2, '0');

export default function Weighing() {
  const { t } = useTranslation();
  const { slotId } = useLocalSearchParams<{ slotId: string }>();
  const data = useData();
  const run = useRun();
  const confirm = useConfirm();
  const canWeigh = useCan('weigh');
  const canReopen = useCan('reopenSlot');

  const [weight, setWeight] = useState('');
  const [editEntry, setEditEntry] = useState<ThaarEntry | undefined>();
  const [editWeight, setEditWeight] = useState('');
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState('');

  const slot = byId(data.slots, slotId);
  const harvest = byId(data.harvests, slot?.harvestId);

  if (!slot || !harvest) {
    return (
      <Screen title={t('slot.slot')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const entries = thaarsOfSlot(data, slot.id);
  const range = thaarRange(slot.firstThaarNo);
  const locked = isHarvestLocked(data, harvest.id);
  const harvestOpen = harvest.status === 'OPEN';
  const editable = canWeigh && !locked;
  const isOpen = slot.status === 'OPEN';
  const nextNo = slot.firstThaarNo + entries.length;
  const allSlots = slotsOf(data, harvest.id);
  const anotherOpen = allSlots.some((s) => s.status === 'OPEN');
  const rowCount = slot.status === 'CLOSED_INCOMPLETE' ? entries.length : THAARS_PER_SLOT;

  const add = async () => {
    const ok = await run(async () => {
      await addThaar(slot.id, weight);
      return true;
    });
    if (ok) setWeight('');
  };

  const saveEdit = async () => {
    if (!editEntry) return;
    const ok = await run(async () => {
      await updateThaar(editEntry.id, editWeight);
      return true;
    });
    if (ok) setEditEntry(undefined);
  };

  const removeLast = async () => {
    const last = entries[entries.length - 1];
    const yes = await confirm({
      title: t('weighing.removeLastTitle'),
      message: t('weighing.removeLastMessage', { no: last?.thaarNo ?? '', weight: kg(last?.weightKg) }),
      confirmLabel: t('common.remove'),
      destructive: true,
    });
    if (yes) await run(() => deleteLastThaar(slot.id));
  };

  const closeIncomplete = async () => {
    const ok = await run(async () => {
      await closeSlotIncomplete(slot.id, reason);
      return true;
    });
    if (ok) {
      setClosing(false);
      setReason('');
    }
  };

  const startNext = async () => {
    const next = await run(() => addSlot(harvest.id));
    if (next) router.replace(`/weighing/${next.id}`);
  };

  const removeEmpty = async () => {
    const ok = await run(async () => {
      await deleteEmptySlot(slot.id);
      return true;
    });
    if (ok) router.back();
  };

  return (
    <Screen
      title={`${t('slot.slot')} ${pad(slot.slotNo)} · ${harvest.code}`}
      footer={
        !isOpen && editable && harvestOpen && !anotherOpen && allSlots[allSlots.length - 1]?.id === slot.id ? (
          <Button mode="contained" icon="plus" onPress={startNext}>
            {t('slot.start', { no: slot.slotNo + 1 })}
          </Button>
        ) : undefined
      }
    >
      <SectionCard
        title={`${t('common.thaars')} ${range.first}–${range.last}`}
        right={<StatusChip label={t(`slotStatus.${slot.status}`)} tone={slot.status === 'COMPLETED' ? 'success' : slot.status === 'OPEN' ? 'warning' : 'neutral'} />}
      >
        <KV label={t('settlement.grossWeight')} value={formatKg(slotGross(entries))} bold />
        <KV label={t('weighing.entered')} value={`${entries.length} / ${THAARS_PER_SLOT}`} />
        {slot.closeReason ? <KV label={t('slot.closeReason')} value={slot.closeReason} /> : null}
      </SectionCard>

      {locked ? <Text style={styles.warn}>{t('err.harvestLocked')}</Text> : null}
      {!locked && !harvestOpen ? <Text style={styles.warn}>{t('err.harvestClosed')}</Text> : null}

      {Array.from({ length: rowCount }, (_, i) => {
        const no = slot.firstThaarNo + i;
        const entry = entries[i];
        const isNext = isOpen && i === entries.length;
        return (
          <List.Item
            key={no}
            title={`${t('common.thaar')} ${pad(no)}`}
            titleStyle={isNext ? styles.nextTitle : undefined}
            left={(p) => <List.Icon {...p} icon={entry ? 'check-circle' : isNext ? 'arrow-right-circle' : 'circle-outline'} color={entry ? '#2E7D32' : undefined} />}
            right={() =>
              entry ? (
                <Text variant="titleMedium">{formatKg(entry.weightKg)}</Text>
              ) : (
                <Text style={{ opacity: 0.4 }}>—</Text>
              )
            }
            onPress={
              entry && editable
                ? () => {
                    setEditEntry(entry);
                    setEditWeight(entry.weightKg);
                  }
                : undefined
            }
          />
        );
      })}

      {isOpen && editable && harvestOpen && entries.length < THAARS_PER_SLOT ? (
        <SectionCard title={t('weighing.enterWeight', { no: pad(nextNo) })}>
          <DecimalField
            label={t('weighing.weightKg')}
            value={weight}
            onChangeText={setWeight}
            autoFocus
            keepFocus
            onSubmitEditing={add}
          />
          <Button mode="contained" icon="plus" onPress={add} contentStyle={styles.bigButton}>
            {t('weighing.addThaar', { no: pad(nextNo) })}
          </Button>
        </SectionCard>
      ) : null}

      {editable ? (
        <Row>
          {isOpen && entries.length > 0 ? (
            <Button icon="undo" onPress={removeLast}>
              {t('weighing.removeLast')}
            </Button>
          ) : null}
          {isOpen && entries.length > 0 && entries.length < THAARS_PER_SLOT ? (
            <Button icon="close-circle-outline" onPress={() => setClosing(true)}>
              {t('slot.closeIncomplete')}
            </Button>
          ) : null}
          {isOpen && entries.length === THAARS_PER_SLOT ? (
            <Button mode="contained" icon="check" onPress={() => run(() => completeSlot(slot.id))}>
              {t('slot.complete')}
            </Button>
          ) : null}
          {isOpen && entries.length === 0 ? (
            <Button icon="delete-outline" onPress={removeEmpty}>
              {t('slot.deleteEmpty')}
            </Button>
          ) : null}
          {!isOpen && canReopen && harvestOpen ? (
            <Button icon="lock-open-variant" onPress={() => run(() => reopenSlot(slot.id))}>
              {t('slot.reopen')}
            </Button>
          ) : null}
        </Row>
      ) : null}

      <Portal>
        <Dialog visible={editEntry !== undefined} onDismiss={() => setEditEntry(undefined)}>
          <Dialog.Title>{`${t('common.thaar')} ${pad(editEntry?.thaarNo ?? 0)}`}</Dialog.Title>
          <Dialog.Content>
            <DecimalField label={t('weighing.weightKg')} value={editWeight} onChangeText={setEditWeight} autoFocus />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setEditEntry(undefined)}>{t('common.cancel')}</Button>
            <Button mode="contained" onPress={saveEdit}>
              {t('common.save')}
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={closing} onDismiss={() => setClosing(false)}>
          <Dialog.Title>{t('slot.closeIncomplete')}</Dialog.Title>
          <Dialog.Content>
            <View style={{ gap: 8 }}>
              <Text variant="bodyMedium">{t('slot.closeHint', { count: entries.length })}</Text>
              <TextField label={t('common.reason')} value={reason} onChangeText={setReason} autoFocus />
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setClosing(false)}>{t('common.cancel')}</Button>
            <Button mode="contained" onPress={closeIncomplete}>
              {t('slot.closeIncomplete')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  warn: { color: '#B3261E' },
  nextTitle: { fontWeight: '700' },
  bigButton: { paddingVertical: 10 },
});
