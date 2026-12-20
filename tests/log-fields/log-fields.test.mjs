// tools/check-log-fields.mjs (G-075): personal data and whole objects in logs and errors fail; named safe fields pass
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, scan } from '../../tools/check-log-fields.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const whats = (text) => scan(text, 'x.ts').map((f) => f.what);

describe('log fields', () => {
  it('a phone, email, OTP or token in a log call or an error fails, however it is passed', () => {
    assert.deepEqual(whats('logger.info("sent", { phone });'), ['a log call carries phone']);
    assert.deepEqual(whats('log.warn({ to: customer.email });'), ['a log call carries customer.email']);
    assert.deepEqual(whats('console.log(`otp ${otp} sent`);'), ['a log call carries otp']);
    assert.deepEqual(whats('this.logger.error("bad", String(token));'), ['a log call carries token']);
    assert.deepEqual(whats('throw new DomainError(`no account for ${input.phoneNumber}`);'), ['an error carries input.phoneNumber']);
    assert.deepEqual(whats('logger.debug(headers["email"]);'), ['a log call carries headers["email"]']);
  });

  it('a whole request, body, row or user, or a spread, fails', () => {
    assert.deepEqual(whats('logger.info(req.body);'), ['a log call carries the whole req.body']);
    assert.deepEqual(whats('logger.info("row", row);'), ['a log call carries the whole row']);
    assert.deepEqual(whats('log.error({ ...order });'), ['a log call carries a spread of order']);
    assert.deepEqual(whats('throw new NotFoundError({ user });'), ['an error carries the whole user']);
  });

  it('named, non-personal fields pass', () => {
    assert.deepEqual(whats('logger.info("reserved", { orderId: order.id, lines: order.lines.length, skuCount });'), []);
    assert.deepEqual(whats('throw new StockError("INV_NEGATIVE", { sku: line.sku });'), []);
    assert.deepEqual(whats('console.log("phone number missing");'), [], 'words in a string literal are not values');
    assert.deepEqual(whats('format(phone); metrics.inc("otp_sent");'), [], 'only log calls and errors are read');
  });

  it('reads apps and packages, skips tests and fixtures, and the command exits 1 on a finding', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'log-fields-'));
    try {
      mkdirSync(path.join(root, 'apps/server/src'), { recursive: true });
      mkdirSync(path.join(root, 'packages/x/src/__tests__'), { recursive: true });
      writeFileSync(path.join(root, 'apps/server/src/otp.ts'), 'export const send = (phone: string) => { logger.info({ phone }); };\n');
      writeFileSync(path.join(root, 'apps/server/src/otp.test.ts'), 'logger.info({ phone });\n');
      writeFileSync(path.join(root, 'packages/x/src/__tests__/y.ts'), 'logger.info({ phone });\n');
      assert.deepEqual(check(root), ['apps/server/src/otp.ts:1: a log call carries phone']);
      const run = spawnSync(process.execPath, ['tools/check-log-fields.mjs', '--root', root], { cwd: ROOT, encoding: 'utf8' });
      assert.equal(run.status, 1);
      assert.match(run.stderr, /^ERROR apps\/server\/src\/otp\.ts:1: a log call carries phone/m);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    const repo = spawnSync(process.execPath, ['tools/check-log-fields.mjs'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(repo.status, 0, repo.stderr);
  });
});
