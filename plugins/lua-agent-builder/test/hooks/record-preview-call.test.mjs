// 1.20.14 (LUA-2497) — remembers each preview_webapp route call that showed a record (session only, silent).

import { describe, expect, test, beforeAll, afterAll } from '@jest/globals';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide } from '../../hooks/record-preview-call.mjs';
import { runHook } from '../helpers/run-hook.mjs';

const PREVIEW = 'mcp__lua-session__preview_webapp';
const SESSION = { LUA_BUILD_SESSION: '1', LUA_BUILD_SESSION_ID: 'bs_abc-1' };
const CALL = {
  tool_name: PREVIEW,
  tool_input: { name: 'leads', route: 'GET /leads' },
  tool_response: { structuredContent: { url: 'u', call: { status: 200, bodyKind: 'json', body: '<preview-output note="n">\n{"leads":[{"name":"Pavel"}]}\n</preview-output>' } } },
};

describe('decide', () => {
  test('records a preview_webapp call in a session with its id, and adds no context', () => {
    const seen = [];
    const notes = [];
    expect(decide(CALL, SESSION, (input, id) => (seen.push([input.tool_input.route, id]), null), (m) => notes.push(m))).toBeNull();
    expect(seen).toEqual([['GET /leads', 'bs_abc-1']]);
    expect(notes).toEqual([]);
  });

  test('an answer it cannot read is noted in the hook log, never in context', () => {
    const notes = [];
    expect(decide(CALL, SESSION, () => ({ why: 'unread' }), (m) => notes.push(m))).toBeNull();
    expect(notes).toEqual(['record-preview-call: the preview_webapp result had no readable `call`; nothing was recorded.']);
  });

  test('does nothing outside a session or for another tool', () => {
    const seen = [];
    const rec = () => seen.push(1);
    decide(CALL, { LUA_BUILD_SESSION: '' }, rec);
    decide({ ...CALL, tool_name: 'mcp__lua-session__test_chat' }, SESSION, rec);
    decide(null, SESSION, rec);
    expect(seen).toEqual([]);
    expect(decide({ tool_name: 'Bash' })).toBeNull();
  });
});

describe('hooks.json', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const doc = JSON.parse(readFileSync(join(here, '..', '..', 'hooks', 'hooks.json'), 'utf8'));
  test('runs after preview_webapp only, with no `if` filter', () => {
    const entry = doc.hooks.PostToolUse.find((m) => m.hooks.some((h) => h.command.endsWith('/hooks/record-preview-call.mjs')));
    expect(entry.matcher).toBe(PREVIEW);
    expect(entry.hooks).toHaveLength(1);
    expect(entry.hooks[0].if).toBeUndefined();
  });
});

describe('script entry point (spawned)', () => {
  let home;
  beforeAll(() => {
    home = mkdtempSync(join(tmpdir(), 'lua-preview-hook-'));
  });
  afterAll(() => rmSync(home, { recursive: true, force: true }));

  test('writes the record under HOME and prints nothing', async () => {
    const r = await runHook('record-preview-call.mjs', CALL, { env: { ...SESSION, HOME: home, USERPROFILE: home } });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toBe('');
    const doc = JSON.parse(readFileSync(join(home, '.cache', 'lua-agent-builder', 'shared-reads-bs_abc-1.json'), 'utf8'));
    expect(doc).toMatchObject({ sessionId: 'bs_abc-1', proved: [{ app: 'leads', route: 'GET /leads', keys: ['leads'] }] });
  });
});
