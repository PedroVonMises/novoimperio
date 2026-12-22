/**
 * Garante que docs/ai continue confiável: resumo em cada nota, caminhos que existem,
 * notas de fluxo com as mesmas seções e tudo listado no índice.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const H2 = [
  'Sub-features',
  'How to get to it (user POV)',
  'Driving it with Playwright',
  'Gotchas',
];
const files = existsSync('docs/ai')
  ? readdirSync('docs/ai', { recursive: true })
      .map((f) => `docs/ai/${String(f).replaceAll('\\', '/')}`)
      .filter((f) => f.endsWith('.md'))
  : [];
const index = existsSync('docs/ai/README.md') ? readFileSync('docs/ai/README.md', 'utf8') : '';
const issues = index ? [] : ['docs/ai/README.md ausente'];

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  if (!/^summary: \S/m.test(frontmatter)) issues.push(`${file}: falta summary`);
  for (const [, path] of text.matchAll(
    /`((?:src|api|shared|tests|scripts|docs)\/[\w./-]+\.\w+)`/g,
  )) {
    if (!existsSync(path)) issues.push(`${file}: caminho inexistente ${path}`);
  }
  if (file.includes('/features/')) {
    const found = [...text.matchAll(/^## (.+?)\r?$/gm)].map((m) => m[1]);
    if (found.join('|') !== H2.join('|')) issues.push(`${file}: seções fora do contrato`);
  }
  if (!file.endsWith('README.md') && !index.includes(file.replace('docs/ai/', ''))) {
    issues.push(`${file}: fora do índice`);
  }
}

if (issues.length > 0) {
  console.error(issues.join('\n'));
  process.exit(1);
}
console.log(`docs/ai: ${files.length} arquivos válidos`);
