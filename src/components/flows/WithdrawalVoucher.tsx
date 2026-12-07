import { Check, MapPin, Printer } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { WhatsAppIcon } from '../ui/WhatsAppFloat';
import { ProtocolQr } from '../ui/ProtocolQr';
import { formatBrl, type CostumeSize } from '../../data/alas';
import { ENREDO_2027, SCHOOL_IDENTITY } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_CONTACTS } from '../../data/placeholders';

export type VoucherPaymentMethod = 'PIX' | 'CREDIT_CARD' | 'CASH';

export interface VoucherCostumeItem {
  alaId: string;
  alaCode: string;
  alaTitle: string;
  size: CostumeSize;
  unitPriceBrl: number;
  participantName?: string;
}

export interface WithdrawalVoucherProps {
  protocol: string;
  amountBrl: number;
  paymentMethod: VoucherPaymentMethod;
  buyerName: string;
  buyerWhatsapp?: string;
  items: readonly VoucherCostumeItem[];
  referralCode?: string;
  couponCode?: string;
  discountBrl?: number;
  mode?: 'paid' | 'cash_reservation';
}

const PAYMENT_METHOD_LABELS: Record<VoucherPaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de Crédito/Débito',
  CASH: 'Dinheiro (na retirada)',
};

/** Código QR escaneável que codifica o protocolo oficial de retirada (NI2027-....). */

export function WithdrawalVoucher({
  protocol,
  amountBrl,
  paymentMethod,
  buyerName,
  buyerWhatsapp,
  items,
  referralCode,
  couponCode,
  discountBrl,
  mode = 'paid',
}: WithdrawalVoucherProps) {
  const isCashReservation = mode === 'cash_reservation';
  const safeBuyerName = buyerName.trim() || 'Desfilante Imperiano';
  const itemsSummary = items
    .map((item, idx) => {
      const person = item.participantName?.trim() || safeBuyerName;
      return `${idx + 1}. ${item.alaCode} - ${item.alaTitle} (Tam. ${item.size}) - ${person}`;
    })
    .join('\n');

  const whatsappMessage = [
    isCashReservation
      ? `Olá, ${SCHOOL_IDENTITY.shortName}! Reserva em dinheiro confirmada para pagamento na retirada:`
      : `Olá, ${SCHOOL_IDENTITY.shortName}! Pagamento confirmado - Comprovante de Retirada:`,
    `Protocolo: ${protocol}`,
    `Responsável: ${safeBuyerName}`,
    buyerWhatsapp ? `WhatsApp: ${buyerWhatsapp}` : null,
    `Fantasias (${items.length}):`,
    itemsSummary,
    isCashReservation
      ? `Valor a pagar em dinheiro na retirada: ${formatBrl(amountBrl)}`
      : `Total pago: ${formatBrl(amountBrl)} (${PAYMENT_METHOD_LABELS[paymentMethod]})`,
    couponCode && discountBrl ? `Cupom aplicado: ${couponCode} (-${formatBrl(discountBrl)})` : null,
    referralCode ? `Indicação: ${referralCode}` : null,
    `Local de retirada: ${PLACEHOLDER_CONTACTS.quadraAddressDisplay}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <section
      className="withdrawal-voucher"
      aria-labelledby="voucher-title"
    >
      <div className="withdrawal-voucher__head">
        <div>
          <p className="t-eyebrow t-eyebrow--accent">
            {isCashReservation
              ? `COMPROVANTE DE RESERVA · CARNAVAL ${ENREDO_2027.year}`
              : `COMPROVANTE DE RETIRADA - CARNAVAL ${ENREDO_2027.year}`}
          </p>
          <h3 id="voucher-title" className="t-h3" style={{ marginTop: '4px' }}>
            {SCHOOL_IDENTITY.fullName}
          </h3>
        </div>
        <span className="withdrawal-voucher__status">
          <Check size={18} aria-hidden="true" />
          {isCashReservation ? 'Reserva Confirmada · Pagar na Retirada' : 'Pagamento Confirmado'}
        </span>
      </div>

      <div className="withdrawal-voucher__hero">
        <div className="withdrawal-voucher__qr-wrap">
          <ProtocolQr value={protocol} sizePx={156} margin={2} />
          <span className="withdrawal-voucher__qr-caption">
            Apresente na quadra
          </span>
        </div>

        <div className="withdrawal-voucher__meta">
          <div className="withdrawal-voucher__protocol-box">
            <span className="withdrawal-voucher__meta-label">Protocolo Oficial</span>
            <strong className="withdrawal-voucher__protocol-code">{protocol}</strong>
          </div>

          <div>
            <span className="withdrawal-voucher__meta-label">Responsável pela retirada</span>
            <p className="withdrawal-voucher__meta-value">{safeBuyerName}</p>
          </div>

          <div>
            <span className="withdrawal-voucher__meta-label">
              {isCashReservation ? 'Valor a pagar em dinheiro na retirada' : 'Total pago'}
            </span>
            <p className="withdrawal-voucher__meta-value">
              {formatBrl(amountBrl)} ({PAYMENT_METHOD_LABELS[paymentMethod]})
            </p>
          </div>

          {couponCode && discountBrl ? (
            <div>
              <span className="withdrawal-voucher__meta-label">Cupom aplicado</span>
              <p className="withdrawal-voucher__meta-value">
                {couponCode} (-{formatBrl(discountBrl)})
              </p>
            </div>
          ) : null}

          {referralCode && (
            <div>
              <span className="withdrawal-voucher__meta-label">Código de indicação</span>
              <p className="withdrawal-voucher__meta-value">{referralCode}</p>
            </div>
          )}
        </div>
      </div>

      <div className="withdrawal-voucher__section">
        <p className="withdrawal-voucher__section-title">
          Fantasias incluídas ({items.length})
        </p>
        <ul className="withdrawal-voucher__items">
          {items.map((item, index) => (
            <li key={`${item.alaId}-${index}`} className="withdrawal-voucher__item">
              <div>
                <strong>
                  {item.alaCode} - {item.alaTitle}
                </strong>
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  Tamanho: <strong>{item.size}</strong> · Desfilante:{' '}
                  <strong>{item.participantName?.trim() || safeBuyerName}</strong>
                </p>
              </div>
              <span className="withdrawal-voucher__item-price">
                {formatBrl(item.unitPriceBrl)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="withdrawal-voucher__pickup">
        <MapPin size={20} style={{ color: 'var(--ni-royal)', flexShrink: 0 }} aria-hidden="true" />
        <div>
          <p style={{ fontWeight: 800 }}>
            Local de Retirada: Quadra da Novo Império - Caratoira, Vitoria-ES
          </p>
          <p className="muted" style={{ fontSize: '0.875rem' }}>
            {isCashReservation
              ? 'Pagamento em dinheiro no ato da retirada na Quadra da Novo Império - Caratoíra, Vitória-ES. Leve este comprovante (impresso ou no celular) e um documento oficial com foto no mesmo nome e CPF do cadastro.'
              : `${ENREDO_2027.paradeDate} · ${ENREDO_2027.venue}. Leve este comprovante (impresso ou no celular) e um documento oficial com foto.`}
          </p>
        </div>
      </div>

      <div className="withdrawal-voucher__actions no-print">
        <ActionButton
          intent="confirm"
          onClick={() => window.print()}
          style={{ flex: '1 1 220px' }}
        >
          <Printer size={18} aria-hidden="true" />
          Imprimir / Salvar PDF
        </ActionButton>

        <a
          href={buildWhatsAppUrl(whatsappMessage)}
          target="_blank"
          rel="noopener noreferrer"
          className="ni-btn ni-btn--proceed withdrawal-voucher__wa-btn"
          style={{ flex: '1 1 220px' }}
        >
          <WhatsAppIcon className="withdrawal-voucher__wa-icon" />
          <span>
            {isCashReservation
              ? 'Confirmar Reserva no WhatsApp'
              : 'Enviar Comprovante no WhatsApp'}
          </span>
        </a>
      </div>
    </section>
  );
}
