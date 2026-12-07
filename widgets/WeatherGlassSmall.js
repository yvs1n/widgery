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

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark"
  temperatureUnit: "celsius",
  useGPS: false,
  fallbackLocation: { latitude: 25.315, longitude: 55.3489, city: "Sharjah" },
  tapUrl: "weather://",
  refreshMinutes: 20,
};

const fm = FileManager.local();
const CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_weather_small_cache.json");

async function loadKit() {
  const kitPath = fm.joinPath(fm.documentsDirectory(), "WidgeryKit.js");
  let needsFetch = !fm.fileExists(kitPath);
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
    textPrimary: new Color("#FFFFFF", 0.96),
    textSecondary: new Color("#FFFFFF", 0.64),
    textMuted: new Color("#FFFFFF", 0.42),
    pillFill: new Color("#FFFFFF", 0.10),
    pillBorder: new Color("#FFFFFF", 0.18),
  };
  return {
    theme: fallbackTheme,
    kit: {
      applyGlassBackground(w, mode) {
        w.backgroundColor = mode === "frosted-dark" ? new Color("#181A1E", 0.92) : Color.clear();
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

async function fetchWeather(loc) {
  const unitParam = CONFIG.temperatureUnit === "fahrenheit" ? "fahrenheit" : "celsius";
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day` +
    `&hourly=temperature_2m,weather_code,is_day` +
    `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2` +
    `&temperature_unit=${unitParam}`;
  try {
    const req = new Request(url);
    req.timeoutInterval = 8;
    const json = await req.loadJSON();
    const nowHour = new Date().getHours();
    const hourly = [];
    for (const offset of [3, 6, 9, 12]) {
      const idx = nowHour + offset;
      if (json.hourly && json.hourly.time[idx]) {
        const hh = json.hourly.time[idx].split("T")[1].slice(0, 2);
        hourly.push({
          hour: `${hh}h`,
          temp: Math.round(json.hourly.temperature_2m[idx]),
          code: json.hourly.weather_code[idx],
          isDay: json.hourly.is_day[idx] === 1,
        });
      }
    }
    const data = {
      temp: Math.round(json.current.temperature_2m),
      feels: Math.round(json.current.apparent_temperature),
      humidity: Math.round(json.current.relative_humidity_2m),
      code: json.current.weather_code,
      isDay: json.current.is_day === 1,
      high: Math.round(json.daily.temperature_2m_max[0]),
      low: Math.round(json.daily.temperature_2m_min[0]),
      city: loc.city,
      hourly,
    };
    fm.writeString(CACHE_PATH, JSON.stringify(data));
    return data;
  } catch (_) {
    if (fm.fileExists(CACHE_PATH)) {
      try { return JSON.parse(fm.readString(CACHE_PATH)); } catch (_) {}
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

function buildLockScreen(kit, wx, info, family) {
  const widget = new ListWidget();
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  if (family === "accessoryInline") {
    kit.addSFSymbol(widget, info.icon, 12, Color.white());
    widget.addText(` ${wx.temp}\u00B0 ${info.label} \u2022 H:${wx.high}\u00B0 L:${wx.low}\u00B0`);
    return widget;
  }

  widget.addAccessoryWidgetBackground = true;

  if (family === "accessoryCircular") {
    const stack = widget.addStack();
    stack.layoutVertically();
    stack.centerAlignContent();
    kit.addSFSymbol(stack, info.icon, 14, Color.white());
    const t = stack.addText(`${wx.temp}\u00B0`);
    t.font = Font.boldSystemFont(14);
    t.centerAlignText();
    return widget;
  }

  widget.setPadding(6, 8, 6, 8);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  kit.addSFSymbol(top, info.icon, 11, Color.white());
  top.addSpacer(4);
  const tLbl = top.addText(`${wx.temp}\u00B0 ${info.label}`);
  tLbl.font = Font.boldSystemFont(11);
  top.addSpacer();
  const hl = top.addText(`H:${wx.high}\u00B0 L:${wx.low}\u00B0`);
  hl.font = Font.mediumSystemFont(9.5);
  hl.textOpacity = 0.75;

  widget.addSpacer(4);

  const strip = widget.addStack();
  strip.layoutHorizontally();
  wx.hourly.slice(0, 3).forEach((h, i) => {
    const txt = strip.addText(`${h.hour} ${h.temp}\u00B0`);
    txt.font = Font.mediumSystemFont(9.5);
    txt.textOpacity = 0.82;
    txt.lineLimit = 1;
    if (i < 2) strip.addSpacer();
  });
  return widget;
}

const { kit, theme } = await loadKit();
const loc = await getLocationSafe();
const wx = await fetchWeather(loc);
const info = wmoInfo(wx.code, wx.isDay);

const family = config.widgetFamily || "small";
const widget = family.startsWith("accessory")
  ? buildLockScreen(kit, wx, info, family)
  : buildSmall(kit, theme, wx, info);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentSmall();
}
Script.complete();
