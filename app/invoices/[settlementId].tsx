import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Button, List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { formatRupees } from '@/calculations/decimal';
import { KV, SectionCard } from '@/components/Display';
import { EmptyState } from '@/components/Feedback';
import { ChoiceChips } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { byId } from '@/features/queries';
import { useData, useLang, useRun } from '@/hooks/useApp';
import { generateInvoice, printInvoice, shareInvoice } from '@/services/invoice/invoiceService';
import type { InvoiceLanguage } from '@/types';
import { formatDateTime } from '@/utils/dates';

export default function InvoiceForSettlement() {
  const { t } = useTranslation();
  const { settlementId } = useLocalSearchParams<{ settlementId: string }>();
  const data = useData();
  const run = useRun();
  const appLang = useLang();
  const [language, setLanguage] = useState<InvoiceLanguage>(appLang);
  const [busy, setBusy] = useState(false);

  const settlement = byId(data.settlements, settlementId);
  if (!settlement) {
    return (
      <Screen title={t('invoice.title')}>
        <EmptyState title={t('err.notFound')} />
      </Screen>
    );
  }

  const invoices = data.invoices
    .filter((i) => i.settlementId === settlement.id)
    .sort((a, b) => b.revision - a.revision);
  const approved = settlement.status === 'APPROVED';

  const create = async () => {
    setBusy(true);
    const invoice = await run(() => generateInvoice(settlement.id, language));
    setBusy(false);
    if (invoice) await run(() => shareInvoice(invoice));
  };

  return (
    <Screen
      title={`${settlement.parties.harvestCode} · ${t('invoice.title')}`}
      footer={
        approved ? (
          <Button mode="contained" icon="file-pdf-box" loading={busy} disabled={busy} onPress={create}>
            {t('invoice.generateAndShare')}
          </Button>
        ) : undefined
      }
    >
      <SectionCard>
        <KV label={t('harvest.farm')} value={settlement.parties.farmName} />
        <KV label={t('settlement.finalAmount')} value={formatRupees(settlement.snapshot.finalAmount)} bold />
      </SectionCard>

      {!approved ? <Text style={{ color: '#B3261E' }}>{t('err.notApproved')}</Text> : null}

      {approved ? (
        <SectionCard title={t('invoice.language')}>
          <ChoiceChips
            value={language}
            options={[
              { value: 'en', label: 'English' },
              { value: 'ta', label: 'தமிழ்' },
              { value: 'both', label: t('invoice.bilingual') },
            ]}
            onChange={(v) => setLanguage(v as InvoiceLanguage)}
          />
          <Text variant="bodySmall">{t('invoice.whatsappHint')}</Text>
        </SectionCard>
      ) : null}

      <Text variant="titleMedium">{t('invoice.history')}</Text>
      {invoices.length === 0 ? <Text>{t('invoice.empty')}</Text> : null}
      {invoices.map((inv) => (
        <SectionCard key={inv.id}>
          <List.Item
            title={`${inv.number} · ${inv.language === 'both' ? t('invoice.bilingual') : inv.language === 'ta' ? 'தமிழ்' : 'English'}`}
            description={`${t('invoice.revision')} ${inv.revision} · ${formatDateTime(inv.createdAt)}`}
          />
          <Button icon="share-variant" onPress={() => run(() => shareInvoice(inv))}>
            {t('invoice.share')}
          </Button>
          <Button icon="printer" onPress={() => run(() => printInvoice(inv))}>
            {t('invoice.print')}
          </Button>
        </SectionCard>
      ))}
    </Screen>
  );
}
