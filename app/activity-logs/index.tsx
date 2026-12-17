import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Row } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { DateField, SelectField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { LOG_MODULES } from '@/constants/enums';
import { useData, useRun } from '@/hooks/useApp';
import { exportCsv, exportLogsJson } from '@/services/export/exportService';
import { formatDateTime, isValidDate } from '@/utils/dates';

export default function ActivityLogs() {
  const { t } = useTranslation();
  const data = useData();
  const run = useRun();
  const [search, setSearch] = useState('');
  const [module, setModule] = useState('');
  const [userId, setUserId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const userName = (id?: string) => data.users.find((u) => u.id === id)?.name ?? '—';
  const label = (action: string) => t(`log.action.${action}`, { defaultValue: action });

  const logs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.activityLogs]
      .filter((l) => (module ? l.module === module : true))
      .filter((l) => (userId ? l.userId === userId : true))
      .filter((l) => (isValidDate(from) ? l.timestamp.slice(0, 10) >= from : true))
      .filter((l) => (isValidDate(to) ? l.timestamp.slice(0, 10) <= to : true))
      .filter((l) =>
        q === '' ? true : `${l.action} ${l.description} ${l.oldValue ?? ''} ${l.newValue ?? ''}`.toLowerCase().includes(q),
      )
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [data.activityLogs, search, module, userId, from, to]);

  const exportCsvFile = () =>
    run(() =>
      exportCsv(
        'vazhaikanakku-activity',
        ['timestamp', 'user', 'module', 'action', 'description', 'oldValue', 'newValue', 'entityId'],
        logs.map((l) => [l.timestamp, userName(l.userId), l.module, l.action, l.description, l.oldValue ?? '', l.newValue ?? '', l.entityId ?? '']),
      ),
    );

  const header = (
    <View style={styles.filters}>
      <TextField label={t('common.search')} value={search} onChangeText={setSearch} />
      <SelectField
        label={t('log.module')}
        value={module}
        options={[{ value: '', label: t('common.all') }, ...LOG_MODULES.map((m) => ({ value: m, label: t(`logModule.${m}`) }))]}
        onChange={setModule}
      />
      <SelectField
        label={t('log.user')}
        value={userId}
        options={[{ value: '', label: t('common.all') }, ...data.users.map((u) => ({ value: u.id, label: u.name }))]}
        onChange={setUserId}
      />
      <Row>
        <View style={styles.half}>
          <DateField label={t('report.from')} value={from} onChangeText={setFrom} />
        </View>
        <View style={styles.half}>
          <DateField label={t('report.to')} value={to} onChangeText={setTo} />
        </View>
      </Row>
      <Row>
        <Button icon="code-json" mode="outlined" onPress={() => run(() => exportLogsJson(logs))}>
          JSON
        </Button>
        <Button icon="file-delimited" mode="outlined" onPress={exportCsvFile}>
          CSV
        </Button>
      </Row>
      <Text variant="bodySmall" style={{ opacity: 0.7 }}>
        {t('log.readOnly')}
      </Text>
    </View>
  );

  return (
    <Screen title={t('more.logs')} scroll={false}>
      <FlatList
        data={logs}
        keyExtractor={(l) => l.id}
        ListHeaderComponent={header}
        ListEmptyComponent={<EmptyState title={t('log.empty')} />}
        contentContainerStyle={styles.list}
        renderItem={({ item: l }) => (
          <List.Item
            title={label(l.action)}
            description={`${l.description}\n${userName(l.userId)} · ${formatDateTime(l.timestamp)}${
              l.oldValue || l.newValue ? `\n${l.oldValue ?? '—'}  →  ${l.newValue ?? '—'}` : ''
            }`}
            descriptionNumberOfLines={5}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { padding: 16, gap: 8 },
  half: { flexGrow: 1, flexBasis: '45%' },
  list: { paddingBottom: 24 },
});
