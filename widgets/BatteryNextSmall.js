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

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark" | "pure-clear"
  // Calendars: uses the picker saved by TodayWeatherCalendar (run it in the
  // Scriptable app), or widget parameter "cal:A,B" / "hide:A,B".
  tapUrl: "calshow://",
  refreshMinutes: 10,
};

const fm = FileManager.local();

// Widget parameter extras (survive self-update):
//   glass:dark|clear|pure   preview:rectangular|circular|inline (in-app test)
const PARAM_RAW = String(args.widgetParameter || "");
const PARAM_PREVIEW = (() => {
  const m = PARAM_RAW.match(/preview\s*[:=]\s*(rectangular|circular|inline)/i);
  return m ? "accessory" + m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : null;
})();
(() => {
  const m = PARAM_RAW.match(/glass\s*[:=]\s*(dark|clear|pure)/i);
  if (m) CONFIG.glassMode = m[1].toLowerCase() === "dark" ? "frosted-dark" : m[1].toLowerCase() === "pure" ? "pure-clear" : "ios26-clear";
})();
async function presentWidget(widget, family, fallback) {
  if (config.runsInWidget) { Script.setWidget(widget); return; }
  if (family === "accessoryRectangular") await widget.presentAccessoryRectangular();
  else if (family === "accessoryCircular") await widget.presentAccessoryCircular();
  else if (family === "accessoryInline") await widget.presentAccessoryInline();
  else if (fallback === "small") await widget.presentSmall();
  else await widget.presentMedium();
}

const CAL_PREFS_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_calendar_selection.json");
async function resolveCalendars() {
  const all = await Calendar.forEvents();
  const seg = (key) => {
    const m = PARAM_RAW.match(new RegExp("(?:^|[;|])\\s*(?:" + key + ")\\s*[:=]\\s*([^;|]+)", "i"));
    return m ? m[1].split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : null;
  };
  const include = seg("cal(?:endars?)?|include");
  const exclude = seg("hide|exclude");
  if (include) return all.filter((c) => include.includes(String(c.title).toLowerCase()));
  if (exclude) return all.filter((c) => !exclude.includes(String(c.title).toLowerCase()));
  try {
    if (fm.fileExists(CAL_PREFS_PATH)) {
      const prefs = JSON.parse(fm.readString(CAL_PREFS_PATH));
      if (prefs && prefs.mode === "include") {
        const ids = new Set(prefs.identifiers || []);
        const titles = new Set((prefs.titles || []).map((t) => t.toLowerCase()));
        return all.filter((c) => ids.has(c.identifier) || titles.has(String(c.title).toLowerCase()));
      }
    }
  } catch (_) {}
  return all;
}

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
    textSecondary: new Color("#FFFFFF", 0.82),
    textMuted: new Color("#FFFFFF", 0.62),
    pillFill: new Color("#FFFFFF", 0.16),
    pillBorder: new Color("#FFFFFF", 0.36),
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
            new Color("#FFFFFF", 0.28),
            new Color("#E6ECF4", 0.18),
            new Color("#CFD7E3", 0.22),
            new Color("#FFFFFF", 0.25),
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
    const calendars = await resolveCalendars();
    if (calendars.length === 0) return null; // user selected no calendars
    const events = await CalendarEvent.between(now, end, calendars);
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

function drawBatteryCircularGauge(batPct, isCharging) {
  const dc = new DrawContext();
  dc.size = new Size(64, 64);
  dc.opaque = false;
  dc.respectScreenScale = true;

  const cx = 32;
  const cy = 32;
  const r = 26;
  const startRad = 1.25 * Math.PI;
  const endRad = -0.25 * Math.PI;
  const curRad = startRad + (endRad - startRad) * Math.max(0.03, Math.min(1, batPct / 100));

  const strokeArc = (s, e) => {
    for (let i = 0; i < 40; i++) {
      const a1 = s + (e - s) * (i / 40);
      const a2 = s + (e - s) * ((i + 1) / 40);
      const p = new Path();
      p.move(new Point(cx + r * Math.cos(a1), cy - r * Math.sin(a1)));
      p.addLine(new Point(cx + r * Math.cos(a2), cy - r * Math.sin(a2)));
      dc.addPath(p);
      dc.strokePath();
    }
  };

  dc.setStrokeColor(new Color("#FFFFFF", 0.24));
  dc.setLineWidth(3.2);
  strokeArc(startRad, endRad);

  dc.setStrokeColor(new Color("#FFFFFF", 0.94));
  dc.setLineWidth(3.2);
  strokeArc(startRad, curRad);

  dc.setFont(Font.boldSystemFont(14.5));
  dc.setTextColor(new Color("#FFFFFF", 0.98));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(`${batPct}%`, new Rect(8, 22, 48, 18));

  dc.setFont(Font.boldSystemFont(7.5));
  dc.setTextColor(new Color("#FFFFFF", 0.72));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(isCharging ? "CHG" : "BAT", new Rect(10, 44, 44, 10));

  return dc.getImage();
}

function buildLockScreen(kit, batPct, isCharging, nextEvent, now, family) {
  const widget = new ListWidget();
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  if (family === "accessoryInline") {
    kit.addSFSymbol(widget, isCharging ? "battery.100.bolt" : "battery.75", 12, Color.white());
    const evStr = nextEvent ? ` \u2022 ${formatEventShort(nextEvent, now)}` : "";
    widget.addText(` ${batPct}%${evStr}`);
    return widget;
  }

  widget.addAccessoryWidgetBackground = true;

  if (family === "accessoryCircular") {
    widget.setPadding(0, 0, 0, 0);
    widget.addSpacer();
    const row = widget.addStack();
    row.layoutHorizontally();
    row.addSpacer();
    row.addImage(drawBatteryCircularGauge(batPct, isCharging)).imageSize = new Size(68, 68);
    row.addSpacer();
    widget.addSpacer();
    return widget;
  }

  widget.setPadding(8, 11, 8, 11);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  kit.addSFSymbol(top, isCharging ? "bolt.fill" : "battery.75", 10, Color.white());
  top.addSpacer(4);
  top.addText(`BATTERY ${batPct}%`).font = Font.boldSystemFont(9.5);
  top.addSpacer();

  widget.addSpacer();
  const barDc = new DrawContext();
  barDc.size = new Size(150, 5);
  barDc.opaque = false;
  barDc.respectScreenScale = true;
  const bgP = new Path();
  bgP.addRoundedRect(new Rect(0, 0, 150, 5), 2.5, 2.5);
  barDc.addPath(bgP);
  barDc.setFillColor(new Color("#FFFFFF", 0.22));
  barDc.fillPath();
  const fgP = new Path();
  fgP.addRoundedRect(new Rect(0, 0, Math.max(5, Math.round(150 * (batPct / 100))), 5), 2.5, 2.5);
  barDc.addPath(fgP);
  barDc.setFillColor(new Color("#FFFFFF", 0.94));
  barDc.fillPath();
  widget.addImage(barDc.getImage()).imageSize = new Size(150, 5);
  widget.addSpacer();

  const sub = widget.addText(nextEvent ? formatEventShort(nextEvent, now) : "Clear schedule");
  sub.font = Font.mediumSystemFont(9.5);
  sub.textOpacity = 0.85;
  sub.lineLimit = 1;
  return widget;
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

  const family = (!config.runsInWidget && PARAM_PREVIEW) || config.widgetFamily || "small";
  if (family.startsWith("accessory")) {
    return buildLockScreen(kit, batPct, isCharging, nextEvent, now, family);
  }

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
await presentWidget(widget, (!config.runsInWidget && PARAM_PREVIEW) || config.widgetFamily || "small", "small");
Script.complete();
