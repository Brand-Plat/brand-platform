import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { type BrowserContext, expect, type Frame, type Locator, type Page, test } from '@playwright/test';

const PHONE_DIGITS = 8;

/** Sends one request to the shop's API as this browser. */
export async function call(context: BrowserContext, method: string, path: string, data?: unknown) {
  const answer = await context.request.fetch(`/api${path}`, {
    method,
    data,
    headers: { 'Idempotency-Key': randomUUID() },
  });
  const text = await answer.text();
  if (!answer.ok()) throw new Error(`${method} ${path}: ${answer.status()} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

/** Signs a new customer in, so tests that run together don't share a bag. Answers their number. */
export async function signIn(context: BrowserContext, { name = 'Hana Test', address = false } = {}) {
  const phone = `+2519${String(Math.floor(Math.random() * 10 ** PHONE_DIGITS)).padStart(PHONE_DIGITS, '0')}`;
  const { challengeId, demoCode } = await call(context, 'POST', '/otp-challenges', { phone, purpose: 'LOGIN' });
  await call(context, 'POST', '/sessions', { challengeId, code: demoCode, device: { kind: 'WEB' } });
  await call(context, 'PATCH', '/me', { name });
  const { cookies } = await context.storageState();
  const session = cookies.find((c) => c.name === 'customer_session')!;
  await context.addCookies([{ name: 'signed-in', value: '1', domain: session.domain, path: '/', sameSite: 'Lax' }]);
  if (address)
    await call(context, 'POST', '/me/addresses', {
      recipientName: name,
      contactPhone: phone,
      line1: 'Cameroon Street, House 12',
      landmark: 'Behind Edna Mall',
      subCity: 'Bole',
      pin: { lat: 8.99, lng: 38.79 },
    });
  return phone;
}

export type Problems = {
  consoleErrors: string[];
  pageErrors: string[];
  failedRequests: string[];
  outsideRequests: string[];
};

const IGNORED_CONSOLE = [/Download the React DevTools/, /\[HMR\]/, /\[Fast Refresh\]/];

const settings = '.env.local';
const DEMO_MEDIA = existsSync(settings)
  ? [...readFileSync(settings, 'utf8').matchAll(/=(https:[^\s"]+)/g)].map((m) => new URL(m[1]!).origin)
  : [];

/** Starts recording what goes wrong on a page; read the result after it's used. */
export function watch(page: Page, baseUrl: string): Problems {
  const p: Problems = { consoleErrors: [], pageErrors: [], failedRequests: [], outsideRequests: [] };
  const origin = new URL(baseUrl).origin;
  page.on('console', (m) => {
    if (m.type() === 'error' && !IGNORED_CONSOLE.some((r) => r.test(m.text())))
      p.consoleErrors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => p.pageErrors.push(String(e.message).slice(0, 300)));
  page.on('requestfailed', (r) => {
    const why = r.failure()?.errorText ?? '';
    if (/ERR_ABORTED|NS_BINDING_ABORTED/.test(why)) return;
    p.failedRequests.push(`${why} ${r.url().slice(0, 200)}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) p.failedRequests.push(`${r.status()} ${r.url().slice(0, 200)}`);
  });
  page.on('request', (r) => {
    if (r.redirectedFrom()?.url().startsWith(`${origin}/media/`)) return;
    const url = new URL(r.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== origin && !DEMO_MEDIA.includes(url.origin))
      p.outsideRequests.push(r.url().slice(0, 200));
  });
  return p;
}

export function expectClean(p: Problems, allowed: { failedRequests?: RegExp[]; consoleErrors?: RegExp[] } = {}) {
  const keep = (list: string[], ok: RegExp[] = []) => list.filter((s) => !ok.some((r) => r.test(s)));
  expect.soft(p.pageErrors, 'uncaught errors').toEqual([]);
  expect.soft(keep(p.consoleErrors, allowed.consoleErrors), 'console errors').toEqual([]);
  expect.soft(keep([...new Set(p.failedRequests)], allowed.failedRequests), 'failed requests').toEqual([]);
  expect.soft([...new Set(p.outsideRequests)], 'requests to other sites').toEqual([]);
}

/** Opens a page and waits until it's hydrated and its effects have run. */
export async function open(page: Page, path: string, settleMs = 15_000) {
  const res = await page.goto(path, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: settleMs }).catch(() => {});
  await page.waitForTimeout(800);
  return res;
}

export type ControlResult = { label: string; selector: string; outcome: string };

const CONTROLS =
  'button, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], summary, select, input[type="checkbox"], input[type="radio"], a:not([href]), a[href="#"]';

async function tagControls(page: Page, scope: string, perKind: number) {
  return page.evaluate(
    ({ CONTROLS, scope, perKind }) => {
      const seen = new Map<string, number>();
      const out: { id: number; label: string; selector: string }[] = [];
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          s.visibility !== 'hidden' &&
          s.display !== 'none' &&
          !el.closest("[aria-hidden='true'],[inert]")
        );
      };
      const targetOf = (el: HTMLElement) => {
        const target = el instanceof HTMLInputElement && !visible(el) ? (el.labels?.[0] ?? null) : el;
        const chosen = "[role='tab'][aria-selected='true'], [role='radio'][aria-checked='true'], [aria-current='true']";
        if (!target || !visible(target) || el.matches(":disabled,[aria-disabled='true']") || el.matches(chosen))
          return null;
        return target.closest("[role='dialog'][aria-modal='true']") ? null : target;
      };
      const labelOf = (el: HTMLElement) =>
        (el.getAttribute('aria-label') || el.textContent || (el as HTMLInputElement).value || el.id || el.tagName)
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 60);
      for (const el of document.querySelectorAll('[data-e2e]')) el.removeAttribute('data-e2e');
      const all = [...document.querySelectorAll(scope)].flatMap((root) => [
        ...root.querySelectorAll<HTMLElement>(CONTROLS),
      ]);
      for (const el of all) {
        const target = targetOf(el);
        if (!target) continue;
        const label = labelOf(el);
        const kind = `${el.tagName}|${label.replace(/\d+/g, '#').replace(/(Follow|Unfollow) .*/, '$1')}|${el.className}`;
        const n = seen.get(kind) ?? 0;
        if (n >= perKind) continue;
        seen.set(kind, n + 1);
        const id = out.length;
        target.setAttribute('data-e2e', String(id));
        out.push({
          id,
          label: label || '(no label)',
          selector: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`,
        });
      }
      return out;
    },
    { CONTROLS, scope, perKind },
  );
}

async function startCounting(page: Page, id: number) {
  await page.evaluate((id) => {
    const w = window as unknown as { e2eCounts: { m: number; s: number; f: number; o?: MutationObserver | undefined } };
    w.e2eCounts?.o?.disconnect();
    const c = { m: 0, s: 0, f: 0, o: undefined as MutationObserver | undefined };
    c.o = new MutationObserver((list) => {
      c.m += list.filter((r) => !(r.type === 'attributes' && r.attributeName === 'data-e2e')).length;
    });
    c.o.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    w.e2eCounts = c;
    if (!(window as unknown as { e2eListening?: boolean }).e2eListening) {
      (window as unknown as { e2eListening?: boolean }).e2eListening = true;
      addEventListener('scroll', () => (w.e2eCounts.s += 1), true);
      addEventListener(
        'focusin',
        (e) => {
          const t = e.target as Element | null;
          if (t && !t.closest(`[data-e2e="${(window as unknown as { e2eControlId: number }).e2eControlId}"]`))
            w.e2eCounts.f += 1;
        },
        true,
      );
    }
    (window as unknown as { e2eControlId: number }).e2eControlId = id;
  }, id);
}

type Control = { id: number; label: string; selector: string };

function noticeReactions(page: Page) {
  const noticed = { navigated: false, picker: false };
  const onNav = (f: Frame) => {
    if (f === page.mainFrame()) noticed.navigated = true;
  };
  const onPicker = () => {
    noticed.picker = true;
  };
  page.on('framenavigated', onNav);
  page.on('filechooser', onPicker);
  const stop = () => {
    page.off('framenavigated', onNav);
    page.off('filechooser', onPicker);
  };
  return { noticed, stop };
}

const isCovered = (el: Locator) =>
  el.evaluate((node) => {
    const r = node.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!top && !node.contains(top) && !!top.closest("a[href], button, [role='button'], label");
  });

async function clickControl(el: Locator): Promise<string> {
  try {
    await el.click({ timeout: 2500 });
    return '';
  } catch {
    try {
      await el.dispatchEvent('click', undefined, { timeout: 2500 });
      return 'clicked by script (covered or not actionable)';
    } catch {
      return 'could not click';
    }
  }
}

function onlyHashChanged(from: string, to: string): boolean {
  const was = new URL(from);
  const now = new URL(to);
  return now.origin + now.pathname + now.search === was.origin + was.pathname + was.search && now.hash !== was.hash;
}

async function countedSomething(page: Page): Promise<boolean> {
  const counts = await page
    .evaluate(() => (window as unknown as { e2eCounts: { m: number; s: number; f: number } }).e2eCounts)
    .catch(() => null);
  return !!counts && (counts.m > 0 || counts.s > 0 || counts.f > 0);
}

async function tryControl(page: Page, c: Control, start: string) {
  const el = page.locator(`[data-e2e="${c.id}"]`);
  if (!(await el.count())) return { report: null, reopen: false };
  await startCounting(page, c.id);
  const pages = page.context().pages().length;
  const { noticed, stop } = noticeReactions(page);
  if (await isCovered(el)) {
    stop();
    return { report: null, reopen: false };
  }
  const unusual = await clickControl(el);
  await page.waitForTimeout(700);
  if (!noticed.navigated)
    await page
      .waitForURL((u) => u.href !== start, { timeout: 1200 })
      .then(() => {
        noticed.navigated = true;
      })
      .catch(() => {});
  stop();
  const navigated = noticed.navigated && !onlyHashChanged(start, page.url());
  const popups = page.context().pages().slice(pages);
  const reacted = navigated || popups.length > 0 || noticed.picker || (await countedSomething(page));
  const outcome = reacted ? unusual === 'could not click' && unusual : unusual || 'nothing happened';
  const modal = !navigated && (await page.locator("[role='dialog'][aria-modal='true']:visible").count()) > 0;
  for (const p of popups) await p.close();
  return { report: outcome ? { ...c, outcome } : null, reopen: navigated || modal || page.url() !== start };
}

/**
 * Clicks every control in `scope` and reports the ones nothing happens for.
 * `perKind`: how many of the same repeated control to try.
 * `budgetMs`: stop trying more controls after this long (pages with hundreds
 * of controls, like a story player, would otherwise outlast the test); the
 * ones tried are still reported, and a note says how many were left.
 */
export async function findDeadControls(
  page: Page,
  path: string,
  scope = 'main',
  perKind = 2,
  budgetMs = 12 * 60_000,
): Promise<ControlResult[]> {
  const deadline = Date.now() + budgetMs;
  await open(page, path);
  let controls = await tagControls(page, scope, perKind);
  const results: ControlResult[] = [];
  const start = page.url();
  for (let i = 0; i < controls.length; i++) {
    if (Date.now() > deadline) {
      test.info().annotations.push({
        type: 'controls',
        description: `${path}: time budget reached after ${i} of ${controls.length} controls`,
      });
      break;
    }
    const c = controls[i];
    if (!c) break;
    const { report, reopen } = await tryControl(page, c, start);
    if (report) results.push(report);
    if (reopen) {
      await open(page, path, 3_000);
      controls = await tagControls(page, scope, perKind);
    }
  }
  return results;
}
