/**
 * Drives the built app in Chromium the way a phone would: filters, booking,
 * going back, offline, a stalled connection, small screens.
 *
 *   npm run test:browser            build for Pages, then run everything
 *   node scripts/browser/run.mjs day offline     just those, on ./out as built
 *
 * The clock is pinned to 8 AM on 21 Dec 2026 and the tee times are a real
 * copy from that day (fixture.tar.gz), so results don't depend on the
 * season. Weather is made up. Screenshots go in test-results/.
 *
 * `golf.localhost` rather than localhost: the app turns its service worker
 * off on localhost, and browsers treat *.localhost as secure.
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import { serve } from "./server.mjs";

const main = await serve();
const slowServer = await serve();
const BASE = `http://golf.localhost:${main.port}/GolfUtah`;
const SLOW = `http://golf.localhost:${slowServer.port}/GolfUtah`;
const stall = slowServer.stall;
const L = { BASE };

let failures = 0;
const ok = (name, pass, detail = "") => {
  console.log(`${pass ? "ok  " : "FAIL"}  ${name}${pass ? "" : ` :: ${JSON.stringify(detail)}`}`);
  if (!pass) failures++;
};
const vis = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const T = (s) => new Date(s);
mkdirSync("test-results", { recursive: true });
const shot = (p, name) => p.screenshot({ path: `test-results/${name}.png` });

// Claude's cloud machines have a browser here; elsewhere Playwright's own
// is used (npx playwright install chromium).
const preinstalled = "/opt/pw-browsers/chromium";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? (existsSync(preinstalled) ? preinstalled : undefined),
});

async function weather(ctx) {
  await ctx.route("**://api.open-meteo.com/**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    const d = q.get("start_date");
    const hours = [...Array(24).keys()];
    const one = (k) => ({
      hourly: {
        time: hours.map((h) => `${d}T${String(h).padStart(2, "0")}:00`),
        temperature_2m: hours.map((h) => 34 + (k % 9) + Math.round(12 * Math.sin((Math.max(0, h - 7) / 11) * 3.1))),
        precipitation_probability: hours.map(() => (k % 4 === 0 ? 30 : 5)),
        weather_code: hours.map(() => [0, 2, 3, 61][k % 4]),
        wind_speed_10m: hours.map((h) => 3 + ((k * 5 + h) % 19)),
      },
      daily: { sunrise: [`${d}T07:48`], sunset: [`${d}T17:03`] },
    });
    const all = q.get("latitude").split(",").map((_, k) => one(k));
    return r.fulfill({
      json: all.length === 1 ? all[0] : all,
      headers: { "access-control-allow-origin": "*" },
    });
  });
}

async function open({ path = "/", at = "2026-12-21T15:00:00Z", wait = 1200, init, ctx: extra, base = BASE } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    timezoneId: "America/Denver",
    serviceWorkers: "block",
    ...extra,
  });
  await weather(ctx);
  // Tapping Book must never reach a real course.
  await ctx.route(/foreupsoftware|chronogolf|membersports|teeitup|kenna|golfpay/, (r) => r.fulfill({ body: "x" }));
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(`PAGE ${e.message}`));
  p.on("console", (m) => m.type() === "error" && p.errs.push(m.text().slice(0, 300)));
  await p.clock.setFixedTime(new Date(at));
  await p.goto(base + path);
  await p.waitForTimeout(wait);
  return p;
}

const flows = {
 async day(){const p=await open({wait:7000}); const reqs=[];p.on('request',r=>reqs.push(r.url())); await p.evaluate(()=>window.__same=1);
  await p.getByRole('button',{name:/December 23/}).tap(); await p.getByRole('button',{name:'3 players'}).tap(); await p.waitForTimeout(500);
  ok('day+player tap: same page',await p.evaluate(()=>window.__same===1)); ok('day+player tap: only weather requested',reqs.every(u=>/open-meteo|icon/.test(u)),reqs);
  ok('url has both',/date=2026-12-23&players=3/.test(p.url()),p.url());
  await p.goto(L.BASE+'/'); await p.waitForTimeout(900); ok('search restored, day not',p.url().endsWith('/?players=3'),p.url());
  ok('restored in UI',await p.getByRole('button',{name:'3 players'}).getAttribute('aria-pressed')=='true');
  await p.getByRole('link',{name:'Courses'}).tap(); await p.waitForURL(/courses/); await p.getByRole('link',{name:'Tee times'}).tap(); await p.waitForTimeout(600); ok('tab returns with search',/\/\?players=3$/.test(p.url()),p.url()); ok('day: no errors',!p.errs.length,p.errs)},
 async ribbon(){const p=await open({path:'/?date=2026-12-23'}); const s=p.getByLabel('Earliest tee time'); await s.focus(); for(let i=0;i<4;i++) await s.press('ArrowRight'); await p.waitForTimeout(200); ok('keyboard sets start',/from=/.test(p.url()),p.url());
  const box=await p.getByLabel('Latest tee time').boundingBox(); await p.mouse.move(box.x+box.width-22,box.y+box.height/2); await p.mouse.down(); await p.mouse.move(box.x+box.width*0.6,box.y+box.height/2,{steps:8}); ok('no url change mid-drag',!/to=/.test(p.url())); await p.mouse.up(); await p.waitForTimeout(200); ok('drag sets end',/to=/.test(p.url()),p.url());
  await p.getByRole('button',{name:'Midday'}).tap(); ok('preset replaces',/from=12%3A00&to=14%3A59|from=12:00&to=14:59/.test(p.url()),p.url()); await p.getByRole('button',{name:'Midday'}).tap(); ok('preset toggles off',!/from=/.test(p.url()),p.url())},
 async book(){const p=await open({path:'/?date=2026-12-23&players=2'}); await p.context().route(/foreup|chronogolf|membersports|teeitup|golfpay/,r=>r.fulfill({body:'x'}));
  const chip=p.locator('main ul li button.narrow').first(); await chip.tap(); await p.waitForTimeout(300); ok('focus is in the sheet',await p.evaluate(()=>!!document.activeElement.closest('dialog')));
  const link=p.locator('dialog a').first(); const pop=p.context().waitForEvent('page'); await link.tap(); await (await pop).close(); await p.bringToFront();
  await vis(p); await p.waitForTimeout(200); ok('not asked at once',await p.getByText('Did you book').count()==0); await p.clock.setFixedTime(T('2026-12-21T15:03:00Z')); await vis(p); await p.waitForTimeout(300); ok('asked on return',await p.getByText('Did you book').count()==1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.getByRole('button',{name:'Yes, add it'}).tap(); await p.getByRole('link',{name:'My rounds'}).tap(); await p.waitForTimeout(600); ok('listed as booked',await p.getByRole('heading',{name:'Booked'}).count()==1);
  await p.locator('main li button').first().tap(); await p.waitForTimeout(300); await shot(p,'round'); await p.getByLabel('Tee time').fill('09:15'); await p.getByRole('button',{name:'Close'}).tap(); await p.waitForTimeout(200); ok('time corrected',await p.locator('main').getByText('9:15 AM').count()==1); ok('book: no errors',!p.errs.length,p.errs)},
 async back(){const p=await open({path:'/?date=2026-12-23&players=2'}); await p.evaluate(()=>window.scrollTo(0,700)); await p.waitForTimeout(300); const y0=await p.evaluate(()=>scrollY); await p.locator('main ul li a.flex').nth(6).tap(); await p.waitForURL(/course/); await p.waitForTimeout(600); ok('course keeps filters',/players=2/.test(p.url()),p.url()); await p.getByRole('link',{name:'Back'}).tap(); await p.waitForTimeout(700); const y1=await p.evaluate(()=>scrollY); ok('back keeps place',Math.abs(y0-y1)<60,[y0,y1]);
  await p.locator('main ul li a.flex').nth(6).tap(); await p.waitForURL(/course/); await p.waitForTimeout(500); await p.getByRole('button',{name:/December 24/}).tap(); await p.getByRole('link',{name:'Back'}).tap(); await p.waitForTimeout(700); ok('new day carried back',/\/\?date=2026-12-24&players=2/.test(p.url()),p.url()); ok('back: no errors',p.errs.every(e=>/404/.test(e)),p.errs)},
 async offline(){const p=await open({ctx:{serviceWorkers:'allow'},wait:2500}); await p.reload(); await p.waitForTimeout(3000); ok('sw controls',await p.evaluate(()=>!!navigator.serviceWorker.controller)); await p.context().setOffline(true);
  await p.getByRole('button',{name:/December 26/}).tap(); await p.waitForTimeout(400); ok('offline day works',await p.locator('main ul li button.narrow').count()>5); ok('says offline',await p.getByText(/^Offline, times from/).count()==1);
  await p.reload(); await p.waitForTimeout(1500); ok('offline reload with a new query',await p.locator('main ul li button.narrow').count()>5);
  await p.goto(L.BASE+'/course/sand-hollow-resort/').catch(()=>{}); ok('uncached page explains',await p.getByText("You're offline").count()==1, await p.title())},
 async midnight(){const p=await open({at:'2026-12-22T06:58:00Z'}); ok('today is 21',await p.getByRole('button',{name:/^Today December 21/}).getAttribute('aria-pressed')=='true')},
 async resume(){const p=await open({wait:7000}); const reqs=[];p.on('request',r=>/data\//.test(r.url())&&reqs.push(r.url())); await vis(p); await p.waitForTimeout(200); ok('resume at once: no refetch',reqs.length==0,reqs); await p.clock.setFixedTime(T('2026-12-21T15:04:00Z')); await vis(p); await p.waitForTimeout(1500); ok('resume later, nothing new: only this day is asked about',reqs.length==1&&/12-21/.test(reqs[0]),reqs);
  // A new batch is out.
  await p.context().route(/\/data\/2026-.*json/,async r=>{const f=await (await r.fetch({url:r.request().url().replace('golf.localhost','127.0.0.1')})).json();f.generatedAt='2026-12-22T00:40:00Z';r.fulfill({json:f})});
  reqs.length=0; await p.clock.setFixedTime(T('2026-12-21T15:06:00Z')); await vis(p); for(let i=0;i<40&&reqs.length<10;i++) await p.waitForTimeout(200); await p.waitForTimeout(500); ok('something new: every day once, this day first',reqs.length==10&&new Set(reqs).size==10&&/12-21/.test(reqs[0]),reqs)},
 async near(){const p=await open({ctx:{geolocation:{latitude:37.1,longitude:-113.57},permissions:['geolocation']}}); await p.getByRole('button',{name:'All of Utah'}).tap(); await p.getByRole('button',{name:'Near me'}).tap(); await p.waitForTimeout(600); ok('near me sets radius',/radius=30/.test(p.url()),p.url()); await p.getByRole('button',{name:/^Show/}).tap(); ok('distances shown',await p.getByText(/, \d+ mi/).count()>0); ok('label',await p.getByRole('button',{name:'Within 30 mi'}).count()==1)},
 async denied(){const p=await open({}); await p.getByRole('button',{name:'All of Utah'}).tap(); await p.getByRole('button',{name:'Near me'}).tap(); await p.waitForTimeout(600); ok('denied is explained',await p.locator('dialog [role=alert]').count()==1); await p.getByPlaceholder('City or county').fill('Prov'); await p.getByRole('button',{name:/^Provo/}).first().tap(); await p.waitForTimeout(200); ok('city search',/near=Provo&radius=30/.test(p.url()),p.url())},
 async legacy(){const p=await open({path:'/?when=midday&q=St.%20George&county=Washington&sort=price'}); ok('old link lists',await p.locator('main ul li button.narrow').count()>0||await p.getByText('No times fit').count()>0); ok('legacy: no errors',!p.errs.length,p.errs)},
 async failure(){const p=await open({wait:300,path:'/rounds/'}); await p.context().route(/\/data\/.*json/,r=>r.abort()); await p.goto(L.BASE+'/'); await p.waitForTimeout(1200); ok('failure explained',await p.getByText("Tee times didn't load").count()==1); await p.context().unroute(/\/data\/.*json/); await p.getByRole('button',{name:'Try again'}).tap(); await p.waitForTimeout(800); ok('try again works',await p.locator('main ul li button.narrow').count()>3)},
 async sizes(){for(const [w,den] of [[320,'spacious'],[320,null],[360,'spacious'],[768,null]]) for(const path of ['/?date=2026-12-23&near=St.%20George&radius=60&holes=18&maxPrice=80','/?view=time','/?view=map&date=2026-12-23','/courses/','/course/sand-hollow-resort/?date=2026-12-23']){const p=await open({path,wait:700,ctx:{viewport:{width:w,height:700}},init:den?`localStorage.setItem('golfutah:density','${den}')`:undefined});
   const r=await p.evaluate(()=>({over:document.documentElement.scrollWidth-innerWidth, small:[...document.querySelectorAll('button,a,input,summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<43.5||r.width<35)}).map(e=>(e.ariaLabel||e.textContent).slice(0,20)+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)).slice(0,4)})); ok(`fits ${w} ${den||''} ${path.slice(0,14)}`,r.over<=0&&!r.small.length,r); await p.context().close()}},
 async sheets(){const p=await open({path:'/?date=2026-12-23'});
 const f=p.getByRole('button',{name:'Filters'});await f.focus();await p.keyboard.press('Enter');await p.waitForTimeout(300);await p.keyboard.press('Escape');await p.waitForTimeout(300);ok('focus returns',await f.evaluate(e=>e===document.activeElement));
 const s=p.getByLabel('Earliest tee time');await s.evaluate(e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'6');e.dispatchEvent(new Event('input',{bubbles:true}))});
 await p.waitForTimeout(1300);ok('slider settles without events',/from=/.test(p.url()),p.url());
 await p.locator('main ul li button.narrow').first().tap();await p.waitForTimeout(300);await p.context().route(/chronogolf|foreup/,r=>r.fulfill({body:'x'}));const pop=p.context().waitForEvent('page');await p.locator('dialog a').first().tap();await(await pop).close();await p.waitForTimeout(1000);ok('sheet closes after booking',await p.locator('dialog').count()==0)},
 async fromRounds(){const p=await open({path:'/rounds/',init:"localStorage.setItem('golfutah:search','?players=3')"});await p.getByRole('link',{name:'Find a tee time'}).tap();await p.waitForTimeout(700);ok('find a tee time keeps search',/players=3/.test(p.url()),p.url())},
 async empty(){const p=await open({path:'/course/bonneville-golf-course/?date=2026-12-21'});ok('empty day points on',await p.getByRole('button',{name:/^Wednesday, December 23: /}).waitFor({timeout:8000}).then(()=>true,()=>false));
 const q=await open({path:'/course/copper-golf-club/',wait:1800});ok('truly empty says so',await q.getByText('Nothing is listed in the next ten days').count()==1)},
 async stalled(){const p=await open({ctx:{serviceWorkers:'allow'},wait:2500,base:SLOW});await p.reload();await p.waitForTimeout(3000);
  stall(true);try{await p.reload({waitUntil:'commit',timeout:15000});await p.locator('main ul li button.narrow').first().waitFor({timeout:15000});ok('opens on a stalled connection',true)}finally{stall(false)}
  await p.goto(SLOW+'/courses');ok('address without its slash opens',/courses\/$/.test(p.url())&&await p.getByRole('heading',{name:'Courses'}).count()==1,p.url())},
 async kept(){const p=await open({ctx:{serviceWorkers:'allow'},wait:2500});await p.reload();await p.waitForTimeout(3000);
  // The tee times never answer, and the phone's copy is minutes old: shown at once, not after the wait.
  const at=await p.evaluate(async()=>(await (await caches.match('/GolfUtah/data/2026-12-21.json')).json()).generatedAt);await p.clock.setFixedTime(new Date(Date.parse(at)+6e5));
  await p.addInitScript(()=>{const f=window.fetch;window.fetch=(u,o)=>/\/data\//.test(String(u))?new Promise(()=>{}):f(u,o)});
  await p.reload({waitUntil:'commit'});ok('kept times show without the network',await p.getByText(/^Updated /).waitFor({timeout:3000}).then(()=>true,()=>false));
  await p.clock.setFixedTime(new Date(Date.parse(at)+36e5));await p.reload();await p.waitForTimeout(1000);ok('but not once they are old',await p.getByText(/^Old times|^Updated /).count()==0)},
 async taken(){const p=await open({path:'/?date=2026-12-23',wait:7000});
  // The first course's first time sells while its sheet is open, and a second course hasn't been read for hours.
  const slug=await p.locator('main ul li a.flex').first().evaluate(e=>/course\/([^/]+)/.exec(e.href)[1]);const other=await p.locator('main ul li a.flex').nth(3).evaluate(e=>/course\/([^/]+)/.exec(e.href)[1]);
  await p.locator('main ul li button.narrow').first().tap();await p.waitForTimeout(300);ok('a listed time can be booked',await p.locator('dialog a').count()>0&&await p.getByText("isn't listed any more").count()==0);await shot(p,'slot');
  await p.context().route(/2026-12-23\.json/,async r=>{const f=await (await r.fetch({url:r.request().url().replace('golf.localhost','127.0.0.1')})).json();f.generatedAt='2026-12-22T00:40:00Z';for(const c of f.courses){c.fetchedAt=c.slug===other?'2026-12-21T21:00:00Z':f.generatedAt;if(c.slug===slug)c.slots=c.slots.slice(4)}r.fulfill({json:f})});
  await p.clock.setFixedTime(T('2026-12-22T00:42:00Z'));await vis(p);await p.getByText("isn't listed any more").waitFor({timeout:5000}).then(()=>ok('says when a time has gone',true),()=>ok('says when a time has gone',false));ok('and stops offering it',await p.locator('dialog a').count()==0);await shot(p,'taken');
  await p.getByRole('button',{name:'See other times'}).tap();await p.waitForTimeout(200);ok('an old course says so',await p.getByText(/last checked 2:00 PM/).count()==1);await shot(p,'old-course');
  await p.locator('main ul li',{hasText:'last checked 2:00 PM'}).locator('button.narrow').first().tap();await p.waitForTimeout(300);ok('and so does its time',await p.getByText(/Last checked with the course at 2:00 PM/).count()==1);ok('taken: no errors',!p.errs.length,p.errs)},
 async map(){const p=await open({path:'/?date=2026-12-23'});await p.getByRole('button',{name:'Map',exact:true}).tap();await p.waitForTimeout(300);ok('map is in the address',/view=map/.test(p.url()),p.url());
  const map=p.getByRole('group',{name:'Map of courses'});const pins=map.getByRole('button',{name:/from \$|no price|courses around/});const total=async()=>(await pins.evaluateAll(l=>l.map(e=>+(/^(\d+) courses around/.exec(e.ariaLabel)?.[1]??1)))).reduce((a,b)=>a+b,0);
  const said=+(/(\d+) courses?/.exec(await p.locator('main h2[aria-live]').textContent())[1]);ok('every course is on the map',await total()===said,[await total(),said]);await shot(p,'map');
  const shared=await map.getByRole('button',{name:/courses around/}).count();await map.getByRole('button',{name:/courses around/}).first().tap();await p.waitForTimeout(200);ok('a shared pin opens up',await map.getByRole('button',{name:/from \$|no price/}).count()>0,shared);
  await map.getByRole('button',{name:'Show all'}).tap();await p.waitForTimeout(200);ok('show all brings them back',await total()===said,await total());
  await map.getByRole('button',{name:/from \$/}).first().tap();await p.waitForTimeout(300);ok('a pin shows its course',await map.locator('ul > li').count()===1);ok('its pin stays in view',await map.locator('button[aria-pressed=true]').first().evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e}));await shot(p,'map-course');
  await map.locator('ul li button.narrow').first().tap();await p.waitForTimeout(300);ok('and its times open',await p.locator('dialog a').count()>0);await p.keyboard.press('Escape');await p.waitForTimeout(300);
  const b=await map.boundingBox();await map.evaluate(e=>window.__pin=e.querySelector('button[aria-label*="from"]').style.left);await p.mouse.move(b.x+60,b.y+150);await p.mouse.down();await p.mouse.move(b.x+20,b.y+110,{steps:5});await p.mouse.up();await map.getByRole('button',{name:'Zoom in'}).tap();await p.waitForTimeout(200);ok('it drags and zooms',await map.getByRole('button',{name:'Show all'}).count()===1);
  // Two fingers moving apart.
  await map.getByRole('button',{name:'Show all'}).tap();const c=await p.context().newCDPSession(p);const t=(type,d)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+190-d,y:b.y+200,id:1},{x:b.x+190+d,y:b.y+200,id:2}]});
  const wide=()=>map.locator('svg g').first().getAttribute('transform').then(s=>+/scale\(([\d.]+)/.exec(s)[1]);const k0=await wide();await t('touchStart',30);for(let d=40;d<=90;d+=10)await t('touchMove',d);await t('touchEnd');await p.waitForTimeout(200);const k1=await wide();ok('a pinch zooms by as much as the fingers spread',Math.abs(k1/k0-3)<0.2,[k0,k1]);ok('map: no errors',!p.errs.length,p.errs)},
 async light(){const p=await open({path:'/?date=2026-12-23&view=time'});await p.getByRole('button',{name:'Filters'}).tap();await p.getByRole('button',{name:'Finish before dark'}).tap();await p.locator('dialog').getByRole('button',{name:/^Show/}).tap();await p.waitForTimeout(300);ok('before dark is in the address',/light=1/.test(p.url()),p.url());ok('and says it is on',await p.getByRole('button',{name:'Before dark'}).count()===1);ok('no times in the dark',await p.getByText('In the dark').count()===0&&await p.locator('main section li').count()>3)},
 async lost(){const p=await open({path:'/nope/'});ok('wrong address has a way back',await p.getByRole('link',{name:'Find a tee time'}).count()==1);ok('and is in the app\'s colours',await p.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor)=='rgb(13, 13, 15)')},
 async steady(){const p=await open({path:'/rounds/',wait:300});await p.addInitScript(()=>{window.__shift=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.__shift+=e.value}).observe({type:'layout-shift',buffered:true})});
  for(const path of ['/','/course/sand-hollow-resort/?date=2026-12-23']){await p.goto(L.BASE+path);await p.waitForTimeout(1500);const s=await p.evaluate(()=>window.__shift);ok(`opens without jumping ${path.slice(0,8)}`,s<0.1,s)}},
};

const only = process.argv.slice(2);
const unknown = only.filter((n) => !flows[n]);
if (unknown.length) {
  console.error(`No such check: ${unknown.join(", ")}. There are: ${Object.keys(flows).join(", ")}`);
  process.exit(1);
}
await Promise.all(
  Object.entries(flows)
    .filter(([name]) => !only.length || only.includes(name))
    .map(async ([name, run]) => {
      try {
        await run();
      } catch (e) {
        ok(`${name} threw`, false, e.message.slice(0, 400));
      }
    })
);
await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
