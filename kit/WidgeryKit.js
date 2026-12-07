// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: layer-group;

/**
 * WidgeryKit.js — Hosted Liquid Glass Design System for Scriptable
 * Version: 1.2.0
 * Repo: https://github.com/yvs1n/widgery
 *
 * Provides shared tokens, glass backgrounds, hairline dividers, SF Symbol helpers,
 * rounded-square activity/progress grids, and linear progress tracks.
 * Update this file once on Cloudflare Pages / GitHub to update all widgets.
 */

const SPEC_URL = "https://widgery.pages.dev/spec/design-system.json";
const FALLBACK_SPEC_URL = "https://raw.githubusercontent.com/yvs1n/widgery/main/spec/design-system.json";
const WIDGET_BASE_URL = "https://widgery.pages.dev/widgets/";
const FALLBACK_WIDGET_BASE_URL = "https://raw.githubusercontent.com/yvs1n/widgery/main/widgets/";

const DEFAULT_TOKENS = {
  colors: {
    textPrimary: { hex: "#FFFFFF", alpha: 0.98 },
    textSecondary: { hex: "#FFFFFF", alpha: 0.82 },
    textMuted: { hex: "#FFFFFF", alpha: 0.62 },
    pillFill: { hex: "#FFFFFF", alpha: 0.16 },
    pillFillStrong: { hex: "#FFFFFF", alpha: 0.26 },
    pillBorder: { hex: "#FFFFFF", alpha: 0.36 },
    cardActiveFill: { hex: "#FFFFFF", alpha: 0.20 },
    cardActiveBorder: { hex: "#FFFFFF", alpha: 0.40 },
    hairline: { hex: "#FFFFFF", alpha: 0.22 },
    accentBarActive: { hex: "#FFFFFF", alpha: 0.98 },
    accentBarIdle: { hex: "#FFFFFF", alpha: 0.54 },
    trackBg: { hex: "#FFFFFF", alpha: 0.22 },
    trackFill: { hex: "#FFFFFF", alpha: 0.96 },
    heatLevels: [
      { hex: "#FFFFFF", alpha: 0.16 },
      { hex: "#FFFFFF", alpha: 0.34 },
      { hex: "#FFFFFF", alpha: 0.56 },
      { hex: "#FFFFFF", alpha: 0.78 },
      { hex: "#FFFFFF", alpha: 0.98 },
    ],
  },
  clearFrostGradient: {
    locations: [0, 0.36, 0.72, 1],
    colors: [
      { hex: "#FFFFFF", alpha: 0.28 },
      { hex: "#E6ECF4", alpha: 0.18 },
      { hex: "#CFD7E3", alpha: 0.22 },
      { hex: "#FFFFFF", alpha: 0.25 },
    ],
  },
  frostedDarkGradient: {
    locations: [0, 0.55, 1],
    colors: [
      { hex: "#141518", alpha: 0.92 },
      { hex: "#1C1E22", alpha: 0.88 },
      { hex: "#2A2D34", alpha: 0.85 },
    ],
  },
};

function toColor(token) {
  return new Color(token.hex, token.alpha);
}

function buildTheme(tokens) {
  const c = (tokens && tokens.colors) || DEFAULT_TOKENS.colors;
  return {
    textPrimary: toColor(c.textPrimary),
    textSecondary: toColor(c.textSecondary),
    textMuted: toColor(c.textMuted),
    pillFill: toColor(c.pillFill),
    pillFillStrong: toColor(c.pillFillStrong),
    pillBorder: toColor(c.pillBorder),
    cardActiveFill: toColor(c.cardActiveFill),
    cardActiveBorder: toColor(c.cardActiveBorder),
    hairline: toColor(c.hairline),
    accentBarActive: toColor(c.accentBarActive),
    accentBarIdle: toColor(c.accentBarIdle),
    trackBg: toColor(c.trackBg),
    trackFill: toColor(c.trackFill),
    heatLevels: (c.heatLevels || DEFAULT_TOKENS.colors.heatLevels).map(toColor),
    clearFrostGradient: (tokens && tokens.clearFrostGradient) || DEFAULT_TOKENS.clearFrostGradient,
    gradient: (tokens && tokens.frostedDarkGradient) || DEFAULT_TOKENS.frostedDarkGradient,
  };
}

async function loadTheme(ttlHours = 12) {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), "widgery_design_system.json");
  let spec = null;

  if (fm.fileExists(cachePath)) {
    try {
      const cached = JSON.parse(fm.readString(cachePath));
      const isFresh = cached && cached.tokens && cached._fetchedAt && Date.now() - cached._fetchedAt < ttlHours * 3600 * 1000;
      if (isFresh && config.runsInWidget) {
        return buildTheme(cached.tokens);
      }
      spec = cached;
    } catch (_) {}
  }

  for (const url of [SPEC_URL, FALLBACK_SPEC_URL]) {
    try {
      const req = new Request(url);
      req.timeoutInterval = 4;
      const remote = await req.loadJSON();
      if (remote && remote.tokens) {
        remote._fetchedAt = Date.now();
        fm.writeString(cachePath, JSON.stringify(remote));
        return buildTheme(remote.tokens);
      }
    } catch (_) {}
  }

  return buildTheme(spec && spec.tokens ? spec.tokens : DEFAULT_TOKENS);
}

function applyGlassBackground(widget, glassMode = "ios26-clear", theme = null) {
  const t = theme || buildTheme(DEFAULT_TOKENS);
  if (glassMode === "pure-clear") {
    widget.backgroundColor = Color.clear();
    return;
  }
  const spec = glassMode === "frosted-dark" ? t.gradient : t.clearFrostGradient;
  const grad = new LinearGradient();
  grad.locations = spec.locations;
  grad.colors = spec.colors.map(toColor);
  grad.startPoint = new Point(0, 0);
  grad.endPoint = new Point(1, 1);
  widget.backgroundGradient = grad;
}

function addSFSymbol(stack, name, size, color) {
  let sym = SFSymbol.named(name);
  if (!sym) sym = SFSymbol.named("circle");
  sym.applyFont(Font.mediumSystemFont(size));
  const img = stack.addImage(sym.image);
  img.imageSize = new Size(size, size);
  img.tintColor = color;
  return img;
}

function addHairlineVertical(parent, height, theme) {
  const line = parent.addStack();
  line.size = new Size(1, height);
  line.backgroundColor = theme.hairline;
  return line;
}

function addHairlineHorizontal(parent, width, theme) {
  const line = parent.addStack();
  line.size = new Size(width, 1);
  line.backgroundColor = theme.hairline;
  return line;
}

function addGlassPill(parent, theme, options = {}) {
  const pill = parent.addStack();
  pill.layoutHorizontally();
  pill.centerAlignContent();
  const pad = options.padding || [4, 8, 4, 8];
  pill.setPadding(pad[0], pad[1], pad[2], pad[3]);
  pill.cornerRadius = options.radius ?? 8;
  pill.backgroundColor = options.strong ? theme.pillFillStrong : theme.pillFill;
  pill.borderWidth = 0.75;
  pill.borderColor = theme.pillBorder;
  if (options.size) pill.size = options.size;
  if (options.url) pill.url = options.url;
  return pill;
}

function drawProgressTrack(progress, width, height = 3.5, theme = null) {
  const t = theme || buildTheme(DEFAULT_TOKENS);
  const dc = new DrawContext();
  dc.size = new Size(width, height);
  dc.opaque = false;
  dc.respectScreenScale = true;

  const r = height / 2;
  const bg = new Path();
  bg.addRoundedRect(new Rect(0, 0, width, height), r, r);
  dc.addPath(bg);
  dc.setFillColor(t.trackBg);
  dc.fillPath();

  const clamped = Math.max(0.03, Math.min(1, progress));
  const fg = new Path();
  fg.addRoundedRect(new Rect(0, 0, width * clamped, height), r, r);
  dc.addPath(fg);
  dc.setFillColor(t.trackFill);
  dc.fillPath();

  return dc.getImage();
}

function drawSquareGrid(cols, rows, cell, gap, radius, colorAtIndex) {
  const w = cols * cell + (cols - 1) * gap;
  const h = rows * cell + (rows - 1) * gap;
  const dc = new DrawContext();
  dc.size = new Size(w, h);
  dc.opaque = false;
  dc.respectScreenScale = true;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const fill = colorAtIndex(idx, r, c);
      if (!fill) continue;
      const x = c * (cell + gap);
      const y = r * (cell + gap);
      const path = new Path();
      path.addRoundedRect(new Rect(x, y, cell, cell), radius, radius);
      dc.addPath(path);
      dc.setFillColor(fill);
      dc.fillPath();
    }
  }
  return { image: dc.getImage(), size: new Size(w, h) };
}

async function maybeSelfUpdate(remoteFileName, ttlHours = 12) {
  const localFm = FileManager.local();
  const stampPath = localFm.joinPath(
    localFm.documentsDirectory(),
    `widgery_update_${remoteFileName}.stamp`
  );

  if (config.runsInWidget && localFm.fileExists(stampPath)) {
    try {
      const lastCheck = parseInt(localFm.readString(stampPath), 10);
      if (lastCheck && Date.now() - lastCheck < ttlHours * 3600 * 1000) return false;
    } catch (_) {}
  }

  localFm.writeString(stampPath, String(Date.now()));

  for (const base of [WIDGET_BASE_URL, FALLBACK_WIDGET_BASE_URL]) {
    try {
      const req = new Request(`${base}${remoteFileName}`);
      req.timeoutInterval = 5;
      const remoteCode = await req.loadString();
      if (!remoteCode || !remoteCode.includes("Script.complete()")) continue;

      const scriptTitle = Script.name();
      let fm = FileManager.iCloud();
      let targetPath = fm.joinPath(fm.documentsDirectory(), `${scriptTitle}.js`);
      if (!fm.fileExists(targetPath)) {
        fm = localFm;
        targetPath = fm.joinPath(fm.documentsDirectory(), `${scriptTitle}.js`);
      }
      if (fm.fileExists(targetPath)) {
        const current = fm.readString(targetPath);
        if (current !== remoteCode) {
          fm.writeString(targetPath, remoteCode);
          return true;
        }
      }
      return false;
    } catch (_) {}
  }
  return false;
}

module.exports = {
  SPEC_URL,
  FALLBACK_SPEC_URL,
  DEFAULT_TOKENS,
  buildTheme,
  loadTheme,
  applyGlassBackground,
  addSFSymbol,
  addHairlineVertical,
  addHairlineHorizontal,
  addGlassPill,
  drawProgressTrack,
  drawSquareGrid,
  maybeSelfUpdate,
};
