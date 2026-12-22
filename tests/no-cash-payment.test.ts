import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// A venda em dinheiro foi descontinuada. A retenção temporária de estoque
// (`reservationId`) e o evento RECEIVED_IN_CASH do Asaas continuam: não são formas de pagamento.
const FORBIDDEN_CODES = /\bCASH\b|\bRESERVED\b/;
const FORBIDDEN_WORDS =
  /dinheiro|cash_|Banknote|reservas? (na|em) quadra|Reserva Quadra|Reservar Fantasia|reserved(Orders|Costumes|RevenueBrl|Units)|--reserved|admin-reserved|method-cash|bar-cash/i;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(tsx?|css|html)$/.test(entry.name) ? [path] : [];
  });
}

it('keeps the discontinued cash reservation out of the code', () => {
  const hits = ['src', 'api', 'shared', 'admin'].flatMap(sourceFiles).flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line, index) => ({ at: `${file}:${index + 1}`, line }))
      .filter(({ line }) => FORBIDDEN_CODES.test(line) || FORBIDDEN_WORDS.test(line))
      .map(({ at, line }) => `${at} ${line.trim()}`),
  );
  expect(hits).toEqual([]);
});
