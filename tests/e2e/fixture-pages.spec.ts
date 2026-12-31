import { expect, test } from '@playwright/test';
import { expectAccessible, violatedRules } from './axe.ts';

const fixture = (name: string): string => new URL(`./pages/${name}.html`, import.meta.url).href;

test('G-081: a labelled form passes axe', async ({ page }) => {
  await page.goto(fixture('labelled-form'));
  await expect(page.getByLabel('Email')).toBeVisible();

  await expectAccessible(page);
});

test('G-081: the helper checks more than labels', async ({ page }) => {
  await page.setContent('<html lang="en"><title>Fixture</title><main><h1>Shoes</h1><img src="data:,"></main></html>');

  await expect(expectAccessible(page)).rejects.toThrow(/image-alt/);
});

test('G-081: the page with a missing label breaks only the label rule', async ({ page }) => {
  await page.goto(fixture('missing-label'));
  await expect(page.getByRole('textbox')).toBeVisible();

  expect(await violatedRules(page)).toEqual(['label']);
});

test('G-081: a missing label fails axe', async ({ page }) => {
  await page.goto(fixture('missing-label'));
  await expect(page.getByRole('textbox')).toBeVisible();

  await expect(expectAccessible(page)).rejects.toThrow(/label/);
});
