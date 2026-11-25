import { useMemo } from 'react';
import { Check, Copy, Share2, ShieldCheck } from 'lucide-react';
import { ActionButton } from '../../ui/ActionButton';
import { WhatsAppIcon } from '../../ui/WhatsAppFloat';
import { WithdrawalVoucher, type VoucherCostumeItem } from '../WithdrawalVoucher';
import { formatBrl } from '../../../data/alas';
import { PLACEHOLDER_WHATSAPP } from '../../../data/placeholders';
import type { CheckoutChargeResult } from '../../../hooks/useCostumeCheckout';

/** Deterministic SVG preview used ONLY in local demo mode (live Asaas returns real pixQrCodeBase64). */
function PixQrPreviewSvg({ seed }: { seed: string }) {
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
      width={196}
      height={196}
      viewBox="0 0 21 21"
      shapeRendering="crispEdges"
      role="img"
      aria-label="Código QR Pix demonstrativo para pagamento da fantasia Novo Império"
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

interface CheckoutStepChargeProps {
  charge: CheckoutChargeResult;
  buyerName: string;
  buyerWhatsapp: string;
  resolvedItems: readonly VoucherCostumeItem[];
  referralCode?: string;
  installments: number;
  copiedCode: boolean;
  sharedForPayer: boolean;
  otherPayerSummary: string;
  onCopyCode: (text: string) => void;
  onShareForOtherPayer: (charge: CheckoutChargeResult) => void;
  onSimulatePaid: () => void;
}

export function CheckoutStepCharge({
  charge,
  buyerName,
  buyerWhatsapp,
  resolvedItems,
  referralCode,
  installments,
  copiedCode,
  sharedForPayer,
  otherPayerSummary,
  onCopyCode,
  onShareForOtherPayer,
  onSimulatePaid,
}: CheckoutStepChargeProps) {
  if (charge.status === 'PAID') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <WithdrawalVoucher
          protocol={charge.protocol}
          orderId={charge.orderId}
          amountBrl={charge.amountBrl}
          paymentMethod={charge.method}
          buyerName={buyerName}
          buyerWhatsapp={buyerWhatsapp}
          items={resolvedItems}
          referralCode={referralCode}
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="cnpj-verify-box">
        <p style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--ni-royal)' }}>
          <ShieldCheck size={20} aria-hidden="true" />
          Confira antes de pagar (Segurança Anti-Golpe)
        </p>
        <p>
          Recebedor oficial: <strong>{PLACEHOLDER_WHATSAPP.officialReceiverName}</strong>
        </p>
        <p className="muted" style={{ fontSize: '0.875rem' }} data-assumed="true">
          {PLACEHOLDER_WHATSAPP.cnpjDisplay} · Pedido <strong>{charge.protocol}</strong> · Valor:{' '}
          <strong>{formatBrl(charge.amountBrl)}</strong>
        </p>
        {charge.provider !== 'demo' && (
          <p className="checkout-polling-note" role="status" aria-live="polite">
            Aguardando confirmação automática do pagamento (atualiza a cada 5 segundos)...
          </p>
        )}
      </div>

      {charge.method === 'PIX' && charge.pixPayload && (
        <div className="pix-qr-box">
          {charge.pixQrCodeBase64 ? (
            <img
              src={`data:image/png;base64,${charge.pixQrCodeBase64}`}
              width={196}
              height={196}
              alt="Código QR Pix oficial para pagamento da fantasia Novo Império"
              style={{ borderRadius: '6px', background: '#FFFFFF' }}
            />
          ) : (
            <PixQrPreviewSvg seed={charge.pixPayload} />
          )}

          <ActionButton
            intent="confirm"
            style={{ width: '100%', minHeight: '56px' }}
            onClick={() => onCopyCode(charge.pixPayload!)}
          >
            {copiedCode ? (
              <>
                <Check size={20} aria-hidden="true" />
                Código Copiado! Agora abra o app do seu banco
              </>
            ) : (
              <>
                <Copy size={20} aria-hidden="true" />
                Copiar Código Pix (Copia e Cola)
              </>
            )}
          </ActionButton>

          <ol className="pix-steps">
            <li>
              <strong>1.</strong> Toque no botão azul acima para copiar o código Pix.
            </li>
            <li>
              <strong>2.</strong> Abra o aplicativo do seu banco e escolha{' '}
              <strong>Pix -&gt; Pix Copia e Cola</strong>.
            </li>
            <li>
              <strong>3.</strong> Confira o nome{' '}
              <strong>{PLACEHOLDER_WHATSAPP.officialReceiverName}</strong> e confirme o valor de{' '}
              <strong>{formatBrl(charge.amountBrl)}</strong>. Você tem{' '}
              <strong>{charge.expiresInMinutes} minutos</strong> para pagar com calma.
            </li>
          </ol>
        </div>
      )}

      {charge.method === 'BOLETO' && charge.boletoLine && (
        <div className="pix-qr-box">
          <p style={{ fontWeight: 700, textAlign: 'center' }}>
            Linha digitável do Boleto Bancário:
          </p>
          <code
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.875rem',
              wordBreak: 'break-all',
              padding: '10px',
              backgroundColor: 'var(--ni-alabaster)',
              borderRadius: '4px',
            }}
          >
            {charge.boletoLine}
          </code>
          <ActionButton
            intent="confirm"
            style={{ width: '100%', minHeight: '56px' }}
            onClick={() => onCopyCode(charge.boletoLine!)}
          >
            <Copy size={18} aria-hidden="true" />
            {copiedCode ? 'Código do Boleto Copiado!' : 'Copiar Código do Boleto'}
          </ActionButton>
        </div>
      )}

      {charge.method === 'CREDIT_CARD' && (
        <div className="pix-qr-box">
          <p style={{ fontWeight: 700, textAlign: 'center' }}>
            Cobrança segura no Cartão ({installments}× de{' '}
            {formatBrl(charge.amountBrl / installments)}) preparada via Asaas.
          </p>
          {charge.checkoutUrl ? (
            <a
              href={charge.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ni-btn ni-btn--confirm"
              style={{ width: '100%' }}
            >
              Abrir Tela Segura de Cartão
            </a>
          ) : (
            <ActionButton intent="confirm" style={{ width: '100%' }} onClick={onSimulatePaid}>
              Confirmar Pagamento no Cartão (Demonstração)
            </ActionButton>
          )}
        </div>
      )}

      {/* Share payment summary so a relative/friend can pay for the shopper */}
      <div className="share-payer-box">
        <ActionButton
          intent="proceed"
          style={{ width: '100%' }}
          onClick={() => onShareForOtherPayer(charge)}
        >
          <Share2 size={18} aria-hidden="true" />
          <span>
            {sharedForPayer
              ? 'Resumo copiado! Envie para quem vai pagar'
              : 'Gerar link para outro pagar'}
          </span>
        </ActionButton>
        <p className="muted" style={{ fontSize: '0.875rem' }}>
          Copia o resumo completo com Pix Copia e Cola ou link para um familiar ou amigo pagar para
          você.
        </p>

        {sharedForPayer && (
          <div
            className="share-payer-preview"
            role="region"
            aria-label="Resumo copiado para outro pagador"
          >
            <pre className="share-payer-preview__text">{otherPayerSummary}</pre>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(otherPayerSummary)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ni-btn ni-btn--proceed ni-btn--sm"
              style={{ width: '100%' }}
            >
              <WhatsAppIcon className="share-payer-preview__wa-icon" />
              <span>Enviar este resumo no WhatsApp</span>
            </a>
          </div>
        )}
      </div>

      {charge.provider === 'demo' && charge.method !== 'CREDIT_CARD' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <ActionButton intent="proceed" size="sm" onClick={onSimulatePaid}>
            Simular Confirmação de Pagamento (Teste)
          </ActionButton>
        </div>
      )}
    </div>
  );
}
