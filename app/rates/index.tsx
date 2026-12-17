import { useMemo, useState } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { SectionCard } from '@/components/Display';
import { DateField, DecimalField, SelectField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { saveDailyRate } from '@/features/masters';
import { activeRateFor, byId, varietyName } from '@/features/queries';
import { useCan, useData, useLang, useRun } from '@/hooks/useApp';
import { formatDate, todayISO } from '@/utils/dates';

export default function Rates() {
  const { t } = useTranslation();
  const run = useRun();
  const data = useData();
  const lang = useLang();
  const canManage = useCan('manageRates');

  const [varietyId, setVarietyId] = useState<string | undefined>();
  const [date, setDate] = useState(todayISO());
  const [rate, setRate] = useState('');

  const history = useMemo(
    () => [...data.dailyRates].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [data.dailyRates],
  );

  const current = varietyId ? activeRateFor(data, varietyId, date) : undefined;

  const save = async () => {
    if (!varietyId) return;
    const saved = await run(() => saveDailyRate({ varietyId, date, ratePerKg: rate }));
    if (saved) setRate('');
  };

  return (
    <Screen title={t('more.rates')}>
      {canManage ? (
        <SectionCard title={t('rate.add')}>
          <SelectField
            label={t('harvest.variety')}
            value={varietyId}
            options={data.varieties.filter((v) => v.active).map((v) => ({ value: v.id, label: varietyName(v, lang) }))}
            onChange={setVarietyId}
          />
          <DateField label={t('common.date')} value={date} onChangeText={setDate} />
          <DecimalField label={t('rate.perKg')} value={rate} onChangeText={setRate} />
          {current ? (
            <Text variant="bodySmall">{t('rate.current', { rate: formatRupees(current.ratePerKg), date: formatDate(current.date) })}</Text>
          ) : null}
          <Button mode="contained" onPress={save} disabled={!varietyId}>
            {t('common.save')}
          </Button>
        </SectionCard>
      ) : null}

      <Text variant="titleMedium">{t('rate.history')}</Text>
      {history.length === 0 ? <Text>{t('rate.empty')}</Text> : null}
      {history.map((r) => (
        <List.Item
          key={r.id}
          title={`${varietyName(byId(data.varieties, r.varietyId), lang)} · ${formatRupees(r.ratePerKg)}/KG`}
          description={formatDate(r.date)}
          left={(p) => <List.Icon {...p} icon="currency-inr" />}
        />
      ))}
    </Screen>
  );
}
