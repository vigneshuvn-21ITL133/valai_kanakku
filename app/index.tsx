import { Redirect } from 'expo-router';
import { useActiveUser } from '@/hooks/useApp';

/** Entry point: pick a local profile first, then go to the dashboard. */
export default function Index() {
  const user = useActiveUser();
  return <Redirect href={user ? '/(tabs)' : '/(auth)/profiles'} />;
}
