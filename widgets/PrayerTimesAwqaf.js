// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: moon;

/**
 * PrayerTimesAwqaf.js — Widgery Hybrid Solar/Lunar Prayer Widget
 * Combines:
 *  - Flowing Aref Ruqaa Arabic calligraphy + large next-prayer timing
 *  - 180-deg Solar/Lunar Half-Clock Horizon Diagram (DrawContext)
 *  - Daylight-proportional 5-interval glass ribbon + 6-prayer technical index
 *  - Linked Lock Screen Rectangular (Half-Clock + Calligraphy), Circular & Inline modes
 *  - 30-day offline monthly prayer cache + 12h remote WidgeryKit & script self-update
 */

const CONFIG = {
  kitUrl: "https://widgery.pages.dev/kit/WidgeryKit.js",
  fallbackKitUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/kit/WidgeryKit.js",
  assetsBaseUrl: "https://widgery.pages.dev/assets/calligraphy/",
  fallbackAssetsBaseUrl: "https://raw.githubusercontent.com/yvs1n/widgery/main/assets/calligraphy/",
  kitCacheHours: 12,
  autoUpdateScript: true,

  glassMode: "ios26-clear", // "ios26-clear" (frosted) | "frosted-dark" | "pure-clear"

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
  { key: "fajr", label: "Fajr", short: "FJR", ar: "\u0635\u0644\u0627\u0629 \u0627\u0644\u0641\u062C\u0631", arShort: "\u0627\u0644\u0641\u062C\u0631", icon: "sun.haze.fill" },
  { key: "sunrise", label: "Sunrise", short: "SUN", ar: "\u0627\u0644\u0634\u0631\u0648\u0642", arShort: "\u0627\u0644\u0634\u0631\u0648\u0642", icon: "sunrise.fill" },
  { key: "dhuhr", label: "Dhuhr", short: "DHR", ar: "\u0635\u0644\u0627\u0629 \u0627\u0644\u0638\u0647\u0631", arShort: "\u0627\u0644\u0638\u0647\u0631", icon: "sun.max.fill" },
  { key: "asr", label: "Asr", short: "ASR", ar: "\u0635\u0644\u0627\u0629 \u0627\u0644\u0639\u0635\u0631", arShort: "\u0627\u0644\u0639\u0635\u0631", icon: "sun.min.fill" },
  { key: "maghrib", label: "Maghrib", short: "MGH", ar: "\u0635\u0644\u0627\u0629 \u0627\u0644\u0645\u063A\u0631\u0628", arShort: "\u0627\u0644\u0645\u063A\u0631\u0628", icon: "sunset.fill" },
  { key: "isha", label: "Isha", short: "ISH", ar: "\u0635\u0644\u0627\u0629 \u0627\u0644\u0639\u0634\u0627\u0621", arShort: "\u0627\u0644\u0639\u0634\u0627\u0621", icon: "moon.stars.fill" },
];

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
const MONTH_CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "widgery_prayer_month_cache.json");
const AWQAF_LOC_CACHE = fm.joinPath(fm.documentsDirectory(), "widgery_awqaf_locations.json");
const AWQAF_TOKEN_CACHE = fm.joinPath(fm.documentsDirectory(), "widgery_awqaf_token.json");
const CALLIG_DIR = fm.joinPath(fm.documentsDirectory(), "widgery_calligraphy");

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
    trackBg: new Color("#FFFFFF", 0.22),
    trackFill: new Color("#FFFFFF", 0.96),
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
        const pad = opts.padding || [3, 8, 3, 8];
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

// ====================== CALLIGRAPHY ASSETS ========================
async function getCalligraphyAsset(assetKey) {
  if (!fm.fileExists(CALLIG_DIR)) fm.createDirectory(CALLIG_DIR);
  const imgPath = fm.joinPath(CALLIG_DIR, `${assetKey}.png`);
  const metaPath = fm.joinPath(CALLIG_DIR, "manifest.json");

  let manifest = null;
  if (fm.fileExists(metaPath)) {
    try { manifest = JSON.parse(fm.readString(metaPath)); } catch (_) {}
  }

  if (!manifest) {
    for (const base of [CONFIG.assetsBaseUrl, CONFIG.fallbackAssetsBaseUrl]) {
      try {
        const req = new Request(`${base}manifest.json`);
        req.timeoutInterval = 4;
        const m = await req.loadJSON();
        if (m && m[assetKey]) {
          manifest = m;
          fm.writeString(metaPath, JSON.stringify(m));
          break;
        }
      } catch (_) {}
    }
  }

  if (!fm.fileExists(imgPath)) {
    for (const base of [CONFIG.assetsBaseUrl, CONFIG.fallbackAssetsBaseUrl]) {
      try {
        const req = new Request(`${base}${assetKey}.png`);
        req.timeoutInterval = 5;
        const img = await req.loadImage();
        if (img) {
          fm.writeImage(imgPath, img);
          break;
        }
      } catch (_) {}
    }
  }

  if (fm.fileExists(imgPath)) {
    try {
      const image = fm.readImage(imgPath);
      const dims = (manifest && manifest[assetKey]) || { width: image.size.width, height: image.size.height };
      return { image, width: dims.width, height: dims.height };
    } catch (_) {}
  }
  return null;
}

// ====================== HELPERS & API =============================
const pad2 = (n) => String(n).padStart(2, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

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

function formatCountdownShort(ms) {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return `-${pad2(hrs)}:${pad2(mins)}`;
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
    const shortMon = h && h.month && h.month.en ? h.month.en.slice(0, 3).toUpperCase() : "";
    days[key] = {
      source: "UAE",
      city: loc.city,
      hijri: h ? `${h.day} ${shortMon}` : "",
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

  if (cache.days && cache.days[todayKey]) return cache.days[todayKey];
  return {
    source: "Offline",
    city: loc.city,
    hijri: "",
    timings: { fajr: "05:31", sunrise: "06:52", dhuhr: "12:13", asr: "15:09", maghrib: "17:32", isha: "18:51" },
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

  const progress = Math.max(0, Math.min(1, (now - prevSlotDate) / Math.max(1, nextSlot.date - prevSlotDate)));
  const allPassedToday = nextIdx === 0 && slots[slots.length - 1].date <= now;
  // Day fraction across the 6-node sky dome [Fajr .. Isha]
  const fajrStart = slots[0].date;
  const ishaEnd = slots[slots.length - 1].date;
  const isNight = now < fajrStart || now >= ishaEnd;
  let domeRatio;
  if (!isNight) {
    domeRatio = (now - fajrStart) / Math.max(1, ishaEnd - fajrStart);
  } else {
    // At night, show night progress approaching Fajr from the left horizon
    domeRatio = progress * 0.12;
  }

  return { slots, nextIdx, nextSlot, progress, domeRatio, isNight, allPassedToday };
}

// ====================== DRAWCONTEXT DIAGRAMS ======================
function strokeSemicircleArc(dc, cx, cy, r, startRad, endRad, steps, dashed = false) {
  for (let i = 0; i < steps; i++) {
    if (dashed && i % 2 === 1) continue;
    const a1 = startRad + (endRad - startRad) * (i / steps);
    const a2 = startRad + (endRad - startRad) * ((i + 1) / steps);
    const p = new Path();
    p.move(new Point(cx + r * Math.cos(a1), cy - r * Math.sin(a1)));
    p.addLine(new Point(cx + r * Math.cos(a2), cy - r * Math.sin(a2)));
    dc.addPath(p);
    dc.strokePath();
  }
}

/**
 * Draws Mockup 4's 180-deg Solar/Lunar Half-Clock Diagram.
 * For Home Screen: renders telemetry time + FJR / DHR / ISH labels.
 * For Lock Screen: renders centered Arabic calligraphy image inside the dome!
 */
function drawHalfClockDial(state, opts) {
  const { width, height, radius, cx, cy, calligraphyAsset, showLabels } = opts;
  const dc = new DrawContext();
  dc.size = new Size(width, height);
  dc.opaque = false;
  dc.respectScreenScale = true;

  // Horizon baseline
  const horiz = new Path();
  horiz.move(new Point(cx - radius - 6, cy));
  horiz.addLine(new Point(cx + radius + 6, cy));
  dc.addPath(horiz);
  dc.setStrokeColor(new Color("#FFFFFF", 0.30));
  dc.setLineWidth(1);
  dc.strokePath();

  // Dotted full 180-deg sky track
  dc.setStrokeColor(new Color("#FFFFFF", 0.20));
  dc.setLineWidth(2);
  strokeSemicircleArc(dc, cx, cy, radius, Math.PI, 0, 48, true);

  // Active solid arc from left horizon (pi) to current orb angle
  const orbAngle = Math.PI * (1 - Math.max(0.02, Math.min(0.98, state.domeRatio)));
  dc.setStrokeColor(new Color("#FFFFFF", 0.94));
  dc.setLineWidth(2.4);
  strokeSemicircleArc(dc, cx, cy, radius, Math.PI, orbAngle, 36, false);

  // 6 prayer node markers along semicircle
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (1 - i / 5);
    const nx = cx + radius * Math.cos(a);
    const ny = cy - radius * Math.sin(a);
    const nr = i === 0 || i === 2 || i === 5 ? 2.4 : 1.9;
    const np = new Path();
    np.addEllipse(new Rect(nx - nr, ny - nr, nr * 2, nr * 2));
    dc.addPath(np);
    dc.setFillColor(a >= orbAngle ? new Color("#FFFFFF", 0.92) : new Color("#FFFFFF", 0.45));
    dc.fillPath();
  }

  // Radial angle vector from center to orb (subtle technical line)
  const ox = cx + radius * Math.cos(orbAngle);
  const oy = cy - radius * Math.sin(orbAngle);
  const vec = new Path();
  vec.move(new Point(cx, cy));
  vec.addLine(new Point(ox, oy));
  dc.addPath(vec);
  dc.setStrokeColor(new Color("#FFFFFF", 0.22));
  dc.setLineWidth(0.9);
  dc.strokePath();

  // Glowing orb halo + solid sun/moon marker
  const halo = new Path();
  halo.addEllipse(new Rect(ox - 6.5, oy - 6.5, 13, 13));
  dc.addPath(halo);
  dc.setFillColor(new Color("#FFFFFF", 0.22));
  dc.fillPath();

  const orb = new Path();
  orb.addEllipse(new Rect(ox - 3.6, oy - 3.6, 7.2, 7.2));
  dc.addPath(orb);
  dc.setFillColor(new Color("#FFFFFF", 0.98));
  dc.fillPath();

  // Center content inside dome
  if (calligraphyAsset && calligraphyAsset.image) {
    const maxW = radius * 1.15;
    const maxH = radius * 0.62;
    const scale = Math.min(maxW / calligraphyAsset.width, maxH / calligraphyAsset.height);
    const iw = calligraphyAsset.width * scale;
    const ih = calligraphyAsset.height * scale;
    dc.drawImageInRect(calligraphyAsset.image, new Rect(cx - iw / 2, cy - ih - 4, iw, ih));
  } else if (showLabels) {
    const fmt = formatPrayerClock(state.nextSlot.date);
    dc.setFont(Font.boldSystemFont(11.5));
    dc.setTextColor(new Color("#FFFFFF", 0.96));
    dc.setTextAlignedCenter();
    dc.drawTextInRect(fmt.main, new Rect(cx - 32, cy - 17, 64, 15));
  }

  if (showLabels) {
    dc.setFont(Font.semiboldSystemFont(7));
    dc.setTextColor(new Color("#FFFFFF", 0.48));
    dc.setTextAlignedCenter();
    dc.drawTextInRect("FJR", new Rect(cx - radius - 10, cy + 3, 20, 10));
    dc.drawTextInRect("DHR", new Rect(cx - 12, cy + 3, 24, 10));
    dc.drawTextInRect("ISH", new Rect(cx + radius - 10, cy + 3, 20, 10));
  }

  return dc.getImage();
}

/**
 * Draws Mockup 5's Daylight/Night Proportional 5-Segment Ribbon.
 */
function drawProportionalRibbon(state, width, height = 7) {
  const { slots, nextIdx, progress, allPassedToday } = state;
  const dc = new DrawContext();
  dc.size = new Size(width, height);
  dc.opaque = false;
  dc.respectScreenScale = true;

  // 5 daytime intervals between the 6 prayer timestamps
  const durations = [];
  for (let i = 0; i < 5; i++) {
    durations.push(Math.max(15, (slots[i + 1].date - slots[i].date) / 60000));
  }
  const totalMins = durations.reduce((a, b) => a + b, 0);
  const gap = 3;
  const usableW = width - gap * 4;
  const activeInterval = allPassedToday ? 0 : Math.max(0, nextIdx - 1);

  let x = 0;
  for (let i = 0; i < 5; i++) {
    const segW = Math.max(14, (durations[i] / totalMins) * usableW);
    const r = height / 2;

    const bg = new Path();
    bg.addRoundedRect(new Rect(x, 0, segW, height), r, r);
    dc.addPath(bg);

    const isDone = !allPassedToday && nextIdx > i + 1;
    const isActive = !allPassedToday && nextIdx === i + 1;

    if (isDone) {
      dc.setFillColor(new Color("#FFFFFF", 0.45));
      dc.fillPath();
    } else if (isActive) {
      dc.setFillColor(new Color("#FFFFFF", 0.20));
      dc.fillPath();
      const fillW = Math.max(height, segW * progress);
      const fg = new Path();
      fg.addRoundedRect(new Rect(x, 0, Math.min(segW, fillW), height), r, r);
      dc.addPath(fg);
      dc.setFillColor(new Color("#FFFFFF", 0.94));
      dc.fillPath();
    } else if (allPassedToday && i === 0) {
      // Night approaching Fajr: highlight leading edge of Fajr segment subtly
      dc.setFillColor(new Color("#FFFFFF", 0.20));
      dc.fillPath();
      const fg = new Path();
      fg.addRoundedRect(new Rect(x, 0, Math.max(height, segW * progress), height), r, r);
      dc.addPath(fg);
      dc.setFillColor(new Color("#FFFFFF", 0.92));
      dc.fillPath();
    } else {
      dc.setFillColor(new Color("#FFFFFF", 0.13));
      dc.fillPath();
    }

    x += segW + gap;
  }

  return dc.getImage();
}

// ====================== HOME SCREEN MEDIUM ========================
function buildMedium(kit, theme, loc, schedule, state, now, fullCallig) {
  const { slots, nextIdx, nextSlot, allPassedToday } = state;
  const fmt = formatPrayerClock(nextSlot.date);
  const cdStr = formatCountdownShort(nextSlot.date - now);

  const widget = new ListWidget();
  kit.applyGlassBackground(widget, CONFIG.glassMode, theme);
  widget.setPadding(12, 14, 11, 14);
  if (CONFIG.tapUrl) widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  // ---------------- TOP ROW: CALLIGRAPHY + BIG TIMING | MOCKUP 4 HALF-CLOCK DIAL ----------------
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  // Left: Arabic Calligraphy + Countdown Pill + Big Timing
  const left = top.addStack();
  left.layoutVertically();

  const calligRow = left.addStack();
  calligRow.layoutHorizontally();
  calligRow.centerAlignContent();

  if (fullCallig && fullCallig.image) {
    const targetH = 27;
    const targetW = Math.round((fullCallig.width / fullCallig.height) * targetH);
    const cImg = calligRow.addImage(fullCallig.image);
    cImg.imageSize = new Size(targetW, targetH);
  } else {
    const arTxt = calligRow.addText(nextSlot.ar);
    arTxt.font = Font.boldSystemFont(20);
    arTxt.textColor = theme.textPrimary;
  }

  calligRow.addSpacer(8);

  const cdPill = kit.addGlassPill(calligRow, theme, { padding: [2.5, 6.5, 2.5, 6.5], radius: 7 });
  const cdTxt = cdPill.addText(cdStr);
  cdTxt.font = Font.boldMonospacedSystemFont(9.5);
  cdTxt.textColor = theme.textPrimary;

  left.addSpacer(3);

  const timeRow = left.addStack();
  timeRow.layoutHorizontally();
  timeRow.bottomAlignContent();
  const bigT = timeRow.addText(fmt.main);
  bigT.font = Font.boldSystemFont(21);
  bigT.textColor = theme.textPrimary;
  timeRow.addSpacer(5);
  const cityMeta = `${fmt.suffix ? fmt.suffix + " \u2022 " : ""}${(schedule.city || loc.city).toUpperCase()}`;
  const subT = timeRow.addText(cityMeta);
  subT.font = Font.semiboldSystemFont(9.5);
  subT.textColor = theme.textSecondary;
  subT.lineLimit = 1;
  subT.minimumScaleFactor = 0.75;

  top.addSpacer();

  // Right: Mockup 4 180-deg Half-Clock Solar/Lunar Diagram
  const dialImg = drawHalfClockDial(state, {
    width: 130,
    height: 66,
    radius: 50,
    cx: 65,
    cy: 53,
    calligraphyAsset: null,
    showLabels: true,
  });
  const dialEl = top.addImage(dialImg);
  dialEl.imageSize = new Size(130, 66);

  widget.addSpacer(7);

  // ---------------- BOTTOM: MOCKUP 5 PROPORTIONAL RIBBON + 6-PRAYER INDEX ----------------
  const ribWrap = widget.addStack();
  ribWrap.layoutHorizontally();
  ribWrap.addSpacer();
  ribWrap.addImage(drawProportionalRibbon(state, 300, 6.5)).imageSize = new Size(300, 6.5);
  ribWrap.addSpacer();

  widget.addSpacer(6);

  const strip = widget.addStack();
  strip.layoutHorizontally();
  strip.centerAlignContent();

  slots.forEach((slot, i) => {
    const isActive = (i === nextIdx && !allPassedToday) || (i === 0 && allPassedToday);
    const hasPassed = slot.date <= now && !(i === 0 && allPassedToday);

    const col = strip.addStack();
    col.layoutVertically();
    col.centerAlignContent();
    col.size = new Size(0, 26);

    const nTxt = col.addText(slot.short);
    nTxt.font = isActive ? Font.boldSystemFont(8) : Font.semiboldSystemFont(8);
    nTxt.textColor = isActive ? theme.textPrimary : hasPassed ? theme.textMuted : theme.textSecondary;
    nTxt.centerAlignText();
    nTxt.lineLimit = 1;

    const pFmt = formatPrayerClock(slot.date);
    const tTxt = col.addText(pFmt.main);
    tTxt.font = isActive ? Font.boldSystemFont(10.5) : Font.semiboldSystemFont(10);
    tTxt.textColor = isActive ? theme.textPrimary : hasPassed ? theme.textMuted : theme.textPrimary;
    tTxt.centerAlignText();
    tTxt.lineLimit = 1;
    tTxt.minimumScaleFactor = 0.72;

    if (i < slots.length - 1) strip.addSpacer();
  });

  return widget;
}

function drawCircularPrayerGauge(state, now) {
  const { nextSlot, progress } = state;
  const fmt = formatPrayerClock(nextSlot.date);
  const cdStr = formatCountdownShort(nextSlot.date - now);

  const dc = new DrawContext();
  dc.size = new Size(64, 64);
  dc.opaque = false;
  dc.respectScreenScale = true;

  const cx = 32;
  const cy = 32;
  const r = 26;
  const startRad = 1.25 * Math.PI;
  const endRad = -0.25 * Math.PI;
  const clamped = Math.max(0.03, Math.min(0.98, progress));
  const curRad = startRad + (endRad - startRad) * clamped;

  dc.setStrokeColor(new Color("#FFFFFF", 0.24));
  dc.setLineWidth(3.2);
  strokeSemicircleArc(dc, cx, cy, r, startRad, endRad, 44, false);

  dc.setStrokeColor(new Color("#FFFFFF", 0.94));
  dc.setLineWidth(3.2);
  strokeSemicircleArc(dc, cx, cy, r, startRad, curRad, 32, false);

  const ox = cx + r * Math.cos(curRad);
  const oy = cy - r * Math.sin(curRad);
  const dot = new Path();
  dot.addEllipse(new Rect(ox - 2.6, oy - 2.6, 5.2, 5.2));
  dc.addPath(dot);
  dc.setFillColor(new Color("#FFFFFF", 1));
  dc.fillPath();

  dc.setFont(Font.boldSystemFont(8));
  dc.setTextColor(new Color("#FFFFFF", 0.78));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(nextSlot.short, new Rect(10, 12, 44, 10));

  dc.setFont(Font.boldSystemFont(14.5));
  dc.setTextColor(new Color("#FFFFFF", 0.98));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(fmt.main, new Rect(6, 22, 52, 18));

  dc.setFont(Font.semiboldMonospacedSystemFont(7.5));
  dc.setTextColor(new Color("#FFFFFF", 0.80));
  dc.setTextAlignedCenter();
  dc.drawTextInRect(cdStr, new Rect(10, 44, 44, 10));

  return dc.getImage();
}

// ====================== LOCK SCREEN MODES (MOCKUP 4) ==============
function buildLockScreen(kit, state, now, family, shortCallig) {
  const { slots, nextIdx, nextSlot } = state;
  const fmt = formatPrayerClock(nextSlot.date);
  const clockStr = fmt.suffix ? `${fmt.main} ${fmt.suffix}` : fmt.main;
  const cdStr = formatCountdownShort(nextSlot.date - now);

  const widget = new ListWidget();
  if (CONFIG.tapUrl) widget.url = CONFIG.tapUrl;
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60 * 1000);

  if (family === "accessoryInline") {
    kit.addSFSymbol(widget, nextSlot.icon, 12, Color.white());
    widget.addText(` ${nextSlot.arShort} ${clockStr} (${cdStr})`);
    return widget;
  }

  widget.addAccessoryWidgetBackground = true;

  if (family === "accessoryCircular") {
    widget.setPadding(0, 0, 0, 0);
    widget.addSpacer();
    const row = widget.addStack();
    row.layoutHorizontally();
    row.addSpacer();
    row.addImage(drawCircularPrayerGauge(state, now)).imageSize = new Size(68, 68);
    row.addSpacer();
    widget.addSpacer();
    return widget;
  }

  // Optimized Rectangular: Half-clock dome cradling Arabic calligraphy on left | Nearest Prayer Time on right
  widget.setPadding(7, 10, 7, 11);
  const root = widget.addStack();
  root.layoutHorizontally();
  root.centerAlignContent();

  const domeImg = drawHalfClockDial(state, {
    width: 84,
    height: 56,
    radius: 34,
    cx: 42,
    cy: 46,
    calligraphyAsset: shortCallig,
    showLabels: false,
  });
  root.addImage(domeImg).imageSize = new Size(84, 56);

  root.addSpacer();

  const right = root.addStack();
  right.layoutVertically();

  const topLbl = right.addText(`${nextSlot.short} \u2022 ${cdStr}`);
  topLbl.font = Font.boldSystemFont(8.5);
  topLbl.textOpacity = 0.78;
  topLbl.rightAlignText();
  topLbl.lineLimit = 1;

  const bigTime = right.addText(clockStr);
  bigTime.font = Font.boldSystemFont(15);
  bigTime.rightAlignText();
  bigTime.lineLimit = 1;
  bigTime.minimumScaleFactor = 0.75;

  const afterSlot = slots[(nextIdx + 1) % slots.length];
  const afterFmt = formatPrayerClock(afterSlot.date);
  const afterStr = afterFmt.suffix ? `${afterFmt.main} ${afterFmt.suffix}` : afterFmt.main;
  const sub = right.addText(`${afterSlot.short} ${afterStr}`);
  sub.font = Font.mediumSystemFont(8.5);
  sub.textOpacity = 0.70;
  sub.rightAlignText();
  sub.lineLimit = 1;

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

const [fullCallig, shortCallig] = await Promise.all([
  getCalligraphyAsset(`full_${state.nextSlot.key}`),
  getCalligraphyAsset(`short_${state.nextSlot.key}`),
]);

const family = (!config.runsInWidget && PARAM_PREVIEW) || config.widgetFamily || "medium";
const widget = family.startsWith("accessory")
  ? buildLockScreen(kit, state, now, family, shortCallig)
  : buildMedium(kit, theme, loc, schedule, state, now, fullCallig);

await presentWidget(widget, family, "medium");
Script.complete();
