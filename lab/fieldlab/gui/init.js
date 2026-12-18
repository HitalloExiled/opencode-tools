// Field Lab window half (Psychoscript): isolation harness for the
// ui.field click-to-focus problem. Each variant stacks one layer of the
// composite field (placeholder, label, icon, clearable, grow), then the
// manual composition (V7) and the wrapper-onPress candidate (V8). Every
// variant shows its editor's focus state on screen: Editor.Version() changes
// on focus, so the memo re-renders the status line and the screenshot tells
// which field holds focus — no DevTools needed.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");

module.exports = plugin.defineWindow((ctx) => {
    const { I18n, Layout } = ctx.services;
    const T = (key) => I18n.T(key);

    const eds = [];
    for (let i = 0; i <= 17; i += 1) eds.push(ctx.CreateEditor(""));

    // s6: reactive-bump signal — firing it re-renders the Memo-wrapped
    // variants (V9/V11), mimicking the real panel's version-string Memo.
    const bumpSig = ctx.CreateSignal();

    function statusLine(view, idx) {
        const ed = eds[idx];
        return view.Memo(`st-v${idx}`, ed.Version(), () =>
            ui.text(ed.Focused() ? T("status.focused") : T("status.idle"), { size: 11, color: "text-weak" }),
        );
    }

    function variant(view, idx, labelKey, field) {
        return ui.col({ w: "full", gap: 4, pad: 8, radius: 6, fill: "surface-1", border: "border-weak" }, [
            ui.text(T(labelKey), { size: 12, color: "text-weaker" }),
            field,
            statusLine(view, idx),
        ]);
    }

    function buildBody(view) {
        const ph = T("ph.generic");
        const fields = [
            ui.field({ key: "v0", editor: eds[0] }),
            ui.field({ key: "v1", editor: eds[1], placeholder: ph }),
            ui.field({ key: "v2", editor: eds[2], label: T("label.generic"), placeholder: ph }),
            ui.field({ key: "v3", editor: eds[3], icon: "magnifying-glass", placeholder: ph }),
            ui.field({ key: "v4", editor: eds[4], clearable: true, placeholder: ph }),
            ui.row({ w: "full", gap: 8 }, [ui.field({ key: "v5", editor: eds[5], grow: 1, placeholder: ph })]),
            ui.field({
                key: "v6",
                editor: eds[6],
                label: T("label.search"),
                placeholder: ph,
                icon: "magnifying-glass",
                grow: 1,
                clearable: true,
            }),
            ui.row({ w: "full", gap: 6, align: "center" }, [
                ui.icon("magnifying-glass", { size: 14, color: "text-weak" }),
                ui.field({ key: "v7", editor: eds[7], grow: 1, placeholder: ph }),
                ui.button({
                    key: "v7-clear",
                    text: T("clear"),
                    size: "small",
                    variant: "ghost-muted",
                    onPress: view.Handler(() => eds[7].SetText("")),
                }),
            ]),
            ui.row({ w: "full", gap: 8, onPress: view.Handler(() => eds[8].Focus()) }, [
                ui.field({ key: "v8", editor: eds[8], placeholder: ph }),
            ]),
            // s6 — reactive re-render: the field lives inside a Memo keyed on
            // the bump signal; pressing BUMP re-renders it (like the real
            // panel's version-string Memo on data load) and we then click.
            view.Memo("v9-wrap", `b${bumpSig.Version()}`, () =>
                ui.field({ key: "v9", editor: eds[9], placeholder: ph }),
            ),
            // s6 — virtualList sibling: field above a virtualList in the same
            // stack, mimicking the panel's search-row + notes-list layout.
            ui.col({ w: "full", gap: 6, h: 200 }, [
                ui.field({ key: "v10", editor: eds[10], placeholder: ph }),
                ui.virtualList({
                    key: "v10-list",
                    w: "full",
                    grow: 1,
                    count: 6,
                    estimatedRowHeight: 32,
                    gap: 4,
                    rowKey: (index) => `r${index}`,
                    renderRow: (index) => ui.text(`row ${index}`, { size: 11, color: "text-weak" }),
                }),
            ]),
            // s6 — full replica: bump Memo + virtualList + panel-root props
            // (fill + fixed h), the closest static stand-in for the real panel.
            view.Memo("v11-wrap", `b${bumpSig.Version()}`, () =>
                ui.col({ w: "full", h: 220, fill: "bg-base", pad: 8, gap: 6 }, [
                    ui.row({ w: "full", gap: 8 }, [
                        ui.field({ key: "v11", editor: eds[11], grow: 1, placeholder: ph }),
                    ]),
                    ui.virtualList({
                        key: "v11-list",
                        w: "full",
                        grow: 1,
                        count: 4,
                        estimatedRowHeight: 32,
                        gap: 4,
                        rowKey: (index) => `s${index}`,
                        renderRow: (index) => ui.text(`row ${index}`, { size: 11, color: "text-weak" }),
                    }),
                ]),
            ),
            // s6 — bisection of V11: root props (fill + pad + fixed h) + list,
            // WITHOUT the Memo wrap and WITHOUT the row wrapper.
            ui.col({ w: "full", h: 220, fill: "bg-base", pad: 8, gap: 6 }, [
                ui.field({ key: "v12", editor: eds[12], grow: 1, placeholder: ph }),
                ui.virtualList({
                    key: "v12-list",
                    w: "full",
                    grow: 1,
                    count: 4,
                    estimatedRowHeight: 32,
                    gap: 4,
                    rowKey: (index) => `t${index}`,
                    renderRow: (index) => ui.text(`row ${index}`, { size: 11, color: "text-weak" }),
                }),
            ]),
            // s6 — bisection of V11: row wrapper + root props + list,
            // WITHOUT the Memo wrap.
            ui.col({ w: "full", h: 220, fill: "bg-base", pad: 8, gap: 6 }, [
                ui.row({ w: "full", gap: 8 }, [
                    ui.field({ key: "v13", editor: eds[13], grow: 1, placeholder: ph }),
                ]),
                ui.virtualList({
                    key: "v13-list",
                    w: "full",
                    grow: 1,
                    count: 4,
                    estimatedRowHeight: 32,
                    gap: 4,
                    rowKey: (index) => `u${index}`,
                    renderRow: (index) => ui.text(`row ${index}`, { size: 11, color: "text-weak" }),
                }),
            ]),
            // s6 — bisection: row wrapper + list, col WITHOUT fill/pad.
            ui.col({ w: "full", h: 220, gap: 6 }, [
                ui.row({ w: "full", gap: 8 }, [
                    ui.field({ key: "v14", editor: eds[14], grow: 1, placeholder: ph }),
                ]),
                ui.virtualList({
                    key: "v14-list",
                    w: "full",
                    grow: 1,
                    count: 4,
                    estimatedRowHeight: 32,
                    gap: 4,
                    rowKey: (index) => `w${index}`,
                    renderRow: (index) => ui.text(`row ${index}`, { size: 11, color: "text-weak" }),
                }),
            ]),
            // s6 — bisection: row wrapper inside fill col, NO list sibling.
            ui.col({ w: "full", h: 220, fill: "bg-base" }, [
                ui.row({ w: "full", gap: 8 }, [
                    ui.field({ key: "v15", editor: eds[15], grow: 1, placeholder: ph }),
                ]),
            ]),
            // s6 — candidate fix: fill on the GRANDPARENT col, plain col in
            // between, then the row (visual parity preserved).
            ui.col({ w: "full", h: 220, fill: "bg-base" }, [
                ui.col({ w: "full", gap: 6 }, [
                    ui.row({ w: "full", gap: 8 }, [
                        ui.field({ key: "v16", editor: eds[16], grow: 1, placeholder: ph }),
                    ]),
                    ui.virtualList({
                        key: "v16-list",
                        w: "full",
                        grow: 1,
                        count: 4,
                        estimatedRowHeight: 32,
                        gap: 4,
                        rowKey: (index) => `x${index}`,
                        renderRow: (index) => ui.text(`row ${index}`, { size: 11, color: "text-weak" }),
                    }),
                ]),
            ]),
            // s6 — bisection: row inside fill col with a DIFFERENT fill token.
            ui.col({ w: "full", h: 220, fill: "surface-1" }, [
                ui.row({ w: "full", gap: 8 }, [
                    ui.field({ key: "v17", editor: eds[17], grow: 1, placeholder: ph }),
                ]),
            ]),
        ];
        const children = [
            ui.row({ w: "full", gap: 8, align: "center" }, [
                ui.text(T("panel.hint"), { size: 12, color: "text-weak", grow: 1 }),
                ui.button({
                    key: "bump",
                    text: "BUMP",
                    size: "small",
                    variant: "ghost",
                    onPress: view.Handler(() => bumpSig.Fire()),
                }),
            ]),
        ];
        // s6 diagnostic order: V12/V13 first (wheel scroll does not reach the
        // panel on the sandbox desktop, so they must sit in the viewport).
        // Array order is index == variant number (0-13).
        const order = [16, 17, 14, 15, 12, 13, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        for (const i of order) children.push(variant(view, i, `variant.v${i}`, fields[i]));
        return ui.col({ w: "full", gap: 10, pad: 10, scrollY: true }, children);
    }

    // Open command: the palette route (Ctrl+K) is the reliable opening path on
    // both the sandbox desktop and real hosts, where pointer clicks on host
    // chrome are flaky.
    ctx.AddCommand({
        id: "open",
        title: T("command.open.title"),
        description: T("command.open.description"),
        group: "general",
        section: "general",
        slash: { name: "fieldlab" },
        run: () => {
            Layout.OpenPanel("fieldlab");
        },
    });

    // Titlebar pill: registration-time proof that the window half loaded, and
    // a click route to the panel on hosts where the palette/menus are awkward.
    ctx.AddTitlebarItem({
        id: "lab",
        show: () => ({ label: T("panel.title"), icon: "magnifying-glass" }),
        run: () => {
            Layout.OpenPanel("fieldlab");
        },
    });

    ctx.AddPanel({
        id: "fieldlab",
        title: T("panel.title"),
        description: T("panel.hint"),
        icon: "magnifying-glass",
        tabTitle: () => T("panel.title"),
        render: (view) => buildBody(view),
    });
});