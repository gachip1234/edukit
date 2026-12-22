/**
 * Danh sách 4 mẫu giao diện của khung Dashboard và các hàm chuẩn hoá lựa chọn.
 * Bảng màu phải khớp với các biến --ui-* trong src/theme.css.
 */
export type UiTemplateId = 'hoc-thuat' | 'kinh-mo' | 'giay-am' | 'toi-gian';
export type ThemePreference = 'light' | 'dark' | 'system';
export type ThemeMode = 'light' | 'dark';

export interface UiPalette {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  onAccent: string;
  accentSoft: string;
  accentText: string;
  heroFrom: string;
  heroTo: string;
  onHero: string;
}

export interface UiTemplateMeta {
  id: UiTemplateId;
  name: string;
  description: string;
  palette: Record<ThemeMode, UiPalette>;
}

export const UI_TEMPLATES: readonly UiTemplateMeta[] = [
  {
    id: 'hoc-thuat',
    name: 'Học thuật',
    description: 'Sạch sẽ, cân bằng, xanh hoàng gia',
    palette: {
      light: {
        bg: '#f3f6fc', surface: '#ffffff', surface2: '#eef2fb', border: '#dbe2f0', borderStrong: '#75829f',
        text: '#0f1b33', textMuted: '#4a5878',
        accent: '#2450c8', accentHover: '#1c3fa3', onAccent: '#ffffff', accentSoft: '#e4ecfd', accentText: '#1d43ad',
        heroFrom: '#1e40af', heroTo: '#3b4fc4', onHero: '#ffffff',
      },
      dark: {
        bg: '#0b1120', surface: '#141d30', surface2: '#1c2740', border: '#2a3753', borderStrong: '#66769d',
        text: '#e8eefb', textMuted: '#a7b4d0',
        accent: '#7aa2ff', accentHover: '#9cbaff', onAccent: '#0a1430', accentSoft: '#1d2c52', accentText: '#a9c3ff',
        heroFrom: '#1e3a8a', heroTo: '#312e81', onHero: '#ffffff',
      },
    },
  },
  {
    id: 'kinh-mo',
    name: 'Kính mờ',
    description: 'Nền chuyển màu, bề mặt trong mờ',
    palette: {
      light: {
        bg: '#eef0ff', surface: '#ffffffb8', surface2: '#eeecffcc', border: '#6366f12e', borderStrong: '#76729f',
        text: '#1b1740', textMuted: '#4b4774',
        accent: '#5b3fd6', accentHover: '#4a31b8', onAccent: '#ffffff', accentSoft: '#e9e4ff', accentText: '#4c32bd',
        heroFrom: '#4f46e5', heroTo: '#7c3aed', onHero: '#ffffff',
      },
      dark: {
        bg: '#0d0a22', surface: '#231d4ab3', surface2: '#342c69b3', border: '#a79bff38', borderStrong: '#7d76b8',
        text: '#eeebff', textMuted: '#bcb6e3',
        accent: '#a996ff', accentHover: '#c1b3ff', onAccent: '#160f38', accentSoft: '#2e2566', accentText: '#c7bbff',
        heroFrom: '#312e81', heroTo: '#5b21b6', onHero: '#ffffff',
      },
    },
  },
  {
    id: 'giay-am',
    name: 'Giấy ấm',
    description: 'Giấy kem ban ngày, bảng xanh ban tối',
    palette: {
      light: {
        bg: '#f7f0e1', surface: '#fffaf0', surface2: '#f1e7d1', border: '#e3d5b8', borderStrong: '#8c7a58',
        text: '#33281a', textMuted: '#64553d',
        accent: '#a4461c', accentHover: '#853713', onAccent: '#fff8ee', accentSoft: '#f6e0cd', accentText: '#8f3b16',
        heroFrom: '#2f5d46', heroTo: '#3f6b3a', onHero: '#fffaf0',
      },
      dark: {
        bg: '#0f1f1b', surface: '#17302a', surface2: '#1f3b34', border: '#2e4d44', borderStrong: '#668e81',
        text: '#f1ede0', textMuted: '#b7c4b8',
        accent: '#f0c674', accentHover: '#f6d797', onAccent: '#241a06', accentSoft: '#3a3a22', accentText: '#f3d08c',
        heroFrom: '#1d4034', heroTo: '#24483a', onHero: '#f7f3e6',
      },
    },
  },
  {
    id: 'toi-gian',
    name: 'Tối giản',
    description: 'Viền sắc nét, tương phản cao',
    palette: {
      light: {
        bg: '#fafafa', surface: '#ffffff', surface2: '#f2f2f3', border: '#d4d4d8', borderStrong: '#71717a',
        text: '#09090b', textMuted: '#44444c',
        accent: '#046c4e', accentHover: '#03543d', onAccent: '#ffffff', accentSoft: '#e3f3ec', accentText: '#03583f',
        heroFrom: '#18181b', heroTo: '#27272a', onHero: '#ffffff',
      },
      dark: {
        bg: '#09090b', surface: '#131316', surface2: '#1d1d21', border: '#34343a', borderStrong: '#70707a',
        text: '#fafafa', textMuted: '#b8b8c0',
        accent: '#34d399', accentHover: '#6ee7b7', onAccent: '#022c1e', accentSoft: '#0f2e24', accentText: '#6ee7b7',
        heroFrom: '#18181b', heroTo: '#27272a', onHero: '#fafafa',
      },
    },
  },
];

export const DEFAULT_TEMPLATE: UiTemplateId = 'hoc-thuat';
export const TEMPLATE_STORAGE_KEY = 'edukit_ui_template';
export const THEME_STORAGE_KEY = 'edukit_theme';

export function isUiTemplateId(v: unknown): v is UiTemplateId {
  return UI_TEMPLATES.some((t) => t.id === v);
}

export function normalizeTemplateId(v: unknown): UiTemplateId {
  return isUiTemplateId(v) ? v : DEFAULT_TEMPLATE;
}

export function normalizeThemePreference(v: unknown): ThemePreference {
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
}

export function resolveIsDark(p: ThemePreference, systemDark: boolean): boolean {
  return p === 'dark' || (p === 'system' && systemDark);
}
