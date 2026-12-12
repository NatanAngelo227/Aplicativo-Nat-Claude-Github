// Painel: publica, edita e exclui projetos direto no repositório do GitHub.
import { ICONES, TIPOS, PASTA, INDICE, esc, urlArquivo, capaGerada, dataBonita, tamanhoBonito, slug, nomeSeguro, toast } from './comum.js';

const API = 'https://api.github.com';
const LIMITE_ARQUIVO = 95 * 1024 * 1024; // o GitHub recusa arquivos acima de 100 MB
const AVISO_TOTAL = 60 * 1024 * 1024;

let ctx = null;

/* ---------- Sessão ---------- */

function repoDetectado() {
  const m = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  if (!m) return '';
  const pasta = location.pathname.split('/').filter(Boolean)[0];
  const repo = pasta && !/\.(html?)$/.test(pasta) ? pasta : `${m[1]}.github.io`;
  return `${m[1]}/${repo}`;
}

function lerSessao() {
  return {
    token: localStorage.getItem('gh-token') || sessionStorage.getItem('gh-token') || '',
    repo: localStorage.getItem('gh-repo') || repoDetectado() || ctx.config.repo || '',
    branch: localStorage.getItem('gh-branch') || '',
  };
}

function salvarSessao({ token, repo, branch }, lembrar) {
  localStorage.removeItem('gh-token');
  sessionStorage.removeItem('gh-token');
  (lembrar ? localStorage : sessionStorage).setItem('gh-token', token);
  localStorage.setItem('gh-repo', repo);
  localStorage.setItem('gh-branch', branch);
}

function sair() {
  localStorage.removeItem('gh-token');
  sessionStorage.removeItem('gh-token');
  desenhar();
}

/* ---------- GitHub ---------- */

async function gh(caminho, { metodo = 'GET', corpo, aceitar, sessao = ctx.sessao } = {}) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${sessao.token}`,
      Accept: aceitar || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: 'no-store',
  });
  if (!r.ok) {
    let detalhe = '';
    try { detalhe = (await r.json()).message || ''; } catch { /* sem corpo */ }
    const msgs = {
      401: 'Token inválido ou expirado. Gere um novo token e entre de novo.',
      403: 'O token não tem permissão de escrita neste repositório (Contents: Read and write).',
      404: 'Repositório não encontrado, ou o token não tem acesso a ele.',
      409: 'O repositório está vazio. Envie os arquivos do app para ele primeiro.',
      413: 'Arquivo grande demais para o GitHub.',
      422: 'O GitHub recusou a alteração. Tente de novo em instantes.',
    };
    const e = new Error(msgs[r.status] || `Erro do GitHub (${r.status}). ${detalhe}`);
    e.status = r.status;
    e.detalhe = detalhe;
    throw e;
  }
  if (r.status === 204) return null;
  const tipo = r.headers.get('content-type') || '';
  return tipo.includes('json') && !aceitar?.includes('raw') ? r.json() : r.text();
}

const [dono, nomeRepo] = [() => ctx.sessao.repo.split('/')[0], () => ctx.sessao.repo.split('/')[1]];
const base = () => `/repos/${dono()}/${nomeRepo()}`;

async function lerIndice(ref) {
  try {
    const txt = await gh(`${base()}/contents/${INDICE}?ref=${encodeURIComponent(ref)}`, { aceitar: 'application/vnd.github.raw+json' });
    const dados = JSON.parse(txt);
    return Array.isArray(dados) ? { projetos: dados } : { projetos: [], ...dados };
  } catch (e) {
    if (e.status === 404) return { projetos: [] };
    throw e;
  }
}

function paraBase64(blob) {
  return new Promise((ok, falha) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1] || '');
    fr.onerror = () => falha(fr.error);
    fr.readAsDataURL(blob);
  });
}

/**
 * Faz um commit único no repositório.
 * mudar(indice, arvore) devolve { indice, enviar: [{caminho, blob}], apagar: [caminhos] }.
 */
async function commit(mensagem, mudar, aoProgresso = () => {}) {
  const b = ctx.sessao.branch;
  const ref = await gh(`${base()}/git/ref/heads/${encodeURIComponent(b)}`);
  const pai = ref.object.sha;
  const commitPai = await gh(`${base()}/git/commits/${pai}`);
  const indice = await lerIndice(pai);
  const arvoreAtual = () => gh(`${base()}/git/trees/${commitPai.tree.sha}?recursive=1`);
  const { indice: novo, enviar = [], apagar = [] } = await mudar(indice, arvoreAtual);

  const totalBytes = enviar.reduce((s, a) => s + a.blob.size, 0) || 1;
  let feito = 0;
  const entradas = [];
  for (const a of enviar) {
    aoProgresso(feito / totalBytes, `Enviando ${a.caminho.split('/').pop()}…`);
    const blob = await gh(`${base()}/git/blobs`, { metodo: 'POST', corpo: { content: await paraBase64(a.blob), encoding: 'base64' } });
    entradas.push({ path: a.caminho, mode: '100644', type: 'blob', sha: blob.sha });
    feito += a.blob.size;
  }
  for (const caminho of apagar) entradas.push({ path: caminho, mode: '100644', type: 'blob', sha: null });

  novo.atualizado = new Date().toISOString();
  const json = new Blob([JSON.stringify(novo, null, 2) + '\n'], { type: 'application/json' });
  const blobIndice = await gh(`${base()}/git/blobs`, { metodo: 'POST', corpo: { content: await paraBase64(json), encoding: 'base64' } });
  entradas.push({ path: INDICE, mode: '100644', type: 'blob', sha: blobIndice.sha });

  aoProgresso(0.97, 'Salvando…');
  const arvore = await gh(`${base()}/git/trees`, { metodo: 'POST', corpo: { base_tree: commitPai.tree.sha, tree: entradas } });
  const c = await gh(`${base()}/git/commits`, { metodo: 'POST', corpo: { message: mensagem, tree: arvore.sha, parents: [pai] } });
  await gh(`${base()}/git/refs/heads/${encodeURIComponent(b)}`, { metodo: 'PATCH', corpo: { sha: c.sha } });
  aoProgresso(1, 'Pronto');
  return novo;
}

/* ---------- Capas automáticas ---------- */

async function reduzirImagem(fonte, larguraMax = 960) {
  const largura = fonte.videoWidth || fonte.naturalWidth || fonte.width;
  const altura = fonte.videoHeight || fonte.naturalHeight || fonte.height;
  const k = Math.min(1, larguraMax / largura);
  const c = document.createElement('canvas');
  c.width = Math.round(largura * k);
  c.height = Math.round(altura * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(fonte, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
}

async function capaDeImagem(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await reduzirImagem(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function capaDePdf(arquivo) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await arquivo.arrayBuffer(), isEvalSupported: false }).promise;
  try {
    const pag = await doc.getPage(1);
    const vp1 = pag.getViewport({ scale: 1 });
    const vp = pag.getViewport({ scale: 960 / vp1.width });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    await pag.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return await reduzirImagem(c);
  } finally {
    doc.destroy();
  }
}

function capaDeVideo(arquivo) {
  return new Promise((ok) => {
    const url = URL.createObjectURL(arquivo);
    const v = document.createElement('video');
    const fim = (r) => { URL.revokeObjectURL(url); ok(r); };
    const limite = setTimeout(() => fim(null), 10000);
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.addEventListener('loadedmetadata', () => { v.currentTime = Math.min(1.5, (v.duration || 4) / 4); });
    v.addEventListener('seeked', async () => {
      clearTimeout(limite);
      try { fim(await reduzirImagem(v)); } catch { fim(null); }
    }, { once: true });
    v.addEventListener('error', () => { clearTimeout(limite); fim(null); });
    v.src = url;
  });
}

/* ---------- Telas ---------- */

export function abrirPainel(opcoes) {
  ctx = { ...opcoes, sessao: null, indice: null };
  const p = document.getElementById('painel');
  p.hidden = false;
  document.body.classList.add('travado');
  desenhar();
}

function casca(conteudo) {
  return `<div class="painel-int">
    <div class="painel-topo">
      <a href="#/" class="btn-ico" aria-label="Voltar para os projetos"><svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7"/></svg></a>
      <h2>Painel</h2>
    </div>${conteudo}</div>`;
}

function desenhar() {
  ctx.sessao = lerSessao();
  if (!ctx.sessao.token || !ctx.sessao.repo || !ctx.sessao.branch) telaEntrar();
  else telaPrincipal();
}

function telaEntrar(erro = '') {
  const s = ctx.sessao;
  const painel = document.getElementById('painel');
  painel.innerHTML = casca(`
    <form class="caixa" id="f-entrar">
      <h3>Entrar para publicar</h3>
      <p>Só quem tem o token do GitHub consegue publicar. Quem só instala o app vê os projetos, mas nunca vê esta tela.</p>
      <ol class="passos">
        <li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com → Settings → Fine-grained tokens</a>.</li>
        <li>Em <em>Repository access</em>, escolha <em>Only select repositories</em> e marque o repositório do app.</li>
        <li>Em <em>Permissions → Repository permissions → Contents</em>, escolha <em>Read and write</em>.</li>
        <li>Gere o token e cole aqui embaixo.</li>
      </ol>
      <div class="campo">
        <label for="e-repo">Repositório</label>
        <input id="e-repo" type="text" placeholder="seu-usuario/nome-do-repositorio" value="${esc(s.repo)}" autocomplete="off" autocapitalize="off" spellcheck="false" required>
      </div>
      <div class="campo">
        <label for="e-token">Token</label>
        <input id="e-token" type="password" placeholder="github_pat_…" autocomplete="off" required>
      </div>
      <label class="check"><input type="checkbox" id="e-lembrar" checked> Lembrar neste aparelho</label>
      <div class="acoes-form"><button class="btn btn-acento" type="submit">Entrar</button></div>
      <div class="estado erro" id="e-estado">${esc(erro)}</div>
    </form>`);

  painel.querySelector('#f-entrar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const repo = painel.querySelector('#e-repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
    const token = painel.querySelector('#e-token').value.trim();
    const est = painel.querySelector('#e-estado');
    const btn = e.submitter || painel.querySelector('button[type=submit]');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { est.textContent = 'Use o formato usuario/repositorio.'; return; }
    btn.disabled = true;
    est.className = 'estado';
    est.textContent = 'Verificando…';
    try {
      const info = await gh(`/repos/${repo}`, { sessao: { token } });
      if (info.permissions && !info.permissions.push) throw new Error('Este token só tem permissão de leitura. Marque Contents: Read and write.');
      salvarSessao({ token, repo, branch: info.default_branch }, painel.querySelector('#e-lembrar').checked);
      desenhar();
    } catch (err) {
      est.className = 'estado erro';
      est.textContent = err.message;
      btn.disabled = false;
    }
  });
}

function telaPrincipal() {
  const painel = document.getElementById('painel');
  const hoje = new Date().toLocaleDateString('sv-SE');
  painel.innerHTML = casca(`
    <div class="caixa conta">
      <span>Publicando em <code>${esc(ctx.sessao.repo)}</code></span>
      <span style="flex:1"></span>
      <button class="btn" id="b-sair">Sair</button>
    </div>

    <form class="caixa" id="f-novo">
      <h3>Publicar projeto</h3>
      <p>Escolha os arquivos, dê um título e publique. Em 1 ou 2 minutos o projeto aparece para todo mundo que tem o app.</p>
      <div class="campo">
        <span class="rotulo">Arquivos</span>
        <div class="solta" id="solta">
          <input type="file" id="n-arquivos" multiple aria-label="Escolher arquivos">
          <b>Toque para escolher</b> ou arraste os arquivos aqui<br>
          <small>HTML do site · PDF · imagens (JPG, PNG, WebP) · vídeo (MP4)</small>
        </div>
        <small>Site com várias pastas (imagens, CSS)? <label style="color:var(--acento);cursor:pointer;text-decoration:underline">escolha a pasta inteira<input type="file" id="n-pasta" webkitdirectory multiple hidden></label>.</small>
        <ul class="lista-arquivos" id="n-lista"></ul>
      </div>
      <div class="campo">
        <span class="rotulo">Tipo</span>
        <div class="tipos" role="radiogroup">${Object.entries(TIPOS).map(([k, t]) =>
          `<label><input type="radio" name="tipo" value="${k}" ${k === 'site' ? 'checked' : ''}>${ICONES[k]}${t.rotulo}</label>`).join('')}</div>
      </div>
      <div class="campo">
        <label for="n-titulo">Título</label>
        <input id="n-titulo" type="text" maxlength="120" placeholder="Ex.: Landing page — Clínica Sorriso" required>
      </div>
      <div class="campo">
        <label for="n-desc">Descrição <small>(opcional)</small></label>
        <textarea id="n-desc" maxlength="1200" placeholder="O que é, para quem é, o que mudou nesta versão…"></textarea>
      </div>
      <div class="linha-campos">
        <div class="campo">
          <label for="n-data">Data</label>
          <input id="n-data" type="text" inputmode="numeric" value="${hoje}" pattern="\\d{4}-\\d{2}-\\d{2}" placeholder="AAAA-MM-DD">
        </div>
        <div class="campo">
          <label for="n-capa">Capa <small>(opcional)</small></label>
          <input id="n-capa" type="file" accept="image/*">
          <small>Sem capa, o app gera uma sozinho (de PDFs, imagens e vídeos).</small>
        </div>
      </div>
      <div class="acoes-form">
        <button class="btn btn-acento" type="submit" id="n-publicar">Publicar</button>
      </div>
      <div class="progresso" id="n-prog" hidden><div></div></div>
      <div class="estado" id="n-estado"></div>
    </form>

    <div class="caixa">
      <h3>Projetos publicados</h3>
      <p id="l-resumo">Carregando…</p>
      <div class="itens" id="l-itens"></div>
    </div>

    <dialog class="editar" id="d-editar">
      <form method="dialog" id="f-editar">
        <h3>Editar projeto</h3>
        <div class="campo"><label for="ed-titulo">Título</label><input id="ed-titulo" type="text" maxlength="120" required></div>
        <div class="campo"><label for="ed-desc">Descrição</label><textarea id="ed-desc" maxlength="1200"></textarea></div>
        <div class="campo"><label for="ed-data">Data</label><input id="ed-data" type="text" pattern="\\d{4}-\\d{2}-\\d{2}"></div>
        <div class="acoes-form">
          <button class="btn btn-acento" value="salvar">Salvar</button>
          <button class="btn" value="cancelar" formnovalidate>Cancelar</button>
        </div>
      </form>
    </dialog>`);

  painel.querySelector('#b-sair').addEventListener('click', sair);
  ligarFormulario(painel);
  carregarLista();
}

/* ---------- Formulário de publicação ---------- */

function ligarFormulario(painel) {
  const f = painel.querySelector('#f-novo');
  const inArq = f.querySelector('#n-arquivos');
  const inPasta = f.querySelector('#n-pasta');
  const solta = f.querySelector('#solta');
  let escolhidos = [];

  const definir = (lista, daPasta = false) => {
    escolhidos = [...lista].filter((a) => !/(^|\/)(\.|__MACOSX|Thumbs\.db)/.test(a.webkitRelativePath || a.name)).map((a) => {
      let caminho = a.name;
      if (daPasta && a.webkitRelativePath) caminho = a.webkitRelativePath.split('/').slice(1).join('/') || a.name;
      return { arquivo: a, caminho };
    });
    const tipo = detectarTipo(escolhidos);
    if (tipo) f.querySelector(`input[name=tipo][value=${tipo}]`).checked = true;
    const tituloEl = f.querySelector('#n-titulo');
    if (!tituloEl.value && escolhidos.length) {
      const princ = escolhidos.find((e) => /\.html?$/i.test(e.caminho)) || escolhidos[0];
      const nome = daPasta ? (lista[0].webkitRelativePath || '').split('/')[0] : princ.arquivo.name.replace(/\.[^.]+$/, '');
      if (nome && !/^index$/i.test(nome)) tituloEl.value = nome.replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
    }
    const total = escolhidos.reduce((s, e) => s + e.arquivo.size, 0);
    const mostrar = escolhidos.slice(0, 8);
    f.querySelector('#n-lista').innerHTML = mostrar.map((e) => `<li><span>${esc(e.caminho)}</span><span>${tamanhoBonito(e.arquivo.size)}</span></li>`).join('')
      + (escolhidos.length > 8 ? `<li><span>+ ${escolhidos.length - 8} arquivos</span><span></span></li>` : '')
      + (escolhidos.length > 1 ? `<li><strong>${escolhidos.length} arquivos</strong><strong>${tamanhoBonito(total)}</strong></li>` : '');
  };

  inArq.addEventListener('change', () => definir(inArq.files));
  inPasta.addEventListener('change', () => definir(inPasta.files, true));
  ['dragenter', 'dragover'].forEach((ev) => solta.addEventListener(ev, (e) => { e.preventDefault(); solta.classList.add('sobre'); }));
  ['dragleave', 'drop'].forEach((ev) => solta.addEventListener(ev, () => solta.classList.remove('sobre')));
  solta.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files?.length) definir(e.dataTransfer.files); });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const est = f.querySelector('#n-estado');
    const prog = f.querySelector('#n-prog');
    const barra = prog.firstElementChild;
    const btn = f.querySelector('#n-publicar');
    const tipo = f.querySelector('input[name=tipo]:checked').value;
    const titulo = f.querySelector('#n-titulo').value.trim();
    const descricao = f.querySelector('#n-desc').value.trim();
    const data = f.querySelector('#n-data').value.trim() || new Date().toLocaleDateString('sv-SE');
    const capaManual = f.querySelector('#n-capa').files[0];

    const falhar = (msg) => { est.className = 'estado erro'; est.textContent = msg; };
    const problema = validar(tipo, escolhidos, titulo);
    if (problema) return falhar(problema);

    btn.disabled = true;
    prog.hidden = false;
    barra.style.width = '2%';
    est.className = 'estado';
    est.textContent = 'Preparando…';
    const progresso = (fr, txt) => { barra.style.width = `${Math.max(2, fr * 100)}%`; if (txt) est.textContent = txt; };

    try {
      const arquivos = prepararArquivos(tipo, escolhidos);
      let capaBlob = null;
      progresso(0.02, 'Gerando capa…');
      try {
        if (capaManual) capaBlob = await capaDeImagem(capaManual);
        else if (tipo === 'imagens') capaBlob = await capaDeImagem(arquivos[0].arquivo);
        else if (tipo === 'pdf') capaBlob = await capaDePdf(arquivos[0].arquivo);
        else if (tipo === 'video') capaBlob = await capaDeVideo(arquivos[0].arquivo);
      } catch (err) { console.warn('Capa não gerada', err); }

      let idFinal = '';
      const novo = await commit(`Publica projeto: ${titulo}`, async (indice) => {
        const ids = new Set(indice.projetos.map((p) => p.id));
        let id = slug(titulo);
        while (ids.has(id)) id = `${slug(titulo).slice(0, 42)}-${Math.random().toString(36).slice(2, 6)}`;
        idFinal = id;
        const enviar = arquivos.map((a) => ({ caminho: `${PASTA}/${id}/${a.caminho}`, blob: a.arquivo }));
        const nomeCapa = capaBlob ? (arquivos.some((a) => a.caminho === 'capa.jpg') ? 'capa-app.jpg' : 'capa.jpg') : null;
        if (capaBlob) enviar.push({ caminho: `${PASTA}/${id}/${nomeCapa}`, blob: capaBlob });
        const entrada = { id, titulo, descricao, tipo, arquivos: arquivos.map((a) => a.caminho), capa: nomeCapa, data };
        if (tipo === 'site') entrada.principal = arquivos.find((a) => a.principal)?.caminho;
        indice.projetos.unshift(entrada);
        return { indice, enviar };
      }, progresso);

      ctx.indice = novo;
      desenharLista();
      f.reset();
      escolhidos = [];
      f.querySelector('#n-lista').innerHTML = '';
      f.querySelector('#n-data').value = new Date().toLocaleDateString('sv-SE');
      est.className = 'estado';
      est.textContent = 'Publicado! Em 1 ou 2 minutos aparece no app de todo mundo.';
      esperarNoAr(idFinal);
    } catch (err) {
      console.error(err);
      falhar(err.message || 'Não foi possível publicar.');
    } finally {
      btn.disabled = false;
      setTimeout(() => { prog.hidden = true; barra.style.width = '0'; }, 1200);
    }
  });
}

function detectarTipo(lista) {
  if (!lista.length) return null;
  const n = lista.map((e) => e.caminho.toLowerCase());
  if (n.some((x) => /\.html?$/.test(x))) return 'site';
  if (n.length === 1 && n[0].endsWith('.pdf')) return 'pdf';
  if (n.some((x) => /\.(mp4|m4v|webm|mov)$/.test(x))) return 'video';
  if (n.every((x) => /\.(jpe?g|png|webp|gif|avif|svg)$/.test(x))) return 'imagens';
  return null;
}

function validar(tipo, lista, titulo) {
  if (!lista.length) return 'Escolha pelo menos um arquivo.';
  if (!titulo) return 'Dê um título ao projeto.';
  const grande = lista.find((e) => e.arquivo.size > LIMITE_ARQUIVO);
  if (grande) return `“${grande.caminho}” tem ${tamanhoBonito(grande.arquivo.size)}. O GitHub aceita arquivos de até 100 MB. Comprima o arquivo e tente de novo.`;
  const n = lista.map((e) => e.caminho.toLowerCase());
  if (tipo === 'site' && !n.some((x) => /\.html?$/.test(x))) return 'Para um site, inclua pelo menos um arquivo .html.';
  if (tipo === 'pdf' && !n.some((x) => x.endsWith('.pdf'))) return 'Escolha um arquivo .pdf.';
  if (tipo === 'video' && !n.some((x) => /\.(mp4|m4v|webm|mov)$/.test(x))) return 'Escolha um vídeo (.mp4, .webm ou .mov).';
  if (tipo === 'imagens' && !n.some((x) => /\.(jpe?g|png|webp|gif|avif|svg)$/.test(x))) return 'Escolha pelo menos uma imagem.';
  const total = lista.reduce((s, e) => s + e.arquivo.size, 0);
  if (total > AVISO_TOTAL && !confirm(`São ${tamanhoBonito(total)} no total. Pode demorar alguns minutos para enviar. Continuar?`)) return 'Envio cancelado.';
  return '';
}

function prepararArquivos(tipo, lista) {
  const ordenar = (a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR', { numeric: true });
  if (tipo === 'site') {
    // Mantém os nomes do site como estão, porque o HTML aponta para eles.
    const limpos = lista.map((e) => ({ ...e, caminho: e.caminho.replace(/\\/g, '/').split('/').filter((x) => x && x !== '..' && x !== '.').join('/') }));
    const html = limpos.filter((e) => /\.html?$/i.test(e.caminho)).sort((a, b) => a.caminho.split('/').length - b.caminho.split('/').length);
    const entrada = html.find((e) => /(^|\/)index\.html?$/i.test(e.caminho)) || html[0];
    return limpos.map((e) => ({ ...e, principal: e === entrada }));
  }
  const filtro = {
    pdf: (x) => x.endsWith('.pdf'),
    video: (x) => /\.(mp4|m4v|webm|mov)$/.test(x),
    imagens: (x) => /\.(jpe?g|png|webp|gif|avif|svg)$/.test(x),
  }[tipo];
  let escolhidos = lista.filter((e) => filtro(e.caminho.toLowerCase())).sort(ordenar);
  if (tipo !== 'imagens') escolhidos = escolhidos.slice(0, 1);
  const usados = new Set();
  return escolhidos.map((e) => {
    let nome = nomeSeguro(e.caminho.split('/').pop());
    while (usados.has(nome)) nome = nome.replace(/(\.[^.]+)?$/, (ext) => `-${usados.size}${ext}`);
    usados.add(nome);
    return { ...e, caminho: nome };
  });
}

async function esperarNoAr(id) {
  for (let i = 0; i < 16; i++) {
    await new Promise((r) => setTimeout(r, 15000));
    try {
      const r = await fetch(`${INDICE}?t=${Date.now()}`, { cache: 'no-store' });
      const d = await r.json();
      if ((d.projetos || d).some((p) => p.id === id)) {
        toast('Projeto no ar para todo mundo');
        ctx.aoPublicar?.();
        return;
      }
    } catch { /* tenta de novo */ }
  }
}

/* ---------- Lista: editar e excluir ---------- */

async function carregarLista() {
  const resumo = document.getElementById('l-resumo');
  try {
    ctx.indice = await lerIndice(ctx.sessao.branch);
    desenharLista();
  } catch (err) {
    if (err.status === 401 || err.status === 403 || err.status === 404) {
      sair();
      telaEntrar(err.message);
      return;
    }
    resumo.textContent = err.message;
  }
}

function desenharLista() {
  const lista = ctx.indice.projetos;
  const resumo = document.getElementById('l-resumo');
  const itens = document.getElementById('l-itens');
  if (!resumo) return;
  resumo.textContent = lista.length ? `${lista.length} ${lista.length === 1 ? 'projeto' : 'projetos'} no app.` : 'Nenhum projeto publicado ainda.';
  itens.innerHTML = lista.map((p) => `
    <div class="item" data-id="${esc(p.id)}">
      <div class="item-capa">${p.capa ? `<img src="${esc(urlArquivo(p, p.capa))}" alt="" loading="lazy" onerror="this.remove()">` : capaGerada(p)}</div>
      <div class="item-texto"><strong>${esc(p.titulo)}</strong><span>${TIPOS[p.tipo]?.rotulo || p.tipo}${p.data ? ' · ' + dataBonita(p.data) : ''}</span></div>
      <button class="btn" data-acao="editar">Editar</button>
      <button class="btn btn-perigo" data-acao="excluir">Excluir</button>
    </div>`).join('');
  itens.onclick = (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const id = b.closest('.item').dataset.id;
    if (b.dataset.acao === 'editar') editar(id);
    else excluir(id, b);
  };
}

function editar(id) {
  const p = ctx.indice.projetos.find((x) => x.id === id);
  if (!p) return;
  const d = document.getElementById('d-editar');
  d.querySelector('#ed-titulo').value = p.titulo || '';
  d.querySelector('#ed-desc').value = p.descricao || '';
  d.querySelector('#ed-data').value = p.data || '';
  d.onclose = async () => {
    if (d.returnValue !== 'salvar') return;
    const titulo = d.querySelector('#ed-titulo').value.trim();
    if (!titulo) return;
    const descricao = d.querySelector('#ed-desc').value.trim();
    const data = d.querySelector('#ed-data').value.trim();
    toast('Salvando…', 10000);
    try {
      ctx.indice = await commit(`Edita projeto: ${titulo}`, async (indice) => {
        const alvo = indice.projetos.find((x) => x.id === id);
        if (!alvo) throw new Error('Esse projeto não existe mais.');
        Object.assign(alvo, { titulo, descricao, data });
        return { indice };
      });
      desenharLista();
      toast('Salvo. Atualiza no app em 1 ou 2 minutos.');
    } catch (err) {
      toast(err.message, 5000);
    }
  };
  d.returnValue = '';
  d.showModal();
}

async function excluir(id, botao) {
  const p = ctx.indice.projetos.find((x) => x.id === id);
  if (!p || !confirm(`Excluir “${p.titulo}”? Ele some do app de todo mundo.`)) return;
  botao.disabled = true;
  botao.textContent = 'Excluindo…';
  try {
    ctx.indice = await commit(`Exclui projeto: ${p.titulo}`, async (indice, arvoreAtual) => {
      const arvore = await arvoreAtual();
      const prefixo = `${PASTA}/${id}/`;
      const apagar = arvore.tree.filter((t) => t.type === 'blob' && t.path.startsWith(prefixo)).map((t) => t.path);
      indice.projetos = indice.projetos.filter((x) => x.id !== id);
      return { indice, apagar };
    });
    desenharLista();
    toast('Excluído. Some do app em 1 ou 2 minutos.');
  } catch (err) {
    botao.disabled = false;
    botao.textContent = 'Excluir';
    toast(err.message, 5000);
  }
}
