import { useState } from 'react';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { KV, SectionCard } from '@/components/Display';
import { EmptyState, useConfirm, useToast } from '@/components/Feedback';
import { Screen } from '@/components/Screen';
import { useCan, useData, useRun } from '@/hooks/useApp';
import { clearAllData, exportBackup, pickBackupFile, restoreBackup } from '@/services/export/exportService';
import { useSessionStore } from '@/stores/sessionStore';
import { formatDateTime } from '@/utils/dates';

export default function BackupScreen() {
  const { t } = useTranslation();
  const run = useRun();
  const toast = useToast();
  const confirm = useConfirm();
  const data = useData();
  const allowed = useCan('manageBackup');
  const lastBackupAt = useSessionStore((s) => s.settings.lastBackupAt);
  const [busy, setBusy] = useState(false);

  if (!allowed) {
    return (
      <Screen title={t('more.backup')}>
        <EmptyState title={t('common.noPermission')} />
      </Screen>
    );
  }

  const records =
    data.farms.length + data.harvests.length + data.thaars.length + data.settlements.length + data.payments.length;

  const doExport = async () => {
    setBusy(true);
    await run(exportBackup);
    setBusy(false);
  };

  const doRestore = async () => {
    const picked = await run(pickBackupFile);
    if (!picked?.picked) return;
    if (!picked.check.ok) {
      toast(`${t(picked.check.error)}${picked.check.detail ? ` (${picked.check.detail})` : ''}`);
      return;
    }
    const { check } = picked;
    const ok = await confirm({
      title: t('backup.restoreTitle'),
      message: t('backup.restoreMessage', {
        date: formatDateTime(check.backup.exportedAt),
        harvests: check.counts.harvests,
        thaars: check.counts.thaars,
      }),
      confirmLabel: t('backup.restore'),
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    const done = await run(async () => {
      await restoreBackup(check);
      return true;
    });
    setBusy(false);
    if (done) toast(t('backup.restored'));
  };

  const doClear = async () => {
    const first = await confirm({
      title: t('backup.clearTitle'),
      message: t('backup.clearMessage'),
      confirmLabel: t('common.continue'),
      destructive: true,
    });
    if (!first) return;
    const second = await confirm({
      title: t('backup.clearSureTitle'),
      message: t('backup.clearSureMessage'),
      confirmLabel: t('backup.clearAll'),
      destructive: true,
    });
    if (!second) return;
    const done = await run(async () => {
      await clearAllData();
      return true;
    });
    if (done) toast(t('backup.cleared'));
  };

  return (
    <Screen title={t('more.backup')}>
      <SectionCard title={t('backup.status')}>
        <KV label={t('backup.records')} value={String(records)} />
        <KV label={t('backup.lastBackup')} value={lastBackupAt ? formatDateTime(lastBackupAt) : t('backup.never')} />
      </SectionCard>

      <SectionCard title={t('backup.exportTitle')}>
        <Text variant="bodyMedium">{t('backup.exportHint')}</Text>
        <Button mode="contained" icon="export" onPress={doExport} loading={busy} disabled={busy}>
          {t('backup.export')}
        </Button>
      </SectionCard>

      <SectionCard title={t('backup.restoreTitle')}>
        <Text variant="bodyMedium">{t('backup.restoreHint')}</Text>
        <Button mode="outlined" icon="import" onPress={doRestore} disabled={busy}>
          {t('backup.restore')}
        </Button>
      </SectionCard>

      <SectionCard title={t('backup.limitsTitle')}>
        <Text variant="bodySmall">{`• ${t('backup.limit1')}`}</Text>
        <Text variant="bodySmall">{`• ${t('backup.limit2')}`}</Text>
        <Text variant="bodySmall">{`• ${t('backup.limit3')}`}</Text>
        <Text variant="bodySmall">{`• ${t('backup.limit4')}`}</Text>
      </SectionCard>

      <SectionCard title={t('backup.dangerTitle')}>
        <Button mode="outlined" textColor="#B3261E" icon="delete-forever" onPress={doClear} disabled={busy}>
          {t('backup.clearAll')}
        </Button>
      </SectionCard>
    </Screen>
  );
}
