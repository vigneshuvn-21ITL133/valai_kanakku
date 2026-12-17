import { router } from 'expo-router';
import { List } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { REPORT_TYPES } from '@/constants/enums';

export default function Reports() {
  const { t } = useTranslation();
  return (
    <Screen title={t('nav.reports')}>
      {REPORT_TYPES.map((type) => (
        <List.Item
          key={type}
          title={t(`report.${type}`)}
          left={(p) => <List.Icon {...p} icon="chart-box-outline" />}
          right={(p) => <List.Icon {...p} icon="chevron-right" />}
          onPress={() => router.push(`/reports/${type}`)}
        />
      ))}
    </Screen>
  );
}
