import { router } from 'expo-router';
import { useState } from 'react';
import { Button, List, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { SectionCard, Row } from '@/components/Display';
import { SelectField, TextField, type Option } from '@/components/Fields';
import { Screen } from '@/components/Screen';
import { ROLES } from '@/constants/enums';
import { saveUser, selectUser } from '@/features/masters';
import { useActiveUser, useCan, useData, useRun } from '@/hooks/useApp';
import type { Role, User } from '@/types';

export default function Profiles() {
  const { t } = useTranslation();
  const run = useRun();
  const data = useData();
  const active = useActiveUser();
  const canManage = useCan('manageUsers');
  const isFirst = data.users.length === 0;

  const [editing, setEditing] = useState<User | undefined>();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('OWNER');
  const [linkedId, setLinkedId] = useState<string | undefined>();
  const [activeFlag, setActiveFlag] = useState(true);
  const [error, setError] = useState<string | undefined>();

  const formVisible = isFirst || showForm;
  const roleOptions: Option[] = ROLES.map((r) => ({ value: r, label: t(`role.${r}`) }));
  const linkOptions: Option[] =
    role === 'BROKER'
      ? data.brokers.map((b) => ({ value: b.id, label: b.name }))
      : role === 'INCHARGE'
        ? data.incharges.map((b) => ({ value: b.id, label: b.name }))
        : [];

  const reset = () => {
    setEditing(undefined);
    setShowForm(false);
    setName('');
    setPhone('');
    setRole('OWNER');
    setLinkedId(undefined);
    setActiveFlag(true);
    setError(undefined);
  };

  const startEdit = (u: User) => {
    setEditing(u);
    setShowForm(true);
    setName(u.name);
    setPhone(u.phone ?? '');
    setRole(u.role);
    setLinkedId(u.linkedId);
    setActiveFlag(u.active);
  };

  const save = async () => {
    if (name.trim() === '') {
      setError(t('err.nameRequired'));
      return;
    }
    const saved = await run(() =>
      saveUser({ id: editing?.id, name, phone, role, linkedId, active: activeFlag }),
    );
    if (!saved) return;
    const wasFirst = isFirst;
    reset();
    if (wasFirst) router.replace('/(tabs)');
  };

  const choose = async (u: User) => {
    const done = await run(async () => {
      await selectUser(u.id);
      return true;
    });
    if (done) router.replace('/(tabs)');
  };

  return (
    <Screen title={t('profiles.title')}>
      <Text variant="bodyMedium">{isFirst ? t('profiles.firstHint') : t('profiles.pickHint')}</Text>

      {data.users.map((u) => (
        <SectionCard key={u.id}>
          <List.Item
            title={u.name}
            description={`${t(`role.${u.role}`)}${u.phone ? ` · ${u.phone}` : ''}${u.active ? '' : ` · ${t('common.inactive')}`}`}
            titleStyle={u.id === active?.id ? { fontWeight: '700' } : undefined}
            left={(p) => <List.Icon {...p} icon={u.id === active?.id ? 'account-check' : 'account'} />}
            right={(p) => (canManage ? <List.Icon {...p} icon="pencil" /> : null)}
            onPress={() => (u.active ? choose(u) : canManage && startEdit(u))}
            onLongPress={() => canManage && startEdit(u)}
          />
          {canManage ? (
            <Button compact onPress={() => startEdit(u)}>
              {t('common.edit')}
            </Button>
          ) : null}
        </SectionCard>
      ))}

      {formVisible ? (
        <SectionCard title={editing ? t('profiles.edit') : isFirst ? t('profiles.createFirst') : t('profiles.add')}>
          <TextField label={t('common.name')} value={name} onChangeText={setName} error={error} />
          <TextField label={t('common.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          {isFirst ? (
            <Text variant="bodySmall">{t('profiles.firstRole')}</Text>
          ) : (
            <SelectField label={t('profiles.role')} value={role} options={roleOptions} onChange={(v) => setRole(v as Role)} />
          )}
          {!isFirst && (role === 'BROKER' || role === 'INCHARGE') ? (
            <SelectField
              label={t('profiles.linkedTo')}
              value={linkedId}
              options={linkOptions}
              onChange={setLinkedId}
              emptyLabel={t('profiles.noLinkOptions')}
            />
          ) : null}
          {editing ? (
            <Row>
              <Switch value={activeFlag} onValueChange={setActiveFlag} />
              <Text>{t('common.active')}</Text>
            </Row>
          ) : null}
          <Row>
            <Button mode="contained" onPress={save}>
              {t('common.save')}
            </Button>
            {!isFirst ? <Button onPress={reset}>{t('common.cancel')}</Button> : null}
          </Row>
          <Text variant="bodySmall" style={{ opacity: 0.7 }}>
            {t('profiles.notSecure')}
          </Text>
        </SectionCard>
      ) : canManage ? (
        <Button mode="outlined" icon="account-plus" onPress={() => setShowForm(true)}>
          {t('profiles.add')}
        </Button>
      ) : null}
    </Screen>
  );
}
