// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: calendar-alt;

/**
 * TodayWeatherCalendar.js — Widgery Medium + Lock Screen Widget
 *
 * Choosing calendars (survives self-update — do NOT edit CONFIG for this):
 *  1. Run this script inside the Scriptable app: tap calendars to show/hide,
 *     then Done. The choice is saved on-device and shared with BatteryNext.
 *  2. Or long-press the widget -> Edit Widget -> Parameter, e.g.
 *       cal:Classes,Personal        only these calendars
 *       hide:Birthdays,Holidays     everything except these
 *       cal:Classes; glass:dark; max:3; allday:off
 *     A parameter always wins over the saved picker choice.
 *  3. Preview a Lock Screen size from the app with parameter
 *     preview:rectangular / preview:circular / preview:inline
 *     (set it, run in app, then clear it).
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  kitCacheHours: 12,
  autoUpdateScript: true,

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark" | "pure-clear"
  calendarFilter: [],       // legacy fallback only; prefer the in-app picker
                            // or widget parameter (self-update overwrites edits)
  chooseCalendarsWhenRunInApp: true,
  includeAllDayEvents: true,
  maxEvents: 4,
  gridMode: "month",        // "month" | "day" (or widget parameter grid:day)

  temperatureUnit: "celsius",
  useGPS: false,            // false = always use Sharjah below; true = follow GPS
  fallbackLocation: { latitude: 25.315, longitude: 55.3489, city: "Sharjah" },

  tapUrl: "calshow://",
  refreshMinutes: 20,
};

const fm = FileManager.local();
const CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_today_weather_cache.json");

const CAL_PREFS_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_calendar_selection.json");

// Widget parameter: "cal:A,B" | "hide:A,B" | "A,B" plus optional
// "; glass:dark|clear|pure; max:3; allday:off; preview:rectangular"
function parseWidgetParameter() {
  const out = { include: null, exclude: null, preview: null };
  const raw = String(args.widgetParameter || "").trim();
  if (!raw) return out;
  for (const part of raw.split(/[;|]/)) {
    const seg = part.trim();
    if (!seg) continue;
    const m = seg.match(/^([a-zA-Z]+)\s*[:=]\s*(.*)$/);
    const key = m ? m[1].toLowerCase() : "";
    const val = m ? m[2].trim() : seg;
    const list = () => val.split(",").map((x) => x.trim()).filter(Boolean);
    if (key === "cal" || key === "cals" || key === "calendars" || key === "include" || key === "") {
      out.include = list();
    } else if (key === "hide" || key === "exclude" || key === "without") {
      out.exclude = list();
    } else if (key === "glass") {
      const v = val.toLowerCase();
      CONFIG.glassMode = v === "dark" ? "frosted-dark" : v === "pure" ? "pure-clear" : "ios26-clear";
    } else if (key === "max") {
      const n = parseInt(val, 10);
      if (n > 0) CONFIG.maxEvents = Math.min(n, 6);
    } else if (key === "allday") {
      CONFIG.includeAllDayEvents = !/^(off|no|false|0)$/i.test(val);
    } else if (key === "grid") {
      CONFIG.gridMode = val.toLowerCase() === "day" ? "day" : "month";
    } else if (key === "preview") {
      out.preview = val.toLowerCase();
    } else if (key === "picker") {
      if (/^(off|no|false|0)$/i.test(val)) CONFIG.chooseCalendarsWhenRunInApp = false;
    }
  }
  return out;
}
const PARAM = parseWidgetParameter();

function loadCalendarPrefs() {
  try {
    if (fm.fileExists(CAL_PREFS_PATH)) return JSON.parse(fm.readString(CAL_PREFS_PATH));
  } catch (_) {}
  return null;
}
function saveCalendarPrefs(prefs) {
  try { fm.writeString(CAL_PREFS_PATH, JSON.stringify(prefs)); } catch (_) {}
}

// Resolve which calendars to read. Returns { calendars, restricted }.
// restricted=true with an empty list means "user selected none / no match"
// and must show nothing — never silently fall back to every calendar.
async function resolveCalendars() {
  const all = await Calendar.forEvents();
  const byName = (names) => {
    const wanted = new Set(names.map((n) => n.toLowerCase()));
    return all.filter((c) => wanted.has(String(c.title).toLowerCase()));
  };
  if (PARAM.include) return { calendars: byName(PARAM.include), restricted: true, all };
  if (PARAM.exclude) {
    const hidden = new Set(PARAM.exclude.map((n) => n.toLowerCase()));
    return { calendars: all.filter((c) => !hidden.has(String(c.title).toLowerCase())), restricted: true, all };
  }
  const prefs = loadCalendarPrefs();
  if (prefs && prefs.mode === "include") {
    const ids = new Set(prefs.identifiers || []);
    const titles = new Set((prefs.titles || []).map((t) => t.toLowerCase()));
    const picked = all.filter((c) => ids.has(c.identifier) || titles.has(String(c.title).toLowerCase()));
    return { calendars: picked, restricted: true, all };
  }
  if (CONFIG.calendarFilter && CONFIG.calendarFilter.length > 0) {
    return { calendars: byName(CONFIG.calendarFilter), restricted: true, all };
  }
  return { calendars: all, restricted: false, all };
}

// In-app picker: run the script in Scriptable, tap to toggle, Done to save.
async function chooseCalendarsInteractive() {
  const all = await Calendar.forEvents();
  if (!all.length) return;
  const prefs = loadCalendarPrefs();
  let selected = null; // null = all calendars
  if (prefs && prefs.mode === "include") {
    const ids = new Set(prefs.identifiers || []);
    const titles = new Set((prefs.titles || []).map((t) => t.toLowerCase()));
    selected = new Set(all.filter((c) => ids.has(c.identifier) || titles.has(String(c.title).toLowerCase())).map((c) => c.identifier));
  }
  while (true) {
    const alert = new Alert();
    alert.title = "Widgery calendars";
    alert.message = "Tap a calendar to show or hide it in the widget. \u2713 = shown.";
    for (const cal of all) {
      const shown = selected === null || selected.has(cal.identifier);
      alert.addAction(`${shown ? "\u2713" : "\u25CB"}  ${cal.title}`);
    }
    alert.addAction("Show all calendars");
    alert.addAction("Done");
    alert.addCancelAction("Cancel");
    const idx = await alert.presentAlert();
    if (idx < 0 || idx === all.length + 1) break; // Cancel / Done
    if (idx === all.length) {
      selected = null;
    } else {
      if (selected === null) selected = new Set(all.map((c) => c.identifier));
      const id = all[idx].identifier;
      if (selected.has(id)) selected.delete(id); else selected.add(id);
      if (selected.size === all.length) selected = null;
    }
    if (selected === null) {
      saveCalendarPrefs({ mode: "all", updatedAt: Date.now() });
    } else {
      const picked = all.filter((c) => selected.has(c.identifier));
      saveCalendarPrefs({
        mode: "include",
        identifiers: picked.map((c) => c.identifier),
        titles: picked.map((c) => c.title),
        updatedAt: Date.now(),
      });
    }
  }
}

// ====================== WIDGERY KIT LOADER ========================
async function loadKit() {
  const kitPath = fm.joinPath(fm.documentsDirectory(), "WidgeryKit.js");
  let needsFetch = !config.runsInWidget || !fm.fileExists(kitPath);
  if (!needsFetch) {
    try {
      const mod = fm.modificationDate(kitPath);
      if (!mod || Date.now() - mod.getTime() > CONFIG.kitCacheHours * 3600 * 1000) {
        needsFetch = true;
      }
    } catch (_) {
      needsFetch = true;
    }
  }
  if (needsFetch) {
    for (const url of [CONFIG.kitUrl, CONFIG.fallbackKitUrl]) {
      try {
        const req = new Request(url);
        req.timeoutInterval = 4;
        const code = await req.loadString();
        if (code && code.includes("module.exports")) {
          fm.writeString(kitPath, code);
          break;
        }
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
    hairline: new Color("#FFFFFF", 0.22),
    accentBarActive: new Color("#FFFFFF", 0.98),
    accentBarIdle: new Color("#FFFFFF", 0.54),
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
      addHairlineVertical(p, h, t) {
        const l = p.addStack();
        l.size = new Size(1, h);
        l.backgroundColor = t.hairline;
      },
      addHairlineHorizontal(p, w, t) {
        const l = p.addStack();
        l.size = new Size(w, 1);
        l.backgroundColor = t.hairline;
      },
      addGlassPill(p, t, opts = {}) {
        const s = p.addStack();
        s.layoutHorizontally();
        s.centerAlignContent();
        const pad = opts.padding || [4, 8, 4, 8];
        s.setPadding(pad[0], pad[1], pad[2], pad[3]);
        s.cornerRadius = opts.radius ?? 8;
        s.backgroundColor = t.pillFill;
        s.borderWidth = 0.75;
        s.borderColor = t.pillBorder;
        if (opts.size) s.size = opts.size;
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

// ====================== DATA & FORMATTING =========================
function formatTime(date, isAllDay) {
  if (isAllDay) return "All day";
  const df = new DateFormatter();
  df.dateFormat = "HH:mm";
  return df.string(date);
}

function formatDayShort(date) {
  const df = new DateFormatter();
  df.dateFormat = "EEE";
  return df.string(date).toUpperCase();
}

function wmoToSymbol(code, isDay) {
  if (code === 0) return isDay ? "sun.max.fill" : "moon.stars.fill";
  if (code <= 2) return isDay ? "cloud.sun.fill" : "cloud.moon.fill";
  if (code === 3) return "cloud.fill";
  if (code === 45 || code === 48) return "cloud.fog.fill";
  if (code >= 51 && code <= 67) return "cloud.drizzle.fill";
  if (code >= 71 && code <= 77) return "cloud.snow.fill";
  if (code >= 80 && code <= 82) return "cloud.rain.fill";
  if (code >= 95) return "cloud.bolt.rain.fill";
  return isDay ? "sun.max.fill" : "moon.stars.fill";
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

function resolveWeatherFromForecast(raw, loc, now) {
  const pad2 = (n) => String(n).padStart(2, "0");
  const dayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const hourStr = `${dayStr}T${pad2(now.getHours())}:00`;
  let curIdx = raw.hourly && raw.hourly.time ? raw.hourly.time.indexOf(hourStr) : -1;
  if (curIdx < 0) curIdx = 0;
  let dayIdx = raw.daily && raw.daily.time ? raw.daily.time.indexOf(dayStr) : -1;
  if (dayIdx < 0) dayIdx = 0;
  const isFreshCurrent = raw.fetchedAt && Date.now() - raw.fetchedAt < 45 * 60 * 1000 && raw.current;
  return {
    temp: Math.round(isFreshCurrent ? raw.current.temperature_2m : raw.hourly.temperature_2m[curIdx]),
    feels: Math.round(isFreshCurrent ? raw.current.apparent_temperature : raw.hourly.apparent_temperature[curIdx]),
    code: isFreshCurrent ? raw.current.weather_code : raw.hourly.weather_code[curIdx],
    isDay: (isFreshCurrent ? raw.current.is_day : raw.hourly.is_day[curIdx]) === 1,
    high: Math.round(raw.daily.temperature_2m_max[dayIdx]),
    low: Math.round(raw.daily.temperature_2m_min[dayIdx]),
    city: loc.city,
  };
}

async function getWeather(loc) {
  const unitParam = CONFIG.temperatureUnit === "fahrenheit" ? "fahrenheit" : "celsius";
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,apparent_temperature,weather_code,is_day` +
    `&hourly=temperature_2m,apparent_temperature,weather_code,is_day` +
    `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7` +
    `&temperature_unit=${unitParam}`;
  try {
    const req = new Request(url);
    req.timeoutInterval = 8;
    const json = await req.loadJSON();
    json.fetchedAt = Date.now();
    fm.writeString(CACHE_PATH, JSON.stringify(json));
    return resolveWeatherFromForecast(json, loc, new Date());
  } catch (_) {
    if (fm.fileExists(CACHE_PATH)) {
      try {
        const cached = JSON.parse(fm.readString(CACHE_PATH));
        if (cached && cached.hourly && cached.daily) return resolveWeatherFromForecast(cached, loc, new Date());
        return cached;
      } catch (_) {}
    }
    return { temp: "--", feels: "--", code: 0, isDay: true, high: "--", low: "--", city: loc.city };
  }
}

async function getUpcomingEvents() {
  const now = new Date();
  const endWindow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 23, 59, 59);
  const { calendars, restricted } = await resolveCalendars();
  if (restricted && calendars.length === 0) return []; // selected none / no match
  const raw = await CalendarEvent.between(now, endWindow, calendars);

  const seen = new Set();
  const unique = [];
  for (const ev of raw) {
    if (!CONFIG.includeAllDayEvents && ev.isAllDay) continue;
    if (ev.endDate <= now) continue;
    const key = `${(ev.title || "").trim().toLowerCase()}|${ev.startDate.getTime()}|${ev.isAllDay}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(ev);
  }
  unique.sort((a, b) => a.startDate - b.startDate);
  return unique.slice(0, CONFIG.maxEvents);
}

function eventMeta(ev, now) {
  const isToday = ev.startDate.toDateString() === now.toDateString();
  const when = isToday
    ? formatTime(ev.startDate, ev.isAllDay)
    : `${formatDayShort(ev.startDate)} ${formatTime(ev.startDate, ev.isAllDay)}`;
  const bits = [when];
  if (ev.calendar && ev.calendar.title) bits.push(ev.calendar.title);
  else if (ev.location) bits.push(ev.location);
  return bits.join(" \u2022 ");
}
function truncate(str, max) {
  const t = String(str || "");
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "\u2026" : t;
}

// ====================== HOME SCREEN MEDIUM ========================
async function buildMedium(kit, theme, now, events, weather) {
  const widget = new ListWidget();
  kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
  widget.setPadding(13, 14, 13, 14);
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  const root = widget.addStack();
  root.layoutHorizontally();
  root.topAlignContent();

  // Left Column
  const left = root.addStack();
  left.layoutVertically();
  left.size = new Size(126, 0);

  const leftHeader = left.addStack();
  leftHeader.layoutHorizontally();
  leftHeader.centerAlignContent();

  const dateCol = leftHeader.addStack();
  dateCol.layoutVertically();
  const dfDay = new DateFormatter();
  dfDay.dateFormat = "EEE";
  const dayTxt = dateCol.addText(dfDay.string(now).toUpperCase());
  dayTxt.font = Font.semiboldSystemFont(9);
  dayTxt.textColor = theme.textSecondary;

  const dfDate = new DateFormatter();
  dfDate.dateFormat = "MMM d";
  const dateNumTxt = dateCol.addText(dfDate.string(now));
  dateNumTxt.font = Font.boldSystemFont(15.5);
  dateNumTxt.textColor = theme.textPrimary;
  dateNumTxt.lineLimit = 1;

  leftHeader.addSpacer();

  const wxPill = kit.addGlassPill(leftHeader, theme, { padding: [4, 7, 4, 7], radius: 8 });
  kit.addSFSymbol(wxPill, wmoToSymbol(weather.code, weather.isDay), 11, theme.textPrimary);
  wxPill.addSpacer(3);
  const tempTxt = wxPill.addText(`${weather.temp}\u00B0`);
  tempTxt.font = Font.semiboldSystemFont(11.5);
  tempTxt.textColor = theme.textPrimary;
  tempTxt.lineLimit = 1;
  tempTxt.minimumScaleFactor = 0.8;

  left.addSpacer(9);

  // 4x7 Progress Grid
  const totalSlots = CONFIG.gridMode === "day" ? 24 : 28;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const activeIdx =
    CONFIG.gridMode === "day"
      ? Math.min(23, now.getHours())
      : Math.min(27, Math.floor(((now.getDate() - 1) / Math.max(1, daysInMonth - 1)) * 27));

  const grid = kit.drawSquareGrid(7, 4, 11.5, 4.5, 3, (idx) => {
    if (idx >= totalSlots) return null;
    if (idx < activeIdx) return new Color("#FFFFFF", 0.42);
    if (idx === activeIdx) return new Color("#FFFFFF", 0.98);
    return new Color("#FFFFFF", 0.13);
  });
  const gImg = left.addImage(grid.image);
  gImg.imageSize = grid.size;

  left.addSpacer(9);

  const bottomPill = kit.addGlassPill(left, theme, {
    padding: [4, 7, 4, 7],
    radius: 8,
    size: new Size(122, 22),
  });
  const pillTxt = bottomPill.addText(`${weather.high}\u00B0/${weather.low}\u00B0 \u2022 ${weather.city}`);
  pillTxt.font = Font.mediumSystemFont(9);
  pillTxt.textColor = theme.textSecondary;
  pillTxt.centerAlignText();
  pillTxt.lineLimit = 1;
  pillTxt.minimumScaleFactor = 0.72;

  root.addSpacer(9);
  kit.addHairlineVertical(root, 126, theme);
  root.addSpacer(11);

  // Right Column
  const right = root.addStack();
  right.layoutVertically();

  const rHead = right.addStack();
  rHead.layoutHorizontally();
  rHead.centerAlignContent();
  const upTxt = rHead.addText("UP NEXT");
  upTxt.font = Font.semiboldSystemFont(9);
  upTxt.textColor = theme.textSecondary;
  rHead.addSpacer();
  const cntTxt = rHead.addText(events.length > 0 ? `${events.length} Scheduled` : "Clear");
  cntTxt.font = Font.mediumSystemFont(9);
  cntTxt.textColor = theme.textMuted;

  right.addSpacer(6);

  if (events.length === 0) {
    right.addSpacer(16);
    const empty = kit.addGlassPill(right, theme, { padding: [8, 10, 8, 10], radius: 9 });
    kit.addSFSymbol(empty, "checkmark.circle", 12, theme.textSecondary);
    empty.addSpacer(6);
    const eTxt = empty.addText("No upcoming events");
    eTxt.font = Font.mediumSystemFont(10.5);
    eTxt.textColor = theme.textSecondary;
  } else {
    const todayKey = now.toDateString();
    events.forEach((ev, idx) => {
      const isNow = ev.startDate <= now && ev.endDate >= now;
      const isToday = ev.startDate.toDateString() === todayKey;

      const row = right.addStack();
      row.layoutHorizontally();
      row.centerAlignContent();
      row.setPadding(4, 0, 4, 0);

      const bar = row.addStack();
      bar.size = new Size(2.5, 16);
      bar.cornerRadius = 1.25;
      bar.backgroundColor = isNow || idx === 0 ? theme.accentBarActive : theme.accentBarIdle;

      row.addSpacer(7);

      const tCol = row.addStack();
      tCol.layoutVertically();
      const titleTxt = tCol.addText(ev.title || "Untitled");
      titleTxt.font = isNow || idx === 0 ? Font.semiboldSystemFont(11) : Font.mediumSystemFont(10.5);
      titleTxt.textColor = theme.textPrimary;
      titleTxt.lineLimit = 1;
      titleTxt.minimumScaleFactor = 0.78;

      if (ev.location) {
        const locTxt = tCol.addText(ev.location);
        locTxt.font = Font.regularSystemFont(8.5);
        locTxt.textColor = theme.textMuted;
        locTxt.lineLimit = 1;
      }

      row.addSpacer(6);

      const timeStr = isToday
        ? formatTime(ev.startDate, ev.isAllDay)
        : `${formatDayShort(ev.startDate)} ${formatTime(ev.startDate, ev.isAllDay)}`;
      const tmTxt = row.addText(timeStr);
      tmTxt.font = Font.regularMonospacedSystemFont(9.5);
      tmTxt.textColor = isNow ? theme.textPrimary : theme.textSecondary;
      tmTxt.lineLimit = 1;

      if (idx < events.length - 1) kit.addHairlineHorizontal(right, 164, theme);
    });
  }
  return widget;
}

// ====================== LOCK SCREEN MODES =========================
function buildLockScreen(kit, now, events, weather, family) {
  const widget = new ListWidget();
  widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  if (family === "accessoryInline") {
    const nextEv = events[0];
    if (nextEv) {
      kit.addSFSymbol(widget, "calendar", 12, Color.white());
      const when =
        nextEv.startDate.toDateString() === now.toDateString()
          ? formatTime(nextEv.startDate, nextEv.isAllDay)
          : `${formatDayShort(nextEv.startDate)} ${formatTime(nextEv.startDate, nextEv.isAllDay)}`;
      widget.addText(` ${truncate(nextEv.title, 26)} \u2022 ${when}`);
    } else {
      kit.addSFSymbol(widget, wmoToSymbol(weather.code, weather.isDay), 12, Color.white());
      widget.addText(` ${weather.temp}\u00B0 \u2022 Clear schedule`);
    }
    return widget;
  }

  widget.addAccessoryWidgetBackground = true;

  if (family === "accessoryCircular") {
    widget.setPadding(0, 0, 0, 0);
    widget.addSpacer();
    const stack = widget.addStack();
    stack.layoutVertically();
    stack.centerAlignContent();
    const nextEv = events[0];
    kit.addSFSymbol(stack, nextEv ? "calendar" : wmoToSymbol(weather.code, weather.isDay), 14, Color.white());
    const t = stack.addText(
      nextEv ? formatTime(nextEv.startDate, nextEv.isAllDay) : `${weather.temp}\u00B0`
    );
    t.font = Font.boldSystemFont(12);
    t.centerAlignText();
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.7;
    widget.addSpacer();
    return widget;
  }

  widget.setPadding(8, 11, 8, 11);
  const head = widget.addStack();
  head.layoutHorizontally();
  head.centerAlignContent();
  const hLbl = head.addText("UP NEXT");
  hLbl.font = Font.boldSystemFont(9);
  hLbl.textOpacity = 0.75;
  head.addSpacer();
  const wxTxt = head.addText(`${weather.temp}\u00B0`);
  wxTxt.font = Font.semiboldSystemFont(9);
  wxTxt.textOpacity = 0.78;

  widget.addSpacer();

  if (events.length === 0) {
    const empty = widget.addText("No upcoming events");
    empty.font = Font.mediumSystemFont(11);
    empty.textOpacity = 0.85;
  } else {
    events.slice(0, 2).forEach((ev) => {
      const row = widget.addStack();
      row.layoutHorizontally();
      row.centerAlignContent();
      const title = row.addText(ev.title || "Event");
      title.font = Font.semiboldSystemFont(11);
      title.lineLimit = 1;
      title.minimumScaleFactor = 0.75;
      row.addSpacer(6);
      const tm = row.addText(formatTime(ev.startDate, ev.isAllDay));
      tm.font = Font.regularMonospacedSystemFont(10);
      tm.textOpacity = 0.8;
      tm.lineLimit = 1;
    });
  }
  widget.addSpacer();
  return widget;
}

// ====================== MAIN ======================================
const { kit, theme } = await loadKit();
if (CONFIG.autoUpdateScript && kit.maybeSelfUpdate) {
  await kit.maybeSelfUpdate("TodayWeatherCalendar.js", CONFIG.kitCacheHours);
}
if (!config.runsInWidget && CONFIG.chooseCalendarsWhenRunInApp && !PARAM.preview) {
  await chooseCalendarsInteractive();
}
const now = new Date();
const [loc, events] = await Promise.all([getLocationSafe(), getUpcomingEvents()]);
const weather = await getWeather(loc);

let family = config.widgetFamily || "medium";
if (!config.runsInWidget && PARAM.preview) {
  family = { rectangular: "accessoryRectangular", circular: "accessoryCircular", inline: "accessoryInline" }[PARAM.preview] || family;
}
const widget = family.startsWith("accessory")
  ? buildLockScreen(kit, now, events, weather, family)
  : await buildMedium(kit, theme, now, events, weather);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else if (family === "accessoryRectangular") {
  await widget.presentAccessoryRectangular();
} else if (family === "accessoryCircular") {
  await widget.presentAccessoryCircular();
} else if (family === "accessoryInline") {
  await widget.presentAccessoryInline();
} else {
  await widget.presentMedium();
}
Script.complete();
