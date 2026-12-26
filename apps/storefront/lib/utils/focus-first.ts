/** As a `ref`: what a dialog, or a new step in it, puts the focus on as it appears. */
export function focusFirst(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
}
