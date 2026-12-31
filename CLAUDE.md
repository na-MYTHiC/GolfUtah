# GolfUtah

Utah tee times in one place: a static Next.js app on GitHub Pages, with tee
times refreshed by GitHub Actions. Read `HANDOFF.md` for where the work
stands, what the owner wants and what to do next, and `RUNBOOK.md` before touching courses or adapters.

## Shipping

Push to `main` deploys. For every change to the app:

1. Bump `APP_VERSION` in `lib/version.ts`. Without it, installed phones keep
   the old build: the service worker is stamped with it.
2. `npx tsc --noEmit && npx eslint app lib && npm test && npm run test:browser`
3. Look at it: a 390x844 screenshot of what changed. Passing tests don't
   mean it looks right.
4. Push, then confirm the deploy run's "Check the site is serving this
   version" step passed. A green deploy alone has lied before.

## Rules

- Never publish tee times by redeploying the site. They go to the `data`
  branch through `data.yml`. Don't merge the two workflows.
- `data` is force-pushed by a robot. Never commit to it.
- Sizes in `rem`, never `px`: the text size setting depends on it, and
  `scripts/test-density.ts` enforces it.
- Colours come from the tokens in `app/globals.css`: neutral grays and
  crimson, no blue. `scripts/test-theme.ts` enforces it.
- Filters change the address with `history.replaceState`, never the router.
- Prices are cents and may be null. Null means unknown: say so, never guess
  and never treat it as cheap.
- Dates are Utah's, not the phone's. Use `lib/now.ts` and `lib/format.ts`.
- Keep every `golfutah:*` localStorage key and its shape. People's starred
  courses and rounds live only there.
- Be honest on screen: closed, couldn't check, and filtered out are three
  different messages.
- Go easy on the booking systems. The pacing in `lib/adapters/http.ts` is
  there because Chronogolf refuses requests past a budget, which once left
  seven of the ten days empty while every build reported success.
- This repository is public. No keys, and nothing personal.
