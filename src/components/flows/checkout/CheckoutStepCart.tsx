import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ActionButton } from '../../ui/ActionButton';
import { ALAS_2027, formatBrl, getTotalRemaining, type AlaItem } from '../../../data/alas';
import { resolveAla, type CartItemEntry } from '../../../hooks/useCostumeCheckout';
import type { VoucherCostumeItem } from '../WithdrawalVoucher';
import { CheckoutCouponField, type CouponFeedback } from './CheckoutCouponField';

interface CheckoutStepCartProps {
  alas?: readonly AlaItem[];
  lockedAlaId?: string;
  allowMagicLink?: boolean;
  cartItems: readonly CartItemEntry[];
  resolvedItems: readonly VoucherCostumeItem[];
  totalQuantity: number;
  subtotalAmount: number;
  discountAmount: number;
  reveillonSavingsAmount?: number;
  isAlaInReveillonPromo?: (alaId: string) => boolean;
  getEffectiveAlaPrice?: (ala: Pick<AlaItem, 'id' | 'priceBrl'>) => number;
  totalAmount: number;
  couponInput: string;
  appliedCouponCode?: string;
  couponFeedback: CouponFeedback | null;
  canAddMoreItems: boolean;
  onUpdateItem: (uid: string, patch: Partial<Omit<CartItemEntry, 'uid'>>) => void;
  onAddItem: () => void;
  onRemoveItem: (uid: string) => void;
  onChangeCouponInput: (value: string) => void;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
}

export function CheckoutStepCart({
  alas = ALAS_2027,
  lockedAlaId,
  allowMagicLink = false,
  cartItems,
  resolvedItems,
  totalQuantity,
  subtotalAmount,
  discountAmount,
  reveillonSavingsAmount = 0,
  isAlaInReveillonPromo,
  getEffectiveAlaPrice,
  totalAmount,
  couponInput,
  appliedCouponCode,
  couponFeedback,
  canAddMoreItems,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  onChangeCouponInput,
  onApplyCoupon,
  onRemoveCoupon,
}: CheckoutStepCartProps) {
  const [previewGalleryIdx, setPreviewGalleryIdx] = useState(0);
  const canUseMagicCatalog = Boolean(lockedAlaId || allowMagicLink);
  const lockedAla = lockedAlaId ? resolveAla(lockedAlaId, alas, true) : undefined;
  const lockedGallery =
    lockedAla?.gallery && lockedAla.gallery.length > 1 ? lockedAla.gallery : undefined;
  const activePreviewPhoto = lockedGallery?.[previewGalleryIdx] ?? lockedGallery?.[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {lockedAla && (
        <div className="magic-ala-preview" aria-label={`Prévia exclusiva da ${lockedAla.title}`}>
          <div className="magic-ala-preview__media">
            <img
              src={activePreviewPhoto ? activePreviewPhoto.src : lockedAla.image}
              alt={
                activePreviewPhoto?.alt ??
                `Fantasia ${lockedAla.title} (${lockedAla.code}) da A.C.S.E.G.R.E.S. Novo Império`
              }
              style={{
                objectPosition: activePreviewPhoto?.objectPosition ?? lockedAla.objectPosition,
              }}
            />
          </div>
          <div className="magic-ala-preview__info">
            <span className="t-eyebrow t-eyebrow--accent">
              ACESSO EXCLUSIVO · {lockedAla.code} · {lockedAla.chapter}
            </span>
            <p className="magic-ala-preview__title">
              {lockedAla.title} — {formatBrl(lockedAla.priceBrl)}
            </p>
            <p className="muted" style={{ fontSize: '0.875rem', lineHeight: 1.5 }}>
              {lockedAla.description}
            </p>
            {lockedGallery && (
              <div
                className="magic-ala-preview__tabs"
                role="group"
                aria-label={`Alternar foto da ${lockedAla.title}`}
              >
                {lockedGallery.map((photo, photoIdx) => (
                  <button
                    key={photo.src}
                    type="button"
                    className="magic-ala-preview__tab-btn"
                    aria-pressed={previewGalleryIdx === photoIdx}
                    onClick={() => setPreviewGalleryIdx(photoIdx)}
                  >
                    {photo.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {cartItems.map((entry, idx) => {
        const entryAla = resolveAla(entry.alaId, alas, canUseMagicCatalog);
        const entryPrice = getEffectiveAlaPrice ? getEffectiveAlaPrice(entryAla) : entryAla.priceBrl;
        const entryIsPromo = isAlaInReveillonPromo ? isAlaInReveillonPromo(entryAla.id) : false;
        const entryLabelId = `checkout-ala-${entry.uid}`;
        const participantInputId = `checkout-participant-${entry.uid}`;

        return (
          <div key={entry.uid} className="cart-item-card">
            {cartItems.length > 1 && (
              <div className="cart-item-card__head">
                <span className="cart-item-card__title">
                  Fantasia {idx + 1} · {formatBrl(entryPrice)}
                  {entryIsPromo ? ' (Réveillon 50% OFF)' : ''}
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

            {lockedAlaId ? (
              <div className="ni-field">
                <span className="ni-label">
                  {cartItems.length > 1
                    ? `Ala da fantasia ${idx + 1}`
                    : 'Ala selecionada (link exclusivo)'}
                </span>
                <p className="cart-item-card__locked-ala">
                  {entryAla.code} - {entryAla.title} ({formatBrl(entryAla.priceBrl)})
                </p>
              </div>
            ) : (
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
                  {alas.map((item) => {
                    const isItemSoldOut = getTotalRemaining(item) <= 0;
                    const itemPrice = getEffectiveAlaPrice ? getEffectiveAlaPrice(item) : item.priceBrl;
                    const itemPromo = isAlaInReveillonPromo ? isAlaInReveillonPromo(item.id) : false;
                    return (
                      <option
                        key={item.id}
                        value={item.id}
                        disabled={isItemSoldOut && item.id !== entry.alaId}
                      >
                        {item.code} - {item.title} ({formatBrl(itemPrice)}
                        {itemPromo ? ' · Réveillon' : ''})
                        {isItemSoldOut ? ' (Esgotado)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="ni-field">
              <span className="ni-label">Selecione o tamanho (toque no botão):</span>
              <div
                className={
                  entryAla.availableSizes.length > 5
                    ? 'size-tile-grid size-tile-grid--extended'
                    : 'size-tile-grid'
                }
                role="group"
                aria-label={`Tamanhos da fantasia ${idx + 1}`}
              >
                {entryAla.availableSizes.map((s) => {
                  const sizeRemaining = entryAla.stockBySize[s] ?? 0;
                  const isSizeSoldOut = sizeRemaining <= 0;
                  const titleText = isSizeSoldOut
                    ? `Tamanho ${s} — Esgotado`
                    : sizeRemaining === 1
                      ? `Tamanho ${s} — 1 vaga disponível`
                      : `Tamanho ${s} — ${sizeRemaining} vagas disponíveis`;
                  return (
                    <button
                      key={s}
                      type="button"
                      className="size-tile"
                      aria-pressed={entry.size === s}
                      disabled={isSizeSoldOut}
                      title={titleText}
                      aria-label={isSizeSoldOut ? `Tamanho ${s} — Esgotado` : undefined}
                      onClick={() => onUpdateItem(entry.uid, { size: s })}
                    >
                      {s}
                    </button>
                  );
                })}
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

      <CheckoutCouponField
        idPrefix="cart"
        couponInput={couponInput}
        appliedCouponCode={appliedCouponCode}
        discountAmount={discountAmount}
        couponFeedback={couponFeedback}
        onChangeInput={onChangeCouponInput}
        onApply={onApplyCoupon}
        onRemove={onRemoveCoupon}
      />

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
        {reveillonSavingsAmount > 0 && (
          <div className="cart-summary-list">
            <div className="cart-summary-list__row reveillon-savings-row">
              <span>Promoção de Réveillon (50% OFF)</span>
              <strong>- {formatBrl(reveillonSavingsAmount)}</strong>
            </div>
          </div>
        )}
        {discountAmount > 0 && appliedCouponCode && (
          <div className="cart-summary-list">
            <div className="cart-summary-list__row">
              <span>Subtotal</span>
              <span>{formatBrl(subtotalAmount)}</span>
            </div>
            <div className="cart-summary-list__row cart-summary-list__discount">
              <span>Cupom {appliedCouponCode}</span>
              <strong>- {formatBrl(discountAmount)}</strong>
            </div>
          </div>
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
