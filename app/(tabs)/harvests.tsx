import { router } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { FAB, List } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { StatusChip } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { byId, thaarsOfHarvest, varietyName } from '@/features/queries';
import { useCan, useData, useLang } from '@/hooks/useApp';
import type { HarvestStatus } from '@/types';
import { formatDate } from '@/utils/dates';

const TONE: Record<HarvestStatus, 'warning' | 'neutral' | 'success'> = {
  OPEN: 'warning',
  COMPLETED: 'neutral',
  SETTLED: 'success',
};

export default function Harvests() {
  const { t } = useTranslation();
  const data = useData();
  const lang = useLang();
  const canCreate = useCan('createHarvest');

  const list = useMemo(
    () => [...data.harvests].sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code)),
    [data.harvests],
  );

  return (
    <Screen title={t('nav.harvest')} scroll={false}>
      <FlatList
        data={list}
        keyExtractor={(h) => h.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<EmptyState title={t('harvest.empty')} hint={t('harvest.emptyHint')} />}
        renderItem={({ item: h }) => (
          <List.Item
            title={`${h.code} · ${byId(data.farms, h.farmId)?.name ?? '—'}`}
            description={`${formatDate(h.date)} · ${varietyName(byId(data.varieties, h.varietyId), lang)} · ${thaarsOfHarvest(data, h.id).length} ${t('common.thaars')}`}
            right={() => <StatusChip label={t(`harvestStatus.${h.status}`)} tone={TONE[h.status]} />}
            onPress={() => router.push(`/harvest/${h.id}`)}
          />
        )}
      />
      {canCreate ? <FAB icon="plus" label={t('harvest.new')} style={styles.fab} onPress={() => router.push('/harvest/new')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 96 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
});
