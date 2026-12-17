import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { COMMISSION_METHODS } from '@/calculations/commission';
import type { CommissionConfig, CommissionMethod } from '@/types';
import { SectionCard } from './Display';
import { ChoiceChips, DecimalField } from './Fields';

/** Pick a commission method and value (fixed, per KG, per Thaar or percentage). */
export function CommissionEditor({
  title,
  value,
  onChange,
  disabled,
  preview,
}: {
  title: string;
  value: CommissionConfig;
  onChange: (next: CommissionConfig) => void;
  disabled?: boolean;
  /** Calculated amount shown under the inputs. */
  preview?: string;
}) {
  const { t } = useTranslation();
  const unit: Record<CommissionMethod, string> = {
    FIXED: '₹',
    PER_KG: '₹/KG',
    PER_THAAR: '₹/' + t('common.thaar'),
    PERCENT: '%',
  };
  return (
    <SectionCard title={title}>
      <ChoiceChips
        value={value.method}
        options={COMMISSION_METHODS.map((m) => ({ value: m, label: t(`commissionMethod.${m}`), disabled }))}
        onChange={(m) => onChange({ ...value, method: m as CommissionMethod })}
      />
      <DecimalField
        label={`${t('commission.value')} (${unit[value.method]})`}
        value={value.value}
        onChangeText={(v) => onChange({ ...value, value: v })}
        disabled={disabled}
      />
      {preview ? <Text variant="bodyMedium">{`${t('commission.calculated')}: ${preview}`}</Text> : null}
    </SectionCard>
  );
}
