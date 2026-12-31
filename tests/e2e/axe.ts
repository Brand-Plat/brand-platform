import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** What the page breaks, with axe's default rules (G-081): each rule's id and the elements that break it. */
async function violationsOf(page: Page): Promise<{ rule: string; elements: string[] }[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map(({ id, nodes }) => ({ rule: id, elements: nodes.map(({ html }) => html) }));
}

/** The ids of the axe rules the page breaks. */
export async function violatedRules(page: Page): Promise<string[]> {
  return (await violationsOf(page)).map(({ rule }) => rule);
}

/** Fails the test when the page breaks an axe rule, naming each rule and the elements that break it. */
export async function expectAccessible(page: Page): Promise<void> {
  expect(await violationsOf(page)).toEqual([]);
}
