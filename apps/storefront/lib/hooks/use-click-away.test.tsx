// @vitest-environment happy-dom
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount } from '@/testing/page';
import { useClickAway } from './use-click-away';

let page: ReturnType<typeof mount>;
let closed: string[];

function Pop({ name }: { name: string }) {
  const box = useRef<HTMLDivElement>(null);
  useClickAway(box, true, () => closed.push(name));
  return <div ref={box}>Inside</div>;
}
const drawAgain = () => page.show(<Pop name="second" />);

beforeEach(() => {
  closed = [];
});
afterEach(() => {
  document.removeEventListener('click', drawAgain);
  page.leave();
});

it('closes once on a click that also makes its caller draw again', () => {
  document.addEventListener('click', drawAgain);
  page = mount(<Pop name="first" />);
  document.body.click();
  expect(closed).toEqual(['second']);
});

it('stays open on a click inside', () => {
  page = mount(<Pop name="first" />);
  page.host.querySelector('div')?.click();
  expect(closed).toEqual([]);
});
