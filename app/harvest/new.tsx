import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { CommissionEditor } from '@/components/CommissionEditor';
import { SectionCard } from '@/components/Display';
import { EmptyState, useToast } from '@/components/Feedback';
import { DateField, DecimalField, SelectField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { createHarvest } from '@/features/harvest';
import { activeRateFor, byId, defaultRuleForBroker, varietyName } from '@/features/queries';
import { useCan, useData, useLang, useRun } from '@/hooks/useApp';
import type { CommissionConfig } from '@/types';
import { isValidDate, todayISO } from '@/utils/dates';

const NONE: CommissionConfig = { method: 'FIXED', value: '0' };

export default function NewHarvest() {
  const { t } = useTranslation();
  const run = useRun();
  const toast = useToast();
  const data = useData();
  const lang = useLang();
  const allowed = useCan('createHarvest');

  const [farmId, setFarmId] = useState<string | undefined>(data.farms.length === 1 ? data.farms[0].id : undefined);
  const [date, setDate] = useState(todayISO());
  const [varietyId, setVarietyId] = useState<string | undefined>();
  const [brokerId, setBrokerId] = useState<string | undefined>();
  const [inchargeId, setInchargeId] = useState<string | undefined>();
  const [cuttingTeam, setCuttingTeam] = useState('');
  const [notes, setNotes] = useState('');
  const [rate, setRate] = useState('');
  const [rateTouched, setRateTouched] = useState(false);
  const [ruleId, setRuleId] = useState<string | undefined>();
  const [kg, setKg] = useState('');
  const [brokerCommission, setBrokerCommission] = useState<CommissionConfig>(NONE);
  const [inchargeCommission, setInchargeCommission] = useState<CommissionConfig>(NONE);

  const farm = byId(data.farms, farmId);

  // Prefill from rate history unless the user typed a rate.
  const prefillRate = (vId: string | undefined, d: string) => {
    if (rateTouched || !vId || !isValidDate(d)) return;
    setRate(activeRateFor(data, vId, d)?.ratePerKg ?? '');
  };

  const pickVariety = (id: string) => {
    setVarietyId(id);
    prefillRate(id, date);
  };

  const pickDate = (d: string) => {
    setDate(d);
    prefillRate(varietyId, d);
  };

  const pickBroker = (id: string) => {
    setBrokerId(id);
    const rule = defaultRuleForBroker(data, id);
    if (rule) {
      setRuleId(rule.id);
      setKg(rule.kgPerThaar);
    }
    const cfg = byId(data.brokers, id)?.defaultCommission;
    if (cfg) setBrokerCommission(cfg);
  };

  const pickIncharge = (id: string) => {
    setInchargeId(id);
    const cfg = byId(data.incharges, id)?.defaultCommission;
    if (cfg) setInchargeCommission(cfg);
  };

  const pickRule = (id: string) => {
    if (id === '') {
      setRuleId(undefined);
      return;
    }
    setRuleId(id);
    const rule = byId(data.deductionRules, id);
    if (rule) setKg(rule.kgPerThaar);
  };

  const prerequisitesMissing =
    data.farms.length === 0 ||
    data.varieties.filter((v) => v.active).length === 0 ||
    data.brokers.filter((b) => b.active).length === 0 ||
    data.incharges.filter((i) => i.active).length === 0;

  if (!allowed) {
    return (
      <Screen title={t('harvest.new')}>
        <EmptyState title={t('common.noPermission')} />
      </Screen>
    );
  }
  if (prerequisitesMissing) {
    return (
      <Screen title={t('harvest.new')}>
        <EmptyState title={t('setup.title')} hint={t('setup.hint')}>
          <Button mode="outlined" onPress={() => router.replace('/(tabs)')}>
            {t('nav.home')}
          </Button>
        </EmptyState>
      </Screen>
    );
  }

  const save = async () => {
    if (!farmId || !varietyId || !brokerId || !inchargeId) {
      toast(t('err.selectAll'));
      return;
    }
    const harvest = await run(() =>
      createHarvest({
        farmId,
        date,
        varietyId,
        brokerId,
        inchargeId,
        cuttingTeam,
        notes,
        ratePerKg: rate,
        kgPerThaar: kg === '' ? '0' : kg,
        deductionRuleId: ruleId,
        brokerCommission,
        inchargeCommission,
      }),
    );
    if (harvest) router.replace(`/harvest/${harvest.id}`);
  };

  const rules = data.deductionRules.filter((r) => r.active && (!r.brokerId || r.brokerId === brokerId));

  return (
    <Screen
      title={t('harvest.new')}
      footer={
        <Button mode="contained" icon="check" onPress={save}>
          {t('harvest.start')}
        </Button>
      }
    >
      <SectionCard title={t('harvest.basics')}>
        <SelectField
          label={t('harvest.farm')}
          value={farmId}
          options={data.farms.map((f) => ({ value: f.id, label: f.name }))}
          onChange={setFarmId}
        />
        {farm ? <Text variant="bodySmall">{`${t('harvest.farmOwner')}: ${farm.ownerName}`}</Text> : null}
        <DateField label={t('harvest.date')} value={date} onChangeText={pickDate} />
        <SelectField
          label={t('harvest.variety')}
          value={varietyId}
          options={data.varieties.filter((v) => v.active).map((v) => ({ value: v.id, label: varietyName(v, lang) }))}
          onChange={pickVariety}
        />
        <SelectField
          label={t('harvest.broker')}
          value={brokerId}
          options={data.brokers.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))}
          onChange={pickBroker}
        />
        <SelectField
          label={t('harvest.incharge')}
          value={inchargeId}
          options={data.incharges.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))}
          onChange={pickIncharge}
        />
        <TextField label={t('harvest.cuttingTeam')} value={cuttingTeam} onChangeText={setCuttingTeam} />
        <TextField label={t('common.notes')} value={notes} onChangeText={setNotes} multiline />
      </SectionCard>

      <SectionCard title={t('harvest.rateAndDeduction')}>
        <DecimalField
          label={t('rate.perKg')}
          value={rate}
          onChangeText={(v) => {
            setRate(v);
            setRateTouched(true);
          }}
        />
        <SelectField
          label={t('harvest.deductionRule')}
          value={ruleId ?? ''}
          options={[{ value: '', label: t('harvest.customDeduction') }, ...rules.map((r) => ({ value: r.id, label: `${r.name} (${r.kgPerThaar} KG)` }))]}
          onChange={pickRule}
        />
        <DecimalField
          label={t('deduction.kgPerThaar')}
          value={kg}
          onChangeText={(v) => {
            setKg(v);
            setRuleId(undefined);
          }}
        />
        <Text variant="bodySmall">{t('harvest.snapshotHint')}</Text>
      </SectionCard>

      <CommissionEditor title={t('commission.broker')} value={brokerCommission} onChange={setBrokerCommission} />
      <CommissionEditor title={t('commission.incharge')} value={inchargeCommission} onChange={setInchargeCommission} />
    </Screen>
  );
}
