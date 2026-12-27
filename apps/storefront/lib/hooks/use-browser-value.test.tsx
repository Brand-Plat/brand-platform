// @vitest-environment happy-dom
import { act, useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { click, control, mount } from '@/testing/page';
import { useBrowserValue } from './use-browser-value';

let page: ReturnType<typeof mount>;
afterEach(() => page.leave());

function Shown({ name }: { name: string }) {
  const [value] = useBrowserValue(() => localStorage.getItem(name), 'told');
  return <output>{value}</output>;
}

function Switching() {
  const [name, setName] = useState('one');
  return (
    <>
      <button type="button" onClick={() => setName('two')}>
        Other
      </button>
      <Shown name={name} />
    </>
  );
}

it('reads what it is asked for now, not what it was first asked for', () => {
  localStorage.setItem('one', 'first');
  localStorage.setItem('two', 'second');
  page = mount(<Switching />);
  click(control('Other'));
  act(() => void window.dispatchEvent(new Event('told')));
  expect(document.querySelector('output')?.textContent).toBe('second');
});
