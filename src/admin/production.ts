import { ALL_COSTUME_SIZES } from '../../shared/costumeCatalog';
import { toCsv } from './csvExport';
import type { AdminOrderDto } from './types';

export interface ProductionPerson {
  name: string;
  quantity: number;
  protocol: string;
  delivered: boolean;
}

export interface ProductionSize {
  size: string;
  quantity: number;
  people: ProductionPerson[];
}

export interface ProductionAla {
  alaId: string;
  code: string;
  title: string;
  quantity: number;
  sizes: ProductionSize[];
}

const sizeRank = (size: string): number =>
  (ALL_COSTUME_SIZES as readonly string[]).indexOf(size);

/** O que precisa ser confeccionado: só pedidos pagos, inclusive os já entregues. */
export function buildProduction(orders: readonly AdminOrderDto[]): ProductionAla[] {
  const alas = new Map<string, ProductionAla>();
  for (const order of orders) {
    if (order.status !== 'PAID') continue;
    for (const item of order.items) {
      const ala = alas.get(item.alaId) ?? {
        alaId: item.alaId,
        code: item.code,
        title: item.title,
        quantity: 0,
        sizes: [],
      };
      alas.set(item.alaId, ala);
      let size = ala.sizes.find((entry) => entry.size === item.size);
      if (!size) {
        size = { size: item.size, quantity: 0, people: [] };
        ala.sizes.push(size);
      }
      ala.quantity += item.quantity;
      size.quantity += item.quantity;
      size.people.push({
        name: item.participantName?.trim() || `${order.buyer.name} (comprador)`,
        quantity: item.quantity,
        protocol: order.protocol,
        delivered: Boolean(order.deliveredAt),
      });
    }
  }

  const result = [...alas.values()].sort((a, b) =>
    a.code.localeCompare(b.code, 'pt-BR', { numeric: true }),
  );
  for (const ala of result) {
    ala.sizes.sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
    for (const size of ala.sizes) {
      size.people.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }
  }
  return result;
}

export function buildProductionCsv(alas: readonly ProductionAla[]): string {
  return toCsv([
    ['Código', 'Ala', 'Tamanho', 'Quantidade', 'Participante', 'Protocolo', 'Entregue'],
    ...alas.flatMap((ala) =>
      ala.sizes.flatMap((size) =>
        size.people.map((person) => [
          ala.code,
          ala.title,
          size.size,
          person.quantity,
          person.name,
          person.protocol,
          person.delivered ? 'Sim' : 'Não',
        ]),
      ),
    ),
  ]);
}
