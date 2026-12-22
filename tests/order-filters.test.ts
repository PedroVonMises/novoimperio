import { describe, expect, it } from 'vitest';
import { filterAndSortOrders, matchesOrderSearch } from '../shared/orderFilters';
import { createSampleOrder } from './helpers/adminFixtures';

describe('busca e ordenação de pedidos (site e API)', () => {
  const order = createSampleOrder();

  it.each([
    ['sem acento', 'esperanca'],
    ['com acento', 'ESPERANÇA'],
    ['palavras de campos diferentes', 'maria esperança'],
    ['participante', 'mariana costa'],
    ['protocolo', 'ni-2027-a1b2'],
    ['CPF formatado', '529.982'],
    ['CPF só com números', '52998224725'],
    ['WhatsApp formatado', '(27) 99888-7766'],
    ['cupom', 'imperio20'],
  ])('encontra por %s', (_label, search) => {
    expect(matchesOrderSearch(order, search)).toBe(true);
  });

  it('exige todas as palavras e não confunde texto com número de CPF', () => {
    expect(matchesOrderSearch(order, 'maria funk')).toBe(false);
    expect(matchesOrderSearch(order, 'x529')).toBe(false);
  });

  it('combina filtros e desempata valores iguais pelo mais recente', () => {
    const older = createSampleOrder({ orderId: 'A', createdAt: '2026-12-01T10:00:00.000Z' });
    const cheap = createSampleOrder({ orderId: 'B', amountBrl: 100, method: 'CREDIT_CARD' });
    const ids = (list: Array<{ orderId: string }>) => list.map((item) => item.orderId);

    expect(ids(filterAndSortOrders([older, cheap, order], { sort: 'amount_asc' }))).toEqual([
      'B',
      order.orderId,
      'A',
    ]);
    expect(ids(filterAndSortOrders([older, cheap, order], { method: 'CREDIT_CARD' }))).toEqual(['B']);
    expect(ids(filterAndSortOrders([order, cheap, older], { sort: 'oldest' }))[0]).toBe('A');
  });
});
