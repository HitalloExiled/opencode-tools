# opencode-rune & Psychoscript — base de conhecimento

Notas para o agente sobre a tecnologia que hosteia os plugins: o desktop nativo
**Rune** (OpenCode 2.6.x), o engine **rune** e a linguagem **Psychoscript**.
Parking de descobertas **medidas** (não supostas) para sobreviver a compactações
e a máquinas novas. **Portátil de propósito:** nada de caminhos absolutos,
versões instaladas, geometria de display ou porta de serviço — isso varia por
máquina. A receita operacional (subir, dirigir, capturar, gravar) vive na skill
`opencode-desktop` (`.opencode/skills/opencode-desktop/SKILL.md`). Cite o
código-fonte antes de confiar; o estado vivo manda mais que esta nota.

Convenção de shorthand abaixo: `opencode-rune/` = o checkout do código-fonte do
**host** (repo `opencode-rune`); `rune-src/` = o checkout do código-fonte do
**engine** (repo `rune`). Os caminhos de código são relativos a esses checkouts
e valem em qualquer máquina.

## O que é o quê (arquitetura)

- **Rune** = o app desktop **nativo** (Rust ELF) que substitui o Electron a
  partir do OpenCode 2.6.x. Não é Electron. O repo pai traz o wrapper
  `scripts/desktop.sh` para subir/parar o desktop.
- **opencode-rune** = repo de código-fonte do **host**. Crates-chave:
  - `opencode-plugin-runtime` — ponte **JS do plugin GUI → nós `El` do rune**
    (`crates/opencode-plugin-runtime/src/ui_nodes.rs`; `on_hover` ~L219) e
    **tokens→paleta** (`crates/opencode-plugin-runtime/src/theme.rs`:
    `accent-subtle`=selection, `text-interactive`=accent).
  - `opencode-plugin-spec` — `contract.json` que **gera** o `opencode.d.ts`
    (`cargo run -p opencode-plugin-spec -- --write`).
  - Outros: `opencode-ui`, `opencode-runtime`, `opencode-kernel`,
    `session-view`, `terminal`, `browser-pane`, `hex-client`, `rune-drive`…
- **Engine rune** = checkout do código-fonte do engine. Crates-chave: `rune`
  (engine de layout/paint/input), `rune-psychoscript` (compilador),
  `rune-paint`, `rune-motion`, `rune-text`, `rune-taffy`, `rune-render`,
  `rune-present`, `rune-kit`…
- **Psychoscript** = a linguagem de script nova do ecossistema Rune —
  **substituiu o Luau** (changelog `2026-12-03-replace-luau-with-psychoscript`).
  O contrato dos plugins GUI chama os plugins de **"Psychoscript JS plugins"**
  (cabeçalho do `opencode.d.ts`). Ou seja: os `gui/*.js` dos plugins rodam nesse
  runtime e chamam a API `ui.*`.
- **"Port Psychoscript"** (nos planos) = portar os plugins **stats** e **plans**
  do legado (SolidJS `src/gui/*.tsx`, desktop Electron ≤2.5.x, contrato antigo)
  para o desktop Rune 2.6.x via o contrato JS novo. O SolidJS legado continua no
  repo como código **morto** (`src/gui/*`) — mas é a **referência de paridade**
  (ex.: `src/gui/work.scss` = CSS do board legado).

## Contratos e caminhos (relativos aos checkouts)

| Coisa | Caminho |
|---|---|
| Contrato (ambient d.ts) | `plugins/<p>/node_modules/@opencode/plugin/gui-experimental/opencode.d.ts` — **contrato 1.21** |
| Docs oficiais (GUI/`ui.*`) | [Build UI](https://opencode.ai/docs/build/plugins/gui/#build-ui) — documentação do contrato dos plugins GUI |
| Gerador do contrato | `opencode-rune/crates/opencode-plugin-spec/contract.json` |
| Ponte JS→El | `opencode-rune/crates/opencode-plugin-runtime/src/ui_nodes.rs` |
| Tokens→paleta | `opencode-rune/crates/opencode-plugin-runtime/src/theme.rs` |
| Engine (layout/hover) | `rune-src/crates/rune/src/el/…`, `rune-src/crates/rune/src/runtime/…` |

## Semântica do engine — descobertas medidas

### Hover

- **Elementos de controle** (`onPress` / `focusable` / `role`) são **zona morta
  de hover**: nem o próprio `hover` (wash de fill) nem o `hoverGroup` sobre eles
  acendem. Medido por contagem de pixels num card: a linha **plain** com um
  token de `hover` acendeu; o col de controle não; um col **plain** interno acendeu.
- **Elementos plain (não-controle) acendem.** O gatilho de hover tem de ser um
  elemento plain.
- **`hoverGroupColor`** (em `UiTextProps`) é a **única** propriedade de texto
  reativa a hover: aplicada por herança de paint do ancestor hover-group mais
  próximo; **precisa por glifo**, segue quebras de linha, sem re-render.
- Padrão canônico "highlight no texto no hover": col de controle (link/press)
  → col **plain** `{ hoverGroup: true }` → `ui.text(…, { hoverGroupColor })`.
- Fontes: `rune-src/crates/rune/src/runtime/input/hover/{flips.rs,hold.rs,interaction.rs}`
  (`hover_flip`, `fill_candidates`, `hovered_alone_in`), `el/visual.rs`
  (`tracks_hover_paint`), `el/visuals/interaction.rs` (`hover_alone`,
  `hover_fill`), `runtime/hover_tests.rs` (como o alvo `P_HOVER` é atribuído).
- **Tokens de cor inválidos** (ex.: `"warning"` / `"success"` em vez de
  `"status-warning"` / `"status-success"`) fazem o host **descartar o nó em
  silêncio**. Usar só `SemanticToken` válidos (a lista está no `opencode.d.ts`).

### grow / layout (resolvido 2026-12-19)

- No engine, `El::grow(g)` = CSS **`flex: g 1 0`** — "also sets flex-basis to 0
  and allows shrinking, so the element's own content does not size it"
  (`rune-src/crates/rune/src/el/layout/spacing.rs` ~L11-18). O bridge do
  contrato passa `grow`/`minW` **direto** para o `El`
  (`rune-src/crates/rune-psychoscript/src/ui/props/decode.rs` L108-112;
  `scrollX/scrollY` viram `set_scroll_x/set_scroll`, `ui/props.rs` L222-229).
- **`scroll_x` lays o conteúdo pela largura natural (max-content,
  `min-width: 100%` do viewport) e NÃO distribui espaço livre entre os filhos**
  (`rune-src/crates/rune/src/el/scroll.rs` L41-48: "content is laid out at its
  natural width … and never shrinks"). Filhos `grow` dentro de um viewport
  `scrollX` saem **content-sized e desiguais** (medido no board do plans:
  348/396/178/178/99 numa board ~1240 pt). Envolver as colunas numa row plain
  dentro de uma row `scrollX` **também** desiguala (última coluna no
  min-content) — testado e descartado.
- **Uma row plain distribui o espaço livre como CSS flex**: `grow: 1` +
  `minW: 180` → medido **241/241/242/241/242**, gaps 10-11, numa board de
  1247 pt. Paridade com o legado (`.work-col { flex: 1 1 0; min-width: 180px }`
  em `src/gui/work.scss`).
- **Limitação aceita:** abaixo do mínimo as colunas overflow a row plain
  (clip) em vez de scrollar — o contrato 1.21 não expõe leitura de largura de
  layout para tornar o viewport condicional.
- `El::flex_basis` / `El::flex_basis_frac` existem no engine ("call after
  `El::grow` to combine a non-zero basis", ~L89-96) — mas o **contrato JS não
  expõe basis** (`UiLayoutProps` só tem `w/h/minW/minH/maxW/maxH/grow/shrink`,
  ~L646-665). `UiSize` = `number | "full" | \`${number}%\`` (~L355).

### Drag & drop

- `ui.dragItem` / `ui.dropZone` + `group`; o contrato roteia o press para o
  **controle mais interno** → **click-vs-drag num único nó é impossível** (não
  há handle nem desambiguação no contrato 1.15/1.21). Padrão adotado:
  **título = link** (controle, `onPress`→`openItem`), **corpo = superfície de
  drag**.
- O **ghost/indicador nativo de drag do host** landed **depois** do desktop
  2.6.x (ausente nos binários 2.6.x) → o plugin **não desenha** feedback de
  drag; o `label` mantém a pill nativa significativa em desktops mais novos.

### Dialogs (picker sobre overlay)

- `Dialog.Open` de um dialog do plugin **fecha os dialogs irmãos** — o overlay
  sai quando um picker abre. Padrão dos pickers (plans, contrato 1.21):
  guardar `overlayWasOpen = Dialog.IsOpen("overlay")` antes de abrir e
  restaurar o overlay via `onDialogClosed` no fechar.
- **Ordem medida (2026-12-31, desktop 2.6.7): land first, dismiss second.**
  Quando a confirmação do picker abre uma aba de sessão (`Tabs.Open` +
  `closeOverlay`, que limpa `overlayWasOpen`), o callback de landing deve
  rodar **antes** do `dismiss()`. Com o dismiss primeiro, o `onDialogClosed`
  reabre o overlay **por cima** da aba nova — o restore assenta depois do
  `Dialog.IsOpen` check do `closeOverlay` (abertura do host é assíncrona).
  É a ordem do plan picker (`planWorkItem` → `onPlanned` → `dismiss`); o
  move picker nasceu com a ordem inversa e foi corrigido em `confirmMove`
  (validado com screenshot: aba da sessão criada aparece, overlay não volta).

## Desktop (Rune 2.6.x) — gotchas gerais

O recipe operacional (subir o desktop, display, `scrot`/`xdotool`, medição de
pixels, vídeo `ffmpeg`) está na skill **`opencode-desktop`**. Aqui ficam os
gotchas que valem em qualquer máquina:

- App Rust ELF nativo (não Electron).
- **Dialog de trust reaparece a cada edit de plugin** (o hash de trust cobre o
  conjunto de arquivos do plugin; vive na tabela `plugin_trust` do banco local
  do OpenCode). Dispensa confiável = **Tab → Return** (o dialog autofoca
  "Not now"; Tab cai em "Enable" e o Return habilita). `policies plugin.use
  allow` **não** suprime o dialog. `--plugin-dir` só existe **≥2.6.4**; o tier
  dev **quebra o foco de ponteiro globalmente** — não usar.
- **`gui/*.js` hot-reload** para o desktop em execução (sem rebuild, contrato
  1.21). A metade **server** também recarrega pelo watcher (medido 2026-12-31:
  tool novo no catálogo do serviço sem restart manual, pid inalterado; o log
  registra `"loading plugin"` na mudança de arquivo — um `gui:build` dispara
  o reload que leva o server junto). Restart manual raramente é necessário;
  confirmar pelo catálogo/log antes de reiniciar (restart derruba sessões
  ativas). `gui/*.js` **não é typechecked** — validar com `node --check`.
- **Venenos de pointer-focus:** `row`+fill como filho direto de um col com fill
  mata o pointer-focus; wrap `view.Memo` também; o tier dev mata global.
- Painéis abrem do **command palette (`Ctrl+K`)** ou do **"+"** da região lateral;
  comandos de plugin também bindam teclas; comandos de painel precisam de uma
  **sessão real** (`ctx.sessions.current()`) — a rota draft é no-op.
- Evidência: UI estática → screenshot; **UI animada → vídeo** (a skill traz o
  comando e a análise de frame-diff).

## Referência rápida do contrato (1.21)

- `UiTextProps.hoverGroupColor` / `revealOnHover` (~L1437).
- `UiBoxProps.hoverGroup` / `hoverGroupColor` / `revealOnHover` (~L958-963).
- `UiRichSegment.underline` (~L756).
- `UiSize` (~L355); `UiLayoutProps` `grow/minW/maxW/shrink` (~L646-665).
- `SemanticToken`: válidos os `status-*`; bare `warning`/`success` **inválidos**
  (nó descartado).
- Descrições de ferramenta ≤ **110 chars** (o catálogo Code Mode trunca ~119).