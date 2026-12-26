/** Whether the screens that stand in for a wallet and an SMS may show: in development, or in a private demo built with DEMO_CONTENT=1 (docs/product/tasks/T0-017.yaml). */
export const demoShop = () => process.env.NODE_ENV !== 'production' || process.env.DEMO_CONTENT === '1';

export const codeToShow = ({ demoCode }: { demoCode?: string | undefined }) => (demoShop() ? demoCode : undefined);
