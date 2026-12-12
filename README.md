# App de Projetos

Um app que qualquer pessoa instala pelo navegador (Android, iPhone e computador) para ver os projetos que você publica: **sites, PDFs, imagens e vídeos**. Ele fica hospedado de graça no seu GitHub e não depende do Claude.

- **Quem recebe o link:** abre, instala com um toque e vê todos os projetos. Pode abrir, baixar e compartilhar.
- **Você:** publica, edita e exclui projetos pelo **Painel** (link discreto no rodapé do app), do celular ou do computador.

---

## 1. Colocar o app no ar (uma vez só)

1. Crie uma conta em [github.com](https://github.com) (se ainda não tiver).
2. Crie um repositório novo: botão **New**, dê um nome (ex.: `projetos`), marque **Public** e clique em **Create repository**.
3. Envie os arquivos do app para ele. Escolha um dos dois jeitos:
   - **Pelo Claude:** conecte o GitHub em claude.ai/connect-github, libere o repositório e peça: *"envia o app de projetos para o repositório `seu-usuario/projetos`"*.
   - **Sozinho:** na página do repositório, clique em **uploading an existing file**, arraste **todo o conteúdo** da pasta do app (não a pasta em si) e clique em **Commit changes**.
4. No repositório, vá em **Settings → Pages**. Em *Source*, escolha **Deploy from a branch**, depois a branch **main** e a pasta **/ (root)**. Clique em **Save**.
5. Espere 1 ou 2 minutos. O app fica em:
   **`https://SEU-USUARIO.github.io/projetos/`**

Esse é o link que você manda para as pessoas.

## 2. Como as pessoas instalam

- **Android (Chrome):** abrir o link e tocar em **Instalar app** (ou ⋮ → *Instalar app*).
- **iPhone (Safari):** abrir o link, tocar em **Compartilhar** e depois em **Adicionar à Tela de Início**. O próprio app mostra essa instrução.
- **Computador (Chrome/Edge):** ícone de instalar na barra de endereço.

Depois de instalado, o app abre em tela cheia, com ícone próprio, e se atualiza sozinho. Projetos novos aparecem com a etiqueta **NOVO**.

## 3. Publicar projetos

### Pelo Painel (celular ou computador)

1. No app, toque em **Painel** no rodapé.
2. Na primeira vez, gere um token no GitHub (o passo a passo está na tela):
   [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new) → *Only select repositories* → escolha o repositório → *Permissions → Contents: Read and write* → **Generate token**. Cole o token no Painel.
3. Escolha os arquivos, dê um título e toque em **Publicar**. Em 1 ou 2 minutos o projeto aparece para todo mundo.

| Tipo | O que enviar |
|---|---|
| Site | O arquivo `.html`. Se o site tiver pastas (imagens, CSS), use **escolha a pasta inteira**. |
| PDF | O arquivo `.pdf`. A capa sai da primeira página. |
| Imagens | Uma ou várias imagens. Elas aparecem em ordem de nome (`1.png`, `2.png`…), como um carrossel. |
| Vídeo | Um `.mp4`. A capa sai de um quadro do vídeo. |

O token fica salvo só no seu aparelho. Ele só dá acesso a esse repositório, e ninguém que instala o app vê o token.

### Pelo Claude

Numa conversa com o repositório conectado, é só pedir: *"publica esse site no app de projetos"*. O Claude usa o script `scripts/novo-projeto.mjs` e envia.

## 4. Personalizar

- **Nome, frase e cor:** edite `config.json` (`nome`, `subtitulo` e `cor`, que é a cor de destaque em hexadecimal).
- **Nome do ícone na tela do celular:** edite `name` e `short_name` em `manifest.webmanifest`, e `apple-mobile-web-app-title` em `index.html`.
- **Ícone:** troque os arquivos da pasta `icons/` mantendo os mesmos nomes e tamanhos.
- **Exemplos:** os 4 projetos de exemplo podem ser excluídos pelo Painel.

## Limites, para saber

- **Tudo é público:** qualquer pessoa com o link vê todos os projetos. Não publique nada confidencial.
- **Tamanho:** cada arquivo pode ter até 100 MB. O ideal são vídeos com menos de 50 MB, porque carregam mais rápido. O GitHub Pages recomenda até 1 GB no total. Para muitos vídeos grandes, use links do YouTube ou do Drive dentro de um site.
- **Sem notificação no celular:** o app mostra **NOVO** nos projetos novos, mas não manda notificação. Avise as pessoas pelo WhatsApp com o link do projeto (botão de compartilhar).
