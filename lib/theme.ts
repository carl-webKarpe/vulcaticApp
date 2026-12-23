import { useColorScheme } from 'react-native';

/**
 * Vulcatic design system — 90% neutral surfaces, 10% brand accents:
 *  - Emerald #00B14F: primary CTAs & live status
 *  - Warm Amber #FFB300: high-priority roadside CTA
 *  - Coral #E11D48: vulcanizing shops & critical alerts
 *  - Slate Ink #0F172A: crisp typography (Plus Jakarta Sans)
 */
export const brand = {
  orange: '#E11D48',
  green: '#00B14F',
  ink: '#0F172A',
};

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

type Tint = { bg: string; fg: string };
export type TintName = 'green' | 'coral' | 'amber' | 'blue';
type Gradient = [string, string, string];
type Gradient2 = [string, string];

/** Subtle elevation for cards and sheets. */
const shadow = (color: string, opacity: number, radius: number, y: number, elevation: number) => ({
  shadowColor: color,
  shadowOpacity: opacity,
  shadowRadius: radius,
  shadowOffset: { width: 0, height: y },
  elevation,
});

const light = {
  scheme: 'light' as 'light' | 'dark',
  fonts,
  background: '#F5F7F9',
  card: '#FFFFFF',
  surface: '#F0F3F6',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  skeleton: '#E8EDF2',
  primary: '#00B14F',
  onPrimary: '#FFFFFF',
  primaryGradient: ['#00B14F', '#009E44'] as Gradient2,
  sunGradient: ['#FFB300', '#F59E0B'] as Gradient2,
  accent: '#008E3F',
  accentSoft: '#ECFDF5',
  sun: '#FFB300',
  onSun: '#0F172A',
  success: '#008E3F',
  successSoft: '#ECFDF5',
  danger: '#E11D48',
  dangerSoft: '#FFF1F2',
  shadows: {
    card: shadow('#0F172A', 0.04, 10, 2, 1),
    float: shadow('#0F172A', 0.1, 16, 4, 6),
    primary: shadow('#0F172A', 0.08, 8, 2, 2),
    sun: shadow('#0F172A', 0.08, 8, 2, 2),
  },
  hero: ['#0F3D2E', '#0D5A3E', '#008E44'] as Gradient,
  onHero: '#FFFFFF',
  onHeroMuted: 'rgba(255,255,255,0.84)',
  sky: ['#0F3D2E', '#0D5A3E', '#008E44'] as Gradient,
  sea: ['#00B14F', '#0D9488'],
  tints: {
    green: { bg: '#ECFDF5', fg: '#047857' },
    coral: { bg: '#FFF1F2', fg: '#BE123C' },
    amber: { bg: '#FFFBEB', fg: '#B45309' },
    blue: { bg: '#F0F9FF', fg: '#0369A1' },
  } as Record<TintName, Tint>,
};

const dark: typeof light = {
  scheme: 'dark',
  fonts,
  background: '#0D131F',
  card: '#161E2E',
  surface: '#1E283C',
  text: '#F8FAFC',
  muted: '#94A3B8',
  border: '#26324A',
  skeleton: '#1E293B',
  primary: '#00B14F',
  onPrimary: '#FFFFFF',
  primaryGradient: ['#00B14F', '#009E44'],
  sunGradient: ['#FFB300', '#F59E0B'],
  accent: '#34D399',
  accentSoft: '#0D2E23',
  sun: '#FFB300',
  onSun: '#0F172A',
  success: '#34D399',
  successSoft: '#0D2E23',
  danger: '#FB7185',
  dangerSoft: '#351420',
  shadows: {
    card: shadow('#000000', 0.2, 10, 2, 2),
    float: shadow('#000000', 0.35, 16, 4, 8),
    primary: shadow('#000000', 0.2, 8, 2, 2),
    sun: shadow('#000000', 0.2, 8, 2, 2),
  },
  hero: ['#0A291F', '#0D402E', '#0D613B'],
  onHero: '#F8FAFC',
  onHeroMuted: 'rgba(248,250,252,0.8)',
  sky: ['#0A291F', '#0D402E', '#0D613B'],
  sea: ['#0D613B', '#0F766E'],
  tints: {
    green: { bg: '#0D2E23', fg: '#34D399' },
    coral: { bg: '#351420', fg: '#FDA4AF' },
    amber: { bg: '#33240B', fg: '#FCD34D' },
    blue: { bg: '#0C263D', fg: '#38BDF8' },
  },
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
