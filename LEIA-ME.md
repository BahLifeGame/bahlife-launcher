# BahLife Launcher

O **launcher** é o programinha que o jogador instala uma vez só. Toda vez que ele abre:

1. o launcher olha o arquivo `https://bahlifegame.com.br/launcher/version.json` no seu site;
2. compara com a versão que está no computador do jogador;
3. o botão grande vira **Instalar**, **Atualizar** ou **Jogar**;
4. ao instalar ou atualizar, ele baixa o zip do jogo (com barra de progresso), confere se o arquivo chegou perfeito (SHA-256), abre o zip e guarda o número da versão;
5. **Jogar** abre o jogo. Sem internet, se o jogo já estiver instalado, dá para jogar do mesmo jeito.

Ou seja: para lançar uma versão nova do BahLife, você **só troca 2 arquivos no site** (o zip e o `version.json`). O launcher não precisa ser refeito.

---

## Sumário

- [O que tem nesta pasta](#o-que-tem-nesta-pasta)
- [Antes de tudo: abrir o PowerShell na pasta do launcher](#antes-de-tudo-abrir-o-powershell-na-pasta-do-launcher)
- [Testar com o jogo de teste (no seu PC)](#testar-com-o-jogo-de-teste-no-seu-pc)
- [a) Exportar o BahLife do Godot e fazer o zip](#a-exportar-o-bahlife-do-godot-e-fazer-o-zip)
- [b) Calcular o SHA-256 do zip](#b-calcular-o-sha-256-do-zip)
- [c) Subir o zip e o version.json na Hostinger](#c-subir-o-zip-e-o-versionjson-na-hostinger)
- [d) Lançar uma atualização nova do jogo](#d-lançar-uma-atualização-nova-do-jogo)
- [e) Gerar o instalador e pegar o link de download](#e-gerar-o-instalador-e-pegar-o-link-de-download)
- [Códigos de acesso do beta](#códigos-de-acesso-do-beta)
- [Atualização do próprio launcher](#atualização-do-próprio-launcher)
- [Aviso do Windows "O Windows protegeu o computador"](#aviso-do-windows-o-windows-protegeu-o-computador)
- [Trocar logo, cores, fundo e fontes](#trocar-logo-cores-fundo-e-fontes)
- [Onde o jogo fica no PC do jogador](#onde-o-jogo-fica-no-pc-do-jogador)
- [O que cada aviso de erro quer dizer](#o-que-cada-aviso-de-erro-quer-dizer)
- [Segurança](#segurança)

---

## O que tem nesta pasta

| Pasta ou arquivo | Para que serve |
|---|---|
| `src/config.js` | Endereço do `version.json` e outras opções. É o único arquivo de código que você talvez mude. |
| `assets/` | **Visual:** `tema.css` (cores, fontes, fundo), `fundo.svg` (desenho de Bahtrópolis), `fonts/` (fontes) e, se quiser, `logo.png`. |
| `exemplo/version.json` | Modelo do arquivo que vai para o site. |
| `ferramentas/preparar-versao.ps1` | Faz o zip, calcula o SHA-256 e escreve o `version.json` para você. |
| `teste/` | Jogo de teste e testes automáticos. |
| `.github/workflows/instalador.yml` | A "receita" que o GitHub usa para gerar o instalador. |
| `recursos-build/icon.png` | Ícone do launcher e do instalador. |

---

## Antes de tudo: abrir o PowerShell na pasta do launcher

Vários passos abaixo usam o **PowerShell** (a tela azul de comandos do Windows).

1. Abra a pasta `C:\Users\pc\Documents\BahLife-Launcher` no Explorador de Arquivos.
2. Clique na barra de endereço lá em cima, apague o que estiver escrito, digite `powershell` e aperte Enter.

Uma janela do PowerShell abre já dentro da pasta certa. Copie e cole os comandos deste guia nela (clique com o botão direito para colar) e aperte Enter.

> **Os comandos `.ps1` deste guia começam com `powershell -ExecutionPolicy Bypass -File`.** Isso é necessário porque o Windows, por padrão, não deixa rodar scripts. Esse jeito libera só aquele script, só daquela vez.

### Só para testar no seu PC: o Node.js

Para gerar o instalador você **não precisa** do Node.js (o GitHub faz isso, veja a parte **e**). Ele só é necessário para testar o launcher no seu PC.

Ele já está neste computador, numa versão portátil, em `C:\Users\pc\Android\node-v22.23.5-win-x64`. Toda vez que abrir o PowerShell para testar, rode antes esta linha:

```powershell
$env:Path = "C:\Users\pc\Android\node-v22.23.5-win-x64;$env:Path"
```

Na primeira vez em outro computador, rode também `npm install` (baixa as peças do launcher).

---

## Testar com o jogo de teste (no seu PC)

O "jogo de teste" é um `BahLife.exe` de mentirinha: uma janela roxa dizendo "O launcher funcionou!" e a versão. Serve para validar tudo antes de usar o jogo de verdade.

### Teste 1: sem a Hostinger (tudo no seu PC)

```powershell
powershell -ExecutionPolicy Bypass -File .\teste\criar-jogo-de-teste.ps1 -Versao 0.1.0 -Local
```

```powershell
npm run teste
```

O launcher abre em **modo de teste**: ele finge que o site é o seu próprio PC e instala o jogo de teste numa pasta separada (`teste\pasta-instalacao`), sem mexer na instalação de verdade.

1. Clique em **Instalar** → a barra enche → o botão vira **Jogar**.
2. Clique em **Jogar** → abre a janela roxa do jogo de teste e o launcher fecha.
3. Para testar uma **atualização**: deixe o launcher fechado, rode o primeiro comando de novo com `-Versao 0.2.0`, rode `npm run teste` de novo → o botão mostra **Atualizar**.

> O modo de teste só existe enquanto o launcher roda pelo `npm`. O launcher instalado pelos jogadores **ignora** esse modo e só fala com `https://bahlifegame.com.br`.

### Teste 2: de verdade, pela Hostinger

```powershell
powershell -ExecutionPolicy Bypass -File .\teste\criar-jogo-de-teste.ps1 -Versao 0.1.0
```

Isso cria em `teste\saida\` os arquivos `BahLife-0.1.0.zip` e `version.json`, já com o endereço do seu site. Suba os dois na pasta `/launcher/` da Hostinger (veja a parte **c**), instale o launcher (parte **e**) e abra. Quando funcionar, troque pelos arquivos do jogo de verdade.

### Testes automáticos

```powershell
npm run testes
```

Confere as partes de segurança: endereços proibidos, zip malicioso, hash errado, instalação, atualização e reparo. Tem que terminar com `fail 0`.

---

## a) Exportar o BahLife do Godot e fazer o zip

### 1. Exportar

1. Abra o projeto do BahLife no Godot.
2. **Antes de cada versão nova:** em *Projeto > Configurações do Projeto > Aplicação > Configuração*, aumente a **Versão** (ex.: de `0.1.0` para `0.1.1`). Use o mesmo número no launcher.
3. Vá em **Projeto > Exportar...**, escolha **Windows Desktop** e clique em **Exportar Projeto...**.
4. Salve em `C:\Users\pc\Documents\bah-life\build\windows\` com o nome `BahLife.exe` (é o padrão do projeto). Desmarque "Exportar com depuração" para a versão dos jogadores.

Na pasta `build\windows` vão aparecer o `BahLife.exe` e o `BahLife.pck` (o `.pck` guarda o jogo; os dois precisam ir juntos no zip).

> Dica: se essa pasta tiver arquivos velhos de outras exportações, apague-os antes. Tudo o que estiver na pasta vai para o zip.

### 2. Fazer o zip, o SHA-256 e o version.json (jeito fácil, recomendado)

Na pasta do launcher, rode (troque a versão e o texto das novidades):

```powershell
powershell -ExecutionPolicy Bypass -File .\ferramentas\preparar-versao.ps1 -PastaDoJogo "C:\Users\pc\Documents\bah-life\build\windows" -Versao 0.1.0 -Novidades "Primeira versão beta do BahLife!"
```

Pronto: a pasta `publicar\` tem o `BahLife-0.1.0.zip` e o `version.json`, já preenchidos com o SHA-256. Pule para a parte **c**.

Para pular linha nas novidades, escreva `` `n `` (crase + n) no lugar da quebra de linha: `"Mundo novo!`nCorreções no celular."`.

### 2b. Fazer o zip à mão (se preferir)

1. Entre na pasta `build\windows`.
2. Selecione **os arquivos de dentro** (`BahLife.exe` e `BahLife.pck`), não a pasta.
3. Clique com o botão direito > **Enviar para > Pasta compactada (zipada)**.
4. Renomeie o zip para `BahLife-0.1.0.zip` (com o número da versão).

Depois calcule o SHA-256 (parte **b**) e preencha o `version.json` à mão (copie o `exemplo\version.json`).

---

## b) Calcular o SHA-256 do zip

O SHA-256 é a "impressão digital" do arquivo: 64 letras e números que mudam completamente se **um único byte** do arquivo mudar. O launcher calcula a impressão digital do que baixou e compara com a do `version.json`. Se não bater (download com defeito ou arquivo trocado), ele apaga o arquivo e não instala nada.

No PowerShell, dentro da pasta onde está o zip:

```powershell
Get-FileHash .\BahLife-0.1.0.zip -Algorithm SHA256
```

Aparece algo assim:

```
Algorithm       Hash                                                                   Path
---------       ----                                                                   ----
SHA256          959EADAC7206C2F1BCD3646E168E3A764F4C24EC580EF6CED83BF3FB8D82E10A       C:\...\BahLife-0.1.0.zip
```

Copie o valor da coluna **Hash** e cole no campo `"sha256"` do `version.json`. Maiúsculas ou minúsculas, tanto faz.

> **Atenção:** se você mexer no zip depois (mesmo só abrir e salvar de novo), o SHA-256 muda. Calcule sempre por último.

### O arquivo version.json

```json
{
  "versao": "0.1.0",
  "url": "https://bahlifegame.com.br/launcher/BahLife-0.1.0.zip",
  "sha256": "959eadac7206c2f1bcd3646e168e3a764f4c24ec580ef6ced83bf3fb8d82e10a",
  "exe": "BahLife.exe",
  "novidades": "Primeira versão beta do BahLife!\nObrigado por testar."
}
```

| Campo | O que é |
|---|---|
| `versao` | Número da versão (só números e pontos, como `0.1.0`). |
| `url` | Endereço do zip. **Tem que** começar com `https://bahlifegame.com.br/` e terminar em `.zip`. Qualquer outro endereço é recusado. |
| `sha256` | A impressão digital do zip (parte **b**). |
| `exe` | Nome do programa do jogo dentro do zip (`BahLife.exe`). O launcher só abre este arquivo. |
| `novidades` | Texto que aparece no cartão "Novidades". `\n` pula linha. |

Se editar à mão, use o **Bloco de Notas** e mantenha as aspas e as vírgulas exatamente como no exemplo. Um erro de digitação faz o launcher mostrar "As informações da atualização estão com problema" (e quem já tem o jogo continua podendo jogar).

---

## c) Subir o zip e o version.json na Hostinger

### Pelo Gerenciador de Arquivos (arquivos pequenos e médios)

1. Entre no **hPanel** da Hostinger e escolha o site **bahlifegame.com.br**.
2. Abra **Arquivos > Gerenciador de Arquivos**.
3. Entre na pasta **public_html**.
4. Na primeira vez: crie uma pasta chamada **launcher** (tudo minúsculo). Entre nela.
5. Clique em **Upload** (ícone de seta para cima) e envie, **nesta ordem**:
   1. primeiro o **zip** (`BahLife-0.1.0.zip`). Espere terminar 100%;
   2. depois o **version.json** (se já existir um, aceite substituir).

> **Por que a ordem importa:** assim que o `version.json` novo entra no site, os jogadores começam a baixar o zip que ele indica. Se o zip ainda não estiver lá, eles veem "Arquivo não encontrado".

### Pelo FTP (recomendado para o jogo de verdade, que é grande)

O Gerenciador de Arquivos pode falhar com arquivos muito grandes. Nesse caso, use o programa gratuito **FileZilla**:

1. No hPanel, vá em **Arquivos > Contas FTP** e anote servidor, usuário e senha (ou crie uma conta FTP).
2. No FileZilla, preencha esses dados lá em cima e clique em **Conexão rápida**.
3. Do lado direito, entre em `public_html/launcher`.
4. Arraste o zip para lá. Quando terminar, arraste o `version.json`.

### Conferir

Abra no navegador: **https://bahlifegame.com.br/launcher/version.json**

Tem que aparecer o texto do arquivo. Se aparecer "404", ele não está na pasta certa.

---

## d) Lançar uma atualização nova do jogo

1. No Godot, aumente a versão (ex.: `0.1.1`) e exporte (parte **a**).
2. Rode o `preparar-versao.ps1` com a versão nova e as novidades:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\ferramentas\preparar-versao.ps1 -PastaDoJogo "C:\Users\pc\Documents\bah-life\build\windows" -Versao 0.1.1 -Novidades "Novidades desta versão..."
   ```

3. Suba na pasta `/launcher/`: **primeiro** o `BahLife-0.1.1.zip`, **depois** o `version.json` (substituindo o antigo).
4. Pronto. Na próxima vez que os jogadores abrirem o launcher, o botão mostra **Atualizar**.

Dicas:

- **Sempre um número novo** e um nome de zip novo. Nunca troque o conteúdo de um zip mantendo o mesmo nome.
- Dá para apagar os zips antigos do site depois de um ou dois dias.
- **Voltar uma versão com problema:** suba de novo o `version.json` da versão anterior (o zip antigo precisa estar no site). Quem tiver a versão ruim vai ver **Atualizar** e volta para a anterior.

---

## e) Gerar o instalador e pegar o link de download

O instalador (`BahLife-Launcher-Setup.exe`) é gerado pelo **GitHub**, de graça, nos computadores dele.

### 1. Criar o repositório no GitHub (uma vez só)

1. Crie uma conta em **github.com** (se ainda não tiver).
2. Instale o **GitHub Desktop** (desktop.github.com) e entre com a sua conta.
3. No GitHub Desktop: **File > Add local repository...**, escolha `C:\Users\pc\Documents\BahLife-Launcher` e clique em **Add repository**. (Esta pasta já é um repositório e já tem um "commit" pronto.)
4. Clique em **Publish repository**. **Desmarque "Keep this code private"**.

> **Por que público:** o link de download do GitHub e a atualização automática do launcher só funcionam para todo mundo em repositórios públicos. Não há senha nem nada secreto nesta pasta: é só o código do launcher (o jogo fica na Hostinger).

### 2. Gerar uma versão do instalador (com publicação automática)

Cada versão do **launcher** tem uma "etiqueta" (tag) como `v1.0.0`. Criar a etiqueta faz o GitHub gerar e publicar o instalador sozinho.

Pelo GitHub Desktop: aba **History**, botão direito no último commit > **Create Tag...** > digite `v1.0.0` > **Create Tag** > depois clique em **Push origin** (lá em cima).

Ou pelo PowerShell, na pasta do launcher:

```powershell
git tag v1.0.0
```

```powershell
git push origin v1.0.0
```

> **Não** crie a "Release" pelo site do GitHub: crie só a etiqueta. A Release é criada pela automação.

Acompanhe na aba **Actions** do repositório (leva uns 5 a 10 minutos). Bolinha verde = pronto. A versão aparece na página **Releases**.

### 3. O link para mandar aos jogadores

Este link **sempre** baixa a versão mais nova do instalador:

```
https://github.com/BahLifeGame/bahlife-launcher/releases/latest/download/BahLife-Launcher-Setup.exe
```

Você pode colocar esse link num botão "Baixar" no bahlifegame.com.br.

### 4. Gerar sem publicar (botão "Run workflow")

Para gerar um instalador só para você testar, sem publicar:

1. No GitHub, abra a aba **Actions** > **Gerar instalador** (à esquerda) > botão **Run workflow** > **Run workflow**.
2. Quando terminar (bolinha verde), clique na execução e baixe em **Artifacts** o `BahLife-Launcher-Setup` (vem dentro de um zip).

### 5. Gerar no seu próprio PC (opcional)

```powershell
npm run instalador
```

O instalador aparece em `dist\BahLife-Launcher-Setup.exe`. Esse não se atualiza sozinho (não sabe qual é o seu repositório); use para testes.

### Como o jogador instala

Dois cliques no `BahLife-Launcher-Setup.exe`. Ele instala sozinho, sem perguntas e sem pedir senha de administrador, cria o atalho **BahLife** na área de trabalho e no menu Iniciar e já abre o launcher.

---

## Códigos de acesso do beta

Enquanto o jogo está em teste, **cada testador recebe um código seu** (ex.: `BAH-7K2P-QX9M`). Sem código, o botão grande mostra **ATIVAR** e o launcher não instala nem abre o jogo.

- Na 1ª vez, o código fica **preso ao computador** de quem usou. Em outro computador, ele responde "Este código já foi usado em outro computador".
- Toda vez que o launcher abre com internet, ele confere o código de novo. Se você **bloquear** um código, o launcher daquela pessoa volta a pedir código.
- Sem internet, quem já ativou continua jogando.
- Os códigos ficam no servidor do jogo (Supabase), na tabela `beta_codes`. O launcher só manda o código e um número sorteado do computador (nenhum dado pessoal).

### Ligar no servidor (uma vez só)

Cole o arquivo `supabase/migrations/0015_codigos_beta.sql` (do projeto do jogo) no **SQL Editor** do Supabase e clique em **Run**.

### Criar e cuidar dos códigos (no SQL Editor do Supabase)

| Para | Cole e rode |
|---|---|
| Criar 10 códigos (com um lembrete de para quem são) | `select * from beta_create_codes(10, 'Primos');` |
| Ver todos os códigos e quem já usou | `select * from beta_codes_list();` |
| Bloquear um código | `select beta_block_code('BAH-7K2P-QX9M');` |
| Desbloquear | `select beta_unblock_code('BAH-7K2P-QX9M');` |
| Soltar o computador (o testador trocou de PC) | `select beta_reset_code('BAH-7K2P-QX9M');` |

Mande **um código para cada pessoa**, junto com o link do instalador.

### Limite (para saber)

O código impede quem não foi convidado de instalar **pelo launcher**. Mas o zip do jogo fica num endereço público da Hostinger: quem descobrir esse endereço consegue baixar o zip direto. Para o beta isso basta; não divulgue o endereço do zip.

### Liberar para todo mundo (no lançamento)

Em `src/config.js`, troque `EXIGIR_CODIGO: true` por `false` e gere uma versão nova do launcher (parte **e**).

---

## Atualização do próprio launcher

**Está incluída e ligada.** Funciona assim:

1. Você muda algo no launcher (ex.: o fundo) e cria uma etiqueta nova maior, como `v1.0.1` (parte **e**, passo 2).
2. Quando o jogador abrir o launcher, ele baixa a versão nova em segundo plano, pelo GitHub.
3. Aparece no alto a faixa **"Launcher 1.0.1 baixado! Reiniciar agora"**. Se o jogador não clicar, ela é instalada sozinha quando ele fechar o launcher.

É seguro porque o arquivo vem só do seu repositório e tem a impressão digital conferida (o GitHub publica um arquivo `latest.yml` com ela). O ponto de atenção é a **sua conta do GitHub**: quem entrar nela poderia publicar um launcher falso. Por isso, **ligue a verificação em duas etapas** no GitHub (Settings > Password and authentication).

Para desligar: em `src/config.js`, troque `ATUALIZAR_O_LAUNCHER: true` por `false` e gere uma versão nova.

> A versão do launcher (`1.0.0`, `1.0.1`...) não tem nada a ver com a versão do jogo (`0.1.0`...). O jogo se atualiza pelo `version.json`; o launcher, pelas etiquetas do GitHub. Você raramente vai precisar atualizar o launcher.

---

## Aviso do Windows "O Windows protegeu o computador"

Na primeira vez, o Windows pode mostrar uma tela azul dizendo que o programa é desconhecido. Isso acontece com todo programa novo que não tem um **certificado de assinatura digital** (que é pago, algumas centenas de dólares por ano). Não quer dizer que tem vírus.

Explique aos jogadores: clicar em **Mais informações** e depois em **Executar assim mesmo**.

Com o tempo e mais downloads, o aviso tende a diminuir. Se um dia quiser tirar o aviso de vez, dá para comprar o certificado e ligar no electron-builder (é uma etapa à parte).

---

## Trocar logo, cores, fundo e fontes

Tudo fica na pasta `assets`. Depois de mudar, teste com `npm start` (ou `npm run teste`) e gere uma versão nova do launcher (parte **e**).

- **Logo:** coloque uma imagem `logo.png` (fundo transparente, até ~420 × 150) em `assets`. Ela aparece no lugar do texto "BahLife". Sem o arquivo, aparece o texto.
- **Cores:** abra `assets/tema.css` no Bloco de Notas e mude os códigos de `:root` (ex.: `--rosa: #ff6fae;`). O amarelo `--destaque` é o do botão principal.
- **Fundo:** hoje é a splash da turma correndo (`assets/fundo-turma.webp`, a mesma capa do jogo), que já tem o logo desenhado; por isso o logo do launcher fica escondido (linha `.marca { display: none; }` no `tema.css`). Para trocar, ponha a imagem na pasta `assets` e mude a linha `background-image: url('fundo-turma.webp');` no `tema.css`. Tamanho ideal: 1920 × 1080 ou maior. Deixe a parte de baixo e o canto de cima à direita mais "calmos", porque o botão e as novidades ficam ali. O desenho antigo continua em `assets/fundo.svg` (com ele, apague a linha do `.marca` para o logo voltar).
- **Fonte Tropika:** já está em `assets/fonts/Tropika.otf` (cópia do `Aiyari - Tropika Island Int.otf` da pasta Marca). Para trocar, ponha outro arquivo com o mesmo nome. Os enfeites automáticos da fonte (letras que viram desenhos, como em "Um" e "No") ficam desligados em `src/renderer/estilo.css`.
- **Ícone:** troque `recursos-build/icon.png` (PNG quadrado de 256 × 256).
- **Textos da tela:** ficam em `src/renderer/index.html` (slogan, títulos) e `src/renderer/app.js` (mensagens). As mensagens de erro ficam em `src/servico/erros.js`.

---

## Onde o jogo fica no PC do jogador

| O quê | Onde |
|---|---|
| Launcher | `C:\Users\<nome>\AppData\Local\Programs\BahLife Launcher` |
| Jogo | `C:\Users\<nome>\AppData\Local\BahLife\jogo` |
| Versão instalada | `C:\Users\<nome>\AppData\Local\BahLife\instalado.json` |
| Código de acesso ativado | `C:\Users\<nome>\AppData\Local\BahLife\acesso.json` (e `aparelho.json`, o número sorteado do computador) |

Nada precisa de senha de administrador.

- **Reparar jogo** (botão pequeno embaixo): apaga a pasta `jogo` e baixa tudo de novo. Os dados que o próprio jogo grava (perfil, configurações) ficam em outra pasta, do Godot, e não são apagados.
- **Desinstalar** (Configurações do Windows > Aplicativos > BahLife Launcher) remove o launcher. A pasta do jogo (`AppData\Local\BahLife`) continua lá; o jogador pode apagá-la à mão.
- Durante uma atualização, a versão antiga só é trocada no final, depois que a nova foi baixada, conferida e aberta. Se algo der errado no meio, a versão antiga continua funcionando.

---

## O que cada aviso de erro quer dizer

| Aviso na tela | O que fazer |
|---|---|
| Sem conexão com a internet | O jogador está sem internet. Se o jogo já estiver instalado, ele pode jogar mesmo assim. |
| Arquivo não encontrado no site | O `version.json` ou o zip não estão em `public_html/launcher/`, ou o nome no `version.json` está diferente do arquivo. |
| As informações da atualização estão com problema | Erro de digitação no `version.json`. O "Detalhe" diz qual campo. |
| Endereço de download não permitido | O `url` do `version.json` não começa com `https://bahlifegame.com.br/`. |
| O download veio com defeito | O SHA-256 não bate. Se acontecer com todo mundo, o `sha256` do `version.json` está errado (calcule de novo, parte **b**) ou o zip foi trocado depois. |
| O jogo não está dentro do arquivo baixado | O zip não tem o `BahLife.exe` (ou o campo `exe` tem outro nome). |
| O arquivo do jogo foi bloqueado por segurança | O zip tem arquivos que tentariam ir para fora da pasta do jogo. Refaça o zip pelo `preparar-versao.ps1`. |
| O BahLife está aberto | Feche o jogo antes de atualizar ou reparar. |
| Código não encontrado | O código foi digitado errado, ou não existe na tabela `beta_codes`. |
| Este código já foi usado em outro computador | Se for a mesma pessoa (trocou de PC), solte o computador com `beta_reset_code`. |
| Este código foi desativado | O código foi bloqueado com `beta_block_code`. |
| Não deu para conferir o código agora | O Supabase não respondeu, ou o `0015_codigos_beta.sql` não foi aplicado. |
| Falta espaço no disco | O jogador precisa liberar espaço (o launcher pede cerca de 2,5× o tamanho do zip). |

---

## Segurança

O que o launcher faz para proteger os jogadores:

- **Só https do bahlifegame.com.br.** O `version.json`, o zip e até os redirecionamentos do site são conferidos. Qualquer outro endereço é recusado.
- **SHA-256 conferido antes de abrir o zip.** Se não bater, o arquivo é apagado e nada é instalado.
- **Proteção contra zip malicioso:** arquivos com `..`, caminho absoluto, letra de disco, link simbólico, nome repetido ou nomes proibidos do Windows são recusados; há limite de tamanho e de quantidade de arquivos.
- **Só abre o `.exe` do `version.json`**, e só se ele estiver dentro da pasta do jogo.
- **A tela não tem acesso ao computador:** Electron com `contextIsolation` ligado, `nodeIntegration` desligado, `sandbox` ligado, Content-Security-Policy e nenhuma página da internet carregada dentro da janela.
- **Sem telemetria e sem coleta de dados.** O launcher só pede ao seu site o `version.json` e o zip, confere o código de acesso no servidor do jogo (o código e um número sorteado do computador, nada pessoal) e, para se atualizar, consulta o GitHub. O endereço do servidor dos códigos também é fixo (`src/config.js`) e conferido. O código é aberto e legível, sem nada ofuscado.
- **Poucas dependências, todas conhecidas:** `yauzl` (abrir zip) e `electron-updater` (atualizar o launcher), além do próprio Electron e do electron-builder (que só gera o instalador).
