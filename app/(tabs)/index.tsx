import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sum, formatRupees } from '@/calculations/decimal';
import { Row, SectionCard, StatTile, StatusChip } from '@/components/Display';
import { Screen } from '@/components/Screen';
import { byId, paymentSummaryFor } from '@/features/queries';
import { useActiveUser, useCan, useData } from '@/hooks/useApp';
import { formatDate } from '@/utils/dates';

export default function Dashboard() {
  const { t } = useTranslation();
  const data = useData();
  const user = useActiveUser();
  const canCreate = useCan('createHarvest');
  const canWeigh = useCan('weigh');

  const stats = useMemo(() => {
    const approved = data.settlements.filter((s) => s.status === 'APPROVED');
    return {
      open: data.harvests.filter((h) => h.status === 'OPEN'),
      pending: data.settlements.filter((s) => s.status === 'PENDING'),
      disputed: data.settlements.filter((s) => s.status === 'DISPUTED'),
      balance: sum(approved.map((s) => paymentSummaryFor(data, s).balance)).toFixed(2),
    };
  }, [data]);

  const missing = [
    data.farms.length === 0 && { key: 'farms', route: '/farms', label: t('setup.addFarm') },
    data.varieties.length === 0 && { key: 'varieties', route: '/varieties', label: t('setup.addVariety') },
    (data.brokers.length === 0 || data.incharges.length === 0) && {
      key: 'people',
      route: '/people',
      label: t('setup.addPeople'),
    },
  ].filter(Boolean) as { key: string; route: string; label: string }[];

  return (
    <Screen title={t('nav.home')}>
      <View>
        <Text variant="titleLarge">{t('dashboard.hello', { name: user?.name ?? '' })}</Text>
        {user ? <Text variant="bodyMedium">{t(`role.${user.role}`)}</Text> : null}
      </View>

      {missing.length > 0 ? (
        <SectionCard title={t('setup.title')}>
          <Text variant="bodyMedium">{t('setup.hint')}</Text>
          {missing.map((m) => (
            <Button key={m.key} mode="outlined" icon="plus" onPress={() => router.push(m.route as never)}>
              {m.label}
            </Button>
          ))}
        </SectionCard>
      ) : null}

      {canWeigh ? (
        <Button mode="contained" icon="camera-plus" onPress={() => router.push('/upload' as never)}>
          {t('upload.title')}
        </Button>
      ) : null}
      <Button mode="outlined" icon="file-image" onPress={() => router.push('/upload/history' as never)}>
        {t('upload.history')}
      </Button>

      <Row>
        <StatTile label={t('dashboard.openHarvests')} value={String(stats.open.length)} />
        <StatTile label={t('dashboard.awaitingConfirmation')} value={String(stats.pending.length)} tone={stats.pending.length ? 'warning' : undefined} />
        <StatTile label={t('dashboard.disputed')} value={String(stats.disputed.length)} tone={stats.disputed.length ? 'danger' : undefined} />
        <StatTile label={t('dashboard.unpaidBalance')} value={formatRupees(stats.balance)} />
      </Row>

      {canCreate && missing.length === 0 ? (
        <Button mode="contained" icon="plus" onPress={() => router.push('/harvest/new')}>
          {t('harvest.new')}
        </Button>
      ) : null}

      {stats.pending.length + stats.disputed.length > 0 ? (
        <SectionCard title={t('dashboard.needsAttention')}>
          {[...stats.pending, ...stats.disputed].map((s) => (
            <List.Item
              key={s.id}
              title={`${s.parties.harvestCode} · ${formatRupees(s.snapshot.finalAmount)}`}
              description={`${s.parties.farmName} · ${t(`status.${s.status}`)}`}
              right={() => <StatusChip label={t(`status.${s.status}`)} tone={s.status === 'DISPUTED' ? 'danger' : 'warning'} />}
              onPress={() => router.push(`/confirmations/${s.id}`)}
            />
          ))}
        </SectionCard>
      ) : null}

      {stats.open.length > 0 ? (
        <SectionCard title={t('dashboard.openHarvests')}>
          {stats.open.map((h) => (
            <List.Item
              key={h.id}
              title={`${h.code} · ${byId(data.farms, h.farmId)?.name ?? ''}`}
              description={formatDate(h.date)}
              left={(p) => <List.Icon {...p} icon="scale" />}
              onPress={() => router.push(`/harvest/${h.id}`)}
            />
          ))}
        </SectionCard>
      ) : null}
    </Screen>
  );
}
