/**
 * Mede o carregamento da home em celular lento (390px, CPU 4x, ~1,6 Mbps).
 * Uso: npm run build && npm run perf
 */
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const url = 'http://localhost:4199';
const server = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--port', '4199', '--strictPort'],
  { stdio: 'ignore' },
);

try {
  let ready = false;
  for (let i = 0; i < 40 && !ready; i += 1) {
    try {
      ready = server.exitCode === null && (await fetch(url)).ok;
    } catch {
      // servidor subindo
    }
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error(`Preview não respondeu em ${url}. Rode npm run build antes.`);

  const browser = await chromium.launch();
  const runs = [];
  for (let i = 0; i < 3; i += 1) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 200_000,
      uploadThroughput: 94_000,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    const types = {};
    const bytes = {};
    cdp.on('Network.responseReceived', (event) => {
      types[event.requestId] = event.type;
    });
    cdp.on('Network.loadingFinished', (event) => {
      const type = types[event.requestId];
      bytes[type] = (bytes[type] ?? 0) + event.encodedDataLength;
    });
    await page.addInitScript(() => {
      new PerformanceObserver((list) => {
        window.__lcp = list.getEntries().at(-1).startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    });

    await page.goto(url, { waitUntil: 'load' });
    await page.locator('#hero-heading').waitFor();
    await page.waitForTimeout(1500);
    const timing = await page.evaluate(() => ({
      firstPaint: Math.round(performance.getEntriesByName('first-paint')[0].startTime),
      fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
      lcp: Math.round(window.__lcp),
    }));
    runs.push({ ...timing, ...bytes });
    await context.close();
  }
  console.table(runs);
  await browser.close();
} finally {
  server.kill();
}
