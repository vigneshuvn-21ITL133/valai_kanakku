import { useState } from 'react';
import { Button, List, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { COMMISSION_METHODS } from '@/calculations/commission';
import { Row, SectionCard } from '@/components/Display';
import { ChoiceChips, DecimalField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { saveBroker, saveIncharge } from '@/features/masters';
import { useCan, useData, useRun } from '@/hooks/useApp';
import type { Broker, CommissionMethod, Incharge } from '@/types';

type Kind = 'BROKER' | 'INCHARGE';

export default function People() {
  const { t } = useTranslation();
  const run = useRun();
  const data = useData();
  const canManage = useCan('manageMasters');

  const [kind, setKind] = useState<Kind>('BROKER');
  const [editing, setEditing] = useState<Broker | Incharge | undefined>();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState<CommissionMethod>('FIXED');
  const [value, setValue] = useState('');

  const list = kind === 'BROKER' ? data.brokers : data.incharges;

  const reset = () => {
    setEditing(undefined);
    setName('');
    setPhone('');
    setMethod('FIXED');
    setValue('');
  };

  const save = async () => {
    const input = {
      id: editing?.id,
      name,
      phone,
      defaultCommission: value.trim() === '' ? undefined : { method, value },
    };
    const saved = await run(() => (kind === 'BROKER' ? saveBroker(input) : saveIncharge(input)));
    if (saved) reset();
  };

  const edit = (p: Broker | Incharge) => {
    setEditing(p);
    setName(p.name);
    setPhone(p.phone ?? '');
    setMethod(p.defaultCommission?.method ?? 'FIXED');
    setValue(p.defaultCommission?.value ?? '');
  };

  return (
    <Screen title={t('more.people')}>
      <ChoiceChips
        value={kind}
        options={[
          { value: 'BROKER', label: t('role.BROKER') },
          { value: 'INCHARGE', label: t('role.INCHARGE') },
        ]}
        onChange={(v) => {
          setKind(v as Kind);
          reset();
        }}
      />

      {canManage ? (
        <SectionCard title={editing ? t('common.edit') : t('common.add')}>
          <TextField label={t('common.name')} value={name} onChangeText={setName} />
          <TextField label={t('common.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Text variant="labelLarge">{t('commission.default')}</Text>
          <ChoiceChips
            value={method}
            options={COMMISSION_METHODS.map((m) => ({ value: m, label: t(`commissionMethod.${m}`) }))}
            onChange={(v) => setMethod(v as CommissionMethod)}
          />
          <DecimalField label={t('commission.value')} value={value} onChangeText={setValue} />
          <Row>
            <Button mode="contained" onPress={save}>
              {t('common.save')}
            </Button>
            {editing ? <Button onPress={reset}>{t('common.cancel')}</Button> : null}
          </Row>
        </SectionCard>
      ) : null}

      {list.length === 0 ? <Text>{t('people.empty')}</Text> : null}
      {list.map((p) => (
        <List.Item
          key={p.id}
          title={p.name}
          description={[
            p.phone,
            p.defaultCommission ? `${t(`commissionMethod.${p.defaultCommission.method}`)}: ${p.defaultCommission.value}` : undefined,
          ]
            .filter(Boolean)
            .join(' · ')}
          titleStyle={p.active ? undefined : { opacity: 0.5 }}
          onPress={canManage ? () => edit(p) : undefined}
          right={() =>
            canManage ? (
              <Switch
                value={p.active}
                onValueChange={(active) =>
                  void run(() =>
                    kind === 'BROKER'
                      ? saveBroker({ ...p, active })
                      : saveIncharge({ ...p, active }),
                  )
                }
              />
            ) : null
          }
        />
      ))}
    </Screen>
  );
}
