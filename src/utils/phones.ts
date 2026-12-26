/**
 * Formatação de telefone brasileiro (WhatsApp/telefone).
 * Utilidade única e compartilhada: checkout (buyer.whatsapp), visita à quadra
 * e qualquer outro formulário que aceite telefone com DDD.
 *
 * Mantém apenas dígitos, no máximo 11 (DDD + 9 dígitos).
 */

export function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function phoneDigitsOnly(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 11);
}
