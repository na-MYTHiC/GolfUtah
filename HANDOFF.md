# Handoff

Written 31 December 2026, at version v108. The code is the authority; this
is what the code can't tell you. Update it as the work moves on.

- Live app: https://na-mythic.github.io/GolfUtah/
- Repository: `na-MYTHiC/GolfUtah` (public; Pages and Actions are free only
  because it is)

## What the owner wants

Utah tee times that are right, in an app that looks good and is quick to use
on a phone.

How they like the app:

- Dark: near-black with crimson. The light blue and yellow version was
  tried in v100 and turned down, and so was the navy tint the grays had
  until v103. Neutral grays only; `scripts/test-theme.ts` checks.
- Room between things you tap. Nothing cramped at the top.
- No reloading when a day or filter is tapped.
- Pages without clutter: settings stay behind a button, not on the page.
- The version number beside the GolfUtah name. It's how they check that an
  update arrived, so keep it there.
- Accurate times. If something is old or couldn't be checked, say so.

How they like to work:

- Plain language: what changed in the app and what they should see.
- For changes they ask for, go ahead: build, test, push to `main`, confirm
  it's live. No pull requests unless asked.
- Say what couldn't be tested. Send a screenshot when the look changes.
- Ask first about anything that costs money, deletes something, or changes
  what the app is for.

## Where it stands

Working and live. 69 courses: 35 ForeUp, 18 Chronogolf, 11 MemberSports, 4
TeeItUp, 1 GolfPay. Tee times refresh about every ten minutes, for ten days
ahead. In winter only a handful of courses list anything; that's normal, not
a fault.

Recent history:

| Version | What changed |
|---|---|
| v95 | Tee times published on their own instead of by redeploying the site |
| v100 | Front end rebuilt from scratch |
| v101 | Back to near-black and crimson |
| v102 | Text size moved from the page footer to an "Aa" button |
| v103 | One theme from launch to pop-ups, faster opening, "call first" note for Cove View |
| v104 | Version number back beside the name, where the owner checks for updates |
| v105 | Says when a tapped time has gone or a course's times are old, names the course at clubs with two, "Send to your group", quicker taps |
| v106 | Phones and computers always compare against the current launch look; icon addresses change when the icon does |
| v107 | A map of the courses that fit, and a "Finish before dark" filter, both from looking at similar apps |
| v108 | Pushes no longer delay the refresh, resting courses are asked less, phones download only what changed |

## How it works

```
refresh.yml --about every 10 min--> data.yml --> `data` branch (JSON)
                                                      |
push to main --> deploy.yml --> GitHub Pages (app) ---+--> the phone
```

- **data.yml** runs `scripts/build-data.ts`, which asks every booking system
  through `lib/adapters/`, then force-pushes one commit of JSON to `data`.
  The app reads it from raw.githubusercontent.com, which caches 5 minutes.
- **refresh.yml** is the clock. It waits in the `refresh-wait` environment
  and then starts data.yml and itself again. That ten-minute wait is a
  repository setting (Settings, Environments, `refresh-wait`). Leave it on:
  without it the loop stops, and only the hourly schedule is left. Seeing
  many "cancelled" refresh runs is normal.
- **revive.yml** starts refresh.yml again if its loop ever stops, on a
  push or hourly. Before v108 every push restarted the ten minutes.
- **Courses with nothing listed on any of the ten days** are asked for a
  third of their days each run, and in full as soon as one has times
  (`restingDays` in `scripts/build-data.ts`).
- **The phone** asks about the day on screen every two minutes, and fetches
  the other nine only when that one turns out to be newer (`lib/days.ts`).
- **deploy.yml** runs only for code. It tests, builds, deploys, and then
  checks that the live site serves the new version. It also bundles the
  latest tee times as a fallback for when the data branch can't be read.
- MemberSports and TeeItUp allow browsers to ask them directly, so their
  course pages and tapped times check live (`lib/live.ts`). The other three
  can't.

There is no server, no accounts and no database in use. The Prisma and
Postgres code is left from an earlier idea.

### The front end

| Where | What |
|---|---|
| `app/components/tee-times.tsx` | First screen |
| `app/course/[slug]/course-detail.tsx` | One course |
| `app/courses/`, `app/rounds/` | The other two tabs |
| `app/components/course-map.tsx`, `lib/utah-map.ts` | The Map view. Utah is drawn from data in the app: no map service, works offline |
| `app/components/day-ribbon.tsx` | Daylight bar, which is also the time filter |
| `app/components/slot-sheet.tsx` | Tapped time: price, cart, daylight, Book |
| `app/globals.css` | Every colour, as named tokens at the top |
| `lib/theme.ts`, `scripts/gen-icons.ts` | The page colour outside CSS; icons and iPhone launch screens (`npm run icons`) |
| `lib/unconfirmed.ts` | Courses whose listed times need a phone call first |
| `lib/search.ts` | Filtering, sorting, merging 9 and 18 holes into one time |
| `lib/filters.ts`, `lib/boot.ts` | Filters in the address, and the remembered search |
| `lib/days.ts` | All ten days in memory, refreshed when the app is reopened |
| `lib/sun.ts` | Sunrise and sunset, calculated on the phone |
| `public/sw.js` | Offline, and updates reaching installed phones |

What's saved on the phone (localStorage): `golfutah:favorites`, `:rounds`,
`:coords`, `:density`, `:seen`, `:search`, `:ask`.

## Things learned the hard way

- **The site once showed tee times up to 22 hours old while every deploy
  reported success.** The site was being redeployed about 140 times a day
  from an unchanged commit, and Pages stopped publishing after a few
  thousand (the cause is inferred; GitHub doesn't document a limit). That's
  why data and site are separate, and why the deploy checks the live site.
- **Installed apps are resumed, not reloaded.** Anything that should be
  fresh has to refresh on `visibilitychange`, not only on load.
- **Phones keep the launch look they saw when the app was added.** The
  screen with the logo is drawn by the phone, not by the app, so shipping a
  version doesn't change it at once. Android builds it from the manifest's
  `background_color`. Chrome compares at most once a day, when the app is
  opened, then swaps the look only while the app is closed, charging and on
  Wi-Fi. If a swap fails it can wait 30 days. No website can hurry it. v100's
  navy was live for under two hours on 22 December and still reached the
  owner's phone; the fix has been live since. To hurry it by hand:
  `chrome://webapks`, GolfUtah, Update. An iPhone may keep the old one for good.
  Don't tell people to delete and re-add it without a warning: their
  starred courses and rounds are stored in the app and go with it.
- **Keep icon changes small, and give a changed icon a new `?v=`** in
  `public/manifest.json`. Android asks permission first when the picture
  differs by 11% or more (v103's differs by 2.5%), and that holds up colour
  changes too. Chrome on computers may not notice new bytes at an old address.
- **A file stamped now can hold a course read hours ago.** One that can't
  be reached keeps its last answer for up to six hours. Go by the course's
  own `fetchedAt` (`readAt`), not the file's `generatedAt`.
- **Weak signal is worse than none.** Requests hang instead of failing, so
  the service worker serves its kept copy after 3.5 seconds. A copy under
  30 minutes old is shown at once, then replaced (`keptDay`).
- **Some ForeUp courses need a `booking_class`,** or they return a short
  sheet or an empty one. See RUNBOOK.md.
- **MemberSports has no link to a day.** Its page opens on today, and the
  app says so.
- **Booking happens on the course's own site, which never reports back.**
  So the app asks "Did you book it?" and My rounds is kept by hand.

## Tests

- `npm test`: adapters, pacing, service worker, text size, theme, search. Offline.
- `npm run test:browser`: builds, then drives the app in Chromium against a
  saved day of real tee times. `node scripts/browser/run.mjs offline book`
  runs only those parts.

## What to do next

1. **What the owner reports from their phone**, before anything else. Ask
   about dragging the daylight bar, "Near me", and coming back after tapping
   Book: none has been tried on a real iPhone.
2. **Counting users.** The owner asked; nothing was chosen (see below).

## Not done, or not known

- Never tested on a real iPhone, only in Chromium at phone size. That
  includes the launch screens added in v103.
- The weather has only been tested with made-up forecasts.
- Google ratings and reviews appear only if a `GOOGLE_PLACES_API_KEY`
  repository secret exists. The published data had none in December 2026.
- Counting users: GitHub can't. A privacy-friendly counter such as
  GoatCounter was suggested; no decision was made.
- Alerts while the app is closed ("tell me when Saturday opens up") would
  need a server. It's what similar apps are praised for most (Teezy, Fairway
  Finder and Quick Tee Times all sell it), so it's the biggest thing missing.
- The map has only been pinched and dragged in Chromium, not on a phone.
- ForeUp and Chronogolf generally restrict automated access in their terms.
  Worth settling before promoting the app widely.
- An unrelated App Store app is already called "Golf Utah".

## Working on it from a Claude cloud session

Network access is limited by default. The build and all tests work anyway,
and tee times can be read from the `data` branch. Not reachable unless
allowed in the environment's settings: the live site
(`na-mythic.github.io`), the weather (`api.open-meteo.com`), and the booking
systems (`foreupsoftware.com`, `www.chronogolf.com`, `api.membersports.com`,
`phx-api-be-east-1b.kenna.io`, `golfpay.co`). To see how a refresh or deploy
went, read its log with `gh api`.
