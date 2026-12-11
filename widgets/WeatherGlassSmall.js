// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: cloud-sun;

/**
 * WeatherGlassSmall.js — Widgery Small + Lock Screen Weather Widget
 * Fixes applied:
 *  - Fixed hourly strip "..." truncation by removing narrow fixed 30px widths & nested spacers
 *  - Fixed UTF-8 mojibake using \u00B0 and \u2022 escapes
 *  - Defaults to Sharjah, UAE (useGPS: false)
 *  - Bootstraps shared styling from hosted WidgeryKit.js (with offline cache)
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  kitCacheHours: 12,
  autoUpdateScript: true,

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark"
  temperatureUnit: "celsius",
  useGPS: false,
  fallbackLocation: { latitude: 25.315, longitude: 55.3489, city: "Sharjah" },
  tapUrl: "weather://",
  refreshMinutes: 20,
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
const CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_weather_small_cache.json");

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
    },
  };
}

function wmoInfo(code, isDay) {
  if (code === 0) return { label: "Clear", icon: isDay ? "sun.max.fill" : "moon.stars.fill" };
  if (code <= 2) return { label: "Partly Cloudy", icon: isDay ? "cloud.sun.fill" : "cloud.moon.fill" };
  if (code === 3) return { label: "Overcast", icon: "cloud.fill" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "cloud.fog.fill" };
  if (code >= 51 && code <= 67) return { label: "Drizzle", icon: "cloud.drizzle.fill" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "cloud.snow.fill" };
  if (code >= 80 && code <= 82) return { label: "Rain", icon: "cloud.rain.fill" };
  if (code >= 95) return { label: "Storm", icon: "cloud.bolt.rain.fill" };
  return { label: "Clear", icon: isDay ? "sun.max.fill" : "moon.stars.fill" };
}

async function getLocationSafe() {
  if (!CONFIG.useGPS) return CONFIG.fallbackLocation;
  try {
    Location.setAccuracyToThreeKilometers();
    const loc = await Location.current();
    let city = CONFIG.fallbackLocation.city;
    try {
      const geo = await Location.reverseGeocode(loc.latitude, loc.longitude);
      if (geo && geo.length > 0) city = geo[0].locality || geo[0].administrativeArea || city;
    } catch (_) {}
    return { latitude: loc.latitude, longitude: loc.longitude, city };
  } catch (_) {
    return CONFIG.fallbackLocation;
  }
}

function resolveFromForecast(raw, loc, now) {
  const pad2 = (n) => String(n).padStart(2, "0");
  const dayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const hourStr = `${dayStr}T${pad2(now.getHours())}:00`;

  let curIdx = raw.hourly && raw.hourly.time ? raw.hourly.time.indexOf(hourStr) : -1;
  if (curIdx < 0) curIdx = 0;

  let dayIdx = raw.daily && raw.daily.time ? raw.daily.time.indexOf(dayStr) : -1;
  if (dayIdx < 0) dayIdx = 0;

  const isFreshCurrent = raw.fetchedAt && Date.now() - raw.fetchedAt < 45 * 60 * 1000 && raw.current;
  const hourly = [];
  for (const offset of [3, 6, 9, 12]) {
    const idx = curIdx + offset;
    if (raw.hourly && raw.hourly.time[idx]) {
      const hh = raw.hourly.time[idx].split("T")[1].slice(0, 2);
      hourly.push({
        hour: `${hh}h`,
        temp: Math.round(raw.hourly.temperature_2m[idx]),
        code: raw.hourly.weather_code[idx],
        isDay: raw.hourly.is_day[idx] === 1,
      });
    }
  }

  return {
    temp: Math.round(isFreshCurrent ? raw.current.temperature_2m : raw.hourly.temperature_2m[curIdx]),
    feels: Math.round(isFreshCurrent ? raw.current.apparent_temperature : raw.hourly.apparent_temperature[curIdx]),
    humidity: Math.round(isFreshCurrent ? raw.current.relative_humidity_2m : raw.hourly.relative_humidity_2m[curIdx]),
    code: isFreshCurrent ? raw.current.weather_code : raw.hourly.weather_code[curIdx],
    isDay: (isFreshCurrent ? raw.current.is_day : raw.hourly.is_day[curIdx]) === 1,
    high: Math.round(raw.daily.temperature_2m_max[dayIdx]),
    low: Math.round(raw.daily.temperature_2m_min[dayIdx]),
    city: loc.city,
    hourly,
  };
}

async function fetchWeather(loc) {
  const unitParam = CONFIG.temperatureUnit === "fahrenheit" ? "fahrenheit" : "celsius";
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day` +
    `&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day` +
    `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7` +
    `&temperature_unit=${unitParam}`;
  try {
    const req = new Request(url);
    req.timeoutInterval = 8;
    const json = await req.loadJSON();
    json.fetchedAt = Date.now();
    fm.writeString(CACHE_PATH, JSON.stringify(json));
    return resolveFromForecast(json, loc, new Date());
  } catch (_) {
    if (fm.fileExists(CACHE_PATH)) {
      try {
        const cached = JSON.parse(fm.readString(CACHE_PATH));
        if (cached && cached.hourly && cached.daily) {
          return resolveFromForecast(cached, loc, new Date());
        }
        return cached;
      } catch (_) {}
    }
    return { temp: "--", feels: "--", humidity: "--", code: 0, isDay: true, high: "--", low: "--", city: loc.city, hourly: [] };
  }
}

function buildSmall(kit, theme, wx, info) {
  const widget = new ListWidget();
  kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
  widget.setPadding(12, 12, 12, 12);
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  const top = widget.addStack();
  top.layoutHorizontally();
  top.topAlignContent();

  const tempCol = top.addStack();
  tempCol.layoutVertically();

  const tempRow = tempCol.addStack();
  tempRow.layoutHorizontally();
  tempRow.bottomAlignContent();
  const mainT = tempRow.addText(`${wx.temp}\u00B0`);
  mainT.font = Font.boldSystemFont(21);
  mainT.textColor = theme.textPrimary;
  mainT.lineLimit = 1;

  const feelsT = tempRow.addText(`/${wx.feels}\u00B0`);
  feelsT.font = Font.mediumSystemFont(12.5);
  feelsT.textColor = theme.textMuted;
  feelsT.lineLimit = 1;

  const subT = tempCol.addText(`${info.label} \u2022 ${wx.city}`);
  subT.font = Font.mediumSystemFont(9);
  subT.textColor = theme.textSecondary;
  subT.lineLimit = 1;
  subT.minimumScaleFactor = 0.72;

  top.addSpacer();

  const iconPill = kit.addGlassPill(top, theme, { padding: [5, 7, 5, 7], radius: 8 });
  kit.addSFSymbol(iconPill, info.icon, 12.5, theme.textPrimary);

  widget.addSpacer(10);

  // 4-slot hourly strip — flexible columns, no nested addSpacer wrappers
  const strip = widget.addStack();
  strip.layoutHorizontally();
  strip.centerAlignContent();

  wx.hourly.forEach((h, i) => {
    const col = strip.addStack();
    col.layoutVertically();
    col.centerAlignContent();
    col.size = new Size(0, 44);

    const ht = col.addText(h.hour);
    ht.font = Font.mediumSystemFont(8.5);
    ht.textColor = theme.textMuted;
    ht.centerAlignText();
    ht.lineLimit = 1;
    ht.minimumScaleFactor = 0.75;

    col.addSpacer(4);
    kit.addSFSymbol(col, wmoInfo(h.code, h.isDay).icon, 11, theme.textSecondary);
    col.addSpacer(4);

    const tt = col.addText(`${h.temp}\u00B0`);
    tt.font = Font.semiboldSystemFont(10.5);
    tt.textColor = theme.textPrimary;
    tt.centerAlignText();
    tt.lineLimit = 1;
    tt.minimumScaleFactor = 0.75;

    if (i < wx.hourly.length - 1) strip.addSpacer();
  });

  widget.addSpacer(10);

  const bottom = kit.addGlassPill(widget, theme, { padding: [5, 8, 5, 8], radius: 9 });
  bottom.addSpacer();
  const bTxt = bottom.addText(`H:${wx.high}\u00B0 L:${wx.low}\u00B0 \u2022 ${wx.humidity}% RH`);
  bTxt.font = Font.mediumSystemFont(8.5);
  bTxt.textColor = theme.textSecondary;
  bTxt.centerAlignText();
  bTxt.lineLimit = 1;
  bTxt.minimumScaleFactor = 0.72;
  bottom.addSpacer();

  return widget;
}

function drawWeatherGaugeStroke(dc, cx, cy, r, startRad, endRad, steps) {
  for (let i = 0; i < steps; i++) {
    const a1 = startRad + (endRad - startRad) * (i / steps);
    const a2 = startRad + (endRad - startRad) * ((i + 1) / steps);
    const p = new Path();
    p.move(new Point(cx + r * Math.cos(a1), cy - r * Math.sin(a1)));
    p.addLine(new Point(cx + r * Math.cos(a2), cy - r * Math.sin(a2)));
    dc.addPath(p);
    dc.strokePath();
  }
}

function drawWeatherVectorGlyph(dc, code, isDay, cx, cy) {
  dc.setFillColor(new Color("#FFFFFF", 0.90));
  dc.setStrokeColor(new Color("#FFFFFF", 0.90));
  dc.setLineWidth(1.2);
  if (code <= 1) {
    if (isDay) {
      const sun = new Path();
      sun.addEllipse(new Rect(cx - 2.6, cy - 2.6, 5.2, 5.2));
      dc.addPath(sun);
      dc.fillPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const ray = new Path();
        ray.move(new Point(cx + 3.8 * Math.cos(a), cy + 3.8 * Math.sin(a)));
        ray.addLine(new Point(cx + 5.1 * Math.cos(a), cy + 5.1 * Math.sin(a)));
        dc.addPath(ray);
        dc.strokePath();
      }
    } else {
      dc.setLineWidth(1.5);
      drawWeatherGaugeStroke(dc, cx, cy, 3.8, 0.3 * Math.PI, 1.55 * Math.PI, 14);
    }
    return;
  }
  const cloud = new Path();
  cloud.addRoundedRect(new Rect(cx - 5.2, cy - 1.5, 10.4, 4.8), 2.4, 2.4);
  cloud.addEllipse(new Rect(cx - 3.2, cy - 3.8, 5.2, 5.2));
  dc.addPath(cloud);
  dc.fillPath();
}

function drawCircularWeatherGauge(wx) {
  const dc = new DrawContext();
  dc.size = new Size(64, 64);
  dc.opaque = false;
  dc.respectScreenScale = true;

  const cx = 32;
  const cy = 32;
  const r = 26;
  const startRad = 1.25 * Math.PI;
  const endRad = -0.25 * Math.PI;
  const span = Math.max(1, wx.high - wx.low);
  const ratio = Math.max(0.05, Math.min(0.95, (wx.temp - wx.low) / span));
  const curRad = startRad + (endRad - startRad) * ratio;

  dc.setStrokeColor(new Color("#FFFFFF", 0.24));
  dc.setLineWidth(3.2);
  drawWeatherGaugeStroke(dc, cx, cy, r, startRad, endRad, 44);

  dc.setStrokeColor(new Color("#FFFFFF", 0.92));
  dc.setLineWidth(3.2);
  drawWeatherGaugeStroke(dc, cx, cy, r, startRad, curRad, 28);

  const ox = cx + r * Math.cos(curRad);
  const oy = cy - r * Math.sin(curRad);
  const dot = new Path();
  dot.addEllipse(new Rect(ox - 2.8, oy - 2.8, 5.6, 5.6));
  dc.addPath(dot);
  dc.setFillColor(new Color("#FFFFFF", 1));
  dc.fillPath();

  drawWeatherVectorGlyph(dc, wx.code, wx.isDay, cx, 16);

  dc.setFont(Font.boldSystemFont(15.5));
  dc.setTextColor(new Color("#FFFFFF", 0.98));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(`${wx.temp}\u00B0`, new Rect(8, 22, 48, 19));

  dc.setFont(Font.boldSystemFont(7.5));
  dc.setTextColor(new Color("#FFFFFF", 0.72));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(`${wx.low}  ${wx.high}`, new Rect(10, 45, 44, 10));

  return dc.getImage();
}

function buildLockScreen(kit, wx, info, family) {
  const widget = new ListWidget();
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  if (family === "accessoryInline") {
    kit.addSFSymbol(widget, info.icon, 12, Color.white());
    widget.addText(` ${wx.temp}\u00B0 ${info.label} \u2022 ${wx.low}\u00B0/${wx.high}\u00B0`);
    return widget;
  }

  widget.addAccessoryWidgetBackground = true;

  if (family === "accessoryCircular") {
    widget.setPadding(0, 0, 0, 0);
    widget.addSpacer();
    const row = widget.addStack();
    row.layoutHorizontally();
    row.addSpacer();
    row.addImage(drawCircularWeatherGauge(wx)).imageSize = new Size(68, 68);
    row.addSpacer();
    widget.addSpacer();
    return widget;
  }

  widget.setPadding(8, 11, 8, 11);
  const root = widget.addStack();
  root.layoutHorizontally();
  root.centerAlignContent();

  // Left hero column: temp + icon + condition + range
  const left = root.addStack();
  left.layoutVertically();

  const tempRow = left.addStack();
  tempRow.layoutHorizontally();
  tempRow.centerAlignContent();
  const tBig = tempRow.addText(`${wx.temp}\u00B0`);
  tBig.font = Font.boldSystemFont(18);
  tBig.lineLimit = 1;
  tempRow.addSpacer(4);
  kit.addSFSymbol(tempRow, info.icon, 11, Color.white());

  const cond = left.addText(info.label);
  cond.font = Font.semiboldSystemFont(8.5);
  cond.textOpacity = 0.85;
  cond.lineLimit = 1;

  const hl = left.addText(`H:${wx.high}\u00B0 L:${wx.low}\u00B0`);
  hl.font = Font.mediumSystemFont(8);
  hl.textOpacity = 0.68;
  hl.lineLimit = 1;

  root.addSpacer(7);

  const div = root.addStack();
  div.size = new Size(1, 48);
  div.backgroundColor = new Color("#FFFFFF", 0.25);

  root.addSpacer(7);

  // Right 3-column hourly forecast with SF icons
  const right = root.addStack();
  right.layoutHorizontally();
  right.centerAlignContent();

  wx.hourly.slice(0, 3).forEach((h, i) => {
    const col = right.addStack();
    col.layoutVertically();
    col.centerAlignContent();
    col.size = new Size(24, 0);

    const hr = col.addText(h.hour);
    hr.font = Font.mediumSystemFont(7.5);
    hr.textOpacity = 0.68;
    hr.centerAlignText();
    hr.lineLimit = 1;

    col.addSpacer(3);
    kit.addSFSymbol(col, wmoInfo(h.code, h.isDay).icon, 9.5, Color.white());
    col.addSpacer(3);

    const tp = col.addText(`${h.temp}\u00B0`);
    tp.font = Font.boldSystemFont(9);
    tp.centerAlignText();
    tp.lineLimit = 1;

    if (i < 2) right.addSpacer();
  });

  return widget;
}

const { kit, theme } = await loadKit();
if (CONFIG.autoUpdateScript && kit.maybeSelfUpdate) {
  await kit.maybeSelfUpdate("WeatherGlassSmall.js", CONFIG.kitCacheHours);
}
const loc = await getLocationSafe();
const wx = await fetchWeather(loc);
const info = wmoInfo(wx.code, wx.isDay);

const family = (!config.runsInWidget && PARAM_PREVIEW) || config.widgetFamily || "small";
const widget = family.startsWith("accessory")
  ? buildLockScreen(kit, wx, info, family)
  : buildSmall(kit, theme, wx, info);

await presentWidget(widget, family, "small");
Script.complete();
