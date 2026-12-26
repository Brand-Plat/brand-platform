import { SHAPES } from '@/components/icons/shapes';

const SHOWN_MS = 6000;
const LEAVING_MS = 180;
const LIST_ID = 'z-notifications-root';

type Action = { label: string; onClick: () => void } | { label: string; href: string };

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') =>
  Object.assign(document.createElement(tag), { className, textContent: text });

function sign(name: 'tick' | 'info') {
  const paths = SHAPES[name].map(({ d }) => `<path d="${d}" pathLength="1" />`).join('');
  const holder = make('span', 'toast__sign');
  holder.setAttribute('aria-hidden', 'true');
  holder.innerHTML = `<svg class="icon" viewBox="2 2 20 20">${paths}</svg>`;
  return holder;
}

function list() {
  const there = document.getElementById(LIST_ID)?.firstElementChild;
  if (there) return there;
  const root = make('div', 'toasts-root');
  root.id = LIST_ID;
  const live = make('div', 'toasts');
  live.setAttribute('aria-live', 'polite');
  root.append(live);
  document.body.append(root);
  return live;
}

/**
 * Shows a notice, with an optional button or link; `success` makes its sign
 * a tick on lime. Answers a function that takes it away early.
 */
export function showToast(text: string, action?: Action, success = false): () => void {
  const toast = make('div', success ? 'toast toast--success' : 'toast');
  toast.setAttribute('role', action && 'onClick' in action ? 'alertdialog' : 'alert');
  toast.append(sign(success ? 'tick' : 'info'), make('p', 'toast__text', text));
  let timer = 0;
  const remove = () => {
    window.clearTimeout(timer);
    toast.toggleAttribute('data-leaving', true);
    window.setTimeout(() => toast.remove(), LEAVING_MS);
  };
  timer = window.setTimeout(remove, SHOWN_MS);
  if (action && 'href' in action) {
    const link = make('a', 'toast__action', action.label);
    link.href = action.href;
    toast.append(link);
  } else if (action) {
    const button = make('button', 'toast__action', action.label);
    button.type = 'button';
    button.addEventListener('click', () => {
      remove();
      action.onClick();
    });
    toast.append(button);
  }
  list().append(toast);
  return remove;
}
