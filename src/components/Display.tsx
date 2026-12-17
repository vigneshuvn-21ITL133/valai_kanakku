import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Chip, Text } from 'react-native-paper';
import { tone as tones, type Tone } from '@/constants/theme';

export function SectionCard({
  title,
  right,
  children,
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card mode="outlined" style={styles.card}>
      <Card.Content style={styles.cardContent}>
        {title || right ? (
          <View style={styles.cardHeader}>
            <Text variant="titleMedium" style={styles.flex}>
              {title}
            </Text>
            {right}
          </View>
        ) : null}
        {children}
      </Card.Content>
    </Card>
  );
}

/** Label on the left, value on the right. */
export function KV({
  label,
  value,
  bold,
  valueColor,
}: {
  label: string;
  value: string;
  bold?: boolean;
  valueColor?: string;
}) {
  return (
    <View style={styles.kv}>
      <Text variant="bodyMedium" style={[styles.kvLabel, bold && styles.bold]}>
        {label}
      </Text>
      <Text variant="bodyMedium" style={[styles.kvValue, bold && styles.bold, valueColor ? { color: valueColor } : null]}>
        {value}
      </Text>
    </View>
  );
}

export function StatusChip({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return (
    <Chip compact style={{ backgroundColor: `${tones[tone]}22`, alignSelf: 'flex-start' }} textStyle={{ color: tones[tone] }}>
      {label}
    </Chip>
  );
}

export function StatTile({ label, value, tone }: { label: string; value: string; tone?: Tone }) {
  return (
    <Card mode="contained" style={styles.tile}>
      <Card.Content>
        <Text variant="headlineSmall" style={tone ? { color: tones[tone] } : undefined}>
          {value}
        </Text>
        <Text variant="bodySmall" style={styles.muted}>
          {label}
        </Text>
      </Card.Content>
    </Card>
  );
}

export function Row({ children, gap = 8 }: { children: ReactNode; gap?: number }) {
  return <View style={[styles.row, { gap }]}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { backgroundColor: '#FFFFFF' },
  cardContent: { gap: 8 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  kvLabel: { flex: 1, opacity: 0.8 },
  kvValue: { flexShrink: 1, textAlign: 'right' },
  bold: { fontWeight: '700', opacity: 1 },
  tile: { flexGrow: 1, flexBasis: '45%' },
  muted: { opacity: 0.7 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
