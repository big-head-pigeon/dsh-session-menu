/**
 * 宿主半边（index.js）的离线单元验证。
 *
 * 为什么需要它：宿主半边只有重启应用才会被加载，重启前无法在 GUI 里验证；
 * 这份测试用替身 ctx 把投影折叠与删除流程真跑一遍，把「重启后才发现写错」的风险提前拦掉。
 * 被测文件就是本包的 ../index.js（不复制、不改写），`@deepseek-ai/dsh-typert-protocol` 由
 * test/loader.mjs 的解析钩子指向本地替身（test/stub-typert-protocol.mjs）。
 *
 * 运行：node test/host.test.mjs
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/*
 * Process stubs.
 *
 * `index.js` imports `execFile` / `spawn` from `node:child_process` and `rm` from `node:fs/promises` as ESM
 * named bindings. Node fixes those bindings when the builtin facade is first created, so re-assigning the
 * properties of `require("node:child_process")` afterwards is invisible to the plugin. This file therefore
 * installs delegating wrappers **before** it imports `../index.js` (dynamic imports below): the facade then
 * captures the wrappers, and each case can swap a one-case override behind them. The overrides are what keeps
 * the suite from ever launching a real editor / terminal / Explorer.
 */
const require = createRequire(import.meta.url);
const childProcess = require("node:child_process");
const fsPromises = require("node:fs/promises");
const realExecFile = childProcess.execFile;
const realSpawn = childProcess.spawn;
const realRm = fsPromises.rm;
/** One-case overrides; `null` delegates to the real implementation. */
let execFileOverride = null;
let spawnOverride = null;
let rmOverride = null;
childProcess.execFile = (...args) => (execFileOverride === null ? realExecFile(...args) : execFileOverride(...args));
childProcess.spawn = (...args) => (spawnOverride === null ? realSpawn(...args) : spawnOverride(...args));
fsPromises.rm = (...args) => (rmOverride === null ? realRm(...args) : rmOverride(...args));

const { apply, inject, windowsApplicationInvocation } = await import("../index.js");
const { zstdCompressSync, zstdDecompressSync, constants: zstdConstants } = await import("node:zlib");
const { chmod, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, symlink, writeFile } = await import("node:fs/promises");

const REMOTE_METHODS_KEY = "@deepseek-ai/dsh-typert-protocol/remote-methods";
/** Real platform of the machine running the suite (the platform under test is stubbed per case). */
const IS_WINDOWS = process.platform === "win32";
const PROJECT_SEGMENT = "--Users-leon-Z_AI_WorkSpace--";
const CWD = "$WORKSPACE";

let failures = 0;
let passes = 0;

/** 跑一个检查，失败只记录不中断（一次跑完全部场景）。 */
async function check(name, fn) {
	try {
		await fn();
		passes += 1;
		console.log(`  ok   ${name}`);
	} catch (error) {
		failures += 1;
		console.log(`  FAIL ${name}\n       ${String(error?.message ?? error).split("\n").join("\n       ")}`);
	}
}

/** 造一个能承载 index.js 的替身 ctx。 */
function makeCtx(options = {}) {
	const ctx = {
		events: [],
		warnings: [],
		cancels: [],
		detaches: [],
		ledger: [],
		liveEntries: [],
		services: {},
		plugin: (ServiceClass, config) => {
			ctx.service = new ServiceClass(ctx, config);
		},
		sessionProjections: {
			register: (definition) => {
				ctx.projection = definition;
				return () => {};
			}
		},
		emit: (type, ...args) => {
			if (options.emitThrows === true) throw new Error("emit exploded");
			ctx.events.push({ type, args });
		},
		logger: { warn: (message) => ctx.warnings.push(String(message)) },
		get: (name) => ctx.services[name],
		sessionController: {
			cancel: (request) => {
				ctx.cancels.push(request);
				if (typeof options.onCancel === "function") options.onCancel(request);
			}
		},
		sessions: {
			get: (id) => (options.liveId === id ? options.live : void 0),
			liveEntryFor: (session) => {
				if (options.liveEntryThrows === true) throw new Error("not live in this store");
				ctx.liveEntries.push(session);
				return { id: session.header.id };
			},
			detachEntered: (entry) => {
				ctx.detaches.push(entry);
			}
		},
		sessionQuery: {
			listSessions: async () => options.records ?? []
		},
		sessionPersistence: {
			root: options.root,
			locate: (meta) => {
				if (options.locateThrows === true) throw new Error("no locate");
				if (typeof options.locate === "function") return options.locate(meta);
				return { kind: "jsonl", path: join(options.root, PROJECT_SEGMENT, meta.id, "session.v4.jsonl.zstd") };
			}
		},
		created: [],
		attached: [],
		indexed: [],
		deletedWorkspaces: [],
		nativeDeleted: [],
		workspaceRegistry: {
			create: async (path, title) => {
				ctx.created.push(path);
				if (options.createThrows === true) throw new Error("create exploded");
				if (options.create) return options.create(path, title);
				return options.entity ?? {
					attachSession: async (id) => {
						ctx.attached.push(id);
					}
				};
			},
			get: (id) => (options.getWorkspace ? options.getWorkspace(id) : options.workspace?.id === id ? options.workspace : void 0),
			list: () => options.workspaces ?? (options.workspace ? [options.workspace] : []),
			delete: async (id) => {
				ctx.deletedWorkspaces.push(id);
				return options.deleteWorkspace ? await options.deleteWorkspace(id) : true;
			},
			insertBefore: async () => [],
			indexHeaders: async (headers) => {
				ctx.indexed.push(...headers);
			},
			unarchiveSession: async (id) => {
				ctx.ledger.push(`unarchiveSession:${id}`);
			},
			unpinSession: async (id) => {
				ctx.ledger.push(`unpinSession:${id}`);
			}
		}
	};
	if (options.environments !== void 0) ctx.workspaceRegistry.environments = options.environments;
	if (typeof options.nativeDelete === "function") {
		ctx.workspaceRegistry.deleteSession = async (id) => {
			ctx.nativeDeleted.push(id);
			return await options.nativeDelete(id);
		};
	}
	if (options.storageDomain !== void 0) ctx.services.storageDomain = options.storageDomain;
	if (options.directoryPicker !== void 0) ctx.services.directoryPicker = options.directoryPicker;
	if (options.effects === true) {
		ctx.listeners = new Map();
		ctx.disposers = [];
		ctx.on = (name, listener) => {
			const list = ctx.listeners.get(name) ?? [];
			list.push(listener);
			ctx.listeners.set(name, list);
			return () => {};
		};
		ctx.effect = (fn) => {
			const dispose = fn();
			if (typeof dispose === "function") ctx.disposers.push(dispose);
		};
	}
	return ctx;
}

/** 建一个会话目录（含一个日志文件），返回其路径。 */
async function makeSessionDir(root, id, segment = PROJECT_SEGMENT) {
	const directory = join(root, segment, id);
	await mkdir(directory, { recursive: true });
	await writeFile(join(directory, "session.v4.jsonl.zstd"), "log");
	return directory;
}

/** 路径是否存在。 */
async function exists(path) {
	try {
		await stat(path);
		return true;
	} catch {
		return false;
	}
}


/**
 * Run one case with `execFile` replaced by a recorder.
 *
 * The stub answers synchronously, the way the real callback does not have to; every caller here wraps it in a
 * promise and only looks at the answer. A case that never reaches `execFile` gets an empty `calls` array, which
 * is how "no process was started" is asserted.
 *
 * @param reply - `(call) => { error?, stdout?, stderr? }`.
 * @param fn - callback that receives the recorded `[{ command, args }]`.
 */
async function withExecFileStub(reply, fn) {
	const calls = [];
	execFileOverride = (command, args, _options, callback) => {
		const call = { command, args };
		calls.push(call);
		const answer = reply(call) ?? {};
		if (typeof callback === "function") callback(answer.error ?? null, answer.stdout ?? "", answer.stderr ?? "");
	};
	try {
		return await fn(calls);
	} finally {
		execFileOverride = null;
	}
}

/**
 * Run one case with `spawn` replaced by a fake child process.
 *
 * `index.js` attaches its one-shot listeners right after `spawn()` returns, so the outcome is emitted on the
 * next tick. `throws` covers the synchronous failure branch (for example an invalid command string).
 *
 * @param outcome - `{ event: "spawn" }`, `{ event: "error", error }`, `{ throws: Error }`, or a function of the call.
 * @param fn - callback that receives the recorded `[{ command, args, options }]`.
 */
async function withSpawnStub(outcome, fn) {
	const calls = [];
	spawnOverride = (command, args, options) => {
		const call = { command, args, options };
		calls.push(call);
		const answer = typeof outcome === "function" ? outcome(call) : outcome;
		if (answer?.throws !== void 0) throw answer.throws;
		const child = new EventEmitter();
		child.unref = () => {};
		process.nextTick(() => {
			if (answer?.event === "error") {
				child.emit("error", answer.error);
			} else {
				child.emit("spawn");
				if (answer?.event === "exit") child.emit("exit", answer.code ?? 0, answer.signal ?? null);
				else if (answer?.event === "spawn" && answer.stayAlive !== true) child.emit("exit", 0, null);
			}
		});
		return child;
	};
	try {
		return await fn(calls);
	} finally {
		spawnOverride = null;
	}
}

/**
 * Run one case with `fs.rm` failing.
 *
 * Windows ignores POSIX permission bits, so `chmod 0o500` cannot make a session directory undeletable there;
 * failing the unlink itself reaches the very same `remove-failed` branch on every platform.
 *
 * @param failure - the error `rm` should throw.
 * @param fn - callback.
 */
async function withRmFailure(failure, fn) {
	rmOverride = async () => {
		throw failure;
	};
	try {
		return await fn();
	} finally {
		rmOverride = null;
	}
}

/**
 * Run one case as another operating system.
 *
 * `process.platform` is an own, configurable data property, so it can be swapped for the duration of the case
 * and restored from its descriptor afterwards (never left stubbed). `node:path` keeps the real platform
 * behaviour, which is what all the temp-path assertions here rely on.
 *
 * @param platform - `darwin` / `win32` / … to report.
 * @param fn - callback.
 */
async function withPlatform(platform, fn) {
	const original = Object.getOwnPropertyDescriptor(process, "platform");
	Object.defineProperty(process, "platform", { value: platform, configurable: true });
	try {
		return await fn();
	} finally {
		if (original === void 0) delete process.platform;
		else Object.defineProperty(process, "platform", original);
	}
}

/**
 * Run one case with environment variables set, restoring every touched name afterwards.
 * @param values - `name → value`; `undefined` removes the variable for the case.
 * @param fn - callback.
 */
async function withEnv(values, fn) {
	const previous = new Map();
	for (const [name, value] of Object.entries(values)) {
		previous.set(name, process.env[name]);
		if (value === void 0) delete process.env[name];
		else process.env[name] = value;
	}
	try {
		return await fn();
	} finally {
		for (const [name, value] of previous) {
			if (value === void 0) delete process.env[name];
			else process.env[name] = value;
		}
	}
}

/** A sub-directory of the case directory: it exists, so it is a usable workspace folder. */
async function makeDirectory(parent, name) {
	const directory = join(parent, name);
	await mkdir(directory, { recursive: true });
	return directory;
}

console.log("# 1. 投影 sessionMenuStatus");
await check("注册定义与 wire 形状", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	assert.equal(ctx.projection.key, "sessionMenuStatus");
	assert.equal(ctx.projection.stateVersion, 1);
	assert.equal(ctx.projection.wire.viewSchema, ctx.projection.stateSchema);
	assert.deepEqual(ctx.projection.init(), { phase: "idle", message: "" });
});
await check("turn 折叠：start 重置、end 记录结局", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const p = ctx.projection;
	const idle = { phase: "idle", message: "" };
	assert.deepEqual(p.apply({ phase: "error", message: "旧错" }, { type: "turn/start", data: {} }), idle);
	assert.deepEqual(p.apply(idle, { type: "turn/end", data: { turn: 1, reason: { kind: "completed" } } }), {
		phase: "completed",
		message: ""
	});
	assert.deepEqual(
		p.apply(idle, { type: "turn/end", data: { turn: 2, reason: { kind: "error", error: { message: "capacity", code: "X" } } } }),
		{ phase: "error", message: "capacity" }
	);
	assert.deepEqual(p.apply(idle, { type: "turn/end", data: { reason: { kind: "aborted" } } }), {
		phase: "aborted",
		message: ""
	});
});
await check("非 turn/end 事件原样返回（同一引用）", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const p = ctx.projection;
	const idle = { phase: "idle", message: "" };
	assert.equal(p.apply(idle, { type: "assistant/chunk" }), idle);
	assert.equal(p.apply(idle, { type: "turn/end", data: { reason: null } }), idle);
	assert.equal(p.apply(idle, null), idle);
});
await check("schema.parse 只接受合法形状", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const s = ctx.projection.stateSchema;
	assert.deepEqual(s.parse({ phase: "error", message: "x" }), { phase: "error", message: "x" });
	assert.deepEqual(s.parse(null), { phase: "idle", message: "" });
	assert.deepEqual(s.parse({ phase: 42, message: null }), { phase: "idle", message: "" });
	assert.deepEqual(s.parse("nope"), { phase: "idle", message: "" });
});

console.log("# 2. Remote 标记与绑定");
await check("原型标记等价于 @Remote：所有方法逐个 direct 端点", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const marker = Object.getPrototypeOf(ctx.service)[REMOTE_METHODS_KEY];
	assert.equal(marker.version, 1);
	assert.deepEqual(marker.methods.map((entry) => entry.method), [
		"hostPlatform",
		"deleteSession",
		"deleteSessions",
		"workspaceApplications",
		"openWorkspaceWith",
		"revealPath",
		"relinkSessions",
		"moveToProject",
		"transferSessionToProject",
		"projectDirectoryAccess",
		"pickProjectDirectory",
		"saveProjectEdit",
		"projectCreateAccess",
		"pickProjectCreateDirectory",
		"createProject",
		"prepareUngroupedDirectory"
	]);
	for (const entry of marker.methods) assert.deepEqual(entry.invocation, { kind: "direct" });
});

await check("hostPlatform 原样返回本机平台（客户端靠它决定「在访达中显示」叫什么）", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	assert.equal(await ctx.service.hostPlatform(), process.platform);
});
await check("服务键 / 绑定 / 形参名与客户端描述符逐字一致", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	assert.equal(ctx.service.name, "sessionMenu");
	assert.equal(ctx.service.typertRemote.namespace, "sessionMenu");
	assert.deepEqual(inject, ["sessionProjections"]);
	// SRC 模式下线上参数名 = 形参名，必须与客户端 wire 名相同
	assert.match(ctx.service.deleteSession.toString(), /^async deleteSession\(sessionId\)/);
	assert.match(ctx.service.deleteSessions.toString(), /^async deleteSessions\(sessionIds\)/);
	assert.match(ctx.service.workspaceApplications.toString(), /^async workspaceApplications\(\)/);
	assert.match(ctx.service.openWorkspaceWith.toString(), /^async openWorkspaceWith\(path, application\)/);
	// 「在访达中显示」：形参名就是线上名
	assert.match(ctx.service.revealPath.toString(), /^async revealPath\(path\)/);
	assert.match(ctx.service.prepareUngroupedDirectory.toString(), /^async prepareUngroupedDirectory\(\)/);
});

console.log("# 3. 删除流程");
await check("空 / 非法 id 直接拒绝，不碰任何服务", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const expected = { ok: false, removed: false, code: "session-id-required", error: "session id is required" };
	assert.deepEqual(await ctx.service.deleteSession(""), expected);
	assert.deepEqual(await ctx.service.deleteSession("   "), expected);
	assert.deepEqual(await ctx.service.deleteSession(undefined), expected);
	assert.deepEqual(await ctx.service.deleteSession(42), expected);
	assert.equal(ctx.ledger.length, 0);
	assert.equal(ctx.detaches.length, 0);
});
await check("未知会话：幂等返回 removed=false，只清账本", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const ctx = makeCtx({ root, records: [] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("ghost"), { ok: true, removed: false, error: "" });
	assert.deepEqual(ctx.ledger, ["unarchiveSession:ghost", "unpinSession:ghost"]);
	assert.equal(ctx.detaches.length, 0);
	assert.equal(ctx.events.length, 0);
	await rm(root, { recursive: true, force: true });
});
await check("冷会话：删掉日志目录，兄弟会话不受影响", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "aaa-111");
	const sibling = await makeSessionDir(root, "bbb-222");
	const ctx = makeCtx({ root, records: [{ header: { id: "aaa-111", cwd: CWD } }] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("aaa-111"), { ok: true, removed: true, error: "" });
	assert.equal(await exists(target), false);
	assert.equal(await exists(sibling), true);
	assert.deepEqual(ctx.ledger, ["unarchiveSession:aaa-111", "unpinSession:aaa-111"]);
	assert.deepEqual(ctx.events, [{ type: "api-session/removed", args: ["aaa-111"] }]);
	assert.equal(ctx.cancels.length, 0);
	await rm(root, { recursive: true, force: true });
});
await check("运行中的会话：先 cancel，等它停下再摘除", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "run-1");
	const live = { header: { id: "run-1", cwd: CWD } };
	let reads = 0;
	const ctx = makeCtx({ root, liveId: "run-1", live });
	// 前两次状态探查仍是 running，之后停下 —— 覆盖「轮询等待」分支且不拖慢测试
	ctx.services.agents = {
		get: (id) => (id === "run-1" ? { status: reads++ >= 2 ? "idle" : "running" } : void 0)
	};
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("run-1"), { ok: true, removed: true, error: "" });
	assert.deepEqual(ctx.cancels, [{ sessionId: "run-1" }]);
	assert.equal(ctx.detaches.length, 1);
	assert.equal(await exists(target), false);
	await rm(root, { recursive: true, force: true });
});
await check("空闲的活会话：不调用 cancel，直接摘除", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "idle-1");
	const live = { header: { id: "idle-1", cwd: CWD } };
	const ctx = makeCtx({ root, liveId: "idle-1", live });
	ctx.services.agents = { get: () => ({ status: "idle" }) };
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("idle-1"), { ok: true, removed: true, error: "" });
	assert.equal(ctx.cancels.length, 0);
	assert.equal(ctx.detaches.length, 1);
	assert.equal(await exists(target), false);
	await rm(root, { recursive: true, force: true });
});
await check("摘除失败只警告，磁盘照样删掉", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "warn-1");
	const live = { header: { id: "warn-1", cwd: CWD } };
	const ctx = makeCtx({ root, liveId: "warn-1", live, liveEntryThrows: true });
	ctx.services.agents = { get: () => ({ status: "idle" }) };
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("warn-1"), { ok: true, removed: true, error: "" });
	assert.equal(ctx.warnings.length, 1);
	assert.match(ctx.warnings[0], /detach failed/);
	assert.equal(await exists(target), false);
	await rm(root, { recursive: true, force: true });
});

console.log("# 4. 落盘定位的安全边界");
await check("locate 抛错时退回扫描 root 一层", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "scan-1", "other-project");
	const ctx = makeCtx({ root, locateThrows: true, records: [{ header: { id: "scan-1", cwd: CWD } }] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("scan-1"), { ok: true, removed: true, error: "" });
	assert.equal(await exists(target), false);
	await rm(root, { recursive: true, force: true });
});
await check("locate 给出的目录名与会话 id 不一致时不删（防误删）", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const other = join(root, "unrelated");
	await mkdir(other, { recursive: true });
	await writeFile(join(other, "keep.txt"), "keep");
	const ctx = makeCtx({
		root,
		records: [{ header: { id: "victim", cwd: CWD } }],
		locate: () => ({ kind: "jsonl", path: join(other, "session.v4.jsonl.zstd") })
	});
	apply(ctx);
	/* 路径对不上时必须**报失败**，而不是"删了个别的东西还报成功"。 */
	assert.deepEqual(await ctx.service.deleteSession("victim"), {
		ok: false,
		removed: false,
		code: "path-unverified",
		error: 'no verified directory for session "victim"'
	});
	assert.equal(await exists(other), true);
	assert.equal(basename(dirname(join(other, "session.v4.jsonl.zstd"))), "unrelated");
	await rm(root, { recursive: true, force: true });
});
await check("scan 找不到同名目录时不动任何东西", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const other = await makeSessionDir(root, "someone-else");
	const ctx = makeCtx({ root, locateThrows: true, records: [{ header: { id: "missing", cwd: CWD } }] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("missing"), {
		ok: false,
		removed: false,
		code: "path-unverified",
		error: 'no verified directory for session "missing"'
	});
	assert.equal(await exists(other), true);
	await rm(root, { recursive: true, force: true });
});
await check("子智能体会话一并删掉（它们在磁盘上是父会话的同级目录，rm 父目录碰不到）", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const parent = await makeSessionDir(root, "p1");
	const childA = await makeSessionDir(root, "c1");
	const childB = await makeSessionDir(root, "c2");
	const grandChild = await makeSessionDir(root, "g1");
	const unrelated = await makeSessionDir(root, "other");
	const ctx = makeCtx({
		root,
		records: [
			{ header: { id: "p1", cwd: CWD } },
			{ header: { id: "c1", cwd: CWD, parentSession: "p1" } },
			{ header: { id: "c2", cwd: CWD, parentSession: "p1" } },
			{ header: { id: "g1", cwd: CWD, parentSession: "c1" } },
			{ header: { id: "other", cwd: CWD } }
		]
	});
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("p1"), { ok: true, removed: true, error: "" });
	for (const [label, dir] of [["父会话", parent], ["子会话 A", childA], ["子会话 B", childB], ["孙会话", grandChild]]) {
		assert.equal(await exists(dir), false, `${label} 的日志目录应该一并删掉`);
	}
	assert.equal(await exists(unrelated), true, "无关会话不能受牵连");
	await rm(root, { recursive: true, force: true });
});

await check("删不掉磁盘目录时如实报失败，且不清账本、不发移除通知", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const segment = join(root, PROJECT_SEGMENT);
	const directory = await makeSessionDir(root, "locked");
	const ctx = makeCtx({ root, records: [{ header: { id: "locked", cwd: CWD } }] });
	apply(ctx);
	/** Both ways of "the unlink fails" must end in the same honest result. */
	const assertHonestFailure = async () => {
		const outcome = await ctx.service.deleteSession("locked");
		assert.equal(outcome.ok, false, "删不掉就必须报失败");
		assert.equal(outcome.removed, false);
		assert.equal(outcome.code, "remove-failed");
		assert.equal(await exists(directory), true, "失败时目录必须还在（报失败就不能假装删掉了）");
	};
	/*
	 * POSIX: make the project directory read-only, so `rm -rf` cannot take the entries inside it.
	 * Windows ignores the permission bits, so the unlink itself is made to fail instead — same branch, and the
	 * assertions above stay identical on both platforms.
	 */
	if (IS_WINDOWS) {
		await withRmFailure(Object.assign(new Error("EBUSY: resource busy or locked, rmdir"), { code: "EBUSY" }), assertHonestFailure);
	} else {
		await chmod(segment, 0o500);
		try {
			await assertHonestFailure();
		} finally {
			await chmod(segment, 0o700);
		}
	}
	assert.equal(ctx.ledger.length, 0, "失败时不该动工作区账本");
	assert.equal(ctx.events.filter((event) => event.type === "api-session/removed").length, 0, "失败时不该发移除通知");
	await rm(root, { recursive: true, force: true });
});

await check("emit 抛错不影响删除结果", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "emit-1");
	const ctx = makeCtx({ root, emitThrows: true, records: [{ header: { id: "emit-1", cwd: CWD } }] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("emit-1"), { ok: true, removed: true, error: "" });
	assert.equal(await exists(target), false);
	await rm(root, { recursive: true, force: true });
});

console.log("# 5. 批量删除（删除所有已归档会话）");
await check("非数组输入直接拒绝，不碰任何服务", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const expected = { ok: false, deleted: 0, failed: 0, code: "session-ids-required", error: "session ids are required" };
	assert.deepEqual(await ctx.service.deleteSessions(undefined), expected);
	assert.deepEqual(await ctx.service.deleteSessions("aaa-1"), expected);
	assert.deepEqual(await ctx.service.deleteSessions(null), expected);
	assert.equal(ctx.ledger.length, 0);
	assert.equal(ctx.events.length, 0);
});
await check("批量 501 条原生与旧内核都整批拒绝，500 条仍可执行", async () => {
	const ids = Array.from({ length: 501 }, (_, index) => `batch-${index}`);
	for (const nativeDelete of [undefined, async id => [id]]) {
		const ctx = makeCtx({ root: "/nonexistent", nativeDelete });
		apply(ctx);
		let reads = 0;
		ctx.sessionQuery.listSessions = async () => { reads += 1; return []; };
		const result = await ctx.service.deleteSessions(ids);
		assert.equal(result.ok, false);
		assert.equal(result.code, "delete-batch-limit");
		assert.equal(result.deleted, 0);
		assert.equal(result.failed, 501);
		assert.equal(reads, 0);
		assert.equal(ctx.nativeDeleted.length, 0);
		assert.equal(ctx.events.length, 0);
		assert.equal(ctx.ledger.length, 0);
		if (nativeDelete) {
			const boundary = await ctx.service.deleteSessions(ids.slice(0, 500));
			assert.deepEqual(boundary, { ok: true, deleted: 500, failed: 0, removedIds: ids.slice(0, 500), error: "" });
		}
	}
});
await check("旧内核单条删除的内部子树不受用户批量请求上限截断", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const subtree = ["parent", ...Array.from({ length: 501 }, (_, index) => `child-${index}`)];
	const visited = [];
	ctx.service.collectSubtree = async () => subtree;
	ctx.service.removeSession = async id => {
		visited.push(id);
		return { ok: true, removed: true, error: "" };
	};
	assert.deepEqual(await ctx.service.deleteSession(subtree[0]), { ok: true, removed: true, error: "" });
	assert.deepEqual(visited, subtree);
});
await check("批量删除：逐个删目录、逐个通知客户端，非目标会话不动", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const first = await makeSessionDir(root, "aaa-1");
	const second = await makeSessionDir(root, "bbb-2");
	const keep = await makeSessionDir(root, "ccc-3");
	const ctx = makeCtx({
		root,
		records: [
			{ header: { id: "aaa-1", cwd: CWD } },
			{ header: { id: "bbb-2", cwd: CWD } },
			{ header: { id: "ccc-3", cwd: CWD } }
		]
	});
	apply(ctx);
	const outcome = await ctx.service.deleteSessions(["aaa-1", " bbb-2 ", "", 7]);
	assert.deepEqual(outcome, { ok: true, deleted: 2, failed: 0, removedIds: ["aaa-1", "bbb-2"], error: "" });
	assert.equal(await exists(first), false);
	assert.equal(await exists(second), false);
	assert.equal(await exists(keep), true);
	assert.deepEqual(ctx.events.map((event) => event.args[0]), ["aaa-1", "bbb-2"]);
	assert.deepEqual(ctx.ledger, [
		"unarchiveSession:aaa-1",
		"unpinSession:aaa-1",
		"unarchiveSession:bbb-2",
		"unpinSession:bbb-2"
	]);
	await rm(root, { recursive: true, force: true });
});
await check("批量里早已不存在的 id 既不算已删除也不算失败", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const ctx = makeCtx({ root, records: [] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSessions(["ghost-1", "ghost-2"]), { ok: true, deleted: 0, failed: 0, error: "" });
	assert.equal(ctx.events.length, 0);
	await rm(root, { recursive: true, force: true });
});
await check("批量里的活会话同样先 cancel 再摘除", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const target = await makeSessionDir(root, "run-9");
	const live = { header: { id: "run-9", cwd: CWD } };
	const ctx = makeCtx({ root, liveId: "run-9", live, records: [{ header: { id: "run-9", cwd: CWD } }] });
	ctx.services.agents = { get: () => ({ status: "running" }) };
	apply(ctx);
	const outcome = await ctx.service.deleteSessions(["run-9"]);
	assert.deepEqual(outcome, { ok: true, deleted: 1, failed: 0, removedIds: ["run-9"], error: "" });
	assert.deepEqual(ctx.cancels, [{ sessionId: "run-9" }]);
	assert.equal(ctx.detaches.length, 1);
	assert.equal(await exists(target), false);
	await rm(root, { recursive: true, force: true });
});

console.log("# 6. 「打开方式」：路径校验与参数拦截（这一节不会真的起 open）");
await check("路径不存在 / 不是目录 / 空串 → 拒绝", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	const rejected = { ok: false, opened: false, code: "path-unverified", error: "path has no verified host path" };
	assert.deepEqual(await ctx.service.openWorkspaceWith("/definitely/not/here", "/Applications/Xcode.app"), rejected);
	assert.deepEqual(await ctx.service.openWorkspaceWith("", "/Applications/Xcode.app"), rejected);
	assert.deepEqual(await ctx.service.openWorkspaceWith(fileURLToPath(import.meta.url), "/Applications/Xcode.app"), rejected);
});
await check("目录通过校验但应用名为空 → 拒绝", async () => {
	const dir = await mkdtemp(join(tmpdir(), "dsm-openwith-"));
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	assert.deepEqual(await ctx.service.openWorkspaceWith(dir, "   "), { ok: false, opened: false, code: "application-required", error: "application is required" });
	await rm(dir, { recursive: true, force: true });
});
await check("有 fs 服务时按官方映射校验：往返不一致就拒绝", async () => {
	const dir = await mkdtemp(join(tmpdir(), "dsm-openwith-"));
	const ctx = makeCtx({ root: "/nonexistent" });
	let roundTrip = dir;
	ctx.services.fs = {
		processPathFromHostPath: (path) => (path === dir ? "mapped" : void 0),
		resolve: async (value) => value,
		processPath: () => roundTrip
	};
	apply(ctx);
	/* 往返一致 → 通过路径校验，停在应用名检查上（说明拒绝来自参数而不是路径）。 */
	assert.deepEqual(await ctx.service.openWorkspaceWith(dir, ""), { ok: false, opened: false, code: "application-required", error: "application is required" });
	roundTrip = "elsewhere";
	assert.deepEqual(await ctx.service.openWorkspaceWith(dir, ""), { ok: false, opened: false, code: "path-unverified", error: "path has no verified host path" });
	await rm(dir, { recursive: true, force: true });
});

console.log("# 7. 「打开方式」的应用清单：默认值 + 配置覆盖");

/**
 * The built-in Windows catalog, verbatim: the order is the menu order, and the `%VAR%` templates are expanded
 * at probe time (docs/WINDOWS.md §3.1). Only the probes are platform-dependent, not these strings.
 */
const WINDOWS_DEFAULT_APPS = [
	["fileManager", ["%SYSTEMROOT%\\explorer.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe", "%PROGRAMFILES%\\Microsoft VS Code\\Code.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\Cursor\\Cursor.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\Windsurf\\Windsurf.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\Zed\\Zed.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\IntelliJ IDEA\\bin\\idea64.exe", "%PROGRAMFILES%\\JetBrains\\IntelliJ IDEA\\bin\\idea64.exe"]],
	["editor", ["%LOCALAPPDATA%\\Programs\\Android Studio\\bin\\studio64.exe"]],
	["editor", ["%PROGRAMFILES%\\Sublime Text\\sublime_text.exe"]],
	["editor", ["%PROGRAMFILES%\\Notepad++\\notepad++.exe"]],
	["ai", ["%LOCALAPPDATA%\\Programs\\ChatGPT\\ChatGPT.exe"]],
	["ai", ["%LOCALAPPDATA%\\AnthropicClaude\\claude.exe", "%LOCALAPPDATA%\\Programs\\Claude\\Claude.exe"]],
	["terminal", ["%LOCALAPPDATA%\\Microsoft\\WindowsApps\\wt.exe"]],
	["terminal", ["%SYSTEMROOT%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"]],
	["terminal", ["%SYSTEMROOT%\\System32\\cmd.exe"]],
	["terminal", ["%PROGRAMFILES%\\Git\\bin\\bash.exe"]],
	["terminal", ["%LOCALAPPDATA%\\Programs\\WezTerm\\wezterm-gui.exe"]],
	["terminal", ["%LOCALAPPDATA%\\Programs\\Alacritty\\alacritty.exe"]]
];

/**
 * The built-in macOS catalog, verbatim: adding Windows support must not reorder, rename or drop anything here
 * (the macOS branch probes `/Applications` and `~/Applications` exactly like before).
 */
const DARWIN_DEFAULT_APPS = [
	["editor", ["/Applications/Visual Studio Code.app", "/Applications/Visual Studio Code - Insiders.app"]],
	["editor", ["/Applications/Cursor.app"]],
	["editor", ["/Applications/Windsurf.app"]],
	["editor", ["/Applications/Zed.app"]],
	["editor", ["/Applications/Xcode.app", "/Applications/Xcode-beta.app"]],
	["editor", ["/Applications/IntelliJ IDEA.app", "/Applications/IntelliJ IDEA CE.app"]],
	["editor", ["/Applications/WebStorm.app"]],
	["editor", ["/Applications/PyCharm.app", "/Applications/PyCharm CE.app"]],
	["editor", ["/Applications/GoLand.app"]],
	["editor", ["/Applications/CLion.app"]],
	["editor", ["/Applications/Android Studio.app"]],
	["editor", ["/Applications/Sublime Text.app"]],
	["editor", ["/Applications/Nova.app"]],
	["editor", ["/Applications/TextMate.app"]],
	["editor", ["/Applications/BBEdit.app"]],
	["ai", ["/Applications/Claude.app"]],
	["ai", ["/Applications/ChatGPT.app"]],
	["terminal", ["/System/Applications/Utilities/Terminal.app"]],
	["terminal", ["/Applications/iTerm.app", "/Applications/iTerm2.app"]],
	["terminal", ["/Applications/Warp.app"]],
	["terminal", ["/Applications/Ghostty.app"]],
	["terminal", ["/Applications/kitty.app"]],
	["terminal", ["/Applications/Alacritty.app"]],
	["terminal", ["/Applications/WezTerm.app"]],
	["terminal", ["/Applications/Hyper.app"]],
	["terminal", ["/Applications/Tabby.app"]]
];

/**
 * Read the built-in catalog for one platform. The constructor resolves it from `process.platform`, so the
 * platform has to be stubbed while the service is constructed.
 * @param platform - `process.platform` value to report.
 * @returns the `[kind, paths[]]` list.
 */
async function defaultAppsFor(platform) {
	return withPlatform(platform, async () => {
		const ctx = makeCtx({ root: "/nonexistent" });
		apply(ctx);
		return ctx.service.developerApps;
	});
}

/**
 * Build a path template under `%DSM_TEST_APPS%` with this machine's real separator: the expansion itself is
 * what is under test, and on macOS the expanded path still has to be openable by `fs`.
 * @param parts - path segments below the variable.
 * @returns the template string.
 */
const testAppTemplate = (...parts) => ["%DSM_TEST_APPS%", ...parts].join(IS_WINDOWS ? "\\" : "/");

/** A real-existing temp directory used as the session working directory. */
async function withOpenTarget(fn) {
	const target = await mkdtemp(join(tmpdir(), "dsm-open-"));
	try {
		return await fn(target);
	} finally {
		await rm(target, { recursive: true, force: true });
	}
}

await check("darwin 默认清单仍是原来的 /Applications 清单（Claude / ChatGPT 在 IDE 之后、终端之前）", async () => {
	const apps = await defaultAppsFor("darwin");
	assert.deepEqual(apps, DARWIN_DEFAULT_APPS, "macOS 默认清单必须逐字保留");
	const flat = apps.flatMap(([, paths]) => paths);
	assert.equal(flat.includes("/Applications/Claude.app"), true, "Claude 应在默认清单里");
	assert.equal(flat.includes("/Applications/ChatGPT.app"), true, "ChatGPT 应在默认清单里");
	assert.ok(flat.indexOf("/Applications/Xcode.app") < flat.indexOf("/Applications/Claude.app"), "AI 助手应排在 IDE 之后");
	assert.ok(flat.indexOf("/Applications/Claude.app") < flat.indexOf("/System/Applications/Utilities/Terminal.app"), "AI 助手应排在终端之前");
	assert.equal(apps.every(([kind, paths]) => typeof kind === "string" && Array.isArray(paths)), true);
});
await check("win32 默认清单：资源管理器打头，wt / PowerShell / cmd 终端兜底，编辑器与 AI 助手齐全", async () => {
	const apps = await defaultAppsFor("win32");
	const flat = apps.flatMap(([, paths]) => paths);
	assert.equal(flat.some((path) => /[\\/]trae(?: cn)?\.exe$/i.test(path)), false, "Trae 和 Trae CN 都不进入 Windows 默认菜单");
	assert.deepEqual(apps, WINDOWS_DEFAULT_APPS, "Windows 默认清单必须与 index.js 的常量一致");
	/* 这四项在几乎每台 Windows 上都在：保证「打开方式」不会因为没装第三方编辑器而整块变灰。 */
	for (const required of [
		"%SYSTEMROOT%\\explorer.exe",
		"%LOCALAPPDATA%\\Microsoft\\WindowsApps\\wt.exe",
		"%SYSTEMROOT%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
		"%SYSTEMROOT%\\System32\\cmd.exe"
	]) {
		assert.equal(flat.includes(required), true, `${required} 应在 Windows 默认清单里`);
	}
	assert.deepEqual(apps[0], ["fileManager", ["%SYSTEMROOT%\\explorer.exe"]], "资源管理器应是第一项，且 kind 是 fileManager");
	assert.deepEqual([...new Set(apps.map(([kind]) => kind))].sort(), ["ai", "editor", "fileManager", "terminal"]);
	assert.equal(flat.some((path) => path.includes("Microsoft VS Code")), true, "VS Code 应在 Windows 清单里");
	assert.equal(flat.includes("%LOCALAPPDATA%\\Programs\\ChatGPT\\ChatGPT.exe"), true, "ChatGPT 应在 Windows 清单里");
	assert.equal(flat.includes("%LOCALAPPDATA%\\Programs\\Claude\\Claude.exe") || flat.includes("%LOCALAPPDATA%\\AnthropicClaude\\claude.exe"), true, "Claude 应在 Windows 清单里");
	assert.equal(apps.every(([, paths]) => paths.every((path) => /\.exe$/.test(path))), true, "Windows 条目必须都是 .exe");
	assert.equal(apps.some(([, paths]) => paths.some((path) => path.endsWith(".app"))), false, "Windows 清单里不该有 .app");
});
await check("配置能整体替换清单", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx, { applications: [{ kind: "ai", paths: ["/Applications/Claude.app"] }] });
	assert.deepEqual(ctx.service.developerApps, [["ai", ["/Applications/Claude.app"]]]);
});
await check("配置写坏时退回该平台的默认清单，不整块空掉", async () => {
	for (const platform of ["win32", "darwin"]) {
		const expected = await defaultAppsFor(platform);
		for (const broken of [
			{ applications: "nope" },
			{ applications: [] },
			{ applications: [null, 42, "x", { kind: "editor" }, { paths: [] }, { paths: ["   "] }] }
		]) {
			await withPlatform(platform, async () => {
				const ctx = makeCtx({ root: "/nonexistent" });
				apply(ctx, broken);
				assert.deepEqual(ctx.service.developerApps, expected, `${platform} + ${JSON.stringify(broken)} 应退回该平台默认清单`);
			});
		}
	}
});
await check("配置里形状不对的条目丢掉，合法的留下", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx, { applications: [{ kind: "ai", paths: ["/Applications/Claude.app", 42, ""] }, null, { paths: [] }, { kind: "terminal", paths: ["/Applications/Warp.app"] }] });
	assert.deepEqual(ctx.service.developerApps, [
		["ai", ["/Applications/Claude.app"]],
		["terminal", ["/Applications/Warp.app"]]
	]);
});
await check("没传配置时照旧可用（cordis 不保证一定给 config）", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx, void 0);
	assert.equal(Array.isArray(ctx.service.developerApps), true);
	assert.ok(ctx.service.developerApps.length > 0);
});

console.log("# 8. 应用探测：只列存在的项、顺序 = 清单顺序、名字与图标兜底（不真的起应用）");
await check("win32 探测：%VAR% 展开成绝对路径，只列存在的候选，名字去掉 .exe", async () => {
	const outer = await mkdtemp(join(tmpdir(), "dsm-apps-"));
	try {
		const tools = await makeDirectory(outer, "tools");
		const code = join(tools, "Code.exe");
		await writeFile(code, "x");
		const traeDir = await makeDirectory(outer, "Trae CN");
		const trae = join(traeDir, "Trae CN.exe");
		await writeFile(trae, "x");
		const wt = join(tools, "wt.exe");
		await writeFile(wt, "x");
		const config = {
			applications: [
				{ kind: "editor", paths: [testAppTemplate("missing.exe"), testAppTemplate("tools", "Code.exe")] },
				{ kind: "editor", paths: [testAppTemplate("Trae CN", "Trae CN.exe")] },
				{ kind: "terminal", paths: [testAppTemplate("tools", "wt.exe")] }
			]
		};
		await withEnv({ DSM_TEST_APPS: outer }, async () => {
			await withPlatform("win32", async () => {
				const ctx = makeCtx({ root: "/nonexistent" });
				apply(ctx, config);
				/*
				 * The display-name / icon helper is a PowerShell batch on Windows. Fail every attempt: that is also the
				 * "no icons available" branch, and the entries must survive with the file-name fallback.
				 */
				await withExecFileStub(() => ({ error: new Error("PowerShell is unavailable in the test") }), async (calls) => {
					const entries = await ctx.service.workspaceApplications();
					assert.deepEqual(entries, [
						{ id: code, name: "Code", kind: "editor", icon: "" },
						{ id: trae, name: "Trae CN", kind: "editor", icon: "" },
						{ id: wt, name: "wt", kind: "terminal", icon: "" }
					], "只列存在的项、顺序 = 清单顺序、id 是展开后的绝对路径、名字无 .exe、图标为空");
					assert.equal(entries.some((entry) => entry.id.includes("%")), false, "%VAR% 必须已展开");
					assert.equal(entries[0].id, join(tools, "Code.exe"), "同一组候选按顺序取第一个存在的");
					assert.equal(calls.length, IS_WINDOWS ? 3 : 2, "PowerShell 依次试绝对路径 / powershell.exe / pwsh.exe");
					assert.equal(calls.every((call) => /(powershell|pwsh)/i.test(call.command)), true, "图标走 PowerShell 批处理，而不是 macOS 的 osascript");
					assert.equal(calls[0].args.includes("-EncodedCommand"), true, "脚本以 base64 传入，避免命令行转义问题");
				});
			});
		});
	} finally {
		await rm(outer, { recursive: true, force: true });
	}
});
await check("darwin 探测：存在的 .app 才列出，顺序 = 清单顺序，名字去掉 .app", async () => {
	const outer = await mkdtemp(join(tmpdir(), "dsm-apps-"));
	try {
		const xcode = join(outer, "Xcode.app");
		await mkdir(xcode);
		const cursor = join(outer, "Cursor.app");
		await mkdir(cursor);
		const claude = join(outer, "Claude.app");
		await mkdir(claude);
		const config = {
			applications: [
				{ kind: "editor", paths: [join(outer, "Missing.app"), xcode] },
				{ kind: "editor", paths: [cursor] },
				{ kind: "ai", paths: [claude] }
			]
		};
		await withPlatform("darwin", async () => {
			const ctx = makeCtx({ root: "/nonexistent" });
			apply(ctx, config);
			await withExecFileStub(() => ({ error: new Error("osascript is unavailable in the test") }), async (calls) => {
				assert.deepEqual(await ctx.service.workspaceApplications(), [
					{ id: xcode, name: "Xcode", kind: "editor", icon: "" },
					{ id: cursor, name: "Cursor", kind: "editor", icon: "" },
					{ id: claude, name: "Claude", kind: "ai", icon: "" }
				], "macOS 仍是「存在的 .app 才列、名字去掉 .app、取不到图标就空着」");
				assert.equal(calls.length, 1, "macOS 的显示名 / 图标由一次 osascript 批量取，失败也只试一次");
				assert.equal(calls[0].command, "/usr/bin/osascript");
			});
		});
	} finally {
		await rm(outer, { recursive: true, force: true });
	}
});

console.log("# 9. 应用启动：按平台分派参数（这一节不会真的起进程）");
await check("win32 启动编辑器：spawn(exe, [目录], { detached, stdio: ignore, cwd: 目录 })", async () => {
	await withOpenTarget(async (target) => {
		const editor = join(target, "Code.exe");
		const config = { applications: [{ kind: "editor", paths: [editor] }] };
		await withPlatform("win32", async () => {
			const ctx = makeCtx({ root: "/nonexistent" });
			apply(ctx, config);
			await withSpawnStub({ event: "spawn" }, async (calls) => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, editor), { ok: true, opened: true, error: "" });
				assert.equal(calls.length, 1, "只起一个进程");
				assert.equal(calls[0].command, editor);
				assert.deepEqual(calls[0].args, [target], "编辑器只收目录作为唯一参数");
				const { env, ...options } = calls[0].options;
				assert.deepEqual(options, { cwd: target, detached: true, stdio: "ignore", windowsHide: false });
			});
		});
	});
});
await check("win32 启动编辑器不继承 Electron Node 模式，保留其他变量且不修改宿主环境", async () => {
	await withOpenTarget(async (target) => {
		const editor = join(target, "Code.exe");
		const ctx = makeCtx({ root: "/nonexistent" });
		apply(ctx, { applications: [{ kind: "editor", paths: [editor] }] });
		await withPlatform("win32", () => withEnv({ ELECTRON_RUN_AS_NODE: void 0 }, async () => {
			for (const key of ["ELECTRON_RUN_AS_NODE", "electron_run_as_node"]) {
				await withEnv({ [key]: "1", DSM_TEST_EDITOR_ENV: "kept" }, async () => {
					await withSpawnStub({ event: "spawn" }, async (calls) => {
						assert.equal((await ctx.service.openWorkspaceWith(target, editor)).ok, true);
						const options = calls[0].options;
						const childEnvironment = options.env ?? process.env;
						assert.equal(Object.keys(childEnvironment).some((name) => name.toUpperCase() === "ELECTRON_RUN_AS_NODE"), false);
						assert.equal(childEnvironment.DSM_TEST_EDITOR_ENV, "kept");
						assert.equal(process.env[key], "1");
					});
				});
			}
		}));
	});
});
await check("win32 启动终端：wt.exe 用 -d；PowerShell 走 COMSPEC /c start 起一个可见的新控制台", async () => {
	await withOpenTarget(async (target) => {
		const wt = join(target, "wt.exe");
		const powershell = join(target, "powershell.exe");
		const comspec = join(target, "cmd.exe");
		const config = {
			applications: [
				{ kind: "terminal", paths: [wt] },
				{ kind: "terminal", paths: [powershell] }
			]
		};
		await withEnv({ COMSPEC: comspec }, async () => {
			await withPlatform("win32", async () => {
				const ctx = makeCtx({ root: "/nonexistent" });
				apply(ctx, config);
				await withSpawnStub({ event: "spawn" }, async (calls) => {
					assert.deepEqual(await ctx.service.openWorkspaceWith(target, wt), { ok: true, opened: true, error: "" });
					assert.equal(calls.at(-1).command, wt);
					assert.deepEqual(calls.at(-1).args, ["-d", target], "Windows Terminal 直接收工作目录");
					assert.deepEqual(await ctx.service.openWorkspaceWith(target, powershell), { ok: true, opened: true, error: "" });
					assert.equal(calls.at(-1).command, comspec, "控制台程序必须经 COMSPEC 起，才有可见的新控制台");
					assert.deepEqual(calls.at(-1).args, ["/c", "start", "", powershell, "-NoExit"]);
					assert.equal(calls.at(-1).options.cwd, target, "新控制台的工作目录仍是会话目录");
					assert.equal(calls.at(-1).options.detached, true);
				});
			});
		});
	});
});
await check("win32 UNC PowerShell：直引号、弯引号与中文路径不进入启动脚本", async () => {
	const paths = ["\\\\server\\share\\项目 网络", "\\\\server\\share\\Client’s [notes] & Bob's 50%"];
	const comspec = "C:\\Windows\\System32\\cmd.exe";
	await withEnv({ COMSPEC: comspec }, async () => {
		for (const application of ["C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", "C:\\Program Files\\PowerShell\\7\\pwsh.exe"]) {
			const [ordinary, quoted] = paths.map((path) => windowsApplicationInvocation(application, "terminal", path));
			assert.deepEqual(quoted.args, ordinary.args, "the folder name must not change the PowerShell script or its argv");
			for (const [invocation, target] of [[ordinary, paths[0]], [quoted, paths[1]]]) {
				assert.equal(invocation.command, comspec);
				assert.equal(invocation.cwd, target);
				assert.deepEqual(invocation.args.slice(0, 6), ["/c", "start", "", application, "-NoExit", "-EncodedCommand"]);
				assert.match(Buffer.from(invocation.args[6], "base64").toString("utf16le"), /Set-Location -LiteralPath \$env:DSH_SESSION_MENU_OPEN_DIRECTORY\b/);
				assert.equal(invocation.env?.DSH_SESSION_MENU_OPEN_DIRECTORY, target);
			}
		}
	});
});
await check("win32 UNC PowerShell：实际启动请求只在子进程环境携带本次目录", async () => {
	const target = "\\\\server\\share\\Client’s notes";
	const application = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx, { applications: [{ kind: "terminal", paths: [application] }] });
	// Use a preverified UNC path without requiring an SMB share on every test machine.
	ctx.service.verifyWorkspacePath = async () => target;
	await withPlatform("win32", () => withEnv({ dsh_session_menu_open_directory: "old", ELECTRON_RUN_AS_NODE: "1" }, async () => {
		await withSpawnStub({ event: "spawn" }, async (calls) => {
			assert.equal((await ctx.service.openWorkspaceWith(target, application)).ok, true);
			const childEnvironment = calls[0].options.env ?? process.env;
			const directoryKeys = Object.keys(childEnvironment).filter((name) => name.toUpperCase() === "DSH_SESSION_MENU_OPEN_DIRECTORY");
			assert.deepEqual(directoryKeys, ["DSH_SESSION_MENU_OPEN_DIRECTORY"]);
			assert.equal(childEnvironment.DSH_SESSION_MENU_OPEN_DIRECTORY, target);
			assert.equal(childEnvironment.ELECTRON_RUN_AS_NODE, void 0);
			assert.equal(process.env.dsh_session_menu_open_directory, "old");
		});
	}));
});
await check("win32 启动资源管理器只带目录；未知 id 退回编辑器行为", async () => {
	await withOpenTarget(async (target) => {
		const explorer = join(target, "explorer.exe");
		const mystery = join(target, "Mystery.exe");
		const config = { applications: [{ kind: "fileManager", paths: [explorer] }] };
		await withPlatform("win32", async () => {
			const ctx = makeCtx({ root: "/nonexistent" });
			apply(ctx, config);
			await withSpawnStub({ event: "spawn" }, async (calls) => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, explorer), { ok: true, opened: true, error: "" });
				assert.equal(calls.at(-1).command, explorer);
				assert.deepEqual(calls.at(-1).args, [target], "资源管理器只收目录，不带 /select");
				/* 客户端只回传它拿到过的 id，但宿主也不能信：未知 id 按编辑器处理（macOS 唯一的历史行为）。 */
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, mystery), { ok: true, opened: true, error: "" });
				assert.equal(calls.at(-1).command, mystery);
				assert.deepEqual(calls.at(-1).args, [target]);
				assert.equal(calls.at(-1).options.detached, true);
			});
		});
	});
});
await check("win32 启动失败：spawn 的 error 事件 / 同步抛错都报 open-failed", async () => {
	await withOpenTarget(async (target) => {
		const editor = join(target, "Code.exe");
		const config = { applications: [{ kind: "editor", paths: [editor] }] };
		await withPlatform("win32", async () => {
			const ctx = makeCtx({ root: "/nonexistent" });
			apply(ctx, config);
			await withSpawnStub({ event: "error", error: new Error("EPERM: operation not permitted") }, async (calls) => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, editor), {
					ok: false,
					opened: false,
					code: "open-failed",
					error: "EPERM: operation not permitted"
				});
				assert.equal(calls.length, 1);
			});
			await withSpawnStub({ throws: new Error("spawn EACCES") }, async () => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, editor), { ok: false, opened: false, code: "open-failed", error: "spawn EACCES" });
			});
		});
	});
});
await check("win32 启动结果：立即非零退出报 open-failed，退出 0、持续运行和资源管理器交接算成功", async () => {
	await withOpenTarget(async (target) => {
		const editor = join(target, "Trae CN.exe");
		const explorer = join(target, "explorer.exe");
		await withPlatform("win32", async () => {
			const ctx = makeCtx({ root: "/nonexistent" });
			apply(ctx, { applications: [{ kind: "editor", paths: [editor] }] });
			await withSpawnStub({ event: "exit", code: 1 }, async () => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, editor), {
					ok: false,
					opened: false,
					code: "open-failed",
					error: "Trae CN exited with code 1"
				});
			});
			await withSpawnStub({ event: "exit", code: 0 }, async () => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, editor), { ok: true, opened: true, error: "" });
			});
			await withSpawnStub({ event: "spawn", stayAlive: true }, async () => {
				assert.deepEqual(await ctx.service.openWorkspaceWith(target, editor), { ok: true, opened: true, error: "" });
			});

			const explorerCtx = makeCtx({ root: "/nonexistent" });
			apply(explorerCtx, { applications: [{ kind: "fileManager", paths: [explorer] }] });
			await withSpawnStub({ event: "exit", code: 1 }, async () => {
				assert.deepEqual(await explorerCtx.service.openWorkspaceWith(target, explorer), { ok: true, opened: true, error: "" });
			});
		});
	});
});
await check("darwin 启动：仍走 /usr/bin/open -a，不直接 spawn", async () => {
	await withOpenTarget(async (target) => {
		const config = { applications: [{ kind: "editor", paths: ["/Applications/Xcode.app"] }] };
		await withPlatform("darwin", async () => {
			const ctx = makeCtx({ root: "/nonexistent" });
			apply(ctx, config);
			await withSpawnStub({ event: "spawn" }, async (spawnCalls) => {
				await withExecFileStub(() => ({}), async (execCalls) => {
					assert.deepEqual(await ctx.service.openWorkspaceWith(target, "/Applications/Xcode.app"), { ok: true, opened: true, error: "" });
					assert.equal(execCalls.length, 1);
					assert.equal(execCalls[0].command, "/usr/bin/open", "macOS 分支逐字保留 open -a");
					assert.deepEqual(execCalls[0].args, ["-a", "/Applications/Xcode.app", target]);
					assert.equal(spawnCalls.length, 0, "macOS 分支不该直接 spawn");
				});
			});
		});
	});
});

console.log("# 10. revealPath 校验与系统调用（这一节不会真的起 open）");
await check("revealPath：空串 / 相对路径 / 不存在的路径一律拒绝，且不真起 open", async () => {
	const ctx = makeCtx({ root: "/nonexistent" });
	apply(ctx);
	await withExecFileStub(() => ({ error: new Error("execFile blocked by test") }), async (calls) => {
		const rejected = { ok: false, code: "path-unverified", error: "path has no existing absolute host path" };
		assert.deepEqual(await ctx.service.revealPath(""), rejected);
		assert.deepEqual(await ctx.service.revealPath("relative/file.md"), rejected);
		assert.deepEqual(await ctx.service.revealPath("/definitely/not/here.md"), rejected);
		assert.deepEqual(await ctx.service.revealPath(undefined), rejected);
		assert.deepEqual(calls, [], "校验没通过就不该起任何进程（真起 open 会弹 Finder）");
	});
});
await check("win32 reveal：spawn 原样传 /select,<路径>，含空格且逗号/等号转义，退出码 1 也算成功", async () => {
	const outer = await mkdtemp(join(tmpdir(), "dsm-reveal-"));
	const file = join(outer, "a, b=c.md");
	await writeFile(file, "x");
	try {
		const ctx = makeCtx({ root: "/nonexistent" });
		apply(ctx);
		await withPlatform("win32", async () => {
			/* Explorer 把请求交给已经运行的桌面进程后自己以 1 退出，这是成功而不是失败。 */
			await withExecFileStub(() => ({ error: new Error("execFile should not be used") }), async (execCalls) => {
				await withSpawnStub({ event: "exit", code: 1 }, async (spawnCalls) => {
					assert.deepEqual(await ctx.service.revealPath(file), { ok: true });
					assert.equal(execCalls.length, 0, "不能再走 execFile；它会给含空格的 /select 参数整体加引号");
					assert.equal(spawnCalls.length, 1);
					assert.equal(spawnCalls[0].command, "explorer.exe");
					assert.deepEqual(spawnCalls[0].args, [`/select,${file.replaceAll(",", "%2C").replaceAll("=", "%3D")}`], "路径里的 , 与 = 必须转义，否则 Explorer 会截断");
					assert.equal(spawnCalls[0].options.windowsVerbatimArguments, true, "必须原样传递参数，让 Explorer 自己解析含空格的路径");
				});
			});
			await withExecFileStub(() => ({ error: new Error("execFile should not be used") }), async () => {
				await withSpawnStub({ event: "exit", code: 2 }, async (spawnCalls) => {
					assert.deepEqual(await ctx.service.revealPath(file), { ok: false, code: "reveal-failed", error: "explorer exited with code 2" });
					assert.equal(spawnCalls.length, 1);
				});
			});
		});
	} finally {
		await rm(outer, { recursive: true, force: true });
	}
});
await check("win32 reveal：隔离 Explorer 子进程的 Electron 模式，保留其他变量与宿主环境", async () => {
	await withOpenTarget(async (target) => {
		const ctx = makeCtx({ root: "/nonexistent" });
		apply(ctx);
		await withPlatform("win32", () => withEnv({ ELECTRON_RUN_AS_NODE: void 0 }, async () => {
			for (const key of ["ELECTRON_RUN_AS_NODE", "electron_run_as_node"]) {
				await withEnv({ [key]: "1", DSM_TEST_REVEAL_ENV: "kept" }, async () => {
					await withSpawnStub({ event: "exit", code: 1 }, async (calls) => {
						assert.deepEqual(await ctx.service.revealPath(target), { ok: true });
						const env = calls[0].options.env ?? process.env;
						assert.equal(Object.keys(env).some(name => name.toUpperCase() === "ELECTRON_RUN_AS_NODE"), false);
						assert.equal(env.DSM_TEST_REVEAL_ENV, "kept");
						assert.equal(process.env[key], "1");
						assert.equal(process.env.DSM_TEST_REVEAL_ENV, "kept");
					});
				});
			}
		}));
	});
});
await check("darwin reveal：仍是 open -R，路径原样传给 Finder", async () => {
	const outer = await mkdtemp(join(tmpdir(), "dsm-reveal-"));
	const file = join(outer, "session.md");
	await writeFile(file, "x");
	try {
		const ctx = makeCtx({ root: "/nonexistent" });
		apply(ctx);
		await withPlatform("darwin", async () => {
			await withExecFileStub(() => ({}), async (calls) => {
				assert.deepEqual(await ctx.service.revealPath(file), { ok: true });
				assert.equal(calls[0].command, "/usr/bin/open");
				assert.deepEqual(calls[0].args, ["-R", file]);
			});
		});
	} finally {
		await rm(outer, { recursive: true, force: true });
	}
});

console.log("# 11. 批量删除的语料缓存（债 6：listSessions 在批量路径上每会话全量读一次）");
/**
 * 数一数语料被读了几次。
 * @returns 带 reads 计数器的对象。
 */
function countCorpusReads(ctx) {
	const state = { reads: 0 };
	const original = ctx.sessionQuery.listSessions.bind(ctx.sessionQuery);
	ctx.sessionQuery.listSessions = async () => {
		state.reads += 1;
		return await original();
	};
	return state;
}
await check("整批删除只读一次语料（不再每个会话全量读一遍）", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const ids = ["c-1", "c-2", "c-3", "c-4"];
	for (const id of ids) await makeSessionDir(root, id);
	const ctx = makeCtx({ root, records: ids.map((id) => ({ header: { id, cwd: CWD } })) });
	const state = countCorpusReads(ctx);
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSessions(ids), { ok: true, deleted: 4, failed: 0, removedIds: ids, error: "" });
	assert.equal(state.reads, 1, "一个批次只该读一次语料");
	await rm(root, { recursive: true, force: true });
});
await check("删掉之后缓存失效：下一次删除重新读语料，不吃过期数据", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	await makeSessionDir(root, "d-1");
	const ctx = makeCtx({ root, records: [] });
	let records = [{ header: { id: "d-1", cwd: CWD } }];
	let reads = 0;
	/* 每次返回新数组，跟真实现一样：缓存必须靠失效而不是靠数组被就地改写来保持正确 */
	ctx.sessionQuery.listSessions = async () => {
		reads += 1;
		return records.slice();
	};
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("d-1"), { ok: true, removed: true, error: "" });
	const afterDelete = reads;
	/* 别处把会话删了：语料变了就必须重新读，否则会拿旧缓存当「它还活着」并报一次假的删除成功 */
	records = [];
	assert.deepEqual(await ctx.service.deleteSession("d-1"), { ok: true, removed: false, error: "" });
	assert.ok(reads > afterDelete, "删除后缓存必须失效");
	await rm(root, { recursive: true, force: true });
});
await check("语料超过上限就不缓存（有界），不会把超大语料常驻内存", async () => {
	const root = await mkdtemp(join(tmpdir(), "dsm-"));
	const oversized = Array.from({ length: 1001 }, (_value, index) => ({ header: { id: `big-${index}`, cwd: CWD } }));
	const ctx = makeCtx({ root, records: oversized });
	const state = countCorpusReads(ctx);
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSessions(["ghost-a", "ghost-b"]), { ok: true, deleted: 0, failed: 0, error: "" });
	assert.equal(state.reads, 2, "超长语料不该进缓存（上限生效）");
	await rm(root, { recursive: true, force: true });
});

console.log("# 12. 重新链接：搬到新文件夹、改写 header、刷索引、挂账");

/**
 * 造一个「未分组」的冷会话：日志在旧段落目录下，header 的 cwd 指向已经不存在的旧文件夹。
 *
 * @param home - 临时 DSH 主目录（日志根是 `<home>/sessions`）。
 * @param id - 会话 id。
 * @param options - `{ zstd }` 决定日志是纯 jsonl 还是 zstd 帧序列。
 */
async function makeStrandedSession(home, id, options = {}) {
	const root = join(home, "sessions");
	const previousCwd = join(home, "old-project");
	const directory = join(root, "old-segment", id);
	await mkdir(directory, { recursive: true });
	const header = { type: "session", version: 4, id, createdAt: 1, cwd: previousCwd, isSeeded: false };
	const headerLine = `${JSON.stringify(header)}\n`;
	const tailLine = `${JSON.stringify({ type: "message", text: "kept" })}\n`;
	let bytes;
	if (options.zstd === true) {
		bytes = Buffer.concat([zstdCompress(headerLine), zstdCompress(tailLine)]);
	} else {
		bytes = Buffer.from(`${headerLine}${tailLine}`, "utf8");
	}
	const name = options.zstd === true ? "session.v4.jsonl.zstd" : "session.v4.jsonl";
	await writeFile(join(directory, name), bytes);
	return { root, directory, header, name, bytes, tailLine, previousCwd };
}

/** zstd 帧（带校验和），与 jsonl 后端的写入参数一致。 */
function zstdCompress(text) {
	return zstdCompressSync(Buffer.from(text, "utf8"), { params: { [zstdConstants.ZSTD_c_checksumFlag]: 1 } });
}

/** 只按 cwd 分段落目录的 locate 替身：旧 cwd → old-segment，新 cwd → new-segment。 */
function relinkLocate(root, target, name = "session.v4.jsonl") {
	return (meta) => ({ kind: "jsonl", path: join(root, meta.cwd === target ? "new-segment" : "old-segment", meta.id, name) });
}

await check("纯 jsonl：目录搬到目标段落，header 的 cwd 改写，正文尾部保持原样", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	const id = "relink-plain";
	const target = await makeDirectory(home, "new-project");
	const made = await makeStrandedSession(home, id);
	const ctx = makeCtx({ root: made.root, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name) });
	apply(ctx);
	const result = await ctx.service.relinkSessions([id], target);
	assert.deepEqual({ ok: result.ok, linked: result.linked, skipped: result.skipped, failed: result.failed }, { ok: true, linked: 1, skipped: 0, failed: 0 });
	const moved = join(made.root, "new-segment", id, made.name);
	assert.equal(await exists(moved), true, "日志应搬到与 cwd 对应的段落目录");
	assert.equal(await exists(made.directory), false, "旧段落目录不该留下");
	const text = await readFile(moved, "utf8");
	const [first, second] = text.split("\n");
	assert.equal(JSON.parse(first).cwd, target, "header 的 cwd 必须指向新文件夹");
	assert.equal(JSON.parse(first).id, id, "改写 header 不能动 id");
	assert.equal(`${second}\n`, made.tailLine, "header 之后的事件必须逐字保留");
	await rm(home, { recursive: true, force: true });
});
await check("zstd：只重写头帧，其余帧字节完全不变", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	try {
		const id = "relink-zstd";
		const target = await makeDirectory(home, "new-project");
		const made = await makeStrandedSession(home, id, { zstd: true });
		const ctx = makeCtx({ root: made.root, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name) });
		apply(ctx);
		const result = await ctx.service.relinkSessions([id], target);
		assert.equal(result.ok, true);
		assert.equal(result.linked, 1);
		const moved = join(made.root, "new-segment", id, made.name);
		const bytes = await readFile(moved);
		const tailFrame = zstdCompress(made.tailLine);
		const headerEnd = bytes.length - tailFrame.length;
		assert.ok(headerEnd > 0);
		assert.deepEqual(bytes.subarray(headerEnd), tailFrame, "头帧之后必须逐字节保留");
		// Some Node builds decompress all concatenated frames; parse only the verified first frame.
		const header = JSON.parse(zstdDecompressSync(bytes.subarray(0, headerEnd)).toString("utf8"));
		assert.equal(header.cwd, target);
		assert.equal(header.id, id);
		const backup = JSON.parse(await readFile(`${moved}.cwd-backup.json`, "utf8"));
		assert.equal(backup.previousCwd, made.previousCwd, "备份要记下改之前的 cwd");
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});
await check("索引只刷新改过的那几条，并调用 attachSession 挂到目标工作区", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	const id = "relink-index";
	const target = await makeDirectory(home, "new-project");
	const made = await makeStrandedSession(home, id);
	const ctx = makeCtx({ root: made.root, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name) });
	apply(ctx);
	await ctx.service.relinkSessions([id], target);
	assert.deepEqual(ctx.created, [target], "目标文件夹要按地址注册一次");
	assert.equal(ctx.indexed.length, 1, "只刷新被改写的会话头");
	assert.equal(ctx.indexed[0].cwd, target);
	assert.deepEqual(ctx.attached, [id], "改写成功之后才挂账");
	await rm(home, { recursive: true, force: true });
});
await check("运行中的会话直接跳过：不读日志、不改文件、不算失败", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	const id = "relink-live";
	const target = await makeDirectory(home, "new-project");
	const made = await makeStrandedSession(home, id);
	const ctx = makeCtx({ root: made.root, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name), liveId: id, live: { header: made.header } });
	apply(ctx);
	const result = await ctx.service.relinkSessions([id], target);
	assert.deepEqual({ ok: result.ok, linked: result.linked, skipped: result.skipped, failed: result.failed }, { ok: true, linked: 0, skipped: 1, failed: 0 });
	assert.deepEqual(result.details, [{ sessionId: id, reason: "running" }]);
	assert.equal(await exists(made.directory), true, "跳过时原目录必须原地不动");
	assert.deepEqual(ctx.attached, [], "跳过时不挂账");
	await rm(home, { recursive: true, force: true });
});
await check("目标段落里已经有同名会话目录：拒绝搬迁，原日志与旧目录都保持原样", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	const id = "relink-clash";
	const target = await makeDirectory(home, "new-project");
	const made = await makeStrandedSession(home, id);
	await mkdir(join(made.root, "new-segment", id), { recursive: true });
	const ctx = makeCtx({ root: made.root, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name) });
	apply(ctx);
	const result = await ctx.service.relinkSessions([id], target);
	assert.equal(result.ok, false);
	assert.equal(result.failed, 1);
	assert.equal(result.details[0].reason, "rewrite-failed");
	assert.match(result.details[0].message, /already exists/, "失败原因要写清目标已存在");
	assert.equal(await exists(join(made.directory, made.name)), true, "原来那条日志不能被删掉");
	assert.equal(await exists(join(made.root, "new-segment", id, made.name)), false);
	await rm(home, { recursive: true, force: true });
});
await check("投影缓存里的 cwd 跟着改写：冷启动还能显示原标题", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	const id = "relink-cache";
	const target = await makeDirectory(home, "new-project");
	const made = await makeStrandedSession(home, id);
	const cacheFile = join(home, "storages", "session_projcache", "sessions", `${id}.json`);
	await mkdir(dirname(cacheFile), { recursive: true });
	await writeFile(cacheFile, JSON.stringify({ version: 7, record: { identity: { formatVersion: 4, createdAt: 1, cwd: made.previousCwd, isSeeded: false, inheritedEventCount: 0 }, rows: { title: { val: "旧标题" } } } }));
	const ctx = makeCtx({ root: made.root, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name) });
	apply(ctx);
	await ctx.service.relinkSessions([id], target);
	const cached = JSON.parse(await readFile(cacheFile, "utf8"));
	assert.equal(cached.record.identity.cwd, target, "缓存 identity 的 cwd 必须一起改");
	assert.deepEqual(cached.record.rows, { title: { val: "旧标题" } }, "缓存里的行数据不能丢");
	await rm(home, { recursive: true, force: true });
});

await check("台账里已经登记的会话也要修复：路径索引失效时不能直接跳过", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	const id = "relink-accounted";
	const target = await makeDirectory(home, "new-project");
	const made = await makeStrandedSession(home, id);
	/* 台账仍把这条会话登记在某个工作区里（文件夹改名后的典型残局），但它的 cwd 已经解析不到那个工作区。 */
	const ctx = makeCtx({
		root: made.root,
		records: [{ header: made.header }],
		locate: relinkLocate(made.root, target, made.name),
		workspaces: [{ id: "ws-old", record: { path: made.previousCwd, title: "old", sessionIds: [id] } }]
	});
	apply(ctx);
	const result = await ctx.service.relinkSessions([id], target);
	assert.equal(result.ok, true);
	assert.equal(result.linked, 1, "已登记但索引失效的会话必须被修复，而不是计入 skipped");
	assert.equal(result.skipped, 0);
	assert.deepEqual(ctx.attached, [id], "修复后要重新挂到目标工作区");
	assert.equal(ctx.indexed.length, 1);
	assert.equal(ctx.indexed[0].cwd, target);
	const moved = join(made.root, "new-segment", id, made.name);
	const bytes = await readFile(moved);
	const header = JSON.parse(bytes.subarray(0, bytes.indexOf(0x0a)).toString("utf8"));
	assert.equal(header.cwd, target);
	assert.equal(await exists(join(made.directory, made.name)), false, "旧目录里的日志必须搬走");
	await rm(home, { recursive: true, force: true });
});

/** A storage-domain stand-in exposing one synchronous-read table, like the legacy project-folder domain. */
function makeLegacyTable(initial = {}) {
	const rows = new Map(Object.entries(initial));
	return {
		rows,
		get: (id) => rows.get(id),
		put: async (id, value) => {
			rows.set(id, value);
		},
		delete: async (id) => {
			rows.delete(id);
		}
	};
}

/** A domain opener whose returned table is the given legacy table. */
function legacyStorageDomain(table) {
	return {
		open: async () => ({
			table: () => table,
			close: async () => {}
		})
	};
}

/** The 0.4 environment store with one workspace environment. */
function makeEnvironmentStore(initialPaths) {
	const environment = {
		environmentId: "env-1",
		resources: initialPaths.map((path) => ({ kind: "dir", path })),
		createdAt: "t0",
		updatedAt: "t0"
	};
	const calls = { resources: [] };
	return {
		environment,
		calls,
		store: {
			get: (id) => (id === environment.environmentId ? environment : void 0),
			mainDirectory: (id) => {
				if (id !== environment.environmentId || environment.resources.length === 0) throw new Error("no main directory");
				return environment.resources[0].path;
			},
			setResources: async (id, resources) => {
				if (id !== environment.environmentId) throw new Error("unknown environment");
				calls.resources.push(resources.map((resource) => ({ ...resource })));
				environment.resources = resources.map((resource) => ({ ...resource }));
				return environment;
			}
		}
	};
}

/** A 0.4 project-edit invocation carried by `ctx.invocation`. */
function ownerInvocation() {
	return { peer: { principal: { kind: "owner" } }, signal: new AbortController().signal };
}

console.log("# 13. DSH 0.4：项目编辑走 environment，旧额外文件夹启动时迁移");
await check("旧 project table 的额外文件夹启动时并入 environment，并从旧表删除", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-env-"));
	const primary = await realpath(await makeDirectory(home, "primary"));
	const extra = await realpath(await makeDirectory(home, "extra"));
	const table = makeLegacyTable({ "ws-1": [extra] });
	const env = makeEnvironmentStore([primary]);
	const workspace = { id: "ws-1", title: "Alpha", defaultEnvironmentId: "env-1", sessionIds: [] };
	const ctx = makeCtx({
		root: home,
		workspace,
		environments: env.store,
		storageDomain: legacyStorageDomain(table),
		effects: true
	});
	apply(ctx);
	await ctx.service.projectAccess.migration;
	assert.deepEqual(env.environment.resources.map((resource) => resource.path), [primary, extra]);
	assert.equal(table.rows.has("ws-1"), false, "迁移成功后旧行必须删除");
	for (const dispose of ctx.disposers) await dispose();
	await rm(home, { recursive: true, force: true });
});

await check("旧目录迁移只附加仍指向原位置的物理目录，保留离线项待下次启动", async () => {
	const home = await realpath(await mkdtemp(join(tmpdir(), "dsm-env-")));
	try {
		const primary = await makeDirectory(home, "primary");
		const extra = await makeDirectory(home, "extra");
		const offline = join(home, "offline");
		const other = await makeDirectory(home, "other");
		const redirect = join(home, "redirected-parent");
		const otherChild = await makeDirectory(other, "directory");
		await symlink(other, redirect, IS_WINDOWS ? "junction" : "dir");
		const redirected = join(redirect, "directory");
		const table = makeLegacyTable({ "ws-1": [extra, offline, redirected] });
		const env = makeEnvironmentStore([primary]);
		const workspace = { id: "ws-1", title: "Alpha", defaultEnvironmentId: "env-1", sessionIds: [] };
		const makeHost = () => {
			const ctx = makeCtx({ root: home, workspace, environments: env.store, storageDomain: legacyStorageDomain(table), effects: true });
			apply(ctx);
			ctx.invocation = ownerInvocation();
			return ctx;
		};
		const ctx = makeHost();
		await ctx.service.projectAccess.migration;
		const resourcePaths = () => env.environment.resources.map(resource => resource.path);
		assert.deepEqual(resourcePaths(), [primary, extra]);
		assert.ok(!resourcePaths().includes(otherChild));
		assert.deepEqual(table.get("ws-1"), [offline, redirected]);
		assert.equal((await ctx.service.saveProjectEdit("ws-1", {
			name: "Alpha", primary, paths: [], baselinePaths: [extra], tickets: [], remove: false
		})).ok, true);
		assert.deepEqual(table.get("ws-1"), [offline, redirected]);
		for (const dispose of ctx.disposers) await dispose();

		await mkdir(offline);
		const next = makeHost();
		await next.service.projectAccess.migration;
		assert.deepEqual(resourcePaths(), [primary, offline]);
		assert.deepEqual(table.get("ws-1"), [redirected]);
		for (const dispose of next.disposers) await dispose();
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

await check("项目目录请求等待启动迁移，保存不使用迁移前的授权快照", async () => {
	const home = await realpath(await mkdtemp(join(tmpdir(), "dsm-env-")));
	try {
		const primary = await makeDirectory(home, "primary");
		const extra = await makeDirectory(home, "extra");
		const table = makeLegacyTable({ "ws-1": [extra] });
		const env = makeEnvironmentStore([primary]);
		const workspace = { id: "ws-1", title: "Alpha", defaultEnvironmentId: "env-1", sessionIds: [] };
		const original = env.store.setResources;
		const entered = Promise.withResolvers();
		const release = Promise.withResolvers();
		env.store.setResources = async (...args) => {
			entered.resolve();
			await release.promise;
			return original(...args);
		};
		const ctx = makeCtx({ root: home, workspace, environments: env.store, storageDomain: legacyStorageDomain(table), effects: true });
		apply(ctx);
		ctx.invocation = ownerInvocation();
		await entered.promise;
		let settled = false;
		const listing = ctx.service.projectDirectoryAccess("ws-1").then(result => { settled = true; return result; });
		const save = ctx.service.saveProjectEdit("ws-1", {
			name: "Alpha", primary, paths: [], baselinePaths: [], tickets: [], remove: false
		});
		await new Promise(resolve => setImmediate(resolve));
		const settledDuringMigration = settled;
		release.resolve();
		assert.equal(settledDuringMigration, false);
		assert.deepEqual((await listing).paths, [extra]);
		assert.equal((await save).code, "conflict");
		for (const dispose of ctx.disposers) await dispose();
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

await check("旧目录迁移写入前重读 environment，不覆盖验证期间的外部资源变更", async () => {
	const home = await realpath(await mkdtemp(join(tmpdir(), "dsm-env-")));
	try {
		const oldPrimary = await makeDirectory(home, "old-primary");
		const newPrimary = await makeDirectory(home, "new-primary");
		const extra = await makeDirectory(home, "extra");
		const table = makeLegacyTable({ "ws-1": [extra] });
		const env = makeEnvironmentStore([oldPrimary]);
		const getRow = table.get;
		table.get = id => {
			const row = getRow(id);
			queueMicrotask(() => { env.environment.resources = [{ kind: "dir", path: newPrimary }]; });
			return row;
		};
		const workspace = { id: "ws-1", title: "Alpha", defaultEnvironmentId: "env-1", sessionIds: [] };
		const ctx = makeCtx({ root: home, workspace, environments: env.store, storageDomain: legacyStorageDomain(table), effects: true });
		apply(ctx);
		await ctx.service.projectAccess.migration;
		assert.deepEqual(env.environment.resources.map(resource => resource.path), [newPrimary, extra]);
		for (const dispose of ctx.disposers) await dispose();
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

await check("0.4 项目编辑：list 返回额外文件夹，改名与换主目录都写 environment", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-env-"));
	const primary = await realpath(await makeDirectory(home, "primary"));
	const extra = await realpath(await makeDirectory(home, "extra"));
	const env = makeEnvironmentStore([primary, extra]);
	const workspace = {
		id: "ws-1",
		title: "Alpha",
		defaultEnvironmentId: "env-1",
		sessionIds: [],
		setTitle: async (title) => {
			workspace.title = title;
		}
	};
	const ctx = makeCtx({ root: home, workspace, environments: env.store });
	apply(ctx);
	ctx.invocation = ownerInvocation();

	assert.deepEqual(await ctx.service.projectDirectoryAccess("ws-1"), { ok: true, paths: [extra], canAdd: false });
	const renamed = await ctx.service.saveProjectEdit("ws-1", {
		name: "Beta",
		primary,
		paths: [extra],
		baselinePaths: [extra],
		tickets: [],
		remove: false
	});
	assert.deepEqual(renamed, { ok: true, workspaceId: "ws-1", paths: [extra], canAdd: false, removed: false });
	assert.equal(workspace.title, "Beta");
	assert.equal(env.calls.resources.length, 0, "只改名不该重写 folder resources");

	const reordered = await ctx.service.saveProjectEdit("ws-1", {
		name: "Beta",
		primary: extra,
		paths: [primary],
		baselinePaths: [extra],
		tickets: [],
		remove: false
	});
	assert.deepEqual(reordered, { ok: true, workspaceId: "ws-1", paths: [primary], canAdd: false, removed: false });
	assert.deepEqual(env.calls.resources.at(-1), [
		{ kind: "dir", path: extra },
		{ kind: "dir", path: primary }
	]);
	assert.equal(env.environment.resources[0].path, extra, "environment 的第一项就是新的主目录");
	await rm(home, { recursive: true, force: true });
});

await check("0.4 项目编辑：未授权的文件夹被拒绝；移除项目只删登记", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-env-"));
	const primary = await realpath(await makeDirectory(home, "primary"));
	const extra = await realpath(await makeDirectory(home, "extra"));
	const other = await realpath(await makeDirectory(home, "other"));
	const env = makeEnvironmentStore([primary, extra]);
	const workspace = { id: "ws-1", title: "Alpha", defaultEnvironmentId: "env-1", sessionIds: [] };
	const ctx = makeCtx({ root: home, workspace, environments: env.store });
	apply(ctx);
	ctx.invocation = ownerInvocation();

	const rejected = await ctx.service.saveProjectEdit("ws-1", {
		name: "Alpha",
		primary,
		paths: [extra, other],
		baselinePaths: [extra],
		tickets: [],
		remove: false
	});
	assert.equal(rejected.ok, false);
	assert.equal(rejected.code, "path-not-authorized");
	assert.equal(env.calls.resources.length, 0);

	const removed = await ctx.service.saveProjectEdit("ws-1", {
		name: "Alpha",
		primary,
		paths: [extra],
		baselinePaths: [extra],
		tickets: [],
		remove: true
	});
	assert.deepEqual(removed, { ok: true, workspaceId: null, paths: [], canAdd: false, removed: true });
	assert.deepEqual(ctx.deletedWorkspaces, ["ws-1"]);
	await rm(home, { recursive: true, force: true });
});

await check("旧内核回退：没有 environments 时仍走 project table 与 workspace.path", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-env-legacy-"));
	const primary = await realpath(await makeDirectory(home, "primary"));
	const extra = await realpath(await makeDirectory(home, "extra"));
	const table = makeLegacyTable({ "ws-1": [extra] });
	const workspace = {
		id: "ws-1",
		title: "Alpha",
		path: primary,
		sessionIds: [],
		setTitle: async (title) => {
			workspace.title = title;
		}
	};
	const ctx = makeCtx({
		root: home,
		workspace,
		storageDomain: legacyStorageDomain(table),
		effects: true
	});
	ctx.services.workingDirectory = { host: () => void 0 };
	ctx.services.sandboxPolicy = { registerWritableRoot: () => () => {} };
	apply(ctx);
	ctx.invocation = ownerInvocation();

	assert.deepEqual(await ctx.service.projectDirectoryAccess("ws-1"), { ok: true, paths: [extra], canAdd: false });
	const renamed = await ctx.service.saveProjectEdit("ws-1", {
		name: "Beta",
		primary,
		paths: [extra],
		baselinePaths: [extra],
		tickets: [],
		remove: false
	});
	assert.deepEqual(renamed, { ok: true, workspaceId: "ws-1", paths: [extra], canAdd: false, removed: false });
	assert.equal(workspace.title, "Beta");
	assert.deepEqual(table.rows.get("ws-1"), [extra], "旧内核仍把额外文件夹保存在插件自己的表里");
	for (const dispose of ctx.disposers) await dispose();
	await rm(home, { recursive: true, force: true });
});

await check("0.4 创建项目：选中的文件夹需要 ticket，创建后写入 environment", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-create-"));
	const primary = await realpath(await makeDirectory(home, "primary"));
	const extra = await realpath(await makeDirectory(home, "extra"));
	const env = makeEnvironmentStore([primary]);
	const workspace = { id: "ws-new", title: "New", defaultEnvironmentId: "env-1", sessionIds: [] };
	let picked = primary;
	const ctx = makeCtx({
		root: home,
		environments: env.store,
		create: async (_, title) => Object.assign(workspace, { title, setTitle: async name => { workspace.title = name; } }),
		workspaces: [],
		directoryPicker: { capability: () => ({ kind: "native", pick: async () => picked }) }
	});
	apply(ctx);
	ctx.invocation = ownerInvocation();

	assert.deepEqual(await ctx.service.projectCreateAccess(), { ok: true, canAdd: true });
	const first = await ctx.service.pickProjectCreateDirectory();
	assert.equal(first.ok, true);
	assert.equal(first.path, primary);
	picked = extra;
	const second = await ctx.service.pickProjectCreateDirectory();
	assert.equal(second.ok, true);
	assert.equal(second.path, extra);

	const created = await ctx.service.createProject("New Project", {
		primary,
		paths: [extra],
		tickets: [first.ticket, second.ticket]
	});
	assert.deepEqual(created, { ok: true, workspaceId: "ws-new" });
	assert.equal(workspace.title, "New Project");
	assert.deepEqual(ctx.created, [primary]);
	assert.deepEqual(env.calls.resources.at(-1), [
		{ kind: "dir", path: primary },
		{ kind: "dir", path: extra }
	]);
	await rm(home, { recursive: true, force: true });
});

await check("0.4 创建项目：没有 ticket 或主目录已被占用时拒绝，不调用 create", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-create-"));
	const primary = await realpath(await makeDirectory(home, "primary"));
	const env = makeEnvironmentStore([primary]);
	const existing = { id: "ws-old", title: "Existing", defaultEnvironmentId: "env-1", sessionIds: [] };
	const ctx = makeCtx({
		root: home,
		environments: env.store,
		workspaces: [existing],
		directoryPicker: { capability: () => ({ kind: "native", pick: async () => primary }) }
	});
	apply(ctx);
	ctx.invocation = ownerInvocation();
	const picked = await ctx.service.pickProjectCreateDirectory();
	const unauthorized = await ctx.service.createProject("Copy", {
		primary,
		paths: [],
		tickets: []
	});
	assert.equal(unauthorized.ok, false);
	assert.equal(unauthorized.code, "path-not-authorized");
	const occupied = await ctx.service.createProject("Copy", {
		primary,
		paths: [],
		tickets: [picked.ticket]
	});
	assert.equal(occupied.ok, false);
	assert.equal(occupied.code, "conflict");
	assert.deepEqual(ctx.created, []);
	await rm(home, { recursive: true, force: true });
});

await check("0.4 创建项目：仅回滚自己创建的空项目，不修改并发注册返回的项目", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-create-"));
	try {
		const primary = await realpath(await makeDirectory(home, "primary"));
		const extra = await realpath(await makeDirectory(home, "extra"));
		for (const reused of [false, true]) {
			const env = makeEnvironmentStore([primary]);
			const workspace = { id: "ws-new", title: "Concurrent project", defaultEnvironmentId: "env-1", sessionIds: [] };
			let writeAttempts = 0;
			env.store.setResources = async () => { writeAttempts += 1; throw new Error("disk write failed"); };
			let picked = primary;
			const ctx = makeCtx({
				root: home, environments: env.store, workspaces: [], workspace,
				create: async (_, marker) => {
					if (!reused) workspace.title = marker;
					return workspace;
				},
				directoryPicker: { capability: () => ({ kind: "native", pick: async () => picked }) }
			});
			apply(ctx);
			ctx.invocation = ownerInvocation();
			const first = await ctx.service.pickProjectCreateDirectory();
			picked = extra;
			const second = await ctx.service.pickProjectCreateDirectory();
			const result = await ctx.service.createProject("Requested name", { primary, paths: [extra], tickets: [first.ticket, second.ticket] });
			assert.equal(result.ok, false);
			assert.equal(result.code, reused ? "conflict" : "operation-failed");
			assert.equal(writeAttempts, reused ? 0 : 1);
			assert.deepEqual(ctx.deletedWorkspaces, reused ? [] : ["ws-new"]);
		}
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

console.log("# 14. DSH 0.4：原生删除与重链");
await check("原生删除：一次 registry.deleteSession 删掉子树，并通知所有被删会话", async () => {
	const ctx = makeCtx({ root: "/nonexistent", nativeDelete: async () => ["p1", "c1"] });
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSession("p1"), { ok: true, removed: true, error: "" });
	assert.deepEqual(ctx.nativeDeleted, ["p1"]);
	assert.deepEqual(ctx.events.map((event) => event.args[0]), ["p1", "c1"]);
});

await check("原生删除：未知会话保持幂等，后端不支持删除时如实失败", async () => {
	const unknown = makeCtx({
		root: "/nonexistent",
		nativeDelete: async () => {
			const error = new Error("gone");
			error.name = "WorkspaceUnknownSessionError";
			throw error;
		}
	});
	apply(unknown);
	assert.deepEqual(await unknown.service.deleteSession("ghost"), { ok: true, removed: false, error: "" });

	const unsupported = makeCtx({
		root: "/nonexistent",
		nativeDelete: async () => {
			throw Object.assign(new Error("the session persistence backend does not support deletion"), { name: "WorkspaceSessionDeleteUnsupportedError" });
		}
	});
	apply(unsupported);
	const outcome = await unsupported.service.deleteSession("locked");
	assert.equal(outcome.ok, false);
	assert.equal(outcome.removed, false);
	assert.equal(outcome.code, "delete-unsupported");
	assert.match(outcome.error, /does not support deletion/);
});

function nativeReleaseFixture(ids, { unverified, owner } = {}) {
	const effect = Symbol.for("cordis.effect");
	const log = [];
	const agents = new Map();
	const fiber = { _disposables: [] };
	const ownerFiber = { _disposables: [] };
	let stop;
	const ctx = makeCtx({ nativeDelete: async id => {
		const members = id === ids[0] ? ids : [id];
		await stop({ sessionIds: ["unrelated"] });
		await stop({ sessionIds: members });
		log.push("reserve");
		if (members.some(member => agents.has(member))) throw Object.assign(new Error("writer held"), { name: "SessionAlreadyOwnedError" });
		return members;
	} });
	ctx.on = (event, handler) => { if (event === "workspace/session-stop") stop = handler; };
	ctx.services.agents = agents;
	ctx.services.agentLoop = { runtime: { ctx: { fiber } } };
	ctx.services.sessionController = { agents: { ctx: { fiber: ownerFiber } } };
	for (const id of [...ids, "unrelated"]) {
		const rawDispose = () => assert.fail("Raw scope disposal does not close the writer");
		rawDispose[effect] = { label: "ctx.plugin()" };
		agents.set(id, { id, scope: { rawDispose, ctx: { fiber: { parent: { fiber } } } } });
		const close = async () => { await Promise.resolve(); log.push(`close:${id}`); agents.delete(id); };
		close[effect] = { label: `agentLoop.scope(${id})`, children: [id === unverified ? { label: "ctx.plugin()" } : rawDispose[effect]] };
		fiber._disposables.push(close);
		if (id === owner) {
			const closeOwner = async () => { log.push(`owner:${id}`); await close(); };
			closeOwner[effect] = { label: `agentLoop.lifecycle(${id})` };
			ownerFiber._disposables.push(closeOwner);
		}
	}
	apply(ctx);
	return { ctx, log, agents, stop: sessionIds => stop({ sessionIds }) };
}

await check("原生删除等待目标和后代关闭，独立归档及无关会话不触发关闭", async () => {
	const { ctx, log, agents, stop } = nativeReleaseFixture(["root", "child"], { owner: "root" });
	await stop(["root", "child"]);
	assert.deepEqual(log, []);
	assert.equal((await ctx.service.deleteSession("root")).removed, true);
	assert.deepEqual(log, ["close:child", "owner:root", "close:root", "reserve"]);
	assert.equal(agents.has("unrelated"), true);
});

await check("原生批量删除同样关闭句柄；不能核验的回调不执行，保留写锁拒绝", async () => {
	const { ctx, log, agents } = nativeReleaseFixture(["root", "child"], { unverified: "child" });
	assert.equal((await ctx.service.deleteSession("root")).code, "delete-busy");
	assert.equal(agents.has("child"), true);
	assert.equal(ctx.events.length, 0);
	assert.equal((await ctx.service.deleteSessions(["unrelated"])).deleted, 1);
	assert.deepEqual(log, ["close:root", "reserve", "close:unrelated", "reserve"]);
});

await check("原生删除停止超时与后端失败使用不同提示", async () => {
	const ctx = makeCtx({ nativeDelete: async id => {
		throw Object.assign(new Error("native failure"), { name: id === "slow" ? "WorkspaceSessionReleaseTimeoutError" : "WorkspaceSessionDeleteFailedError" });
	} });
	apply(ctx);
	assert.equal((await ctx.service.deleteSession("slow")).code, "delete-stop-timeout");
	assert.equal((await ctx.service.deleteSession("failed")).code, "delete-native-failed");
	assert.equal(ctx.events.length, 0);
});

await check("原生批量删除：父会话先删，子会话不重复调用", async () => {
	const called = [];
	let parentDeleted = false;
	const ctx = makeCtx({
		root: "/nonexistent",
		records: [
			{ header: { id: "p1", cwd: CWD } },
			{ header: { id: "c1", cwd: CWD, parentSession: "p1" } }
		],
		nativeDelete: async (id) => {
			if (id === "c1" && !parentDeleted) {
				const error = new Error("a subagent session is deleted only with its parent");
				error.name = "WorkspaceSessionDeleteOriginError";
				throw error;
			}
			called.push(id);
			if (id === "p1") {
				parentDeleted = true;
				return ["p1", "c1"];
			}
			return [id];
		}
	});
	apply(ctx);
	assert.deepEqual(await ctx.service.deleteSessions(["c1", "p1"]), { ok: true, deleted: 1, failed: 0, removedIds: ["p1", "c1"], error: "" });
	assert.deepEqual(called, ["p1"]);
	assert.deepEqual(ctx.events.map((event) => event.args[0]), ["p1", "c1"]);
});

await check("原生批量部分失败只报告已确认删除的会话，已经不存在的不计入", async () => {
	const ctx = makeCtx({ root: "/nonexistent", nativeDelete: async id => {
		if (id === "locked") throw Object.assign(new Error("writer held"), { name: "SessionAlreadyOwnedError" });
		if (id === "missing") throw Object.assign(new Error("already gone"), { name: "WorkspaceUnknownSessionError" });
		if (id === "unconfirmed") return [];
		return [id, `${id}-child`];
	} });
	apply(ctx);
	const outcome = await ctx.service.deleteSessions(["locked", "deleted", "missing", "unconfirmed"]);
	assert.deepEqual(outcome, { ok: false, deleted: 1, failed: 2, removedIds: ["deleted", "deleted-child"], code: "batch-failed", error: "2 session(s) could not be deleted" });
	assert.deepEqual(ctx.events.map(event => event.args[0]), ["deleted", "deleted-child"]);
});

await check("原生重链：只 attachSession，不改写日志、不刷新头索引", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink04-"));
	const target = await makeDirectory(home, "new-project");
	const env = makeEnvironmentStore([target]);
	const attached = [];
	const entity = {
		attachSession: async (id) => {
			if (id === "bad") throw new Error("session not found");
			attached.push(id);
		}
	};
	const ctx = makeCtx({
		root: join(home, "sessions"),
		environments: env.store,
		entity,
		liveId: "live-1",
		live: { header: { id: "live-1", cwd: target } }
	});
	ctx.services.agents = { get: id => id === "live-1" ? { status: "running" } : undefined };
	apply(ctx);
	const result = await ctx.service.relinkSessions(["cold-1", "live-1", "bad"], target);
	assert.deepEqual(attached, ["cold-1"]);
	assert.deepEqual({ ok: result.ok, linked: result.linked, skipped: result.skipped, failed: result.failed }, {
		ok: false,
		linked: 1,
		skipped: 1,
		failed: 1
	});
	assert.deepEqual(result.details.map((entry) => entry.reason).sort(), ["attach-failed", "running"]);
	assert.deepEqual(ctx.created, [target]);
	assert.deepEqual(ctx.indexed, [], "原生分支不该刷新头索引");
	await rm(home, { recursive: true, force: true });
});

await check("按工作区 ID 归类：同路径也只挂指定工作区，空闲的打开会话不改日志", async () => {
	const attached = [];
	const workspace = { id: "second", defaultEnvironmentId: "env-1", attachSession: async id => attached.push(id) };
	const ctx = makeCtx({ workspace, workspaces: [{ id: "first", defaultEnvironmentId: "env-1" }, workspace],
		environments: makeEnvironmentStore([CWD]).store, liveId: "idle", live: { header: { id: "idle" } } });
	ctx.workspaceRegistry.resolveBySession = id => id === "owned" ? workspace : undefined;
	ctx.workspaceRegistry.archivedSessionIds = ["archived"];
	apply(ctx);
	assert.equal((await ctx.service.moveToProject(["idle"], "second")).linked, 1);
	assert.equal((await ctx.service.moveToProject(["owned"], "second")).ok, false);
	assert.equal((await ctx.service.moveToProject(["idle"], "gone")).ok, false);
	assert.equal((await ctx.service.moveToProject(["archived"], "second")).ok, false);
	assert.deepEqual(attached, ["idle"]);
	assert.deepEqual(ctx.created, []);
	assert.deepEqual(ctx.indexed, []);
});

await check("未分组工作目录独立分配，不登记工作区或碰会话日志", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-ungrouped-"));
	try {
		const storage = join(home, "sessions");
		await mkdir(storage);
		const log = join(storage, "existing.log");
		await writeFile(log, "unchanged");
		const { store, calls } = makeEnvironmentStore([storage]);
		const workspace = { id: "project", defaultEnvironmentId: "env-1", sessionIds: ["kept"] };
		const ctx = makeCtx({ root: storage, environments: store, workspace });
		apply(ctx);
		ctx.invocation = ownerInvocation();
		const roots = await Promise.all(Array.from({ length: 3 }, () => ctx.service.prepareUngroupedDirectory()));
		const parent = join(await realpath(home), "session-menu-ungrouped");
		for (const result of roots) {
			assert.equal(result.ok, true, result.error);
			assert.equal(dirname(result.path), parent);
			assert.ok((await stat(result.path)).isDirectory());
			if (!IS_WINDOWS) assert.equal((await stat(result.path)).mode & 0o077, 0);
		}
		assert.equal(new Set(roots.map(({ path }) => path)).size, 3);
		assert.deepEqual(await readdir(storage), ["existing.log"]);
		assert.equal(await readFile(log, "utf8"), "unchanged");
		assert.deepEqual(ctx.created, []);
		assert.deepEqual(ctx.attached, []);
		assert.deepEqual(calls.resources, []);
		assert.deepEqual(workspace.sessionIds, ["kept"]);
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

await check("未分组工作目录拒绝未授权、旧内核与已取消的请求，不写入磁盘", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-ungrouped-"));
	try {
		const root = join(home, "sessions");
		const ctx = makeCtx({ root, environments: makeEnvironmentStore([]).store });
		apply(ctx);
		assert.equal((await ctx.service.prepareUngroupedDirectory()).code, "not-authorized");
		ctx.invocation = { ...ownerInvocation(), peer: { principal: { kind: "guest" } } };
		assert.equal((await ctx.service.prepareUngroupedDirectory()).code, "not-authorized");
		ctx.invocation = { ...ownerInvocation(), signal: AbortSignal.abort() };
		assert.equal((await ctx.service.prepareUngroupedDirectory()).code, "operation-failed");
		const legacy = makeCtx({ root });
		apply(legacy);
		legacy.invocation = ownerInvocation();
		assert.equal((await legacy.service.prepareUngroupedDirectory()).code, "unsupported");
		assert.deepEqual(await readdir(home), []);
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

await check("未分组工作目录拒绝文件和符号链接，不覆盖或沿链接写入", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-ungrouped-"));
	try {
		const root = join(home, "sessions");
		const directory = join(home, "session-menu-ungrouped");
		const target = await makeDirectory(home, "existing-project");
		const ctx = makeCtx({ root, environments: makeEnvironmentStore([target]).store });
		apply(ctx);
		ctx.invocation = ownerInvocation();
		await writeFile(directory, "existing file");
		assert.equal((await ctx.service.prepareUngroupedDirectory()).code, "operation-failed");
		assert.equal(await readFile(directory, "utf8"), "existing file");
		await rm(directory);
		await symlink(target, directory, IS_WINDOWS ? "junction" : "dir");
		assert.equal((await ctx.service.prepareUngroupedDirectory()).code, "operation-failed");
		assert.deepEqual(await readdir(target), []);
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

await check("旧内核：已经归类的会话不因过期的项目菜单被改写", async () => {
	const home = await mkdtemp(join(tmpdir(), "dsm-relink-"));
	try {
		const id = "legacy-owned";
		const target = await makeDirectory(home, "new-project");
		const made = await makeStrandedSession(home, id);
		const workspace = { id: "target", path: target, attachSession: async () => assert.fail("must not attach") };
		const ctx = makeCtx({ root: made.root, workspace, records: [{ header: made.header }], locate: relinkLocate(made.root, target, made.name) });
		ctx.workspaceRegistry.resolveBySession = () => ({ id: "another-project" });
		apply(ctx);
		const result = await ctx.service.moveToProject([id], "target");
		assert.equal(result.ok, false);
		assert.equal(result.details[0].reason, "selection-changed");
		assert.deepEqual(await readFile(join(made.directory, made.name)), made.bytes);
		assert.deepEqual(ctx.created, []);
		assert.deepEqual(ctx.indexed, []);
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

function transferFixture() {
	const calls = [];
	const makeProject = (id, sessionIds) => ({
		id, sessionIds: [...sessionIds],
		async attachSession(sessionId) { calls.push(["attach", id, sessionId]); this.sessionIds.unshift(sessionId); },
		async detachSession(sessionId) { calls.push(["detach", id, sessionId]); this.sessionIds = this.sessionIds.filter(item => item !== sessionId); },
		async insertSessionBefore(sessionId, before) {
			this.sessionIds = this.sessionIds.filter(item => item !== sessionId);
			this.sessionIds.splice(before === void 0 ? this.sessionIds.length : this.sessionIds.indexOf(before), 0, sessionId);
		}
	});
	const a = makeProject("a", ["neighbor", "move-me", "next"]);
	const b = makeProject("b", ["in-b"]);
	const projects = [a, b];
	const ctx = makeCtx({ environments: makeEnvironmentStore([CWD]).store, workspaces: projects, getWorkspace: id => projects.find(p => p.id === id) });
	ctx.workspaceRegistry.resolveBySession = id => projects.find(p => p.sessionIds.includes(id));
	ctx.workspaceRegistry.archivedSessionIds = [];
	apply(ctx);
	ctx.invocation = ownerInvocation();
	return { ctx, a, b, calls, projects, move: () => ctx.service.transferSessionToProject("move-me", "a", "b") };
}

await check("跨项目转移按源与目标 ID 更改归属，不创建项目也不触碰日志和索引", async () => {
	const { ctx, a, b, calls, move } = transferFixture();
	ctx.sessionPersistence.locate = () => assert.fail("The workspace transfer must not locate or rewrite a log");
	assert.deepEqual(await move(), { ok: true, linked: 1 });
	assert.deepEqual(a.sessionIds, ["neighbor", "next"]);
	assert.deepEqual(b.sessionIds, ["move-me", "in-b"]);
	assert.deepEqual(calls, [["detach", "a", "move-me"], ["attach", "b", "move-me"]]);
	assert.deepEqual(ctx.created, []);
	assert.deepEqual(ctx.indexed, []);
	assert.equal((await move()).code, "selection-changed");
});

await check("跨项目转移拒绝非所有者、活动中、归档、同一项目和已消失的目标", async () => {
	const { ctx, calls, projects, move } = transferFixture();
	const invocation = ctx.invocation;
	ctx.invocation = void 0;
	assert.equal((await move()).code, "not-authorized");
	ctx.invocation = invocation;
	ctx.waterfall = async () => [{ kind: "turn" }];
	assert.equal((await move()).code, "transfer-running");
	ctx.waterfall = async () => [{ kind: "schedule" }];
	ctx.workspaceRegistry.archivedSessionIds = ["move-me"];
	assert.equal((await move()).code, "selection-changed");
	ctx.workspaceRegistry.archivedSessionIds = [];
	assert.equal((await ctx.service.transferSessionToProject("move-me", "a", "a")).code, "selection-changed");
	projects.pop();
	assert.equal((await move()).code, "selection-changed");
	assert.deepEqual(calls, []);
});

await check("跨项目写入防重；附加失败恢复原归属和顺序，补偿失败单独报告", async () => {
	const { a, b, calls, move } = transferFixture();
	let release;
	const waiting = new Promise(resolve => { release = resolve; });
	b.attachSession = async () => { await waiting; throw new Error("Destination write failed"); };
	const pending = move();
	assert.equal((await move()).code, "transfer-busy");
	release();
	assert.equal((await pending).code, "transfer-failed");
	assert.deepEqual(a.sessionIds, ["neighbor", "move-me", "next"]);
	assert.deepEqual(b.sessionIds, ["in-b"]);
	assert.deepEqual(calls, [["detach", "a", "move-me"], ["attach", "a", "move-me"]]);
	a.attachSession = async () => { throw new Error("Source restore failed"); };
	assert.equal((await move()).code, "transfer-recovery-failed");
});

await check("跨项目等待期间被第三方归类时不抢占其归属", async () => {
	const { a, b, projects, move } = transferFixture();
	const other = { id: "c", sessionIds: [] };
	projects.push(other);
	b.attachSession = async id => { other.sessionIds.push(id); throw new Error("Already attached elsewhere"); };
	assert.equal((await move()).code, "transfer-recovery-failed");
	assert.deepEqual(a.sessionIds, ["neighbor", "next"]);
	assert.deepEqual(other.sessionIds, ["move-me"]);
});

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
