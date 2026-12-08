/**
 * Marey API, shared by the production server (scripts/serve.mjs) and the
 * Vite dev middleware (vite.config.ts) so both expose the same routes with the
 * same checks.
 *
 * Holds the parsed sessions in memory, re-parses when ~/.claude changes
 * (throttled), and serves /api/* plus /usage-report.html.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir, platform } from "node:os";
import { basename, dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { promises as fsp, watch, existsSync, readFileSync, statSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { claudePids, mergeLimits, parseAllSessions, readLimits, readLiveContext, sessionCall, sessionDetail, summarizeSession } from "./parse-sessions.mjs";
import { dataDir } from "./data-dir.mjs";
import { availableUpdate, latestVersion } from "./update-check.mjs";
import { focusSession } from "./focus-terminal.mjs";
import { buildRecommendations } from "./recommendations.mjs";
import { codexLimits, copilotLimits } from "./provider-limits.mjs";
import { readCodexLiveLimits } from "./codex-live-limits.mjs";
import { readCopilotLiveQuota } from "./copilot-live-limits.mjs";
import { buildAgentContext } from "./agent-context.mjs";

// Honors CLAUDE_CONFIG_DIR, like Claude Code.
const CLAUDE = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
const DATA = dataDir(CLAUDE);
/** This install's version, from package.json (the plugin ships it). */
export const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const PROJECTS = join(CLAUDE, "projects");
const LIVE_FILES = join(CLAUDE, "sessions");
const STALE = join(LIVE_FILES, ".stale");
/** Deleted ghosts, kept TRASH_KEEP_MS. */
const TRASH = join(DATA, "trash");
const TRASH_KEEP_MS = 30 * 24 * 60 * 60_000;
/** A ghost whose transcript was written this recently may have been resumed since the last parse. */
const RECENT_WRITE_MS = 10 * 60_000;
const FILE_HISTORY = join(CLAUDE, "file-history");
const META_DIR = join(CLAUDE, "usage-data", "session-meta");
const META_TRASH = join(META_DIR, ".trash");
const REPORT_HTML = join(CLAUDE, "usage-data", "report.html");

const SESSION_ID_RE = /^[a-f0-9-]{36}$/i;
const FILE_NAME_RE = /^[a-f0-9]+@v\d+$/;
const PARSE_ERROR_FILE_RE = /^[a-f0-9-]{36}\.json$/i;

const JSON_TYPE = "application/json; charset=utf-8";
const HTML_TYPE = "text/html; charset=utf-8";

let onParsed = () => {};

/** Resolves once the first parse is done: until then data routes wait (the dashboard shows its loading screen). */
let markReady;
const ready = new Promise((resolve) => (markReady = resolve));

let parsing = false;
let parsePending = false;
const cache = {
  generatedAt: null,
  sessions: [],
  byId: new Map(),
  errors: [],
  recommendations: null,
  /** Freshest Claude Code usage limits read so far (`mergeLimits`): limits.json flips between sessions. */
  limits: null,
  /** Freshest Codex limits and Copilot quota logged in their sessions (provider-limits.mjs). */
  readings: { codex: null, copilot: null },
};

/** The Context page per project, rebuilt after each parse or after 30 s (git and the memory folder move on their own). */
const agentContextCache = new Map();
const AGENT_CONTEXT_TTL_MS = 30_000;

/**
 * Codex's limits and Copilot CLI's quota asked live (codex-live-limits.mjs, copilot-live-limits.mjs):
 * once a minute while the dashboard polls them, 10 minutes after a failure.
 */
const codexLive = { reading: null, nextAt: 0, pending: false };
const copilotLive = { reading: null, nextAt: 0, pending: false };
const LIVE_EVERY_MS = 60_000;
const LIVE_RETRY_MS = 10 * 60_000;

/** Asks in the background; /api/limits answers with what it holds. */
function refreshLive(state, read) {
  state.pending = true;
  read().then((reading) => {
    if (reading) state.reading = reading;
    state.nextAt = Date.now() + (reading ? LIVE_EVERY_MS : LIVE_RETRY_MS);
    state.pending = false;
  });
}

/**
 * Codex only once its rollouts have logged limits: signed in with a ChatGPT plan, the only kind that
 * has them. Copilot CLI once it has sessions: its newer versions log no quota to wait for.
 */
function refreshLiveLimits(now) {
  if (!codexLive.pending && now >= codexLive.nextAt && cache.readings.codex) {
    refreshLive(codexLive, () => readCodexLiveLimits({ version: VERSION }));
  }
  if (!copilotLive.pending && now >= copilotLive.nextAt && cache.sessions.some((s) => s.agent === "copilot")) {
    refreshLive(copilotLive, () => readCopilotLiveQuota());
  }
}

/** The fresher of a live reading and the one logged in the session files. */
const fresher = (live, logged) => (live && live.tsMs > (logged?.tsMs ?? 0) ? live : logged);

async function runParser() {
  if (parsing) {
    parsePending = true;
    return;
  }
  parsing = true;
  try {
    const t0 = Date.now();
    // Light sessions: a session's calls, prompts and timeline are parsed when it is opened.
    const { sessions, errors, modelOverrides, readings } = await parseAllSessions({ light: true });
    cache.generatedAt = new Date().toISOString();
    cache.modelOverrides = modelOverrides;
    cache.sessions = sessions;
    cache.byId = new Map(sessions.map((s) => [s.id, s]));
    cache.errors = errors;
    cache.readings = readings;
    try { cache.recommendations = buildRecommendations(sessions); } catch (err) { console.error("[marey] recommendations error:", err); }
    // Serialize the list once per parse; the ETag lets polling clients get a 304.
    const list = JSON.stringify({ sessions: sessions.map(summarizeSession), errors, models: modelOverrides ?? {} });
    cache.listEtag = `"${createHash("sha1").update(list).digest("base64url")}"`;
    cache.listBody = `{"generatedAt":${JSON.stringify(cache.generatedAt)},${list.slice(1)}`;
    const dt = Date.now() - t0;
    const live = sessions.filter((s) => s.live).length;
    const ghost = sessions.filter((s) => s.ghost).length;
    console.log(`[marey] parsed ${sessions.length} sessions (${live} live, ${ghost} ghost) in ${dt}ms`);
    onParsed();
  } catch (err) {
    console.error("[marey] parse error:", err);
  } finally {
    parsing = false;
    lastParseAt = Date.now();
    if (parsePending) {
      parsePending = false;
      runParser();
    }
  }
}

// Watched dirs change on every tool call of every active session: coalesce
// events and re-parse at most every MIN_PARSE_INTERVAL_MS (unchanged
// transcripts are cached by the parser, so a re-parse is cheap).
const MIN_PARSE_INTERVAL_MS = 5_000;
let lastParseAt = 0;
let debounce = null;

/**
 * The dashboard asks for the sessions every 5 s while its tab is visible. With no such request for
 * IDLE_AFTER_MS, nobody is looking: re-parses stop, and the next request waits for a fresh one.
 */
const IDLE_AFTER_MS = 2 * 60_000;
let idleAfterMs = IDLE_AFTER_MS;
let lastAskedAt = Date.now();
let idle = false;
let waking = null;

/** A request that reads the parsed sessions: after an idle spell, it waits for a fresh parse. */
async function freshSessions() {
  lastAskedAt = Date.now();
  if (idle) {
    idle = false;
    waking ??= runParser().finally(() => (waking = null));
  }
  if (waking) await waking;
}

function scheduleParse() {
  if (debounce) return;
  if (Date.now() - lastAskedAt > idleAfterMs) {
    idle = true;
    return;
  }
  const wait = Math.max(600, lastParseAt + MIN_PARSE_INTERVAL_MS - Date.now());
  debounce = setTimeout(() => {
    debounce = null;
    runParser();
  }, wait);
}

function watchClaude() {
  const dirs = [
    join(CLAUDE, "sessions"),
    join(CLAUDE, "usage-data", "session-meta"),
    join(CLAUDE, "usage-data", "facets"),
    join(DATA, "cache"),
  ];
  for (const dir of dirs) {
    try {
      // A watched dir removed (EPERM on Windows) emits `error`, which would crash the server
      // unheard; the periodic refresh keeps the data fresh without the watcher.
      watch(dir, { recursive: false }, scheduleParse).on("error", (err) => console.warn(`[marey] stopped watching ${dir}: ${err.message}`));
      console.log(`[marey] watching ${dir}`);
    } catch (err) {
      console.warn(`[marey] could not watch ${dir}: ${err.message}`);
    }
  }
}

async function findTranscriptPath(sessionId) {
  try {
    const slugs = await readdir(PROJECTS);
    for (const slug of slugs) {
      const p = join(PROJECTS, slug, `${sessionId}.jsonl`);
      try {
        await fsp.access(p);
        return p;
      } catch { /* next */ }
    }
  } catch { /* no projects dir */ }
  return null;
}

/**
 * The dashboard only listens on loopback, but a browser page from any site can
 * still send requests to it. Reject DNS-rebinding (foreign Host) on every
 * request, and cross-site callers (Origin / Sec-Fetch-Site) on anything that
 * changes state. Non-browser local clients (curl) send neither header.
 */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLoopbackHost(hostHeader) {
  return !!hostHeader && LOOPBACK_HOSTS.has(hostHeader.replace(/:\d+$/, "").toLowerCase());
}

function isForeignRequest(req) {
  if (!isLoopbackHost(req.headers.host)) return true;
  if (req.method === "GET" || req.method === "HEAD") return false;
  if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host !== req.headers.host;
  } catch {
    return true;
  }
}

/**
 * Why a ghost must be kept after all, or null. The parse that called it a ghost can be seconds
 * old, so this looks again: a running Claude Code named by a pid file, or a recent write.
 */
async function stillInUse(sessionId, transcript) {
  const pids = [];
  for (const file of (await readdir(LIVE_FILES).catch(() => [])).filter((f) => f.endsWith(".json"))) {
    try {
      const info = JSON.parse(await fsp.readFile(join(LIVE_FILES, file), "utf8"));
      if (info?.sessionId === sessionId) pids.push(info.pid);
    } catch { /* not a pid file */ }
  }
  if (claudePids(pids).size) return "its Claude Code process is running";
  try {
    if (transcript && Date.now() - (await fsp.stat(transcript)).mtimeMs < RECENT_WRITE_MS) return "its transcript was written less than 10 minutes ago";
  } catch { /* removed meanwhile */ }
  return null;
}

/** rename, or copy then remove across file systems (a projects/ folder linked to another disk). */
async function move(src, dest) {
  try {
    await fsp.rename(src, dest);
  } catch (e) {
    if (e.code !== "EXDEV") throw e;
    await fsp.cp(src, dest, { recursive: true });
    await fsp.rm(src, { recursive: true });
  }
}

/** Removes trash entries older than TRASH_KEEP_MS; each name starts with the time it was trashed. */
async function pruneTrash(now) {
  for (const name of await readdir(TRASH).catch(() => [])) {
    if (now - parseInt(name, 10) > TRASH_KEEP_MS) await fsp.rm(join(TRASH, name), { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Moves a ghost's transcript and sub-agent folder to <data>/trash/<time>-<id>/<project dir>/, unless
 * it is in use again (`refused`). Under its project dir's name, which can't be rebuilt from the
 * session's cwd, so putting a session back is one move.
 */
export async function deleteGhost(sessionId) {
  const transcript = await findTranscriptPath(sessionId);
  const refused = await stillInUse(sessionId, transcript);
  if (refused) return { refused, removed: [], errors: [] };
  const now = Date.now();
  await pruneTrash(now);
  const removed = [];
  const errors = [];
  if (transcript) {
    const dest = join(TRASH, `${now}-${sessionId}`, basename(dirname(transcript)));
    // <project>/<sessionId>/ holds the session's sub-agent transcripts.
    const subagents = join(dirname(transcript), sessionId);
    try {
      await fsp.mkdir(dest, { recursive: true, mode: 0o700 });
      for (const [what, src] of [["transcript", transcript], ["subagents", subagents]]) {
        if (what === "subagents" && !existsSync(src)) continue;
        try { await move(src, join(dest, basename(src))); removed.push(src); }
        catch (e) { errors.push(`${what}: ${e.message}`); }
      }
    } catch (e) {
      errors.push(`trash: ${e.message}`);
    }
  }
  // Its markers go only with its transcript: a session left in place stays a ghost.
  if (errors.length) return { removed, errors };
  for (const p of [join(STALE, `${sessionId}.json`), join(DATA, "cache", `${sessionId}.jsonl`)]) {
    try { await fsp.unlink(p); removed.push(p); } catch { /* may not exist */ }
  }
  return { removed, errors };
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

function send(res, code, body, contentType = "text/plain; charset=utf-8") {
  res.statusCode = code;
  res.setHeader("content-type", contentType);
  res.end(body);
}

function sendJson(res, code, obj) {
  send(res, code, JSON.stringify(obj), JSON_TYPE);
}


async function serveUsageReport(_req, res) {
  res.setHeader("cache-control", "no-store");
  // Generated HTML with session content, served from the API's origin: no scripts.
  res.setHeader("content-security-policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:");
  // Read whole: a stream's error (unreadable, a folder, removed meanwhile) would crash the server.
  let report;
  try {
    report = await fsp.readFile(REPORT_HTML);
  } catch (e) {
    if (e.code !== "ENOENT") return send(res, 500, e.message);
    const html = `<!doctype html><meta charset="utf-8"><title>No insights report yet</title>` +
      `<style>body{font:14px/1.6 -apple-system,BlinkMacSystemFont,"Inter",sans-serif;` +
      `color:#334155;background:#f8fafc;max-width:560px;margin:80px auto;padding:0 24px}` +
      `h1{font-size:20px;color:#0f172a;margin:0 0 12px}code{background:#e2e8f0;padding:2px 6px;` +
      `border-radius:4px;font-size:13px}</style>` +
      `<h1>No insights report yet</h1>` +
      `<p>Run <code>/insights</code> in Claude Code to generate one. ` +
      `It will be written to <code>~/.claude/usage-data/report.html</code>.</p>`;
    return send(res, 404, html, HTML_TYPE);
  }
  send(res, 200, report, HTML_TYPE);
}

/**
 * Routes that answer without the parsed sessions, so they work while the first parse runs, and
 * that don't keep the parser awake (the dashboard polls some of them from a hidden tab).
 */
const NO_PARSE_NEEDED = new Set(["/api/version", "/api/update", "/api/limits", "/api/live-context", "/api/report-status"]);

async function handleApi(req, res) {
  if (!NO_PARSE_NEEDED.has((req.url || "").split("?")[0])) {
    await ready;
    await freshSessions();
  }
  const url = req.url || "";

  if (url === "/api/sessions" || url.startsWith("/api/sessions?")) {
    res.setHeader("cache-control", "no-cache");
    if (!cache.listBody) return sendJson(res, 200, { generatedAt: null, sessions: [], errors: [], models: {} });
    res.setHeader("etag", cache.listEtag);
    if (req.headers["if-none-match"] === cache.listEtag) {
      res.statusCode = 304;
      return res.end();
    }
    return send(res, 200, cache.listBody, JSON_TYPE);
  }

  const focusMatch = url.match(/^\/api\/sessions\/([a-f0-9-]{36})\/focus(?:\?|$)/i);
  if (focusMatch) {
    if (req.method !== "POST") return send(res, 405, "method not allowed");
    const s = cache.byId.get(focusMatch[1]);
    if (!s) return send(res, 404, "session not found");
    if (!s.live || !s.pid || s.agent !== "claude") return send(res, 409, "not a running Claude Code session");
    try {
      const transcriptPath = await findTranscriptPath(s.id);
      return sendJson(res, 200, await focusSession({ pid: s.pid, cwd: s.cwd, transcriptPath }));
    } catch (e) {
      return send(res, e.status ?? 500, e.message);
    }
  }

  // One call of an opened session, whole (the detail payload cuts inputs and results short).
  const callMatch = url.match(/^\/api\/sessions\/([a-f0-9-]{36})\/calls\/([^/?]{1,200})(?:\?|$)/i);
  if (callMatch) {
    const s = cache.byId.get(callMatch[1]);
    if (!s) return send(res, 404, "session not found");
    let callId;
    try { callId = decodeURIComponent(callMatch[2]); } catch { return send(res, 400, "invalid call id"); }
    res.setHeader("cache-control", "no-store");
    const call = await sessionCall(s, callId);
    return call ? sendJson(res, 200, call) : send(res, 404, "call not found");
  }

  const sessionMatch = url.match(/^\/api\/sessions\/([a-f0-9-]{36})(?:\?|$)/i);
  if (sessionMatch) {
    const s = cache.byId.get(sessionMatch[1]);
    if (!s) return send(res, 404, "session not found");
    res.setHeader("cache-control", "no-store");
    // The Context page's raw signals stay out of the detail payload.
    const { agentContext: _context, ...detail } = await sessionDetail(s);
    return sendJson(res, 200, detail);
  }

  if (url.startsWith("/api/parse-error/")) {
    const m = url.match(/^\/api\/parse-error\/([^/?]+)\/trash(?:\?|$)/);
    if (!m) return send(res, 404, "not found");
    const [, fileName] = m;
    if (!PARSE_ERROR_FILE_RE.test(fileName)) return send(res, 400, "invalid file name");
    if (req.method !== "POST") return send(res, 405, "method not allowed");
    const src = join(META_DIR, fileName);
    try {
      let trashedAt;
      if (platform() === "darwin") {
        const escaped = src.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        const script = `tell application "Finder" to delete POSIX file "${escaped}"`;
        await promisify(execFile)("osascript", ["-e", script]);
        trashedAt = "~/.Trash (macOS)";
      } else {
        await fsp.mkdir(META_TRASH, { recursive: true });
        const dest = join(META_TRASH, `${Date.now()}-${fileName}`);
        await fsp.rename(src, dest);
        trashedAt = dest;
      }
      runParser();
      return sendJson(res, 200, { trashed: trashedAt });
    } catch (e) {
      return send(res, 500, e.message);
    }
  }

  if (url.startsWith("/api/file-history/")) {
    const m = url.match(/^\/api\/file-history\/([^/]+)\/([^?]+)(?:\?|$)/);
    if (!m) return send(res, 404, "not found");
    const [, sessionId, fileName] = m;
    if (!SESSION_ID_RE.test(sessionId) || !FILE_NAME_RE.test(fileName)) {
      return send(res, 400, "invalid id or file");
    }
    try {
      const body = await fsp.readFile(join(FILE_HISTORY, sessionId, fileName), "utf8");
      return send(res, 200, body);
    } catch {
      return send(res, 404, "file not found");
    }
  }

  // What the agents of one project had in mind and left on disk (scripts/agent-context.mjs).
  if (url === "/api/agent-context" || url.startsWith("/api/agent-context?")) {
    const project = new URLSearchParams(url.split("?")[1] ?? "").get("project");
    if (!project) return send(res, 400, "missing project");
    res.setHeader("cache-control", "no-store");
    const now = Date.now();
    const hit = agentContextCache.get(project);
    if (hit && hit.generatedAt === cache.generatedAt && now - hit.at < AGENT_CONTEXT_TTL_MS) return send(res, 200, hit.body, JSON_TYPE);
    try {
      const body = JSON.stringify(buildAgentContext(cache.sessions, { project, claudeDir: CLAUDE, now }));
      agentContextCache.set(project, { generatedAt: cache.generatedAt, at: now, body });
      return send(res, 200, body, JSON_TYPE);
    } catch (e) {
      console.error("[marey] agent context error:", e);
      return send(res, 500, e.message);
    }
  }

  if (url === "/api/recommendations") {
    res.setHeader("cache-control", "no-store");
    return sendJson(res, 200, cache.recommendations ?? { generatedAt: null, windowDays: 30, cards: [], coverage: null });
  }

  // The daily update check (scripts/update-check.mjs), for the dashboard's update notice.
  if (url === "/api/update") {
    res.setHeader("cache-control", "no-store");
    return sendJson(res, 200, { current: VERSION, update: availableUpdate(VERSION, await latestVersion(DATA)) });
  }

  // Lets a newer /marey:replay recognize this server and replace it.
  if (url === "/api/version") {
    return sendJson(res, 200, { name: "marey", version: VERSION, pid: process.pid });
  }

  // Plan usage per provider: Claude Code from its status line, Codex and Copilot CLI live or from
  // their sessions.
  if (url === "/api/limits") {
    res.setHeader("cache-control", "no-store");
    cache.limits = mergeLimits(cache.limits, await readLimits());
    const now = Date.now();
    refreshLiveLimits(now);
    return sendJson(res, 200, {
      claude: cache.limits,
      codex: codexLimits(fresher(codexLive.reading, cache.readings.codex), now),
      copilot: copilotLimits(fresher(copilotLive.reading, cache.readings.copilot), now),
    });
  }

  if (url === "/api/live-context") {
    res.setHeader("cache-control", "no-store");
    return sendJson(res, 200, await readLiveContext());
  }

  if (url === "/api/report-status") {
    res.setHeader("cache-control", "no-store");
    try {
      const st = statSync(REPORT_HTML);
      return sendJson(res, 200, { exists: true, mtime: st.mtime.toISOString() });
    } catch {
      return sendJson(res, 200, { exists: false, mtime: null });
    }
  }

  if (url === "/api/ghost/bulk-delete") {
    if (req.method !== "POST") return send(res, 405, "method not allowed");
    let body;
    try {
      body = JSON.parse(await readBody(req));
    } catch {
      return send(res, 400, "invalid json");
    }
    // Only sessions the parser classified as ghosts can be deleted.
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((x) => typeof x === "string" && SESSION_ID_RE.test(x) && cache.byId.get(x)?.ghost)
      : [];
    if (ids.length === 0) return send(res, 400, "no deletable ghost sessions");
    // One in use again is skipped (`refused` in its result), not the whole batch.
    const results = [];
    for (const id of ids) {
      const r = await deleteGhost(id);
      results.push({ id, ...r });
    }
    runParser();
    return sendJson(res, 200, { count: results.filter((r) => !r.refused && !r.errors.length).length, results });
  }

  if (url.startsWith("/api/ghost/")) {
    const m = url.match(/^\/api\/ghost\/([^/]+)\/(reveal|delete)(?:\?|$)/);
    if (!m) return send(res, 404, "not found");
    const [, sessionId, action] = m;
    if (!SESSION_ID_RE.test(sessionId)) return send(res, 400, "invalid session id");
    if (req.method !== "POST") return send(res, 405, "method not allowed");

    if (action === "reveal") {
      const p = await findTranscriptPath(sessionId);
      if (!p) return send(res, 404, "transcript not found");
      // Select the file in the OS file manager (Linux has no portable "select": open its folder).
      const [opener, args] =
        platform() === "darwin" ? ["open", ["-R", p]]
        : platform() === "win32" ? ["explorer", [`/select,${p}`]]
        : ["xdg-open", [dirname(p)]];
      execFile(opener, args, (err) => {
        // explorer exits with 1 even when it opened the folder.
        if (err && !(platform() === "win32" && err.code === 1)) return send(res, 500, err.message);
        sendJson(res, 200, { revealed: p });
      });
      return;
    }

    if (action === "delete") {
      if (!cache.byId.get(sessionId)?.ghost) return send(res, 409, "not a ghost session");
      const result = await deleteGhost(sessionId);
      runParser();
      if (result.refused) return send(res, 409, result.refused);
      return sendJson(res, result.errors.length ? 500 : 200, result);
    }

    return send(res, 404, "unknown action");
  }

  return send(res, 404, "not found");
}

/**
 * Parse once, then keep the cache fresh: fs watchers on the small state dirs
 * plus a periodic refresh (transcripts aren't watched; watched dirs may not
 * exist yet on a fresh install). `onParsedCb` runs after every parse.
 * `idleAfter` (ms) stops re-parsing that long after the last request for the
 * sessions; Infinity never stops.
 */
export async function startApi({ onParsed: onParsedCb, idleAfter = IDLE_AFTER_MS } = {}) {
  if (onParsedCb) onParsed = onParsedCb;
  idleAfterMs = idleAfter;
  try {
    await runParser();
  } finally {
    markReady();
  }
  watchClaude();
  setInterval(scheduleParse, 10_000).unref();
}

/** Handles /api/* and /usage-report.html. Returns false for anything else. */
export async function handleRequest(req, res) {
  const path = (req.url || "").split("?")[0];
  if (isForeignRequest(req)) {
    send(res, 403, "forbidden");
    return true;
  }
  if (path.startsWith("/api/")) {
    await handleApi(req, res);
    return true;
  }
  if (path === "/usage-report.html") {
    await serveUsageReport(req, res);
    return true;
  }
  return false;
}

