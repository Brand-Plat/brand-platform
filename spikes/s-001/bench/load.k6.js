// S-001 load script (plan (2), AC-16, AC-17): a constant arrival rate on POST /api/orders. The warm-up scenario runs
// first and is excluded from results; only the `measured` scenario's samples are judged. run.mjs passes every value
// through environment variables and mounts the catalogue at /data and the output folder at /out.
import { check } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter } from 'k6/metrics';

const env = __ENV;
const RATE = Number(env.RATE);
const WARMUP = Number(env.WARMUP_SECONDS);
const DURATION = Number(env.DURATION_SECONDS);
const PRE_VUS = Number(env.PRE_VUS);
const MAX_VUS = Number(env.MAX_VUS);
const SEED = Number(env.SEED);
const LINES = Number(env.LINES);
const QTY_MIN = Number(env.QTY_MIN);
const QTY_MAX = Number(env.QTY_MAX);
const PIN = { lat: Number(env.PIN_LAT), lng: Number(env.PIN_LNG) };
const RUN_ID = env.RUN_ID;
const URL = `${env.BASE_URL}/api/orders`;
const OFFERS = JSON.parse(open('/data/catalogue.json')).offers;

const unexpected = new Counter('unexpected_responses');

function scenario(name, startSeconds, seconds) {
  return {
    executor: 'constant-arrival-rate',
    rate: RATE,
    timeUnit: '1s',
    duration: `${seconds}s`,
    startTime: `${startSeconds}s`,
    preAllocatedVUs: PRE_VUS,
    maxVUs: MAX_VUS,
    gracefulStop: '10s',
    tags: { phase: name },
  };
}

export const options = {
  discardResponseBodies: false,
  summaryTrendStats: ['min', 'med', 'avg', 'p(95)', 'p(99)', 'max', 'count'],
  scenarios: { warmup: scenario('warmup', 0, WARMUP), measured: scenario('measured', WARMUP, DURATION) },
  // the thresholds only create per-scenario sub-metrics in the summary; judging happens in summarize.mjs and judge.mjs
  thresholds: {
    'http_req_duration{scenario:measured}': ['max>=0'],
    'http_req_failed{scenario:measured}': ['rate>=0'],
    'unexpected_responses{scenario:measured}': ['count>=0'],
    'iterations{scenario:measured}': ['count>=0'],
    'dropped_iterations{scenario:measured}': ['count>=0'],
    'unexpected_responses{scenario:warmup}': ['count>=0'],
    'iterations{scenario:warmup}': ['count>=0'],
    'dropped_iterations{scenario:warmup}': ['count>=0'],
  },
};

/** mulberry32, as in packages/s001-sample: the same seed and iteration always give the same order. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function orderFor(iteration) {
  const next = seeded(SEED + iteration);
  const lines = [];
  let total = 0;
  for (let i = 0; i < LINES; i += 1) {
    const offer = OFFERS[Math.floor(next() * OFFERS.length)];
    const quantity = QTY_MIN + Math.floor(next() * (QTY_MAX - QTY_MIN + 1));
    lines.push({ offerId: offer.offerId, quantity });
    total += offer.unitPrice.amountMinor * quantity;
  }
  return { lines, deliveryPin: PIN, expectedTotal: { amountMinor: total, currency: 'ETB' } };
}

export default function () {
  const iteration = exec.scenario.iterationInTest;
  const phase = exec.scenario.name;
  const body = orderFor(phase === 'warmup' ? iteration : iteration + 1_000_000_000);
  const res = http.post(URL, JSON.stringify(body), {
    headers: { 'content-type': 'application/json', 'idempotency-key': `${RUN_ID}-${phase}-${iteration}` },
  });
  const ok = check(res, {
    'status is 201': (r) => r.status === 201,
    'total matches the dataset': (r) => r.status === 201 && r.json('total.amountMinor') === body.expectedTotal.amountMinor,
  });
  if (!ok) unexpected.add(1);
}

export function handleSummary(data) {
  return { '/out/summary.json': JSON.stringify(data, null, 1) };
}
