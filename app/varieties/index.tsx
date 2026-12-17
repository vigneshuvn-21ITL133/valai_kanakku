import { useState } from 'react';
import { Button, Chip, List, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { Row, SectionCard } from '@/components/Display';
import { TextField } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { COMMON_VARIETIES } from '@/constants/varieties';
import { saveVariety } from '@/features/masters';
import { useCan, useData, useLang, useRun } from '@/hooks/useApp';
import type { Variety } from '@/types';

export default function Varieties() {
  const { t } = useTranslation();
  const run = useRun();
  const data = useData();
  const lang = useLang();
  const canManage = useCan('manageMasters');

  const [editing, setEditing] = useState<Variety | undefined>();
  const [nameEn, setNameEn] = useState('');
  const [nameTa, setNameTa] = useState('');

  const reset = () => {
    setEditing(undefined);
    setNameEn('');
    setNameTa('');
  };

  const save = async () => {
    const saved = await run(() => saveVariety({ id: editing?.id, nameEn, nameTa }));
    if (saved) reset();
  };

  const suggestions = COMMON_VARIETIES.filter(
    (c) => !data.varieties.some((v) => v.nameEn.toLowerCase() === c.nameEn.toLowerCase()),
  );

  return (
    <Screen title={t('more.varieties')}>
      {canManage ? (
        <SectionCard title={editing ? t('variety.edit') : t('variety.add')}>
          <TextField label={t('variety.nameEn')} value={nameEn} onChangeText={setNameEn} />
          <TextField label={t('variety.nameTa')} value={nameTa} onChangeText={setNameTa} />
          <Row>
            <Button mode="contained" onPress={save}>
              {t('common.save')}
            </Button>
            {editing ? <Button onPress={reset}>{t('common.cancel')}</Button> : null}
          </Row>
        </SectionCard>
      ) : null}

      {canManage && suggestions.length > 0 ? (
        <SectionCard title={t('variety.suggestions')}>
          <Text variant="bodySmall">{t('variety.suggestionsHint')}</Text>
          <Row>
            {suggestions.map((s) => (
              <Chip key={s.nameEn} icon="plus" onPress={() => run(() => saveVariety(s))}>
                {lang === 'ta' ? s.nameTa : s.nameEn}
              </Chip>
            ))}
          </Row>
        </SectionCard>
      ) : null}

      {data.varieties.map((v) => (
        <List.Item
          key={v.id}
          title={lang === 'ta' && v.nameTa ? v.nameTa : v.nameEn}
          description={lang === 'ta' ? v.nameEn : (v.nameTa ?? '')}
          titleStyle={v.active ? undefined : { opacity: 0.5 }}
          onPress={
            canManage
              ? () => {
                  setEditing(v);
                  setNameEn(v.nameEn);
                  setNameTa(v.nameTa ?? '');
                }
              : undefined
          }
          right={() =>
            canManage ? (
              <Switch value={v.active} onValueChange={(active) => void run(() => saveVariety({ ...v, active }))} />
            ) : null
          }
        />
      ))}
    </Screen>
  );
}
