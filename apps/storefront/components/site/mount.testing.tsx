import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';
import { SiteCopyProvider } from '@/components/site/site-copy';
import copy from '@/content/site.json';

export function mount(node: ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  act(() => root.render(<SiteCopyProvider copy={copy}>{node}</SiteCopyProvider>));
  return {
    host,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

export const find = <T extends HTMLElement = HTMLElement>(selector: string) => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Nothing on the page matches ${selector}`);
  return found;
};

export const press = (target: EventTarget, key: string) => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  act(() => void target.dispatchEvent(event));
  return event;
};

export const point = (target: EventTarget, type: string, init: PointerEventInit = {}) =>
  act(
    () =>
      void target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', ...init }),
      ),
  );

export const click = (target: HTMLElement) => act(() => target.click());
export const focus = (target: HTMLElement) => act(() => target.focus());
export const type = (field: HTMLInputElement, words: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, words);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
export const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
