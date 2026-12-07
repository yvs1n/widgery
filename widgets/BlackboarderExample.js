// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: graduation-cap;

/**
 * BlackboarderExample.js — Template for matching custom academic/LMS widgets
 * Demonstrates how to consume WidgeryKit.js so any new widget automatically
 * inherits the exact Widgery monochrome Liquid Glass styling.
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  kitCacheHours: 12,
  glassMode: "ios26-clear",
  studentId: "U26102585",
  refreshMinutes: 30,
};

async function loadKit() {
  const fm = FileManager.local();
  const kitPath = fm.joinPath(fm.documentsDirectory(), "WidgeryKit.js");
  if (!config.runsInWidget || !fm.fileExists(kitPath)) {
    for (const url of [CONFIG.kitUrl, CONFIG.fallbackKitUrl]) {
      try {
        const req = new Request(url);
        req.timeoutInterval = 4;
        const code = await req.loadString();
        if (code && code.includes("module.exports")) { fm.writeString(kitPath, code); break; }
      } catch (_) {}
    }
  }
  const kit = importModule("WidgeryKit");
  const theme = await kit.loadTheme(CONFIG.kitCacheHours);
  return { kit, theme };
}

// Replace this with your live Blackboard / Canvas fetch
const sampleItems = [
  { title: "Final Exam", meta: "English \u2022 A8-TH005", date: "Wed, Dec 9", time: "8:30 AM", urgent: true },
  { title: "Final Exam", meta: "Calculus 1 \u2022 A8-007", date: "Thu, Dec 10", time: "1:30 PM", urgent: true },
  { title: "Final Exam", meta: "Intro to Comp \u2022 A10-006", date: "Sun, Dec 13", time: "11:00 AM", urgent: false },
];

const { kit, theme } = await loadKit();
const widget = new ListWidget();
kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
widget.setPadding(13, 14, 13, 14);
widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

const head = widget.addStack();
head.layoutHorizontally();
head.centerAlignContent();
const hTxt = head.addText(`BLACKBOARDER \u2022 ${CONFIG.studentId}`);
hTxt.font = Font.semiboldSystemFont(9.5);
hTxt.textColor = theme.textSecondary;
head.addSpacer();
const badge = kit.addGlassPill(head, theme, { padding: [3, 8, 3, 8], radius: 7 });
const bTxt = badge.addText(`${sampleItems.length} Exams`);
bTxt.font = Font.semiboldSystemFont(9);
bTxt.textColor = theme.textPrimary;

widget.addSpacer(8);

sampleItems.forEach((item, idx) => {
  const row = widget.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  row.setPadding(4, 0, 4, 0);

  const bar = row.addStack();
  bar.size = new Size(2.5, 22);
  bar.cornerRadius = 1.25;
  bar.backgroundColor = item.urgent ? theme.accentBarActive : theme.accentBarIdle;

  row.addSpacer(8);

  const left = row.addStack();
  left.layoutVertically();
  const t = left.addText(item.title);
  t.font = Font.semiboldSystemFont(11);
  t.textColor = theme.textPrimary;
  const m = left.addText(item.meta);
  m.font = Font.regularSystemFont(9.5);
  m.textColor = theme.textSecondary;

  row.addSpacer();

  const right = row.addStack();
  right.layoutVertically();
  const d = right.addText(item.date);
  d.font = Font.semiboldSystemFont(10);
  d.textColor = theme.textPrimary;
  d.rightAlignText();
  const tm = right.addText(item.time);
  tm.font = Font.regularMonospacedSystemFont(9);
  tm.textColor = theme.textSecondary;
  tm.rightAlignText();

  if (idx < sampleItems.length - 1) kit.addHairlineHorizontal(widget, 300, theme);
});

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
