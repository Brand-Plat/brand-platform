// pnpm ci:local's job limits and container (tools/ci-local/run.mjs, FD-004, G-076).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { localLimit, pastCiLimit } from '../../tools/ci-local/run.mjs';

describe('a local CI job', () => {
  it("may run three times CI's limit here, and is still warned about when it ran past CI's own limit", () => {
    const job = { timeout: 15 };
    assert.equal(localLimit(job), 45);
    assert.equal(pastCiLimit(job, 15 * 60), '', "inside CI's 15 minutes there is nothing to report");
    assert.match(pastCiLimit(job, 15 * 60 + 1), /ran past CI's 15-minute limit/);
  });
});
