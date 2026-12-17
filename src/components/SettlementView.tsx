import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatKg, formatRupees } from '@/calculations/decimal';
import type { SettlementSnapshot } from '@/types';
import { KV, SectionCard } from './Display';

/** Read-only, step-by-step view of a settlement calculation. */
export function SettlementView({ snapshot: n }: { snapshot: SettlementSnapshot }) {
  const { t } = useTranslation();
  return (
    <>
      <SectionCard title={t('settlement.weighing')}>
        {n.slots.map((s) => (
          <KV
            key={s.slotNo}
            label={`${t('slot.slot')} ${String(s.slotNo).padStart(2, '0')} (${s.thaarCount} ${t('common.thaars')})`}
            value={`${formatKg(s.grossKg)} → ${formatKg(s.netKg)}`}
          />
        ))}
        <KV label={t('settlement.totalSlots')} value={String(n.slotCount)} />
        <KV label={t('settlement.totalThaars')} value={String(n.thaarCount)} />
        <KV label={t('settlement.grossWeight')} value={formatKg(n.grossKg)} />
        <KV label={`${t('deduction.kgPerThaar')} (${n.kgPerThaar} × ${n.thaarCount})`} value={`- ${formatKg(n.slotDeductionKg)}`} />
        {n.manualAdjustmentKg !== '0' ? <KV label={t('deduction.manual')} value={`- ${formatKg(n.manualAdjustmentKg)}`} /> : null}
        <KV label={t('settlement.netWeight')} value={formatKg(n.netKg)} bold />
      </SectionCard>

      <SectionCard title={t('settlement.amounts')}>
        <KV label={t('rate.perKg')} value={formatRupees(n.ratePerKg)} />
        <KV label={t('settlement.bananaValue')} value={formatRupees(n.bananaValue)} bold />
        <KV label={t('commission.broker')} value={`- ${formatRupees(n.brokerCommission)}`} />
        <KV label={t('commission.incharge')} value={`- ${formatRupees(n.inchargeCommission)}`} />
        <KV label={t('settlement.farmerExpenses')} value={`- ${formatRupees(n.farmerExpenses)}`} />
        {n.farmerCredits !== '0.00' ? <KV label={t('settlement.credits')} value={`+ ${formatRupees(n.farmerCredits)}`} /> : null}
        <KV label={t('settlement.finalAmount')} value={formatRupees(n.finalAmount)} bold valueColor={n.finalAmount.startsWith('-') ? '#B3261E' : '#2E7D32'} />
      </SectionCard>

      {n.expenses.length > 0 ? (
        <SectionCard title={t('expense.title')}>
          {n.expenses.map((e) => (
            <KV
              key={e.id}
              label={`${t(`expenseCategory.${e.category}`)} · ${t(`allocation.${e.allocation}`)}`}
              value={formatRupees(e.amount)}
            />
          ))}
          <KV label={t('settlement.brokerNet')} value={formatRupees(n.brokerNetCommission)} />
          <KV label={t('settlement.inchargeNet')} value={formatRupees(n.inchargeNetCommission)} />
        </SectionCard>
      ) : null}

      {n.warnings.map((w) => (
        <Text key={w} style={{ color: '#B3261E' }}>
          {t(w)}
        </Text>
      ))}
    </>
  );
}
