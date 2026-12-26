import { describe, expect, it } from 'vitest';
import {
  buyerWhatsappUrl,
  countOrdersNeedingAttention,
  groupOrdersNeedingAttention,
} from '../src/admin/attention';
import { buildProduction, buildProductionCsv } from '../src/admin/production';
import { createSampleOrder } from './helpers/adminFixtures';

const NOW = Date.parse('2026-12-22T15:00:00.000Z');
const minutesAgo = (minutes: number): string => new Date(NOW - minutes * 60_000).toISOString();

describe('fila "Precisa de atenção"', () => {
  it('separa por motivo e deixa de fora o que está em dia', () => {
    const groups = groupOrdersNeedingAttention(
      [
        createSampleOrder({ orderId: 'em-dia' }),
        createSampleOrder({ orderId: 'sem-estoque', stockIssue: 'SHORTAGE' }),
        createSampleOrder({ orderId: 'pago-tarde', paidAfterCancel: true }),
        createSampleOrder({
          orderId: 'contestado',
          stockIssue: 'SHORTAGE',
          paymentDispute: { kind: 'CHARGEBACK_REQUESTED', since: minutesAgo(5) },
        }),
        createSampleOrder({ orderId: 'cobranca', status: 'CANCELLED', chargeCancelPending: true }),
        createSampleOrder({ orderId: 'cancelado', status: 'CANCELLED' }),
        createSampleOrder({
          orderId: 'estornado',
          status: 'CANCELLED',
          deliveredAt: minutesAgo(60),
        }),
        createSampleOrder({ orderId: 'vencido', status: 'OVERDUE' }),
        createSampleOrder({ orderId: 'recente', status: 'PENDING', createdAt: minutesAgo(29) }),
        createSampleOrder({ orderId: 'parado', status: 'PENDING', createdAt: minutesAgo(31) }),
      ],
      NOW,
    );
    const ids = Object.fromEntries(
      Object.entries(groups).map(([name, orders]) => [
        name,
        (orders as Array<{ orderId: string }>).map((order) => order.orderId),
      ]),
    );
    expect(ids).toEqual({
      disputed: ['contestado'],
      stock: ['sem-estoque', 'pago-tarde', 'contestado'],
      cancelIncomplete: ['cobranca'],
      deliveredThenCancelled: ['estornado'],
      overdue: ['vencido'],
      pending: ['parado'],
    });
    expect(countOrdersNeedingAttention(groups)).toBe(7);
  });

  it('monta o WhatsApp só com telefone brasileiro válido', () => {
    expect(buyerWhatsappUrl('(27) 99888-7766', 'Olá & até')).toBe(
      'https://wa.me/5527998887766?text=Ol%C3%A1%20%26%20at%C3%A9',
    );
    expect(buyerWhatsappUrl('+55 27 99888-7766', 'x')).toContain('/5527998887766?');
    expect(buyerWhatsappUrl('55999887766', 'x')).toContain('/5555999887766?');
    expect(buyerWhatsappUrl('9988-7766', 'x')).toBeNull();
    expect(buyerWhatsappUrl(undefined, 'x')).toBeNull();
  });
});

describe('lista de produção', () => {
  const item = createSampleOrder().items[0];

  it('soma só pedidos pagos, por ala e tamanho, com os nomes', () => {
    const alas = buildProduction([
      createSampleOrder({ orderId: '1', items: [{ ...item, size: 'G' }] }),
      createSampleOrder({
        orderId: '2',
        protocol: 'P2',
        items: [
          { ...item, size: 'M', quantity: 1, participantName: undefined },
          { ...item, size: 'G', quantity: 1, participantName: 'Ana' },
          { ...item, alaId: 'x', code: 'ALA 10', quantity: 3 },
        ],
      }),
      createSampleOrder({ orderId: '3', status: 'PENDING' }),
      createSampleOrder({ orderId: '4', status: 'CANCELLED' }),
    ]);

    expect(alas.map((ala) => [ala.code, ala.quantity])).toEqual([
      ['ALA 03', 4],
      ['ALA 10', 3],
    ]);
    expect(alas[0].sizes.map((size) => [size.size, size.quantity])).toEqual([
      ['M', 1],
      ['G', 3],
    ]);
    expect(alas[0].sizes[0].people[0].name).toBe('Maria Helena Santos (comprador)');
    expect(alas[0].sizes[1].people.map((person) => person.name)).toEqual(['Ana', 'Mariana Costa']);
  });

  it('gera CSV sem CPF e neutraliza fórmula em nome', () => {
    const csv = buildProductionCsv(
      buildProduction([createSampleOrder({ items: [{ ...item, participantName: '=1+1' }] })]),
    );
    expect(csv).toContain("ALA 03;Migrantes da Esperança;G;2;'=1+1;NI-2027-A1B2;Não");
    expect(csv).not.toContain('247-25');
  });
});
