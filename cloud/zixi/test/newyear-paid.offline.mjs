// Node 24: node --test test/newyear-paid.offline.mjs
// Use the real route, SQLite ledger and jobs. Stub only the chart/model boundary and payment callbacks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const src = new URL('../src/', import.meta.url);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@ziwei/core') return { url: 'mock:core', shortCircuit: true };
    if (spec === '@ziwei/knowledge') return { url: 'mock:knowledge', shortCircuit: true };
    if (spec === './newyear-ledger.js') return { url: new URL('newyear-ledger.ts', src).href, shortCircuit: true };
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url === 'mock:knowledge') return { format: 'module', shortCircuit: true, source: `export const newYearLookup=()=>'';` };
    if (url === 'mock:core') return { format: 'module', shortCircuit: true, source: `
      export const AREAS=['career'], PRESETS={sample:{}}, outOfScope=()=>false, GROUP_KINDS=[], GROUP_SIZE={least:2,most:6}, LOVE_SITUATIONS=[], MEMBERS=[], ageAt=()=>30, groupRefused=()=>null;
      export class ZiweiEngine { fromBirth(){ return {} } features(){ return {} } bazi(){ return {} } astro(){ return {} } }
      const none=()=>[], same=(v)=>v;
      export const yearFacts=()=>({facts:[]}), chartLines=none, classicsFor=none, classicsForReading=none, classicsForGroup=none, groupFacts=()=>({}), groupMessages=none, asOn=same;
      export const jsonOf=JSON.parse, readLoose=JSON.parse, paragraphsOf=none, readingMessages=none, reportMessages=none, repairNote=()=>'retry', fixNote=()=>'fix';
      export const GROUP_KEYS=[], READING_KEYS=[], REPORT_KEYS=[], fixGroup=same, fixReading=same, fixReport=same, mendGroup=same, mendReading=same, mendReport=same;
      export const checkReading=(v)=>v.valid?{ok:v}:{problems:['invalid']}, checkReport=checkReading, checkGroup=checkReading;
    ` };
    if (!url.startsWith(src.href) || !url.endsWith('.ts')) return next(url, ctx);
    const source = stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'), { mode: 'transform' });
    return { format: 'module', shortCircuit: true, source };
  },
});
const { newYearRead, newYearJob, profileDigest, askOf } = await import('../src/newyear.ts');
const { NEW_YEAR_RULES, NewYearLedger, newYearApi } = await import('../src/newyear-ledger.ts');
const { NewYearJobs, KEEP_MS } = await import('../src/newyear-jobs.ts');
hooks.deregister();

const user = 'usr_' + 'a'.repeat(26);
const report = crypto.randomUUID();
const id = crypto.randomUUID();
const body = { requestId: id, reportId: report, type: 'reading', usePaid: true, lang: 'en', preset: 'sample',
  input: { year: 2000, month: 1, day: 1, hour: 12, gender: 'female' }, time: 'exact', focus: 'career',
  reading: { kind: 'topic', area: 'career', question: 'Example request' } };

async function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const sql = { exec(query, ...args) {
    const rows = db.prepare(query).all(...args);
    return { toArray: () => rows };
  } };
  const ledger = new NewYearLedger(sql, { ...NEW_YEAR_RULES, generationOn: true, grantsOn: true, campaignOn: true });
  const f = { now: 1000, alarm: 0, ledger, queued: [], checks: 0, calls: [], model: 0 };
  const profile = await profileDigest(askOf(body).ask);
  ledger.start(user, { id: report, kind: 'report', digest: 'a'.repeat(64), profile }, false, f.now);
  ledger.settle(user, report, 'completed', f.now);
  const rpc = (op, args) => newYearApi('/' + op, { user, unlimited: route.unlimited, ...args }, ledger, f.now).json();
  const deps = {
    now: () => f.now, model: 'mock', schedule: async at => { f.alarm = at; },
    ask: async () => { f.model++; return { text: '{"valid":true}', end: 'whole' }; },
    lockPaid: async id => (await rpc('newyear/lock-paid', { id })).outcome,
    pay: async id => { f.calls.push(id); return 'ok'; },
    settle: async (id, state) => (await rpc('newyear/settle', { id, state })).outcome,
  };
  const route = {
    user, unlimited: false, ledger: rpc, auth: async () => ({ pass: 'mock', headers: {} }),
    canPay: async () => { f.checks++; return true; },
    jobs: async (method, id, input) => {
      if (method === 'POST') {
        f.queued.push(input.paid);
        await f.jobs.start(id, input.ask, input.auth, input.paid);
        return Response.json({}, { status: 202 });
      }
      const view = f.jobs.view(id);
      return view ? Response.json(view) : new Response(null, { status: 404 });
    },
  };
  const restart = () => { f.jobs = new NewYearJobs(sql, deps); };
  restart();
  return Object.assign(f, {
    deps, route, restart, row: () => sql.exec('SELECT * FROM ny_work WHERE id=?', id).toArray()[0],
    read: async fields => (await newYearRead(new Request('https://example.test/', { method: 'POST', body: JSON.stringify({ ...body, ...fields }) }), route)).json(),
    view: () => newYearJob('GET', id, false, route).then(r => r.json()),
    resume: async () => { restart(); f.now = Math.max(f.now, f.alarm); await f.jobs.run(); },
  });
}

test('a paid reading requires explicit consent, server approval, the right report and matching profile', async t => {
  const f = await setup(t);
  for (const v of [false, 'true', 1, undefined]) assert.equal((await f.read({ usePaid: v, paid: true })).outcome, 'invite_required');
  assert.equal((await f.read({ reportId: crypto.randomUUID() })).outcome, 'report_required');
  assert.equal((await f.read({ time: 'unknown' })).outcome, 'profile_changed');
  assert.equal((await f.read({ type: 'report' })).outcome, 'gift_unavailable');
  assert.equal(f.checks, 0);
  f.route.canPay = undefined;
  assert.equal((await f.read()).outcome, 'invite_required');
  f.route.canPay = async () => false;
  assert.equal((await f.read()).outcome, 'invite_required');
  assert.deepEqual(f.queued, []);
});

test('VIP and invitation credits take priority, even when a grant arrives during preflight', async t => {
  const f = await setup(t);
  f.route.unlimited = true;
  assert.equal((await f.read()).job.basis, 'vip');
  f.route.unlimited = false;
  assert.equal(f.checks, 0);
  f.route.canPay = async () => { f.ledger.award('invitee', user, f.now); return true; };
  assert.equal((await f.read({ requestId: crypto.randomUUID() })).job.basis, 'credit');
  f.route.canPay = async () => { throw new Error('should never run'); };
  assert.equal((await f.read({ requestId: crypto.randomUUID() })).job.basis, 'credit');
  await f.jobs.run();
  assert.deepEqual(f.queued, [false, false, false]);
  assert.deepEqual(f.calls, []);
});

test('one paid slot, checked result stored before debit, released only after confirmation', async t => {
  const f = await setup(t);
  assert.equal((await f.read()).job.basis, 'paid');
  assert.equal((await f.read()).outcome, 'reuse');
  assert.equal((await f.read({ requestId: crypto.randomUUID() })).outcome, 'busy');
  assert.equal(f.ledger.settle(user, id, 'completed', f.now), 'ignored');
  assert.equal(f.ledger.lockPaid('someone-else', id, f.now), 'ignored');
  let before;
  const gate = Promise.withResolvers();
  const entered = Promise.withResolvers();
  f.deps.pay = async job => { f.calls.push(job); before = f.row(); entered.resolve(); return gate.promise; };
  const first = f.jobs.run();
  await entered.promise;
  await f.jobs.run();
  assert.ok(before.result && !before.ask && !before.auth);
  assert.equal((await f.view()).state, 'pending');
  gate.resolve('ok');
  await first;
  assert.equal((await f.view()).result.reading.valid, true);
  assert.deepEqual(f.calls, [id]);
  assert.deepEqual(f.queued, [true]);
  assert.equal(f.ledger.status(user, false, f.now).spent, 0);
});

test('a timeout before lock or deleted report prevents debit', async t => {
  for (const expired of [true, false]) {
    const f = await setup(t);
    await f.read();
    if (expired) f.now += NEW_YEAR_RULES.jobMs;
    else f.ledger.remove(user, report);
    await f.jobs.run();
    assert.deepEqual(f.calls, []);
    // no time to write a word: nothing to show. Written, and given back meanwhile: it can be read, and nothing is debited
    const shown = await f.view();
    assert.equal(shown.state, expired ? 'released' : 'completed');
    assert.equal(shown.uncounted, expired ? undefined : true);
    assert.deepEqual(f.ledger.status(user, false, f.now).pending, []);
  }
});

test('a lost lock response, lost debit response and pending status preserve the answer and original ID', async t => {
  const f = await setup(t);
  const lock = f.deps.lockPaid;
  f.deps.lockPaid = async job => { await lock(job); throw new Error('lost'); };
  await f.read();
  await f.jobs.run();
  assert.equal(f.row().stage, 'paid_stored');
  f.deps.lockPaid = lock;
  f.deps.pay = async job => { f.calls.push(job); if (f.calls.length === 1) throw new Error('lost'); return f.calls.length < 3 ? 'pending' : 'ok'; };
  await f.resume();
  f.now += 2 * KEEP_MS;
  await f.resume();
  f.jobs.remove(id);
  assert.equal((await f.view()).state, 'pending');
  assert.equal(f.ledger.status(user, false, f.now).pending.length, 1);
  assert.ok(f.row().result);
  await f.resume();
  assert.equal((await f.view()).until, f.now + KEEP_MS);
  assert.deepEqual(f.calls, [id, id, id]);
  assert.equal(f.model, 1);
  await f.resume();
  assert.equal(f.row(), undefined);
  assert.equal((await f.view()).gone, true);
});

test('a lost settlement acknowledgement never starts a second debit or prematurely reports expiry', async t => {
  const f = await setup(t);
  await f.read();
  const settle = f.deps.settle;
  f.deps.settle = async (...args) => { await settle(...args); throw new Error('lost'); };
  await f.jobs.run();
  assert.equal(f.row().stage, 'charged');
  assert.equal((await f.view()).state, 'pending');
  f.deps.settle = settle;
  await f.resume();
  assert.equal((await f.view()).result.reading.valid, true);
  assert.deepEqual(f.calls, [id]);
});

test('a rejected debit clears the answer and retries only the ledger release', async t => {
  const f = await setup(t);
  await f.read();
  f.deps.pay = async job => { f.calls.push(job); return 'failed'; };
  const settle = f.deps.settle;
  f.deps.settle = async () => { throw new Error('offline'); };
  await f.jobs.run();
  assert.equal(f.row().result, null);
  assert.equal((await f.view()).state, 'pending');
  f.deps.settle = settle;
  await f.resume();
  assert.equal((await f.view()).reason, 'payment');
  assert.deepEqual(f.calls, [id]);
  assert.equal((await f.read({ requestId: crypto.randomUUID() })).outcome, 'ok');
});

test('an interrupted queue acknowledgement keeps the same reservation recoverable', async t => {
  const f = await setup(t);
  const queue = f.route.jobs;
  f.route.jobs = async (...args) => { await queue(...args); throw new Error('lost'); };
  assert.equal((await f.read()).outcome, 'ok');
  f.route.jobs = queue;
  await f.resume();
  assert.equal((await f.view()).state, 'completed');
  assert.deepEqual(f.calls, [id]);
});

test('another device cannot delete the report while a paid reading is settling', async t => {
  const f = await setup(t);
  assert.equal((await f.read()).job.basis, 'paid');
  f.deps.pay = async () => 'pending';
  await f.jobs.run();
  assert.equal(f.ledger.remove(user, report), false);
  f.deps.pay = async () => 'ok';
  await f.resume();
  assert.equal((await f.view()).state, 'completed');
  assert.equal(f.ledger.remove(user, report), true);
});
