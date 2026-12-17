import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { CommissionEditor } from '@/components/CommissionEditor';
import { SectionCard } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { DecimalField, SelectField, TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { updateHarvestTerms } from '@/features/harvest';
import { byId, commissionsOf, isHarvestLocked } from '@/features/queries';
import { useCan, useData, useRun } from '@/hooks/useApp';
import type { CommissionConfig } from '@/types';

const NONE: CommissionConfig = { method: 'FIXED', value: '0' };

export default function EditTerms() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const run = useRun();
  const data = useData();
  const canEdit = useCan('editHarvestTerms');
  const canAdjust = useCan('manualAdjust');
  const harvest = byId(data.harvests, id);
  const locked = harvest ? isHarvestLocked(data, harvest.id) : true;

  const [rate, setRate] = useState('');
  const [kg, setKg] = useState('');
  const [ruleId, setRuleId] = useState<string | undefined>();
  const [team, setTeam] = useState('');
  const [notes, setNotes] = useState('');
  const [adjust, setAdjust] = useState('0');
  const [reason, setReason] = useState('');
  const [broker, setBroker] = useState<CommissionConfig>(NONE);
  const [incharge, setIncharge] = useState<CommissionConfig>(NONE);

  useEffect(() => {
    if (!harvest) return;
    const c = commissionsOf(data, harvest.id);
    setRate(harvest.ratePerKg);
    setKg(harvest.deduction.kgPerThaar);
    setRuleId(harvest.deduction.ruleId);
    setTeam(harvest.cuttingTeam ?? '');
    setNotes(harvest.notes ?? '');
    setAdjust(harvest.manualAdjustmentKg);
    setReason(harvest.manualAdjustmentReason ?? '');
    setBroker(c.broker ? { method: c.broker.method, value: c.broker.value } : NONE);
    setIncharge(c.incharge ? { method: c.incharge.method, value: c.incharge.value } : NONE);
    // hydrate once per harvest, not on every data change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harvest?.id]);

  if (!harvest) {
    return (
      <Screen title={t('harvest.editTerms')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }
  const disabled = !canEdit || locked;

  const save = async () => {
    const done = await run(() =>
      updateHarvestTerms(harvest.id, {
        ratePerKg: rate,
        kgPerThaar: kg,
        deductionRuleId: ruleId,
        cuttingTeam: team,
        notes,
        brokerCommission: broker,
        inchargeCommission: incharge,
        ...(canAdjust ? { manualAdjustmentKg: adjust, manualAdjustmentReason: reason } : {}),
      }),
    );
    if (done) router.back();
  };

  const rules = data.deductionRules.filter((r) => r.active && (!r.brokerId || r.brokerId === harvest.brokerId));

  return (
    <Screen
      title={t('harvest.editTerms')}
      footer={
        <Button mode="contained" onPress={save} disabled={disabled}>
          {t('common.save')}
        </Button>
      }
    >
      {locked ? <Text style={{ color: '#B3261E' }}>{t('err.harvestLocked')}</Text> : null}
      <SectionCard title={t('harvest.rateAndDeduction')}>
        <DecimalField label={t('rate.perKg')} value={rate} onChangeText={setRate} disabled={disabled} />
        <SelectField
          label={t('harvest.deductionRule')}
          value={ruleId ?? ''}
          disabled={disabled}
          options={[{ value: '', label: t('harvest.customDeduction') }, ...rules.map((r) => ({ value: r.id, label: `${r.name} (${r.kgPerThaar} KG)` }))]}
          onChange={(v) => {
            if (v === '') return setRuleId(undefined);
            setRuleId(v);
            const rule = byId(data.deductionRules, v);
            if (rule) setKg(rule.kgPerThaar);
          }}
        />
        <DecimalField
          label={t('deduction.kgPerThaar')}
          value={kg}
          disabled={disabled}
          onChangeText={(v) => {
            setKg(v);
            setRuleId(undefined);
          }}
        />
      </SectionCard>

      {canAdjust ? (
        <SectionCard title={t('deduction.manual')}>
          <Text variant="bodySmall">{t('deduction.manualHint')}</Text>
          <TextField label={t('deduction.manualKg')} value={adjust} onChangeText={setAdjust} keyboardType="decimal-pad" disabled={disabled} />
          <TextField label={t('common.reason')} value={reason} onChangeText={setReason} disabled={disabled} />
        </SectionCard>
      ) : null}

      <CommissionEditor title={t('commission.broker')} value={broker} onChange={setBroker} disabled={disabled} />
      <CommissionEditor title={t('commission.incharge')} value={incharge} onChange={setIncharge} disabled={disabled} />

      <SectionCard>
        <TextField label={t('harvest.cuttingTeam')} value={team} onChangeText={setTeam} disabled={disabled} />
        <TextField label={t('common.notes')} value={notes} onChangeText={setNotes} multiline disabled={disabled} />
      </SectionCard>
    </Screen>
  );
}
