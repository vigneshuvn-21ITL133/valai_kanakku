import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Dialog, HelperText, List, Portal, RadioButton, TextInput } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { todayISO } from '@/utils/dates';

interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad' | 'phone-pad';
  multiline?: boolean;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  right?: React.ReactNode;
  onSubmitEditing?: () => void;
  /** Keep the keyboard open after submit (fast repeated entry). */
  keepFocus?: boolean;
}

export function TextField({ error, right, keepFocus, ...props }: TextFieldProps) {
  return (
    <View>
      <TextInput
        mode="outlined"
        error={!!error}
        right={right}
        submitBehavior={keepFocus ? 'submit' : undefined}
        {...props}
      />
      {error ? <HelperText type="error">{error}</HelperText> : null}
    </View>
  );
}

export const DecimalField = (props: Omit<TextFieldProps, 'keyboardType'>) => (
  <TextField {...props} keyboardType="decimal-pad" />
);

export function DateField(props: Omit<TextFieldProps, 'keyboardType' | 'right' | 'placeholder'>) {
  return (
    <TextField
      {...props}
      placeholder="YYYY-MM-DD"
      right={<TextInput.Icon icon="calendar-today" onPress={() => props.onChangeText(todayISO())} />}
    />
  );
}

export interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  error,
  disabled,
  emptyLabel,
}: {
  label: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  emptyLabel?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View>
      <Pressable disabled={disabled} onPress={() => setOpen(true)} accessibilityRole="button">
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            label={label}
            value={selected?.label ?? ''}
            editable={false}
            error={!!error}
            disabled={disabled}
            right={<TextInput.Icon icon="menu-down" />}
          />
        </View>
      </Pressable>
      {error ? <HelperText type="error">{error}</HelperText> : null}
      <Portal>
        <Dialog visible={open} onDismiss={() => setOpen(false)}>
          <Dialog.Title>{label}</Dialog.Title>
          <Dialog.ScrollArea style={styles.dialogScroll}>
            <ScrollView>
              {options.length === 0 ? (
                <List.Item title={emptyLabel ?? t('common.noOptions')} />
              ) : (
                <RadioButton.Group
                  value={value ?? ''}
                  onValueChange={(v) => {
                    onChange(v);
                    setOpen(false);
                  }}
                >
                  {options.map((o) => (
                    <RadioButton.Item key={o.value} label={o.label} value={o.value} disabled={o.disabled} />
                  ))}
                </RadioButton.Group>
              )}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setOpen(false)}>{t('common.cancel')}</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

/** A few mutually exclusive choices shown as wrapping chips. */
export function ChoiceChips({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Chip key={o.value} selected={o.value === value} showSelectedCheck onPress={() => onChange(o.value)} disabled={o.disabled}>
          {o.label}
        </Chip>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dialogScroll: { maxHeight: 340, paddingHorizontal: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
