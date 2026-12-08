/**
 * Copilot CLI's monthly quota as GitHub holds it now, asked through its headless JSON-RPC server
 * (`copilot --headless --stdio`, what the Copilot SDK starts). Copilot CLI stopped logging the
 * quota in its session files in 1.0.115, so newer versions give no other reading. Resolves to null
 * when Copilot CLI is missing, too old to answer, signed out, or offline.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { quotaOf } from "./copilot.mjs";

const TIMEOUT_MS = 15_000;
/** `account.getQuota` gives the time of the request as `resetDate`: a reset this close is not one. */
const RESET_SLACK_MS = 60 * 60_000;

/** First day of the next month (UTC), when GitHub resets the quota. */
function nextMonthUtc(tsMs) {
  const d = new Date(tsMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

/**
 * The `account.getQuota` result in the shape of `quota` (copilot.mjs), marked live. The reset date
 * and the plan come from `account.getCurrentAuth` (the account's Copilot user record).
 */
export function copilotLiveQuota(quota, auth, tsMs) {
  const q = quotaOf(quota?.quotaSnapshots, tsMs);
  if (!q) return null;
  const user = auth?.authInfo?.copilotUser;
  let resetsAt = q.resetsAt !== null && q.resetsAt > tsMs + RESET_SLACK_MS ? q.resetsAt : Date.parse(user?.quota_reset_date_utc ?? "");
  if (!(resetsAt > tsMs)) resetsAt = nextMonthUtc(tsMs);
  return { ...q, resetsAt, plan: typeof user?.copilot_plan === "string" ? user.copilot_plan : null, live: true };
}

/** Starts Copilot CLI's headless server, asks for the quota and the account, and stops it (0.2 s, 1 s cold). */
export function readCopilotLiveQuota({ command = "copilot", timeoutMs = TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    // Each start writes a log file, empty at level none: it goes to a folder removed on exit, not ~/.copilot/logs.
    const logDir = mkdtempSync(join(tmpdir(), "marey-copilot-logs-"));
    const cleanUp = () => rmSync(logDir, { recursive: true, force: true });
    let child;
    try {
      child = spawn(command, ["--headless", "--no-auto-update", "--stdio", "--log-level", "none", "--log-dir", "."], {
        cwd: logDir,
        stdio: ["pipe", "pipe", "ignore"],
        shell: process.platform === "win32",
        windowsHide: true,
      });
    } catch {
      cleanUp();
      return resolve(null);
    }
    const results = new Map();
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    child.on("error", () => finish(null));
    child.on("close", () => {
      finish(null);
      try {
        cleanUp();
      } catch {
        // Already gone, or still held: the OS clears its temp folder.
      }
    });
    child.stdin.on("error", () => {}); // EPIPE when it exits first
    // JSON-RPC over stdio with LSP framing: a Content-Length header, a blank line, the body.
    let buf = Buffer.alloc(0);
    child.stdout.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        const head = buf.indexOf("\r\n\r\n");
        if (head < 0) return;
        const len = Number(/content-length:\s*(\d+)/i.exec(buf.subarray(0, head).toString())?.[1]);
        if (!Number.isFinite(len)) return finish(null);
        if (buf.length < head + 4 + len) return;
        let msg;
        try {
          msg = JSON.parse(buf.subarray(head + 4, head + 4 + len).toString());
        } catch {
          msg = null;
        }
        buf = buf.subarray(head + 4 + len);
        if (msg?.id !== 1 && msg?.id !== 2) continue;
        if (msg.id === 1 && !msg.result) return finish(null);
        results.set(msg.id, msg.result ?? null);
        if (results.size === 2) return finish(copilotLiveQuota(results.get(1), results.get(2), Date.now()));
      }
    });
    const send = (msg) => {
      const body = JSON.stringify({ jsonrpc: "2.0", ...msg });
      child.stdin.write(`Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
    };
    send({ id: 1, method: "account.getQuota", params: {} });
    send({ id: 2, method: "account.getCurrentAuth", params: {} });
  });
}
