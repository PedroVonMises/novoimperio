import { useMemo } from 'react';
import { Check, MapPin, Printer } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { WhatsAppIcon } from '../ui/WhatsAppFloat';
import { formatBrl, type CostumeSize } from '../../data/alas';
import { ENREDO_2027, SCHOOL_IDENTITY } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_CONTACTS } from '../../data/placeholders';

export type VoucherPaymentMethod = 'PIX' | 'CREDIT_CARD' | 'BOLETO';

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
  orderId: string;
  amountBrl: number;
  paymentMethod: VoucherPaymentMethod;
  buyerName: string;
  buyerWhatsapp?: string;
  items: readonly VoucherCostumeItem[];
  referralCode?: string;
}

const PAYMENT_METHOD_LABELS: Record<VoucherPaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de Crédito',
  BOLETO: 'Boleto Bancário',
};

function VoucherQrSvg({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    const grid: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < 21; r++) {
      for (let c = 0; c < 21; c++) {
        const inTopLeft = r < 7 && c < 7;
        const inTopRight = r < 7 && c >= 14;
        const inBottomLeft = r >= 14 && c < 7;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = r < 7 ? r : r - 14;
          const lc = c < 7 ? c : c - 14;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          grid.push(border || center);
        } else {
          hash ^= (r * 31 + c * 17) & 0xff;
          hash = Math.imul(hash, 16777619);
          grid.push((hash >>> 0) % 2 === 0);
        }
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      width={156}
      height={156}
      viewBox="0 0 21 21"
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR Code do comprovante de retirada ${seed}`}
      className="withdrawal-voucher__qr-svg"
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={idx % 21}
            y={Math.floor(idx / 21)}
            width="1"
            height="1"
            fill="#121212"
          />
        ) : null,
      )}
    </svg>
  );
}

export function WithdrawalVoucher({
  protocol,
  orderId,
  amountBrl,
  paymentMethod,
  buyerName,
  buyerWhatsapp,
  items,
  referralCode,
}: WithdrawalVoucherProps) {
  const safeBuyerName = buyerName.trim() || 'Desfilante Imperiano';
  const itemsSummary = items
    .map((item, idx) => {
      const person = item.participantName?.trim() || safeBuyerName;
      return `${idx + 1}. ${item.alaCode} - ${item.alaTitle} (Tam. ${item.size}) - ${person}`;
    })
    .join('\n');

  const whatsappMessage = [
    `Olá, ${SCHOOL_IDENTITY.shortName}! Pagamento confirmado - Comprovante de Retirada:`,
    `Protocolo: ${protocol}`,
    `Responsável: ${safeBuyerName}`,
    buyerWhatsapp ? `WhatsApp: ${buyerWhatsapp}` : null,
    `Fantasias (${items.length}):`,
    itemsSummary,
    `Total pago: ${formatBrl(amountBrl)} (${PAYMENT_METHOD_LABELS[paymentMethod]})`,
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
            COMPROVANTE DE RETIRADA - CARNAVAL {ENREDO_2027.year}
          </p>
          <h3 id="voucher-title" className="t-h3" style={{ marginTop: '4px' }}>
            {SCHOOL_IDENTITY.fullName}
          </h3>
        </div>
        <span className="withdrawal-voucher__status">
          <Check size={18} aria-hidden="true" />
          Pagamento Confirmado
        </span>
      </div>

      <div className="withdrawal-voucher__hero">
        <div className="withdrawal-voucher__qr-wrap">
          <VoucherQrSvg seed={`${protocol}|${orderId}|${safeBuyerName}`} />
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
            <span className="withdrawal-voucher__meta-label">Total pago</span>
            <p className="withdrawal-voucher__meta-value">
              {formatBrl(amountBrl)} ({PAYMENT_METHOD_LABELS[paymentMethod]})
            </p>
          </div>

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
            {ENREDO_2027.paradeDate} · {ENREDO_2027.venue}. Leve este comprovante (impresso ou no
            celular) e um documento oficial com foto.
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
          <span>Enviar Comprovante no WhatsApp</span>
        </a>
      </div>
    </section>
  );
}
