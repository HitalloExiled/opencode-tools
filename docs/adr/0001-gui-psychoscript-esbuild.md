# 1. GUI dos plugins Psychoscript: fontes em `src/gui/` e bundle esbuild único

- **Status:** Aceito (2026-12-24).
- **Aplica-se a:** o GUI (a *window half*) dos plugins OpenCode V2/Rune que usam
  o contrato Psychoscript (`./gui-experimental`). Primeira aplicação: plugin
  **threads** (`plugins/threads`); o mesmo recipe propaga para `stats`, `notes`,
  `memory` e `plans`.

## Contexto

O GUI de um plugin Psychoscript é registrado por um `gui/plugin.toml`
(manifest + `entry`) e um bundle que o VM do Psychoscript carrega. Duas
mecânicas do runtime estreitaram o design anterior:

1. **O loader compila eager e fail-fast** todo `.ts`/`.js` da pasta do plugin
   (`rune-psychoscript`): um erro derruba o load mesmo de um arquivo nunca
   require-ado. Fontes **dentro** da pasta do psychoscript (`gui/`) ficariam
   presas ao transpiler *erasable-only* do loader — sem `enum`, `namespace`,
   parameter-properties ou decorators.
2. **O `require` sandboxed do VM** resolve só os módulos injetados pelo host
   (`@opencode/plugin`, `@opencode/ui`) e caminhos relativos dentro do plugin;
   `node_modules` não participa do resolve. `opencode-shared` (pacote npm) é
   inalcançável em runtime e **precisa ser bundlado**.

Antes desta decisão as fontes GUI viviam em `gui/`, presas a um IIFE e a um
`require("opencode-shared/...")` + cast escrito à mão (assinatura duplicada do
`d.ts` do shared). A entry já precisava terminar em
`module.exports = defineWindow(...)` — `verify_module_half` lê
`module.exports.__half` direto, sem unwrap de `.default` (um `export default`
na entry quebra o load).

## Decisão

Separar a árvore `src/` e tirar as fontes GUI da pasta do psychoscript:

- **`src/server/`** — código do servidor (store, rpc, events, inject,
  notifications, identity), consumido pelo Bun como TypeScript, **sem build**.
- **`src/gui/`** — fontes TS do GUI, **fora** da pasta do psychoscript; o
  esbuild as compila, logo o constraint erasable-only não as alcança.
- **esbuild é o único compilador do GUI.** `gui:build` bundla
  `src/gui/init.ts` → `gui/dist/init.js` (bundle CJS único). O psychoscript só
  vê `gui/`: o bundle, o `plugin.toml` e os resources.
- **Fontes GUI em ESM** com imports nomeados tipados. A entry mantém a forma
  contratual — termina em `module.exports = defineWindow(...)`.
- **`opencode-shared` via import nomeado tipado** (ex.: `createMultiSelect`),
  inlineado no build, nunca `require`-ado em runtime. Os tipos vêm do `d.ts` do
  shared (fonte única, sem drift).
- **`src/gui/package.json` `{ "type": "commonjs" }`** faz o esbuild classificar
  as fontes como CJS: `module.exports` vira o global real e o warning
  `commonjs-variable-in-esm` na entry desaparece.
- **Resources ficam em `gui/`.** `icons/<nome>.svg` e `locales/<id>.json` são
  carregados por **convenção do disco em runtime** (o app lê o ícone pelo nome,
  o VM lê o catalog de i18n) e **não são importados** por caminho no código —
  são arquivos commitados, não gerados pelo build.

```bash
# gui:build (a partir de plugins/<plugin>/)
rm -rf gui/dist && esbuild src/gui/init.ts --bundle --platform=node \
  --format=cjs --target=es2022 --outfile=gui/dist/init.js \
  --external:@opencode/plugin --external:@opencode/ui --log-level=warning
```

## Typecheck e testes

O split `src/server/` + `src/gui/` define a topologia de typecheck: as duas
metades são checadas em programas TS **separados**, e os testes ficam fora de
qualquer programa de typecheck.

- **Raiz (`tsconfig.json`)** — typecheck só a árvore do **servidor**
  (`plugins/**/*.ts`). `exclude`: `plugins/*/gui/**` (bundles gerados),
  `plugins/*/src/gui/**` (fontes GUI) e `plugins/*/test/**` (testes).
- **`typecheck:gui` de cada plugin** (`src/gui/tsconfig.json`) — typecheck
  `src/gui/*.ts` contra o contrato ambiente do GUI
  (`@opencode/plugin/gui-experimental/opencode.d.ts`, carregado via `files`).
- **Testes** — verificados em runtime pelo `bun test` (o Bun apaga os tipos e
  não faz typecheck). Não entram em nenhum programa de typecheck.

**Por que não há um programa de typecheck para os testes** (medido,
2026-12-24): os arquivos de teste importam as duas metades — alguns `src/gui/*`,
outros `src/server/*` e os `*.ts` da raiz. A metade GUI exige o contrato
ambiente `opencode.d.ts`, que declara um **módulo ambiente para o pacote do
host**:

```ts
declare module "@opencode/plugin" {
  const plugin: PluginLibrary;
  export = plugin;
}
```

Essa declaração **sombria o pacote npm real** `@opencode/plugin`. Num único
programa, o servidor — que faz `import { Plugin } from "@opencode/plugin"`, e o
pacote real exporta `export * as Plugin` — passa a resolver contra a declaração
ambiente (que só tem `export = plugin`): o membro nomeado some (TS2305) e os
parâmetros caem para `any` (TS7006/TS7031). As duas metades são, portanto,
incompatíveis num mesmo programa — vale para um config global e para um
config por plugin (o conflito é dentro de um único plugin). Some-se a isso a
colisão dos `types.d.ts` ambientes quando carregados juntos (`type TFunc`
idêntico em plans/notes/memory → *Duplicate identifier*).

Resultado: servidor → typecheck da raiz; GUI → `typecheck:gui` de cada plugin;
testes → `bun test`. A raiz exclui `test/` para não arrastar as fontes GUI (sem
os tipos ambientes) nem os testes (que puxariam as duas metades para o mesmo
programa).

## Consequências

**Ganhos**

- O constraint erasable-only deixa de alcançar as fontes GUI (enum e sintaxe
  moderna valem; o esbuild compila).
- Dev loop limpo: editar `src/gui/*.ts` **não** dispara reload — só a escrita do
  bundle em `gui/dist/init.js` dispara.
- `opencode-shared` inlineado com fonte única de tipos; o cast escrito à mão morre.
- `gui/` fica limpo: o loader vê só o bundle + manifest + resources.

**Custo / atenção**

- Resources (icons/locales) ficam em `gui/` como arquivos commitados: editá-los
  é editar direto, e o `gui:build` **não** os regenera. O esbuild até possui um
  loader `copy` (`--loader:.svg=copy`), mas ele só atua em arquivos que estão no
  grafo de import/entry — os resources não estão nele, então não há o que
  bundlar nem copyar via esbuild.
- `opencode-shared` precisa ser bundlado (npm inalcançável no VM); após um
  `npm install` no plugin, re-linkar o shared à working tree
  (`ln -s ../../../shared node_modules/opencode-shared`).
- O recipe propaga para os demais plugins GUI (`stats`, `notes`, `memory`,
  `plans`); cada submódulo aplica o mesmo split `src/server` + `src/gui`.

## Referências

- Plugin de referência: [`plugins/threads`](../../plugins/threads) —
  `src/server/`, `src/gui/`, `gui/plugin.toml` e o script `gui:build`; o guia
  operacional está em
  [`plugins/threads/AGENTS.md`](../../plugins/threads/AGENTS.md).
- Contrato visual dos painéis: [`docs/gui-guideline.md`](../gui-guideline.md).