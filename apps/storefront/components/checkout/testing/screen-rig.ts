import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';
import { NOW } from './checkout-data';

type Sent = { route: string; key: string | null; body: unknown };
type Reply = () => Promise<Response>;

const TIMER_TURNS = 4;

let root: Root | null = null;
let sent: Sent[] = [];
let went: string[] = [];
let replies = new Map<string, Reply[]>();

const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

function bodyOf(raw: unknown): unknown {
  if (typeof raw !== 'string') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

async function answer(input: string | URL, init: RequestInit = {}): Promise<Response> {
  if (typeof input !== 'string' && !(input instanceof URL)) throw new TypeError('Ask by address, not with a Request');
  const route = `${init.method ?? 'GET'} ${input}`;
  sent.push({ route, key: new Headers(init.headers).get('Idempotency-Key'), body: bodyOf(init.body) });
  const waiting = replies.get(route);
  const reply = waiting && waiting.length > 1 ? waiting.shift() : waiting?.[0];
  return reply ? reply() : json(404, { code: 'NOT_STUBBED', detail: `No answer for ${route}` });
}

function forgetVisitor() {
  localStorage.clear();
  sessionStorage.clear();
  // biome-ignore lint/suspicious/noDocumentCookie: happy-dom has no Cookie Store API, and the code under test reads document.cookie
  document.cookie = 'signed-in=; path=/; max-age=0';
}

/** Stands in for the network and the address bar, for a visitor at `address`. */
export function openBrowser(address: string, signedIn = true) {
  sent = [];
  went = [];
  replies = new Map();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', answer);
  vi.setSystemTime(NOW);
  const url = new URL(address, 'https://shop.test');
  vi.stubGlobal('location', {
    protocol: url.protocol,
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
    get href() {
      return url.href;
    },
    set href(to: string) {
      went.push(`go ${to}`);
    },
    replace: (to: string) => void went.push(`replace ${to}`),
  });
  forgetVisitor();
  // biome-ignore lint/suspicious/noDocumentCookie: happy-dom has no Cookie Store API, and the code under test reads document.cookie
  if (signedIn) document.cookie = 'signed-in=1; path=/; max-age=60';
}

async function leave() {
  await act(async () => root?.unmount());
  root = null;
}

export async function closeBrowser() {
  await leave();
  document.body.replaceChildren();
  forgetVisitor();
  vi.useRealTimers();
  vi.unstubAllGlobals();
}

/** What the server says to a route. Several answers are given in turn, and the last one from then on. */
export function replyTo(route: string, ...answers: { status: number; body?: unknown }[]) {
  replies.set(
    route,
    answers.map(
      ({ status, body }) =>
        async () =>
          json(status, body),
    ),
  );
}

export function loseConnection(route: string) {
  replies.set(route, [() => Promise.reject(new TypeError('Failed to fetch'))]);
}

/** Holds the answers to a route back; what it returns gives the oldest one that is still waiting. */
export function holdBack(route: string) {
  const waiting: ((response: Response) => void)[] = [];
  replies.set(route, [() => new Promise((resolve) => waiting.push(resolve))]);
  return async (status: number, body?: unknown) => {
    waiting.shift()?.(json(status, body));
    await settle();
  };
}

export const sentTo = (route: string) => sent.filter((s) => s.route === route);
export const wentTo = () => went;

export const settle = () =>
  act(async () => {
    for (let turn = 0; turn < TIMER_TURNS; turn++) await new Promise((resolve) => setTimeout(resolve, 0));
  });

export async function show(screen: ReactNode) {
  await leave();
  const holder = document.createElement('div');
  document.body.append(holder);
  root = createRoot(holder);
  await act(async () => root?.render(screen));
  await settle();
}

export function find<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Nothing on the page matches ${selector}`);
  return element;
}

export const has = (selector: string) => document.querySelector(selector) !== null;
export const pageText = () => document.body.textContent;
export const alerts = () => [...document.querySelectorAll('[role="alert"]')].map((e) => e.textContent);

export function nth(selector: string, index: number): HTMLElement {
  const element = document.querySelectorAll<HTMLElement>(selector)[index];
  if (!element) throw new Error(`Fewer than ${index + 1} on the page match ${selector}`);
  return element;
}

/** The first button or link that says, or is labelled, exactly this. */
export function control(name: string): HTMLElement {
  const all = [...document.querySelectorAll<HTMLElement>('button, a')];
  const found = all.find((e) => labelOf(e) === name);
  if (!found) throw new Error(`No control "${name}" among: ${all.map(labelOf).join(' | ')}`);
  return found;
}
export function isDisabled(name: string): boolean {
  const button = control(name);
  if (!(button instanceof HTMLButtonElement)) throw new Error(`"${name}" is not a button, so it can’t be disabled`);
  return button.disabled;
}
const labelOf = (element: HTMLElement) => element.getAttribute('aria-label') ?? element.textContent.trim();

export async function press(target: string | HTMLElement) {
  await act(async () => (typeof target === 'string' ? control(target) : target).click());
  await settle();
}

export async function type(selector: string, value: string) {
  const field = find<HTMLInputElement>(selector);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(field, value);
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}
