import { ICONES, TIPOS, INDICE, esc, urlArquivo, principal, capaGerada, dataBonita, toast } from './comum.js';

const $ = (s) => document.querySelector(s);

const estado = {
  config: {},
  projetos: [],
  filtro: 'todos',
  busca: '',
  vistos: null,
  atual: null,
  limpar: null,
  veioDoInicio: false,
};

/* ---------- Dados ---------- */

async function carregarConfig() {
  try {
    const r = await fetch('config.json', { cache: 'no-cache' });
    if (r.ok) estado.config = await r.json();
  } catch { /* sem config: usa os padrões */ }
  const c = estado.config;
  if (c.nome) {
    $('#app-nome').textContent = c.nome;
    document.title = c.nome;
  }
  $('#app-subtitulo').textContent = c.subtitulo || '';
  if (/^#[0-9a-f]{3,8}$/i.test(c.cor || '')) {
    document.documentElement.style.setProperty('--acento', c.cor);
    document.documentElement.style.setProperty('--acento-texto', corDeTexto(c.cor));
  }
}

function corDeTexto(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((x) => x + x).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#0b0b0c' : '#ffffff';
}

export async function carregarProjetos() {
  const r = await fetch(`${INDICE}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Não foi possível carregar a lista de projetos.');
  const dados = await r.json();
  const lista = Array.isArray(dados) ? dados : dados.projetos || [];
  estado.projetos = lista
    .filter((p) => p && p.id && TIPOS[p.tipo])
    .map((p, i) => ({ ...p, _ordem: i }))
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || a._ordem - b._ordem);

  const salvo = localStorage.getItem('vistos');
  if (salvo === null) {
    // Primeira visita: nada aparece como "novo".
    estado.vistos = new Set(estado.projetos.map((p) => p.id));
    salvarVistos();
  } else {
    try { estado.vistos = new Set(JSON.parse(salvo)); } catch { estado.vistos = new Set(); }
  }
}

function salvarVistos() {
  localStorage.setItem('vistos', JSON.stringify([...estado.vistos]));
}

/* ---------- Início ---------- */

function desenharFiltros() {
  const cont = { todos: estado.projetos.length };
  for (const p of estado.projetos) cont[p.tipo] = (cont[p.tipo] || 0) + 1;
  const opcoes = [['todos', 'Todos'], ...Object.entries(TIPOS).filter(([k]) => cont[k]).map(([k, t]) => [k, t.plural])];
  if (!cont[estado.filtro]) estado.filtro = 'todos';
  $('#filtros').innerHTML = opcoes.length <= 2 ? '' : opcoes.map(([k, rot]) =>
    `<button class="filtro${estado.filtro === k ? ' ativo' : ''}" data-filtro="${k}" aria-pressed="${estado.filtro === k}">${rot}<span>${cont[k]}</span></button>`
  ).join('');
}

function cartao(p) {
  const tipo = TIPOS[p.tipo];
  const capa = p.capa ? `<img src="${esc(urlArquivo(p, p.capa))}" alt="" loading="lazy" decoding="async">` : capaGerada(p);
  const novo = estado.vistos && !estado.vistos.has(p.id) ? '<span class="novo">NOVO</span>' : '';
  const qtd = p.tipo === 'imagens' && p.arquivos?.length > 1 ? `<span class="qtd">${p.arquivos.length} imagens</span>` : '';
  return `<button class="cartao" data-id="${esc(p.id)}">
    <div class="capa">${capa}<span class="selo">${ICONES[p.tipo]}${tipo.rotulo}</span>${novo}${qtd}</div>
    <div class="cartao-texto">
      <h3>${esc(p.titulo)}</h3>
      ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}
      ${p.data ? `<time datetime="${esc(p.data)}">${dataBonita(p.data)}</time>` : ''}
    </div>
  </button>`;
}

function desenharGrade() {
  const termo = estado.busca.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const lista = estado.projetos.filter((p) => {
    if (estado.filtro !== 'todos' && p.tipo !== estado.filtro) return false;
    if (!termo) return true;
    return `${p.titulo} ${p.descricao || ''}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(termo);
  });
  $('#grade').innerHTML = lista.map(cartao).join('');
  const vazio = $('#vazio');
  if (!estado.projetos.length) {
    vazio.innerHTML = '<h2>Nenhum projeto por aqui ainda</h2><p>Quando um projeto novo for publicado, ele aparece nesta tela.</p>';
    vazio.hidden = false;
  } else if (!lista.length) {
    vazio.innerHTML = `<h2>Nada encontrado</h2><p>Nenhum projeto corresponde a “${esc(estado.busca)}”.</p>`;
    vazio.hidden = false;
  } else {
    vazio.hidden = true;
  }
  const n = estado.projetos.length;
  $('#rodape-texto').textContent = estado.config.rodape || `${n} ${n === 1 ? 'projeto' : 'projetos'}`;
}

function desenharInicio() {
  desenharFiltros();
  desenharGrade();
}

/* ---------- Visor ---------- */

function abrirProjeto(id) {
  const p = estado.projetos.find((x) => x.id === id);
  if (!p) {
    toast('Projeto não encontrado.');
    location.replace('#/');
    return;
  }
  fecharCorpo();
  estado.atual = p;
  estado.vistos.add(p.id);
  salvarVistos();

  $('#visor-titulo').textContent = p.titulo;
  $('#visor-tipo').textContent = [TIPOS[p.tipo].rotulo, dataBonita(p.data)].filter(Boolean).join(' · ');
  const abrir = $('#visor-abrir');
  abrir.href = urlArquivo(p, principal(p));
  abrir.setAttribute('aria-label', p.tipo === 'site' ? 'Abrir em nova aba' : 'Abrir arquivo');
  abrir.title = abrir.getAttribute('aria-label');
  $('#visor-tamanhos').hidden = p.tipo !== 'site';
  $('#visor-detalhes').hidden = true;
  desenharDetalhes(p);

  const corpo = $('#visor-corpo');
  corpo.innerHTML = '';
  corpo.scrollTop = 0;
  const visor = $('#visor');
  visor.hidden = false;
  document.body.classList.add('travado');
  document.title = `${p.titulo} · ${estado.config.nome || 'Projetos'}`;

  const render = { site: verSite, pdf: verPdf, imagens: verImagens, video: verVideo }[p.tipo];
  estado.limpar = render(p, corpo) || null;
  $('#visor-voltar').focus({ preventScroll: true });
}

function fecharCorpo() {
  if (typeof estado.limpar === 'function') estado.limpar();
  estado.limpar = null;
  $('#visor-corpo').innerHTML = '';
}

function fecharVisor() {
  fecharCorpo();
  estado.atual = null;
  $('#visor').hidden = true;
  document.body.classList.remove('travado');
  document.title = estado.config.nome || 'Projetos';
  desenharGrade();
}

function desenharDetalhes(p) {
  const arquivos = (p.arquivos || []).filter((f) => !(p.tipo === 'site' && !/\.(html?|pdf|zip)$/i.test(f)));
  $('#visor-detalhes').innerHTML = `
    <h3>${esc(p.titulo)}</h3>
    ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}
    <dl>
      <dt>Tipo</dt><dd>${TIPOS[p.tipo].rotulo}</dd>
      ${p.data ? `<dt>Data</dt><dd>${dataBonita(p.data)}</dd>` : ''}
      ${p.tipo === 'imagens' ? `<dt>Imagens</dt><dd>${p.arquivos.length}</dd>` : ''}
    </dl>
    ${arquivos.length ? `<ul>${arquivos.map((f) => `<li><a href="${esc(urlArquivo(p, f))}" ${p.tipo === 'site' ? 'target="_blank" rel="noopener"' : 'download'}><span>${esc(f.split('/').pop())}</span><span>${p.tipo === 'site' ? 'Abrir' : 'Baixar'}</span></a></li>`).join('')}</ul>` : ''}`;
}

function verSite(p, corpo) {
  const tam = localStorage.getItem('tamanho-site') || 'total';
  corpo.innerHTML = `<div class="moldura-site ${tam === 'celular' ? 'celular' : ''}">
    <iframe src="${esc(urlArquivo(p, principal(p)))}" title="${esc(p.titulo)}"
      sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-presentation${p.salvarDados ? ' allow-same-origin' : ''}"
      allow="fullscreen; autoplay; clipboard-write" loading="eager"></iframe></div>`;
  marcarTamanho(tam);
}

function marcarTamanho(tam) {
  document.querySelectorAll('#visor-tamanhos button').forEach((b) => b.classList.toggle('ativo', b.dataset.tam === tam));
}

function verPdf(p, corpo) {
  corpo.innerHTML = '<div class="carregando">Carregando PDF…</div>';
  let doc = null;
  let observador = null;
  let cancelado = false;

  (async () => {
    try {
      const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      doc = await pdfjs.getDocument({ url: urlArquivo(p, principal(p)), isEvalSupported: false }).promise;
      if (cancelado) return doc.destroy();

      const primeira = await doc.getPage(1);
      const vp1 = primeira.getViewport({ scale: 1 });
      const lista = document.createElement('div');
      lista.className = 'pdf-paginas';
      for (let i = 1; i <= doc.numPages; i++) {
        const pag = document.createElement('div');
        pag.className = 'pdf-pagina';
        pag.dataset.pagina = i;
        pag.style.aspectRatio = `${vp1.width} / ${vp1.height}`;
        lista.append(pag);
        if (doc.numPages > 1) {
          const num = document.createElement('div');
          num.className = 'pdf-num';
          num.textContent = `${i} de ${doc.numPages}`;
          lista.append(num);
        }
      }
      corpo.innerHTML = '';
      corpo.append(lista);

      const desenhar = async (el) => {
        if (el.dataset.feito) return;
        el.dataset.feito = '1';
        const page = await doc.getPage(Number(el.dataset.pagina));
        const base = page.getViewport({ scale: 1 });
        el.style.aspectRatio = `${base.width} / ${base.height}`;
        const escala = Math.min(4, (el.clientWidth * Math.min(window.devicePixelRatio || 1, 2)) / base.width);
        const vp = page.getViewport({ scale: escala });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        el.append(canvas);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      };
      observador = new IntersectionObserver((entradas) => {
        for (const e of entradas) if (e.isIntersecting) desenhar(e.target).catch(() => {});
      }, { root: corpo, rootMargin: '600px 0px' });
      lista.querySelectorAll('.pdf-pagina').forEach((el) => observador.observe(el));
    } catch (err) {
      if (cancelado) return;
      console.error(err);
      corpo.innerHTML = `<div class="erro-visor">Não foi possível mostrar este PDF aqui.<br><a class="btn btn-acento" style="display:inline-block;margin-top:16px;text-decoration:none" href="${esc(urlArquivo(p, principal(p)))}" target="_blank" rel="noopener">Abrir o PDF</a></div>`;
    }
  })();

  return () => {
    cancelado = true;
    observador?.disconnect();
    doc?.destroy();
  };
}

function verImagens(p, corpo) {
  const imgs = p.arquivos || [];
  corpo.innerHTML = `<div class="galeria">
    <div class="galeria-trilho" tabindex="0" aria-label="Imagens">${imgs.map((f, i) =>
      `<div class="galeria-item"><img src="${esc(urlArquivo(p, f))}" alt="${esc(p.titulo)} — imagem ${i + 1}" ${i > 1 ? 'loading="lazy"' : ''} decoding="async"></div>`).join('')}</div>
    ${imgs.length > 1 ? `<div class="galeria-rodape">
      <button class="btn-ico" data-ir="-1" aria-label="Imagem anterior"><svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7"/></svg></button>
      <span class="galeria-cont">1 / ${imgs.length}</span>
      <button class="btn-ico" data-ir="1" aria-label="Próxima imagem"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
    </div>` : ''}</div>`;
  const trilho = corpo.querySelector('.galeria-trilho');
  const cont = corpo.querySelector('.galeria-cont');
  const abrir = $('#visor-abrir');
  const atual = () => Math.round(trilho.scrollLeft / (trilho.clientWidth || 1));
  const atualizar = () => {
    const i = Math.min(imgs.length - 1, Math.max(0, atual()));
    if (cont) cont.textContent = `${i + 1} / ${imgs.length}`;
    corpo.querySelector('[data-ir="-1"]')?.toggleAttribute('disabled', i === 0);
    corpo.querySelector('[data-ir="1"]')?.toggleAttribute('disabled', i === imgs.length - 1);
    abrir.href = urlArquivo(p, imgs[i]);
  };
  const ir = (d) => trilho.scrollTo({ left: (atual() + d) * trilho.clientWidth, behavior: 'smooth' });
  corpo.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => ir(Number(b.dataset.ir))));
  trilho.addEventListener('scroll', () => requestAnimationFrame(atualizar), { passive: true });
  const teclas = (e) => {
    if (e.key === 'ArrowRight') ir(1);
    if (e.key === 'ArrowLeft') ir(-1);
  };
  document.addEventListener('keydown', teclas);
  atualizar();
  return () => document.removeEventListener('keydown', teclas);
}

function verVideo(p, corpo) {
  const poster = p.capa ? ` poster="${esc(urlArquivo(p, p.capa))}"` : '';
  corpo.innerHTML = `<div class="video-caixa"><video src="${esc(urlArquivo(p, principal(p)))}" controls playsinline preload="metadata"${poster}></video></div>`;
  const v = corpo.querySelector('video');
  return () => { v.pause(); v.removeAttribute('src'); v.load(); };
}

async function compartilhar() {
  const p = estado.atual;
  if (!p) return;
  const url = new URL(`#/p/${encodeURIComponent(p.id)}`, location.href).href;
  if (navigator.share) {
    try { await navigator.share({ title: p.titulo, text: p.descricao || p.titulo, url }); } catch { /* cancelado */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copiado');
  } catch {
    prompt('Copie o link:', url);
  }
}

/* ---------- Rotas ---------- */

async function rota() {
  const h = location.hash;
  const painel = $('#painel');
  if (h.startsWith('#/painel')) {
    if (!$('#visor').hidden) fecharVisor();
    const m = await import('./admin.js');
    m.abrirPainel({ config: estado.config, aoPublicar: atualizar });
    return;
  }
  if (!painel.hidden) {
    painel.hidden = true;
    painel.innerHTML = '';
    document.body.classList.remove('travado');
  }
  const m = h.match(/^#\/p\/(.+)$/);
  if (m) abrirProjeto(decodeURIComponent(m[1]));
  else if (!$('#visor').hidden) fecharVisor();
}

async function atualizar() {
  try {
    await carregarProjetos();
    desenharInicio();
  } catch { /* mantém a lista atual */ }
}

/* ---------- Instalação ---------- */

function prepararInstalacao() {
  let evento = null;
  const btn = $('#btn-instalar');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    evento = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!evento) return;
    evento.prompt();
    await evento.userChoice;
    evento = null;
    btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; toast('App instalado'); });

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalado = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (ios && !instalado && !localStorage.getItem('aviso-ios-fechado')) {
    const aviso = $('#aviso-ios');
    aviso.hidden = false;
    aviso.querySelector('.aviso-fechar').addEventListener('click', () => {
      aviso.hidden = true;
      localStorage.setItem('aviso-ios-fechado', '1');
    });
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

/* ---------- Eventos ---------- */

function ligarEventos() {
  $('#grade').addEventListener('click', (e) => {
    const c = e.target.closest('.cartao');
    if (!c) return;
    estado.veioDoInicio = true;
    location.hash = `#/p/${encodeURIComponent(c.dataset.id)}`;
  });
  $('#filtros').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filtro]');
    if (!b) return;
    estado.filtro = b.dataset.filtro;
    desenharInicio();
  });
  $('#busca').addEventListener('input', (e) => {
    estado.busca = e.target.value;
    desenharGrade();
  });
  $('#visor-voltar').addEventListener('click', () => {
    if (estado.veioDoInicio) {
      estado.veioDoInicio = false;
      history.back();
    } else {
      location.hash = '#/';
    }
  });
  $('#visor-info').addEventListener('click', () => {
    const d = $('#visor-detalhes');
    d.hidden = !d.hidden;
  });
  $('#visor-corpo').addEventListener('click', () => { $('#visor-detalhes').hidden = true; });
  $('#visor-compartilhar').addEventListener('click', compartilhar);
  $('#visor-tamanhos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tam]');
    if (!b) return;
    localStorage.setItem('tamanho-site', b.dataset.tam);
    $('#visor-corpo .moldura-site')?.classList.toggle('celular', b.dataset.tam === 'celular');
    marcarTamanho(b.dataset.tam);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#visor').hidden) {
      if (!$('#visor-detalhes').hidden) $('#visor-detalhes').hidden = true;
      else $('#visor-voltar').click();
    }
  });
  window.addEventListener('hashchange', rota);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && $('#visor').hidden && $('#painel').hidden) atualizar();
  });
}

/* ---------- Início ---------- */

async function iniciar() {
  $('#grade').innerHTML = '<div class="esqueleto"></div>'.repeat(3);
  ligarEventos();
  prepararInstalacao();
  await carregarConfig();
  try {
    await carregarProjetos();
    desenharInicio();
  } catch (err) {
    $('#grade').innerHTML = '';
    const vazio = $('#vazio');
    vazio.innerHTML = `<h2>Sem conexão</h2><p>${esc(err.message)} Verifique a internet e tente de novo.</p>`;
    vazio.hidden = false;
  }
  rota();
}

iniciar();
