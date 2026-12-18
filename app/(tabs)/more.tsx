import { router } from 'expo-router';
import { Divider, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { ChoiceChips } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { SectionCard } from '@/components/Display';
import { setLanguage } from '@/features/settings';
import { useLang, useRun } from '@/hooks/useApp';
import type { Language } from '@/types';

const ITEMS: { icon: string; label: string; route: string }[] = [
  { icon: 'file-image', label: 'upload.history', route: '/upload/history' },
  { icon: 'barn', label: 'more.farms', route: '/farms' },
  { icon: 'sprout', label: 'more.varieties', route: '/varieties' },
  { icon: 'account-tie', label: 'more.people', route: '/people' },
  { icon: 'scale-balance', label: 'more.deductions', route: '/deductions' },
  { icon: 'currency-inr', label: 'more.rates', route: '/rates' },
  { icon: 'file-pdf-box', label: 'more.invoices', route: '/invoices' },
  { icon: 'history', label: 'more.logs', route: '/activity-logs' },
  { icon: 'database-export', label: 'more.backup', route: '/backup' },
  { icon: 'account-switch', label: 'more.profiles', route: '/(auth)/profiles' },
];

export default function More() {
  const { t } = useTranslation();
  const run = useRun();
  const lang = useLang();

  return (
    <Screen title={t('nav.more')}>
      <SectionCard title={t('more.language')}>
        <ChoiceChips
          value={lang}
          options={[
            { value: 'en', label: 'English' },
            { value: 'ta', label: 'தமிழ்' },
          ]}
          onChange={(v) => run(() => setLanguage(v as Language))}
        />
      </SectionCard>

      {ITEMS.map((item) => (
        <List.Item
          key={item.route}
          title={t(item.label)}
          left={(p) => <List.Icon {...p} icon={item.icon} />}
          right={(p) => <List.Icon {...p} icon="chevron-right" />}
          onPress={() => router.push(item.route as never)}
        />
      ))}
      <Divider />
      <Text variant="bodySmall" style={{ opacity: 0.6, textAlign: 'center' }}>
        {t('more.about')}
      </Text>
    </Screen>
  );
}
