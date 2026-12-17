import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { theme } from '@/constants/theme';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const icon =
  (name: IconName) =>
  ({ color, size }: { color: string | import('react-native').ColorValue; size: number }) => <MaterialCommunityIcons name={name} color={color as string} size={size} />;

export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.primary },
        headerTintColor: '#FFFFFF',
        tabBarActiveTintColor: theme.colors.primary,
        tabBarLabelStyle: { fontSize: 12 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('nav.home'), tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="harvests" options={{ title: t('nav.harvest'), tabBarIcon: icon('scale') }} />
      <Tabs.Screen name="reports" options={{ title: t('nav.reports'), tabBarIcon: icon('chart-bar') }} />
      <Tabs.Screen name="more" options={{ title: t('nav.more'), tabBarIcon: icon('menu') }} />
    </Tabs>
  );
}
