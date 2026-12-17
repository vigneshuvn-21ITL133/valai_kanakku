import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Row } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { DateField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { REPORT_TYPES, type ReportType } from '@/constants/enums';
import { buildReport, localiseReport } from '@/features/reports';
import { useData, useLang, useRun } from '@/hooks/useApp';
import { exportCsv } from '@/services/export/exportService';
import { isValidDate } from '@/utils/dates';

export default function ReportScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { type } = useLocalSearchParams<{ type: string }>();
  const data = useData();
  const lang = useLang();
  const run = useRun();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const valid = (REPORT_TYPES as readonly string[]).includes(type);
  const table = useMemo(() => {
    if (!valid) return undefined;
    const report = buildReport(type as ReportType, data, {
      lang,
      from: isValidDate(from) ? from : undefined,
      to: isValidDate(to) ? to : undefined,
    });
    return localiseReport(report, t);
  }, [valid, type, data, lang, from, to, t]);

  if (!valid || !table) {
    return (
      <Screen title={t('nav.reports')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  return (
    <Screen title={t(`report.${type}`)}>
      <Row>
        <View style={styles.half}>
          <DateField label={t('report.from')} value={from} onChangeText={setFrom} />
        </View>
        <View style={styles.half}>
          <DateField label={t('report.to')} value={to} onChangeText={setTo} />
        </View>
      </Row>

      {table.rows.length === 0 ? (
        <EmptyState title={t('report.empty')} hint={t('report.emptyHint')} />
      ) : (
        <ScrollView horizontal>
          <View>
            <View style={[styles.row, { backgroundColor: theme.colors.primaryContainer }]}>
              {table.columns.map((c, i) => (
                <Text key={i} style={[styles.cell, styles.head]}>
                  {c}
                </Text>
              ))}
            </View>
            {table.rows.map((r, ri) => (
              <View key={ri} style={[styles.row, ri % 2 === 1 ? { backgroundColor: theme.colors.surfaceVariant } : null]}>
                {r.map((cell, ci) => (
                  <Text key={ci} style={styles.cell}>
                    {cell}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      <Button
        mode="outlined"
        icon="file-delimited"
        disabled={table.rows.length === 0}
        onPress={() => run(() => exportCsv(`vazhaikanakku-${type}`, table.columns, table.rows))}
      >
        {t('report.exportCsv')}
      </Button>
    </Screen>
  );
}

const styles = StyleSheet.create({
  half: { flexGrow: 1, flexBasis: '45%' },
  row: { flexDirection: 'row' },
  cell: { width: 120, padding: 8 },
  head: { fontWeight: '700' },
});
