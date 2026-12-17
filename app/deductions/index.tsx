import { useState } from 'react';
import { Button, List, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Row, SectionCard } from '@/components/Display';
import { DecimalField, SelectField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { saveDeductionRule } from '@/features/masters';
import { byId } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import type { DeductionRule } from '@/types';

export default function Deductions() {
  const { t } = useTranslation();
  const run = useRun();
  const data = useData();
  const canManage = useCan('manageDeductions');

  const [editing, setEditing] = useState<DeductionRule | undefined>();
  const [name, setName] = useState('');
  const [brokerId, setBrokerId] = useState<string | undefined>();
  const [kg, setKg] = useState('');

  const reset = () => {
    setEditing(undefined);
    setName('');
    setBrokerId(undefined);
    setKg('');
  };

  const save = async () => {
    const saved = await run(() => saveDeductionRule({ id: editing?.id, name, brokerId, kgPerThaar: kg }));
    if (saved) reset();
  };

  return (
    <Screen title={t('more.deductions')}>
      <Text variant="bodyMedium">{t('deduction.hint')}</Text>

      {canManage ? (
        <SectionCard title={editing ? t('common.edit') : t('common.add')}>
          <TextField label={t('deduction.ruleName')} value={name} onChangeText={setName} />
          <SelectField
            label={t('deduction.broker')}
            value={brokerId}
            options={[
              { value: '', label: t('deduction.anyBroker') },
              ...data.brokers.map((b) => ({ value: b.id, label: b.name })),
            ]}
            onChange={(v) => setBrokerId(v === '' ? undefined : v)}
          />
          <DecimalField label={t('deduction.kgPerThaar')} value={kg} onChangeText={setKg} />
          <Row>
            <Button mode="contained" onPress={save}>
              {t('common.save')}
            </Button>
            {editing ? <Button onPress={reset}>{t('common.cancel')}</Button> : null}
          </Row>
        </SectionCard>
      ) : null}

      {data.deductionRules.length === 0 ? <Text>{t('deduction.empty')}</Text> : null}
      {data.deductionRules.map((r) => (
        <List.Item
          key={r.id}
          title={`${r.name} · ${r.kgPerThaar} KG`}
          description={byId(data.brokers, r.brokerId)?.name ?? t('deduction.anyBroker')}
          titleStyle={r.active ? undefined : { opacity: 0.5 }}
          onPress={
            canManage
              ? () => {
                  setEditing(r);
                  setName(r.name);
                  setBrokerId(r.brokerId);
                  setKg(r.kgPerThaar);
                }
              : undefined
          }
          right={() =>
            canManage ? (
              <Switch value={r.active} onValueChange={(active) => void run(() => saveDeductionRule({ ...r, active }))} />
            ) : null
          }
        />
      ))}
    </Screen>
  );
}
