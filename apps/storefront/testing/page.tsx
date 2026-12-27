import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';
import { SiteCopyProvider } from '@/components/site/site-copy';
import copy from '@/content/site.json';

/** Puts a part of the shop on the page, with the shop's own copy around it. */
export function mount(node: ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const show = (next: ReactNode) => act(() => root.render(<SiteCopyProvider copy={copy}>{next}</SiteCopyProvider>));
  show(node);
  return {
    host,
    show,
    leave: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

export function find<T extends HTMLElement = HTMLElement>(selector: string, within: ParentNode = document): T {
  const found = within.querySelector<T>(selector);
  if (!found) throw new Error(`Nothing on the page matches ${selector}`);
  return found;
}

const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
const controls = (within: ParentNode) => [...within.querySelectorAll<HTMLElement>('button, a')];

/** Every button or link, and every field with a label, that says exactly this. */
export const all = (name: string, within: ParentNode = document) => [
  ...controls(within).filter((el) => nameOf(el) === name),
  ...[...within.querySelectorAll('label')]
    .filter((el) => nameOf(el) === name)
    .flatMap((el) => document.getElementById(el.htmlFor) ?? []),
];

export function control(name: string, within: ParentNode = document): HTMLElement {
  const [first] = all(name, within);
  if (!first) throw new Error(`No control "${name}" among: ${controls(within).map(nameOf).join(' | ')}`);
  return first;
}

export const dialog = (name: string) => document.querySelector<HTMLElement>(`[role="dialog"][aria-label="${name}"]`);
export const isChecked = (name: string) => control(name).matches(':checked');
export function isDisabled(name: string): boolean {
  const found = control(name);
  if (found instanceof HTMLButtonElement || found instanceof HTMLInputElement) return found.disabled;
  throw new Error(`"${name}" is not a button or a field, so it can’t be disabled`);
}

/** A whole press, with the pointer and the focus that come with it. */
export const press = (el: HTMLElement) =>
  act(async () => {
    el.focus();
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    el.click();
  });
export const click = (target: HTMLElement) => act(() => target.click());
export const focus = (target: HTMLElement) => act(() => target.focus());
export const point = (target: EventTarget, type: string, init: PointerEventInit = {}) =>
  act(
    () =>
      void target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', ...init }),
      ),
  );

const keydown = (key: string, init: KeyboardEventInit = {}) =>
  new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });

/** Presses a key where the focus is. */
export const pressKey = (key: string, init?: KeyboardEventInit) =>
  act(async () => {
    const event = keydown(key, init);
    (document.activeElement ?? document.body).dispatchEvent(event);
    return event;
  });
export function pressKeyOn(target: EventTarget, key: string) {
  const event = keydown(key);
  act(() => void target.dispatchEvent(event));
  return event;
}

export const fill = (field: HTMLElement, words: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(field, words);
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
export const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
