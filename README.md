# opencode-tools

Tools e skills do agente, mais o **bootstrap de máquina** que os liga ao
OpenCode.

Seis subsistemas:

- **`notes`** — memória de longa duração (SQLite + FTS5 opcional), exposta
  pelo plugin `plugins/notes` (tools `notes.*` no Code Mode; nomes efetivos
  `notes_*` em sessões regulares) e por um painel lateral no app desktop.
  Não há CLI externa: tools e painel leem/gravam o SQLite diretamente.
- **`plans`** — planos persistidos do modo Plan (SQLite dedicado), expostos
  pelas tools `plans.*` e por um painel lateral **Planos**. O agente salva com
  `plans.save` (ou o usuário com `/save-plan`) e marca o progresso com
  `plans.progress` e o lifecycle com `plans.status`; não há captura heurística.
- **`stats`** — painel **Estatísticas** (gauge de tok/s, histórico, reasoning,
  tool calls e totais da sessão) e aba **System prompt** com o prompt fixo,
  adicionado e dinâmico. O prompt é capturado no servidor; não há banco novo.
- **`memory` (plugin)** — captura resumos de compactação, injeta o
  estado do repo e o handoff da sessão anterior, e permite busca cross-sessão
  em resumos e conversas passadas. Veja [Plugin: memory](#plugin-memory).
- **`lsp`** — navegação e diagnósticos de language server (a V2 não tem
  runtime de LSP): tools `lsp.*` e erros anexados a edições de arquivo, lendo o
  bloco `lsp` da config da V1. Veja [Plugin: lsp](#plugin-lsp).

O conteúdo (`skills/`, `agents/`, `plugins/`) é genérico;
o acoplamento com o OpenCode vive só no `setup.sh`. Trocar de harness =
reescrever o `setup.sh`.

## Layout

```
opencode-tools/
├── setup.sh            # links + banco + dependências dos plugins
├── agents/
│   ├── Senior.md        # engenheiro sênior: diagnostica/propõe, não assume o teclado
│   └── Research.md      # pesquisa web com relatório consolidado
├── plugins/
│   ├── memory/          # plugin OpenCode V2 (SUBMODULE → opencode-memory): resumos, injeção, busca
│   ├── notes/           # plugin OpenCode V2 + skill + painel desktop (SUBMODULE → opencode-notes): tools notes.* direto no SQLite
│   ├── plans/           # plugin OpenCode V2 + painel Planos (SUBMODULE → opencode-plans): tools plans.* + plans.db
│   ├── stats/           # plugin OpenCode V2 + painel Estatísticas/System prompt (SUBMODULE → opencode-stats)
│   ├── lsp/             # plugin OpenCode V2 (SUBMODULE → opencode-lsp): tools lsp.* + diagnósticos em edições
│   ├── threads/         # plugin OpenCode V2 (SUBMODULE → opencode-threads): mensagens diretas entre sessões + chat GUI
│   └── video-inline/    # plugin OpenCode V2 (SUBMODULE → opencode-video-inline): videos do composer Rune viram prompt.files inline
├── shared/              # SUBMODULE → opencode-shared: kit de GUI comum (opencode-shared/gui)
├── docs/
│   └── gui-guideline.md # contrato visual/comportamental dos painéis laterais
```

## Setup

Os plugins `plugins/memory`, `plugins/notes`, `plugins/plans`, `plugins/stats` e `plugins/lsp` são **submodules** dos repos
standalone [**opencode-memory**](https://github.com/HitalloExiled/opencode-memory),
[**opencode-notes**](https://github.com/HitalloExiled/opencode-notes),
[**opencode-plans**](https://github.com/HitalloExiled/opencode-plans),
[**opencode-stats**](https://github.com/HitalloExiled/opencode-stats) e
[**opencode-lsp**](https://github.com/HitalloExiled/opencode-lsp),
[**opencode-threads**](https://github.com/HitalloExiled/opencode-threads) e
[**opencode-video-inline**](https://github.com/HitalloExiled/opencode-video-inline),
respectivamente. O código de GUI comum aos painéis mora em
[**opencode-shared**](https://github.com/HitalloExiled/opencode-shared)
(submodule `shared/`), consumido como o pacote `opencode-shared`:

```bash
git clone --recurse-submodules git@github.com:HitalloExiled/opencode-tools.git
cd opencode-tools
```

(ou, num clone já feito: `git submodule update --init plugins/memory plugins/notes plugins/plans plugins/stats plugins/lsp shared` — o
`./setup.sh` faz isso sozinho quando um submodule está vazio.)

O contrato visual e de comportamento das GUIs está em
[`docs/gui-guideline.md`](docs/gui-guideline.md).

```bash
./setup.sh                 # configura tudo
./setup.sh --check         # só diagnostica (exit 1 se faltar algo)
./setup.sh --remove        # remove os links (nunca toca nos dados)
./setup.sh --prefix DIR    # configura sob DIR (teste/portátil)
```

O que o `setup.sh` faz, em ordem:

| Passo | Efeito |
|---|---|
| memória | migra o banco legado, se existir; remove o symlink antigo do CLI `notes` |
| skills | o skill `notes` vem do submodule `plugins/notes/skills/notes` e é linkado na etapa de plugins |
| agents | symlink `agents/*.md` → `~/.config/opencode/agents/<nome>.md`, um por arquivo (o nome exibido no seletor vem do filename) |
| plugins `memory` + `notes` + `plans` + `stats` + `lsp` | garante os submodules `plugins/memory`, `plugins/notes`, `plugins/plans`, `plugins/stats` e `plugins/lsp` inicializados (clones de `opencode-memory`, `opencode-notes`, `opencode-plans`, `opencode-stats` e `opencode-lsp`) + symlinks → `~/.config/opencode/plugins/{memory,notes,plans,stats,lsp}` + `npm install` dentro de cada plugin com `package.json`; compila o GUI de `plans`, `memory` e `stats`; remove o link legado `tools/notes.ts` (as tools `notes_*` viraram o plugin `notes`) |
| shared | garante o submodule `shared` (clone de `opencode-shared`) + `npm install` + `npm link`, e linka `opencode-shared` em cada plugin (a working tree local no lugar do pacote por git) |
| verificação | `node:sqlite` (FTS5) no runtime, presença do banco, PATH |

É **idempotente**: rodar de novo só confere. Arquivos reais que estejam no caminho são **movidos para backup**
(`*.bak-<timestamp>`), nunca apagados.

## Máquina zerada: o que é criado, quando

O banco e o schema são criados sob demanda: o plugin aplica DDL + migrações
idempotentes (`PRAGMA user_version`) na primeira abertura.

```
$XDG_DATA_HOME/opencode/memory/notes.db     # notes (estado; nunca versionado)
$XDG_DATA_HOME/opencode/plans/plans.db      # planos persistidos (nunca versionado)
```

| Objeto | Origem |
|---|---|
| banco | `src/store.ts` (`initSchema`) |
| `notes` + índices | DDL embutido em `src/store.ts` |
| `notes_fts` + shadow tables + triggers | DDL embutido (só se houver FTS5) |
| `note_revisions` e migrações `≥ 2` | DDL embutido por `user_version` |

**Degradação:** sem FTS5, a busca cai para `LIKE`. `notes.doctor` reporta isso.

### Backup

```bash
cp ~/.local/share/opencode/memory/notes.db ~/notes-backup.db   # app fechado
```

## Camadas de memória

O repositório expõe duas camadas complementares, **isoladas por design**
(nenhuma conhece a outra; cada uma define seu escopo por si):

| Camada | Papel | Onde vive |
|---|---|---|
| **notes** (plugin `notes.*` + painel) | conhecimento **curado e portátil**: fatos, decisões, problemas resolvidos, configs — com ciclo de confiança e histórico de versões; **via entre máquinas** (arquivo SQLite) | `notes.db` + `plugins/notes/` |
| **memory** (plugin) | **retrieval local** de conversas e compactações: índice derivado (FTS5 + busca semântica local), timeline das sessões e a regra de roteamento injetada; descartável e por projeto | `plugins/memory/` + `index.db`/`compactions/` |

Regra prática: "o que foi **dito/feito** na conversa X?" → `memory.search`;
"o que **sabemos com confiança** sobre X?" → `notes`. O que precisa valer em
outra máquina precisa ser nota.

## Tools

O contrato completo de cada subsistema está nas skills (`plugins/notes/skills/notes`,
exposta via symlink em `~/.config/opencode/skills/`); aqui vai só o mapa.

| Origem | O que oferece |
|---|---|
| `notes.*` (plugin; `notes_*` em sessões regulares) | memória: `add`, `update`, `confirm`, `dispute`, `retract`, `history`, `restore`, `view`, `pin`, `unpin`, `search`, `doctor` — leitura/escrita direta no SQLite; `notes.add` **recusa** `#problem` sem Sintoma/Causa/Solução e aceita `author` (exibido como `(by <author>)`) |
| `plans.*` (plugin; `plans_*` em sessões regulares) | planos: `save`, `list`, `get`, `update`, `delete`, `doctor` — leitura/escrita direta no `plans.db`; a gravação é sempre explícita (`plans.save` ou `/save-plan`) |

## Agentes versionados

Os agentes do OpenCode são markdown com frontmatter + system prompt. Ficam em
`agents/` e o `setup.sh` linka **um arquivo por vez** em
`~/.config/opencode/agents/`: o OpenCode deriva o nome de exibição do filename e
só enxerga `.md` soltos no diretório de agentes, então linkar o diretório
inteiro esconderia todos eles do seletor.

| Agente | Papel |
|---|---|
| `Senior.md` | engenheiro sênior que não assume o teclado: lê repo, notas e memória, toma posição em vez de oferecer menu, projeta tão fundo quanto o problema pede — mas não escreve arquivo, não roda comando e não salva plano |
| `Research.md` | pesquisa web com orçamento de passos, regra anti-loop e relatório consolidado com links clicáveis |

Editar o arquivo em `agents/` altera o agente na próxima sessão (o symlink já
aponta para a working tree). Um `Senior.md`/`Research.md` real que já exista em
`~/.config/opencode/agents/` é movido para `*.bak-<timestamp>` na primeira
execução do `setup.sh`, nunca apagado.

### Permissões (opcional)

Se quiser uma allow-list de skills no config do OpenCode:

```jsonc
"permissions": [
  { "action": "skill", "resource": "*",        "effect": "deny"  },
  { "action": "skill", "resource": "notes",    "effect": "allow" }
]
```

## Plugin: memory

Plugin único (`plugins/memory/`, id `memory`; antes `agent-toolbelt`) para o
OpenCode V2.
Carregado automaticamente como pacote local em `~/.config/opencode/plugins/memory`
(link criado pelo `setup.sh`). Três funções:

1. **Captura resumos de compactação.** Toda vez que uma sessão é compactada, o
   corpo completo do resumo (Objective, Requirements, Decisions, Work State,
   Next Move, Relevant Files, Important Context) é salvo como um arquivo
   Markdown, um por compactação. Nenhuma transcript é guardada — só o resumo
   que o próprio OpenCode já produziu.
2. **Injeta a regra de roteamento.** A cada request do agent loop, o plugin
   anexa um system part próprio com a *memory routing rule* — orientativa e
   **aditiva** (nunca substitui as instruções originais): consulte a memória
   antes de redescobrir o que uma sessão anterior já achou. O texto é constante,
   então o início do prompt fica byte-idêntico e o cache de prefixo do servidor
   sobrevive. Nenhum bloco de contexto é injetado: o resumo da própria sessão já
   está no contexto ativo e o de outra sessão fica a um `memory.summaries` de
   distância. Nada é persistido.
3. **Permite busca cross-sessão.** Um índice derivado (SQLite FTS5, com
   fallback `LIKE` e, por último, JSON) guarda apenas texto de usuário, texto
   de assistente e resumos — nunca reasoning, nunca chamadas de tool. A busca
   é **híbrida**: além das palavras-chave (FTS5), uma camada semântica local
   (modelos de embedding rodando em CPU, sem daemon nem serviço remoto)
   encontra documentos por intenção, mesmo sem sobreposição de termos — e os
   dois rankings são fundidos por RRF. O backfill é preguiçoso e incremental:
   só acontece quando alguém busca, e só processa sessões/mensagens novas
   desde a última vez. `scope=all` busca o que já está indexado + todos os
   resumos em disco; para indexar todos os projetos manualmente, use
   `action=index-all` (ou `/index-all`).

   Resumos acompanham a sessão: quando uma sessão muda de projeto, os resumos
   dela são movidos do bucket antigo para o novo (consolidação lazy, no
   próximo contato da sessão — injeção ou backfill) — o handoff e a busca do
   novo projeto passam a ver o histórico completo, e os vetores são
   re-bucketeados junto (sem re-embed).

### Onde os dados ficam

```
$XDG_DATA_HOME/opencode/memory/
├── compactions/<projectID>/<timestampUTC>-<messageID>.md   # resumos, um por compactação
├── index.db          # índice FTS5 derivado + tabela `embeddings` (ou index.json sem SQLite)
└── embed-models/<model>/   # pesos dos modelos de embedding locais (baixados uma vez, com checagem de tamanho)
```

O diretório vive dentro da data dir do próprio OpenCode
(`~/.local/share/opencode/`) para ficar no mesmo volume gravável — em
ambientes onde a raiz XDG é read-only, os caminhos antigos
(`$XDG_DATA_HOME/agent-toolbelt` e `$XDG_DATA_HOME/opencode/agent-toolbelt`)
não aceitam escrita. Dados criados antes do renome são migrados uma única vez
pelo plugin ao iniciar (rename, ou cópia quando o diretório antigo é somente
leitura). O diretório é compartilhado com o banco do plugin `notes`
(`notes.db`) — tudo que é memória durável do agente mora aqui.

`projectID` é o identificador de projeto do próprio OpenCode
(`session.projectID`); sessões sem projeto caem em `global`. Nada é
versionado no repo nem escrito dentro dele.

### Busca semântica local (híbrida com o FTS5)

A consulta de `memory.search` roda dois rankings em paralelo e funde-os por
Reciprocal Rank Fusion (RRF, k=60). Cada resultado carrega a tag `via:`
indicando a camada que o achou: `fts` (só palavras-chave), `vec`
(só semântica) ou `fts+vec` (as duas).

- **Tudo local.** Os embeddings rodam na CPU desta máquina via
  `onnxruntime-node` (modelos ONNX quantizados) — sem daemon, sem API, sem
  rede por consulta. Os pesos são baixados uma única vez, com checagem de
  tamanho, em `embed-models/<model>/`.
- **Modelo padrão: `minilm-qint8`** (384 dim, multilíngue, int8, 235 MB).
  Em teste com resumos reais de compactação e consultas em PT sem sobreposição
  de termos, acertou o top-3 com margem clara e indexou 83 documentos em ~16 s.
  `e5-large-qint8` (1024 dim, 562 MB) fica disponível via
  `MEMORY_EMBED_MODEL=e5-large-qint8`: funciona, mas o export ONNX dele tem o
  espaço de scores comprimido (margem menor entre relevantes e irrelevantes)
  e é ~3× mais lento.
- **Multi-vetor por documento.** O texto é cortado em 4096 caracteres e
  dividido em chunks que cabem na janela do modelo; a pontuação do documento
  é o máximo cosseno entre seus chunks.
- **Lazy e incremental.** Os vetores são gerados em segundo plano após cada
  upsert (nunca bloqueiam a busca por palavras). Documentos inalterados (mesmo
  hash de conteúdo + mesmo modelo) são pulados. Trocar de modelo invalida os
  vetores antigos: rode `action=embed` de novo e os obsoletos são podados.
- **Degradação graciosa.** Se o engine não iniciar (addon nativo ausente,
  pesos incompletos, `MEMORY_EMBED_DISABLED=1`), a busca volta a ser só por
  palavras-chave e o resultado informa isso.

### Tools (escopo de projeto por padrão)

As três primeiras são **read-only**; `memory.index` só mexe no índice derivado.

| Tool | Para quê |
|---|---|
| `memory.search` | busca híbrida cross-sessão (FTS5 + semântica local, fundida por RRF; cada hit tagueado `via: fts\|vec\|fts+vec` **e com atribuição** `by: <agente> (<modelo>)` / `by: user`) no índice derivado (resumos + texto de usuário/assistente); `scope=project\|all`; `offset` pagina os hits; `since`/`until` recortam por data |
| `memory.summaries` | listar/buscar/ler resumos de compactação (`detail=brief\|full\|sections`), com `since`/`until` em `list` e `search` |
| `memory.history` | timeline de uma sessão: `sessions`, `read` (cursor), `search` (`role`, `window`, `offset`), `message` (a mensagem inteira ou uma janela `charOffset`/`charLimit`); mensagens de assistente mostram `agent:` e `model:`; tool calls e reasoning só entram com `include=[...]` |
| `memory.index` | manutenção do índice: `stats`, `reindex`, `index-all` (`rebuild`), `embed` (`scope`) e `doctor` (`scope`) — o checkup lista cada achado com a ação que conserta e o que ele **não** checa |

### Comandos

`/summaries`, `/summary [id] [brief|full|sections]`, `/sessions`, `/index`
(mostra o stats do índice; `/index rebuild` força o reindex do projeto),
`/index-all` (indexa todos os projetos; `/index-all rebuild` para rebuild
completo) e `/recall <algo>` (busca forçada nas superfícies de memória: notas
via tools `notes.*` + índice de conversas; cada hit com sua fonte — nota #N ou
sessão + timestamp). Cada um é um atalho que chama as tools acima.

### Variáveis de ambiente

| Variável | Efeito | Default |
|---|---|---|
| `MEMORY_DATA_DIR` | raiz de dados do plugin (sobrepõe XDG) | `$XDG_DATA_HOME/opencode/memory` |
| `MEMORY_SUMMARY_KEEP` | quantos resumos manter por projeto (os mais antigos são podados, do disco e do índice, quando um novo resumo é capturado — nunca na path de leitura) | `20` |
| `MEMORY_INDEX_TEXT_MAX` | teto de caracteres de texto indexado por documento | — |
| `MEMORY_BACKFILL_SESSIONS` | teto de sessões processadas por backfill | — |
| `MEMORY_BACKFILL_MESSAGES` | teto de mensagens processadas por sessão no backfill | — |
| `MEMORY_EMBED_MODEL` | modelo de embedding local da camada semântica (`minilm-qint8` ou `e5-large-qint8`); trocar o modelo invalida os vetores antigos | `minilm-qint8` |
| `MEMORY_EMBED_DISABLED` | `1` desliga a camada semântica (busca só por palavras-chave) | — |

### Privacidade e remoção

Tudo fica fora do repo, em `$XDG_DATA_HOME/opencode/memory/`
(permissões `0700`/`0600`). `./setup.sh --remove` remove só o symlink do
plugin — nunca apaga resumos nem o índice. Para apagar os dados **do plugin**
de fato (o `notes.db` é do plugin `notes` e fica fora desta limpeza):

```bash
rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/opencode/memory/compactions" \
       "${XDG_DATA_HOME:-$HOME/.local/share}/opencode/memory"/index.db*
```

Para desativar sem remover nada, apague o link
`~/.config/opencode/plugins/memory` (ou rode `./setup.sh --remove`) e
reinicie o OpenCode. O `--remove` só desvincula os symlinks do repo — o
submodule `plugins/memory` é parte do opencode-tools e permanece (use
`git submodule deinit plugins/memory` para removê-lo do working tree).

## Plugin: notes

Plugin (`plugins/notes/`, id `notes`; vendored como **git submodule** do repo
[opencode-notes](https://github.com/HitalloExiled/opencode-notes)) que expõe
as operações de memória como tools tipadas no namespace `notes`,
no mesmo padrão do plugin `memory` (`memory.*` / `notes.*`). O repo
`opencode-notes` também traz o **skill `notes`** (`skills/notes/SKILL.md` —
o contrato de uso da camada para os agentes), exposto por este repo via
symlink `~/.config/opencode/skills/notes/SKILL.md` (feito pelo `setup.sh` na
etapa de plugins):

- **Code Mode:** `tools.notes.add`, `tools.notes.search`, `tools.notes.confirm`,
  ... (12 tools) — o agente enxerga o grupo `notes` no catálogo e chama
  direto, sem sondar nomes.
- **Sessões regulares:** nomes efetivos `notes_add`, `notes_search`, ...
  (mesmos de antes do refactor) — as regras de permissão existentes
  (`resource: "notes_add"` etc. no `opencode.jsonc`) continuam valendo.

Mecânica: `Plugin.define` + `ctx.tool.transform` com `editor.namespace({name:
"notes"})` (só rotula o grupo no catálogo) e, por tool,
`options: { namespace: "notes" }` (é isto que prefixa o nome qualificado no
Code Mode). Os schemas de entrada são zod (o `input` do SDK aceita
StandardSchemaV1); cada tool retorna `{content, metadata}`.

As tools e o painel lateral são wrappers finos sobre `plugins/notes/src/store.ts`,
a única camada de dados: schema/FTS5/migrações embutidos, validação do formato
`#problem` (Sintoma/Causa/Solução obrigatórios) e nenhum comando destrutivo —
`retract` esconde, `restore` recupera versões; nada é apagado. O acesso ao
SQLite é feito in-process com o `node:sqlite` embutido (síncrono, FTS5), o
mesmo backend no processo Bun das tools e no processo principal do Electron;
não há CLI, subprocesso nem addon nativo.

Isolamento por camadas: o plugin `notes` não conhece a camada `memory` (e
vice-versa); o `/recall` do `memory` orienta o agente a usar as tools
`notes.*`, mantendo cada plugin standalone.

## Plugin: plans

Plugin (`plugins/plans/`, id `plans`; vendored como **git submodule** do repo
[opencode-plans](https://github.com/HitalloExiled/opencode-plans)) que persiste
planos do modo Plan e os expõe ao agente e ao usuário:

- **Tools:** `tools.plans.save`, `tools.plans.list`, `tools.plans.get`,
  `tools.plans.progress`, `tools.plans.status`, `tools.plans.delete`, `tools.plans.doctor` no Code
  Mode; nomes efetivos `plans_*` em sessões regulares. `list`/`get` são
  **session-scoped** por padrão; `progress`/`status`/`delete` recusam plano de outra
  sessão. `scope: "project"` no `list`/`get` é o opt-in para outras sessões.
- **Captura explícita:** o agente Plan é instruído a chamar `plans.save` ao
  apresentar um plano final; o usuário também pode usar `/save-plan` ou o
  botão **Salvar último plano** no painel. Não há captura automática.
- **Progresso:** `plans.progress` marca passos como concluídos e `plans.status`
  muda o lifecycle (um plano `running` trava o conteúdo; revisar exige Pause); o painel
  **Planos** lista por padrão só a **sessão ativa**. O toggle **Projeto** traz
  todos os planos do projeto e o botão **Mover para esta sessão** move um
  plano de outra sessão para a ativa. Cada alteração gera uma mensagem
  sintética na sessão, para o agente saber o que mudou.
- **Injeção:** agentes fora do Plan recebem um bloco curto com os planos
  ativos **da sessão atual** e os passos pendentes, para retomar trabalho sem
  misturar sessões paralelas.
- **Banco:** `~/.local/share/opencode/plans/plans.db` (override `$PLANS_DB`),
  acessado in-process com `node:sqlite`; a GUI fala com o plugin servidor via
  RPC, nunca abre o banco no renderer.

## Plugin: stats

Plugin (`plugins/stats/`, id `stats`; vendored como **git submodule** do repo
[opencode-stats](https://github.com/HitalloExiled/opencode-stats)) com duas
abas no painel lateral e uma faixa no cabeçalho da sessão:

- **Estatísticas:** gauge radial de tok/s (valor ao vivo com `~` e exato ao
  concluir o passo, com a média da sessão marcada no arco), gráfico de linha
  com o histórico (turno de 60s ou sessão por passo), reasoning (tokens, tempo
  e participação no output), tool calls (status/duração/argumento) e totais da
  sessão: tempo médio por resposta e por turno, tok/s médio/máximo, tokens,
  custo, ferramentas e modelos.
- **System prompt:** o `system` final do request, separado em **Fixo** (prompt
  base + `core/*`), **Adicionado** (`core/instructions`, AGENTS.md) e
  **Dinâmico** (`api/*` + blocos de `notes`, `memory` e `plans`). Tem filtro,
  busca, visão por fonte ou texto completo, copiar por parte, copiar tudo e
  salvar `.md`.
- **Faixa do cabeçalho:** `⚡ ~27.4 tok/s · 🕐 18.6s · 🧠 1.2k · 🔧 7 tools`,
  com clique para abrir a aba.

Mecânica: o servidor registra `ctx.session.hook("context")`, captura o array
`system` (com `metadata.experimental.instructions`, que traz as chaves
`core/instructions`, `api/<key>` etc.), guarda a última captura por sessão **em
memória** e a serve pela RPC `systemPrompt`. A GUI calcula as métricas a partir
de `session.server.data` e de `session.context` e desenha gauge/gráfico em SVG,
sem biblioteca de charts. Não há banco novo nem escrita no repositório.

Atalhos: `mod+shift+s` (Estatísticas) e `mod+shift+i` (System prompt); entradas
também no menu do painel da sessão.

## Plugin: lsp

Plugin (`plugins/lsp/`, id `lsp`; vendored como **git submodule** do repo
[opencode-lsp](https://github.com/HitalloExiled/opencode-lsp)) que devolve ao
OpenCode V2 o comportamento de LSP que a V1 tinha — a V2 aceita o bloco `lsp`
na config mas não sobe nenhum language server:

- **Navegação:** tools `lsp.definition`, `lsp.references`, `lsp.hover`,
  `lsp.symbols` (documento ou workspace), `lsp.implementations` e `lsp.calls`
  (prepare/incoming/outgoing). Em sessão regular: `lsp_definition`, etc.
- **Diagnósticos:** erros publicados pelo server são anexados ao resultado de
  `write`, `edit`, `patch` e `apply_patch` (e em `metadata.diagnostics` para o
  TUI). `read` apenas aquece o server.

Lê o mesmo bloco `lsp` da V1 (global → projeto → `.opencode` →
`OPENCODE_CONFIG_CONTENT` → `options` do plugin); `lsp: true` habilita os
built-ins cujo comando default está no `PATH` e `lsp: false` desliga tudo. Um
processo por (server, root), com warm-up no `read` e shutdown por inatividade
(`idleShutdownMs`). Só erros por padrão (`severities` configurável), 20 por
arquivo e 5 arquivos "outros"; caminhos fora do projeto são recusados. Não há
formatter, rename, code actions nem transporte TCP. Servers herdam o ambiente e
os privilégios do OpenCode — configure só comandos confiáveis.

A lista completa dos 34 servers built-in, com o comando de instalação de cada
um, está em [`plugins/lsp/README.md`](plugins/lsp/README.md#installing-language-servers).

## Plugin: video-inline

Plugin (`plugins/video-inline/`, id `video-inline`; vendored como **git
submodule** do repo
[opencode-video-inline](https://github.com/HitalloExiled/opencode-video-inline))
server-only, sem GUI, sem tools e sem banco. O composer Rune inlina imagens
como `data:` URIs em `prompt.files`, mas trata vídeos como upload binário:
grava os bytes em `/tmp/opencode/uploads/...` e envia só o path em
`metadata.attachments` mais uma linha `Attached file: \`<path>\`` no texto.
Como o servidor só materializa `prompt.files`, esses vídeos nunca chegam ao
modelo como partes nativas. O plugin faz hook em `prompt` e, quando o modelo
da sessão declara `video` em `capabilities.input`, lê o arquivo e anexa
`prompt.files += {uri: "data:<mime>;base64,...", name}`, removendo a linha
redundante quando sobra texto.

Sem GUI: sem i18n, sem validação no desktop — só o hook e a lógica pura em
`src/`. Diagnósticos best-effort em `/tmp/opencode/video-inline.log`
(arquivos acima de 256 MiB são ignorados; dedupe por `name`).

## Desenvolvimento

```bash
git submodule update --init plugins/memory plugins/notes plugins/plans plugins/stats plugins/lsp   # se o clone veio sem os submodules
npm install        # devDeps: typescript, @types/node, @opencode-ai/plugin, @opencode/plugin, @opencode/client, @opencode/schema, zod
npm run typecheck  # typecheck da raiz (types do plugin resolvem do node_modules da raiz)
npm test           # suites dos plugins (bun test, plugins/{memory,notes,plans,stats,lsp}/test)
```

Os plugins também se desenvolvem standalone nos repos
[opencode-memory](https://github.com/HitalloExiled/opencode-memory),
[opencode-notes](https://github.com/HitalloExiled/opencode-notes),
[opencode-plans](https://github.com/HitalloExiled/opencode-plans),
[opencode-stats](https://github.com/HitalloExiled/opencode-stats) e
[opencode-lsp](https://github.com/HitalloExiled/opencode-lsp)
(`npm install && npm run typecheck` lá); mudanças neles voltam para o
opencode-tools via `git submodule update` (commit do submodule atualizado no
repo pai). O `setup.sh` roda `npm install` dentro de cada plugin com
`package.json`, então o clone fresco fica pronto sem passo manual.

Smoke do store de notas sem tocar no banco real:

```bash
cd plugins/notes
cp ~/.local/share/opencode/memory/notes.db /tmp/notes-test.db
NOTES_DB=/tmp/notes-test.db bun -e 'import("./notes.ts").then(async (m) => console.log((await m.doctor.execute({})).content))'
```

Teste do `setup.sh` sem tocar na máquina:

```bash
./setup.sh --prefix /tmp/atb-test
```

### Subir o OpenCode desktop para validar UI

Os painéis laterais (`stats`, `notes`, `plans`, `memory`) são validados no app
desktop em modo dev. Pré-requisitos: `./setup.sh` já executado (submodules,
`node_modules` e bundles de GUI); o repo do desktop clonado à parte
(`~/Projetos/ThirdParty/opencode`) com `bun install`; libs do Electron
instaladas no ambiente (Xvfb etc.).

1. **Bundle da GUI do plugin**: `npm run gui:build` no diretório do plugin
   (gera `gui/dist/init.js`, não versionado); o serviço dev serve o
   bundle em `/api/plugin/gui?id=<id>`.

2. **Serviço dev manual** (evita o crash-loop do modo isolated, que é o default
   do `script/dev.ts` via `OPENCODE_DESKTOP_ISOLATED_SERVER ??= "1"`: o
   `Service.ensure` mata/re-spawna quando o probe `/api/info` dá 3 timeouts de
   2 s e um serviço dev frio não responde a tempo — loop de SIGTERM + disputa
   pela porta). De `packages/cli`:

   ```bash
   XDG_STATE_HOME=/tmp/opencode/devsvc OPENCODE_CHANNEL=local OPENCODE_VERSION=2.0.0-local-debug \
     bun run --define=OPENCODE_VERSION=process.env.OPENCODE_VERSION src/index.ts serve \
     --service --hostname 127.0.0.1 --port 3084
   ```

   - O `XDG_STATE_HOME` customizado isola o registro
     (`/tmp/opencode/devsvc/opencode/service-local.json`).
   - **Nunca sobrescrever** `~/.local/state/opencode/service.json` — é o
     registro do serviço real do usuário.

3. **Desktop em modo reuse** (adota o serviço sem spawn; `version=undefined`,
   sem gate). De `packages/desktop`:

   ```bash
   OPENCODE_DESKTOP_REUSE_SERVER=1 \
   OPENCODE_DESKTOP_REUSE_SERVICE_FILE=/tmp/opencode/devsvc/opencode/service-local.json \
   OPENCODE_VERSION=2.0.0-local-debug NO_SANDBOX=1 \
   OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT=9222 \
   xvfb-run -a --server-args="-screen 0 1600x1000x24" \
     bun run dev -- -- -- --disable-gpu --disable-dev-shm-usage
   ```

   - Flags do Electron só passam por **três `--`** (`bun run dev -- -- --
     <flags>`); `ELECTRON_CLI_ARGS` não funciona (o cac@7.0.0 sobrescreve a
     env var com `[]`).
   - `NO_SANDBOX=1` é o gancho do electron-vite para injetar `--no-sandbox`
     (passar `--no-sandbox` como argv falha com CACError).
   - `--disable-dev-shm-usage` é obrigatório dentro de sandbox: o `/dev/shm`
     do Docker tem 64 MB e o renderer do Electron crasha (exitCode 5) ao montar
     os side panels dos plugins sem ele.
   - No background do harness, use `setsid` para detachar.
   - Builds dev abrem CDP em `127.0.0.1:9222` por padrão (`curl --noproxy '*'`
     nos endpoints; o `pageId` muda a cada relançamento/reload).

4. **Validação dos painéis**:

   - O painel abre pela **command palette** (`Ctrl+K` → ex. "Open Statistics")
     ou pelo botão **"+"** (`Add tab`) da side region; ele **não** aparece no
     menu "More options" da sessão.
   - Comandos de painel exigem sessão real (`ctx.sessions.current()`); a rota
     de draft (`/new-session?draftId=...`) é no-op.
   - Conferir conexão em Settings › Server e plugins em Settings › Extensions ›
     Plugins (troque o dropdown do servidor se preciso).
   - Probe do serviço:
     `curl --noproxy '*' -u 'opencode:<senha do registro>' http://127.0.0.1:3084/api/plugin`.
   - Se a GUI do plugin não aparecer na palette, recarregue a página uma vez
     (o fetch inicial do renderer pode racear com o host de plugins do main).
   - Teclas sintéticas via CDP não disparam o keymap do app: para exercitar um
     keybind, use a palette ou eventos de teclado reais.

5. **Teardown**: mate o desktop e o serviço dev (pids explícitos); nunca toque
   no serviço real do usuário.

#### Quando vale a pena abrir o desktop (e quando não)

O desktop com devtools é ferramenta de **aceitação e de comportamento
temporal**, não de verificação de lógica. A régua: se a evidência que falta é
"a tela se comporta", abra o desktop; se é "a função está certa", fique em
`bun test` + typecheck, que provam mais rápido e mais barato.

Vale a pena quando:

- o comportamento é **temporal ou ao vivo** — streaming, gauge caindo a zero
  no idle, histórico do gráfico atravessando turnos: o teste unitário prova a
  função pura, não a amostragem ao vivo;
- a mudança toca a **integração plugin ↔ shell do app** — registro de
  Panel/Command/MenuItem, command palette, side region, slots e pills;
- a mudança é **visível** e o protocolo da branch exige validação in-app;
- você está **reproduzindo um bug visual** antes de consertá-lo — reproduzir
  primeiro evita consertar o lado errado.

Não vale a pena quando:

- a lógica já é coberta por teste (`bun test`, typecheck);
- é refactor sem mudança de comportamento;
- é regra mecânica — i18n PT/EN, lint e typecheck cobrem;
- o custo de setup domina: serviço isolado + xvfb + flags via triplas `--` +
  as armadilhas de CDP do item 4 custam mais que o próprio fix.

Regra de bolso: fix pequeno de lógica pura (<50 linhas) → desktop opcional;
mudou registro, GUI ou temporização visível → desktop obrigatório, com
screenshot como evidência — e registre o passo a passo se descobriu um gotcha
novo (foi assim que esta seção nasceu).

## Adicionando um componente

1. Tool: crie `tools/<nome>.ts` exportando `tool({...})` (SDK antigo
   `@opencode-ai/plugin`; export nomeado vira `<nome>_<export>`) — ou, para
   ferramentas com namespace, um plugin `plugins/<ns>/` com `Plugin.define`
   (SDK novo `@opencode/plugin`) e `options: { namespace: "<ns>" }` por tool
   (fica `tools.<ns>.*` no Code Mode e `<ns>_<tool>` em sessões regulares).
   Rode `npm run typecheck`.
2. Skill: crie `skills/<id>/SKILL.md` com frontmatter `name`/`description`.
3. `./setup.sh` já linka tudo que estiver nessas pastas.
