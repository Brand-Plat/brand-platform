import { expect, it } from 'vitest';
import { cardSizesHref, doneHref, similarItemsHref } from './paths';

it('leads to the page of the order that was placed', () => {
  expect(doneHref('order-1')).toBe('/checkout/done/?order=order-1');
});

it('keeps an order id that holds reserved characters in one piece', () => {
  const href = doneHref('a&b=c/d?e#f g');
  expect(new URL(href, 'https://shop.test').pathname).toBe('/checkout/done/');
  expect([...new URL(href, 'https://shop.test').searchParams]).toEqual([['order', 'a&b=c/d?e#f g']]);
});

it('keeps a SKU that holds reserved characters in one piece', () => {
  expect(similarItemsHref('AB1-C/2?x')).toBe('/reco-catalog/AB1-C%2F2%3Fx/');
});

it('asks for the sizes of the whole path', () => {
  expect(new URL(cardSizesHref('/a&b.html'), 'https://shop.test').searchParams.get('p')).toBe('/a&b.html');
});
