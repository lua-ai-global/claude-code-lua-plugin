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
// {route}` call that answered 2xx with at least one record that is not a sample. The preview's shared data is the
// session copy, which only this session's tests write, so a record in it came from a test.
//   - recordPreviewCall (PostToolUse on preview_webapp) stores the routes that showed a record, per build session.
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
const SHARED_VAR = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?Data\.shared\(\s*['"`]([^'"`]+)['"`]\s*\)/g;
const SHARED_READ_DIRECT = /\bData\.shared\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.\s*(?:get|getEntry|search)\(\s*['"`]([^'"`]+)['"`]/g;
const READ_VERBS = '(?:get|getEntry|search)';

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

function readSmall(file) {
  try {
    if (statSync(file).size > MAX_BYTES) return null;
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** Route files of one app: `src/apps/<name>/**` without its `web/` pages. */
function routeFiles(appDir) {
  const out = [];
  const walk = (dir, depth) => {
    if (out.length >= MAX_FILES || depth > 4) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= MAX_FILES) return;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (!['web', 'node_modules', 'dist', '.lua'].includes(e.name)) walk(full, depth + 1);
      } else if (e.isFile() && ROUTE_FILE_EXT.test(e.name) && !/\.(?:test|spec)\./.test(e.name)) {
        out.push(full);
      }
    }
  };
  walk(appDir, 0);
  return out.sort((a, b) => (basename(a) === 'app.ts' ? -1 : basename(b) === 'app.ts' ? 1 : a.localeCompare(b)));
}

/**
 * The shared reads in one route file: `{ route, namespace, collection, line }`. A read inside a route's handler belongs
 * to that route (the last route key before it). A read before the first route key (a helper) belongs to every GET
 * route of the app: `route` is then null. Reads in POST/PUT/PATCH/DELETE routes are not page reads and are skipped.
 * @param {string} text
 * @returns {Array<{route: string|null, namespace: string, collection: string, line: number}>}
 */
export function sharedReadsIn(text) {
  const keys = [...text.matchAll(ROUTE_KEY)].map((m) => ({ index: m.index, method: m[1], path: m[2] }));
  const vars = new Map([...text.matchAll(SHARED_VAR)].map((m) => [m[1], m[2]]));
  const reads = [];
  for (const m of text.matchAll(SHARED_READ_DIRECT)) reads.push({ index: m.index, namespace: m[1], collection: m[2] });
  for (const [name, namespace] of vars) {
    const re = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*\\.\\s*${READ_VERBS}\\(\\s*['"\`]([^'"\`]+)['"\`]`, 'g');
    for (const m of text.matchAll(re)) reads.push({ index: m.index, namespace, collection: m[1] });
  }
  const out = [];
  for (const r of reads.sort((a, b) => a.index - b.index)) {
    const owner = keys.filter((k) => k.index < r.index).pop();
    if (owner && owner.method !== 'GET') continue;
    out.push({ route: owner ? `GET ${owner.path}` : null, namespace: r.namespace, collection: r.collection, line: lineOf(text, r.index) });
  }
  return out;
}

/** Every `GET /path` route key in a text. */
function getRoutesIn(text) {
  return [...text.matchAll(ROUTE_KEY)].filter((m) => m[1] === 'GET').map((m) => `GET ${m[2]}`);
}

/**
 * Whether a called path (`GET /leads/42?x=1`) is the route `GET /leads/:id`.
 * @param {string} route
 * @param {string} called
 */
export function routeMatches(route, called) {
  const [method, path] = route.split(' ');
  const m = /^\s*([A-Za-z]+)\s+(\S+)/.exec(String(called ?? ''));
  if (!m || m[1].toUpperCase() !== method) return false;
  const want = path.replace(/\/+$/, '').split('/');
  const got = m[2].split(/[?#]/)[0].replace(/\/+$/, '').split('/');
  return want.length === got.length && want.every((seg, i) => seg.startsWith(':') ? got[i] !== '' : seg === got[i]);
}

/**
 * The GET routes of every web app under `cwd` that read a shared collection.
 * @param {string} cwd
 * @returns {Array<{app: string, route: string, namespace: string, collection: string, file: string, line: number}>}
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
      const appDir = join(apps, app);
      const files = routeFiles(appDir);
      const texts = files.map((f) => ({ file: f, text: readSmall(f) })).filter((x) => x.text !== null);
      const allGets = [...new Set(texts.flatMap((x) => getRoutesIn(x.text)))];
      const seen = new Set();
      for (const { file, text } of texts) {
        for (const r of sharedReadsIn(text)) {
          const routes = r.route ? [r.route] : allGets;
          for (const route of routes) {
            const key = `${app}|${route}|${r.namespace}|${r.collection}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ app, route, namespace: r.namespace, collection: r.collection, file: relative(cwd, file) || basename(file), line: r.line });
          }
        }
      }
    }
  }
  return out;
}

// ─── The record of proved routes ────────────────────────────────────────────────────────────────────────────────────

/** Where this build session's proved routes are kept (outside the agent folders, so nothing is pushed). */
export function recordPath(sessionId, home = homedir()) {
  return join(home, '.cache', 'lua-agent-builder', `shared-reads-${sessionId}.json`);
}

/** @returns {{sessionId: string, proved: Array<{app: string, route: string, at: string}>}} */
export function readRecord(sessionId, path = recordPath(sessionId)) {
  try {
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    if (doc?.sessionId === sessionId && Array.isArray(doc.proved)) {
      return { sessionId, proved: doc.proved.filter((p) => typeof p?.app === 'string' && typeof p?.route === 'string') };
    }
  } catch {
    /* none yet, or unreadable: nothing is proved */
  }
  return { sessionId, proved: [] };
}

function writeRecord(record, path) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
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

const FENCE = /^\s*<preview-output\b[^>]*>\n?([\s\S]*?)\n?<\/preview-output>\s*$/;

/** A row that is a real record: an object that is not marked `sample`. */
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && v.sample !== true && Object.keys(v).length > 0;

/** Whether a parsed route answer holds at least one record that is not a sample (an array row, or an entry with an id). */
export function holdsRecord(value, depth = 0) {
  if (depth > 3 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((v) => isRecord(v));
  if (value.sample !== true && ('id' in value || '_id' in value)) return true;
  return Object.values(value).some((v) => holdsRecord(v, depth + 1));
}

/**
 * Whether a `preview_webapp` answer's `call` showed a record: 2xx, JSON, at least one record that is not a sample.
 * @param {unknown} call
 */
export function callShowsRecord(call) {
  if (!call || typeof call !== 'object') return false;
  const c = /** @type {{status?: unknown, body?: unknown, bodyKind?: unknown, truncated?: unknown}} */ (call);
  if (typeof c.status !== 'number' || c.status < 200 || c.status > 299) return false;
  if (c.bodyKind !== undefined && c.bodyKind !== 'json') return false;
  let body = c.body;
  if (typeof body === 'string') {
    const inner = FENCE.exec(body)?.[1] ?? body;
    try {
      body = JSON.parse(inner);
    } catch {
      // A body cut at the size cap is long JSON: it holds rows when it has an object inside an array.
      return c.truncated === true && /\[\s*\{/.test(inner) && !/"sample"\s*:\s*true/.test(inner);
    }
  }
  return holdsRecord(body);
}

/**
 * PostToolUse on `preview_webapp`: remember a route call that showed a record. Returns the stored entry or null.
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
  if (!answer || !callShowsRecord(answer.call)) return null;
  const record = readRecord(sessionId, path);
  const route = args.route.trim().replace(/\s+/, ' ');
  const entry = { app: args.name, route, at: now().toISOString() };
  const proved = record.proved.filter((p) => !(p.app === entry.app && p.route === entry.route));
  proved.push(entry);
  writeRecord({ sessionId, proved: proved.slice(-MAX_PROVED) }, path);
  return entry;
}

/**
 * Findings for the shared reads no recorded call proved.
 * @param {string} cwd
 * @param {Array<{app: string, route: string}>} proved
 * @param {(cwd: string) => ReturnType<typeof sharedPageReads>} [reads]
 * @returns {Array<{rule: string, file: string, line: number, message: string}>}
 */
export function checkSharedReads(cwd, proved, reads = sharedPageReads) {
  const out = [];
  for (const r of reads(cwd)) {
    if (proved.some((p) => p.app === r.app && routeMatches(r.route, p.route))) continue;
    out.push({
      rule: 'shared-untested',
      file: r.file,
      line: r.line,
      message: `\`${r.route}\` of app "${r.app}" reads the shared collection "${r.collection}" (Data.shared('${r.namespace}')), and no preview_webapp call of that route showed a record this session.`,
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
