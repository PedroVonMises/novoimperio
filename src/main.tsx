import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/archivo/700.css';
import '@fontsource/archivo/800.css';
import '@fontsource/archivo/900.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/500.css';

import './styles/tokens.css';
import './styles/skeleton.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/controls.css';
import './styles/sections.css';
import './styles/senior.css';
import './styles/marquee.css';

import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
