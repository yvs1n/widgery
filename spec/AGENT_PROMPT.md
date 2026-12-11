# Widgery Agent Prompt — Build Matching Liquid Glass Scriptable Widgets

Copy and paste the prompt below to any AI coding assistant, along with what widget you want (e.g. Spotify, Steps, Canvas/Blackboard, Stocks, GitHub commits).

---

```text
Read https://widgery.pages.dev/spec/design-system.json and https://widgery.pages.dev/kit/WidgeryKit.js.
Build a self-bootstrapping Scriptable iOS widget using the exact Widgery monochrome Liquid Glass design system.

Requirements:
1. Remote Kit Bootstrapper: Load `WidgeryKit.js` from local cache (`FileManager.local().documentsDirectory() + "/WidgeryKit.js"`), refreshing from `https://widgery.pages.dev/kit/WidgeryKit.js` (fallback `https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js`) every 12h, with an inline minimal fallback if offline on first run.
2. Glass Mode: Support `glassMode: "ios26-clear"` (default, clear-frost gradient from the spec tokens), `"frosted-dark"`, and `"pure-clear"` (`Color.clear()`) via `kit.applyGlassBackground(widget, CONFIG.glassMode, theme)`.
3. Encoding Safety: NEVER write raw non-ASCII punctuation like `°` or `•` in `.js` literals; always use `\u00B0` and `\u2022`.
4. Layout & Craft Rules:
   - Monochrome palette only (`#FFFFFF` at 0.96 / 0.64 / 0.42 alphas, `rgba(255,255,255,0.10–0.16)` pills, `0.75px` `rgba(255,255,255,0.18)` borders, `1px` `rgba(255,255,255,0.13)` hairline dividers).
   - 2-column Medium layout uses a `1px` vertical hairline divider; rows use `2.5px` left vertical accent bars or SF Symbol circles + right-aligned monospaced tabular times, separated by `1px` horizontal hairlines.
   - Never wrap centered text in nested `addSpacer()` stacks inside narrow fixed-width columns (that causes `...` truncation in Scriptable). Use `text.centerAlignText()`, `text.lineLimit = 1`, and `text.minimumScaleFactor = 0.75` instead.
   - Deduplicate repeating calendar/API rows before slicing.
5. Support `small` / `medium` (as appropriate) AND iOS Lock Screen sizes via `config.widgetFamily`, sized for the real frames: `accessoryInline` = exactly one image + one short text; `accessoryCircular` ≈ 76x76pt with content centred by spacers (gauge images ~68pt, padding 0); `accessoryRectangular` ≈ 172x76pt with ~8/11pt padding, height filled with spacers, hero text 13-17pt, secondary 10-11pt, nothing below 9.5pt. Never pin Lock Screen content to the top with dead space below.
6. Customisation must survive self-update: read options from `args.widgetParameter` (e.g. `cal:A,B`, `hide:A,B`, `glass:dark`, `preview:rectangular`), not only from CONFIG constants the updater overwrites.
7. Cache API responses locally with `FileManager.local()` so offline refreshes never render blank.

Widget to build: [DESCRIBE YOUR WIDGET HERE]
```
