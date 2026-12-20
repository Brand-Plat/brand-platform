// AC-11: calls the response-validation probe on the same image the measured runs used, in production configuration,
// and records what came back. The probe handler returns an Order whose total is 1.5 santim, which the Order schema
// rejects; the stated failure is 500 problem+json with code SYSTEM_INTERNAL_ERROR and no order body.
// Usage: node spikes/s-001/bench/probe.mjs --arm a|b   (run by the orchestrating session, after the measured runs)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { commandLine, EVIDENCE, readProtocol, startArm, stopArm } from './run.mjs';

export const PROBE_PATH = '/api/spike-probes/invalid-order';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arm = process.argv[process.argv.indexOf('--arm') + 1];
  if (arm !== 'a' && arm !== 'b') throw new Error('usage: probe.mjs --arm a|b');
  const protocol = readProtocol();
  const imageId = await startArm(arm, protocol);
  try {
    const res = await fetch(`http://127.0.0.1:${protocol.arm.port}${PROBE_PATH}`);
    const text = await res.text();
    const record = {
      arm,
      command: commandLine(),
      at: new Date().toISOString(),
      imageId,
      env: protocol.arm.env,
      request: `GET ${PROBE_PATH}`,
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type'), 'trace-id': res.headers.get('trace-id') },
      body: JSON.parse(text),
    };
    writeFileSync(path.join(EVIDENCE, `response-probe-arm-${arm}.json`), `${JSON.stringify(record, null, 2)}\n`);
    console.log(JSON.stringify(record, null, 2));
    process.exitCode = res.status === 500 && record.body.code === 'SYSTEM_INTERNAL_ERROR' ? 0 : 1;
  } finally {
    stopArm(protocol);
  }
}
