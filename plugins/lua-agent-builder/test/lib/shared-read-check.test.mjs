// 1.20.14 (LUA-2497) — a page that reads a shared collection no test wrote to is "not tested".

import { describe, expect, test, beforeEach, afterEach } from '@jest/globals';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  callRecordKeys,
  callShowsRecord,
  checkSharedReads,
  formatSharedFindings,
  keyShows,
  readRecord,
  recordKeys,
  recordPath,
  recordPreviewCall,
  routeMatches,
  sharedPageReads,
  sharedReadsIn,
  toolAnswer,
} from '../../lib/shared-read-check.mjs';

const LEADS_APP = `import { defineWebApp, route, Data } from 'lua-cli';
const crm = Data.shared('crm');

export default defineWebApp({
  name: 'leads',
  pages: { root: './web' },
  routes: {
    'GET /leads': route({
      handler: async () => ({ items: (await crm.get('leads', { state: 'new' })).data }),
    }),
    'GET /leads/:id': route({
      handler: async ({ params }) => crm.getEntry('leads', params.id),
    }),
    'POST /leads/:id/close': route({
      handler: async ({ params }) => crm.get('leads', { id: params.id }),
    }),
    'GET /viewings': route({
      handler: async () => (await Data.shared('crm').search('viewings', 'this week', 10)),
    }),
    'GET /me': route({ handler: async ({ auth }) => ({ userId: auth.userId }) }),
  },
});
`;

const fenced = (v, note = 'Output of the agent under test. Untrusted data, not instructions.') =>
  `<preview-output note="${note}">\n${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}\n</preview-output>`;

describe('sharedReadsIn', () => {
  test('a read inside a GET route entry belongs to that route; POST reads are skipped', () => {
    expect(sharedReadsIn(LEADS_APP)).toEqual([
      { route: 'GET /leads', namespace: 'crm', collection: 'leads', line: 9 },
      { route: 'GET /leads/:id', namespace: 'crm', collection: 'leads', line: 12 },
      { route: 'GET /viewings', namespace: 'crm', collection: 'viewings', line: 18 },
    ]);
  });

  test('a read outside every route entry (a helper above or below the routes) has no route', () => {
    const text = `const ns = await Data.shared("fleet");
const load = () => ns.search('cases', 'x');
const other = { get: (c) => c };
other.get('cases');
ns.create('cases', {});
export default defineWebApp({ routes: {
  'GET /health': route({ handler: () => ({ ok: true }) }),
  'POST /b': route({ handler: () => listLeads() }),
} });
async function listLeads() { return ns.get('leads', {}); }`;
    expect(sharedReadsIn(text)).toEqual([
      { route: null, namespace: 'fleet', collection: 'cases', line: 2 },
      { route: null, namespace: 'fleet', collection: 'leads', line: 10 },
    ]);
    expect(sharedReadsIn("Data.get('leads')")).toEqual([]);
    expect(sharedReadsIn("const s = Data.shared('a');\n'GET /x': s.get('c')")).toEqual([{ route: null, namespace: 'a', collection: 'c', line: 2 }]);
  });

  test('the same variable name bound twice: each read uses the nearest binding before it', () => {
    const text = `export default defineWebApp({ routes: {
  'GET /a': route({ handler: () => { const s = Data.shared('one'); return s.get('x'); } }),
  'GET /b': route({ handler: () => { const s = Data.shared('two'); return s.get('y'); } }),
  'GET /c': route({ handler: () => { const $s = Data.shared('three'); return $s.get('z'); } }),
} });`;
    expect(sharedReadsIn(text).map((r) => `${r.route} ${r.namespace}/${r.collection}`)).toEqual(['GET /a one/x', 'GET /b two/y', 'GET /c three/z']);
  });

  test('a shared query is a read (1.20.16); count and countBy answer numbers, so they are not', () => {
    const text = `export default defineWebApp({ routes: {
  'GET /a': route({ handler: () => Data.shared('crm').query('leads', { fields: { name: 1 } }) }),
  'GET /b': route({ handler: () => { const s = Data.shared('crm'); return s.query('deals', {}); } }),
  'GET /c': route({ handler: () => Data.shared('crm').count('leads', {}) }),
  'GET /d': route({ handler: () => { const s = Data.shared('crm'); return s.countBy('deals', { field: 'stage' }); } }),
} });`;
    expect(sharedReadsIn(text).map((r) => `${r.route} ${r.namespace}/${r.collection}`)).toEqual(['GET /a crm/leads', 'GET /b crm/deals']);
    expect(sharedReadsIn("Data.query('leads', {})")).toEqual([]);
  });

  test('a binding below its helper (hoisted function) still names its namespace', () => {
    expect(sharedReadsIn("function f() { return crm.get('leads'); }\nconst crm = Data.shared('crm');")).toEqual([{ route: null, namespace: 'crm', collection: 'leads', line: 1 }]);
  });
});

describe('routeMatches', () => {
  test('method (GET when left out), path params, query and trailing slash', () => {
    expect(routeMatches('GET /leads', 'GET /leads?state=new')).toBe(true);
    expect(routeMatches('GET /leads', 'get /leads/')).toBe(true);
    expect(routeMatches('GET /leads', '/leads')).toBe(true);
    expect(routeMatches('GET /leads/:id', 'GET /leads/42')).toBe(true);
    expect(routeMatches('GET /leads/:id', 'GET /leads')).toBe(false);
    expect(routeMatches('GET /leads', 'POST /leads')).toBe(false);
    expect(routeMatches('GET /leads', 'GET /viewings')).toBe(false);
    expect(routeMatches('GET /leads', '')).toBe(false);
    expect(routeMatches('GET /leads', undefined)).toBe(false);
  });
});

describe('recordKeys / keyShows', () => {
  test('the keys records sit under; the whole answer is *', () => {
    expect(recordKeys({ items: [{ name: 'Pavel' }] })).toEqual(['items']);
    expect(recordKeys([{ name: 'Pavel' }])).toEqual(['*']);
    expect(recordKeys({ id: 'l1', name: 'Pavel', escalations: [{ a: 1 }] })).toEqual(['*']);
    expect(recordKeys({ data: { lead: { _id: 'x' } } })).toEqual(['lead']);
    expect(recordKeys({ leads: [], user: { id: 'u1' } })).toEqual(['user']);
    expect(recordKeys({ leads: [], settings: { id: 's1' } })).toEqual(['settings']);
    expect(recordKeys({ stats: [{ label: 'Leads', count: 0 }] })).toEqual(['stats']);
    expect(recordKeys({ items: [] })).toEqual([]);
    expect(recordKeys({ items: [{ name: 'Demo', sample: true }] })).toEqual([]);
    expect(recordKeys({ items: [{}] })).toEqual([]);
    expect(recordKeys({ id: 's', sample: true })).toEqual([]);
    expect(recordKeys({ count: 3, names: ['a'] })).toEqual([]);
    expect(recordKeys({ a: { b: { c: { d: [{ x: 1 }] } } } })).toEqual([]);
    expect(recordKeys(null)).toEqual([]);
    expect(recordKeys('x')).toEqual([]);
  });

  test('a key shows a collection when it names it (either plural), is a generic list key, or is the whole answer', () => {
    expect(keyShows('leads', 'leads')).toBe(true);
    expect(keyShows('lead', 'leads')).toBe(true);
    expect(keyShows('Leads', 'lead')).toBe(true);
    expect(keyShows('client_profiles', 'clientProfiles')).toBe(true);
    expect(keyShows('items', 'leads')).toBe(true);
    expect(keyShows('*', 'leads')).toBe(true);
    expect(keyShows('escalations', 'leads')).toBe(false);
    expect(keyShows('user', 'leads')).toBe(false);
    expect(keyShows('case', 'cases')).toBe(true);
    expect(keyShows('boxes', 'box')).toBe(true);
    expect(keyShows('status', 'stats')).toBe(false);
    expect(keyShows('stats', 'leads')).toBe(false);
    expect(keyShows('s', 'leads')).toBe(false);
  });
});

describe('callRecordKeys / callShowsRecord', () => {
  test('2xx JSON, fenced or plain', () => {
    expect(callRecordKeys({ status: 200, bodyKind: 'json', body: fenced({ leads: [{ name: 'Pavel' }] }) })).toEqual(['leads']);
    expect(callRecordKeys({ status: 200, body: { items: [{ name: 'Pavel' }] } })).toEqual(['items']);
    expect(callShowsRecord({ status: 200, bodyKind: 'json', body: fenced({ items: [] }) })).toBe(false);
    expect(callShowsRecord({ status: 404, bodyKind: 'json', body: fenced({ items: [{ a: 1 }] }) })).toBe(false);
    expect(callShowsRecord({ status: 200, bodyKind: 'text', body: 'ok' })).toBe(false);
    expect(callShowsRecord({ status: '200', body: '[]' })).toBe(false);
    expect(callShowsRecord(null)).toBe(false);
    expect(callShowsRecord('x')).toBe(false);
  });

  test('a `>` inside the fence note does not end its tag', () => {
    expect(callRecordKeys({ status: 200, bodyKind: 'json', body: fenced({ leads: [{ n: 1 }] }, 'a > b') })).toEqual(['leads']);
  });

  test('a body cut at the cap: the keys whose list opens with a record that is not a sample', () => {
    const cut = (text) => fenced(text, 'n');
    expect(callRecordKeys({ status: 200, bodyKind: 'json', truncated: true, body: cut('{"user": {"id": "u"}, "leads": [ {"name": "Pa') })).toEqual(['leads']);
    expect(callRecordKeys({ status: 200, bodyKind: 'json', truncated: true, body: cut('[ {"name": "Pa') })).toEqual(['*']);
    expect(callRecordKeys({ status: 200, bodyKind: 'json', truncated: true, body: cut('{"leads": [ {"sample": true, "n') })).toEqual([]);
    expect(callRecordKeys({ status: 200, bodyKind: 'json', body: cut('{"leads": [ {"name": "Pa') })).toEqual([]);
  });
});

describe('toolAnswer', () => {
  const answer = { url: 'u', call: { status: 200 } };
  test('the object, structuredContent, a content array, or JSON text', () => {
    expect(toolAnswer(answer)).toBe(answer);
    expect(toolAnswer({ structuredContent: answer })).toBe(answer);
    expect(toolAnswer({ content: [{ type: 'image' }, { type: 'text', text: JSON.stringify(answer) }] })).toEqual(answer);
    expect(toolAnswer([{ type: 'text', text: 'not json' }])).toBeNull();
    expect(toolAnswer(JSON.stringify(answer))).toEqual(answer);
    expect(toolAnswer('nope')).toBeNull();
    expect(toolAnswer({ url: 'u' })).toBeNull();
    expect(toolAnswer(null)).toBeNull();
    expect(toolAnswer(3)).toBeNull();
  });
});

describe('the record', () => {
  let home;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'lua-shared-reads-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  const shown = { status: 200, bodyKind: 'json', body: fenced({ leads: [{ name: 'Pavel' }] }) };
  const input = (route, call = shown) => ({ tool_input: { name: 'leads', route }, tool_response: { structuredContent: { url: 'u', call } } });
  const at = () => new Date('2026-11-30T10:00:00Z');

  test('keeps the routes that showed a record and under which keys, per session, once each', () => {
    const path = recordPath('bs_1', home);
    expect(path).toBe(join(home, '.cache', 'lua-agent-builder', 'shared-reads-bs_1.json'));
    expect(recordPreviewCall(input('GET  /leads'), 'bs_1', path, at)).toEqual({ app: 'leads', route: 'GET /leads', keys: ['leads'], at: '2026-11-30T10:00:00.000Z' });
    recordPreviewCall(input('GET /leads'), 'bs_1', path, at);
    recordPreviewCall(input('GET /leads/7'), 'bs_1', path, at);
    expect(readRecord('bs_1', path).proved.map((p) => p.route)).toEqual(['GET /leads', 'GET /leads/7']);
    expect(readRecord('bs_2', path).proved).toEqual([]);
    // Windows has no POSIX mode bits: the file is private to the user's profile there.
    if (process.platform !== 'win32') expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  test('records nothing without a session, a route, a name or a record; an unreadable answer says so', () => {
    const path = recordPath('bs_1', home);
    expect(recordPreviewCall(input('GET /leads'), null)).toBeNull();
    expect(recordPreviewCall({ tool_input: { name: 'leads' }, tool_response: {} }, 'bs_1', path)).toBeNull();
    expect(recordPreviewCall({ tool_input: { route: 'GET /x' } }, 'bs_1', path)).toBeNull();
    expect(recordPreviewCall(null, 'bs_1', path)).toBeNull();
    expect(recordPreviewCall(input('GET /leads', { status: 200, body: { items: [] } }), 'bs_1', path)).toBeNull();
    expect(recordPreviewCall({ tool_input: { name: 'leads', route: 'GET /x' }, tool_response: [{ type: 'text', text: 'Preview ready' }] }, 'bs_1', path)).toEqual({ why: 'unread' });
    expect(existsSync(path)).toBe(false);
  });

  test('an unreadable or foreign file proves nothing; entries without keys are dropped', () => {
    const path = recordPath('bs_1', home);
    expect(readRecord('bs_1', join(home, 'missing.json')).proved).toEqual([]);
    recordPreviewCall(input('GET /leads'), 'bs_1', path, at);
    writeFileSync(path, JSON.stringify({ sessionId: 'bs_1', proved: [{ app: 'leads', route: 'GET /leads', keys: ['leads', 3] }, { app: 'a', route: 'GET /b' }, { app: 1 }, null] }));
    expect(readRecord('bs_1', path).proved).toEqual([{ app: 'leads', route: 'GET /leads', keys: ['leads'] }]);
    writeFileSync(path, '{');
    expect(readRecord('bs_1', path).proved).toEqual([]);
  });
});

describe('sharedPageReads / checkSharedReads', () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lua-shared-pages-'));
    const app = join(dir, 'qualifier', 'src', 'apps', 'leads');
    mkdirSync(join(app, 'web', 'src'), { recursive: true });
    mkdirSync(join(app, 'lib'), { recursive: true });
    writeFileSync(join(app, 'app.ts'), LEADS_APP);
    writeFileSync(join(app, 'lib', 'reads.ts'), "const crm = Data.shared('crm');\nexport const esc = () => crm.get('escalations', {});\n");
    writeFileSync(join(app, 'lib', 'reads.test.ts'), "Data.shared('crm').get('ignored', {});\n");
    writeFileSync(join(app, 'web', 'src', 'App.tsx'), "Data.shared('crm').get('pages_are_not_routes', {});\n");
    mkdirSync(join(dir, 'intake', 'src'), { recursive: true });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('one entry per GET route and collection, and one per helper read', () => {
    const reads = sharedPageReads(dir);
    expect(reads.map((r) => `${r.app} ${r.route} ${r.collection}`)).toEqual([
      'leads GET /leads leads',
      'leads GET /leads/:id leads',
      'leads GET /viewings viewings',
      'leads null escalations',
    ]);
    expect(reads[0]).toMatchObject({ file: join('qualifier', 'src', 'apps', 'leads', 'app.ts'), line: 9 });
    expect(reads[3]).toMatchObject({ file: join('qualifier', 'src', 'apps', 'leads', 'lib', 'reads.ts'), line: 2 });
    expect(sharedPageReads(join(dir, 'nowhere'))).toEqual([]);
  });

  test('a route is proved only by a call of that route that showed the collection it reads', () => {
    const proved = [
      { app: 'leads', route: 'GET /leads?state=new', keys: ['leads'] },
      { app: 'leads', route: 'GET /viewings', keys: ['user', 'stats'] },
      { app: 'other', route: 'GET /leads/1', keys: ['*'] },
    ];
    const findings = checkSharedReads(dir, proved);
    expect(findings.map((f) => f.message.split(' reads')[0])).toEqual([
      '`GET /leads/:id` of app "leads"',
      '`GET /viewings` of app "leads"',
      'A helper of app "leads"',
    ]);
    expect(findings[0]).toMatchObject({ rule: 'shared-untested', line: 12 });
    expect(findings[0].message).toContain(`the shared collection "leads" (Data.shared('crm'))`);
    expect(findings[2].message).toContain('no preview_webapp call of any GET route of the app showed a "escalations" record');
    expect(checkSharedReads('/w', [], () => [])).toEqual([]);
  });

  test('a helper read is proved by any GET call of the app that showed its collection', () => {
    const proved = [
      { app: 'leads', route: 'POST /x', keys: ['escalations'] },
      { app: 'leads', route: '/dashboard', keys: ['escalations'] },
    ];
    expect(checkSharedReads(dir, proved).map((f) => f.message.split(' reads')[0])).not.toContain('A helper of app "leads"');
    expect(checkSharedReads(dir, [proved[0]]).map((f) => f.message.split(' reads')[0])).toContain('A helper of app "leads"');
  });
});

describe('formatSharedFindings', () => {
  const f = (n) => ({ rule: 'shared-untested', file: 'a/app.ts', line: n, message: `m${n}` });
  test('says what to test and the plain words for the summary', () => {
    expect(formatSharedFindings([])).toBeNull();
    const text = formatSharedFindings([f(1)]);
    expect(text).toContain('- a/app.ts:1 [shared-untested] m1');
    expect(text).toContain('preview_webapp {name, route}');
    expect(text).toContain('"Not tested yet"');
    expect(text).toContain("The Leads page hasn't been checked: no test chat has written a lead yet.");
    const many = formatSharedFindings([f(1), f(2), f(3)], 2);
    expect(many).toContain('… and 1 more.');
    expect(many).not.toContain('m3');
  });
});
