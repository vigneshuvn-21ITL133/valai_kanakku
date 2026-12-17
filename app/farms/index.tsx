import { router } from 'expo-router';
import { FlatList, StyleSheet } from 'react-native';
import { FAB, List } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { useCan, useData } from '@/hooks/useApp';

export default function Farms() {
  const { t } = useTranslation();
  const data = useData();
  const canManage = useCan('manageMasters');

  return (
    <Screen title={t('more.farms')} scroll={false}>
      <FlatList
        data={data.farms}
        keyExtractor={(f) => f.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<EmptyState title={t('farm.empty')} hint={t('farm.emptyHint')} />}
        renderItem={({ item: f }) => {
          const count = data.harvests.filter((h) => h.farmId === f.id).length;
          return (
            <List.Item
              title={f.name}
              description={`${f.ownerName}${f.village ? ` · ${f.village}` : ''} · ${count} ${t('nav.harvest')}`}
              left={(p) => <List.Icon {...p} icon="barn" />}
              onPress={() => router.push(`/farms/${f.id}`)}
            />
          );
        }}
      />
      {canManage ? <FAB icon="plus" label={t('farm.add')} style={styles.fab} onPress={() => router.push('/farms/new')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 96 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
});
