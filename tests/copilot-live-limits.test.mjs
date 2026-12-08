// Copilot CLI's quota asked live from its headless server (scripts/copilot-live-limits.mjs).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copilotLiveQuota, readCopilotLiveQuota } from "../scripts/copilot-live-limits.mjs";
import { copilotLimits } from "../scripts/provider-limits.mjs";

const NOW = Date.UTC(2026, 11, 7, 16, 5);
const JAN_1 = Date.UTC(2027, 0, 1);
/** What `account.getQuota` answers: its `resetDate` is the time of the request. */
const quota = (extra = {}) => ({
  quotaSnapshots: {
    chat: { isUnlimitedEntitlement: true, entitlementRequests: 0, usedRequests: 0, remainingPercentage: 100, resetDate: new Date(NOW).toISOString() },
    premium_interactions: {
      isUnlimitedEntitlement: false,
      entitlementRequests: 150000,
      usedRequests: 54300,
      overage: 0,
      remainingPercentage: 63.8,
      resetDate: new Date(NOW).toISOString(),
      ...extra,
    },
  },
});
const auth = { authInfo: { type: "user", login: "someone", copilotUser: { copilot_plan: "business", quota_reset_date_utc: new Date(JAN_1).toISOString() } } };

test("a live reading in the session files' shape, with the account's reset date and plan", () => {
  const q = copilotLiveQuota(quota(), auth, NOW);
  assert.deepEqual(q, { tsMs: NOW, unlimited: false, entitlement: 150000, used: 54300, remainingPct: 63.8, overage: 0, resetsAt: JAN_1, plan: "business", live: true });
  const m = copilotLimits(q, NOW);
  assert.equal(m.live, true);
  assert.equal(m.plan, "business");
  assert.equal(m.month.usedPct.toFixed(1), "36.2");
  assert.equal(m.month.resetsAt, JAN_1);
});

test("the reset date: the quota's own when it is ahead, else the account's, else the next month", () => {
  const later = Date.UTC(2026, 11, 20);
  assert.equal(copilotLiveQuota(quota({ resetDate: new Date(later).toISOString() }), auth, NOW).resetsAt, later);
  assert.equal(copilotLiveQuota(quota(), null, NOW).resetsAt, JAN_1);
  assert.equal(copilotLiveQuota(quota({ resetDate: undefined }), { authInfo: {} }, NOW).resetsAt, JAN_1);
});

test("no premium quota gives null", () => {
  assert.equal(copilotLiveQuota({ quotaSnapshots: {} }, auth, NOW), null);
  assert.equal(copilotLiveQuota(null, auth, NOW), null);
});

const dir = mkdtempSync(join(tmpdir(), "marey-copilot-live-"));
after(() => rmSync(dir, { recursive: true, force: true }));

/** A stand-in for `copilot --headless --stdio` that answers each request with `reply(msg)` and writes a log in `--log-dir`. */
function fakeCopilot(name, reply) {
  const path = join(dir, name);
  writeFileSync(
    path,
    `#!/usr/bin/env node
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const at = process.argv.indexOf("--log-dir");
if (at > 0) writeFileSync(join(process.argv[at + 1], "process-1-1.log"), "");
const reply = ${reply};
let buf = Buffer.alloc(0);
process.stdin.on("data", (d) => {
  buf = Buffer.concat([buf, d]);
  for (;;) {
    const head = buf.indexOf("\\r\\n\\r\\n");
    if (head < 0) return;
    const len = Number(/Content-Length: (\\d+)/.exec(buf.subarray(0, head).toString())[1]);
    if (buf.length < head + 4 + len) return;
    const msg = JSON.parse(buf.subarray(head + 4, head + 4 + len).toString());
    buf = buf.subarray(head + 4 + len);
    const out = reply(msg);
    if (!out) continue;
    const body = JSON.stringify({ jsonrpc: "2.0", id: msg.id, ...out });
    process.stdout.write("Content-Length: " + Buffer.byteLength(body) + "\\r\\n\\r\\n" + body);
  }
});
`,
  );
  chmodSync(path, 0o755);
  return path;
}

const leftovers = () => readdirSync(tmpdir()).filter((f) => f.startsWith("marey-copilot-logs-"));

test("asks the headless server for the quota and the account, then stops it and removes its log", async () => {
  const before = leftovers();
  const command = fakeCopilot(
    "copilot-ok",
    `(msg) => msg.method === "account.getQuota" ? { result: ${JSON.stringify(quota())} }
      : msg.method === "account.getCurrentAuth" ? { result: ${JSON.stringify(auth)} }
      : null`,
  );
  const r = await readCopilotLiveQuota({ command, timeoutMs: 5000 });
  assert.equal(r.live, true);
  assert.equal(r.used, 54300);
  assert.equal(r.resetsAt, JAN_1);
  assert.equal(r.plan, "business");
  // The log folder goes once the server has exited.
  for (let i = 0; i < 50 && leftovers().length > before.length; i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(leftovers(), before);
});

test("an account error still gives the quota; a quota error, a missing command or no answer gives null", async () => {
  const noAuth = fakeCopilot("copilot-noauth", `(msg) => msg.id === 1 ? { result: ${JSON.stringify(quota())} } : { error: { code: -32601, message: "no" } }`);
  assert.equal((await readCopilotLiveQuota({ command: noAuth, timeoutMs: 5000 })).resetsAt, JAN_1);
  const err = fakeCopilot("copilot-err", `(msg) => msg.id === 1 ? { error: { code: -32601, message: "Method not found" } } : { result: {} }`);
  assert.equal(await readCopilotLiveQuota({ command: err, timeoutMs: 5000 }), null);
  assert.equal(await readCopilotLiveQuota({ command: join(dir, "missing"), timeoutMs: 5000 }), null);
  const mute = fakeCopilot("copilot-mute", `() => null`);
  assert.equal(await readCopilotLiveQuota({ command: mute, timeoutMs: 300 }), null);
});
