import { expect, test } from '@playwright/test';
import { DEMO } from './demo';
import { MISSING, routes } from './routes';
import { expectClean, open, signIn, watch } from './support';

for (const r of routes()) {
  test(`page ${r.kind}: ${r.path}`, async ({ page, context, baseURL }) => {
    if (r.signedIn) await signIn(context);
    const problems = watch(page, baseURL!);
    const res = await open(page, r.path);
    expect(res?.status(), 'status').toBeLessThan(400);
    if (r.signedIn) expect(new URL(page.url()).pathname).not.toMatch(/^\/login/);
    await expect(
      page
        .locator(
          "main:visible, [role='main']:visible, #main-content:visible, [data-testid='cart-layout']:visible, body > div:visible",
        )
        .first(),
    ).toBeVisible();
    expect(await page.title(), 'title').not.toBe('');
    const outbound = await page.$$eval('a[href*="www.brand.example"]', (as) => as.map((a) => a.getAttribute('href')));
    expect.soft(outbound, 'links to www.brand.example').toEqual([]);
    expectClean(problems);
  });
}

for (const p of MISSING) {
  test(`missing page shows "gone out of style": ${p}`, async ({ page, baseURL }) => {
    const problems = watch(page, baseURL!);
    const res = await open(page, p);
    expect(res?.status()).toBe(404);
    await expect(page.getByText(/gone out of style|no longer available/i).first()).toBeVisible();
    expectClean(problems, { failedRequests: [/^404 /], consoleErrors: [/404/] });
  });
}

test("a product page's recommendations all show their picture", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, DEMO.shirt);
  const pictures = page.locator('.product-card img');
  await pictures.evaluateAll((all) => {
    for (const img of all) (img as HTMLImageElement).loading = 'eager';
  });
  expect(await pictures.count()).toBeGreaterThan(20);
  await expect
    .poll(
      () =>
        pictures.evaluateAll((all) =>
          (all as HTMLImageElement[]).filter((img) => !img.complete || !img.naturalWidth).map((img) => img.currentSrc),
        ),
      { timeout: 30_000 },
    )
    .toEqual([]);
  expectClean(problems);
});
