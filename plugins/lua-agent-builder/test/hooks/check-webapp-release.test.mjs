// 1.20.5 — the static web-app check before stage_for_test / request_release (warn only, session only).

import { describe, expect, test, beforeAll, afterAll } from '@jest/globals';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allAgentsNote, decide, sharedFindings, sharedNote } from '../../hooks/check-webapp-release.mjs';
import { runHook } from '../helpers/run-hook.mjs';

const SESSION = { LUA_BUILD_SESSION: '1' };
const STAGE = 'mcp__lua-session__stage_for_test';
const RELEASE = 'mcp__lua-session__request_release';
const ONE = [{ rule: 'tabs-width', file: 'src/apps/desk/web/src/App.tsx', line: 3, message: 'a <TabsList> is `inline-flex w-fit`' }];

describe('decide', () => {
  test('warns before stage_for_test and request_release in a session', () => {
    const stage = decide({ tool_name: STAGE, cwd: '/w' }, SESSION, () => ONE);
    expect(stage.warn).toContain('Fix these before you request a release');
    expect(stage.warn).toContain('src/apps/desk/web/src/App.tsx:3 [tabs-width]');
    expect(stage.block).toBeUndefined();
    const release = decide({ tool_name: RELEASE, cwd: '/w' }, SESSION, () => ONE);
    expect(release.warn).toContain('before this release');
    expect(release.warn).toContain('Never say the page fits a phone');
  });

  test('passes the hook cwd to the check, else the process cwd', () => {
    const seen = [];
    decide({ tool_name: STAGE, cwd: '/workspace/fleet/a' }, SESSION, (cwd) => (seen.push(cwd), []));
    decide({ tool_name: STAGE }, SESSION, (cwd) => (seen.push(cwd), []));
    expect(seen).toEqual(['/workspace/fleet/a', process.cwd()]);
  });

  test('says nothing with no findings, outside a session, or for other tools', () => {
    expect(decide({ tool_name: STAGE, cwd: '/w' }, SESSION, () => [])).toBeNull();
    expect(decide({ tool_name: STAGE, cwd: '/w' }, { LUA_BUILD_SESSION: '' }, () => ONE)).toBeNull();
    expect(decide({ tool_name: 'mcp__lua-session__test_chat', cwd: '/w' }, SESSION, () => ONE)).toBeNull();
    expect(decide({ tool_name: 'Bash', cwd: '/w' }, SESSION, () => ONE)).toBeNull();
    expect(decide(null, SESSION, () => ONE)).toBeNull();
  });

  test('defaults: the process env and the real check', () => {
    const empty = mkdtempSync(join(tmpdir(), 'lua-webapp-empty-'));
    try {
      expect(decide({ tool_name: STAGE, cwd: empty }, SESSION)).toBeNull();
      expect(decide({ tool_name: 'Bash' })).toBeNull();
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe('fleet speed note (1.20.8, build-session.md §2a)', () => {
  const two = () => ['/w/a', '/w/b'];
  test('a fleet call with no agentIds names the cost; with agentIds or one agent it says nothing', () => {
    const stage = decide({ tool_name: STAGE, cwd: '/w', tool_input: {} }, SESSION, () => [], two);
    expect(stage.warn).toContain('restages every editable agent');
    expect(stage.warn).toContain('2 agent folders');
    const release = decide({ tool_name: RELEASE, cwd: '/w', tool_input: { summary: 's' } }, SESSION, () => [], two);
    expect(release.warn).toContain('compile, npm test, push');
    expect(release.warn).toContain('since the last release');
    expect(decide({ tool_name: STAGE, cwd: '/w', tool_input: { agentIds: ['a'] } }, SESSION, () => [], two)).toBeNull();
    expect(decide({ tool_name: STAGE, cwd: '/w', tool_input: {} }, SESSION, () => [], () => ['/w'])).toBeNull();
  });
  test('joins with the web-app findings; an empty agentIds list counts as none', () => {
    const both = decide({ tool_name: STAGE, cwd: '/w', tool_input: { agentIds: [] } }, SESSION, () => ONE, two);
    expect(both.warn).toContain('[tabs-width]');
    expect(both.warn).toContain('[lua] Speed');
    expect(allAgentsNote(undefined, 3, 'stage')).toContain('3 agent folders');
    expect(allAgentsNote(null, 1, 'release')).toBeNull();
  });
});

describe('shared reads no test showed (1.20.14, LUA-2497)', () => {
  const UNPROVED = [{ rule: 'shared-untested', file: 'q/src/apps/leads/app.ts', line: 9, message: '`GET /leads` of app "leads" reads the shared collection "leads"' }];
  test('named before a release only, joined with the other notes', () => {
    const seen = [];
    const shared = (cwd, env) => (seen.push([cwd, env.LUA_BUILD_SESSION_ID]), UNPROVED);
    const release = decide({ tool_name: RELEASE, cwd: '/w' }, { ...SESSION, LUA_BUILD_SESSION_ID: 'bs_1' }, () => ONE, () => ['/w'], shared);
    expect(release.warn).toContain('[tabs-width]');
    expect(release.warn).toContain('q/src/apps/leads/app.ts:9 [shared-untested]');
    expect(release.warn).toContain('"Not tested yet"');
    expect(release.block).toBeUndefined();
    expect(seen).toEqual([['/w', 'bs_1']]);
    expect(decide({ tool_name: STAGE, cwd: '/w' }, SESSION, () => [], () => ['/w'], shared)).toBeNull();
    expect(decide({ tool_name: RELEASE, cwd: '/w' }, SESSION, () => [], () => ['/w'], () => [])).toBeNull();
  });

  test('a failing shared check drops only its own note', () => {
    const boom = () => {
      throw new Error('boom');
    };
    const release = decide({ tool_name: RELEASE, cwd: '/w' }, SESSION, () => ONE, () => ['/w'], boom);
    expect(release.warn).toContain('[tabs-width]');
    expect(sharedNote(boom, '/w', SESSION)).toBeNull();
  });

  test('sharedFindings reads the session record; with no session id nothing is proved', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lua-shared-release-'));
    try {
      const app = join(dir, 'src', 'apps', 'leads');
      mkdirSync(app, { recursive: true });
      writeFileSync(join(app, 'app.ts'), "const crm = Data.shared('crm');\nexport default defineWebApp({ routes: { 'GET /leads': route({ handler: () => crm.get('leads', {}) }) } });\n");
      expect(sharedFindings(dir, {}, dir)).toHaveLength(1);
      expect(sharedFindings(dir, { LUA_BUILD_SESSION_ID: 'bs_never-recorded-0' }, dir)).toHaveLength(1);
      const record = join(dir, '.cache', 'lua-agent-builder', 'shared-reads-bs_seen-1.json');
      mkdirSync(dirname(record), { recursive: true });
      writeFileSync(record, JSON.stringify({ sessionId: 'bs_seen-1', proved: [{ app: 'leads', route: 'GET /leads', keys: ['leads'] }] }));
      expect(sharedFindings(dir, { LUA_BUILD_SESSION_ID: 'bs_seen-1' }, dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a page that counts a shared collection gets a warn-only note until a positive count is recorded (1.21.1)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lua-shared-count-release-'));
    try {
      const app = join(dir, 'src', 'apps', 'dashboard');
      mkdirSync(app, { recursive: true });
      writeFileSync(
        join(app, 'app.ts'),
        "const crm = Data.shared('crm');\nexport default defineWebApp({ routes: {\n  'GET /stats/new-leads': route({ handler: () => crm.count('leads', { filter: { state: 'new' } }) }),\n} });\n",
      );
      const env = { ...SESSION, LUA_BUILD_SESSION_ID: 'bs_count-1' };
      const shared = (cwd, e) => sharedFindings(cwd, e, dir);
      const release = decide({ tool_name: RELEASE, cwd: dir }, env, () => [], () => [dir], shared);
      expect(release.warn).toContain(`${join('src', 'apps', 'dashboard', 'app.ts')}:3 [shared-count-untested]`);
      expect(release.warn).toContain('Its tile will show 0 until a test chat writes a "leads" row');
      expect(release.warn).toContain('empty by design can still be released');
      expect(release.block).toBeUndefined();
      const record = join(dir, '.cache', 'lua-agent-builder', 'shared-reads-bs_count-1.json');
      mkdirSync(dirname(record), { recursive: true });
      // Records of another collection on the route do not clear the count read; a count proof does.
      writeFileSync(record, JSON.stringify({ sessionId: 'bs_count-1', proved: [{ app: 'dashboard', route: 'GET /stats/new-leads', keys: ['escalations'] }] }));
      expect(decide({ tool_name: RELEASE, cwd: dir }, env, () => [], () => [dir], shared).warn).toContain('[shared-count-untested]');
      writeFileSync(record, JSON.stringify({ sessionId: 'bs_count-1', proved: [], provedCounts: [{ app: 'dashboard', route: 'GET /stats/new-leads', keys: ['*'] }] }));
      expect(decide({ tool_name: RELEASE, cwd: dir }, env, () => [], () => [dir], shared)).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('hooks.json', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const doc = JSON.parse(readFileSync(join(here, '..', '..', 'hooks', 'hooks.json'), 'utf8'));
  test('runs on the two session tools, with no `if` filter', () => {
    const entry = doc.hooks.PreToolUse.find((m) => m.hooks.some((h) => h.command.endsWith('/hooks/check-webapp-release.mjs')));
    expect(entry.matcher).toBe(`${STAGE}|${RELEASE}`);
    expect(entry.hooks[0].if).toBeUndefined();
  });
});

describe('script entry point (spawned)', () => {
  let dir;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'lua-webapp-hook-'));
    const web = join(dir, 'src', 'apps', 'desk', 'web');
    mkdirSync(join(web, 'src'), { recursive: true });
    writeFileSync(join(web, 'index.html'), '<html><head></head></html>');
    writeFileSync(join(web, 'src', 'App.tsx'), "import { Toaster } from '@lua-ai-global/ui/sonner';\n");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test('PreToolUse context in a session, never a block', async () => {
    const r = await runHook('check-webapp-release.mjs', { tool_name: RELEASE, cwd: dir }, { env: SESSION });
    expect(r.exitCode).toBe(0);
    const out = JSON.parse(r.stdout.trim());
    expect(out.hookSpecificOutput.hookEventName).toBe('PreToolUse');
    expect(out.hookSpecificOutput.additionalContext).toContain('[csp-toast]');
    expect(out.hookSpecificOutput.additionalContext).toContain('[viewport]');
    expect(out.hookSpecificOutput.permissionDecision).toBeUndefined();
  });

  test('nothing outside a session', async () => {
    const r = await runHook('check-webapp-release.mjs', { tool_name: RELEASE, cwd: dir }, { env: { LUA_BUILD_SESSION: '' } });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toBe('');
  });
});
