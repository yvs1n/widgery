// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: moon;

/**
 * PrayerTimesAwqaf.js — Widgery Medium + Lock Screen Prayer Widget
 * Fixes applied:
 *  - Fixed 6-column truncation ("Sun...", "Dhu...", "5:...") by removing nested addSpacer wrappers
 *    and letting equal flexible columns center-align natively with minimumScaleFactor
 *  - Fixed UTF-8 mojibake using \u2022 bullet escape
 *  - Defaults to Sharjah, UAE with +1m Fajr offset matching Awqaf timetable
 *  - Bootstraps shared styling from hosted WidgeryKit.js (with offline cache)
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  kitCacheHours: 12,
  autoUpdateScript: true, // checks GitHub/Cloudflare Pages every 12h and updates this script automatically

  glassMode: "ios26-clear", // "ios26-clear" | "frosted-dark"

  awqaf: {
    clientGuid: "",
    clientSecret: "",
    accessToken: "",
    preferredAreaEn: "Sharjah",
  },

  useGPS: false,
  fallbackLocation: { latitude: 25.315, longitude: 55.3489, city: "Sharjah" },

  aladhanMethod: 16,
  minuteOffsets: { fajr: 1, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },

  use12Hour: true,
  refreshMinutes: 15,
  tapUrl: "",
};

const PRAYERS = [
  { key: "fajr", label: "Fajr", icon: "sun.haze.fill" },
  { key: "sunrise", label: "Sunrise", icon: "sunrise.fill" },
  { key: "dhuhr", label: "Dhuhr", icon: "sun.max.fill" },
  { key: "asr", label: "Asr", icon: "sun.min.fill" },
  { key: "maghrib", label: "Maghrib", icon: "sunset.fill" },
  { key: "isha", label: "Isha", icon: "moon.stars.fill" },
];

const fm = FileManager.local();
const CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_prayer_cache.json");
const AWQAF_LOC_CACHE = fm.joinPath(fm.documentsDirectory(), "widgery_awqaf_locations.json");
const AWQAF_TOKEN_CACHE = fm.joinPath(fm.documentsDirectory(), "widgery_awqaf_token.json");

// ====================== WIDGERY KIT LOADER ========================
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
    textPrimary: new Color("#FFFFFF", 0.96),
    textSecondary: new Color("#FFFFFF", 0.68),
    textMuted: new Color("#FFFFFF", 0.40),
    cardActiveFill: new Color("#FFFFFF", 0.16),
    cardActiveBorder: new Color("#FFFFFF", 0.30),
    pillFill: new Color("#FFFFFF", 0.10),
    pillBorder: new Color("#FFFFFF", 0.18),
    trackBg: new Color("#FFFFFF", 0.14),
    trackFill: new Color("#FFFFFF", 0.90),
  };
  return {
    theme: fallbackTheme,
    kit: {
      applyGlassBackground(w, mode) {
        if (mode === "pure-clear") { w.backgroundColor = Color.clear(); return; }
        const g = new LinearGradient();
        g.locations = [0, 0.5, 1];
        g.colors = mode === "frosted-dark"
          ? [new Color("#141518", 0.92), new Color("#1C1E22", 0.88), new Color("#2A2D34", 0.85)]
          : [new Color("#0E1014", 0.58), new Color("#161920", 0.46), new Color("#0E1014", 0.56)];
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
        const pad = opts.padding || [3, 8, 3, 8];
        s.setPadding(pad[0], pad[1], pad[2], pad[3]);
        s.cornerRadius = opts.radius ?? 8;
        s.backgroundColor = t.pillFill;
        s.borderWidth = 0.75;
        s.borderColor = t.pillBorder;
        return s;
      },
      drawProgressTrack(progress, width, height = 3.5, t = fallbackTheme) {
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
        const fg = new Path();
        fg.addRoundedRect(new Rect(0, 0, width * Math.max(0.03, Math.min(1, progress)), height), r, r);
        dc.addPath(fg);
        dc.setFillColor(t.trackFill);
        dc.fillPath();
        return dc.getImage();
      },
    },
  };
}

// ====================== HELPERS & API =============================
const pad2 = (n) => String(n).padStart(2, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const ddmmyyyy = (d) => `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseTimeOnDate(hhmm, baseDate, offsetMins = 0) {
  const clean = String(hhmm).split(" ")[0].trim();
  const [hStr, mStr] = clean.split(":");
  const d = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    parseInt(hStr, 10) || 0,
    parseInt(mStr, 10) || 0,
    0,
    0
  );
  if (offsetMins) d.setMinutes(d.getMinutes() + offsetMins);
  return d;
}

function formatPrayerClock(date) {
  let h = date.getHours();
  const m = pad2(date.getMinutes());
  if (!CONFIG.use12Hour) return { main: `${pad2(h)}:${m}`, suffix: "" };
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return { main: `${h}:${m}`, suffix };
}

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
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

async function getAwqafToken() {
  if (CONFIG.awqaf.accessToken) return CONFIG.awqaf.accessToken;
  if (!CONFIG.awqaf.clientGuid || !CONFIG.awqaf.clientSecret) return null;
  if (fm.fileExists(AWQAF_TOKEN_CACHE)) {
    try {
      const cached = JSON.parse(fm.readString(AWQAF_TOKEN_CACHE));
      if (cached.token && cached.expiresAt && Date.now() < cached.expiresAt - 60000) return cached.token;
    } catch (_) {}
  }
  const req = new Request("https://mobileappapi.awqaf.gov.ae/APIS/v2/sso/ClientAuthorization?lang=en");
  req.method = "POST";
  req.timeoutInterval = 8;
  req.headers = { "Content-Type": "application/json", Accept: "application/json" };
  req.body = JSON.stringify({ clientGuid: CONFIG.awqaf.clientGuid, clientSecret: CONFIG.awqaf.clientSecret });
  const res = await req.loadJSON();
  if (res && res.isSuccess && res.clientAccessToken) {
    const expMs = res.refreshTokenExpiryTime ? Date.parse(res.refreshTokenExpiryTime) || Date.now() + 3600 * 1000 : Date.now() + 3600 * 1000;
    fm.writeString(AWQAF_TOKEN_CACHE, JSON.stringify({ token: res.clientAccessToken, expiresAt: expMs }));
    return res.clientAccessToken;
  }
  return null;
}

const awqafHeaders = (token) => ({
  Accept: "*/*",
  Authorization: `Bearer ${token}`,
  Origin: "https://www.awqaf.gov.ae",
  Referer: "https://www.awqaf.gov.ae/",
});

async function matchNearestAwqafCity(token, loc) {
  if (CONFIG.awqaf.preferredAreaEn) return CONFIG.awqaf.preferredAreaEn;
  let cities = [];
  if (fm.fileExists(AWQAF_LOC_CACHE)) {
    try {
      const cached = JSON.parse(fm.readString(AWQAF_LOC_CACHE));
      if (Array.isArray(cached) && cached.length > 0) cities = cached;
    } catch (_) {}
  }
  if (cities.length === 0) {
    const req = new Request("https://mobileappapi.awqaf.gov.ae/APIS/v3/prayer-time/EmiratesAndCities?lang=en&source=web");
    req.timeoutInterval = 10;
    req.headers = awqafHeaders(token);
    const data = await req.loadJSON();
    if (data && Array.isArray(data.cities)) {
      cities = data.cities;
      fm.writeString(AWQAF_LOC_CACHE, JSON.stringify(cities));
    }
  }
  let bestName = loc.city || "Sharjah";
  let bestDist = Infinity;
  for (const c of cities) {
    if (typeof c.latitude === "number" && typeof c.longitude === "number") {
      const d = haversineKm(loc.latitude, loc.longitude, c.latitude, c.longitude);
      if (d < bestDist) { bestDist = d; bestName = c.cityNameEn || c.cityName || bestName; }
    }
  }
  return bestName;
}

const MONTH_CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_prayer_month_cache.json");

async function fetchMonthFromAwqaf(loc, now) {
  const token = await getAwqafToken();
  if (!token) return null;
  const areaName = await matchNearestAwqafCity(token, loc);
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  const startStr = `${y}-${pad2(m)}-01`;
  const endStr = `${y}-${pad2(m)}-${pad2(lastDay)}`;
  const req = new Request(`https://mobileappapi.awqaf.gov.ae/APIS/v3/prayer-time/prayertimes/${startStr}/${endStr}?lang=en`);
  req.timeoutInterval = 12;
  req.headers = awqafHeaders(token);
  const data = await req.loadJSON();
  const rows = (data && data.prayerData) || [];
  const extractHHMM = (iso) => (!iso || !iso.includes("T") ? "" : iso.split("T")[1].slice(0, 5));
  const days = {};
  for (const r of rows) {
    if ((r.areaNameEn || "").toLowerCase() !== areaName.toLowerCase()) continue;
    const key = (r.gDate || "").split("T")[0];
    if (!key) continue;
    days[key] = {
      source: "Awqaf",
      city: r.areaNameEn || areaName,
      hijri: r.hDate || "",
      timings: {
        fajr: extractHHMM(r.fajr),
        sunrise: extractHHMM(r.shuruq || r.sunrise || r.shurooq),
        dhuhr: extractHHMM(r.zuhr),
        asr: extractHHMM(r.asr),
        maghrib: extractHHMM(r.maghrib),
        isha: extractHHMM(r.isha),
      },
    };
  }
  return Object.keys(days).length > 0 ? days : null;
}

async function fetchMonthFromAlAdhan(loc, now) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const url = `https://api.aladhan.com/v1/calendar/${y}/${m}?latitude=${loc.latitude}&longitude=${loc.longitude}&method=${CONFIG.aladhanMethod}`;
  const req = new Request(url);
  req.timeoutInterval = 10;
  const json = await req.loadJSON();
  const list = (json && json.data) || [];
  const days = {};
  for (const item of list) {
    const g = item.date && item.date.gregorian;
    const h = item.date && item.date.hijri;
    const t = item.timings || {};
    if (!g || !g.date) continue;
    const [dd, mm, yyyy] = g.date.split("-");
    const key = `${yyyy}-${mm}-${dd}`;
    days[key] = {
      source: "UAE",
      city: loc.city,
      hijri: h ? `${h.day} ${h.month.en}` : "",
      timings: { fajr: t.Fajr, sunrise: t.Sunrise, dhuhr: t.Dhuhr, asr: t.Asr, maghrib: t.Maghrib, isha: t.Isha },
    };
  }
  return Object.keys(days).length > 0 ? days : null;
}

async function loadPrayerSchedule(loc, now) {
  const todayKey = isoDate(now);
  const monthKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;

  let cache = { monthKey: "", city: "", days: {} };
  if (fm.fileExists(MONTH_CACHE_PATH)) {
    try { cache = JSON.parse(fm.readString(MONTH_CACHE_PATH)) || cache; } catch (_) {}
  }

  // Refresh monthly cache if missing, new month, different city, or >24h old
  const isStale =
    cache.monthKey !== monthKey ||
    cache.city !== loc.city ||
    !cache.days ||
    !cache.days[todayKey] ||
    !cache.fetchedAt ||
    Date.now() - cache.fetchedAt > 24 * 3600 * 1000;

  if (isStale) {
    let awqafDays = null;
    try {
      if (CONFIG.awqaf.accessToken || (CONFIG.awqaf.clientGuid && CONFIG.awqaf.clientSecret)) {
        awqafDays = await fetchMonthFromAwqaf(loc, now);
      }
    } catch (_) {}

    let aladhanDays = null;
    if (!awqafDays || !Object.values(awqafDays)[0]?.timings?.sunrise) {
      try { aladhanDays = await fetchMonthFromAlAdhan(loc, now); } catch (_) {}
    }

    if (awqafDays) {
      for (const k of Object.keys(awqafDays)) {
        if (aladhanDays && aladhanDays[k]) {
          awqafDays[k].timings.sunrise = awqafDays[k].timings.sunrise || aladhanDays[k].timings.sunrise;
          awqafDays[k].hijri = awqafDays[k].hijri || aladhanDays[k].hijri;
        }
      }
      cache = { monthKey, city: loc.city, fetchedAt: Date.now(), days: awqafDays };
      fm.writeString(MONTH_CACHE_PATH, JSON.stringify(cache));
    } else if (aladhanDays) {
      cache = { monthKey, city: loc.city, fetchedAt: Date.now(), days: aladhanDays };
      fm.writeString(MONTH_CACHE_PATH, JSON.stringify(cache));
    }
  }

  if (cache.days && cache.days[todayKey]) {
    return cache.days[todayKey];
  }
  if (fm.fileExists(CACHE_PATH)) {
    try { return JSON.parse(fm.readString(CACHE_PATH)); } catch (_) {}
  }
  return {
    source: "Offline",
    city: loc.city,
    hijri: "",
    timings: { fajr: "05:28", sunrise: "06:48", dhuhr: "12:12", asr: "15:11", maghrib: "17:31", isha: "18:50" },
  };
}

function resolvePrayerState(schedule, now) {
  const slots = PRAYERS.map((p) => {
    const offset = CONFIG.minuteOffsets[p.key] || 0;
    return { ...p, date: parseTimeOnDate(schedule.timings[p.key], now, offset) };
  });

  let nextIdx = slots.findIndex((s) => s.date > now);
  let nextSlot;
  let prevSlotDate;
  if (nextIdx === -1) {
    nextIdx = 0;
    const tomorrowFajr = new Date(slots[0].date);
    tomorrowFajr.setDate(tomorrowFajr.getDate() + 1);
    nextSlot = { ...slots[0], date: tomorrowFajr };
    prevSlotDate = slots[slots.length - 1].date;
  } else {
    nextSlot = slots[nextIdx];
    if (nextIdx === 0) {
      const yesterdayIsha = new Date(slots[slots.length - 1].date);
      yesterdayIsha.setDate(yesterdayIsha.getDate() - 1);
      prevSlotDate = yesterdayIsha;
    } else {
      prevSlotDate = slots[nextIdx - 1].date;
    }
  }
  const progress = (now - prevSlotDate) / Math.max(1, nextSlot.date - prevSlotDate);
  const allPassedToday = nextIdx === 0 && slots[slots.length - 1].date <= now;
  return { slots, nextIdx, nextSlot, progress, allPassedToday };
}

// ====================== HOME SCREEN MEDIUM ========================
function buildMedium(kit, theme, loc, schedule, state, now) {
  const { slots, nextIdx, nextSlot, progress, allPassedToday } = state;
  const countdown = formatCountdown(nextSlot.date - now);

  const widget = new ListWidget();
  kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
  widget.setPadding(13, 12, 13, 12);
  if (CONFIG.tapUrl) widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  // Header
  const header = widget.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const cityLabel = (schedule.city || loc.city).toUpperCase();
  const metaText = schedule.hijri
    ? `${cityLabel} \u2022 ${schedule.hijri.toUpperCase()}`
    : `${cityLabel} \u2022 ${schedule.source.toUpperCase()}`;
  const headerTxt = header.addText(metaText);
  headerTxt.font = Font.semiboldSystemFont(9.5);
  headerTxt.textColor = theme.textSecondary;
  headerTxt.lineLimit = 1;
  headerTxt.minimumScaleFactor = 0.75;

  header.addSpacer(8);

  const nextPill = kit.addGlassPill(header, theme, { padding: [3, 8, 3, 8], radius: 8 });
  kit.addSFSymbol(nextPill, nextSlot.icon, 10, theme.textPrimary);
  nextPill.addSpacer(4);
  const nextTxt = nextPill.addText(`${nextSlot.label} in ${countdown}`);
  nextTxt.font = Font.semiboldSystemFont(9.5);
  nextTxt.textColor = theme.textPrimary;
  nextTxt.lineLimit = 1;

  widget.addSpacer(10);

  // 6-column linear strip — flexible equal spacing, NO inner addSpacer wrappers
  const strip = widget.addStack();
  strip.layoutHorizontally();
  strip.centerAlignContent();

  slots.forEach((slot, i) => {
    const isNext = i === nextIdx && !allPassedToday;
    const isTomorrowFajr = i === 0 && allPassedToday;
    const isActive = isNext || isTomorrowFajr;
    const hasPassed = slot.date <= now && !isTomorrowFajr;

    const col = strip.addStack();
    col.layoutVertically();
    col.centerAlignContent();
    col.size = new Size(0, 76);
    col.setPadding(7, 4, 7, 4);

    if (isActive) {
      col.cornerRadius = 11;
      col.backgroundColor = theme.cardActiveFill;
      col.borderWidth = 1;
      col.borderColor = theme.cardActiveBorder;
    }

    const iconColor = isActive ? theme.textPrimary : hasPassed ? theme.textMuted : theme.textSecondary;
    const labelColor = isActive ? theme.textPrimary : hasPassed ? theme.textMuted : theme.textSecondary;
    const timeColor = isActive ? theme.textPrimary : hasPassed ? theme.textMuted : theme.textPrimary;

    kit.addSFSymbol(col, slot.icon, 13, iconColor);
    col.addSpacer(5);

    const lbl = col.addText(slot.label);
    lbl.font = isActive ? Font.semiboldSystemFont(9) : Font.mediumSystemFont(9);
    lbl.textColor = labelColor;
    lbl.centerAlignText();
    lbl.lineLimit = 1;
    lbl.minimumScaleFactor = 0.68;

    col.addSpacer(4);

    const formatted = formatPrayerClock(slot.date);
    const tTxt = col.addText(formatted.main);
    tTxt.font = isActive ? Font.boldSystemFont(11.5) : Font.semiboldSystemFont(11.5);
    tTxt.textColor = timeColor;
    tTxt.centerAlignText();
    tTxt.lineLimit = 1;
    tTxt.minimumScaleFactor = 0.72;

    if (formatted.suffix) {
      const sTxt = col.addText(formatted.suffix);
      sTxt.font = Font.mediumSystemFont(7.5);
      sTxt.textColor = hasPassed && !isTomorrowFajr ? theme.textMuted : theme.textSecondary;
      sTxt.centerAlignText();
      sTxt.lineLimit = 1;
    }

    if (i < slots.length - 1) strip.addSpacer();
  });

  widget.addSpacer(10);

  const trackWrap = widget.addStack();
  trackWrap.layoutHorizontally();
  trackWrap.centerAlignContent();
  trackWrap.addSpacer();
  const trackImg = trackWrap.addImage(kit.drawProgressTrack(progress, 292, 3.5, theme));
  trackImg.imageSize = new Size(292, 3.5);
  trackWrap.addSpacer();

  return widget;
}

// ====================== LOCK SCREEN MODES =========================
function buildLockScreen(kit, theme, state, now, family) {
  const { slots, nextIdx, nextSlot, progress } = state;
  const formatted = formatPrayerClock(nextSlot.date);
  const clockStr = formatted.suffix ? `${formatted.main} ${formatted.suffix}` : formatted.main;
  const countdown = formatCountdown(nextSlot.date - now);

  const widget = new ListWidget();
  if (CONFIG.tapUrl) widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  if (family === "accessoryInline") {
    kit.addSFSymbol(widget, nextSlot.icon, 12, Color.white());
    widget.addText(` ${nextSlot.label} ${clockStr} (${countdown})`);
    return widget;
  }

  widget.addAccessoryWidgetBackground = true;

  if (family === "accessoryCircular") {
    const stack = widget.addStack();
    stack.layoutVertically();
    stack.centerAlignContent();
    kit.addSFSymbol(stack, nextSlot.icon, 12, Color.white());
    const nTxt = stack.addText(nextSlot.label.toUpperCase());
    nTxt.font = Font.boldSystemFont(8);
    nTxt.textOpacity = 0.75;
    nTxt.centerAlignText();
    const cTxt = stack.addText(formatted.main);
    cTxt.font = Font.boldSystemFont(12);
    cTxt.centerAlignText();
    cTxt.lineLimit = 1;
    return widget;
  }

  widget.setPadding(6, 8, 6, 8);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  kit.addSFSymbol(top, nextSlot.icon, 10, Color.white());
  top.addSpacer(4);
  const pLbl = top.addText(nextSlot.label.toUpperCase());
  pLbl.font = Font.boldSystemFont(10);
  top.addSpacer();
  const cLbl = top.addText(`in ${countdown}`);
  cLbl.font = Font.mediumSystemFont(9.5);
  cLbl.textOpacity = 0.75;

  widget.addSpacer(2);

  const mid = widget.addStack();
  mid.layoutHorizontally();
  mid.bottomAlignContent();
  const mainT = mid.addText(clockStr);
  mainT.font = Font.boldSystemFont(15.5);
  mainT.lineLimit = 1;
  mid.addSpacer();
  const afterSlot = slots[(nextIdx + 1) % slots.length];
  const afterFmt = formatPrayerClock(afterSlot.date);
  const afterT = mid.addText(`${afterSlot.label} ${afterFmt.main}`);
  afterT.font = Font.mediumSystemFont(9.5);
  afterT.textOpacity = 0.72;
  afterT.lineLimit = 1;

  widget.addSpacer(4);
  const bar = widget.addImage(kit.drawProgressTrack(progress, 134, 3, theme));
  bar.imageSize = new Size(134, 3);
  return widget;
}

// ====================== MAIN ======================================
const { kit, theme } = await loadKit();
if (CONFIG.autoUpdateScript && kit.maybeSelfUpdate) {
  await kit.maybeSelfUpdate("PrayerTimesAwqaf.js", CONFIG.kitCacheHours);
}
const now = new Date();
const loc = await getLocationSafe();
const schedule = await loadPrayerSchedule(loc, now);
const state = resolvePrayerState(schedule, now);

const family = config.widgetFamily || "medium";
const widget = family.startsWith("accessory")
  ? buildLockScreen(kit, theme, state, now, family)
  : buildMedium(kit, theme, loc, schedule, state, now);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
