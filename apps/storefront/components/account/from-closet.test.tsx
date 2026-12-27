// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  closeBrowser,
  find,
  has,
  nth,
  openBrowser,
  pageText,
  press,
  show,
  type,
} from '@/components/checkout/testing/screen-rig';
import FromCloset, { type ClosetChoices } from './from-closet';

const choices: ClosetChoices = {
  kinds: {
    women: { tops: ['Coats'], bottoms: ['Jeans'], shoes: ['Boots'] },
    men: { tops: ['Shirts'], bottoms: ['Shorts'], shoes: ['Sandals'] },
  },
  brands: { popular: ['Test Popular'], all: ['Test Other', 'Test Popular'] },
  sizes: { clothing: [{ title: 'Letters', sizes: ['M', 'L'] }], shoes: [{ title: 'EU', sizes: ['40', '41'] }] },
};
const heading = () => find('[role="dialog"] h2').textContent;
const progress = () => find('[role="progressbar"]').getAttribute('aria-valuenow');
const pick = (name: string) =>
  press(
    nth(
      '.dialog button',
      [...document.querySelectorAll('.dialog button')].findIndex((b) => b.textContent.startsWith(name)),
    ),
  );

async function open() {
  await show(<FromCloset {...choices} />);
  await press('From your closet');
  await pick('Add an item');
}

beforeEach(() => openBrowser('/your-sizes/'));
afterEach(closeBrowser);

const answers = [
  () => press(nth('[name="closet-group"]', 1)),
  ...['Tops', 'Shirts', 'Test Other', 'M'].map((name) => () => pick(name)),
];
async function answer(count: number) {
  await open();
  for (const give of answers.slice(0, count)) await give();
}

it.each([
  [0, 'What type of item?', '20'],
  [2, 'Men’s tops', '40'],
  [3, 'Which brand?', '60'],
  [4, 'Which size?', '80'],
  [5, 'Your shirt', '100'],
])('after %i answers asks "%s" and puts the focus there', async (count, title, done) => {
  await answer(count);
  expect([heading(), progress()]).toEqual([title, done]);
  expect(document.activeElement).toBe(find('[role="dialog"] h2'));
});

it('offers no kinds of item before it knows whose it is', async () => {
  await answer(0);
  expect(has('.closet__rows')).toBe(false);
});

it('keeps the item, with a changed answer, before the ones kept earlier', async () => {
  localStorage.setItem('closet', JSON.stringify([{ kind: 'kept before' }]));
  await answer(5);
  await press('Edit size');
  await pick('L');
  await pick('Save shirt');
  expect(JSON.parse(localStorage.getItem('closet') ?? '')).toEqual([
    { gender: 'men', category: 'tops', kind: 'Shirts', brand: 'Test Other', size: 'L' },
    { kind: 'kept before' },
  ]);
  expect(find('.dialog').dataset.shown).toBeUndefined();
});

it('goes back a step', async () => {
  await answer(4);
  await press('Back');
  expect(heading()).toBe('Which brand?');
});

it('offers shoe sizes for shoes', async () => {
  await open();
  await press(nth('[name="closet-group"]', 0));
  await pick('Shoes');
  await pick('Boots');
  await pick('Test Popular');
  expect([...document.querySelectorAll('.closet__sizes li')].map((li) => li.textContent)).toEqual(['40', '41']);
});

it('finds a brand however it is typed', async () => {
  await answer(3);
  await type('[placeholder="type brand"]', ' OTHER ');
  expect([...document.querySelectorAll('.closet__brands li')].map((li) => li.textContent)).toEqual(['Test Other']);
});

it('says so when it does not know a brand', async () => {
  await answer(3);
  await type('[placeholder="type brand"]', 'zzz');
  expect(pageText()).toContain('We can’t find this brand');
});
