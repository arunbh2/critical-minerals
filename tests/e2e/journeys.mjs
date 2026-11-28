// End-to-end journeys against the production build, served the way GitHub
// Pages serves a project site (under /REPO/). Run after `npm run build`.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { start } from './pages-server.mjs';

const PORT = Number(process.env.PORT ?? 4323);
process.env.PORT = String(PORT);
const BASE = (process.env.BASE_PATH ?? '/critical-minerals').replace(/\/$/, '') + '/';
const ORIGIN = process.env.E2E_ORIGIN ?? `http://127.0.0.1:${PORT}`;
const U = (p = '') => `${ORIGIN}${BASE}${p}`;

const results = [];
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log(`PASS  ${name}`); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log(`FAIL  ${name}\n      ${e.message.split('\n')[0]}`); }
}

const server = process.env.E2E_ORIGIN ? null : await start(PORT);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

await step('Nested country page opens directly under the repository path', async () => {
  const res = await page.goto(U('countries/indonesia/'));
  assert.equal(res.status(), 200);
  assert.equal(await page.locator('h1').innerText(), 'Indonesia');
  assert.ok(await page.locator('text=What we know').count());
});

await step('Nested page survives a refresh', async () => {
  const res = await page.reload();
  assert.equal(res.status(), 200);
  assert.equal(await page.locator('h1').innerText(), 'Indonesia');
});

await step('Logo renders and the favicon, touch icon and manifest load', async () => {
  const logo = page.locator('.site-logo');
  const ok = await logo.evaluate((img) => img.complete && img.naturalWidth > 0);
  assert.ok(ok, 'masthead logo did not load');
  assert.match(await logo.evaluate((img) => img.currentSrc), new RegExp(`${BASE}brand/logo-primary\\.svg$`));
  for (const sel of ['link[rel="icon"][type="image/svg+xml"]', 'link[rel="icon"][sizes]', 'link[rel="apple-touch-icon"]', 'link[rel="manifest"]']) {
    const href = await page.locator(sel).first().getAttribute('href');
    assert.ok(href.startsWith(BASE), `${sel} href ${href} lacks base path`);
    const r = await page.request.get(ORIGIN + href);
    assert.equal(r.status(), 200, `${href} returned ${r.status()}`);
  }
});

await step('Logo link returns home', async () => {
  await page.locator('.logo-link').click();
  await page.waitForLoadState();
  assert.equal(new URL(page.url()).pathname, BASE);
  assert.match(await page.locator('h1').innerText(), /Lasting benefits/);
});

await step('Search returns results whose links stay under the base path', async () => {
  await page.goto(U('search/?q=nickel'));
  await page.waitForSelector('#search-results li', { timeout: 10000 });
  const n = await page.locator('#search-results li').count();
  assert.ok(n > 0);
  const href = await page.locator('#search-results li a').first().getAttribute('href');
  assert.ok(href.startsWith(BASE), `result link ${href}`);
  await page.locator('#search-results li a').first().click();
  await page.waitForLoadState();
  assert.equal((await page.request.get(page.url())).status(), 200);
});

await step('Search handles no results with guidance', async () => {
  await page.goto(U('search/?q=zzqqxxnotaword'));
  await page.waitForFunction(() => /No results/.test(document.getElementById('search-status')?.textContent ?? ''));
  assert.ok(await page.locator('#all-pages').isVisible());
});

await step('Search type filter narrows results and lives in the URL', async () => {
  await page.goto(U('search/?q=india&type=Policy+record'));
  await page.waitForSelector('#search-results li');
  const kinds = await page.locator('#search-results li .kicker').allInnerTexts();
  assert.ok(kinds.length > 0 && kinds.every((k) => /policy record/i.test(k)), kinds.join(','));
});

await step('Finance filters reflect the URL, survive reload and back/forward', async () => {
  await page.goto(U('finance/?supports=governance'));
  const visible = () => page.locator('tbody tr:not([hidden])').count();
  const govCount = await visible();
  assert.ok(govCount > 0 && govCount < 5, `governance count ${govCount}`);
  assert.equal(await page.locator('#f-supports').inputValue(), 'governance');
  await page.reload();
  assert.equal(await visible(), govCount);
  await page.selectOption('#f-country', 'indonesia');
  assert.match(page.url(), /country=indonesia/);
  const both = await visible();
  assert.ok(both <= govCount);
  await page.goBack();
  assert.equal(await page.locator('#f-country').inputValue(), '');
  assert.equal(await visible(), govCount);
});

await step('Empty filter result explains itself and offers a reset', async () => {
  await page.goto(U('finance/?state=open'));
  assert.equal(await page.locator('tbody tr:not([hidden])').count(), 0);
  const empty = page.locator('[data-filter-empty]');
  assert.ok(await empty.isVisible());
  assert.match(await empty.innerText(), /Record state: Open opportunity/);
  await empty.locator('[data-filter-reset]').click();
  assert.equal(await page.locator('tbody tr:not([hidden])').count(), 5);
  assert.equal(new URL(page.url()).search, '');
});

await step('No finance record is presented as an open opportunity', async () => {
  await page.goto(U('finance/'));
  const labels = await page.locator('[data-access-status]').allInnerTexts();
  assert.ok(labels.every((l) => !/^Open/.test(l)), labels.join(' | '));
});

await step('Worksheet: keyboard-only journey, inline error, export Markdown and JSON', async () => {
  await page.goto(U('tools/community-benefit/'));
  await page.locator('#ws-place').focus();
  await page.keyboard.type('Example district');
  // Continue without the required activity: a written error beside the field.
  await page.locator('fieldset[data-step="place"] [data-continue]').focus();
  await page.keyboard.press('Enter');
  const err = page.locator('#err-activity');
  assert.ok(await err.isVisible(), 'error not shown');
  assert.match(await err.innerText(), /activity/i);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'ws-activity');
  await page.keyboard.type('Proposed processing plant');
  await page.keyboard.press('Tab'); // to affected groups
  await page.keyboard.type('Fishing households; contract workers');
  await page.locator('fieldset[data-step="place"] [data-continue]').focus();
  await page.keyboard.press('Enter');
  for (const id of ['participation', 'livelihoods', 'workers', 'environment', 'accountability', 'questions']) {
    const fs = page.locator(`fieldset[data-step="${id}"]`);
    await fs.waitFor({ state: 'visible' });
    if (id === 'participation') { await page.locator('#ws-participation_documented').focus(); await page.keyboard.type('Public hearing minutes (March).'); }
    await fs.locator('[data-continue]').focus();
    await page.keyboard.press('Enter');
  }
  await page.locator('#ws-summary').waitFor({ state: 'visible' });
  assert.match(await page.locator('#ws-summary').innerText(), /User-entered material/);
  const [md] = await Promise.all([page.waitForEvent('download'), page.locator('#dl-md').click()]);
  assert.match(md.suggestedFilename(), /^community-benefit-example-district-\d{4}-\d{2}-\d{2}\.md$/);
  const mdText = await readFile(await md.path(), 'utf8');
  assert.match(mdText, /Public hearing minutes/);
  assert.match(mdText, /entered by the user/);
  const [js] = await Promise.all([page.waitForEvent('download'), page.locator('#dl-json').click()]);
  const json = JSON.parse(await readFile(await js.path(), 'utf8'));
  assert.equal(json.score, null);
  assert.equal(json.place, 'Example district');
});

await step('Worksheet drafts are opt-in and deletable', async () => {
  await page.goto(U('tools/community-benefit/'));
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  assert.ok(!(await page.locator('#delete-draft').isVisible()), 'delete button visible with no draft');
  await page.fill('#ws-place', 'Draft place');
  assert.equal(await page.evaluate(() => localStorage.getItem('cm-community-benefit-draft-v1')), null, 'saved without consent');
  await page.check('#save-draft');
  await page.fill('#ws-place', 'Draft place 2');
  assert.match(await page.evaluate(() => localStorage.getItem('cm-community-benefit-draft-v1')), /Draft place 2/);
  await page.reload();
  assert.equal(await page.inputValue('#ws-place'), 'Draft place 2');
  await page.click('#delete-draft');
  assert.equal(await page.evaluate(() => localStorage.getItem('cm-community-benefit-draft-v1')), null);
});

await step('Unknown path returns the 404 page', async () => {
  const r = await page.goto(U('no-such-page/'));
  assert.equal(r.status(), 404);
  assert.match(await page.locator('h1').innerText(), /not found/i);
});

await step('Print uses the monochrome logo', async () => {
  await page.goto(U('countries/india/'));
  await page.emulateMedia({ media: 'print' });
  await page.waitForFunction(() => /logo-mono/.test(document.querySelector('.site-logo').currentSrc));
  await page.emulateMedia({ media: 'screen' });
});

await step('Open data exports and schema load under the base path', async () => {
  for (const p of ['data/finance.json', 'data/schema/finance.schema.json', 'sitemap.xml', 'for-ai.json', '.well-known/security.txt', 'countries/india/index.md', 'packs/india.txt', 'llms.txt', 'site.webmanifest']) {
    const r = await page.request.get(U(p));
    assert.equal(r.status(), 200, p);
  }
  const fin = await (await page.request.get(U('data/finance.json'))).json();
  assert.ok(fin.records.every((r) => r.accessStatusText && r.verificationStatusText));
});

// Funding: precedents never pose as opportunities; amounts stay in native currency.
await step('Funding: hub to award ledger to award to funder, with native currency and no apply link', async () => {
  await page.goto(U('funding/'));
  assert.match(await page.locator('h1').innerText(), /Follow the money/);
  await page.locator('a', { hasText: 'See what has been funded' }).click();
  assert.match(page.url(), /funding\/awards\/$/);
  assert.ok(await page.locator('text=£3,258,348').count(), 'GBP amount kept in original currency');
  await page.locator('a[href$="funding/awards/fcdo-nrgi-emerge/"]').first().click();
  assert.ok(await page.locator('text=it is not an opportunity to apply').count());
  assert.equal(await page.locator('a', { hasText: /apply/i }).count(), 0);
  await page.locator('dd a[href$="organisations/fcdo/"]').first().click();
  assert.ok(await page.locator('#fund-h').count());
  assert.ok(await page.locator('#not-h').count(), 'interpretation paired with what is not established');
});

await step('Funding: filters reset, show an honest empty state and keep state in the URL', async () => {
  await page.goto(U('funding/funders/?type=foundation&access=route'));
  assert.ok(await page.locator('[data-filter-empty]').isVisible(), 'empty state shown');
  await page.locator('[data-filter-empty] [data-filter-reset]').click();
  assert.ok(!(await page.locator('[data-filter-empty]').isVisible()));
  assert.equal(new URL(page.url()).search, '');
  await page.selectOption('#f-relevance', 'adjacent');
  assert.match(page.url(), /relevance=adjacent/);
  const shown = await page.locator('[data-filter-item]:visible').count();
  assert.ok(shown >= 1);
});

await step('Opportunities: a passed deadline closes in the browser and hides the apply link', async () => {
  const p2 = await ctx.newPage();
  await p2.clock.setFixedTime(new Date('2027-01-05T12:00:00Z'));
  await p2.goto(U('opportunities/eiti-kazakhstan-independent-administrator-2026/'));
  assert.match(await p2.locator('[data-op-status]').first().innerText(), /Closed: deadline passed/);
  assert.ok(!(await p2.locator('[data-apply]').isVisible()), 'apply link hidden after the deadline');
  await p2.goto(U('opportunities/dutch-diamonds-partnerships-2026-27/'));
  assert.ok(!(await p2.locator('[data-apply]').isVisible()), 'a forecast is never shown with an apply link');
  await p2.close();
});

await step('Opportunities: a date-only deadline is shown without invented time', async () => {
  await page.goto(U('opportunities/eiti-kazakhstan-independent-administrator-2026/'));
  assert.ok(await page.locator('text=31 December 2026 (closing time not stated)').count());
  const ops = await (await page.request.get(U('data/opportunities.json'))).json();
  assert.ok(ops.records.every((r) => r.statusAsOfBuild && r.lastChecked && r.passages.length));
  const awards = await (await page.request.get(U('data/awards.json'))).json();
  assert.ok(awards.records.every((r) => r.limitations && r.amount.currency));
});

await step('Careers: explorer returns reasons, keeps state in the URL and survives reload', async () => {
  await page.goto(U('careers/explorer/'));
  await page.locator('input[name="x"][value="community-participation"]').check();
  await page.locator('button', { hasText: 'Show matching pathways' }).click();
  assert.match(page.url(), /x=community-participation/);
  assert.ok(await page.locator('[data-results] li').count() >= 1);
  assert.ok(await page.locator('text=Why it appears').first().isVisible());
  await page.reload();
  assert.ok(await page.locator('input[name="x"][value="community-participation"]').isChecked());
  assert.ok(await page.locator('[data-results] li').count() >= 1);
  await page.goto(U('careers/pathways/worker-protection/'));
  assert.ok(await page.locator('text=Regulated work').count());
  assert.ok(await page.locator('text=Not vacancies').count());
});

await step('Dossier: from country page to dossier to a two-page briefing and Markdown download', async () => {
  await page.goto(U('countries/india/'));
  await page.locator('.next-step a').click();
  assert.match(page.url(), /dossiers\/india-/);
  assert.ok(await page.locator('#actors').count(), 'actor map present');
  assert.ok(await page.locator('text=Hypothesis to test').first().count());
  await page.locator('a', { hasText: 'Prepare a two-page briefing' }).click();
  assert.ok(await page.locator('.briefing h1').count());
  const md = await page.request.get(U('dossiers/india-battery-recovery-livelihoods/briefing.md'));
  assert.equal(md.status(), 200);
  assert.match(await md.text(), /## Questions to ask before designing an intervention/);
});

await step('Funding: "What are you trying to finance?" leads to precedents and the briefing builder', async () => {
  await page.goto(U('funding/'));
  await page.locator('a', { hasText: 'What are you trying to finance?' }).first().click();
  await page.locator('a', { hasText: 'Worker protection and occupational health' }).click();
  assert.ok(await page.locator('text=Hypothesis to test, not a confirmed funding package').count());
  await page.locator('a', { hasText: 'Prepare a funding-conversation briefing' }).click();
  await page.selectOption('#b-country', 'indonesia');
  await page.locator('button', { hasText: 'Build the briefing' }).click();
  assert.ok(await page.locator('[data-briefing] h3', { hasText: 'Questions to ask' }).count());
  assert.match(page.url(), /country=indonesia/);
  assert.ok(await page.locator('[data-briefing] section li').count() >= 5);
});

await step('Careers and briefing: counts by kind, and a dated briefing in the feed', async () => {
  await page.goto(U('careers/'));
  assert.ok(await page.locator('.op-counts dt', { hasText: 'Jobs' }).count());
  assert.ok(await page.locator('.op-counts dt', { hasText: 'Tenders for firms' }).count());
  await page.goto(U('briefing/'));
  assert.ok(await page.locator('.brief-items > li').count() >= 3);
  const feed = await (await page.request.get(U('feed.xml'))).text();
  assert.match(feed, /briefing\/2026-11-28\//);
  await page.goto(U('funding/programmes/dutch-diamonds-partnerships/'));
  assert.ok(await page.locator('text=India: agriculture, horticulture, waste management, CRM').count());
});

// Mobile, 360px
const mob = await browser.newContext({ viewport: { width: 360, height: 780 } });
const mp = await mob.newPage();
await step('360px: compact logo, menu opens and Escape returns focus', async () => {
  await mp.goto(U('countries/india/'));
  assert.match(await mp.locator('.site-logo').evaluate((i) => i.currentSrc), /compact-primary\.svg$/);
  assert.ok(!(await mp.locator('#site-nav').isVisible()));
  await mp.locator('.nav-toggle').click();
  assert.ok(await mp.locator('#site-nav').isVisible());
  await mp.keyboard.press('Escape');
  assert.ok(!(await mp.locator('#site-nav').isVisible()));
  assert.equal(await mp.evaluate(() => document.activeElement?.className), 'nav-toggle');
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(sw <= 360, `horizontal scroll ${sw}`);
});
await step('360px: no horizontal scroll on home, finance, worksheet, article', async () => {
  for (const p of ['', 'finance/', 'tools/community-benefit/', 'learn/the-lifecycle/', 'sources/', 'policies/', 'funding/', 'funding/awards/', 'funding/funders/', 'careers/', 'careers/explorer/', 'careers/pathways/community-rights/', 'opportunities/dutch-diamonds-partnerships-2026-27/', 'organisations/rvo/', 'dossiers/', 'dossiers/india-mineral-revenues-community-benefit/', 'dossiers/indonesia-nickel-industrial-parks/briefing/', 'funding/finance-a-change/responsible-recycling/', 'tools/briefing-builder/?country=india&issue=circularity-recovery&purpose=funding', 'briefing/', 'perspectives/']) {
    await mp.goto(U(p));
    const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(sw <= 360, `${p || 'home'} scrollWidth ${sw}`);
  }
});

// No JavaScript: content and sources remain available.
const nojs = await browser.newContext({ javaScriptEnabled: false });
const np = await nojs.newPage();
await step('Without JavaScript: dossier, sources, records and navigation remain available', async () => {
  await np.goto(U('countries/indonesia/'));
  assert.ok(await np.locator('#sources-h').isVisible());
  assert.ok(await np.locator('.site-nav').isVisible());
  await np.goto(U('finance/'));
  assert.equal(await np.locator('tbody tr').count(), 5);
  assert.ok(await np.locator('[data-filter-nojs]').isVisible());
  await np.goto(U('tools/community-benefit/'));
  assert.ok(await np.locator('#ws-place').isVisible());
  assert.ok(await np.locator('fieldset[data-step="questions"]').isVisible(), 'all sections visible without JS');
  await np.goto(U(''));
  assert.ok(await np.locator('.system figcaption').isVisible(), 'context diagram text equivalent visible');
  await np.goto(U('funding/opportunities/'));
  assert.ok(await np.locator('#closed-h').isVisible(), 'closed precedents listed without JS');
  await np.goto(U('careers/explorer/'));
  assert.ok(await np.locator('#all-h').isVisible(), 'explorer rules table available without JS');
});

const axeSource = await readFile(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
for (const [label, ctxp, w] of [['desktop', page, 1280], ['360px', mp, 360]]) {
  await step(`Accessibility scan (axe, WCAG 2.1 AA) at ${label}: home, article, dossier, tracker, worksheet, search`, async () => {
    const problems = [];
    for (const p of ['', 'learn/what-makes-a-mineral-critical/', 'countries/india/', 'finance/', 'tools/community-benefit/', 'search/', 'policies/', 'landscape/', 'funding/', 'funding/funders/', 'funding/awards/', 'funding/opportunities/', 'opportunities/eiti-kazakhstan-independent-administrator-2026/', 'careers/', 'careers/explorer/', 'careers/pathways/circularity/', 'organisations/nrgi/', 'evidence/', 'dossiers/india-battery-recovery-livelihoods/', 'dossiers/indonesia-nickel-industrial-parks/briefing/', 'funding/finance-a-change/', 'funding/finance-a-change/community-participation/', 'tools/briefing-builder/?country=india&issue=value-sharing&purpose=funding', 'briefing/', 'perspectives/']) {
      await ctxp.goto(U(p));
      await ctxp.addScriptTag({ content: axeSource });
      const res = await ctxp.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes[0]?.target?.join(' ') })));
      for (const v of res) problems.push(`${p || 'home'}: ${v.id} (${v.impact}, ${v.n}) ${v.t}`);
    }
    assert.ok(problems.length === 0, problems.join('\n      '));
  });
}

await step('No JavaScript errors during the journeys', async () => {
  assert.deepEqual(consoleErrors.filter((e) => !/404/.test(e)), []);
});

await browser.close();
server?.close();
const failed = results.filter((r) => r[0] === 'FAIL');
console.log(`\n${results.length - failed.length}/${results.length} journeys passed.`);
process.exit(failed.length ? 1 : 0);
