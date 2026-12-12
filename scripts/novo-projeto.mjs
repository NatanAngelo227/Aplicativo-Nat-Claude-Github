#!/usr/bin/env node
// Adiciona (ou remove) um projeto do app pela linha de comando.
//
//   node scripts/novo-projeto.mjs --titulo "Landing Clínica Sorriso" --descricao "Versão 2" caminho/para/site/
//   node scripts/novo-projeto.mjs --titulo "Proposta" proposta.pdf
//   node scripts/novo-projeto.mjs --titulo "Carrossel Black Friday" slide1.png slide2.png slide3.png
//   node scripts/novo-projeto.mjs --titulo "Reels" --capa capa.jpg video.mp4
//   node scripts/novo-projeto.mjs --remover id-do-projeto
//
// Opções: --tipo site|pdf|imagens|video (detectado sozinho), --data AAAA-MM-DD, --id meu-id, --capa imagem,
//         --salvar-dados (só para sites NOSSOS que precisam guardar dados no aparelho, ex.: fichas de treino).
// Depois: git add -A && git commit -m "..." && git push
import { readFileSync, writeFileSync, mkdirSync, cpSync, statSync, readdirSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { join, basename, extname, relative, dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INDICE = join(RAIZ, 'projetos', 'projetos.json');
const IMG = /\.(jpe?g|png|webp|gif|avif|svg)$/i;
const VID = /\.(mp4|m4v|webm|mov)$/i;

const args = process.argv.slice(2);
const op = {};
const arquivos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--salvar-dados') op['salvar-dados'] = true;
  else if (args[i].startsWith('--')) op[args[i].slice(2)] = args[++i];
  else arquivos.push(args[i]);
}

const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'projeto';
const nomeArquivo = (n) => slug(n.replace(/\.[^.]+$/, '')) + extname(n).toLowerCase();
const indice = existsSync(INDICE) ? JSON.parse(readFileSync(INDICE, 'utf8')) : { projetos: [] };
const salvar = () => {
  indice.atualizado = new Date().toISOString();
  writeFileSync(INDICE, JSON.stringify(indice, null, 2) + '\n');
};

if (op.remover) {
  const antes = indice.projetos.length;
  indice.projetos = indice.projetos.filter((p) => p.id !== op.remover);
  rmSync(join(RAIZ, 'projetos', op.remover), { recursive: true, force: true });
  salvar();
  console.log(antes === indice.projetos.length ? `Nenhum projeto com id "${op.remover}".` : `Removido: ${op.remover}`);
  process.exit(0);
}

if (!op.titulo || !arquivos.length) {
  console.error('Uso: node scripts/novo-projeto.mjs --titulo "Título" [--descricao "..."] arquivos-ou-pasta...');
  process.exit(1);
}

// Lista os arquivos de entrada; uma pasta vira um site com tudo que está dentro.
const listarPasta = (pasta) => readdirSync(pasta, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && !/(^|[\\/])\./.test(relative(pasta, join(d.parentPath ?? d.path, d.name))))
  .map((d) => join(d.parentPath ?? d.path, d.name));
let entradas = [];
let pastaBase = null;
if (arquivos.length === 1 && statSync(arquivos[0]).isDirectory()) {
  pastaBase = arquivos[0];
  entradas = listarPasta(pastaBase).map((f) => ({ origem: f, destino: relative(pastaBase, f).split('\\').join('/') }));
} else {
  entradas = arquivos.map((f) => ({ origem: f, destino: basename(f) }));
}

const nomes = entradas.map((e) => e.destino.toLowerCase());
const tipo = op.tipo || (nomes.some((n) => /\.html?$/.test(n)) ? 'site'
  : nomes.some((n) => n.endsWith('.pdf')) ? 'pdf'
  : nomes.some((n) => VID.test(n)) ? 'video'
  : nomes.every((n) => IMG.test(n)) ? 'imagens' : null);
if (!tipo) { console.error('Não consegui descobrir o tipo. Use --tipo site|pdf|imagens|video'); process.exit(1); }

if (tipo !== 'site') {
  entradas = entradas.filter((e) => ({ pdf: /\.pdf$/i, video: VID, imagens: IMG })[tipo].test(e.destino))
    .sort((a, b) => a.destino.localeCompare(b.destino, 'pt-BR', { numeric: true }))
    .map((e) => ({ ...e, destino: nomeArquivo(e.destino) }));
  if (tipo !== 'imagens') entradas = entradas.slice(0, 1);
}
for (const e of entradas) {
  if (statSync(e.origem).size > 95 * 1024 * 1024) { console.error(`${e.origem} passa de 95 MB: o GitHub não aceita.`); process.exit(1); }
}

let id = op.id || slug(op.titulo);
while (indice.projetos.some((p) => p.id === id)) id = `${slug(op.titulo).slice(0, 42)}-${Math.random().toString(36).slice(2, 6)}`;
const destino = join(RAIZ, 'projetos', id);
mkdirSync(destino, { recursive: true });
for (const e of entradas) {
  mkdirSync(dirname(join(destino, e.destino)), { recursive: true });
  cpSync(e.origem, join(destino, e.destino));
}

const lista = entradas.map((e) => e.destino);
const principal = tipo === 'site'
  ? (lista.filter((f) => /\.html?$/i.test(f)).sort((a, b) => a.split('/').length - b.split('/').length)
      .find((f) => /(^|\/)index\.html?$/i.test(f)) || lista.find((f) => /\.html?$/i.test(f)))
  : lista[0];

// Capa: a informada, a primeira imagem, um print do site, a 1ª página do PDF ou um quadro do vídeo.
let capa = null;
const nomeCapa = lista.includes('capa.jpg') ? 'capa-app.jpg' : 'capa.jpg';
const alvoCapa = join(destino, nomeCapa);
try {
  if (op.capa) {
    copyFileSync(op.capa, join(destino, 'capa-personalizada' + extname(op.capa).toLowerCase()));
    capa = 'capa-personalizada' + extname(op.capa).toLowerCase();
  } else if (tipo === 'imagens') {
    capa = lista[0];
  } else if (tipo === 'site') {
    let pw;
    try { pw = createRequire(import.meta.url)('playwright'); } catch { pw = await import('playwright'); }
    const { chromium } = pw;
    const nav = await chromium.launch();
    const pg = await nav.newPage({ viewport: { width: 1280, height: 800 } });
    await pg.goto('file://' + join(destino, principal), { waitUntil: 'load', timeout: 20000 });
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: alvoCapa, type: 'jpeg', quality: 80 });
    await nav.close();
    capa = nomeCapa;
  } else if (tipo === 'pdf') {
    execFileSync('pdftoppm', ['-jpeg', '-jpegopt', 'quality=80', '-scale-to', '960', '-singlefile', '-f', '1', join(destino, principal), alvoCapa.replace(/\.jpg$/, '')]);
    capa = nomeCapa;
  } else if (tipo === 'video') {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', '1', '-i', join(destino, principal), '-frames:v', '1', '-vf', 'scale=960:-2', alvoCapa]);
    capa = nomeCapa;
  }
} catch (err) {
  console.warn('Capa não gerada (o app usa uma capa automática):', err.message.split('\n')[0]);
  capa = null;
}

const entrada = {
  id,
  titulo: op.titulo,
  descricao: op.descricao || '',
  tipo,
  arquivos: lista,
  ...(tipo === 'site' ? { principal } : {}),
  capa,
  ...(op['salvar-dados'] && tipo === 'site' ? { salvarDados: true } : {}),
  data: op.data || new Date().toLocaleDateString('sv-SE'),
};
indice.projetos.unshift(entrada);
salvar();
console.log(`Adicionado: ${op.titulo} (${tipo}, ${lista.length} arquivo${lista.length > 1 ? 's' : ''}) → projetos/${id}/`);
