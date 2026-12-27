import { expect, type Page, test } from '@playwright/test';
import { expectClean, open, signIn, watch } from '../support';

const dialog = (page: Page) => page.locator("dialog[open], [role='dialog'][aria-modal='true']").last();
const aNumber = () => `9${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function typeCode(page: Page) {
  const code = (await page.locator('[data-demo-code]').getAttribute('data-demo-code'))!;
  await page.locator('#passcode').fill(code);
  await page.getByTestId('otp-form-submit-button').click();
}

test('sign in with a code, give a name, sign out', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL!);
  await open(page, '/myaccount');
  await expect(page).toHaveURL(/\/login/);

  await page.locator('#phone').fill('12345');
  await page.getByTestId('phone-button').click();
  await expect(page.getByText('Enter an Ethiopian mobile number, like 0911 234 567')).toBeVisible();

  await page.locator('#phone').fill(aNumber());
  await page.getByTestId('phone-button').click();
  await expect(page.getByTestId('otp-page-header')).toHaveText('Check your messages');
  await page.locator('#passcode').fill('12');
  await page.getByTestId('otp-form-submit-button').click();
  await expect(page.getByText('Enter all six digits')).toBeVisible();
  await typeCode(page);

  await page.locator('input[autocomplete="name"]').fill('Hana Test');
  await page.locator('main form button[type=submit]').first().click();
  await expect(page).toHaveURL(/\/myaccount/);
  await expect(page.locator('main')).toContainText('Hi Hana');

  await open(page, '/faq/');
  await open(page, '/logout/');
  await expect(page).toHaveURL(/\/logout/);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/?$/);
  await open(page, '/myaccount');
  await expect(page).toHaveURL(/\/login/);
  expectClean(problems);
});

test('a wrong code is refused, and the number can be changed', async ({ page }) => {
  await open(page, '/login?target=%2Fcart%2F');
  await page.locator('#phone').fill(aNumber());
  await page.getByTestId('phone-button').click();
  const code = (await page.locator('[data-demo-code]').getAttribute('data-demo-code'))!;
  await page.locator('#passcode').fill(code === '111111' ? '222222' : '111111');
  await page.getByTestId('otp-form-submit-button').click();
  await expect(page.locator(".auth-step [role='alert'], .auth-step .is-error").first()).toBeVisible();
  await page.getByRole('button', { name: 'Change it' }).click();
  await expect(page.locator('#phone')).toBeVisible();
});

test('signing in works when Continue is pressed before the page has started up', async ({ page }) => {
  await page.route('**/_next/**/*.js*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.goto('/login?target=%2Fcart%2F', { waitUntil: 'commit' });
  await page.locator('#phone').fill(aNumber());
  await page.getByTestId('phone-button').click();
  await expect(page.getByTestId('otp-page-header')).toBeVisible({ timeout: 20_000 });
});

test('change the name and email address', async ({ page, context, baseURL }) => {
  const problems = watch(page, baseURL!);
  await signIn(context);
  await open(page, '/myaccount/details/');
  await page.getByRole('button', { name: 'Edit your details' }).click();
  await dialog(page).locator('#details-name').fill('Sara Test');
  await dialog(page).locator('#details-email').fill('not-an-email');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).locator('#details-email').fill('sara@example.com');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Your details are up to date')).toBeVisible();
  await expect(page.locator('main')).toContainText('Sara Test');
  expectClean(problems);
});

test('opening the details to change them closes the note beside the number', async ({ page, context }) => {
  await signIn(context);
  await open(page, '/myaccount/details/');
  const info = page.getByRole('button', { name: 'Info', exact: true });
  await info.click();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await expect(dialog(page)).toBeVisible();
  await expect(info).toHaveAttribute('aria-expanded', 'false');
});

test('add a picture of yourself and take it away', async ({ page, context, baseURL }) => {
  const problems = watch(page, baseURL!);
  await signIn(context);
  await open(page, '/myaccount/details/');
  const buffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.locator('.own-face input').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer });
  await expect(page.locator('.own-face img')).toBeVisible();
  await expect.poll(() => page.locator('.own-face img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await page.reload();
  await expect(page.locator('.own-face img')).toBeVisible();
  expect((await page.locator('.own-face').boundingBox())!.height).toBeLessThan(120);
  await page.locator('.own-face').getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('.own-face img')).toHaveCount(0);
  expectClean(problems);
});

test('add, edit and delete an address', async ({ page, context, baseURL }) => {
  const problems = watch(page, baseURL!);
  await signIn(context);
  await open(page, '/myaccount/addresses/');
  await page.locator('#add-address-button').click();
  const d = dialog(page);
  await d.locator('#address-name').fill('Hana Test');
  await d.locator('#address-phone').fill('0911223344');
  await d.locator('#address-line').fill('Cameroon Street, House 12');
  await d.locator('#address-landmark').fill('Behind Edna Mall');
  await d.locator('#address-sub-city').selectOption('Bole');
  await d.getByRole('button', { name: 'Save address' }).click();
  await expect(page.locator('main')).toContainText('Cameroon Street, House 12');

  await page.getByRole('button', { name: /^Edit the address/ }).click();
  await dialog(page).locator('#address-line').fill('Cameroon Street, House 14');
  await dialog(page).getByRole('button', { name: 'Save address' }).click();
  await expect(page.locator('main')).toContainText('House 14');

  await page.getByRole('button', { name: /^Delete the address/ }).click();
  await dialog(page).getByRole('button', { name: 'Delete address' }).click();
  await expect(page.locator('main')).not.toContainText('House 14');
  expectClean(problems);
});

test('choose what to hear about, and it stays', async ({ page, context }) => {
  await signIn(context);
  await open(page, '/messages/');
  const offers = page.locator('#sms-marketing');
  await expect(page.locator('#sms-transactional')).toBeDisabled();
  const before = await offers.isChecked();
  await offers.dispatchEvent('click');
  await expect(offers).toBeChecked({ checked: !before });
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();
  await open(page, '/messages/');
  await expect(offers).toBeChecked({ checked: !before });
});

test('ask for help, and the question is kept', async ({ page, context }) => {
  await signIn(context);
  await open(page, '/myaccount/support/');
  await page.locator('#question-subject').fill('Where is my parcel?');
  await page.locator('#question-message').fill('It was due yesterday and I have not heard from you.');
  await page
    .locator('form')
    .filter({ has: page.locator('#question-message') })
    .locator('button[type=submit]')
    .click();
  await expect(page.getByRole('heading', { name: 'Where is my parcel?' })).toBeVisible();
  await expect(page.locator('main')).toContainText('I have not heard from you');
});

test('ask for a copy of the data', async ({ page, context }) => {
  await signIn(context);
  await open(page, '/myaccount/privacy/');
  await page.locator('#request-data-button').click();
  await expect(page.locator('#request-data-button')).toHaveCount(0);
});

test("follow a creator signed in, and they're under Your creators", async ({ page, context }) => {
  await signIn(context);
  await open(page, '/get-the-look-women');
  const follow = page.locator('button[aria-label^="Follow "]').first();
  const name = (await follow.getAttribute('aria-label'))!.replace(/^Follow /, '');
  await follow.click();
  await expect(page.locator(`button[aria-label="Unfollow ${name}"]`).first()).toBeVisible();
  await open(page, '/myaccount/creators/');
  await expect(page.locator('main')).toContainText(name);
});

test('change the mobile number with a code for each one', async ({ page, context }) => {
  const old = await signIn(context);
  await open(page, '/myaccount/details/');
  await page.getByRole('button', { name: 'Change your mobile number' }).click();
  await dialog(page).locator('#phone').fill(aNumber());
  await dialog(page).getByTestId('phone-button').click();
  await expect(dialog(page).getByText(/^Your account’s number is/)).toBeVisible();
  await dialog(page).locator('#phone').fill(old.replace('+251', '0'));
  await dialog(page).getByTestId('phone-button').click();
  await typeCode(page);
  await expect(dialog(page).getByRole('heading', { name: 'Your new number' })).toBeVisible();
  const next = aNumber();
  await dialog(page).locator('#phone').fill(next);
  await dialog(page).getByTestId('phone-button').click();
  await typeCode(page);
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('main')).toContainText(next.slice(-3));
});
