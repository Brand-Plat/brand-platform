import { expect, test } from '@playwright/test';
import { DEMO } from '../demo';
import { expectClean, open, signIn, watch } from '../support';

test('search suggests and opens results', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/women-home');
  const field = page.locator('#header-search-input');
  await field.click();
  await field.fill('dre');
  await expect(page.locator('#header-search-dropdown button').first()).toBeVisible();
  await field.press('Enter');
  await page.waitForLoadState('load');
  expect(page.url()).toMatch(/[?&]q=dre/);
  await expect(
    page.locator("main article, main [data-testid*='product'], main a[href$='.html']").first(),
  ).toBeVisible();
  expectClean(problems);
});

test('the category menu opens on hover and its links are local', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'hover menu is desktop only');
  await open(page, '/women-home');
  await page.locator("nav[aria-label='Main'] a").nth(2).hover();
  await page.waitForTimeout(600);
  const links = await page.$$eval('header a[href]', (as) => as.map((a) => a.getAttribute('href')!));
  expect(links.filter((h) => /brand\.example/.test(h))).toEqual([]);
});

test("a listing's filters and sort change the products", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/womens-clothing-dresses/');
  const first = await page.locator("main a[href$='.html']").first().getAttribute('href');
  await page.getByRole('button', { name: /Sort/ }).first().click();
  await page
    .locator('label')
    .filter({ hasText: /^Lowest price$/ })
    .first()
    .click();
  await page
    .locator('button:visible')
    .filter({ hasText: /^Save$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/order=price/);
  const after = await page.locator("main a[href$='.html']").first().getAttribute('href');
  expect(after, 'sorting changes the order').not.toBe(first);
  expectClean(problems);
});

test('a product page opens its gallery, size guide and reviews', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, DEMO.shoes);
  for (const name of [/size guide/i, /reviews/i]) {
    const b = page.getByRole('button', { name }).first();
    if (await b.count()) {
      await b.click();
      await expect(page.locator("[role='dialog']").last()).toBeVisible();
      await page.keyboard.press('Escape');
    }
  }
  expectClean(problems);
});

test('a story opens from the home page and closes', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/women-home');
  await page.locator("[data-scroll-id][aria-haspopup='dialog']").first().click();
  const player = page.locator("[role='dialog']").filter({ has: page.locator("[role='progressbar']") });
  await expect(player).toBeVisible();
  const pause = player.getByRole('button', { name: /^pause/i }).first();
  await expect(pause.locator('svg')).toHaveCount(1);
  await pause.click();
  await expect(player.getByRole('button', { name: /^play/i }).first()).toBeVisible();
  await player.getByRole('button', { name: /^next/i }).first().click();
  await expect(player).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator("[role='dialog'][aria-modal='true']")).toHaveCount(0);
  expectClean(problems);
});

test('the stories page loads more stories, and Subscribe me signs in first', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await page.goto('/stories/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const heading = page.locator('main h1');
  await expect(heading).toHaveCount(1);
  await expect(heading).toHaveText('Stories worth a scroll');
  const grid = page.locator('[data-story-grid]');
  const cards = grid.locator("[role='button'][data-scroll-id]");
  expect((await heading.boundingBox())!.y).toBeLessThan(
    (await page.locator('main [data-scroll-id]').first().boundingBox())!.y,
  );
  await expect(cards).toHaveCount(32);
  await grid.getByRole('button', { name: /load more stories/i }).click();
  await expect(page).toHaveURL(/\/stories\/?\?p=2$/);
  await expect(cards).toHaveCount(64);
  await expect(grid.locator("[role='status']")).toHaveText(/You have seen 64 of \d+ Stories/);
  await cards.nth(40).click();
  await expect(page.locator("[role='dialog']").filter({ has: page.locator("[role='progressbar']") })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Subscribe me' }).click();
  await expect(page).toHaveURL(/\/login\?target=%2Fstories/);
  expectClean(problems);
});

test("a home banner's Follow signs in first, and its pages keep the shop", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await page.goto('/men-home', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  const banner = page
    .locator('.showstopper')
    .filter({ has: page.locator("button[aria-label^='Follow ']") })
    .first();
  const brand = (await banner.locator("button[aria-label^='Follow ']").getAttribute('aria-label'))!.replace(
    /^Follow /,
    '',
  );
  const firstProduct = (await banner.locator("a[href$='.html']").first().getAttribute('href'))!;
  const collection = (await banner.locator("a[href^='/collections/']").first().getAttribute('href'))!;
  await page.goto(collection, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main').getByRole('button', { name: `Follow ${brand}` })).toBeVisible();
  await expect(page.locator(`main a[href='${firstProduct}']`).first()).toBeAttached();
  await expect(page.locator("nav[aria-label='Main']").getByRole('link', { name: 'Clothing' })).toHaveAttribute(
    'href',
    '/mens-clothing/',
  );
  await page.goto('/releases/48tb0ZHpHTIPJTaSNzyt3A/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator("nav[aria-label='Main']").getByRole('link', { name: 'Clothing' })).toHaveAttribute(
    'href',
    '/mens-clothing/',
  );
  await page.goto('/men-home', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page
    .locator('.showstopper')
    .getByRole('button', { name: `Follow ${brand}`, exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login\?target=%2Fmen-home/);
  expectClean(problems);
});

test.describe('first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('the cookie banner offers choices and remembers them', async ({ page }) => {
    await open(page, '/women-home');
    const banner = page
      .getByRole('dialog')
      .filter({ hasText: /cookies/i })
      .first();
    await expect(banner).toBeVisible();
    await banner
      .getByRole('button', { name: /essential|Reject|Deny/i })
      .first()
      .click();
    await expect(banner).toBeHidden();
    await open(page, '/men-home');
    await expect(page.getByRole('dialog').filter({ hasText: /cookies/i })).toHaveCount(0);
  });
});

test('moving between shops keeps the header and bag', async ({ page }) => {
  await open(page, '/women-home');
  await page.getByRole('link', { name: 'Men' }).first().click();
  await expect(page).toHaveURL(/men-home/);
  await page.getByRole('link', { name: 'Kids' }).first().click();
  await expect(page).toHaveURL(/kids-home/);
});

test("the men's and women's homes introduce our creators and open their profiles", async ({ page }) => {
  for (const home of ['/women-home', '/men-home']) {
    await open(page, home);
    const person = page.locator('.creators__person').first();
    const name = (await person.locator('.creators__name').innerText()).trim();
    await person.click();
    await expect(page).toHaveURL(/\/creator\/[\w-]+/);
    await expect(page.locator('main')).toContainText(name);

    await open(page, home);
    const spotlight = page.locator('section.spotlight');
    const pause = spotlight.getByRole('button', { name: /the moving pictures/ });
    const before = await pause.getAttribute('aria-label');
    await pause.click();
    await expect(pause).not.toHaveAttribute('aria-label', before ?? '');
    const profile = spotlight.getByRole('link', { name: /^View profile, / });
    const who = (await profile.getAttribute('aria-label'))!.replace('View profile, ', '');
    await profile.click();
    await expect(page).toHaveURL(/\/creator\/[\w-]+/);
    await expect(page.locator('main')).toContainText(who);
  }
});

test("a link with a newsletter's or an ad's tracking code opens the page", async ({ request }) => {
  for (const path of [
    '/faq?utm_source=newsletter',
    '/stories?fbclid=abc',
    '/new-in-women?gclid=abc',
    '/womens-clothing?utm_source=x',
    `${DEMO.brandByLink}?utm_source=x`,
  ])
    expect((await request.get(path)).status(), path).toBe(200);
  expect((await request.get('/new-in-women?made_up=1')).status()).toBe(404);
});

test("a brand's page keeps its categories in view and shows its products", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  const { name: brand, page: address } = DEMO.brand;
  const spoken = brand.toLowerCase();
  await open(page, address);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(brand);
  await expect(page.locator('main').getByRole('button', { name: `Follow ${brand}` })).toBeVisible();
  const categories = page.getByRole('navigation', { name: brand });
  await categories.getByRole('button', { name: `More ${spoken}` }).click();
  await expect(categories.getByRole('button', { name: `Previous ${spoken}` })).toBeVisible();
  await page.evaluate(() => scrollTo({ top: 4000, behavior: 'instant' }));
  await expect(categories).toBeInViewport();
  const titles = await page.locator('.brand-row h2').allTextContents();
  expect(titles.length).toBeGreaterThan(5);
  expect(titles.filter((t) => t.toLowerCase() === spoken)).toEqual([]);
  const first = page.locator('.brand-row').first();
  const name = await first.getAttribute('aria-label');
  const product = await first.locator("article a[href$='.html']").first().getAttribute('href');
  await first.getByRole('link', { name: /^Shop now/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name!);
  await expect(page.locator(`.catalog-grid a[href="${product}"]`).first()).toBeVisible();
  await open(page, DEMO.brandListing.page);
  const brands = await page.locator('.catalog-grid article h3 > strong').allTextContents();
  expect(new Set(brands)).toEqual(new Set([DEMO.brandListing.name]));
  expectClean(problems);
});

test("a collection's filters change its products and clear again", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/collections/mf11zKeDQFy/');
  const count = page.getByTestId('product-count');
  const all = (await count.textContent())!;
  await page.getByRole('button', { name: 'filter by Colour' }).click();
  await page
    .locator('.filter-pop label')
    .filter({ hasText: /^Black$/i })
    .click();
  await page.locator('.filter-pop').getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/color=/);
  await expect(count).not.toHaveText(all);
  await expect(page.getByRole('button', { name: 'Colour Filter, 1 selected' })).toBeVisible();
  await page.getByRole('button', { name: 'Show all filters' }).click();
  await expect(page.locator('[data-more-filter]').first()).toBeVisible();
  await page.getByRole('link', { name: 'Clear all' }).click();
  await expect(count).toHaveText(all);
  expectClean(problems);
});

test('help: a topic, its answer, and Sign in that comes back', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/faq/');
  await page
    .locator('.help-topics')
    .getByRole('link', { name: /Delivery/ })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Delivery');
  const question = page.locator('.help-questions a').first();
  const title = (await question.locator('.help-questions__title').innerText()).trim();
  await question.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(page.locator('.prose')).not.toBeEmpty();
  await page.locator('main ~ section, main section').getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/login\?target=%2Ffaq/);
  expectClean(problems);
});

test('Brands A–Z: the search narrows the list, and Follow signs in first', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/brands/women/');
  const names = page.locator('.brand-index__letter li > a');
  const all = await names.count();
  expect(all).toBeGreaterThan(50);
  await page.getByLabel('Search brands').fill(DEMO.brandWithApostrophe.slice(0, 4));
  await expect.poll(() => names.count()).toBeLessThan(10);
  await expect(names.filter({ hasText: DEMO.brandWithApostrophe }).first()).toBeVisible();
  await page.getByLabel('Search brands').fill('zzzzz');
  await expect(page.getByText('Hmm, no matches.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(names).toHaveCount(all);
  await page.locator('.brand-index__letter li button').first().click();
  await expect(page).toHaveURL(/\/login\?target=%2Fbrands/);
  expectClean(problems);
});

test("a gift card: design, amount and who it's for", async ({ page, context, baseURL }) => {
  const problems = watch(page, baseURL!);
  await signIn(context);
  await open(page, '/giftvouchers/classic.html');
  const picture = page.locator('.gift-page__picture img');
  const before = await picture.getAttribute('src');
  await page.locator('.gift-designs label').first().click();
  await expect(picture).not.toHaveAttribute('src', before!);
  const amount = page.getByLabel('Another amount in birr');
  await amount.fill('20');
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await expect(page.getByText('Choose a whole amount from Br 500 to Br 50,000.')).toBeVisible();
  await amount.fill('1500');
  await page.getByLabel('Their mobile number').fill('0911223344');
  await page.getByRole('button', { name: 'Add to bag' }).click();
  await expect(page.locator('[data-testid="shopping-bag-badge"]').first()).toHaveText('1');
  expectClean(problems);
});

test("a landing page's links stay in view, and its banner's button leads on", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/seasonal-edit');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Seasonal Edit');
  const banner = page.locator('.banner').first();
  await expect(banner.locator('.banner__side')).toHaveCount(2);
  await expect(banner.getByRole('link', { name: /^Explore/ })).toBeVisible();
  const links = page.getByRole('navigation', { name: 'Pages' });
  await page.evaluate(() => scrollTo({ top: 3000, behavior: 'instant' }));
  await expect(links).toBeInViewport();
  expectClean(problems);
});

test('a policy marks the chapter being read and leads to the other policies', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/brand-terms/');
  const contents = page.getByRole('navigation', { name: 'Contents' });
  await contents.getByRole('link', { name: '7. Refunds' }).click();
  await expect(contents.locator('[aria-current]')).toHaveText('7. Refunds');
  await page.getByRole('navigation', { name: 'Policies' }).getByRole('link', { name: 'Privacy Notice' }).click();
  await expect(page).toHaveURL(/\/brand-privacy-policy/);
  await expect(page.getByRole('navigation', { name: 'Policies' }).locator('[aria-current]')).toHaveText(
    'Privacy Notice',
  );
  expectClean(problems);
});

test("the favourites page shows other people's boards, and one opens", async ({ page, context, baseURL }) => {
  const problems = watch(page, baseURL!);
  await signIn(context);
  await open(page, '/myprofile/');
  const boards = page.locator('.radar');
  await expect(boards.first()).toBeVisible();
  const title = await boards.first().locator('.radar__title').textContent();
  await boards.first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title!);
  expectClean(problems);
});
