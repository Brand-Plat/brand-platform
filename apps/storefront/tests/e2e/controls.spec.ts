import { expect, test } from '@playwright/test';
import { routes } from './routes';
import { findDeadControls, open, signIn } from './support';

test.describe.configure({ timeout: 15 * 60_000 });

test('the search icon with nothing typed puts you in the search box', async ({ page }) => {
  await open(page, '/women-home');
  await page.getByRole('button', { name: 'Search', exact: true }).first().click();
  await expect(page.getByRole('combobox', { name: 'Search products' }).filter({ visible: true }).first()).toBeFocused();
});

test('header and footer controls', async ({ page }) => {
  const dead = await findDeadControls(page, '/women-home', "header, footer, [role='banner'], [role='contentinfo']");
  expect(dead).toEqual([]);
});

test('signed-in header controls', async ({ page, context }) => {
  await signIn(context);
  const dead = await findDeadControls(page, '/myaccount', "header, [role='banner']");
  expect(dead).toEqual([]);
});

const seen = new Set<string>();
for (const r of routes()) {
  if (!r.signedIn && seen.has(r.kind)) continue;
  seen.add(r.kind);
  test(`controls ${r.kind}: ${r.path}`, async ({ page, context }) => {
    if (r.signedIn) await signIn(context);
    const dead = await findDeadControls(page, r.path);
    expect(dead).toEqual([]);
  });
}
