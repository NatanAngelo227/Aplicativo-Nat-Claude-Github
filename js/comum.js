// Código compartilhado entre o app e o painel.

export const ICONES = {
  site: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  imagens: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  video: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="14" height="14" rx="2"/><path d="m17 10 4-2.5v9L17 14"/></svg>',
};

export const TIPOS = {
  site: { rotulo: 'Site', plural: 'Sites', cor: '#5b8cff' },
  pdf: { rotulo: 'PDF', plural: 'PDFs', cor: '#ff6b4a' },
  imagens: { rotulo: 'Imagens', plural: 'Imagens', cor: '#c46bff' },
  video: { rotulo: 'Vídeo', plural: 'Vídeos', cor: '#2fd39b' },
};

export const PASTA = 'projetos';
export const INDICE = `${PASTA}/projetos.json`;

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Monta a URL de um arquivo do projeto, codificando cada parte do caminho.
export function urlArquivo(p, arquivo) {
  if (!arquivo) return '';
  if (/^https?:\/\//.test(arquivo)) return arquivo;
  return `${PASTA}/${encodeURIComponent(p.id)}/${arquivo.split('/').map(encodeURIComponent).join('/')}`;
}

// Arquivo principal: o HTML de entrada do site, o PDF, o vídeo ou a primeira imagem.
export function principal(p) {
  if (p.principal) return p.principal;
  const a = p.arquivos || [];
  if (p.tipo === 'site') return a.find((f) => /(^|\/)index\.html?$/i.test(f)) || a.find((f) => /\.html?$/i.test(f)) || a[0];
  return a[0];
}

export function capaGerada(p) {
  const cor = TIPOS[p.tipo]?.cor || '#888';
  return `<div class="capa-gerada" style="--cor-capa:${cor}"><b>${esc(p.titulo || '')}</b></div>`;
}

export function dataBonita(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
}

export function tamanhoBonito(b) {
  if (!b && b !== 0) return '';
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(0) + ' KB';
  return (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
}

export function slug(texto) {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'projeto';
}

export function nomeSeguro(nome) {
  return nome.split('/').map((parte) => {
    const m = parte.match(/^(.*?)(\.[^.]+)?$/);
    const base = slug(m[1]).slice(0, 60) || 'arquivo';
    const ext = (m[2] || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
    return base + ext;
  }).join('/');
}

export function toast(msg, ms = 2800) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
