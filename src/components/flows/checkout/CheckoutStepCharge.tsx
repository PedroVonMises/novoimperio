import { useEffect, useRef } from 'react';
import { Check, CheckCircle2, Copy, RefreshCw, Share2, ShieldCheck } from 'lucide-react';
import { ActionButton } from '../../ui/ActionButton';
import { WhatsAppIcon } from '../../ui/WhatsAppFloat';
import { ProtocolQr } from '../../ui/ProtocolQr';
import { WithdrawalVoucher, type VoucherCostumeItem } from '../WithdrawalVoucher';
import { formatBrl } from '../../../data/alas';
import { PLACEHOLDER_WHATSAPP } from '../../../data/placeholders';
import type { CheckoutChargeResult, CopyState } from '../../../hooks/useCostumeCheckout';
import { getCheckoutSession } from '../../../utils/referral';

interface CheckoutStepChargeProps {
  charge: CheckoutChargeResult;
  buyerName: string;
  buyerWhatsapp: string;
  resolvedItems: readonly VoucherCostumeItem[];
  referralCode?: string;
  installments: number;
  codeCopy: CopyState;
  summaryCopied: boolean;
  sharedForPayer: boolean;
  isCheckingStatus: boolean;
  statusCheckMessage: string | null;
  otherPayerSummary: string;
  onCopyCode: (text: string) => void;
  onShareForOtherPayer: (charge: CheckoutChargeResult) => void;
  onSimulatePaid: () => void;
  onCheckStatusNow: () => void;
}

/** Código já selecionado, para copiar à mão quando o navegador nega a cópia. */
function ManualPixCode({ code }: { code: string }) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    fieldRef.current?.focus();
    fieldRef.current?.select();
  }, []);

  return (
    <div className="ni-field pix-manual-code">
      <p className="ni-error" role="alert">
        O navegador não deixou copiar. O código está selecionado abaixo: copie o código pelo menu do
        aparelho.
      </p>
      <textarea
        ref={fieldRef}
        readOnly
        rows={4}
        className="ni-input"
        aria-label="Código Pix"
        value={code}
        onFocus={(event) => event.currentTarget.select()}
      />
    </div>
  );
}

export function CheckoutStepCharge({
  charge,
  buyerName,
  buyerWhatsapp,
  resolvedItems,
  referralCode,
  installments,
  codeCopy,
  summaryCopied,
  sharedForPayer,
  isCheckingStatus,
  statusCheckMessage,
  otherPayerSummary,
  onCopyCode,
  onShareForOtherPayer,
  onSimulatePaid,
  onCheckStatusNow,
}: CheckoutStepChargeProps) {
  if (charge.status === 'PAID') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="pix-confirmed-banner" role="status" aria-live="assertive">
          <p className="pix-confirmed-banner__title">
            <CheckCircle2 size={22} aria-hidden="true" />
            <span>
              {charge.method === 'PIX'
                ? 'Pix recebido e confirmado!'
                : 'Pagamento confirmado!'}
            </span>
          </p>
          <p>
            {charge.method === 'PIX'
              ? 'Seu pagamento via Pix foi confirmado pelo banco com sucesso. Guarde ou imprima o comprovante abaixo para retirar sua fantasia na quadra.'
              : 'Sua compra no cartão foi aprovada com sucesso. Guarde ou imprima o comprovante abaixo para retirar sua fantasia na quadra.'}
          </p>
        </div>
        <WithdrawalVoucher
          protocol={charge.protocol}
          amountBrl={charge.amountBrl}
          paymentMethod={charge.method}
          buyerName={buyerName}
          buyerWhatsapp={buyerWhatsapp}
          items={resolvedItems}
          referralCode={referralCode}
          couponCode={charge.couponCode}
          discountBrl={charge.discountBrl}
          savedOnDevice={getCheckoutSession(charge.protocol) !== null}
        />
      </div>
    );
  }

  if (charge.status === 'CANCELLED') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="ni-error" role="alert">
          Esta cobrança foi cancelada ou estornada. Caso ainda deseje garantir sua fantasia, feche
          esta janela e gere um novo pagamento ou fale no WhatsApp oficial.
        </div>
      </div>
    );
  }

  const pixQrImageSrc = charge.pixQrCodeBase64
    ? charge.pixQrCodeBase64.startsWith('data:image/')
      ? charge.pixQrCodeBase64
      : `data:image/png;base64,${charge.pixQrCodeBase64}`
    : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {charge.status === 'OVERDUE' && (
        <div className="ni-error" role="alert">
          Esta cobrança passou da data de vencimento. Gere um novo pagamento ou fale com nossa
          diretoria no WhatsApp oficial.
        </div>
      )}

      <div className="cnpj-verify-box">
        <p className="cnpj-verify-box__title">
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
        {charge.couponCode && charge.discountBrl ? (
          <p className="cart-summary-list__discount" style={{ fontSize: '0.875rem' }}>
            Cupom aplicado: <strong>{charge.couponCode}</strong> (-{formatBrl(charge.discountBrl)})
          </p>
        ) : null}
        {charge.provider !== 'demo' && (
          <>
            <p className="checkout-polling-note" role="status" aria-live="polite">
              Aguardando confirmação automática do pagamento (atualiza a cada 5 segundos)...
            </p>
            <ActionButton
              intent="proceed"
              size="sm"
              style={{ width: '100%', marginTop: '6px' }}
              disabled={isCheckingStatus}
              onClick={onCheckStatusNow}
            >
              <RefreshCw size={16} aria-hidden="true" />
              <span>
                {isCheckingStatus
                  ? 'Verificando confirmação do banco...'
                  : charge.method === 'PIX'
                    ? 'Já fiz o Pix — Verificar pagamento agora'
                    : 'Já paguei — Verificar pagamento agora'}
              </span>
            </ActionButton>
            {statusCheckMessage && (
              <p className="checkout-status-note" role="status" aria-live="polite">
                {statusCheckMessage}
              </p>
            )}
          </>
        )}
      </div>

      {charge.method === 'PIX' && charge.pixPayload && (
        <div className="pix-qr-box">
          {pixQrImageSrc ? (
            <img
              src={pixQrImageSrc}
              width={196}
              height={196}
              alt="Código QR Pix oficial para pagamento da fantasia Novo Império"
              style={{ borderRadius: '6px', background: '#FFFFFF' }}
            />
          ) : (
            <ProtocolQr value={charge.pixPayload} sizePx={196} margin={2} />
          )}

          <ActionButton
            intent="confirm"
            style={{ width: '100%', minHeight: '56px' }}
            onClick={() => onCopyCode(charge.pixPayload!)}
          >
            {codeCopy === 'copied' ? (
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
          {codeCopy === 'denied' && <ManualPixCode code={charge.pixPayload} />}

          <ol className="pix-steps">
            <li>
              <strong>1.</strong> Toque no botão azul acima para copiar o código Pix.
            </li>
            <li>
              <strong>2.</strong> Abra o aplicativo do seu banco e escolha{' '}
              <strong>Pix → Pix Copia e Cola</strong>.
            </li>
            <li>
              <strong>3.</strong> Confira o nome{' '}
              <strong>{PLACEHOLDER_WHATSAPP.officialReceiverName}</strong> e confirme o valor de{' '}
              <strong>{formatBrl(charge.amountBrl)}</strong>. Você tem{' '}
              <strong>{charge.expiresInMinutes} minutos</strong> para pagar com calma.
            </li>
          </ol>

          {charge.checkoutUrl && (
            <a
              href={charge.checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ni-btn ni-btn--proceed ni-btn--sm"
              style={{ width: '100%' }}
            >
              Abrir fatura segura no gateway (
              {charge.provider === 'infinitepay' ? 'InfinitePay' : 'Asaas'})
            </a>
          )}
        </div>
      )}

      {charge.method === 'PIX' && !charge.pixPayload && charge.checkoutUrl && (
        <div className="pix-qr-box">
          <p style={{ fontWeight: 700, textAlign: 'center' }}>
            Cobrança segura via {charge.provider === 'infinitepay' ? 'InfinitePay' : 'gateway oficial'} pronta para pagamento no Pix.
          </p>
          <a
            href={charge.checkoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ni-btn ni-btn--confirm"
            style={{ width: '100%', minHeight: '56px' }}
          >
            Abrir Tela Segura de Pagamento (Pix)
          </a>
          <p className="muted" style={{ fontSize: '0.875rem', textAlign: 'center' }}>
            Ao concluir o pagamento e voltar para esta página, seu comprovante de retirada será atualizado automaticamente.
          </p>
        </div>
      )}

      {charge.method === 'CREDIT_CARD' && (
        <div className="pix-qr-box">
          <p style={{ fontWeight: 700, textAlign: 'center' }}>
            Cobrança segura no Cartão de Crédito/Débito ({installments}× de{' '}
            {formatBrl(charge.amountBrl / installments)}) preparada via{' '}
            {charge.provider === 'infinitepay' ? 'InfinitePay' : 'Asaas'}.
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
          ) : charge.provider === 'demo' ? (
            <ActionButton intent="confirm" style={{ width: '100%' }} onClick={onSimulatePaid}>
              Confirmar Pagamento no Cartão (Demonstração)
            </ActionButton>
          ) : (
            <p className="muted" style={{ textAlign: 'center' }}>Aguarde o link de pagamento seguro ser gerado...</p>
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
            {!sharedForPayer
              ? 'Gerar link para outro pagar'
              : summaryCopied
                ? 'Resumo copiado! Envie para quem vai pagar'
                : 'Resumo pronto abaixo para enviar'}
          </span>
        </ActionButton>
        <p className="muted" style={{ fontSize: '0.875rem' }}>
          Prepara o resumo completo com Pix Copia e Cola ou link para um familiar ou amigo pagar
          para você.
        </p>

        {sharedForPayer && (
          <div
            className="share-payer-preview"
            role="region"
            aria-label="Resumo para outro pagador"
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