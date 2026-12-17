import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Snackbar, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/* ----------------------------------------------------------------- toast */

type Toast = (message: string) => void;
const ToastContext = createContext<Toast>(() => undefined);
export const useToast = (): Toast => useContext(ToastContext);

/* --------------------------------------------------------------- confirm */

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  destructive?: boolean;
}
type Confirm = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<Confirm>(async () => false);
export const useConfirm = (): Confirm => useContext(ConfirmContext);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [message, setMessage] = useState<string | undefined>();
  const [dialog, setDialog] = useState<ConfirmOptions | undefined>();
  const resolver = useRef<((value: boolean) => void) | undefined>(undefined);

  const toast = useCallback<Toast>((m) => setMessage(m), []);
  const confirm = useCallback<Confirm>(
    (options) =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve;
        setDialog(options);
      }),
    [],
  );

  const close = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = undefined;
    setDialog(undefined);
  };

  const toastValue = useMemo(() => toast, [toast]);
  return (
    <ToastContext.Provider value={toastValue}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        <Portal>
          <Dialog visible={dialog !== undefined} onDismiss={() => close(false)}>
            <Dialog.Title>{dialog?.title}</Dialog.Title>
            {dialog?.message ? (
              <Dialog.Content>
                <Text variant="bodyMedium">{dialog.message}</Text>
              </Dialog.Content>
            ) : null}
            <Dialog.Actions>
              <Button onPress={() => close(false)}>{t('common.cancel')}</Button>
              <Button
                mode="contained"
                buttonColor={dialog?.destructive ? '#B3261E' : undefined}
                onPress={() => close(true)}
              >
                {dialog?.confirmLabel ?? t('common.confirm')}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
        <Snackbar visible={message !== undefined} onDismiss={() => setMessage(undefined)} duration={4000}>
          {message}
        </Snackbar>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}

/* ----------------------------------------------------------- empty state */

export function EmptyState({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text variant="titleMedium" style={styles.center}>
        {title}
      </Text>
      {hint ? (
        <Text variant="bodyMedium" style={[styles.center, styles.hint]}>
          {hint}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', padding: 24, gap: 8 },
  center: { textAlign: 'center' },
  hint: { opacity: 0.7 },
});
