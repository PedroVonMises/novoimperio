import { useState, type FormEvent } from 'react';
import { ActionButton } from '../../components/ui/ActionButton';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { adjustAdminStock, fetchAdminStock } from '../api';
import { useOperationsView } from '../hooks/useOperationsView';

export function StockView({ onUnauthorized }: { onUnauthorized: (message?: string) => void }) {
  const { data: alas, error: loadError, setData } = useOperationsView(fetchAdminStock, onUnauthorized);
  const [alaId, setAlaId] = useState('');
  const [size, setSize] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const ala = alas?.find((entry) => entry.alaId === alaId) ?? alas?.[0];

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!ala) return;
    const delta = Number(amount);
    setError(null);
    setNotice(null);
    if (!size) return setError('Escolha o tamanho.');
    if (!Number.isInteger(delta) || delta === 0) {
      return setError('Informe um número inteiro diferente de zero. Use -2 para retirar duas.');
    }
    if (reason.trim().length < 3) return setError('Escreva o motivo do ajuste.');

    setSaving(true);
    try {
      setData(await adjustAdminStock({ alaId: ala.alaId, size, delta, reason: reason.trim() }));
      setNotice(`Estoque de ${ala.title}, tamanho ${size}, ajustado em ${delta > 0 ? '+' : ''}${delta}.`);
      setAmount('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ajustar. Tente de novo.');
    }
    setSaving(false);
  };

  return (
    <section className="admin-panel" aria-labelledby="admin-stock-heading">
      <header className="admin-panel__head">
        <h2 id="admin-stock-heading" className="admin-panel__title">
          Estoque
        </h2>
        <p className="admin-muted">
          Some unidades que chegaram ou retire as que não podem ser vendidas. O site atualiza em
          seguida, e o ajuste fica no Histórico.
        </p>
      </header>

      {loadError ? (
        <p className="admin-alert admin-alert--danger" role="alert">
          {loadError}
        </p>
      ) : !alas || !ala ? (
        <LoadingSkeleton label="Carregando estoque" />
      ) : (
        <>
          <div className="ni-field">
            <label htmlFor="admin-stock-ala" className="ni-label">
              Ala
            </label>
            <select
              id="admin-stock-ala"
              className="ni-select"
              value={ala.alaId}
              onChange={(event) => {
                setAlaId(event.target.value);
                setSize('');
                setError(null);
                setNotice(null);
              }}
            >
              {alas.map((entry) => (
                <option key={entry.alaId} value={entry.alaId}>
                  {entry.code} · {entry.title}
                </option>
              ))}
            </select>
          </div>

          <table className="admin-table admin-table--compact admin-stock-table">
            <caption className="sr-only">Unidades de {ala.title} por tamanho</caption>
            <thead>
              <tr>
                <th scope="col">Tamanho</th>
                <th scope="col">À venda</th>
                <th scope="col">Em pagamento</th>
              </tr>
            </thead>
            <tbody>
              {ala.sizes.map((entry) => (
                <tr key={entry.size}>
                  <th scope="row">{entry.size}</th>
                  <td>{entry.available}</td>
                  <td>{entry.held}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <form className="admin-stock-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
            <div className="ni-field">
              <label htmlFor="admin-stock-size" className="ni-label">
                Tamanho
              </label>
              <select
                id="admin-stock-size"
                className="ni-select"
                value={size}
                onChange={(event) => setSize(event.target.value)}
              >
                <option value="">Escolha</option>
                {ala.sizes.map((entry) => (
                  <option key={entry.size}>{entry.size}</option>
                ))}
              </select>
            </div>
            <div className="ni-field">
              <label htmlFor="admin-stock-amount" className="ni-label">
                Somar ou retirar
              </label>
              <input
                id="admin-stock-amount"
                type="number"
                step={1}
                className="ni-input"
                placeholder="5 ou -2"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            <div className="ni-field admin-stock-form__reason">
              <label htmlFor="admin-stock-reason" className="ni-label">
                Motivo
              </label>
              <input
                id="admin-stock-reason"
                className="ni-input"
                maxLength={120}
                placeholder="Chegaram mais unidades do ateliê"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            <ActionButton intent="confirm" type="submit" disabled={saving}>
              {saving ? 'Salvando…' : 'Ajustar estoque'}
            </ActionButton>
          </form>

          {error && (
            <p className="admin-cancel-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="admin-alert admin-alert--success" role="status">
              {notice}
            </p>
          )}
        </>
      )}
    </section>
  );
}
