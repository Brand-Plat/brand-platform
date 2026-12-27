import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

export function mount(node: ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const box = document.body.appendChild(document.createElement('div'));
  const root = createRoot(box);
  const show = (next: ReactNode) => act(() => root.render(next));
  show(node);
  return {
    show,
    leave: () => {
      act(() => root.unmount());
      box.remove();
    },
  };
}

export function find(selector: string, within: ParentNode = document): HTMLElement {
  const el = within.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`Nothing matches ${selector}`);
  return el;
}

const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();

export const all = (name: string, within: ParentNode = document) => [
  ...[...within.querySelectorAll<HTMLElement>('button, a')].filter((el) => nameOf(el) === name),
  ...[...within.querySelectorAll('label')]
    .filter((el) => nameOf(el) === name)
    .flatMap((el) => document.getElementById(el.htmlFor) ?? []),
];

export function control(name: string, within?: ParentNode): HTMLElement {
  const [first] = all(name, within);
  if (!first) throw new Error(`No control is named "${name}"`);
  return first;
}

export const press = (el: HTMLElement) =>
  act(async () => {
    el.focus();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    el.click();
  });

export const type = (key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    (document.activeElement ?? document.body).dispatchEvent(event);
    return event;
  });

export const isDisabled = (name: string) => control(name).hasAttribute('disabled');
export const isChecked = (name: string) => control(name).matches(':checked');

export const dialog = (name: string) => document.querySelector<HTMLElement>(`[role="dialog"][aria-label="${name}"]`);
