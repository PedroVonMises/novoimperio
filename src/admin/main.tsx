import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/archivo/700.css';
import '@fontsource/archivo/800.css';
import '@fontsource/archivo/900.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/500.css';

import '../styles/tokens.css';
import '../styles/skeleton.css';
import '../styles/base.css';
import '../styles/layout.css';
import '../styles/controls.css';
import '../styles/senior.css';
import '../styles/admin.css';

import { AdminApp } from './AdminApp';

function applyInitialThemeSync(): void {
  try {
    const isSeniorLight = window.localStorage.getItem('ni_senior_light') === 'true';
    const isSeniorMode = window.localStorage.getItem('ni_senior_mode') === 'true';
    const saved = window.localStorage.getItem('ni_theme_mode');
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = !isSeniorLight && (saved === 'dark' || (saved !== 'light' && prefersDark));
    const theme = isDark ? 'dark' : 'light';

    const root = document.documentElement;
    root.dataset.theme = theme;
    if (isSeniorMode) {
      root.dataset.senior = 'true';
    }
    if (isSeniorLight) {
      root.dataset.seniorLight = 'true';
    }

    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.content = isDark ? '#121212' : '#FFFFFF';
    }
  } catch {
    // Ignore storage / matchMedia access errors in restricted environments
  }
}

applyInitialThemeSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);
