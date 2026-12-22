import { useMemo } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { downloadCsv } from '../csvExport';
import { buildProduction, buildProductionCsv } from '../production';
import type { AdminOrderDto } from '../types';

export function ProductionView({ orders }: { orders: readonly AdminOrderDto[] }) {
  const alas = useMemo(() => buildProduction(orders), [orders]);
  const total = alas.reduce((sum, ala) => sum + ala.quantity, 0);

  return (
    <section className="admin-panel admin-production" aria-labelledby="admin-production-heading">
      <header className="admin-panel__head admin-panel__head--split">
        <div>
          <h2 id="admin-production-heading" className="admin-panel__title">
            Lista de produção
          </h2>
          <p className="admin-muted">
            <strong>{total}</strong> {total === 1 ? 'fantasia paga' : 'fantasias pagas'}, por ala e
            tamanho.
          </p>
        </div>
        <div className="admin-production__actions no-print">
          <ActionButton
            intent="confirm"
            size="sm"
            disabled={total === 0}
            onClick={() => window.print()}
          >
            <Printer size={16} aria-hidden="true" />
            <span>Imprimir</span>
          </ActionButton>
          <ActionButton
            intent="proceed"
            size="sm"
            disabled={total === 0}
            onClick={() => downloadCsv(buildProductionCsv(alas), 'novo-imperio-producao')}
          >
            <FileSpreadsheet size={16} aria-hidden="true" />
            <span>Baixar CSV</span>
          </ActionButton>
        </div>
      </header>

      {alas.length === 0 && (
        <p className="admin-empty-inline">Nenhuma fantasia paga até agora.</p>
      )}

      {alas.map((ala) => (
        <article key={ala.alaId} className="admin-production__ala">
          <h3>
            {ala.code} {ala.title}: {ala.quantity}
          </h3>
          <dl>
            {ala.sizes.map((size) => (
              <div key={size.size} className="admin-production__size">
                <dt>
                  <span className="admin-size-tag">{size.size}</span> {size.quantity}
                </dt>
                <dd>
                  <ul>
                    {size.people.map((person, index) => (
                      <li key={`${person.protocol}-${index}`}>
                        {person.quantity > 1 && <strong>{person.quantity}× </strong>}
                        {person.name}{' '}
                        <span className="admin-mono admin-muted">{person.protocol}</span>
                        {person.delivered && <span className="admin-muted"> · entregue</span>}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </section>
  );
}
