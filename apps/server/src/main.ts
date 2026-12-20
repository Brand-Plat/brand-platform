// Arm A's process entry: production wiring, listen, and close on SIGTERM so the container stops cleanly.
import { LOGGER_OPTIONS, productionOrderDesk } from '@repo/s001-sample';
import { createApp } from './app.module.js';

const app = await createApp({ desk: productionOrderDesk(), logger: { ...LOGGER_OPTIONS } });
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
process.once('SIGTERM', () => {
  app.close().then(
    () => process.exit(0),
    () => process.exit(1),
  );
});
