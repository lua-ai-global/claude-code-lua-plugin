// 1.20.14 (LUA-2497) — a page that reads a shared collection no test wrote to is "not tested".
//
// Studio fleet QA, 24 Nov 2026 (prod): an estate agency's Leads page went live reading `leads`, a shared collection
// nothing wrote. A client's chat reached the Qualifier, which saved a profile and escalations, never a lead; the owner
// found "No leads yet" himself. The builder had been told a test chat could not write shared data, so the hand-off and
// the page that reads it were left for "one dry-run record after the release". Since 18 Nov 2026 (lua-core-services
// #8497) every test chat of a build session reads and writes one session copy of the shared collections, and a
// `preview_webapp {route}` call reads that same copy. So a hand-off and its page can be checked before the release.
//
// The platform keeps no record of which shared collections a test wrote. The proof used here: a `preview_webapp
// {route}` call that answered 2xx with a record that is not a sample, under a key that names the collection the route
// reads (`{ leads: [...] }` for `leads`), or under a generic list key (`items`, `data`, …), or as the whole answer (a
// list, or one entry with an id). A record under another key (`{ leads: [], user: { id } }`, `{ stats: [...] }`) proves
// nothing: that is the incident's shape, where escalations existed and leads did not. The preview's shared data is the
// session copy, which only this session's tests write.
//   - recordPreviewCall (PostToolUse on preview_webapp) stores the routes that showed a record, and under which keys.
//   - checkSharedReads (PreToolUse on request_release) reads each web app's route code, finds the GET routes that read
//     a `Data.shared` collection, and returns a finding for each one no recorded call proved.
// Static and warn-only like lib/webapp-check.mjs: it never blocks a release.
//
// 1.21.1 — a page that COUNTS a shared collection (`count` / `countBy`) is "not tested" the same way. A
// count answers a number, not a record, so its proof is a `preview_webapp {route}` call of that route that answered 2xx
// JSON with a `count` above 0 or non-empty `buckets` (or a plain number above 0) as the whole answer or under a key
// naming the collection (countKeys; matched with keyShows, as for records). A count of 0 proves nothing: that is the
// tile showing 0 because no test wrote a row. Count reads get their own rule (`shared-count-untested`) and their own
// stored entries (`{app, route, kind: 'count', keys, at}`). A count entry never clears a record read. A record entry
// clears a count read only under a key naming the collection (not the whole answer or a generic list key), because
// records shown prove the collection has rows. There is no hook on test chats, so which collection a test wrote is not known: a positive count is it.

import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { agentRoots } from './webapp-check.mjs';

const ROUTE_FILE_EXT = /\.(?:ts|js|mjs)$/;
const MAX_BYTES = 400_000;
const MAX_FILES = 60;
/** At most this many proved routes are kept per session (a session previews a few dozen). */
const MAX_PROVED = 500;

const ROUTE_KEY = /['"`](GET|POST|PUT|PATCH|DELETE) (\/[^'"`\s]*)['"`]\s*:/g;
const ROUTES_OPEN = /\broutes\s*:\s*\{/g;
const SHARED_VAR = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?Data\.shared\(\s*['"`]([^'"`]+)['"`]\s*\)/g;
const SHARED_READ_DIRECT = /\bData\.shared\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.\s*(get|getEntry|search|query|count|countBy)\(\s*['"`]([^'"`]+)['"`]/g;
/** Reads that answer records (`get`, `getEntry`, `search`, `query`) or numbers (`count`, `countBy`: count reads, 1.21.1). */
const READ_VERBS = '(get|getEntry|search|query|count|countBy)';
const COUNT_VERBS = new Set(['count', 'countBy']);
/** The kind a stored count proof carries; a stored entry without `kind` is a record proof (the only shape before 1.21.1). */
export const COUNT = 'count';
/** The key a whole-answer record is stored under (a list, or one entry with an id). */
export const WHOLE = '*';
/** List keys that say nothing about which collection they hold: a record under them counts for any collection. */
const GENERIC_KEYS = new Set(['items', 'data', 'rows', 'results', 'records', 'entries', 'list']);

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

function readSmall(file) {
  try {
    if (statSync(file).size > MAX_BYTES) return null;
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** Route files of one app: `src/apps/<name>/**` without its `web/` pages, `app.ts` first. */
function routeFiles(appDir) {
  const out = [];
  const walk = (dir, depth) => {
    if (out.length >= MAX_FILES * 4 || depth > 4) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (!['web', 'node_modules', 'dist', '.lua'].includes(e.name)) walk(full, depth + 1);
      } else if (e.isFile() && ROUTE_FILE_EXT.test(e.name) && !/\.(?:test|spec)\./.test(e.name)) {
        out.push(full);
      }
    }
  };
  walk(appDir, 0);
  const top = join(appDir, 'app.ts');
  return out.sort((a, b) => (a === top ? -1 : b === top ? 1 : a.localeCompare(b))).slice(0, MAX_FILES);
}

/** Index of the `}` that closes the `{` at `open` (strings and comments are not parsed; route files rarely need it). */
function closingBrace(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return text.length;
}

/**
 * The shared reads in one route file: `{ route, namespace, collection, line }`, plus `kind: 'count'` for a `count` /
 * `countBy` read. A read inside a route entry (from its key to the next key, or to the end of the `routes` object)
 * belongs to that route. A read anywhere else (a helper, above or below the routes) has `route: null`. Reads in
 * POST/PUT/PATCH/DELETE routes are not page reads: skipped.
 * @param {string} text
 * @returns {Array<{route: string|null, namespace: string, collection: string, line: number, kind?: 'count'}>}
 */
export function sharedReadsIn(text) {
  const spans = [];
  for (const open of text.matchAll(ROUTES_OPEN)) {
    const start = open.index + open[0].length - 1;
    const end = closingBrace(text, start);
    const keys = [...text.slice(start, end).matchAll(ROUTE_KEY)].map((m) => ({ index: start + m.index, method: m[1], path: m[2] }));
    keys.forEach((k, i) => spans.push({ ...k, end: keys[i + 1]?.index ?? end }));
  }
  const bindings = [...text.matchAll(SHARED_VAR)].map((m) => ({ index: m.index, name: m[1], namespace: m[2] }));
  const reads = [];
  for (const m of text.matchAll(SHARED_READ_DIRECT)) reads.push({ index: m.index, namespace: m[1], verb: m[2], collection: m[3] });
  for (const name of new Set(bindings.map((b) => b.name))) {
    const mine = bindings.filter((b) => b.name === name);
    const re = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*\\.\\s*${READ_VERBS}\\(\\s*['"\`]([^'"\`]+)['"\`]`, 'g');
    for (const m of text.matchAll(re)) {
      // The nearest binding before the read (a handler's own `const crm = …`), else the first one (a hoisted helper).
      const binding = mine.filter((b) => b.index < m.index).pop() ?? mine[0];
      reads.push({ index: m.index, namespace: binding.namespace, verb: m[1], collection: m[2] });
    }
  }
  const out = [];
  for (const r of reads.sort((a, b) => a.index - b.index)) {
    const owner = spans.find((s) => s.index <= r.index && r.index < s.end);
    if (owner && owner.method !== 'GET') continue;
    const read = { route: owner ? `GET ${owner.path}` : null, namespace: r.namespace, collection: r.collection, line: lineOf(text, r.index) };
    out.push(COUNT_VERBS.has(r.verb) ? { ...read, kind: COUNT } : read);
  }
  return out;
}

/**
 * Whether a called path (`GET /leads/42?x=1`, or `/leads/42`: GET) is the route `GET /leads/:id`.
 * @param {string} route
 * @param {string} called
 */
export function routeMatches(route, called) {
  const [method, path] = route.split(' ');
  const m = /^\s*(?:([A-Za-z]+)\s+)?(\/\S*)/.exec(String(called ?? ''));
  if (!m || (m[1] ?? 'GET').toUpperCase() !== method) return false;
  const want = path.replace(/\/+$/, '').split('/');
  const got = m[2].split(/[?#]/)[0].replace(/\/+$/, '').split('/');
  return want.length === got.length && want.every((seg, i) => seg.startsWith(':') ? got[i] !== '' : seg === got[i]);
}

/**
 * The shared reads of every web app's routes under `cwd`: one per GET route and collection, and one per helper read
 * (`route: null`: its route is not known, so any GET route of the app that shows the collection proves it).
 * @param {string} cwd
 * A route that both lists and counts one collection gives two entries, one of each kind.
 * @returns {Array<{app: string, route: string|null, namespace: string, collection: string, file: string, line: number, kind?: 'count'}>}
 */
export function sharedPageReads(cwd) {
  const out = [];
  for (const root of agentRoots(cwd)) {
    const apps = join(root, 'src', 'apps');
    let names = [];
    try {
      names = readdirSync(apps);
    } catch {
      continue;
    }
    for (const app of names) {
      const seen = new Set();
      for (const file of routeFiles(join(apps, app))) {
        const text = readSmall(file);
        if (text === null) continue;
        for (const r of sharedReadsIn(text)) {
          const key = `${r.route}|${r.collection}|${r.kind ?? 'record'}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ app, ...r, file: relative(cwd, file) || basename(file) });
        }
      }
    }
  }
  return out;
}

// ─── What a preview call showed ─────────────────────────────────────────────────────────────────────────────────────

/** A row that is a record: a non-empty object not marked `sample`. */
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && v.sample !== true && Object.keys(v).length > 0;

/**
 * The keys a parsed route answer holds records under: `*` for the whole answer (a list of records, or one entry with
 * an id), else each object key whose value is a list with a record, or an entry with an id (`{ lead: { id } }`).
 * @param {unknown} value
 * @returns {string[]}
 */
export function recordKeys(value) {
  const keys = new Set();
  const visit = (v, key, depth) => {
    if (depth > 3 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      // countBy bucket rows (`[{ value, count }]`) are counts, not records (1.21.1).
      if (!isBucketList(v) && v.some(isRecord)) keys.add(key);
      return;
    }
    if (v.sample === true) return;
    if ('id' in v || '_id' in v) {
      keys.add(key);
      if (key === WHOLE) return;
    }
    for (const [k, child] of Object.entries(v)) visit(child, k, depth + 1);
  };
  visit(value, WHOLE, 0);
  return [...keys];
}

/** Whether a key holds records of `collection`: the same word (either one plural), a generic list key, or the whole. */
export function keyShows(key, collection) {
  if (key === WHOLE || GENERIC_KEYS.has(key.toLowerCase())) return true;
  // Singular and plural forms: `lead`/`leads`, `case`/`cases`, `box`/`boxes`.
  const forms = (s) => {
    const base = s.toLowerCase().replace(/[^a-z0-9]/g, '');
    return new Set([base, base.replace(/s$/, ''), base.replace(/es$/, '')].filter(Boolean));
  };
  const theirs = forms(collection);
  return [...forms(key)].some((f) => theirs.has(f));
}

// Attribute values are quoted, so a `>` inside one does not end the tag.
const FENCE = /^\s*<preview-output\b(?:"[^"]*"|[^>"])*>\n?([\s\S]*?)\n?<\/preview-output>\s*$/;

/**
 * The record keys a `preview_webapp` answer's `call` showed (2xx JSON), or [] when it showed none.
 * @param {unknown} call
 * @returns {string[]}
 */
export function callRecordKeys(call) {
  if (!call || typeof call !== 'object') return [];
  const c = /** @type {{status?: unknown, body?: unknown, bodyKind?: unknown, truncated?: unknown}} */ (call);
  if (typeof c.status !== 'number' || c.status < 200 || c.status > 299) return [];
  if (c.bodyKind !== undefined && c.bodyKind !== 'json') return [];
  let body = c.body;
  if (typeof body === 'string') {
    const inner = FENCE.exec(body)?.[1] ?? body;
    try {
      body = JSON.parse(inner);
    } catch {
      // A body cut at the size cap: the keys whose list opens with a record (`"leads": [ {`), or the whole answer.
      if (c.truncated !== true) return [];
      const keys = new Set();
      if (/^\s*\[\s*\{(?!\s*"sample"\s*:\s*true)/.test(inner)) keys.add(WHOLE);
      for (const m of inner.matchAll(/"([^"\\]{1,128})"\s*:\s*\[\s*\{(?!\s*"sample"\s*:\s*true)/g)) keys.add(m[1]);
      return [...keys];
    }
  }
  return recordKeys(body);
}

/** A countBy bucket list: non-empty, and every item a plain object whose own keys are exactly `value` and a numeric `count`. */
const isBucketList = (list) =>
  list.length > 0 &&
  list.every((b) => {
    if (b === null || typeof b !== 'object' || Array.isArray(b) || typeof b.count !== 'number') return false;
    const own = Object.keys(b);
    return own.length === 2 && own.includes('value') && own.includes('count');
  });

/** A bucket list (wrapped in `{ buckets }` or bare) proves a count only when one bucket counts above 0. */
const isPositiveBuckets = (list) => isBucketList(list) && list.some((b) => b.count > 0);

/**
 * The keys a parsed answer holds a positive count under, at most three levels down, matched later with keyShows like
 * record keys: `*` for a whole answer that is one count (`{ count: 3 }`, `{ buckets: [ … ] }`), the key above a
 * `{ count }` / `{ buckets }` object (`{ leads: { count: 3 } }` → `leads`), and the key of a plain number above 0
 * (`{ leads: 3 }` → `leads`; not a generic list key such as `data`). A bare bucket list (countBy's `buckets`, returned
 * unwrapped: `[{ value, count }]`) with a count above 0 counts too, as the whole answer or under its key. Other lists
 * are not entered: a `count` field on a record in a list (`{ escalations: [{ id, count: 2 }] }`) is a record's field,
 * not a count answer.
 * @param {unknown} value
 * @returns {string[]}
 */
export function countKeys(value) {
  const keys = new Set();
  const visit = (v, key, depth) => {
    if (depth > 3) return;
    if (typeof v === 'number') {
      if (v > 0 && key !== WHOLE && key !== 'count' && !GENERIC_KEYS.has(key.toLowerCase())) keys.add(key);
      return;
    }
    if (Array.isArray(v)) {
      if (key !== 'buckets' && isPositiveBuckets(v) && (key === WHOLE || !GENERIC_KEYS.has(key.toLowerCase()))) keys.add(key);
      return;
    }
    if (v === null || typeof v !== 'object' || v.sample === true) return;
    const counted = (typeof v.count === 'number' && v.count > 0) || (Array.isArray(v.buckets) && isPositiveBuckets(v.buckets));
    // Under a generic key (`{ data: { count: 3 } }`) the collection is unknown: nothing is stored, except at the top.
    if (counted && (key === WHOLE || !GENERIC_KEYS.has(key.toLowerCase()))) keys.add(key);
    for (const [k, child] of Object.entries(v)) visit(child, k, depth + 1);
  };
  visit(value, WHOLE, 0);
  return [...keys];
}

/**
 * The count keys a `preview_webapp` answer's `call` (2xx JSON) showed, or []. A body cut at the size cap is not
 * parsed: count answers are small, so a cut one proves nothing.
 * @param {unknown} call
 * @returns {string[]}
 */
export function callCountKeys(call) {
  if (!call || typeof call !== 'object') return [];
  const c = /** @type {{status?: unknown, body?: unknown, bodyKind?: unknown}} */ (call);
  if (typeof c.status !== 'number' || c.status < 200 || c.status > 299) return [];
  if (c.bodyKind !== undefined && c.bodyKind !== 'json') return [];
  let body = c.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(FENCE.exec(body)?.[1] ?? body);
    } catch {
      return [];
    }
  }
  return countKeys(body);
}

/** Whether a call showed at least one record (under any key). */
export const callShowsRecord = (call) => callRecordKeys(call).length > 0;

// ─── The record of proved routes ────────────────────────────────────────────────────────────────────────────────────

/** Where this build session's proved routes are kept (outside the agent folders, so nothing is pushed). */
export function recordPath(sessionId, home = homedir()) {
  return join(home, '.cache', 'lua-agent-builder', `shared-reads-${sessionId}.json`);
}

/**
 * The session's stored proofs, as one list: record entries `{app, route, keys, at}` and count entries
 * `{app, route, kind: 'count', keys, at}`. On disk, records sit in `proved` (the only list before 1.21.1) and counts in
 * their own `provedCounts` list, so a 1.21.0 reader of a newer file never takes a count proof for a record proof.
 * Entries without an app, a route or keys are dropped.
 * @returns {{sessionId: string, proved: Array<{app: string, route: string, keys: string[], kind?: 'count', at?: string}>}}
 */
export function readRecord(sessionId, path = recordPath(sessionId)) {
  try {
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    if (doc?.sessionId === sessionId && Array.isArray(doc.proved)) {
      const load = (list, extra) =>
        (Array.isArray(list) ? list : [])
          .filter((p) => typeof p?.app === 'string' && typeof p?.route === 'string' && Array.isArray(p?.keys) && p.kind === undefined)
          .map((p) => ({ ...p, keys: p.keys.filter((k) => typeof k === 'string'), ...extra }));
      return { sessionId, proved: [...load(doc.proved, {}), ...load(doc.provedCounts, { kind: COUNT })] };
    }
  } catch {
    /* none yet, or unreadable: nothing is proved */
  }
  return { sessionId, proved: [] };
}

/** Writes the proofs, records in `proved` and counts (without their `kind`) in `provedCounts`, at most MAX_PROVED each. */
function writeRecord({ sessionId, proved }, path) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  const doc = {
    sessionId,
    proved: proved.filter((p) => p.kind === undefined).slice(-MAX_PROVED),
    provedCounts: proved.filter((p) => p.kind === COUNT).map(({ kind: _kind, ...p }) => p).slice(-MAX_PROVED),
  };
  writeFileSync(tmp, JSON.stringify(doc), { mode: 0o600 });
  renameSync(tmp, path);
}

/** The JSON object a tool answer carries: the object itself, `structuredContent`, or the JSON of a text part. */
export function toolAnswer(response) {
  if (response == null) return null;
  if (typeof response === 'string') {
    try {
      return toolAnswer(JSON.parse(response));
    } catch {
      return null;
    }
  }
  if (Array.isArray(response)) {
    for (const part of response) {
      const found = part?.type === 'text' ? toolAnswer(part.text) : null;
      if (found) return found;
    }
    return null;
  }
  if (typeof response !== 'object') return null;
  if (response.call && typeof response.call === 'object') return response;
  if (response.structuredContent) return toolAnswer(response.structuredContent);
  if (Array.isArray(response.content)) return toolAnswer(response.content);
  return null;
}

/**
 * PostToolUse on `preview_webapp`: remember a route call that showed a record and, as a separate entry (1.21.1), one
 * that showed a positive count, with the keys it sat under (countKeys). Returns the stored record entry (else the count entry), null when
 * the call showed neither, or `{why}` (`unread` when the answer had no `call` this code could read: a changed result
 * shape). A later call that shows nothing keeps the earlier proof.
 * Two hooks that run at once can both read the old file; the write is checked and retried, so neither proof is lost.
 * @param {{tool_input?: unknown, tool_response?: unknown}|null} input
 * @param {string|null} sessionId
 * @param {string} [path]
 * @param {() => Date} [now]
 */
export function recordPreviewCall(input, sessionId, path = sessionId ? recordPath(sessionId) : '', now = () => new Date()) {
  if (!sessionId) return null;
  const args = /** @type {{name?: unknown, route?: unknown}} */ (input?.tool_input ?? {});
  if (typeof args.name !== 'string' || typeof args.route !== 'string') return null;
  const answer = toolAnswer(input?.tool_response);
  if (!answer) return { why: 'unread' };
  const route = args.route.trim().replace(/\s+/, ' ');
  const at = now().toISOString();
  const keys = callRecordKeys(answer.call);
  const counted = callCountKeys(answer.call);
  const entries = [
    ...(keys.length ? [{ app: args.name, route, keys, at }] : []),
    ...(counted.length ? [{ app: args.name, route, kind: COUNT, keys: counted, at }] : []),
  ];
  if (!entries.length) return null;
  const same = (a, b) => a.app === b.app && a.route === b.route && a.kind === b.kind;
  for (let attempt = 0; attempt < 3; attempt++) {
    const proved = readRecord(sessionId, path).proved.filter((p) => !entries.some((e) => same(p, e)));
    proved.push(...entries);
    writeRecord({ sessionId, proved }, path);
    const stored = readRecord(sessionId, path).proved;
    if (entries.every((e) => stored.some((p) => same(p, e)))) break;
  }
  return entries[0];
}

/**
 * Findings for the shared reads no recorded call proved. A record read needs a record entry that shows its collection;
 * a count read needs a count entry or a record entry of its route (of any GET route of the app, for a helper's count)
 * that shows it: records shown mean the collection is not empty. A count entry never clears a record read.
 * @param {string} cwd
 * @param {Array<{app: string, route: string, keys?: string[], kind?: 'count'}>} proved
 * @param {(cwd: string) => ReturnType<typeof sharedPageReads>} [reads]
 * @returns {Array<{rule: string, file: string, line: number, message: string}>}
 */
export function checkSharedReads(cwd, proved, reads = sharedPageReads) {
  const out = [];
  for (const r of reads(cwd)) {
    const counts = r.kind === COUNT;
    const shows = (p) => {
      if (p.app !== r.app || !Array.isArray(p.keys)) return false;
      if (!counts) return p.kind === undefined && p.keys.some((k) => keyShows(k, r.collection));
      if (p.kind === COUNT) return p.keys.some((k) => keyShows(k, r.collection));
      // A record proof clears a count read only when a key names the collection itself.
      // The whole answer or a generic list key could be any collection on the route.
      return p.keys.some((k) => k !== WHOLE && !GENERIC_KEYS.has(k.toLowerCase()) && keyShows(k, r.collection));
    };
    const sameRoute = (p) => (r.route === null ? /^\s*(?:GET\s+)?\//i.test(p.route) : routeMatches(r.route, p.route));
    if (proved.some((p) => shows(p) && sameRoute(p))) continue;
    const where = r.route ? `\`${r.route}\` of app "${r.app}"` : `A helper of app "${r.app}"`;
    const which = r.route ? 'that route' : 'any GET route of the app';
    if (counts) {
      out.push({
        rule: 'shared-count-untested',
        file: r.file,
        line: r.line,
        message: `${where} counts the shared collection "${r.collection}" (Data.shared('${r.namespace}')), and no preview_webapp call of ${which} answered a "${r.collection}" count above 0 or showed a "${r.collection}" record this session. Its tile will show 0 until a test chat writes a "${r.collection}" row and a preview of ${which} shows a count above 0, either as the whole answer (\`{ count }\`, \`{ buckets }\` or the bare bucket list \`[{ value, count }]\`) or under a key naming the collection (\`{ ${r.collection}: { count: 3 } }\`, \`{ ${r.collection}: 3 }\` or \`{ ${r.collection}: [{ value, count }] }\`).${r.route ? '' : ' A helper count is matched to no route: if no GET page uses it (a POST-only path), list it as empty by design or not a tile.'}`,
      });
      continue;
    }
    out.push({
      rule: 'shared-untested',
      file: r.file,
      line: r.line,
      message: `${where} reads the shared collection "${r.collection}" (Data.shared('${r.namespace}')), and no preview_webapp call of ${which} showed a "${r.collection}" record this session.`,
    });
  }
  return out;
}

/** The release warning for the unproved shared reads, or null. */
export function formatSharedFindings(findings, max = 12) {
  if (!findings.length) return null;
  const shown = findings.slice(0, max).map((f) => `- ${f.file}:${f.line} [${f.rule}] ${f.message}`);
  const more = findings.length > max ? [`- … and ${findings.length - max} more.`] : [];
  const counts = findings.some((f) => f.rule === 'shared-count-untested');
  return [
    `[lua] Hand-off check before this release: these pages ${counts ? 'read or count' : 'read'} records another agent hands over, and nothing in this session showed one there.`,
    ...shown,
    ...more,
    'A test chat writes shared collections to this session\'s own copy, and preview_webapp {route} reads that copy. So test it now: send the test chat that should write the record, then call preview_webapp {name, route} on the route above and check the record is there with the right fields. If you release without that, list each page under "Not tested yet" in plain words, e.g. "The Leads page hasn\'t been checked: no test chat has written a lead yet." (build-session.md §5).',
    ...(counts
      ? ['For a route that counts, the preview must answer a count above 0 (or non-empty buckets): a count of 0 is the tile no test filled. A collection that is empty by design can still be released; say so under "Not tested yet", e.g. "The New leads tile shows 0: no test chat has written a lead yet."']
      : []),
  ].join('\n');
}
