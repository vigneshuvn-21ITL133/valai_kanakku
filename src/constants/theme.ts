import { MD3LightTheme, type MD3Theme } from 'react-native-paper';

/** Banana-leaf green with a banana-yellow accent; large touch targets for field use. */
export const theme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 3,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#2E7D32',
    onPrimary: '#FFFFFF',
    primaryContainer: '#C8E6C9',
    onPrimaryContainer: '#0B3D0F',
    secondary: '#B88A00',
    secondaryContainer: '#FFF1B8',
    onSecondaryContainer: '#3D2E00',
    background: '#FFFDF2',
    surface: '#FFFFFF',
    surfaceVariant: '#F1F5E6',
    error: '#B3261E',
  },
};

export const tone = {
  success: '#2E7D32',
  warning: '#B88A00',
  danger: '#B3261E',
  neutral: '#5F6B5F',
} as const;

export type Tone = keyof typeof tone;
