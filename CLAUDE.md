# App de Projetos: instruções para o Claude

PWA estático (HTML/CSS/JS puro, sem build) hospedado no GitHub Pages. O dono publica projetos aqui para os clientes verem.

## Publicar um projeto feito na conversa

1. Salve o projeto em arquivos: um site em `.html` (ou uma pasta com `index.html` e os assets), um `.pdf`, imagens ou um `.mp4`.
2. Rode, na raiz do repositório:
   ```bash
   node scripts/novo-projeto.mjs --titulo "Título" --descricao "Descrição curta" caminho/do/arquivo-ou-pasta
   ```
   O tipo é detectado sozinho. A capa é gerada sozinha: print do site (Playwright), 1ª página do PDF (pdftoppm), quadro do vídeo (ffmpeg) ou a 1ª imagem.
3. Faça o commit e o push na branch padrão (`main`). O GitHub Pages publica em 1 ou 2 minutos.
4. Passe ao usuário o link direto: `https://USUARIO.github.io/REPO/#/p/ID`.

Para remover: `node scripts/novo-projeto.mjs --remover ID`.

### Sites que guardam dados no aparelho

Por segurança, os sites abrem num iframe com `sandbox` **sem** `allow-same-origin`: localStorage e IndexedDB não funcionam lá dentro, e o site não consegue ler o token do Painel. Um site **feito por nós** que precisa salvar dados (ex.: ficha de treino com registro de cargas) recebe `"salvarDados": true` no `projetos.json` (opção `--salvar-dados` do script). Esse site passa a dividir a origem com o app, então nunca use isso em HTML de terceiros. Prefixe as chaves de armazenamento com o id do projeto (ex.: `ficha-ivo:`).

## Estrutura

- `projetos/projetos.json`: lista dos projetos (`id`, `titulo`, `descricao`, `tipo`: site|pdf|imagens|video, `arquivos`, `principal` (só para site), `capa`, `data`, `salvarDados` opcional).
- `projetos/<id>/`: arquivos de cada projeto.
- `js/app.js`: tela inicial e visor. `js/admin.js`: Painel, que publica pela API Git Data do GitHub num commit único com token fine-grained. `js/comum.js`: funções compartilhadas.
- `sw.js`: service worker. **Ao mudar arquivos do app** (não os projetos), aumente `VERSAO`.
- `vendor/pdfjs/`: PDF.js 4.10 (build legacy) para mostrar PDFs no Android e no iPhone.
- Nenhum nome de arquivo pode começar com `_` (o Jekyll do Pages ignora esses arquivos; existe um `.nojekyll`, mas pode faltar em envios manuais).
