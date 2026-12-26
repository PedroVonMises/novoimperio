interface CheckoutStepBuyerProps {
  buyerName: string;
  buyerCpf: string;
  buyerWhatsapp: string;
  buyerEmail: string;
  stepError: string | null;
  onChangeName: (value: string) => void;
  onChangeCpf: (value: string) => void;
  onChangeWhatsapp: (value: string) => void;
  onChangeEmail: (value: string) => void;
}

export function CheckoutStepBuyer({
  buyerName,
  buyerCpf,
  buyerWhatsapp,
  buyerEmail,
  stepError,
  onChangeName,
  onChangeCpf,
  onChangeWhatsapp,
  onChangeEmail,
}: CheckoutStepBuyerProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <p className="muted" style={{ fontSize: '0.9375rem' }}>
        Não precisa criar senha nem cadastro longo. Preencha apenas os dados para o seu comprovante
        de retirada na quadra:
      </p>

      <div className="ni-field">
        <label htmlFor="buyer-name" className="ni-label">
          Seu nome completo
        </label>
        <input
          id="buyer-name"
          type="text"
          autoComplete="name"
          className="ni-input"
          placeholder="Ex.: Maria das Graças Silva"
          value={buyerName}
          onChange={(e) => onChangeName(e.target.value)}
        />
      </div>

      <div className="grid-2">
        <div className="ni-field">
          <label htmlFor="buyer-cpf" className="ni-label">
            CPF (apenas números)
          </label>
          <input
            id="buyer-cpf"
            type="text"
            inputMode="numeric"
            className="ni-input"
            placeholder="000.000.000-00"
            value={buyerCpf}
            onChange={(e) => onChangeCpf(e.target.value)}
          />
        </div>

        <div className="ni-field">
          <label htmlFor="buyer-whatsapp" className="ni-label">
            WhatsApp com DDD
          </label>
          <input
            id="buyer-whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="ni-input"
            placeholder="(27) 99999-0000"
            value={buyerWhatsapp}
            onChange={(e) => onChangeWhatsapp(e.target.value)}
          />
        </div>
      </div>

      <div className="ni-field">
        <label htmlFor="buyer-email" className="ni-label">
          E-mail (opcional)
        </label>
        <input
          id="buyer-email"
          type="email"
          autoComplete="email"
          aria-describedby="buyer-email-hint"
          className="ni-input"
          placeholder="seuemail@exemplo.com"
          value={buyerEmail}
          onChange={(e) => onChangeEmail(e.target.value)}
        />
        <p id="buyer-email-hint" className="muted" style={{ fontSize: '0.875rem' }}>
          Vai para a empresa que processa o pagamento, que pode enviar avisos da cobrança. O
          comprovante aparece aqui no site.
        </p>
      </div>

      {stepError && (
        <p className="ni-error" role="alert">
          {stepError}
        </p>
      )}
    </div>
  );
}
