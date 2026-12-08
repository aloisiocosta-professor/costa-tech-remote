import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const sha = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(sha ?? '')) throw new Error('Informe o SHA Git completo.');
const source = new URL('../site/', import.meta.url);
const allow = ['index.html', 'style.css'];
const files = await readdir(source, { withFileTypes: true });
if (files.length !== allow.length || !files.every(file => file.isFile() && allow.includes(file.name))) {
  throw new Error('Apenas index.html e style.css são publicáveis.');
}
const out = resolve('dist-pages');
await mkdir(out, { recursive: true });
if ((await readdir(out)).length) throw new Error('Use uma pasta de saída vazia.');
for (const name of allow) {
  const contents = await readFile(new URL(name, source), 'utf8');
  if (/<\s*(?:script|form|iframe)\b|\b(?:onload|onclick)\s*=|\?token=|\b(?:127\.0\.0\.1|192\.168\.)/i.test(contents)) {
    throw new Error('Artefato não permitido na documentação: ' + name);
  }
  if (name === 'index.html' && !/<main\b[^>]*id="conteudo"/.test(contents)) {
    throw new Error('A documentação deve ter o marco de conteúdo principal.');
  }
  await writeFile(resolve(out, name), contents, { flag: 'wx' });
}
await writeFile(resolve(out, 'versao.json'), JSON.stringify({sha, componente:'documentacao'}, null, 2) + '\n', { flag: 'wx' });
console.log('Artefato estático verificado: index.html, style.css e versao.json');
