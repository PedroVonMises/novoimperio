import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { ActionButton } from '../../ui/ActionButton';
import { ALAS_2027, COSTUME_SIZES, formatBrl, type CostumeSize } from '../../../data/alas';
import { resolveAla, type CartItemEntry } from '../../../hooks/useCostumeCheckout';
import type { VoucherCostumeItem } from '../WithdrawalVoucher';

const SIZE_MEASUREMENT_GUIDE: ReadonlyArray<{
  size: CostumeSize;
  manequim: string;
  chest: string;
  waist: string;
}> = [
  { size: 'P', manequim: '36-38', chest: '88-96 cm', waist: '72-80 cm' },
  { size: 'M', manequim: '40-42', chest: '97-104 cm', waist: '81-88 cm' },
  { size: 'G', manequim: '44-46', chest: '105-112 cm', waist: '89-96 cm' },
  { size: 'GG', manequim: '48-50', chest: '113-122 cm', waist: '97-106 cm' },
  { size: 'EXG', manequim: '52+', chest: '123+ cm', waist: '107+ cm' },
];

interface CheckoutStepCartProps {
  cartItems: readonly CartItemEntry[];
  resolvedItems: readonly VoucherCostumeItem[];
  openSizeGuides: Record<string, boolean>;
  totalQuantity: number;
  totalAmount: number;
  canAddMoreItems: boolean;
  onUpdateItem: (uid: string, patch: Partial<Omit<CartItemEntry, 'uid'>>) => void;
  onAddItem: () => void;
  onRemoveItem: (uid: string) => void;
  onToggleSizeGuide: (uid: string) => void;
}

export function CheckoutStepCart({
  cartItems,
  resolvedItems,
  openSizeGuides,
  totalQuantity,
  totalAmount,
  canAddMoreItems,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  onToggleSizeGuide,
}: CheckoutStepCartProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {cartItems.map((entry, idx) => {
        const entryAla = resolveAla(entry.alaId);
        const guideOpen = Boolean(openSizeGuides[entry.uid]);
        const entryLabelId = `checkout-ala-${entry.uid}`;
        const participantInputId = `checkout-participant-${entry.uid}`;

        return (
          <div key={entry.uid} className="cart-item-card">
            {cartItems.length > 1 && (
              <div className="cart-item-card__head">
                <span className="cart-item-card__title">
                  Fantasia {idx + 1} · {formatBrl(entryAla.priceBrl)}
                </span>
                <ActionButton
                  intent="cancel"
                  size="sm"
                  aria-label={`Remover fantasia ${idx + 1}`}
                  onClick={() => onRemoveItem(entry.uid)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  <span>Remover</span>
                </ActionButton>
              </div>
            )}

            <div className="ni-field">
              <label htmlFor={entryLabelId} className="ni-label">
                {cartItems.length > 1
                  ? `Ala da fantasia ${idx + 1}`
                  : 'Qual fantasia você deseja comprar?'}
              </label>
              <select
                id={entryLabelId}
                className="ni-select"
                value={entry.alaId}
                onChange={(e) => onUpdateItem(entry.uid, { alaId: e.target.value })}
              >
                {ALAS_2027.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} - {item.title} ({formatBrl(item.priceBrl)})
                  </option>
                ))}
              </select>
            </div>

            <div className="ni-field">
              <span className="ni-label">Selecione o tamanho (toque no botão):</span>
              <div
                className="size-tile-grid"
                role="group"
                aria-label={`Tamanhos da fantasia ${idx + 1}`}
              >
                {COSTUME_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="size-tile"
                    aria-pressed={entry.size === s}
                    onClick={() => onUpdateItem(entry.uid, { size: s })}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className="size-guide-wrap">
                <button
                  type="button"
                  className="size-guide-toggle"
                  aria-expanded={guideOpen}
                  onClick={() => onToggleSizeGuide(entry.uid)}
                >
                  <span>Guia de medidas (Peito e Cintura - P ao EXG)</span>
                  {guideOpen ? (
                    <ChevronUp size={18} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={18} aria-hidden="true" />
                  )}
                </button>

                {guideOpen && (
                  <div className="size-guide-table-wrap">
                    <table className="size-guide-table">
                      <thead>
                        <tr>
                          <th scope="col">Tam.</th>
                          <th scope="col">Manequim</th>
                          <th scope="col">Peito</th>
                          <th scope="col">Cintura</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SIZE_MEASUREMENT_GUIDE.map((row) => (
                          <tr
                            key={row.size}
                            className={
                              entry.size === row.size ? 'size-guide-row--selected' : undefined
                            }
                          >
                            <td>
                              <strong>{row.size}</strong>
                            </td>
                            <td>{row.manequim}</td>
                            <td>{row.chest}</td>
                            <td>{row.waist}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="ni-field">
              <label htmlFor={participantInputId} className="ni-label">
                Nome de quem vai vestir (opcional - ideal para familiar ou amigo)
              </label>
              <input
                id={participantInputId}
                type="text"
                className="ni-input"
                placeholder="Ex.: Ana Paula (deixe em branco se for para você)"
                value={entry.participantName}
                onChange={(e) => onUpdateItem(entry.uid, { participantName: e.target.value })}
              />
            </div>
          </div>
        );
      })}

      {canAddMoreItems && (
        <button
          type="button"
          className="ni-btn ni-btn--proceed add-costume-btn"
          onClick={onAddItem}
        >
          <Plus size={18} aria-hidden="true" />
          <span>+ Adicionar outra fantasia (familiar/amigo)</span>
        </button>
      )}

      <div className="cnpj-verify-box" aria-live="polite">
        {cartItems.length > 1 && (
          <ul className="cart-summary-list">
            {resolvedItems.map((item, idx) => (
              <li key={`${item.alaId}-${idx}`} className="cart-summary-list__row">
                <span>
                  {idx + 1}. {item.alaCode} - {item.alaTitle} (Tam. {item.size})
                  {item.participantName ? ` - ${item.participantName}` : ''}
                </span>
                <strong>{formatBrl(item.unitPriceBrl)}</strong>
              </li>
            ))}
          </ul>
        )}
        <p style={{ fontWeight: 800, fontSize: '1.125rem' }}>
          Total a pagar ({totalQuantity} {totalQuantity === 1 ? 'fantasia' : 'fantasias'}):{' '}
          {formatBrl(totalAmount)}
        </p>
        <p className="muted" style={{ fontSize: '0.875rem' }}>
          Sem taxas escondidas. Você poderá revisar tudo com calma antes de pagar.
        </p>
      </div>
    </div>
  );
}
