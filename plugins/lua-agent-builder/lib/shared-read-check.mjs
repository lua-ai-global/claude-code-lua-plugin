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
const SHARED_READ_DIRECT = /\bData\.shared\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.\s*(?:get|getEntry|search|query)\(\s*['"`]([^'"`]+)['"`]/g;
/** Reads that answer records. `count` / `countBy` answer numbers, which no preview record can prove, so they are not listed. */
const READ_VERBS = '(?:get|getEntry|search|query)';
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
 * The shared reads in one route file: `{ route, namespace, collection, line }`. A read inside a route entry (from its
 * key to the next key, or to the end of the `routes` object) belongs to that route. A read anywhere else (a helper,
 * above or below the routes) has `route: null`. Reads in POST/PUT/PATCH/DELETE routes are not page reads: skipped.
 * @param {string} text
 * @returns {Array<{route: string|null, namespace: string, collection: string, line: number}>}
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
  for (const m of text.matchAll(SHARED_READ_DIRECT)) reads.push({ index: m.index, namespace: m[1], collection: m[2] });
  for (const name of new Set(bindings.map((b) => b.name))) {
    const mine = bindings.filter((b) => b.name === name);
    const re = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*\\.\\s*${READ_VERBS}\\(\\s*['"\`]([^'"\`]+)['"\`]`, 'g');
    for (const m of text.matchAll(re)) {
      // The nearest binding before the read (a handler's own `const crm = …`), else the first one (a hoisted helper).
      const binding = mine.filter((b) => b.index < m.index).pop() ?? mine[0];
      reads.push({ index: m.index, namespace: binding.namespace, collection: m[1] });
    }
  }
  const out = [];
  for (const r of reads.sort((a, b) => a.index - b.index)) {
    const owner = spans.find((s) => s.index <= r.index && r.index < s.end);
    if (owner && owner.method !== 'GET') continue;
    out.push({ route: owner ? `GET ${owner.path}` : null, namespace: r.namespace, collection: r.collection, line: lineOf(text, r.index) });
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
 * @returns {Array<{app: string, route: string|null, namespace: string, collection: string, file: string, line: number}>}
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
          const key = `${r.route}|${r.collection}`;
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
      if (v.some(isRecord)) keys.add(key);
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

/** Whether a call showed at least one record (under any key). */
export const callShowsRecord = (call) => callRecordKeys(call).length > 0;

// ─── The record of proved routes ────────────────────────────────────────────────────────────────────────────────────

/** Where this build session's proved routes are kept (outside the agent folders, so nothing is pushed). */
export function recordPath(sessionId, home = homedir()) {
  return join(home, '.cache', 'lua-agent-builder', `shared-reads-${sessionId}.json`);
}

/** @returns {{sessionId: string, proved: Array<{app: string, route: string, keys: string[], at?: string}>}} */
export function readRecord(sessionId, path = recordPath(sessionId)) {
  try {
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    if (doc?.sessionId === sessionId && Array.isArray(doc.proved)) {
      const ok = (p) => typeof p?.app === 'string' && typeof p?.route === 'string' && Array.isArray(p?.keys);
      return { sessionId, proved: doc.proved.filter(ok).map((p) => ({ ...p, keys: p.keys.filter((k) => typeof k === 'string') })) };
    }
  } catch {
    /* none yet, or unreadable: nothing is proved */
  }
  return { sessionId, proved: [] };
}

function writeRecord(record, path) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(record), { mode: 0o600 });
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
 * PostToolUse on `preview_webapp`: remember a route call that showed a record. Returns the stored entry, or null with
 * `why` naming the reason (`unread` when the answer had no `call` this code could read: a changed result shape).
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
  const keys = callRecordKeys(answer.call);
  if (!keys.length) return null;
  const entry = { app: args.name, route: args.route.trim().replace(/\s+/, ' '), keys, at: now().toISOString() };
  for (let attempt = 0; attempt < 3; attempt++) {
    const proved = readRecord(sessionId, path).proved.filter((p) => !(p.app === entry.app && p.route === entry.route));
    proved.push(entry);
    writeRecord({ sessionId, proved: proved.slice(-MAX_PROVED) }, path);
    if (readRecord(sessionId, path).proved.some((p) => p.app === entry.app && p.route === entry.route)) break;
  }
  return entry;
}

/**
 * Findings for the shared reads no recorded call proved.
 * @param {string} cwd
 * @param {Array<{app: string, route: string, keys: string[]}>} proved
 * @param {(cwd: string) => ReturnType<typeof sharedPageReads>} [reads]
 * @returns {Array<{rule: string, file: string, line: number, message: string}>}
 */
export function checkSharedReads(cwd, proved, reads = sharedPageReads) {
  const out = [];
  for (const r of reads(cwd)) {
    const shows = (p) => p.app === r.app && p.keys.some((k) => keyShows(k, r.collection));
    const sameRoute = (p) => (r.route === null ? /^\s*(?:GET\s+)?\//i.test(p.route) : routeMatches(r.route, p.route));
    if (proved.some((p) => shows(p) && sameRoute(p))) continue;
    const where = r.route ? `\`${r.route}\` of app "${r.app}"` : `A helper of app "${r.app}"`;
    const which = r.route ? 'that route' : 'any GET route of the app';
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
  return [
    '[lua] Hand-off check before this release: these pages read records another agent hands over, and nothing in this session showed one there.',
    ...shown,
    ...more,
    'A test chat writes shared collections to this session\'s own copy, and preview_webapp {route} reads that copy. So test it now: send the test chat that should write the record, then call preview_webapp {name, route} on the route above and check the record is there with the right fields. If you release without that, list each page under "Not tested yet" in plain words, e.g. "The Leads page hasn\'t been checked: no test chat has written a lead yet." (build-session.md §5).',
  ].join('\n');
}
