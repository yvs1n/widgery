// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: battery-three-quarters;

/**
 * BatteryNextSmall.js — Widgery Small System + Next Event Widget
 * Fixes applied:
 *  - Bottom pill now uses clean single-line "Title • HH:mm" instead of verbose
 *    "Introductio...11 hr, 17..." relative wrapping that truncated both title and time
 *  - Uses Unicode escape \u2022 and WidgeryKit.js remote styling
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  kitCacheHours: 12,
  autoUpdateScript: true,

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark"
  tapUrl: "calshow://",
  refreshMinutes: 10,
};

const fm = FileManager.local();

async function loadKit() {
  const kitPath = fm.joinPath(fm.documentsDirectory(), "WidgeryKit.js");
  let needsFetch = !config.runsInWidget || !fm.fileExists(kitPath);
  if (!needsFetch) {
    try {
      const mod = fm.modificationDate(kitPath);
      if (!mod || Date.now() - mod.getTime() > CONFIG.kitCacheHours * 3600 * 1000) needsFetch = true;
    } catch (_) { needsFetch = true; }
  }
  if (needsFetch) {
    for (const url of [CONFIG.kitUrl, CONFIG.fallbackKitUrl]) {
      try {
        const req = new Request(url);
        req.timeoutInterval = 4;
        const code = await req.loadString();
        if (code && code.includes("module.exports")) { fm.writeString(kitPath, code); break; }
      } catch (_) {}
    }
  }
  if (fm.fileExists(kitPath)) {
    try {
      const kit = importModule("WidgeryKit");
      const theme = await kit.loadTheme(CONFIG.kitCacheHours);
      return { kit, theme };
    } catch (_) {}
  }
  const fallbackTheme = {
    textPrimary: new Color("#FFFFFF", 0.98),
    textSecondary: new Color("#FFFFFF", 0.78),
    textMuted: new Color("#FFFFFF", 0.56),
    pillFill: new Color("#0F1218", 0.28),
    pillBorder: new Color("#FFFFFF", 0.28),
  };
  return {
    theme: fallbackTheme,
    kit: {
      applyGlassBackground(w, mode) {
        if (mode === "pure-clear") { w.backgroundColor = Color.clear(); return; }
        const g = new LinearGradient();
        if (mode === "frosted-dark") {
          g.locations = [0, 0.55, 1];
          g.colors = [new Color("#141518", 0.92), new Color("#1C1E22", 0.88), new Color("#2A2D34", 0.85)];
        } else {
          g.locations = [0, 0.36, 0.72, 1];
          g.colors = [
            new Color("#333844", 0.34),
            new Color("#161920", 0.26),
            new Color("#0F1218", 0.34),
            new Color("#282D37", 0.30),
          ];
        }
        g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1);
        w.backgroundGradient = g;
      },
      addSFSymbol(stack, name, size, color) {
        const sym = SFSymbol.named(name) || SFSymbol.named("circle");
        sym.applyFont(Font.mediumSystemFont(size));
        const img = stack.addImage(sym.image);
        img.imageSize = new Size(size, size);
        img.tintColor = color;
        return img;
      },
      addGlassPill(p, t, opts = {}) {
        const s = p.addStack();
        s.layoutHorizontally();
        s.centerAlignContent();
        const pad = opts.padding || [5, 8, 5, 8];
        s.setPadding(pad[0], pad[1], pad[2], pad[3]);
        s.cornerRadius = opts.radius ?? 8;
        s.backgroundColor = t.pillFill;
        s.borderWidth = 0.75;
        s.borderColor = t.pillBorder;
        return s;
      },
      drawSquareGrid(cols, rows, cell, gap, r, colorAt) {
        const w = cols * cell + (cols - 1) * gap;
        const h = rows * cell + (rows - 1) * gap;
        const dc = new DrawContext();
        dc.size = new Size(w, h);
        dc.opaque = false;
        dc.respectScreenScale = true;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const fill = colorAt(row * cols + col, row, col);
            if (!fill) continue;
            const path = new Path();
            path.addRoundedRect(new Rect(col * (cell + gap), row * (cell + gap), cell, cell), r, r);
            dc.addPath(path);
            dc.setFillColor(fill);
            dc.fillPath();
          }
        }
        return { image: dc.getImage(), size: new Size(w, h) };
      },
    },
  };
}

async function getNextEvent() {
  try {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3, 23, 59, 59);
    const events = await CalendarEvent.between(now, end);
    const seen = new Set();
    const upcoming = [];
    for (const e of events) {
      if (e.isAllDay || e.startDate <= now) continue;
      const key = `${(e.title || "").trim().toLowerCase()}|${e.startDate.getTime()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      upcoming.push(e);
    }
    upcoming.sort((a, b) => a.startDate - b.startDate);
    return upcoming[0] || null;
  } catch (_) {
    return null;
  }
}

function formatEventShort(ev, now) {
  const dfTime = new DateFormatter();
  dfTime.dateFormat = "HH:mm";
  const timeStr = dfTime.string(ev.startDate);
  const isToday = ev.startDate.toDateString() === now.toDateString();
  const dfDay = new DateFormatter();
  dfDay.dateFormat = "EEE";
  const when = isToday ? timeStr : `${dfDay.string(ev.startDate)} ${timeStr}`;
  const rawTitle = (ev.title || "Event").trim();
  const shortTitle = rawTitle.length > 13 ? rawTitle.slice(0, 12).trimEnd() + "\u2026" : rawTitle;
  return `${shortTitle} \u2022 ${when}`;
}

async function buildWidget() {
  const { kit, theme } = await loadKit();
  if (CONFIG.autoUpdateScript && kit.maybeSelfUpdate) {
    await kit.maybeSelfUpdate("BatteryNextSmall.js", CONFIG.kitCacheHours);
  }
  const now = new Date();
  const batPct = Math.round(Device.batteryLevel() * 100);
  const isCharging = Device.isCharging();
  const isFull = Device.isFullyCharged();
  const dayPct = Math.round(((now.getHours() * 60 + now.getMinutes()) / 1440) * 100);
  const nextEvent = await getNextEvent();

  const widget = new ListWidget();
  kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
  widget.setPadding(12, 12, 12, 12);
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  const top = widget.addStack();
  top.layoutHorizontally();
  top.topAlignContent();

  const numCol = top.addStack();
  numCol.layoutVertically();
  const numRow = numCol.addStack();
  numRow.layoutHorizontally();
  numRow.bottomAlignContent();
  const mainPct = numRow.addText(`${batPct}`);
  mainPct.font = Font.boldSystemFont(22);
  mainPct.textColor = theme.textPrimary;
  const denom = numRow.addText("%");
  denom.font = Font.mediumSystemFont(13);
  denom.textColor = theme.textMuted;

  const stateLbl = numCol.addText(isFull ? "Charged" : isCharging ? "Charging" : "Battery");
  stateLbl.font = Font.mediumSystemFont(9.5);
  stateLbl.textColor = theme.textSecondary;

  top.addSpacer();

  const df = new DateFormatter();
  df.dateFormat = "EEE d";
  const pill = kit.addGlassPill(top, theme, { padding: [4, 7, 4, 7], radius: 8 });
  if (isCharging) {
    kit.addSFSymbol(pill, "bolt.fill", 9, theme.textPrimary);
    pill.addSpacer(3);
  }
  const dTxt = pill.addText(df.string(now).toUpperCase());
  dTxt.font = Font.semiboldSystemFont(9);
  dTxt.textColor = theme.textPrimary;

  widget.addSpacer(10);

  const labels = widget.addStack();
  labels.layoutHorizontally();
  const lLeft = labels.addText("POWER");
  lLeft.font = Font.semiboldSystemFont(8);
  lLeft.textColor = theme.textMuted;
  labels.addSpacer();
  const lRight = labels.addText(`DAY ${dayPct}%`);
  lRight.font = Font.semiboldSystemFont(8);
  lRight.textColor = theme.textMuted;

  widget.addSpacer(4);

  const filledBat = Math.round((batPct / 100) * 10);
  const filledDay = Math.round((dayPct / 100) * 10);
  const grid = kit.drawSquareGrid(10, 2, 9.5, 3.2, 2.5, (_, r, c) => {
    if (r === 0) return c < filledBat ? new Color("#FFFFFF", 0.94) : new Color("#FFFFFF", 0.13);
    return c < filledDay ? new Color("#FFFFFF", 0.45) : new Color("#FFFFFF", 0.13);
  });
  const gRow = widget.addStack();
  gRow.layoutHorizontally();
  gRow.addSpacer();
  gRow.addImage(grid.image).imageSize = grid.size;
  gRow.addSpacer();

  widget.addSpacer(10);

  const bottom = kit.addGlassPill(widget, theme, { padding: [5, 8, 5, 8], radius: 9 });
  bottom.addSpacer();
  const footerLabel = nextEvent ? formatEventShort(nextEvent, now) : "Clear schedule";
  const fTxt = bottom.addText(footerLabel);
  fTxt.font = Font.mediumSystemFont(8.5);
  fTxt.textColor = nextEvent ? theme.textPrimary : theme.textSecondary;
  fTxt.centerAlignText();
  fTxt.lineLimit = 1;
  fTxt.minimumScaleFactor = 0.72;
  bottom.addSpacer();

  return widget;
}

const widget = await buildWidget();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
