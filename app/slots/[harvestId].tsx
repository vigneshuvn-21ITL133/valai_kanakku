import { router, useLocalSearchParams } from 'expo-router';
import { Button, List } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatKg } from '@/calculations/decimal';
import { slotGross, thaarRange } from '@/calculations/weighing';
import { StatusChip } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { addSlot } from '@/features/harvest';
import { byId, isHarvestLocked, slotsOf, thaarsOfSlot } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import type { SlotStatus } from '@/types';

const TONE: Record<SlotStatus, 'warning' | 'success' | 'neutral'> = {
  OPEN: 'warning',
  COMPLETED: 'success',
  CLOSED_INCOMPLETE: 'neutral',
};

export default function Slots() {
  const { t } = useTranslation();
  const { harvestId } = useLocalSearchParams<{ harvestId: string }>();
  const data = useData();
  const run = useRun();
  const canWeigh = useCan('weigh');
  const harvest = byId(data.harvests, harvestId);

  if (!harvest) {
    return (
      <Screen title={t('harvest.weighing')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const slots = slotsOf(data, harvest.id);
  const open = slots.find((s) => s.status === 'OPEN');
  const locked = isHarvestLocked(data, harvest.id);
  const canStart = canWeigh && !locked && harvest.status === 'OPEN' && !open;

  const start = async () => {
    const slot = await run(() => addSlot(harvest.id));
    if (slot) router.push(`/weighing/${slot.id}`);
  };

  return (
    <Screen
      title={`${harvest.code} · ${t('harvest.weighing')}`}
      footer={
        open ? (
          <Button mode="contained" icon="scale" onPress={() => router.push(`/weighing/${open.id}`)}>
            {t('slot.continue', { no: open.slotNo })}
          </Button>
        ) : canStart ? (
          <Button mode="contained" icon="plus" onPress={start}>
            {t('slot.start', { no: slots.length + 1 })}
          </Button>
        ) : undefined
      }
    >
      {slots.length === 0 ? <EmptyState title={t('slot.empty')} hint={t('slot.emptyHint')} /> : null}
      {slots.map((s) => {
        const entries = thaarsOfSlot(data, s.id);
        const range = thaarRange(s.firstThaarNo);
        return (
          <List.Item
            key={s.id}
            title={`${t('slot.slot')} ${String(s.slotNo).padStart(2, '0')} · ${formatKg(slotGross(entries))}`}
            description={`${t('common.thaars')} ${range.first}–${range.last} · ${entries.length}/5${s.closeReason ? ` · ${s.closeReason}` : ''}`}
            right={() => <StatusChip label={t(`slotStatus.${s.status}`)} tone={TONE[s.status]} />}
            onPress={() => router.push(`/weighing/${s.id}`)}
          />
        );
      })}
    </Screen>
  );
}
