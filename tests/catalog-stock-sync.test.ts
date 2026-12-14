import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import stockHandler from '../api/catalog/stock.js';
import { buildAdminOrdersReport } from '../api/_lib/adminOrders.js';
import { encryptCpfForStorage } from '../api/_lib/adminAuth.js';
import {
  confirmReservation,
  releaseReservation,
  reserveStock,
  resetInventoryStoreForTests,
} from '../api/_lib/inventoryStore.js';
import {
  resetOrderStoreForTests,
  saveOrderRecord,
  updateOrderStatus,
  type OrderRecord,
} from '../api/_lib/orderStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';
import type { ServerlessReq, ServerlessRes } from '../api/_lib/http.js';
import type { PublicCatalogStockResponseDto } from '../api/_lib/stockSnapshot.js';
import { AlasShowcaseSection } from '../src/components/sections/AlasShowcaseSection';
import { CostumeLightbox } from '../src/components/flows/CostumeLightbox';
import { ThemeProvider } from '../src/hooks/useThemeMode';
import { mergeLiveStockIntoAlas } from '../src/hooks/useLiveCatalogStock';
import { ALAS_2027, type AlaItem } from '../src/data/alas';

interface MockRes extends ServerlessRes {
  statusCode: number;
  headers: Record<string, string | string[]>;
  body: unknown;
}

function createMockRes(): MockRes {
  const res: MockRes = {
    statusCode: 200,
    headers: {},
    body: undefined,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader(name: string, value: string | string[]) {
      res.headers[name.toLowerCase()] = value;
    },
    getHeader(name: string) {
      return res.headers[name.toLowerCase()];
    },
    json(payload: unknown) {
      res.body = payload;
    },
  };
  return res;
}

function createReq(overrides: Partial<ServerlessReq> = {}): ServerlessReq {
  return {
    method: 'GET',
    url: '/api/catalog/stock',
    headers: {
      'x-real-ip': '198.51.100.10',
    },
    query: {},
    ...overrides,
  };
}

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  const now = new Date().toISOString();
  return {
    orderId: 'order_test_1',
    protocol: 'NI2027-TEST0001',
    statusToken: 'secret-status-token-never-expose',
    provider: 'asaas',
    providerChargeId: 'pay_test_1',
    method: 'PIX',
    status: 'PAID',
    amountBrl: 400,
    subtotalBrl: 400,
    items: [
      {
        alaId: 'migrantes-da-esperanca',
        code: 'ALA 03',
        title: 'Migrantes da Esperança',
        size: 'M',
        quantity: 2,
        unitPriceBrl: 200,
        subtotalBrl: 400,
        participantName: 'Maria Sigilosa',
      },
    ],
    buyer: {
      name: 'Maria Sigilosa da Silva',
      cpf: encryptCpfForStorage('52998224725'),
      whatsapp: '27999887766',
      email: 'maria.sigilosa@exemplo.test',
    },
    description: '2x ALA 03 Migrantes da Esperança (Tam. M)',
    createdAt: now,
    updatedAt: now,
    paidAt: now,
    ...overrides,
  };
}

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  resetOrderStoreForTests();
  resetInventoryStoreForTests();
  resetMemoryRateLimits();
});

afterEach(() => {
  cleanup();
});

describe('GET /api/catalog/stock — security & hardening', () => {
  it('returns 405 with Allow: GET on POST, PUT, and DELETE', async () => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const res = createMockRes();
      await stockHandler(createReq({ method }), res);
      expect(res.statusCode).toBe(405);
      expect(res.headers['allow']).toBe('GET');
    }
  });

  it('enforces per-IP rate limit (120/60s) with 429 and Retry-After header', async () => {
    const ip = '203.0.113.77';
    for (let i = 0; i < 120; i++) {
      const res = createMockRes();
      await stockHandler(createReq({ headers: { 'x-real-ip': ip } }), res);
      expect(res.statusCode).toBe(200);
    }

    const blocked = createMockRes();
    await stockHandler(createReq({ headers: { 'x-real-ip': ip } }), blocked);
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(blocked.body).toMatchObject({
      retryAfterSeconds: expect.any(Number),
    });
  });

  it('sets CDN Cache-Control with s-maxage and enforces strict OWASP API3:2023 allowlist', async () => {
    await saveOrderRecord(makeOrder());

    const res = createMockRes();
    await stockHandler(
      createReq({
        url: "/api/catalog/stock?admin=true&cpf=52998224725&alaId=__proto__&inject='OR+1=1--",
        query: { admin: 'true', cpf: '52998224725', alaId: '__proto__' },
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toContain('s-maxage=');
    expect(res.headers['cache-control']).toContain('public');

    const payload = res.body as PublicCatalogStockResponseDto;
    expect(Object.keys(payload).sort()).toEqual(['alas', 'updatedAt']);

    // Inactive ala must NEVER appear in public stock endpoint
    expect(payload.alas['amigos-do-imperio']).toBeUndefined();

    // Every active ala entry exposes strictly { availableBySize, soldOut, totalAvailable }
    for (const entry of Object.values(payload.alas)) {
      expect(Object.keys(entry).sort()).toEqual(['availableBySize', 'soldOut', 'totalAvailable']);
    }

    // Zero PII, zero tokens, zero financials, zero internal storage metadata
    const rawJson = JSON.stringify(payload);
    expect(rawJson).not.toContain('52998224725');
    expect(rawJson).not.toContain('Maria Sigilosa');
    expect(rawJson).not.toContain('27999887766');
    expect(rawJson).not.toContain('maria.sigilosa@exemplo.test');
    expect(rawJson).not.toContain('secret-status-token-never-expose');
    expect(rawJson).not.toContain('storageMode');
    expect(rawJson).not.toContain('confirmedRevenueBrl');
    expect(rawJson).not.toContain('orders');
    expect(rawJson).not.toContain('PIX');
    expect(rawJson).not.toContain('buyer');
  });
});

describe('1:1 stock parity & reconciliation between public endpoint and admin report', () => {
  it('deducts CASH (RESERVED) and PIX (PAID) orders identically across public stock and admin byAla', async () => {
    const resPix = await reserveStock([{ alaId: 'migrantes-da-esperanca', size: 'M', quantity: 2 }]);
    expect(resPix.ok).toBe(true);
    await confirmReservation(resPix.reservationId!);
    await saveOrderRecord(
      makeOrder({
        orderId: 'order_pix_1',
        protocol: 'NI2027-PIX00001',
        method: 'PIX',
        status: 'PAID',
        items: [
          {
            alaId: 'migrantes-da-esperanca',
            code: 'ALA 03',
            title: 'Migrantes da Esperança',
            size: 'M',
            quantity: 2,
            unitPriceBrl: 200,
            subtotalBrl: 400,
          },
        ],
      }),
    );

    const resCash = await reserveStock([{ alaId: 'migrantes-da-esperanca', size: 'G', quantity: 3 }]);
    expect(resCash.ok).toBe(true);
    await confirmReservation(resCash.reservationId!);
    await saveOrderRecord(
      makeOrder({
        orderId: 'order_cash_1',
        protocol: 'NI2027-CSH00001',
        provider: 'quadra',
        method: 'CASH',
        status: 'RESERVED',
        amountBrl: 600,
        subtotalBrl: 600,
        items: [
          {
            alaId: 'migrantes-da-esperanca',
            code: 'ALA 03',
            title: 'Migrantes da Esperança',
            size: 'G',
            quantity: 3,
            unitPriceBrl: 200,
            subtotalBrl: 600,
          },
        ],
      }),
    );

    const publicRes = createMockRes();
    await stockHandler(createReq(), publicRes);
    const publicDto = publicRes.body as PublicCatalogStockResponseDto;
    const adminReport = await buildAdminOrdersReport();

    const publicAla03 = publicDto.alas['migrantes-da-esperanca'];
    const adminAla03 = adminReport.byAla.find((a) => a.alaId === 'migrantes-da-esperanca')!;

    expect(publicAla03.availableBySize).toEqual({ M: 8, G: 7, GG: 10, EXG: 10 });
    expect(publicAla03.totalAvailable).toBe(35);
    expect(publicAla03.soldOut).toBe(false);

    // Exact 1:1 mirror between public endpoint and admin report
    expect(adminAla03.stockBySize).toEqual(publicAla03.availableBySize);
    expect(adminAla03.stockAvailable).toBe(publicAla03.totalAvailable);
    expect(adminAla03.stockTotalRemaining).toBe(35);
    expect(adminAla03.stockReserved).toBe(0);
  });

  it('reduces available during PENDING reservation and restores it on CANCELLED release', async () => {
    const resPending = await reserveStock([{ alaId: 'construindo-pontes', size: 'GG', quantity: 4 }]);
    expect(resPending.ok).toBe(true);
    await saveOrderRecord(
      makeOrder({
        orderId: 'order_pending_1',
        protocol: 'NI2027-PND00001',
        status: 'PENDING',
        reservationId: resPending.reservationId,
        items: [
          {
            alaId: 'construindo-pontes',
            code: 'ALA 04',
            title: 'Construindo Pontes',
            size: 'GG',
            quantity: 4,
            unitPriceBrl: 200,
            subtotalBrl: 800,
          },
        ],
      }),
    );

    const duringRes = createMockRes();
    await stockHandler(createReq(), duringRes);
    const duringDto = duringRes.body as PublicCatalogStockResponseDto;
    const duringAdmin = await buildAdminOrdersReport();
    const adminAla04During = duringAdmin.byAla.find((a) => a.alaId === 'construindo-pontes')!;

    expect(duringDto.alas['construindo-pontes'].availableBySize.GG).toBe(6);
    expect(duringDto.alas['construindo-pontes'].totalAvailable).toBe(36);
    expect(adminAla04During.stockAvailable).toBe(36);
    expect(adminAla04During.stockReserved).toBe(4);
    expect(adminAla04During.stockTotalRemaining).toBe(40);
    expect(adminAla04During.stockBySize.GG).toBe(6);

    // Cancel & release reservation
    await releaseReservation(resPending.reservationId!);
    await updateOrderStatus('order_pending_1', 'CANCELLED');

    const afterRes = createMockRes();
    await stockHandler(createReq(), afterRes);
    const afterDto = afterRes.body as PublicCatalogStockResponseDto;
    const afterAdmin = await buildAdminOrdersReport();
    const adminAla04After = afterAdmin.byAla.find((a) => a.alaId === 'construindo-pontes')!;

    expect(afterDto.alas['construindo-pontes'].availableBySize.GG).toBe(10);
    expect(afterDto.alas['construindo-pontes'].totalAvailable).toBe(40);
    expect(adminAla04After.stockAvailable).toBe(40);
    expect(adminAla04After.stockReserved).toBe(0);
    expect(adminAla04After.stockBySize.GG).toBe(10);
  });

  it('reconciles PAID order drift without inventory decrement and avoids double-deducting once decremented', async () => {
    // Legacy/drift PAID order with zero prior inventoryStore writes
    await saveOrderRecord(
      makeOrder({
        orderId: 'order_drift_1',
        protocol: 'NI2027-DRF00001',
        status: 'PAID',
        items: [
          {
            alaId: 'janelas-e-sonhos',
            code: 'ALA 06',
            title: 'Janelas e Sonhos',
            size: 'EXG',
            quantity: 3,
            unitPriceBrl: 200,
            subtotalBrl: 600,
          },
        ],
      }),
    );

    const driftRes = createMockRes();
    await stockHandler(createReq(), driftRes);
    const driftDto = driftRes.body as PublicCatalogStockResponseDto;
    const driftAdmin = await buildAdminOrdersReport();
    const adminAla06 = driftAdmin.byAla.find((a) => a.alaId === 'janelas-e-sonhos')!;

    // Reconciled down from 10 -> 7 even though inventoryStore wasn't decremented
    expect(driftDto.alas['janelas-e-sonhos'].availableBySize.EXG).toBe(7);
    expect(adminAla06.stockBySize.EXG).toBe(7);
    expect(adminAla06.stockTotalRemaining).toBe(37);

    // Now simulate inventoryStore also decrementing the same 3 units -> Math.min(7, 7) === 7 (no double deduction)
    const syncedRes = await reserveStock([{ alaId: 'janelas-e-sonhos', size: 'EXG', quantity: 3 }]);
    expect(syncedRes.ok).toBe(true);
    await confirmReservation(syncedRes.reservationId!);

    const noDoubleRes = createMockRes();
    await stockHandler(createReq(), noDoubleRes);
    const noDoubleDto = noDoubleRes.body as PublicCatalogStockResponseDto;
    expect(noDoubleDto.alas['janelas-e-sonhos'].availableBySize.EXG).toBe(7);
  });

  it('marks ala as soldOut: true when all sizes are exhausted', async () => {
    await saveOrderRecord(
      makeOrder({
        orderId: 'order_sellout_1',
        protocol: 'NI2027-OUT00001',
        status: 'PAID',
        items: [
          {
            alaId: 'senhor-gentileza',
            code: 'ALA 10',
            title: 'Senhor Gentileza',
            size: 'M',
            quantity: 10,
            unitPriceBrl: 200,
            subtotalBrl: 2000,
          },
          {
            alaId: 'senhor-gentileza',
            code: 'ALA 10',
            title: 'Senhor Gentileza',
            size: 'G',
            quantity: 10,
            unitPriceBrl: 200,
            subtotalBrl: 2000,
          },
          {
            alaId: 'senhor-gentileza',
            code: 'ALA 10',
            title: 'Senhor Gentileza',
            size: 'GG',
            quantity: 10,
            unitPriceBrl: 200,
            subtotalBrl: 2000,
          },
          {
            alaId: 'senhor-gentileza',
            code: 'ALA 10',
            title: 'Senhor Gentileza',
            size: 'EXG',
            quantity: 10,
            unitPriceBrl: 200,
            subtotalBrl: 2000,
          },
        ],
      }),
    );

    const res = createMockRes();
    await stockHandler(createReq(), res);
    const dto = res.body as PublicCatalogStockResponseDto;
    const admin = await buildAdminOrdersReport();
    const adminAla10 = admin.byAla.find((a) => a.alaId === 'senhor-gentileza')!;

    expect(dto.alas['senhor-gentileza']).toEqual({
      availableBySize: { M: 0, G: 0, GG: 0, EXG: 0 },
      totalAvailable: 0,
      soldOut: true,
    });
    expect(adminAla10.stockAvailable).toBe(0);
    expect(adminAla10.stockTotalRemaining).toBe(0);
    expect(adminAla10.stockBySize).toEqual({ M: 0, G: 0, GG: 0, EXG: 0 });
  });
});

describe('Public UI — live stock reflection & defensive merging', () => {
  it('merges valid stock defensively and ignores malformed/negative/unknown payloads', () => {
    expect(mergeLiveStockIntoAlas(ALAS_2027, null)).toBeNull();
    expect(mergeLiveStockIntoAlas(ALAS_2027, { alas: 'bad' })).toBeNull();

    const merged = mergeLiveStockIntoAlas(ALAS_2027, {
      updatedAt: '2026-12-14T15:00:00.000Z',
      alas: {
        'migrantes-da-esperanca': {
          availableBySize: { M: 2, G: -5, GG: 1.5, EXG: 0, HACK: 99 },
          totalAvailable: 2,
          soldOut: false,
        },
        'unknown-ala': {
          availableBySize: { M: 0 },
        },
      },
    });

    expect(merged).not.toBeNull();
    const ala03 = merged!.find((a) => a.id === 'migrantes-da-esperanca')!;
    expect(ala03.stockBySize.M).toBe(2);
    expect(ala03.stockBySize.EXG).toBe(0);
    // Negative/float fall back to static catalog (10)
    expect(ala03.stockBySize.G).toBe(10);
    expect(ala03.stockBySize.GG).toBe(10);
    expect(merged!.some((a) => a.id === 'unknown-ala')).toBe(false);
  });

  it('reflects dynamic lowStockNote and ESGOTADO state in AlasShowcaseSection', () => {
    const dynamicAlas: AlaItem[] = ALAS_2027.map((ala) => {
      if (ala.id === 'migrantes-da-esperanca') {
        return { ...ala, stockBySize: { M: 2, G: 10, GG: 10, EXG: 10 } };
      }
      if (ala.id === 'construindo-pontes') {
        return { ...ala, stockBySize: { M: 0, G: 0, GG: 0, EXG: 0 } };
      }
      return ala;
    });

    render(
      React.createElement(AlasShowcaseSection, {
        alas: dynamicAlas,
        onInspectAla: vi.fn(),
        onReserveAla: vi.fn(),
      }),
    );

    expect(screen.getByText(/Restam 2 vagas no tamanho M — 32 no total/i)).toBeInTheDocument();

    // Two sold-out alas now: Funk e Rap (static) + Construindo Pontes (dynamic)
    const soldOutBadges = screen.getAllByText('ESGOTADO');
    expect(soldOutBadges.length).toBeGreaterThanOrEqual(2);

    const disabledSoldOutButtons = screen
      .getAllByRole('button', { name: 'Esgotado' })
      .filter((btn) => (btn as HTMLButtonElement).disabled);
    expect(disabledSoldOutButtons.length).toBeGreaterThanOrEqual(2);
  });

  it('displays live vacancies and disables Comprar Fantasia 2027 in CostumeLightbox when sold out', () => {
    const soldOutAla: AlaItem = {
      ...ALAS_2027[0],
      stockBySize: { M: 0, G: 0, GG: 0, EXG: 0 },
    };
    const onReserve = vi.fn();

    render(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(CostumeLightbox, {
          alas: [soldOutAla],
          items: [
            {
              id: soldOutAla.id,
              code: soldOutAla.code,
              title: soldOutAla.title,
              subtitle: soldOutAla.chapter,
              image: soldOutAla.image,
              description: soldOutAla.description,
              detailNote: soldOutAla.code,
              alaId: soldOutAla.id,
            },
          ],
          currentIndex: 0,
          onChangeIndex: vi.fn(),
          onClose: vi.fn(),
          onReserveAla: onReserve,
        }),
      ),
    );

    expect(screen.getByText('0 vagas no total')).toBeInTheDocument();
    expect(screen.getAllByText('Esgotado').length).toBe(4);
    const buyButton = screen.getByRole('button', { name: /comprar fantasia 2027/i });
    expect(buyButton).toBeDisabled();
  });
});
