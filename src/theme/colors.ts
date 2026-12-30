export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceHover: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  userBubble: string;
  userBubbleText: string;
  codeBg: string;
  citationBg: string;
  citationText: string;
  overlay: string;
}

export const darkColors: ThemeColors = {
  background: '#09090B',
  surface: '#111113',
  surfaceElevated: '#18181B',
  surfaceHover: '#222226',
  border: '#27272A',
  borderSubtle: '#1E1E22',
  text: '#FAFAFA',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  accent: '#E4E4E7',
  accentSoft: 'rgba(228, 228, 231, 0.12)',
  accentText: '#09090B',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.14)',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.14)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.14)',
  userBubble: '#1F1F23',
  userBubbleText: '#FAFAFA',
  codeBg: '#0F0F12',
  citationBg: 'rgba(59, 130, 246, 0.16)',
  citationText: '#93C5FD',
  overlay: 'rgba(0, 0, 0, 0.68)',
};

export const lightColors: ThemeColors = {
  background: '#FAFAFA',
  surface: '#FFFFFF',
  surfaceElevated: '#F4F4F5',
  surfaceHover: '#E4E4E7',
  border: '#E4E4E7',
  borderSubtle: '#F0F0F2',
  text: '#09090B',
  textSecondary: '#52525B',
  textMuted: '#71717A',
  accent: '#18181B',
  accentSoft: 'rgba(24, 24, 27, 0.08)',
  accentText: '#FAFAFA',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.1)',
  success: '#16A34A',
  successSoft: 'rgba(22, 163, 74, 0.1)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.1)',
  userBubble: '#18181B',
  userBubbleText: '#FAFAFA',
  codeBg: '#F4F4F5',
  citationBg: 'rgba(37, 99, 235, 0.1)',
  citationText: '#1D4ED8',
  overlay: 'rgba(0, 0, 0, 0.45)',
};

export function getThemeColors(mode: ThemeMode): ThemeColors {
  return mode === 'dark' ? darkColors : lightColors;
}
