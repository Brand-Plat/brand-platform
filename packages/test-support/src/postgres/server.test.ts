import { expect, test } from 'vitest';
import { POSTGRES_IMAGE, startPostgres } from './server.ts';

const failingWith = (error: Error) => () => Promise.reject(error);

test('G-032: the image is pinned by digest', () => {
  expect(POSTGRES_IMAGE).toMatch(/^postgres@sha256:[0-9a-f]{64}$/);
});

test('G-032: a missing Docker is named', async () => {
  const missing = new Error('Could not find a working container runtime strategy');

  await expect(startPostgres([], failingWith(missing))).rejects.toMatchObject({
    message: expect.stringContaining('pnpm test:int needs Docker running'),
    cause: missing,
  });
});

test('G-032: another start error keeps its cause', async () => {
  const other = new Error('manifest unknown');

  const failure = await startPostgres([], failingWith(other)).catch((error: unknown) => error);

  expect(failure).toMatchObject({ cause: other });
  expect(String(failure)).not.toContain('Docker');
});
