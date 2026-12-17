import { Stack } from 'expo-router';
import { getLocales } from 'expo-localization';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button, PaperProvider, Text } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { FeedbackProvider, useConfirm } from '@/components/Feedback';
import { theme } from '@/constants/theme';
import { changeLanguage, initI18n } from '@/localization';
import { useDataStore } from '@/stores/dataStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { Language } from '@/types';

initI18n('en');

function StorageProblems() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const issues = useDataStore((s) => s.issues);
  const load = useDataStore((s) => s.load);
  const resolveIssue = useDataStore((s) => s.resolveIssue);

  const setAside = async (collection: string) => {
    const ok = await confirm({
      title: t('storage.setAsideTitle'),
      message: t('storage.setAsideMessage', { file: collection }),
      confirmLabel: t('storage.setAside'),
      destructive: true,
    });
    if (ok) await resolveIssue(collection);
  };

  return (
    <View style={styles.center}>
      <Text variant="headlineSmall">{t('storage.problemTitle')}</Text>
      <Text variant="bodyMedium" style={styles.gap}>
        {t('storage.problemMessage')}
      </Text>
      {issues.map((i) => (
        <View key={i.collection} style={styles.issue}>
          <Text variant="bodyMedium">{`${i.collection}.json — ${i.code}`}</Text>
          {i.code === 'CORRUPT' ? (
            <Button mode="outlined" onPress={() => setAside(i.collection)}>
              {t('storage.setAside')}
            </Button>
          ) : null}
        </View>
      ))}
      <Button mode="contained" onPress={() => load()}>
        {t('common.retry')}
      </Button>
    </View>
  );
}

function Shell() {
  const [booted, setBooted] = useState(false);
  const ready = useDataStore((s) => s.ready);
  const language = useSessionStore((s) => s.settings.language);

  const boot = useCallback(async () => {
    const device: Language = getLocales()[0]?.languageCode === 'ta' ? 'ta' : 'en';
    await useSessionStore.getState().load(device);
    await useDataStore.getState().load();
    setBooted(true);
  }, []);

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    void changeLanguage(language);
  }, [language]);

  if (!booted) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }
  if (!ready) return <StorageProblems />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.primary },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '600' },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <FeedbackProvider>
          <StatusBar style="light" />
          <Shell />
        </FeedbackProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  gap: { marginBottom: 8, textAlign: 'center' },
  issue: { gap: 6, alignItems: 'center' },
});
