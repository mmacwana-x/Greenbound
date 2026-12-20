// Theme engine: neutral base for light/dark, one accent palette on top.

// Greenbound design system: paper and matte surfaces, one confident green, colour reserved for meaning.
const BASE = {
  light: { bg: '#F4F1E8', chrome: '#F4F1E8', panel: '#FBF9F4', card: '#FBF9F4', rule: '#D9D4C7', text: '#161616', muted: '#5B5A55', soft: '#3E3D39', line: '#B8B2A3', hover: '#E9E5DA', off: '#E3DED2' },
  dark: { bg: '#161616', chrome: '#161616', panel: '#1F1F1F', card: '#262626', rule: '#2E2E2E', text: '#F1EEE6', muted: '#A3A099', soft: '#C9C6BE', line: '#4A4946', hover: '#2A2A2A', off: '#2E2E2E' }
};
// NGSS dimensions keep their familiar colours: practices blue, core ideas orange, crosscutting green.
export const NGSS = { sep: '#4EABD1', dci: '#E5841B', ccc: '#00A693' };
export const PALETTES = {
  forest: { name: 'Forest', sw: ['#2E4A3C', '#8FBBA0'] },
  chambray: { name: 'Chambray', sw: ['#354E8C', '#A3B6E8'] },
  poppy: { name: 'Poppy', sw: ['#B53229', '#F08C80'] },
  matte: { name: 'Matte', sw: ['#161616', '#F1EEE6'] }
};

const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const lum = (h) => { const c = hx(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a, b, q) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * q)); };
export const rgba = (h, a) => { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${a})`; };

export function makeTheme(settings, systemDark) {
  const mode = settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme === 'dark' ? 'dark' : 'light';
  const dark = mode === 'dark';
  const P = PALETTES[settings.palette] || PALETTES.forest;
  const base = { ...BASE[mode] };
  if (settings.hc) { base.muted = base.soft; base.rule = mix(base.rule, base.text, 0.35); base.line = mix(base.line, base.text, 0.45); }
  // The chosen colour is the accent everywhere: sw[0] in Light, its lighter sw[1] in Dark.
  const brand = P.sw[dark ? 1 : 0];
  const t = { ...base, acc: brand, B: NGSS.sep, O: NGSS.dci, G: NGSS.ccc, acc2: dark ? '#3A3A3A' : '#E9E5DA' };
  t.onAcc = contrast(brand, base.bg) > contrast(brand, base.text) ? base.bg : base.text;
  t.onAcc2 = base.text;
  t.ink = base.text;
  // The sidebar: one of four palettes, always with paper text.
  t.cover = P.sw[0] === '#161616' && dark ? '#0E0E0E' : P.sw[0];
  t.tint = brand;
  t.tintFill = brand;
  t.onTint = t.onAcc;
  t.tintSoft = rgba(brand, dark ? 0.2 : 0.12);
  t.band = 'transparent';
  t.glass = rgba(base.panel, 0.8);
  t.glassPanel = rgba(base.panel, 0.94);
  t.hl = dark ? 'rgba(239,192,0,0.32)' : 'rgba(239,192,0,0.4)';
  t.error = dark ? '#FF6B5E' : '#C8372D';
  t.success = '#278A5B';
  return { mode, dark, t, P };
}

export function themeVars(t) {
  const v = {};
  for (const [k, val] of Object.entries(t)) v['--' + k] = val;
  return v;
}
