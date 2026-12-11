// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: check-circle;

/**
 * FocusTasksGlass.js — Widgery Small / Medium / Large + Lock Screen Widget
 * Fixes applied:
 *  - "Left" counter now reflects undated active reminders when dueTodayTotal is 0
 *  - Uses Unicode escape \u2022 and WidgeryKit.js remote styling
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  kitCacheHours: 12,
  autoUpdateScript: true,

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark" | "pure-clear"
  // Reminder lists: widget parameter "lists:A,B" / "hide:A,B" wins over this
  // (self-update overwrites CONFIG edits, parameters survive).
  reminderLists: [],
  dailyTargetForFullBright: 5,
  includeUndatedIncompleteInUpNext: true,
  tapUrl: "x-apple-reminderkit://",
  refreshMinutes: 15,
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
    pillFillStrong: new Color("#FFFFFF", 0.26),
    pillBorder: new Color("#FFFFFF", 0.36),
    hairline: new Color("#FFFFFF", 0.22),
    heatLevels: [
      new Color("#FFFFFF", 0.16),
      new Color("#FFFFFF", 0.34),
      new Color("#FFFFFF", 0.56),
      new Color("#FFFFFF", 0.78),
      new Color("#FFFFFF", 0.98),
    ],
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
      addHairlineVertical(p, h, t) { const l = p.addStack(); l.size = new Size(1, h); l.backgroundColor = t.hairline; },
      addHairlineHorizontal(p, w, t) { const l = p.addStack(); l.size = new Size(w, 1); l.backgroundColor = t.hairline; },
      addGlassPill(p, t, opts = {}) {
        const s = p.addStack();
        s.layoutHorizontally();
        s.centerAlignContent();
        const pad = opts.padding || [4, 7, 4, 7];
        s.setPadding(pad[0], pad[1], pad[2], pad[3]);
        s.cornerRadius = opts.radius ?? 8;
        s.backgroundColor = opts.strong ? t.pillFillStrong : t.pillFill;
        s.borderWidth = 0.75;
        s.borderColor = t.pillBorder;
        if (opts.size) s.size = opts.size;
        if (opts.url) s.url = opts.url;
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
            const fill = colorAt(row * cols + col);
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

function dayKey(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function formatTimeShort(date) {
  if (!date) return "";
  const df = new DateFormatter();
  df.dateFormat = "HH:mm";
  return df.string(date);
}

async function loadReminderStats() {
  const now = new Date();
  const todayStr = dayKey(now);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  const seg = (key) => {
    const m = PARAM_RAW.match(new RegExp("(?:^|[;|])\\s*(?:" + key + ")\\s*[:=]\\s*([^;|]+)", "i"));
    return m ? m[1].split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : null;
  };
  const include = seg("lists?|include");
  const exclude = seg("hide|exclude");
  const allLists = await Calendar.forReminders();
  let calendars = allLists;
  let restricted = false;
  if (include) {
    restricted = true;
    calendars = allLists.filter((c) => include.includes(String(c.title).toLowerCase()));
  } else if (exclude) {
    restricted = true;
    calendars = allLists.filter((c) => !exclude.includes(String(c.title).toLowerCase()));
  } else if (CONFIG.reminderLists && CONFIG.reminderLists.length > 0) {
    restricted = true;
    const filterSet = new Set(CONFIG.reminderLists.map((n) => n.toLowerCase()));
    calendars = allLists.filter((c) => filterSet.has(String(c.title).toLowerCase()));
  }

  let allReminders = [];
  try {
    // Restricted + no match = show nothing, never silently show every list.
    allReminders = restricted && calendars.length === 0 ? [] : await Reminder.all(calendars);
  } catch (_) { allReminders = []; }

  const dailyCounts = {};
  let completedToday = 0;
  let dueTodayTotal = 0;
  const upNext = [];

  for (const r of allReminders) {
    if (r.isCompleted && r.completionDate) {
      const k = dayKey(r.completionDate);
      dailyCounts[k] = (dailyCounts[k] || 0) + 1;
      if (k === todayStr) completedToday++;
    }
    const isDueTodayOrOverdue = r.dueDate && r.dueDate <= endOfToday;
    if (isDueTodayOrOverdue) {
      if (!r.isCompleted || (r.completionDate && dayKey(r.completionDate) === todayStr)) dueTodayTotal++;
    }
    if (!r.isCompleted && (isDueTodayOrOverdue || (CONFIG.includeUndatedIncompleteInUpNext && !r.dueDate))) {
      upNext.push(r);
    }
  }

  const remainingCount = Math.max(dueTodayTotal - completedToday, upNext.length);
  const totalToday = Math.max(dueTodayTotal, completedToday + remainingCount);

  upNext.sort((a, b) => {
    if (a.dueDate && b.dueDate) return a.dueDate - b.dueDate;
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return (b.creationDate || 0) - (a.creationDate || 0);
  });

  let streak = 0;
  const cursor = new Date(startOfToday);
  if ((dailyCounts[dayKey(cursor)] || 0) === 0) cursor.setDate(cursor.getDate() - 1);
  while ((dailyCounts[dayKey(cursor)] || 0) > 0 && streak < 365) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  const nextTimed = upNext.find((r) => r.dueDate && r.dueDateIncludesTime && r.dueDate > now);
  let footerText = streak > 0 ? `${streak}-day streak` : "Start streak today";
  if (nextTimed) footerText += ` \u2022 next ${formatTimeShort(nextTimed.dueDate)}`;
  else if (remainingCount === 0 && totalToday > 0) footerText += " \u2022 all done";

  const completedTodayList = allReminders
    .filter((r) => r.isCompleted && r.completionDate && dayKey(r.completionDate) === todayStr)
    .sort((a, b) => b.completionDate - a.completionDate);

  return { now, completedToday, totalToday, remainingCount, streak, footerText, dailyCounts, upNext, completedTodayList };
}

function drawHeatmap(kit, theme, dailyCounts, now, cols, rows, cell, gap, radius) {
  const totalDays = cols * rows;
  const target = Math.max(1, CONFIG.dailyTargetForFullBright);
  return kit.drawSquareGrid(cols, rows, cell, gap, radius, (idx) => {
    const daysAgo = totalDays - 1 - idx;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    const count = dailyCounts[dayKey(d)] || 0;
    let level = 0;
    if (count > 0) {
      const ratio = count / target;
      level = ratio >= 1 ? 4 : ratio >= 0.66 ? 3 : ratio >= 0.33 ? 2 : 1;
    }
    return theme.heatLevels[level];
  });
}

function addRatioText(parent, theme, done, total, fontSize) {
  const row = parent.addStack();
  row.layoutHorizontally();
  row.bottomAlignContent();
  const d = row.addText(`${done}`);
  d.font = Font.boldSystemFont(fontSize);
  d.textColor = theme.textPrimary;
  const s = row.addText(`/${total}`);
  s.font = Font.mediumSystemFont(fontSize);
  s.textColor = theme.textMuted;
}

function buildSmall(kit, theme, widget, stats) {
  widget.setPadding(12, 12, 12, 12);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.topAlignContent();

  const leftM = top.addStack();
  leftM.layoutVertically();
  addRatioText(leftM, theme, stats.completedToday, stats.totalToday, 20);
  const sub = leftM.addText("Done today");
  sub.font = Font.mediumSystemFont(9.5);
  sub.textColor = theme.textSecondary;

  top.addSpacer();

  const addPill = kit.addGlassPill(top, theme, { padding: [4, 7, 4, 7], radius: 8, strong: true, url: CONFIG.tapUrl });
  const plusTxt = addPill.addText("+ Task");
  plusTxt.font = Font.semiboldSystemFont(9);
  plusTxt.textColor = theme.textPrimary;

  widget.addSpacer(9);

  const grid = drawHeatmap(kit, theme, stats.dailyCounts, stats.now, 9, 4, 11, 3.6, 2.5);
  const gRow = widget.addStack();
  gRow.layoutHorizontally();
  gRow.addSpacer();
  gRow.addImage(grid.image).imageSize = grid.size;
  gRow.addSpacer();

  widget.addSpacer(9);

  const pill = kit.addGlassPill(widget, theme, { padding: [5, 8, 5, 8], radius: 9 });
  pill.addSpacer();
  const pTxt = pill.addText(stats.footerText);
  pTxt.font = Font.mediumSystemFont(9);
  pTxt.textColor = theme.textSecondary;
  pTxt.lineLimit = 1;
  pTxt.minimumScaleFactor = 0.72;
  pill.addSpacer();
}

function buildMedium(kit, theme, widget, stats) {
  widget.setPadding(13, 14, 13, 14);
  const root = widget.addStack();
  root.layoutHorizontally();
  root.topAlignContent();

  const left = root.addStack();
  left.layoutVertically();
  left.size = new Size(128, 0);

  const metrics = left.addStack();
  metrics.layoutHorizontally();
  metrics.centerAlignContent();

  const m1 = metrics.addStack();
  m1.layoutVertically();
  addRatioText(m1, theme, stats.completedToday, stats.totalToday, 16);
  const l1 = m1.addText("Done");
  l1.font = Font.mediumSystemFont(9);
  l1.textColor = theme.textSecondary;

  metrics.addSpacer(10);
  kit.addHairlineVertical(metrics, 24, theme);
  metrics.addSpacer(10);

  const m2 = metrics.addStack();
  m2.layoutVertically();
  const remTxt = m2.addText(`${stats.remainingCount}`);
  remTxt.font = Font.boldSystemFont(16);
  remTxt.textColor = theme.textPrimary;
  const l2 = m2.addText("Left");
  l2.font = Font.mediumSystemFont(9);
  l2.textColor = theme.textSecondary;

  left.addSpacer(8);

  const grid = drawHeatmap(kit, theme, stats.dailyCounts, stats.now, 7, 4, 13, 4.5, 3);
  left.addImage(grid.image).imageSize = grid.size;

  left.addSpacer(8);

  const pill = kit.addGlassPill(left, theme, { padding: [4, 7, 4, 7], radius: 8, size: new Size(118, 22) });
  pill.addSpacer();
  const pTxt = pill.addText(stats.footerText);
  pTxt.font = Font.mediumSystemFont(8.5);
  pTxt.textColor = theme.textSecondary;
  pTxt.lineLimit = 1;
  pTxt.minimumScaleFactor = 0.72;
  pill.addSpacer();

  root.addSpacer(10);
  kit.addHairlineVertical(root, 126, theme);
  root.addSpacer(12);

  const right = root.addStack();
  right.layoutVertically();

  const rHead = right.addStack();
  rHead.layoutHorizontally();
  rHead.centerAlignContent();
  const uTxt = rHead.addText("UP NEXT");
  uTxt.font = Font.semiboldSystemFont(9);
  uTxt.textColor = theme.textSecondary;
  rHead.addSpacer();
  const tTxt = rHead.addText("Today");
  tTxt.font = Font.mediumSystemFont(9);
  tTxt.textColor = theme.textMuted;

  right.addSpacer(6);

  const displayRows = [];
  if (stats.completedTodayList.length > 0 && stats.upNext.length > 0) {
    displayRows.push(stats.completedTodayList[0]);
    displayRows.push(...stats.upNext.slice(0, 3));
  } else {
    displayRows.push(...stats.upNext.slice(0, 4));
  }

  if (displayRows.length === 0) {
    right.addSpacer(20);
    const empty = kit.addGlassPill(right, theme, { padding: [7, 9, 7, 9], radius: 9 });
    kit.addSFSymbol(empty, "checkmark.circle", 11, theme.textSecondary);
    empty.addSpacer(6);
    const eTxt = empty.addText("All tasks completed");
    eTxt.font = Font.mediumSystemFont(10);
    eTxt.textColor = theme.textSecondary;
  } else {
    displayRows.forEach((r, idx) => {
      const row = right.addStack();
      row.layoutHorizontally();
      row.centerAlignContent();
      row.setPadding(4.5, 0, 4.5, 0);

      kit.addSFSymbol(row, r.isCompleted ? "checkmark.circle.fill" : "circle", 11.5, r.isCompleted ? theme.textSecondary : theme.textMuted);
      row.addSpacer(7);

      const title = row.addText(r.title || "Untitled");
      title.font = Font.mediumSystemFont(10.5);
      title.textColor = r.isCompleted ? theme.textMuted : theme.textPrimary;
      title.lineLimit = 1;
      title.minimumScaleFactor = 0.78;

      row.addSpacer();

      if (r.dueDate && r.dueDateIncludesTime) {
        const tm = row.addText(formatTimeShort(r.dueDate));
        tm.font = Font.regularMonospacedSystemFont(9);
        tm.textColor = theme.textMuted;
      }

      if (idx < displayRows.length - 1) kit.addHairlineHorizontal(right, 162, theme);
    });
  }
}

function buildLarge(kit, theme, widget, stats) {
  widget.setPadding(16, 16, 16, 16);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const leftM = top.addStack();
  leftM.layoutVertically();
  addRatioText(leftM, theme, stats.completedToday, stats.totalToday, 24);
  const lmSub = leftM.addText("Tasks done");
  lmSub.font = Font.mediumSystemFont(10.5);
  lmSub.textColor = theme.textSecondary;

  top.addSpacer(24);
  kit.addHairlineVertical(top, 36, theme);
  top.addSpacer(24);

  const rightM = top.addStack();
  rightM.layoutVertically();
  const sNum = rightM.addText(`${stats.streak}d`);
  sNum.font = Font.boldSystemFont(24);
  sNum.textColor = theme.textPrimary;
  const sSub = rightM.addText("Current streak");
  sSub.font = Font.mediumSystemFont(10.5);
  sSub.textColor = theme.textSecondary;

  top.addSpacer();
  widget.addSpacer(12);

  const grid = drawHeatmap(kit, theme, stats.dailyCounts, stats.now, 11, 4, 21, 5.5, 4.5);
  const gWrap = widget.addStack();
  gWrap.layoutHorizontally();
  gWrap.addSpacer();
  gWrap.addImage(grid.image).imageSize = grid.size;
  gWrap.addSpacer();

  widget.addSpacer(14);

  const df = new DateFormatter();
  df.dateFormat = "EEE d MMM";
  const secHead = widget.addStack();
  secHead.layoutHorizontally();
  secHead.centerAlignContent();
  const secTitle = secHead.addText(`TODAY \u2022 ${df.string(stats.now).toUpperCase()}`);
  secTitle.font = Font.semiboldSystemFont(9.5);
  secTitle.textColor = theme.textSecondary;
  secHead.addSpacer();
  const leftTxt = secHead.addText(`${stats.remainingCount} left`);
  leftTxt.font = Font.mediumSystemFont(9.5);
  leftTxt.textColor = theme.textMuted;

  widget.addSpacer(6);

  const rows = [];
  if (stats.completedTodayList.length > 0 && stats.upNext.length > 0) {
    rows.push(stats.completedTodayList[0]);
    rows.push(...stats.upNext.slice(0, 4));
  } else {
    rows.push(...stats.upNext.slice(0, 5));
  }

  rows.forEach((r, idx) => {
    const row = widget.addStack();
    row.layoutHorizontally();
    row.centerAlignContent();
    row.setPadding(6, 0, 6, 0);
    kit.addSFSymbol(row, r.isCompleted ? "checkmark.circle.fill" : "circle", 13, r.isCompleted ? theme.textSecondary : theme.textMuted);
    row.addSpacer(8);
    const title = row.addText(r.title || "Untitled");
    title.font = Font.mediumSystemFont(11.5);
    title.textColor = r.isCompleted ? theme.textMuted : theme.textPrimary;
    title.lineLimit = 1;
    title.minimumScaleFactor = 0.8;
    row.addSpacer();
    if (r.calendar && r.calendar.title) {
      const tag = kit.addGlassPill(row, theme, { padding: [2, 6, 2, 6], radius: 6 });
      const tagTxt = tag.addText(r.calendar.title);
      tagTxt.font = Font.mediumSystemFont(8.5);
      tagTxt.textColor = theme.textSecondary;
      row.addSpacer(6);
    }
    if (r.dueDate && r.dueDateIncludesTime) {
      const tm = row.addText(formatTimeShort(r.dueDate));
      tm.font = Font.regularMonospacedSystemFont(10);
      tm.textColor = theme.textMuted;
    }
    if (idx < rows.length - 1) kit.addHairlineHorizontal(widget, 290, theme);
  });

  widget.addSpacer();
  const bottomPill = kit.addGlassPill(widget, theme, { padding: [6, 12, 6, 12], radius: 11 });
  bottomPill.addSpacer();
  const bTxt = bottomPill.addText(stats.footerText);
  bTxt.font = Font.mediumSystemFont(10);
  bTxt.textColor = theme.textSecondary;
  bottomPill.addSpacer();
}

function drawCircularTaskGauge(stats) {
  const dc = new DrawContext();
  dc.size = new Size(64, 64);
  dc.opaque = false;
  dc.respectScreenScale = true;

  const cx = 32;
  const cy = 32;
  const r = 26;
  const startRad = 1.25 * Math.PI;
  const endRad = -0.25 * Math.PI;
  const ratio = stats.totalToday > 0 ? Math.min(1, stats.completedToday / stats.totalToday) : 0;
  const curRad = startRad + (endRad - startRad) * Math.max(0.03, ratio);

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

  if (ratio > 0) {
    dc.setStrokeColor(new Color("#FFFFFF", 0.94));
    dc.setLineWidth(3.2);
    strokeArc(startRad, curRad);
  }

  dc.setFont(Font.boldSystemFont(14));
  dc.setTextColor(new Color("#FFFFFF", 0.98));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(`${stats.completedToday}/${stats.totalToday}`, new Rect(8, 22, 48, 18));

  dc.setFont(Font.boldSystemFont(7.5));
  dc.setTextColor(new Color("#FFFFFF", 0.72));
  dc.setTextAlignedCenter();
  dc.drawTextInRect("TASKS", new Rect(10, 44, 44, 10));

  return dc.getImage();
}

function buildLockScreen(kit, theme, widget, stats, family) {
  if (family === "accessoryInline") {
    kit.addSFSymbol(widget, "checkmark.circle.fill", 12, Color.white());
    const streakStr = stats.streak > 0 ? ` \u2022 ${stats.streak}d streak` : "";
    widget.addText(` ${stats.completedToday}/${stats.totalToday} done${streakStr}`);
    return;
  }
  widget.addAccessoryWidgetBackground = true;
  if (family === "accessoryCircular") {
    widget.setPadding(0, 0, 0, 0);
    widget.addSpacer();
    const row = widget.addStack();
    row.layoutHorizontally();
    row.addSpacer();
    row.addImage(drawCircularTaskGauge(stats)).imageSize = new Size(68, 68);
    row.addSpacer();
    widget.addSpacer();
    return;
  }
  widget.setPadding(8, 11, 8, 11);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  top.addText(`${stats.completedToday}/${stats.totalToday} DONE`).font = Font.boldSystemFont(9.5);
  top.addSpacer();
  const st = top.addText(`${stats.streak}d streak`);
  st.font = Font.mediumSystemFont(9);
  st.textOpacity = 0.75;
  widget.addSpacer();
  const nextTask = stats.upNext[0];
  const row = widget.addText(nextTask ? `Next: ${nextTask.title}` : "All tasks completed");
  row.font = Font.mediumSystemFont(10.5);
  row.lineLimit = 1;
  row.textOpacity = 0.90;
  widget.addSpacer();
  const miniGrid = drawHeatmap(kit, theme, stats.dailyCounts, stats.now, 10, 1, 11.5, 3.5, 2);
  widget.addImage(miniGrid.image).imageSize = miniGrid.size;
}

const { kit, theme } = await loadKit();
if (CONFIG.autoUpdateScript && kit.maybeSelfUpdate) {
  await kit.maybeSelfUpdate("FocusTasksGlass.js", CONFIG.kitCacheHours);
}
const stats = await loadReminderStats();
const widget = new ListWidget();
widget.url = CONFIG.tapUrl;
widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

const family = (!config.runsInWidget && PARAM_PREVIEW) || config.widgetFamily || "medium";
if (family.startsWith("accessory")) {
  buildLockScreen(kit, theme, widget, stats, family);
} else {
  kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
  if (family === "small") buildSmall(kit, theme, widget, stats);
  else if (family === "large") buildLarge(kit, theme, widget, stats);
  else buildMedium(kit, theme, widget, stats);
}

await presentWidget(widget, family, "medium");
Script.complete();
