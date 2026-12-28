/** Whether the screens that stand in for a wallet and an SMS may show: in development, or in a private demo built with DEMO_CONTENT=1 (docs/product/tasks/T0-017.yaml). */
export const demoShop = () => process.env.NODE_ENV !== 'production' || process.env.DEMO_CONTENT === '1';

/** The sign-in code a demo API adds to its answer. The contract has no such field, so a real API never sends one. */
export const codeToShow = (answer: object) =>
  demoShop() && 'demoCode' in answer && typeof answer.demoCode === 'string' ? answer.demoCode : undefined;
