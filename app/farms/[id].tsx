import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SectionCard } from '@/components/Display';
import { TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { saveFarm } from '@/features/masters';
import { byId } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import { formatDate } from '@/utils/dates';

export default function FarmForm() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const run = useRun();
  const data = useData();
  const canManage = useCan('manageMasters');
  const existing = id === 'new' ? undefined : byId(data.farms, id);

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [location, setLocation] = useState('');

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setOwnerName(existing.ownerName);
    setPhone(existing.phone ?? '');
    setVillage(existing.village ?? '');
    setDistrict(existing.district ?? '');
    setLocation(existing.location ?? '');
    // only hydrate when the record id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const save = async () => {
    const farm = await run(() =>
      saveFarm({ id: existing?.id, name, ownerName, phone, village, district, location }),
    );
    if (farm) router.back();
  };

  const harvests = existing
    ? data.harvests.filter((h) => h.farmId === existing.id).sort((a, b) => b.date.localeCompare(a.date))
    : [];

  return (
    <Screen
      title={existing ? existing.name : t('farm.add')}
      footer={
        canManage ? (
          <Button mode="contained" onPress={save}>
            {t('common.save')}
          </Button>
        ) : undefined
      }
    >
      <SectionCard>
        <TextField label={t('farm.name')} value={name} onChangeText={setName} disabled={!canManage} />
        <TextField label={t('farm.ownerName')} value={ownerName} onChangeText={setOwnerName} disabled={!canManage} />
        <TextField label={t('common.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" disabled={!canManage} />
        <TextField label={t('farm.village')} value={village} onChangeText={setVillage} disabled={!canManage} />
        <TextField label={t('farm.district')} value={district} onChangeText={setDistrict} disabled={!canManage} />
        <TextField label={t('farm.location')} value={location} onChangeText={setLocation} disabled={!canManage} />
      </SectionCard>

      {existing ? (
        <SectionCard title={t('farm.history')}>
          {harvests.length === 0 ? <Text>{t('farm.noHarvests')}</Text> : null}
          {harvests.map((h) => (
            <List.Item
              key={h.id}
              title={h.code}
              description={`${formatDate(h.date)} · ${t(`harvestStatus.${h.status}`)}`}
              onPress={() => router.push(`/harvest/${h.id}`)}
            />
          ))}
        </SectionCard>
      ) : null}
    </Screen>
  );
}
