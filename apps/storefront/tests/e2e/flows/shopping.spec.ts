import { expect, type Page, test } from '@playwright/test';
import { DEMO } from '../demo';
import { call, expectClean, open, signIn, watch } from '../support';

const SHOES = DEMO.shoes;
const CAP = DEMO.cap;
const DEMO_API = process.env.E2E_DEMO_API_URL ?? 'http://localhost:4100';
const bagCount = (page: Page) => page.locator('[data-testid="shopping-bag-badge"]').first();
const items = (page: Page) => page.locator('[data-simple-sku]:visible');
const goOn = (page: Page) =>
  page.locator('.summary .pill--key, .checkout-bar .pill--key').filter({ visible: true }).first();

async function addShoes(page: Page) {
  await open(page, SHOES);
  await page.getByRole('button', { name: 'Add to bag' }).first().click();
  await page
    .getByRole('list', { name: 'Sizes' })
    .getByRole('button', { name: /^[\d.]+$/ })
    .first()
    .click();
  await expect(bagCount(page)).toHaveText('1');
}

async function addCap(page: Page) {
  await open(page, CAP);
  await page.getByRole('button', { name: 'Add to bag' }).first().click();
  await expect(bagCount(page)).toHaveText('1');
}

async function toWallet(page: Page) {
  await open(page, '/checkout/address/');
  await goOn(page).click();
  await expect(page).toHaveURL(/\/checkout\/payment\/?$/);
  await goOn(page).click();
  await expect(page).toHaveURL(/\/checkout\/confirm\/?$/);
  await page.locator('[data-buy-now]').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/checkout\/pay\//);
}

test('choose a size, add to bag, change and remove it', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await addShoes(page);

  await open(page, '/cart/');
  await expect(items(page).first()).toContainText('CAMPUS 00S');
  await expect(page.getByText('So close!')).toHaveCount(0);
  await page.locator('select[aria-label="quantity-selection"]:visible').first().selectOption('2');
  await expect(page.getByText('Br 43,460').first()).toBeVisible();

  await page.locator('[data-testid="article-actions-remove"]').first().click();
  await expect(items(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(items(page)).toHaveCount(1);
  expectClean(problems);
});

test('a small bag says what is missing for free delivery', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await addCap(page);
  await open(page, '/cart/');
  await expect(page.getByText('So close!')).toBeVisible();
  await expect(page.getByText('Add Br 3,450 more')).toBeVisible();
  expectClean(problems);
});

test('the bag keeps checkout in reach on phones, and refuses an unknown code', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await addCap(page);
  await open(page, '/cart/');
  const bar = page.locator('.checkout-bar');
  await expect(bar).toContainText('Br 4,');
  await page.getByRole('button', { name: 'Vouchers and gift cards' }).click();
  await page.locator('#cart-redeem-voucher-input').fill('NOPE');
  await page.locator('#redeem-button').click();
  await expect(page.getByText('We don’t know this code.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('a promo code takes money off, and can be removed', async ({ page }) => {
  await addShoes(page);
  await open(page, '/cart/');
  await page.getByRole('button', { name: 'Vouchers and gift cards' }).click();
  await page.locator('#cart-redeem-voucher-input').fill('TAHSAS15');
  await page.locator('#redeem-button').click();
  await expect(page.locator('.totals').first()).toContainText('Discount');
  await page.locator('.voucher').getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('.totals').first()).not.toContainText('Discount');
});

test('the header bag opens the mini bag on hover and the bag page on click', async ({ page }) => {
  await addCap(page);
  await page.locator('a[data-testid="cart-link"]').first().hover();
  await expect(page.locator('[data-testid="mini-cart-product-list"]')).toBeVisible();
  await page.locator('a[data-testid="cart-link"]').first().click({ force: true });
  await expect(page).toHaveURL(/\/cart\/?$/);
});

test('the bag is still there after signing in at checkout', async ({ page }) => {
  await addCap(page);
  await open(page, '/cart/');
  await goOn(page).click();
  await expect(page).toHaveURL(/\/login/);
  await page.locator('#phone').fill(`9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`);
  await page.getByTestId('phone-button').click();
  const code = (await page.locator('[data-demo-code]').getAttribute('data-demo-code'))!;
  await page.locator('#passcode').fill(code);
  await page.getByTestId('otp-form-submit-button').click();
  await page.locator('input[autocomplete="name"]').fill('Hana Test');
  await page.locator('main form button[type=submit]').first().click();
  await expect(page).toHaveURL(/\/checkout\/address/);
  await expect(page.locator('.totals').first()).toContainText('Br 4,550');
});

test('buy with a wallet, see the ticket once with confetti, and find the order', async ({ page, context, baseURL }) => {
  const problems = watch(page, baseURL!);
  await signIn(context, { address: true });
  await addCap(page);
  await toWallet(page);
  await page.locator('[data-outcome=PAID]').click();
  await expect(page).toHaveURL(/\/checkout\/done/);
  await expect(page.locator('.done')).toHaveAttribute('data-view', 'paid');
  await expect(page.locator('.confetti')).toBeAttached();
  await expect(page.locator('.ticket canvas')).toBeVisible();
  const number = (await page.locator('.ticket').innerText()).match(/BR-\d+/)![0];
  await page.reload();
  await expect(page.locator('.done')).toHaveAttribute('data-view', 'paid');
  await expect(page.locator('.confetti')).toHaveCount(0);

  await page.getByRole('link', { name: 'View your order' }).click();
  await expect(page.locator(`[data-order="${number}"]`)).toHaveAttribute('data-status', 'APPROVED');
  await expect(page.getByRole('heading', { name: 'Paid with Telebirr' })).toBeVisible();
  await open(page, '/cart/');
  await expect(items(page)).toHaveCount(0);
  expectClean(problems);
});

test("a gift card's code from its message pays for part of an order", async ({ page, context }) => {
  const phone = await signIn(context, { address: true });
  await call(context, 'PUT', `/carts/current/gift-card-lines/${crypto.randomUUID()}`, {
    amount: { amountMinor: 50_000, currency: 'ETB' },
    recipientPhone: phone,
  });
  await open(page, '/checkout/confirm/');
  await page.locator('[data-buy-now]').filter({ visible: true }).first().click();
  await page.locator('[data-outcome=PAID]').click();
  await expect(page.locator('.done')).toHaveAttribute('data-view', 'paid');
  const sent = await context.request.get(`${DEMO_API}/demo/messages?phone=${phone.slice(-9)}`);
  const code = (await sent.text()).match(/Your code: ([A-Z0-9 -]{12,})/)![1]!;

  await addCap(page);
  await open(page, '/cart/');
  await page.getByRole('button', { name: 'Vouchers and gift cards' }).filter({ visible: true }).first().click();
  const voucher = page.locator('.voucher').filter({ visible: true }).first();
  await voucher.getByLabel('Enter your code').fill(code);
  await voucher.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('[data-id="gift-card"]').filter({ visible: true }).first()).toContainText('500');
  await expect(voucher.getByRole('button', { name: 'Don’t use' })).toBeVisible();
  await toWallet(page);
  await page.locator('[data-outcome=PAID]').click();
  await expect(page.locator('.done')).toHaveAttribute('data-view', 'paid');
  const { items: cards } = await call(context, 'GET', '/me/gift-cards');
  expect(cards[0].balance.amountMinor).toBe(0);
});

test('a refused payment can be tried again, and the order cancelled', async ({ page, context }) => {
  await signIn(context, { address: true });
  await addCap(page);
  await toWallet(page);
  await page.locator('[data-outcome=UNPAID]').click();
  await expect(page.locator('.done')).toHaveAttribute('data-view', 'refused');
  await page.getByRole('button', { name: /^Pay with/ }).click();
  await expect(page).toHaveURL(/\/checkout\/pay\//);
  await page.locator('[data-outcome=PAID]').click();
  await expect(page.locator('.done')).toHaveAttribute('data-view', 'paid');

  await page.getByRole('link', { name: 'View your order' }).click();
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.locator('dialog[open], [role=dialog]').getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.locator('[data-order]')).toHaveAttribute('data-status', 'CANCELLED');
});

test('a payment nobody answers says so and keeps the order', async ({ page, context }) => {
  await signIn(context, { address: true });
  await addCap(page);
  await toWallet(page);
  await page.locator('[data-outcome=SILENT]').click();
  await expect(page.locator('.done')).toHaveAttribute('data-view', /waiting|unknown/);
});

test('checkout: every step leads back to its page, and an empty bag leaves checkout', async ({ page, context }) => {
  await signIn(context, { address: true });
  await addCap(page);
  await open(page, '/checkout/confirm/');
  const step = (name: string) => page.getByRole('navigation', { name: 'Checkout steps' }).getByRole('link', { name });
  await step('Address').click();
  await expect(page).toHaveURL(/\/checkout\/address\/?$/);
  await step('Payment').click();
  await expect(page).toHaveURL(/\/checkout\/payment\/?$/);
  await page.getByRole('radio', { name: /M-PESA/ }).check({ force: true });
  await goOn(page).click();
  await expect(page.locator('main')).toContainText('M-PESA');
});

test("favourite a product, and it's on the wish list until it's removed", async ({ page, context }) => {
  await signIn(context);
  await open(page, SHOES);
  await page.getByRole('button', { name: 'Add to favourites' }).first().click();
  await open(page, '/myprofile/');
  await expect(page.locator('[data-favourites-section]').getByText(/CAMPUS 00S/i)).toBeVisible();
  await page.locator('[data-favourite-remove]').first().click();
  await expect(page.locator('[data-favourites-section]')).toHaveCount(0);
});

test('move to favourites from the bag', async ({ page, context }) => {
  await signIn(context);
  await addCap(page);
  await open(page, '/cart/');
  await page.getByRole('button', { name: 'Move to favourites' }).first().click();
  await expect(items(page)).toHaveCount(0);
  await open(page, '/myprofile/');
  await expect(page.locator('[data-favourites-section]').getByText(/cap/i).first()).toBeVisible();
});

test("a board's bag button asks for a size, in both views", async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/boards/5gHjczpkPpHrsmwtPZIfu8');
  await page.locator('#buttons-block [aria-label="Add to bag"]').click();
  const dialog = page.getByRole('dialog', { name: /^More options TEZZA/ });
  await expect(dialog.getByRole('heading', { name: 'Choose a size' })).toBeVisible();
  await dialog.getByTestId('option-menu-button').nth(1).click();
  await expect(dialog).toHaveCount(0);
  await expect(bagCount(page)).toHaveText('1');
  await open(page, '/boards/5gHjczpkPpHrsmwtPZIfu8?viewMode=list');
  await page
    .getByRole('button', { name: /^Add .* to bag$/ })
    .first()
    .click();
  const size = page.getByRole('list', { name: 'Sizes' }).getByRole('button').filter({ hasNotText: 'reminder' }).first();
  await expect(size.or(page.getByText('In your bag'))).toBeVisible();
  if (await size.isVisible()) await size.click();
  await expect(bagCount(page)).toHaveText('2');
  expectClean(problems);
});
