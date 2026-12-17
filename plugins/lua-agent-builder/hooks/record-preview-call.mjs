// PostToolUse hook for the session's `preview_webapp` (1.20.14, LUA-2497): remembers each route call that showed a
// record, so the release check (hooks/check-webapp-release.mjs) knows which pages that read a shared collection were
// seen with one. Silent: it adds no context, and it does nothing outside a build session or for a call without `route`.
// 1.21.1 (LUA-2815): it also remembers a call that answered a count above 0 or non-empty buckets, for pages that
// count a shared collection. See lib/shared-read-check.mjs.

import { runHook, checkNodeVersion, isMainScript, log } from '../lib/hook-runtime.mjs';
import { buildSessionId, isBuildSession, sessionTool } from '../lib/session-mode.mjs';
import { recordPreviewCall } from '../lib/shared-read-check.mjs';

const PREVIEW = sessionTool('preview_webapp');

/**
 * @param {{tool_name?: string, tool_input?: unknown, tool_response?: unknown}|null} input
 * @param {Record<string, string|undefined>} [env]
 * @param {typeof recordPreviewCall} [record]
 * @returns {null}
 */
export function decide(input, env = process.env, record = recordPreviewCall, note = log.toClaudeCode) {
  if (input?.tool_name !== PREVIEW || !isBuildSession(env)) return null;
  // A result this code cannot read would leave every page "not tested" in silence: say so in the hook log.
  if (record(input, buildSessionId(env))?.why === 'unread') note('record-preview-call: the preview_webapp result had no readable `call`; nothing was recorded.');
  return null;
}

/* istanbul ignore next */
if (isMainScript(import.meta.url)) {
  checkNodeVersion();
  await runHook('record-preview-call', decide, { eventName: 'PostToolUse' });
}
