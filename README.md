# Widgery — Monochrome Liquid Glass System for iOS Scriptable

**Author:** https://yassinr.me  
**Repo:** https://github.com/yvs1n/widgery  
**Hosting:** Cloudflare Pages (static HTML/CSS/JS — zero build step)

Widgery hosts a shared Scriptable runtime (`kit/WidgeryKit.js`) and JSON token spec (`spec/design-system.json`) alongside Home Screen and Lock Screen widgets. Updating tokens or styling once in this repo updates every widget on your iPhone automatically on its next 12-hour kit refresh, and gives friends/AI agents a single URL to build exact-matching widgets.

---

## Repository Structure

```text
├── index.html                  # Landing page, fixed previews & one-click Agent Prompt
├── styles.css / app.js         # Dark OKLCH glass site & accessible copy/tab controls
├── _headers                    # Cloudflare Pages CORS + UTF-8 headers
├── llms.txt                    # AI-agent discovery entry point
├── kit/
│   └── WidgeryKit.js           # Hosted Scriptable styling + drawing helpers
├── spec/
│   ├── design-system.json      # Canonical colors, radii, spacing & typography tokens
│   └── AGENT_PROMPT.md         # Copy-paste prompt for AI assistants
└── widgets/
    ├── PrayerTimesAwqaf.js     # Medium + Lock Screen (Sharjah default, UAE Awqaf/AlAdhan)
    ├── TodayWeatherCalendar.js # Medium + Lock Screen (Date, Weather, Month grid, UP NEXT)
    ├── FocusTasksGlass.js      # Small / Medium / Large + Lock Screen (Apple Reminders)
    ├── WeatherGlassSmall.js    # Small + Lock Screen (Current + 4-slot hourly + H/L/RH)
    ├── BatteryNextSmall.js     # Small (Battery %, 2x10 grid, next Calendar event)
    └── BlackboarderExample.js  # Reference template for custom LMS/academic widgets
```

---

## Deploy on Cloudflare Pages

1. Push this folder to `https://github.com/yvs1n/widgery`.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select `yvs1n/widgery`.
3. Build settings:
   - **Framework preset:** `None`
   - **Build command:** *(leave blank)*
   - **Build output directory:** `/`
4. Deploy. If your Cloudflare Pages URL is not `https://widgery.pages.dev`, update `kitUrl` in `widgets/*.js` and `SPEC_URL` in `kit/WidgeryKit.js` to match your domain (the raw GitHub fallback URL already points to `yvs1n/widgery`).

---

## Scriptable Setup on iPhone (Sharjah Default)

1. Copy the files from `widgets/` into **iCloud Drive → Scriptable** (or paste them into Scriptable).
2. Run each script once inside Scriptable to grant **Calendar** (`TodayWeatherCalendar`, `BatteryNextSmall`) and **Reminders** (`FocusTasksGlass`) permissions.
3. Location is disabled by default (`useGPS: false`, fixed to **Sharjah 25.315, 55.3489**) so widgets never stall waiting on GPS. Flip `useGPS: true` anytime if you want live location tracking.
4. For **UAE Awqaf v3 API**, fill in `CONFIG.awqaf` inside `widgets/PrayerTimesAwqaf.js` and reset `minuteOffsets.fajr` from `1` back to `0`.

## Choosing calendars / customising a widget

Scripts self-update every 12h, which overwrites edits inside the script file — so customise with things that survive updates:

- **Calendars:** run `TodayWeatherCalendar` inside the Scriptable app and tap calendars to show/hide them, then **Done**. The choice is saved on-device and also applies to `BatteryNextSmall`.
- **Widget parameter** (long-press widget → Edit Widget → Parameter):
  - `cal:Classes,Personal` — only these calendars · `hide:Birthdays,Holidays` — everything except these
  - `lists:Personal,Uni` — only these reminder lists (`FocusTasksGlass`)
  - `glass:dark` / `glass:clear` / `glass:pure` — background style
  - `max:3; allday:off` — calendar widget event count / all-day events
  - `preview:rectangular` / `preview:circular` / `preview:inline` — run in the app to preview a Lock Screen size (clear it afterwards)

Lock Screen layouts are sized for the real accessory frames: inline = one icon + one short line, circular ≈ 76×76pt centred, rectangular ≈ 172×76pt filled edge to edge.
