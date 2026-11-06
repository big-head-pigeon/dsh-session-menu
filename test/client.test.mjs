/**
 * 客户端半边（client.js）的离线冒烟验证。
 *
 * 覆盖三件在浏览器里才会暴露的事：bundle 能否被模块加载器加载、插槽注册表是否正确、
 * 组件被真正渲染时会不会抛错。做法是在 Node 里给 `window.__ModuleLoader__`、
 * `require`（react / primitives 替身）与 `document` 打桩，再手工调用组件函数。
 *
 * 运行：node test/client.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const PKG = "dsh-session-menu";

let failures = 0;
let passes = 0;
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

// #region 打桩
/** 极简 React：只实现本插件用到的 5 个 API，元素就是普通对象。 */
const h = (type, props, ...children) => ({
	type,
	props: {
		...(props ?? {}),
		...(children.length === 0 ? {} : { children: children.length === 1 ? children[0] : children })
	}
});
const Fragment = Symbol("Fragment");
/** 极简 hooks 运行时：让 useState 在「重新渲染」之间真的保留状态（安装应用列表要靠它）。 */
const effectsRun = [];
const componentStates = new WeakMap();
let activeComponent = null;
let hookCursor = 0;
function renderComponent(Component, props) {
	const previous = activeComponent;
	activeComponent = Component;
	hookCursor = 0;
	try {
		const tree = Component(props);
		attachRefs(tree);
		return tree;
	} finally {
		activeComponent = previous;
	}
}
/** 替身 DOM 节点：二级面板定位只用到 getBoundingClientRect。 */
const fakeRect = { top: 100, right: 300, bottom: 134, left: 84, width: 216, height: 34 };
/**
 * 替身 React 不提交 DOM，但组件的 ref 是渲染时创建的同一个对象，
 * 所以在渲染后按元素树把 ref.current 填上假节点（等价于真实 React 的提交阶段）。
 */
function attachRefs(element) {
	if (element === null || typeof element !== "object") return;
	const ref = element.props?.ref;
	if (ref !== null && typeof ref === "object" && "current" in ref) {
		ref.current = { getBoundingClientRect: () => fakeRect };
	}
	const children = element.props?.children;
	if (Array.isArray(children)) {
		for (const child of children) attachRefs(child);
	} else {
		attachRefs(children);
	}
}
function useHookSlot(initial) {
	const index = hookCursor++;
	if (!componentStates.has(activeComponent)) componentStates.set(activeComponent, new Map());
	const store = componentStates.get(activeComponent);
	if (!store.has(index)) store.set(index, { value: typeof initial === "function" ? initial() : initial });
	return store.get(index);
}
const React = {
	createElement: h,
	Fragment,
	useState: (initial) => {
		const slot = useHookSlot(initial);
		return [slot.value, (next) => { slot.value = typeof next === "function" ? next(slot.value) : next; }];
	},
	useEffect: (fn) => {
		// 只跑一次，且**不**立刻执行清理：真实的 useEffect 只在依赖变化或卸载时才清理，
		// 立刻清理会让组件里的 alive 标志失效（异步结果被丢弃），把测试引入歧途。
		try {
			effectsRun.push(fn());
		} catch {
			/* 副作用失败不影响冒烟判定 */
		}
	},
	// 二级面板的测量副作用在替身里拿不到真实 DOM（ref.current 恒为 null），会直接返回。
	useLayoutEffect: (fn) => {
		try {
			effectsRun.push(fn());
		} catch {
			/* 量不到就保持未量状态 */
		}
	},
	useRef: (initial) => useHookSlot({ current: initial }).value,
	useSyncExternalStore: (subscribe, getSnapshot) => {
		try {
			subscribe(() => {});
		} catch {
			/* 订阅失败不影响本次取值 */
		}
		return getSnapshot();
	}
};

const clipboardWrites = [];
/** primitives 替身：真实写剪贴板要记下来，其余每个导出都当作一个占位组件（同一属性返回同一个函数）。 */
const stubCache = new Map();
const primitives = new Proxy(
	{
		writeClipboard: async (text) => {
			clipboardWrites.push(text);
			return true;
		}
	},
	{
		get(target, property) {
			if (property in target) return target[property];
			if (typeof property !== "string") return void 0;
			if (!stubCache.has(property)) {
				stubCache.set(property, function Stub(props) {
					return h(property, props);
				});
			}
			return stubCache.get(property);
		}
	}
);

/**
 * 项目菜单的捕获监听从事件目标往上走（`closest("button")` → `closest('[data-row-key^="workspace:"]')`）：
 * 替身只认这两个选择器，其余一律不匹配。
 */
const matchesSelector = (node, selector) => {
	if (selector === "button") return node.tagName === "BUTTON";
	if (selector === '[data-row-key^="workspace:"]') {
		const key = typeof node.getAttribute === "function" ? node.getAttribute("data-row-key") : null;
		return typeof key === "string" && key.startsWith("workspace:");
	}
	if (selector.startsWith(".")) {
		return String(node.className ?? "").split(/\s+/).includes(selector.slice(1));
	}
	if (selector.startsWith('[class*="') && selector.endsWith('"]')) {
		return String(node.className ?? "").includes(selector.slice(9, -2));
	}
	if (selector.startsWith('[data-row-key^="') && selector.endsWith('"]')) {
		const key = typeof node.getAttribute === "function" ? node.getAttribute("data-row-key") : null;
		return typeof key === "string" && key.startsWith(selector.slice(16, -2));
	}
	if (selector.startsWith("[") && selector.endsWith("]") && !selector.includes("=")) {
		const name = selector.slice(1, -1);
		return typeof node.getAttribute === "function" && node.getAttribute(name) !== null;
	}
	return false;
};

/** 极简假 DOM：标题行按钮要用 createElement / querySelector(All) / body / MutationObserver。 */
class FakeNode {
	constructor(tag) {
		this.tagName = String(tag).toUpperCase();
		this.nodeType = 1;
		this.children = [];
		this.parentNode = null;
		this.style = {};
		this.attributes = {};
		this.listeners = {};
		this.clientWidth = 320;
	}
	appendChild(child) {
		child.parentNode = this;
		this.children.push(child);
		return child;
	}
	/** 真实 DOM 的 insertBefore：先摘掉原位置，再插到参照节点前（参照为空就接到末尾）。 */
	insertBefore(child, reference) {
		if (child.parentNode !== null && child.parentNode !== void 0) {
			child.parentNode.children = child.parentNode.children.filter((node) => node !== child);
		}
		const index = reference === null || reference === void 0 ? -1 : this.children.indexOf(reference);
		if (index < 0) this.children.push(child);
		else this.children.splice(index, 0, child);
		child.parentNode = this;
		return child;
	}
	get firstChild() {
		return this.children[0] ?? null;
	}
	/** 子树查询：用例可以用 onQueryAll 钩子替掉，默认按 matchesSelector 扫自己的子树。 */
	querySelectorAll(selector) {
		if (typeof this.onQueryAll === "function") return this.onQueryAll(selector);
		const found = [];
		const walk = (node) => {
			for (const child of node.children) {
				if (matchesSelector(child, selector)) found.push(child);
				walk(child);
			}
		};
		walk(this);
		return found;
	}
	remove() {
		const parent = this.parentNode;
		if (parent === null) return;
		parent.children = parent.children.filter((node) => node !== this);
		this.parentNode = null;
	}
	setAttribute(name, value) {
		this.attributes[name] = String(value);
		/* Real DOM reflects class attributes onto className; the selector helpers read className. */
		if (name === "class") this.className = String(value);
	}
	getAttribute(name) {
		return this.attributes[name] ?? null;
	}
	removeAttribute(name) {
		delete this.attributes[name];
	}
	addEventListener(type, listener) {
		const list = this.listeners[type] ?? (this.listeners[type] = []);
		if (!list.includes(listener)) list.push(listener);
	}
	removeEventListener(type, listener) {
		const list = this.listeners[type];
		if (list === void 0) return;
		this.listeners[type] = list.filter((entry) => entry !== listener);
	}
	/** 触发这个节点上挂的某一类监听（替身里监听是数组，真 DOM 里应当是多个监听同时生效）。 */
	emit(type, event) {
		for (const listener of this.listeners[type] ?? []) listener(event);
	}
	contains(node) {
		if (this === node) return true;
		return this.children.some((child) => child.contains(node));
	}
	/** 真实 DOM 里 `parentElement` 就是父元素（文档根为 null）；假 DOM 用 `parentNode` 顶替。 */
	get parentElement() {
		return this.parentNode;
	}
	/** 每个节点带一个查询钩子：债 7 要区分「这个表头所在的板块里有没有会话行」；钩子没答案时按子树找。 */
	querySelector(selector) {
		if (typeof this.onQuery === "function") {
			const hit = this.onQuery(selector);
			if (hit !== null && hit !== void 0) return hit;
		}
		return this.querySelectorAll(selector)[0] ?? null;
	}
	/** 与真实 DOM 一致：从自己往上找第一个命中的祖先（找不到返回 null）。 */
	closest(selector) {
		let node = this;
		while (node !== null && node !== void 0) {
			if (matchesSelector(node, selector)) return node;
			node = node.parentNode ?? null;
		}
		return null;
	}
	getBoundingClientRect() {
		return fakeRect;
	}
}

/** 收集工作区行里注入的「重新链接」按钮（行 → rowActions → button）。 */
function collectRelinkButtons(nodes) {
	const found = [];
	const walk = (node) => {
		if (String(node.className ?? "").split(/\s+/).includes("dsm-relink-button")) found.push(node);
		for (const child of node.children ?? []) walk(child);
	};
	for (const node of nodes) walk(node);
	return found;
}

/**
 * 工作区板块容器：表头与它下面的会话行同属一个板块。
 * `[class*="sectionHeader"]` 只认类名，所以「是不是工作区那个表头」只能靠板块里有没有会话行来判。
 */
const workspaceSection = new FakeNode("div");
let shelfTreeFixture = null;
workspaceSection.onQuery = (selector) => {
	if (selector === '[role="tree"]') return shelfTreeFixture;
	return selector.includes("data-row-key") ? visibleSessionRows[0] ?? null : null;
};
/**
 * jobs 面板里的同名表头（`Fw9vfq_sectionHeader`）：父容器里没有会话行 —— 债 7 的诱饵，
 * 旧实现（取全文档第一个匹配）会把按钮挂到这里。
 */
const jobsSection = new FakeNode("div");
const jobsHeaderRow = new FakeNode("div");
jobsHeaderRow.className = "Fw9vfq_sectionHeader";
jobsSection.appendChild(jobsHeaderRow);

/** 工作区标题行（唯一渲染点；类名是 CSS 模块本地名，前缀哈希随版本变）。 */
const headerRow = new FakeNode("div");
headerRow.className = "_7514NG_sectionHeader";
workspaceSection.appendChild(headerRow);
/** 当前 DOM 里渲染出来的会话行（`data-row-key`），测试里直接换。 */
let visibleSessionRows = [];
/** 当前 DOM 里渲染出来的项目行（`data-row-key="workspace:<id>"`），项目菜单用例里直接换。 */
let visibleWorkspaceRows = [];
let headerPresent = true;

/** The row checkbox (item 4): only rows carrying `data-chat-flow-kind` get one. */
let transcriptRows = [];
globalThis.document = {
	createElement: (tag) => new FakeNode(tag),
	head: new FakeNode("head"),
	body: new FakeNode("body"),
	querySelector: (selector) => {
		if (selector.includes("sectionHeader") && headerPresent) return headerRow;
		if (selector === '[data-row-key="workspace:"]') {
			return visibleWorkspaceRows.find((row) => row.getAttribute("data-row-key") === "workspace:") ?? null;
		}
		/* 置顶区自己插上去的节点：按属性在 body 子树里找回来，installer 才会先摘旧的再插新的。 */
		if (selector.includes("data-session-menu-shelf")) {
			const found = [];
			const walk = (node) => {
				for (const child of node.children ?? []) {
					if (typeof child.getAttribute === "function" && child.getAttribute("data-session-menu-shelf") !== null) found.push(child);
					walk(child);
				}
			};
			walk(globalThis.document.body);
			return found[0] ?? null;
		}
		return null;
	},
	querySelectorAll: (selector) => {
		/* jobs 面板先于工作区（真实页面里它 position:fixed，文档序不保证）——旧实现会选中它。 */
		if (selector.includes("sectionHeader")) return headerPresent ? [jobsHeaderRow, headerRow] : [jobsHeaderRow];
		if (selector.includes("workspace:")) return visibleWorkspaceRows;
		if (selector.includes("data-row-key")) return visibleSessionRows;
		if (selector.includes('[role="dialog"]')) return settingsNavButtons;
		if (selector.includes("data-chat-flow-kind")) return transcriptRows;
		if (selector.includes("dsm-relink-button")) return collectRelinkButtons(visibleWorkspaceRows);
		return [];
	}
};
const observers = [];
globalThis.MutationObserver = class {
	constructor(callback) {
		this.callback = callback;
		this.disconnected = false;
		observers.push(this);
	}
	observe(target, options) {
		this.target = target;
		this.options = options;
	}
	disconnect() {
		this.disconnected = true;
	}
};
/** 同步执行：测试里不需要真的等一帧。 */
globalThis.requestAnimationFrame = (callback) => {
	callback();
	return 0;
};
globalThis.cancelAnimationFrame = () => {};
/** 窗口级监听（选择模式的 Esc）：替身只记最后一个，够断言「退出」与「摘干净」。 */
const windowListeners = new Map();
globalThis.window = {
	addEventListener(type, listener) {
		windowListeners.set(type, listener);
	},
	removeEventListener(type) {
		windowListeners.delete(type);
	},
	__ModuleLoader__: {
		load(spec) {
			globalThis.window.__loaded = spec;
		}
	}
};

const loaded = [];
globalThis.window.__ModuleLoader__.load = (spec) => loaded.push(spec);
await import("../client.js");
// #endregion

const spec = loaded[0];
let moduleExports;

console.log("# 1. bundle 加载与导出");
await check("模块加载器只收到一个注册，id 与包名一致", async () => {
	assert.equal(loaded.length, 1);
	assert.equal(spec.id, PKG);
	assert.equal(typeof spec.factory, "function");
});
await check("require 只请求冻结基线里的模块", async () => {
	const asked = [];
	moduleExports = spec.factory((name) => {
		asked.push(name);
		if (name === "react") return React;
		if (name === "@deepseek-ai/dsh-client-ui-primitives") return primitives;
		throw new Error(`unexpected require: ${name}`);
	});
	assert.deepEqual(asked, ["react", "@deepseek-ai/dsh-client-ui-primitives"]);
});
await check("导出 apply / inject 与预期一致", async () => {
	assert.equal(typeof moduleExports.apply, "function");
	assert.deepEqual([...moduleExports.inject], ["slots", "locale", "sessions", "workspaces", "remote"]);
});

// #region 替身上下文
const rows = {
	s1: {
		id: "s1",
		displayTitle: "会话一",
		cwd: "$WORKSPACE",
		running: false,
		blank: false,
		retainedBy: { mainView: 0 },
		projectionValues: { sessionMenuStatus: { phase: "idle", message: "" } }
	}
};
const sessionsSnapshot = { ids: ["s1"], byId: rows, phase: "ready" };
/** 归档集来自工作区列表快照；测试里会整体换掉这个快照（store 变了才会产生新对象）。 */
let workspacesSnapshot = { archivedSessionIds: ["s1"], pinnedSessionIds: [] };
/** 工作区列表订阅者：标题行按钮靠它的推送重新同步显隐。 */
const workspacesListeners = new Set();
const publishWorkspaces = () => {
	for (const listener of [...workspacesListeners]) listener();
};
/** 宿主会话清单的替身：置顶区对内核没挂载的项目会走这个兜底。 */
let remoteSessionRows = [
	{ sessionId: "rm-real", cwd: "/Users/leon/projects/gamma", updatedAt: Date.now(), running: false, blank: false, projections: { values: { title: { val: "Remote one" } } } },
	{ sessionId: "rm-sub", cwd: "/Users/leon/projects/gamma", updatedAt: Date.now(), origin: "subagent", blank: false, projections: { values: { title: { val: "Child" } } } }
];

const calls = { mounted: 0, deleted: [], bulkDeleted: [], opened: [], openedWith: [], apps: 0, catalog: 0, clearedMain: 0, exportFiles: [], revealed: [], projections: 0, pages: 0, picked: 0, workspace: { created: [], renamed: [], deleted: [], inserted: [], archived: [], unpinned: [] }, relink: [] };
/** 项目操作用到的失败注入：null 表示照常成功。 */
let workspaceCreateFailure = null;
/* 让 create 返回一条已经存在的登记，模拟「选中的文件夹其实就是当前项目」。 */
let workspaceCreateResult = null;
let workspaceRenameFailure = null;
let workspaceDeleteFailure = null;
let workspaceArchiveFailure = null;
/** 重新链接的失败注入：null 表示照常成功。 */
let relinkFailure = null;
/**
 * 失败注入：null 表示照常成功。失败用例直接换成宿主/协议真会返回的形状：
 * - 业务失败：`{ ok: true, value: { ok: false, error } }`（宿主把失败放在内层）
 * - 协议失败：`{ ok: false, error: new Error(...) }`（Remote 层没能把调用送出去）
 * - 业务失败（删除）：`deleteFailure`
 */
let openWithFailure = null;
/** 宿主平台：`hostPlatform()` 的返回值，用来验「在访达中显示」按平台换名字。 */
let hostPlatformValue = "darwin";
let openPathFailure = null;
let deleteFailure = null;
/**
 * 导出用例的注入点：两个失败是宿主返回形状，两个夹具是历史读取的两个入口
 * （`projections` 给切点、`page` 给记录），每个用例自己换。
 */
let writeExportFailure = null;
let revealFailure = null;
let projectionsValue = { asOfSeq: 6, values: {} };
let projectionsFailure = null;
let pageFixture = () => ({ ok: true, value: { records: [], hasMore: false } });
/** 目录选择器：`null` 表示用户在面板里按了取消。 */
let directoryPickerValue = "/Users/leon/Documents/导出";
let directoryPickerFailure = null;
/** 记下两级请求，用来断言切点与分页游标真的按契约发出去了。 */
let lastProjectionsRequest = null;
const pageRequests = [];
/** 一份最小但形状真实的历史：用户消息 / 助手消息（带一个工具块）/ 工具调用 / 非会话事件。 */
const exportRecords = [
	{ type: "event", event: { type: "user/message", seq: 1, time: 1700000000000, data: { source: { kind: "user" }, content: [{ type: "text", text: "帮我看看这个 bug" }] } } },
	{ type: "event", event: { type: "assistant/message", seq: 4, time: 1700000060000, data: { content: [{ type: "text", text: "看好了。" }, { type: "tool-call", toolName: "bash" }] } } },
	{ type: "event", event: { type: "tool/call", seq: 5, time: 1700000070000, data: { name: "bash" } } },
	{ type: "event", event: { type: "turn/end", seq: 6, time: 1700000080000, data: {} } }
];
/** 每个导出用例开头复位，避免上一条用例的注入泄露过来。 */
const resetExportStubs = () => {
	writeExportFailure = null;
	revealFailure = null;
	projectionsFailure = null;
	projectionsValue = { asOfSeq: 6, values: {} };
	pageFixture = () => ({ ok: true, value: { records: exportRecords, hasMore: false } });
	calls.exportFiles.length = 0;
	calls.revealed.length = 0;
	calls.projections = 0;
	calls.pages = 0;
	calls.picked = 0;
	pageRequests.length = 0;
	lastProjectionsRequest = null;
	directoryPickerValue = "/Users/leon/Documents/导出";
	directoryPickerFailure = null;
	/* 上一条用例可能留着没关的选择弹窗或结果弹窗；它们挂在模块级 store 上，不清就会串到下一条。 */
	const dialog = render("session-menu-export-dialog", { t });
	if (dialog !== null) dialog.props.onClose();
	const result = render("session-menu-export-result", { t });
	if (result !== null) result.props.onClose();
};
/** 让挂起的导出跑完：读历史要跨过 projections + page + 写盘几层 await。 */
const flush = async (times = 10) => {
	for (let index = 0; index < times; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};
/**
 * 宿主探测到的开发者应用清单：二级开关用例会临时换成空表，验「读不到应用时显示提示而不是空壳」。
 * 默认那份就是开发机上真实探测出来的（顺序 = index.js 的 `DEFAULT_DEVELOPER_APPS` 顺序）。
 */
let catalogApplications = [
	{ id: "/Applications/Xcode.app", name: "Xcode", kind: "editor", icon: "data:image/png;base64,XC" },
	{ id: "/Applications/Claude.app", name: "Claude", kind: "ai", icon: "data:image/png;base64,CLAUDE" },
	{ id: "/Applications/ChatGPT.app", name: "ChatGPT", kind: "ai", icon: "data:image/png;base64,GPT" },
	{ id: "/System/Applications/Utilities/Terminal.app", name: "终端", kind: "terminal", icon: "data:image/png;base64,TERM" }
];
/** 模拟真实 cordis 的 dotted key 解析：`remote.sessionMenu` 只有 $mount 之后才存在。 */
let namespaceMounted = false;
/** 挂载时插件交进来的 contribution —— 用来核对 descriptor 与宿主方法是否逐字对齐。 */
let mountContribution = null;

/** 内核已注册的菜单行，新用例按需往里塞；形状与真机一致：id 在 `entry.options.id`。 */
const nativeMenuEntries = [];
/**
 * Stand-in for the kernel conversation UI service (resolution route 1 of item 4).
 *
 * Shaped after the real thing: `uiConversation.binding(sessionId)` -> `target("chat")` -> `getSnapshot().nodes`,
 * each node carrying the durable seq the row resolves to (see `nodeDurableSeq` in client.js).
 * `conversationMode` drives the fallback cases: `missing` = ctx.get finds nothing (older kernel), `hostile` = binding throws.
 */
let conversationNodes = new Map();
let conversationMode = "ready";
const uiConversation = {
	binding: (sessionId) => {
		if (conversationMode === "hostile") throw new Error(`uiConversation.binding: unknown session "${sessionId}"`);
		return {
			target: (name) => (name === "chat" ? { getSnapshot: () => ({ nodes: { get: (key) => conversationNodes.get(key) } }) } : void 0)
		};
	}
};
/** Session-list subscribers: row checkboxes follow the main-view session, and its pushes drive the session-switch clear. */
const sessionsListeners = new Set();
const publishSessions = () => {
	for (const listener of [...sessionsListeners]) listener();
};
/**
 * The kernel's client gateway asserts the argument count against the descriptor before every call
 * (`prepareInvocation` in @deepseek-ai/dsh-api-gateway: `descriptor.parameters.length` vs `values.length`)
 * and then maps the values onto the wire names by position. This stand-in keeps that rule, so a call site
 * that drifts away from its descriptor — or a descriptor that drifts away from the host method — goes red here.
 */
const arityCheckedMethods = new Set();
const enforceRemoteArity = () => {
	for (const descriptor of mountContribution?.descriptors ?? []) {
		if (arityCheckedMethods.has(descriptor.method)) continue;
		const original = services.remote.sessionMenu[descriptor.method];
		services.remote.sessionMenu[descriptor.method] = (...args) => {
			assert.equal(
				args.length,
				descriptor.parameters.length,
				`client api: ${descriptor.id} expected ${descriptor.parameters.length} argument(s), got ${args.length}`
			);
			return original(...args);
		};
		arityCheckedMethods.add(descriptor.method);
	}
};
/** 外壳的会话状态源（`uiSession.sessionStatus`）：置顶区的转圈/圆点以它为准。 */
const sessionStatuses = new Map();
const sessionStatusListeners = new Set();
const publishSessionStatuses = () => {
	for (const listener of [...sessionStatusListeners]) listener();
};
const services = {
	sessions: {
		list: {
			getSnapshot: () => sessionsSnapshot,
			subscribe: (listener) => {
				sessionsListeners.add(listener);
				return () => sessionsListeners.delete(listener);
			}
		}
	},
	/* The service does not exist on an older kernel: ctx.get must really return nothing for the fallback case to mean anything. */
	get uiConversation() {
		return conversationMode === "missing" ? void 0 : uiConversation;
	},
	uiSession: {
		sessionStatus: {
			getSnapshot: () => sessionStatuses,
			subscribe: (listener) => {
				sessionStatusListeners.add(listener);
				return () => sessionStatusListeners.delete(listener);
			}
		}
	},
	workspaces: {
		list: {
			getSnapshot: () => workspacesSnapshot,
			subscribe: (listener) => {
				workspacesListeners.add(listener);
				return () => workspacesListeners.delete(listener);
			}
		},
		/* 项目菜单直接调真实的客户端服务：这里记下调用顺序与实参，用例据此断言「到底做了什么」。 */
		create: async (input) => {
			calls.workspace.created.push(input);
			if (workspaceCreateFailure !== null) throw workspaceCreateFailure;
			if (workspaceCreateResult !== null) {
				const existing = workspaceCreateResult;
				workspaceCreateResult = null;
				return existing;
			}
			const parts = String(input.path).split(/[\\/]/).filter((part) => part !== "");
			const view = {
				workspaceId: `w-created-${calls.workspace.created.length}`,
				path: input.path,
				title: parts.length === 0 ? input.path : parts[parts.length - 1],
				sessionIds: [],
				createdAt: "2026-01-01T00:00:00.000Z",
				updatedAt: "2026-01-01T00:00:00.000Z"
			};
			workspacesSnapshot = { ...workspacesSnapshot, items: [...(workspacesSnapshot.items ?? []), view] };
			return view;
		},
		rename: async (workspaceId, title) => {
			calls.workspace.renamed.push([workspaceId, title]);
			if (workspaceRenameFailure !== null) throw workspaceRenameFailure;
		},
		delete: async (workspaceId) => {
			calls.workspace.deleted.push(workspaceId);
			if (workspaceDeleteFailure !== null) throw workspaceDeleteFailure;
		},
		insertBefore: async (workspaceId, beforeWorkspaceId) => {
			calls.workspace.inserted.push([workspaceId, beforeWorkspaceId]);
		},
		archiveSession: async (sessionId, options) => {
			calls.workspace.archived.push([sessionId, options ?? null]);
			if (workspaceArchiveFailure !== null) throw workspaceArchiveFailure;
		},
		unpinSession: async (sessionId) => {
			calls.workspace.unpinned.push(sessionId);
			workspacesSnapshot = { ...workspacesSnapshot, pinnedSessionIds: (workspacesSnapshot.pinnedSessionIds ?? []).filter((id) => id !== sessionId) };
			publishWorkspaces();
		}
	},
	// 官方在主视图会话被归档后清主视图，删除走同一条路（见官方 UiWorkspaceService.clearMain）
	uiWorkspace: { clearMain: () => { calls.clearedMain += 1; } },
	remote: {
		$mount: async (contribution) => {
			calls.mounted += 1;
			namespaceMounted = true;
			mountContribution = contribution;
			enforceRemoteArity();
			return () => {};
		},
		sessionMenu: {
			deleteSession: async (sessionId) => {
				calls.deleted.push(sessionId);
				if (deleteFailure !== null) return deleteFailure;
				return { ok: true, value: { ok: true, removed: true, error: "" } };
			},
			deleteSessions: async (sessionIds) => {
				calls.bulkDeleted.push([...sessionIds]);
				if (deleteFailure !== null) return deleteFailure;
				return { ok: true, value: { ok: true, deleted: sessionIds.length, failed: 0, error: "" } };
			},
			/**
			 * 宿主探测到的开发者应用清单：官方 Launch Services 列不出终端与 Xcode，
			 * 所以「打开方式」的主要来源是它。
			 *
			 * 这份夹具就是开发机上真实探测出来的（顺序 = index.js 的 `DEFAULT_DEVELOPER_APPS` 顺序），
			 * 图标也是宿主真给的 32×32 PNG（这里换成短串只为断言方便）。
			 * Claude / ChatGPT 同时出现在下面那张系统列表里，用来验「只有宿主清单这条能带进来」。
			 */
			workspaceApplications: async () => {
				calls.catalog += 1;
				return { ok: true, value: catalogApplications.map((entry) => ({ ...entry })) };
			},
			hostPlatform: async () => ({ ok: true, value: hostPlatformValue }),
			openWorkspaceWith: async (path, application) => {
				calls.openedWith.push({ path, application });
				if (openWithFailure !== null) return openWithFailure;
				return { ok: true, value: { ok: true, opened: true, error: "" } };
			},
			/**
			 * 导出写盘：`directory` 是用户在弹窗里选的目录（空串 = 让宿主用下载文件夹），
			 * 宿主只拿一个 basename，并把真正落盘的绝对路径回传。
			 */
			writeExportFile: async (directory, fileName, content) => {
				calls.exportFiles.push({ directory, fileName, content });
				if (writeExportFailure !== null) return writeExportFailure;
				const root = directory === "" ? "/Users/leon/Downloads" : directory;
				return { ok: true, value: { ok: true, path: `${root}/${fileName}` } };
			},
			revealPath: async (path) => {
				calls.revealed.push(path);
				if (revealFailure !== null) return revealFailure;
				return { ok: true, value: { ok: true } };
			},
			relinkSessions: async (sessionIds, targetPath) => {
				calls.relink.push({ sessionIds: [...sessionIds], targetPath });
				if (relinkFailure !== null) return relinkFailure;
				return { ok: true, value: { ok: true, linked: sessionIds.length, skipped: 0, failed: 0, details: [], error: "" } };
			}
		},
		/**
		 * 内核的原生目录选择器（`ctx.remote.directoryPicker`）：真实现会弹系统面板并返回绝对路径，
		 * 取消时返回 null。这里只回答「用户选了什么」。
		 */
		directoryPicker: {
			pick: async () => {
				calls.picked += 1;
				if (directoryPickerFailure !== null) return directoryPickerFailure;
				return { ok: true, value: directoryPickerValue };
			}
		},
		session: {
			openWorkspacePath: async (request) => {
				calls.opened.push(request);
				if (openPathFailure !== null) return openPathFailure;
				return { ok: true, value: { opened: true } };
			},
			/** 官方入口：这台机器上该目录在 Launch Services 里注册的全部处理程序（含代理与聊天类）。 */
			workspacePathApplications: async () => {
				calls.apps += 1;
				return {
					ok: true,
					value: [
						{ id: "/System/Library/CoreServices/Finder.app", name: "访达", default: true, icon: null },
						{ id: "/Applications/Trae CN.app", name: "TRAE CN", default: false, icon: null },
						{ id: "/Applications/Claude.app", name: "Claude", default: false, icon: null },
						{ id: "/Applications/ChatGPT.app", name: "ChatGPT", default: false, icon: null },
						{ id: "/Applications/WorkBuddy.app", name: "WorkBuddy", default: false, icon: null },
						{ id: "/Applications/Shadowrocket.app", name: "Shadowrocket", default: false, icon: null },
						{ id: "/System/Library/CoreServices/Applications/Archive Utility.app", name: "归档实用工具", default: false, icon: null }
					]
				};
			},
			canOpenWorkspacePath: async () => ({ ok: true, value: true }),
			/** 导出读历史的切点：`session/page` 不接受猜测的 throughSeq，切点只能从投影拿。 */
			projections: async (request) => {
				calls.projections += 1;
				lastProjectionsRequest = request;
				if (projectionsFailure !== null) return projectionsFailure;
				return { ok: true, value: projectionsValue };
			},
			page: async (request) => {
				calls.pages += 1;
				pageRequests.push(request);
				return pageFixture(request);
			},
			/** 整份可见会话清单：置顶区用它补上内核没挂载的项目的会话。 */
			list: async () => ({ ok: true, value: { items: remoteSessionRows } })
		}
	}
};

/** 文案替身：把 key 与参数拼成可断言的字符串（真实实现返回人话）。 */
const t = (key, params) => (params === void 0 ? key : `${key}|${JSON.stringify(params)}`);

const registrations = [];
const effects = [];
/** 各 effect 的清理函数（卸载用例会逐个调用）。 */
const cleanups = [];
const dictionaries = [];
/**
 * 记下一段 inject 回调产出的注册。
 *
 * 替身必须照抄真实 cordis 的语义：回调可以是「yield 若干清理函数」的生成器，也可以直接 return 一个，
 * 而真实实现**每一步（含 done 那一步）的 value 都当清理函数收下**（fiber.effect 的 safeCollect），
 * 所以两种写法都能记账 —— `settings.section` 的注册用的就是 return。
 */
const collectRegistrations = (factory, into) => {
	const iterator = factory()[Symbol.iterator]();
	for (;;) {
		const step = iterator.next();
		if (step.value !== void 0 && step.value !== null) into.push(step.value);
		if (step.done === true) return;
	}
};
const ctx = {
	effect: (fn, label) => {
		effects.push(label);
		const cleanup = fn();
		if (typeof cleanup === "function") cleanups.push(cleanup);
		return typeof cleanup === "function" ? cleanup : () => {};
	},
	locale: {
		register: (ns, dicts) => {
			dictionaries.push({ ns, dicts });
		},
		/** 真实实现在 apply 之后用 bind(NS) 拿一个读当前语言的 t；这里直接给同一个替身。 */
		bind: () => t
	},
	slots: {
		register: (registration, Component) => ({ ...registration, Component }),
		inject: (key, generator) => {
			collectRegistrations(generator, registrations);
		},
		/** 内核自己往菜单插槽里放的行；默认空（旧内核没有原生「复制会话 ID」），新用例按需追加。 */
		entriesOfSlot: (key) => (key === "sidebar.workspaces.session.menu.item" ? nativeMenuEntries : [])
	},
	get: (name) => {
		if (name.startsWith("remote.")) {
			const namespace = name.slice("remote.".length);
			// `remote.sessionMenu` 由本插件的 $mount 建立，挂载前不存在（与真实 cordis 一致）
			if (namespace === "sessionMenu") return namespaceMounted ? services.remote.sessionMenu : void 0;
			return services.remote[namespace];
		}
		return services[name];
	}
};

moduleExports.apply(ctx);
await new Promise((resolve) => setTimeout(resolve, 5));
// #endregion

const byId = (id) => registrations.find((entry) => entry.id === id);
/** 渲染某个已注册组件（走 hooks 运行时，重新渲染才能看到 setState 的结果）。 */
const render = (id, props) => renderComponent(byId(id).Component, props);
const menuProps = { sessionId: "s1", displayTitle: "会话一", t, useMenuOpenState: () => [false, () => {}] };

console.log("# 2. 注册表");
await check("插槽 / id / order 与设计一致", async () => {
	const table = registrations.map((entry) => `${entry.name}#${entry.id}@${entry.order}`).sort();
	assert.deepEqual(table, [
		"settings.section#session-menu@30",
		"settings.section.icon#session-menu@30",
		"shell.overlay#session-menu-delete-dialog@60",
		"shell.overlay#session-menu-export-dialog@62",
		"shell.overlay#session-menu-export-result@63",
		"shell.overlay#session-menu-open-toast@61",
		"shell.overlay#session-menu-project-confirm@67",
		"shell.overlay#session-menu-project-edit@66",
		"shell.overlay#session-menu-project-menu@65",
		"shell.overlay#session-menu-relink@68",
		"shell.overlay#session-menu-selection-bar@64",
		"sidebar.session.row.hover#session-menu-hover-info@20",
		"sidebar.session.row.leading#session-menu-unread-mark@20",
		"sidebar.workspaces.session.menu.item#session-menu-copy@500",
		"sidebar.workspaces.session.menu.item#session-menu-delete-archived@610",
		"sidebar.workspaces.session.menu.item#session-menu-delete@600",
		"sidebar.workspaces.session.menu.item#session-menu-export@510",
		"sidebar.workspaces.session.menu.item#session-menu-mark-unread@150",
		"sidebar.workspaces.session.menu.item#session-menu-open-with@530",
		"sidebar.workspaces.session.menu.item#session-menu-reveal@520",
		"sidebar.workspaces.session.row.action#session-menu-row-delete@300"
	]);
	assert.equal(registrations.every((entry) => typeof entry.Component === "function"), true);
});
await check("中英文案键完全对齐", async () => {
	assert.equal(dictionaries.length, 1);
	assert.equal(dictionaries[0].ns, "session-menu");
	const { zh, en } = dictionaries[0].dicts;
	assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
	assert.equal(zh["menu.markUnread"], "标记为未读");
	assert.match(en["delete.title"], /Delete .*session\?/i);
});
await check("设置面板文案就是定好的那张表：十项开关各一条标签与说明，删掉的键一个都不留", async () => {
	const { zh, en } = dictionaries[0].dicts;
	/** `[键, 中文, 英文]` —— 与需求里那张表逐条对应，改文案必须先改这里。 */
	const expected = [
		["settings.title", "会话菜单", "Session menu"],
		["settings.markUnread.label", "标记未读", "Mark as unread"],
		["settings.markUnread.hint", "标成未读后行首亮蓝点，重新打开会话就消失", "Adds a blue dot until you reopen the session"],
		["settings.copy.label", "复制", "Copy"],
		["settings.copy.hint", "把会话 ID 或工作目录复制到剪贴板", "Copies the session ID or working directory"],
		["settings.export.label", "导出会话", "Export session"],
		["settings.export.hint", "先预览并勾选消息、再选保存位置，可存成 Markdown / HTML 或打印成 PDF", "Tick the messages in a preview, pick a folder, then save Markdown or HTML or print to PDF"],
		["settings.reveal.label", "在文件管理器中显示", "Show in file manager"],
		["settings.reveal.hint", "在文件管理器里打开会话目录并选中它", "Reveals the session folder in your file manager"],
		["settings.openWith.label", "打开方式", "Open with"],
		["settings.openWith.hint", "用本机的编辑器或终端打开会话目录", "Opens the session folder in your editor or terminal"],
		["settings.delete.label", "永久删除会话", "Delete session"],
		["settings.delete.hint", "从磁盘上删掉日志文件，子会话一起删", "Removes the log from disk, child sessions too"],
		["settings.deleteArchived.label", "删除所有已归档会话", "Delete all archived sessions"],
		["settings.deleteArchived.hint", "一次清空所有已归档会话的日志文件", "Clears the logs of every archived session at once"],
		["settings.statusDots.label", "状态点", "Status dots"],
		["settings.statusDots.hint", "行首显示未读与报错状态的小圆点", "Dots for unread and failed sessions"],
		["settings.hoverInfo.label", "悬浮卡", "Hover card"],
		["settings.hoverInfo.hint", "鼠标停在会话行上，显示工作目录和上次报错", "Shows the working directory and last error on hover"],
		["settings.projectMenu.label", "项目菜单", "Project menu"],
		["settings.projectMenu.hint", "把项目行右侧的 ⋯ 换成置顶、编辑项目、归档与移除，并管理额外的源文件夹。", "Turns the ⋯ on a project row into pin, edit project, archive and remove, and manages extra source folders."],
		["settings.expand", "展开", "Expand"],
		["settings.collapse", "折叠", "Collapse"],
		["settings.childLocked", "{name} 关闭时不可用", "Unavailable while {name} is off"],
		["settings.appsUnavailable", "暂时读不到可用应用", "No applications found"]
	];
	for (const [key, zhText, enText] of expected) {
		assert.equal(zh[key], zhText, `${key} 的中文`);
		assert.equal(en[key], enText, `${key} 的英文`);
	}
	assert.deepEqual(
		Object.keys(zh).filter((key) => key.startsWith("settings.")).sort(),
		expected.map(([key]) => key).sort(),
		"设置项就是这 25 个键，不多不少"
	);
	/* Every one of the ten switches needs a hint line, not one missing. */
	for (const key of ["markUnread", "copy", "export", "reveal", "openWith", "delete", "deleteArchived", "statusDots", "hoverInfo", "projectMenu"]) {
		assert.equal(typeof zh[`settings.${key}.hint`], "string", `${key} 缺中文说明`);
		assert.equal(typeof en[`settings.${key}.hint`], "string", `${key} 缺英文说明`);
		assert.notEqual(zh[`settings.${key}.hint`].trim(), "", `${key} 的说明不能是空串`);
		assert.notEqual(zh[`settings.${key}.hint`], zh[`settings.${key}.label`], `${key} 的说明不许复述标签`);
		/* 说明先被嫌啰嗦、又被嫌太短，两头各留一条下限/上限兜住。 */
		assert.ok(zh[`settings.${key}.hint`].length >= 10, `${key} 的中文说明太短，写不下信息（≥10 字）`);
		assert.ok(en[`settings.${key}.hint`].split(" ").length >= 5, `${key} 的英文说明太短（≥5 词）`);
	}
	for (const dropped of ["settings.desc"]) {
		assert.equal(zh[dropped], void 0, `${dropped} 不该再留在中文包里`);
		assert.equal(en[dropped], void 0, `${dropped} 不该再留在英文包里`);
	}
});
await check("effect 覆盖样式 / 文案 / 插槽 / 已读 / remote / 标题行按钮 / 消息选择", async () => {
	assert.deepEqual(effects, [
		`${PKG}: style`,
		`${PKG}: dictionaries`,
		`${PKG}: slots`,
		`${PKG}: mark opened session as read`,
		`${PKG}: remote`,
		`${PKG}: header button`,
		`${PKG}: message selection`,
		`${PKG}: project menu`,
		`${PKG}: relink button`,
		`${PKG}: pinned shelf`
	]);
	assert.equal(calls.mounted, 1);
});
/**
 * descriptor 与宿主方法必须逐字对齐：内核客户端先按 `descriptor.parameters.length` 断言实参个数，
 * 再按位置把实参写进 `args[parameter.wire]`。少写一个参数，真机上第一次调用就抛
 * `client api: sessionMenu/writeExportFile expected 2 argument(s), got 3`（本轮真机验收前抓到的那条）。
 * 四套里只有这一项能在离线状态下发现它 —— 宿主侧的 `toString()` 正则只看宿主自己，看不到 descriptor。
 */
await check("七个 Remote 端点的 descriptor 与宿主方法形参逐字对齐（名字、顺序、个数）", async () => {
	assert.ok(mountContribution !== null, "挂载时插件应当把 contribution 交进来");
	const descriptors = mountContribution.descriptors;
	const host = readFileSync(new URL("../index.js", import.meta.url), "utf8");
	/** 从 index.js 上抄下每个被标记方法的形参名：`async writeExportFile(directory, fileName, content) {`。 */
	const hostParameters = new Map();
	for (const match of host.matchAll(/markRemoteMethod\(SessionMenuService\.prototype, "([^"]+)"\);/g)) {
		const name = match[1];
		const signature = new RegExp(`\\n  (?:async )?${name}\\(([^)]*)\\) \\{`).exec(host);
		assert.ok(signature !== null, `index.js 里找不到 ${name} 的方法签名`);
		hostParameters.set(
			name,
			signature[1]
				.split(",")
				.map((part) => part.trim().split(/[\s=]/)[0])
				.filter((part) => part !== "")
		);
	}
	assert.equal(descriptors.length, hostParameters.size, "标记了几个方法就该有几条端点");
	for (const descriptor of descriptors) {
		assert.ok(hostParameters.has(descriptor.method), `${descriptor.method} 在宿主侧没有被标记`);
		assert.deepEqual(
			descriptor.parameters.map((parameter) => parameter.wire),
			hostParameters.get(descriptor.method),
			`${descriptor.method} 的 wire 名与顺序必须与 index.js 的形参一一对应`
		);
	}
	/* 形参个数就是内核会断言的实参个数，逐个点一遍，别让「少一个参数」这类改动只靠上面那条对齐断言兜。 */
	for (const descriptor of descriptors) {
		assert.equal(typeof services.remote.sessionMenu[descriptor.method], "function", `${descriptor.method} 的替身要在位`);
	}
});

console.log("# 3. 组件渲染");
await check("五个菜单项都能渲染", async () => {
	for (const id of [
		"session-menu-mark-unread",
		"session-menu-copy",
		"session-menu-reveal",
		"session-menu-open-with",
		"session-menu-delete"
	]) {
		const element = render(id, menuProps);
		assert.ok(element !== null && element !== void 0, `${id} 不应返回空`);
	}
});

/** 记录菜单关闭调用，用来验证二级面板里选中后会不会把父菜单收掉。 */
const closeCalls = [];
const submenuProps = { ...menuProps, useMenuOpenState: () => [true, (open) => closeCalls.push(open)] };

/**
 * 打开二级面板：模拟指针进入触发行并重渲染（替身的 setState 不会自动触发重渲染）。
 * @param id - 菜单项注册 id。
 * @param renderHere - 用哪个实例渲染（默认主实例；隔离实例的存储是独立的，二级开关用例要用它）。
 * @returns `{ trigger, bridge, panel, items }`。
 */
/** 复制 / 删除这类菜单项外层是 Fragment（自绘分隔线 + 触发项），取真正的触发组件。 */
const unwrapTrigger = (element) => {
	if (element === null || element.type !== React.Fragment) return { separator: null, element };
	const [separator, inner] = element.props.children;
	return { separator, element: inner };
};

const openSubmenu = (id, renderHere = render) => {
	// 菜单项组件只是把 props 转给 SubmenuMenuItem，替身不递归渲染，所以这里手动往下走一层。
	const { separator, element: outer } = unwrapTrigger(renderHere(id, submenuProps));
	const mount = () => renderComponent(outer.type, outer.props);
	const host = mount();
	host.props.onPointerEnter();
	const opened = mount();
	const trigger = opened.props.children[0];
	const fragment = opened.props.children[1];
	assert.equal(fragment.type, React.Fragment, "打开后应渲染二级面板");
	const [bridge, panel] = fragment.props.children;
	return { separator, trigger, bridge, panel, items: panel.props.children };
};

/**
 * 「复制」这一组的菜单行。两条及以上是个二级菜单，只剩一条时我们把它拍平成普通行（少一次点击），
 * 所以两种形状都要能读：SubmenuMenuItem 的 props 里有 items，普通行的没有。
 */
const copyRows = (renderHere = render) => {
	const element = renderHere("session-menu-copy", submenuProps);
	if (element === null) return null;
	const { element: inner } = unwrapTrigger(element);
	/* 拍平成普通行时，unwrapTrigger 拿到的那层就是行本身；二级菜单要像 openSubmenu 那样再往下走一层，
	   否则拿到的是 items 描述对象而不是渲染出来的行。 */
	if (!Array.isArray(inner.props.items)) return [inner];
	return openSubmenu("session-menu-copy", renderHere).items;
};
/** 同上，只取每行的文字。 */
const copyLabels = (renderHere) => copyRows(renderHere)?.map((row) => row.props.children);

await check("分组分隔线是自绘的 1px 线，且位于复制与删除两项之前", async () => {
	for (const id of ["session-menu-copy", "session-menu-delete"]) {
		const { separator } = unwrapTrigger(render(id, submenuProps));
		assert.ok(separator !== null, `${id} 前面应有分隔线`);
		const line = renderComponent(separator.type, separator.props); // 分隔线本身是个组件，渲染出真正的 div
		assert.equal(line.type, "div");
		assert.equal(line.props.className, "dsm-sep");
		assert.equal(line.props.role, "separator");
	}
	const plain = unwrapTrigger(render("session-menu-reveal", submenuProps));
	assert.equal(plain.separator, null, "普通项不该带分隔线");
});

await check("打开方式只列开发工具（真机同款夹具：5 项、噪声 0）", async () => {
	// 应用列表是异步取的（useApplications → loadApplications），先渲染一轮让结果落地
	render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	const { trigger, bridge, panel, items } = openSubmenu("session-menu-open-with");
	assert.equal(trigger.props["aria-haspopup"], "menu");
	assert.equal(trigger.props.children[1].props.children, "menu.openWithTitle");
	assert.equal(bridge.props.className, "dsm-submenu-bridge");
	assert.equal(panel.props.className, "dsm-submenu");
	assert.equal(panel.props.role, "menu");
	/* 顺序：系统默认应用 → 宿主探测的开发者清单（IDE → AI 助手 → 终端）。
	   系统列表里的 Claude / ChatGPT 与清单同路径，靠 id 去重只留一项。

	   应用名这里走的是**字典键**而不是宿主报的 `name`：夹具里终端那条的 `name` 写的是「终端」
	   （真实机器上 macOS 就是这么报的，跟随系统语言而非界面语言），断言证明我们没用它。 */
	assert.deepEqual(items.map((item) => item.props.children), [
		'menu.openWith|{"name":"app.finder"}',
		'menu.openWith|{"name":"Xcode"}',
		'menu.openWith|{"name":"Claude"}',
		'menu.openWith|{"name":"ChatGPT"}',
		'menu.openWith|{"name":"app.terminal"}'
	]);
	const labels = items.map((item) => String(item.props.children)).join("|");
	assert.equal(labels.includes("终端"), false, "终端应走 app.terminal 字典，而不是 macOS 报的中文名");
	assert.equal(labels.includes("访达"), false, "访达应走 app.finder 字典，而不是 macOS 报的中文名");
	assert.equal(labels.includes('"name":"Xcode"'), true, "字典里没有的应用用 .app 文件名，与系统语言无关");
	/* 「打开方式」的语义是「换个工具继续写代码」：系统注册表里的代理 / 解压 / 其它聊天类一律不列。
	   Claude / ChatGPT 是例外 —— 它们真能接住文件夹（Info.plist 里声明了 public.folder），
	   所以由宿主的开发者清单显式带进来，而不是靠系统列表过滤。 */
	for (const noise of ["Shadowrocket", "归档实用工具", "图书"]) {
		assert.equal(items.map((item) => String(item.props.children)).join("|").includes(noise), false, `${noise} 不该出现在打开方式里`);
	}
	/* 2026-10-16 把 Trae 从默认清单和名字正则里都删掉了：它注册过 public.folder，
	   所以这条同时守住「清单删掉后不会从系统列表那条补充通道溜回来」。 */
	assert.equal(items.map((item) => String(item.props.children)).join("|").includes("TRAE"), false, "TRAE CN 已从默认清单移除，不该再从系统列表冒出来");
	/* WorkBuddy 同样注册过 public.folder、也在下面那张系统列表里，但名字不命中 DEVELOPER_APP_NAME 正则，
	   所以从宿主清单删掉就等于彻底不出现 —— 这条守住它不会从补充通道溜回来。 */
	assert.equal(items.map((item) => String(item.props.children)).join("|").includes("WorkBuddy"), false, "WorkBuddy 已从默认清单移除，不该再从系统列表冒出来");
	assert.equal(items.filter((item) => String(item.props.children).includes("Claude")).length, 1, "两张表都有 Claude，靠 id 去重后只该剩一项");
	// 应用图标：系统默认项没有图标（官方返回 null）→ 退回通用箭头；开发者清单里的应用各自用自己的图标
	const icons = items.map((item) => item.props.icon);
	assert.equal(icons[0].type, primitives.IconRightUpOutlineRegular, "无图标的应用退回箭头图标");
	assert.equal(icons[1].type, "img", "有图标的应用渲染 <img>");
	assert.equal(icons[1].props.className, "dsm-app-icon");
	assert.equal(icons[1].props.src, "data:image/png;base64,XC");
	assert.equal(icons[1].props.alt, "");
	assert.equal(icons[2].props.src, "data:image/png;base64,CLAUDE");
	assert.equal(icons[4].props.src, "data:image/png;base64,TERM");
	assert.equal(icons.every((icon) => icon.type === "img" || icon.type === primitives.IconRightUpOutlineRegular), true);
});
await check("点开发者应用走自建入口（open -a，不校验注册表），点系统应用仍走官方入口", async () => {
	render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	const { items } = openSubmenu("session-menu-open-with");
	// 终端没有向 Launch Services 注册，只能走插件自己的宿主方法
	items[4].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.openedWith.at(-1), { path: "$WORKSPACE", application: "/System/Applications/Utilities/Terminal.app" });
	assert.deepEqual(closeCalls, [false]);
	// 访达这类确实注册过的应用，继续用官方 Remote（它会校验注册表）
	const openedBefore = calls.opened.length;
	items[0].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.equal(calls.opened.length, openedBefore + 1);
	assert.deepEqual(calls.opened.at(-1), { path: "$WORKSPACE", application: "/System/Library/CoreServices/Finder.app" });
});
await check("打开失败：宿主没给错误码时原样显示原文（比如 macOS 的话）", async () => {
	openWithFailure = { ok: true, value: { ok: false, opened: false, error: "The application can't be opened." } };
	const { items } = openSubmenu("session-menu-open-with");
	items[4].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const toast = render("session-menu-open-toast", { t });
	assert.ok(toast !== null, "失败后必须出现提示 —— 改之前这里是静默的，用户只看到「点了没反应」");
	assert.equal(toast.type, primitives.Toast);
	assert.equal(toast.props.text, 'open.failedWith|{"message":"The application can\'t be opened."}');
	assert.equal(toast.props.icon.type, primitives.IconWarningOutlineRegular);
	toast.props.onDone();
	assert.equal(render("session-menu-open-toast", { t }), null, "提示淡出后应自己清掉");
	openWithFailure = null;
});
await check("打开失败：宿主给了错误码就翻成当前语言，不显示英文原文", async () => {
	openWithFailure = { ok: true, value: { ok: false, opened: false, code: "path-unverified", error: "path has no verified host path" } };
	const { items } = openSubmenu("session-menu-open-with");
	items[4].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const toast = render("session-menu-open-toast", { t });
	assert.equal(toast.props.text, 'open.failedWith|{"message":"host.pathUnverified"}', "应该拿 code 去查字典，而不是把宿主那句英文摊给用户");
	toast.props.onDone();
	openWithFailure = null;
});
await check("打开失败：协议层失败（外层 ok:false）→ 提示里带 error.message", async () => {
	openWithFailure = { ok: false, error: new Error("client api: Remote method is no longer mounted") };
	const { items } = openSubmenu("session-menu-open-with");
	items[4].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const toast = render("session-menu-open-toast", { t });
	assert.equal(toast.props.text, 'open.failedWith|{"message":"client api: Remote method is no longer mounted"}');
	toast.props.onDone();
	openWithFailure = null;
});
await check("打开失败：官方入口（在访达中显示）失败也会提示", async () => {
	openPathFailure = { ok: false, error: new Error("path has no verified host path") };
	render("session-menu-reveal", menuProps).props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const toast = render("session-menu-open-toast", { t });
	assert.equal(toast.props.text, 'open.failedWith|{"message":"path has no verified host path"}');
	toast.props.onDone();
	openPathFailure = null;
});
await check("打开成功时不出提示", async () => {
	const { items } = openSubmenu("session-menu-open-with");
	items[4].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.equal(render("session-menu-open-toast", { t }), null, "成功时不该有任何提示");
});
await check("未读前不显示行首点，标记后显示蓝点", async () => {
	const mark = render("session-menu-unread-mark", { sessionId: "s1", t });
	assert.equal(mark, null);
	render("session-menu-mark-unread", menuProps).props.onSelect();
	const marked = render("session-menu-unread-mark", { sessionId: "s1", t });
	assert.ok(marked !== null);
	assert.equal(JSON.stringify(marked).includes("dsm-dot"), true);
});
await check("复制二级面板里两项各自写剪贴板", async () => {
	const { items } = openSubmenu("session-menu-copy");
	assert.equal(items.length, 2, "会话 ID 与工作目录各一项");
	assert.equal(items[0].props.children, "menu.copyId");
	assert.equal(items[1].props.children, "menu.copyPath");
	items[0].props.onSelect();
	items[1].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(clipboardWrites, ["s1", "$WORKSPACE"]);
});
await check("悬浮卡补充工作目录 / 报错 / 未读", async () => {
	const idle = JSON.stringify(render("session-menu-hover-info", { sessionId: "s1", t }));
	assert.equal(idle.includes("$WORKSPACE"), true, "应显示工作目录");
	assert.equal(idle.includes("hover.unread"), true, "应显示未读标记");
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: "capacity" } };
	/* 报错行本身是个组件（行尾还挂着「复制报错」按钮），替身不递归渲染，所以手动往下走一层。 */
	const errorLine = render("session-menu-hover-info", { sessionId: "s1", t }).props.children.find((node) => node.props.key === "error");
	const failed = JSON.stringify(renderComponent(errorLine.type, errorLine.props));
	assert.equal(failed.includes("status.errorWith"), true, "应带上错误原因");
	assert.equal(failed.includes("capacity"), true, "错误原因应原样带出");
});
await check("「在访达中显示」用行上的 cwd 调官方 Remote", async () => {
	render("session-menu-reveal", menuProps).props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.opened.at(-1), { path: "$WORKSPACE" });
});
await check("「在访达中显示」这句标签跟着宿主平台走（宿主报 darwin → 访达）", async () => {
	/*
	 * 平台只在插件挂载 Remote 时问一次并常驻，所以这里只能验当前那一次拿到的值；
	 * Windows / Linux 两个分支是同表查键，由上面的「中英文案键完全对齐」兜住键都存在。
	 */
	assert.equal(hostPlatformValue, "darwin", "本用例的前提是宿主 stub 报 darwin");
	assert.equal(render("session-menu-reveal", menuProps).props.children, "menu.revealFinder");
});
await check("报错投影亮红点", async () => {
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: "capacity" } };
	const mark = render("session-menu-unread-mark", { sessionId: "s1", t });
	assert.equal(JSON.stringify(mark).includes("error"), true);
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "idle", message: "" } };
});

console.log("# 4. 归档行删除按钮 → 确认弹窗 → 真删");
const clickDelete = () => {
	const tooltip = render("session-menu-row-delete", { sessionId: "s1", displayTitle: "会话一", t });
	const button = tooltip.props.children;
	let stopped = false;
	button.props.onClick({ stopPropagation: () => { stopped = true; } });
	return stopped;
};
await check("归档行渲染垃圾桶按钮且阻止冒泡", async () => {
	assert.equal(clickDelete(), true);
});
await check("弹窗宿主随后渲染出确认表单（无勾选框）", async () => {
	const host = render("session-menu-delete-dialog", { t });
	assert.ok(host !== null, "打开请求后应渲染弹窗");
	// 嵌套组件也要走 hooks 运行时（否则它的 useState 拿不到当前组件）
	const form = renderComponent(host.type, host.props);
	assert.equal(form.type, primitives.Modal);
	const labels = JSON.stringify(form.props).includes("delete.confirm");
	assert.equal(labels, true);
	assert.equal("checkbox" in form.props, false);
	globalThis.__form = form;
});
await check("点确认 → 调宿主 deleteSession → 关弹窗并清未读", async () => {
	const form = globalThis.__form;
	const [cancelButton, confirmButton] = form.props.footer.props.children;
	assert.equal(cancelButton.props.children, "delete.cancel");
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.deleted, ["s1"]);
	const host = render("session-menu-delete-dialog", { t });
	assert.equal(host, null, "删除成功后弹窗应关闭");
	const mark = render("session-menu-unread-mark", { sessionId: "s1", t });
	assert.equal(mark, null, "删除后该行的未读标记应被清掉");
});

await check("删掉主视图那个会话时把主视图归位（非主视图不动）", async () => {
	assert.equal(calls.clearedMain, 0, "上一步删的是非主视图会话，不该动主视图");
	rows.s1.retainedBy = { mainView: 1 };
	clickDelete();
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const [, confirmButton] = form.props.footer.props.children;
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(calls.clearedMain, 1, "主视图会话被删后应调用 uiWorkspace.clearMain");
	assert.deepEqual(calls.deleted, ["s1", "s1"]);
	rows.s1.retainedBy = { mainView: 0 };
});

await check("删除失败（宿主内层 ok:false）时留在弹窗里报错，不静默关掉", async () => {
	deleteFailure = { ok: true, value: { ok: false, removed: false, code: "session-id-required", error: "session id is required" } };
	clickDelete();
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const [, confirmButton] = form.props.footer.props.children;
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.ok(render("session-menu-delete-dialog", { t }) !== null, "失败时弹窗必须留着");
	const after = renderComponent(host.type, host.props);
	assert.equal(after.props.children[2].props.children, 'delete.failedWith|{"message":"host.sessionIdRequired"}', "宿主报的是码，这里应是当前语言的句子");
	deleteFailure = null;
	// 收尾：再点一次确认（这次会成功），把弹窗关掉，免得影响后面的用例
	const [, retry] = after.props.footer.props.children;
	retry.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(render("session-menu-delete-dialog", { t }), null, "重试成功后弹窗应关闭");
});
await check("删不掉磁盘目录（remove-failed）时同样留在弹窗里，报的是翻译过的原因", async () => {
	deleteFailure = { ok: true, value: { ok: false, removed: false, code: "remove-failed", error: 'directory "x" came back after removal' } };
	clickDelete();
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const [, confirmButton] = form.props.footer.props.children;
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	const after = renderComponent(host.type, host.props);
	assert.equal(after.props.children[2].props.children, 'delete.failedWith|{"message":"host.removeFailed"}', "应翻成当前语言，而不是摊出宿主那句英文");
	deleteFailure = null;
	// 收尾：重试一次让它删成功，把弹窗关掉
	const [, retry] = after.props.footer.props.children;
	retry.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(render("session-menu-delete-dialog", { t }), null, "重试成功后弹窗应关闭");
});

await check("债 5：子会话没删干净时报出数量，弹窗不静默关掉（父会话已经没了）", async () => {
	deleteFailure = { ok: true, value: { ok: true, removed: true, error: "", failed: 2 } };
	clickDelete();
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const [, confirmButton] = form.props.footer.props.children;
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.ok(render("session-menu-delete-dialog", { t }) !== null, "有子会话没删掉时弹窗要留着报数，不能当成全删干净");
	const after = renderComponent(host.type, host.props);
	assert.equal(after.props.children[1].props.children, 'delete.partial|{"done":1,"failed":2}', "报的是「有 2 个子会话没删掉」，不是归档那句");
	deleteFailure = null;
	// 收尾：再点一次确认（这次没有失败的子会话），把弹窗关掉
	const [, retry] = after.props.footer.props.children;
	retry.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(render("session-menu-delete-dialog", { t }), null, "failed 缺席时仍然是干净的成功，弹窗应关闭");
});

console.log("# 5. 删除所有已归档会话（标题行按钮）");
/** 换归档集与当前可见的会话行，再推一次工作区列表 —— 等价于真实页面里列表刷新后按钮重新同步。 */
const setArchivedView = (archivedIds, visibleIds) => {
	workspacesSnapshot = { archivedSessionIds: archivedIds, pinnedSessionIds: [] };
	visibleSessionRows = visibleIds.map((id) => {
		const row = new FakeNode("div");
		row.setAttribute("data-row-key", `session:${id}`);
		return row;
	});
	publishWorkspaces();
};
/** 一个工作区行（项目行）：结构与内核一致 —— 标题文本 + 右侧动作区，动作区第一个按钮就是 ⋯。 */
const makeWorkspaceRow = (workspaceId) => {
	const row = new FakeNode("div");
	row.setAttribute("data-row-key", `workspace:${workspaceId}`);
	const text = new FakeNode("span");
	text.className = "JoiKIa_projectText";
	const title = new FakeNode("span");
	title.className = "JoiKIa_title";
	title.textContent = workspaceId;
	text.appendChild(title);
	const actions = new FakeNode("span");
	actions.className = "JoiKIa_rowActions";
	const trigger = new FakeNode("button");
	trigger.setAttribute("aria-label", "actions.workspace.aria");
	actions.appendChild(trigger);
	const newSession = new FakeNode("button");
	actions.appendChild(newSession);
	row.appendChild(text);
	row.appendChild(actions);
	actions.onQuery = (selector) => (selector === "button" ? trigger : null);
	row.onQuery = (selector) => {
		if (selector.includes("rowActions")) return actions;
		if (selector.includes("projectText")) return text;
		if (selector.includes("dsm-project-pin")) {
			return text.children.find((node) => String(node.className).includes("dsm-project-pin")) ?? null;
		}
		if (selector.includes("dsm-relink-button")) {
			return actions.children.find((node) => String(node.className).includes("dsm-relink-button")) ?? null;
		}
		return null;
	};
	return { row, trigger, newSession, text, title, actions };
};
/**
 * 换一份项目列表：快照里的 `items` 是排序与菜单取数据的唯一来源，DOM 只管钉标记。
 * @param items - `[{ workspaceId, path, title, sessionIds }]`。
 * @param archivedIds - 归档集。
 * @returns 造出来的行（`[{ row, trigger, ... }]`），顺序与 items 一致。
 */
const setProjectView = (items, archivedIds = [], pinnedIds = []) => {
	const built = items.map((item) => makeWorkspaceRow(item.workspaceId));
	workspacesSnapshot = { archivedSessionIds: archivedIds, pinnedSessionIds: pinnedIds, items, state: "ready" };
	visibleWorkspaceRows = built.map((entry) => entry.row);
	publishWorkspaces();
	return built;
};
const headerButton = () => headerRow.children.find((node) => node.getAttribute("data-session-menu-header") !== null);
await check("归档视图里标题行出现按钮：阻止冒泡、提示带数量、打开的是批量弹窗", async () => {
	setArchivedView(["s1"], ["s1"]);
	const button = headerButton();
	assert.ok(button !== void 0, "归档视图里标题行应出现批量删除按钮");
	assert.equal(button.style.display, "", "归档视图里应当可见");
	assert.match(button.title, /deleteArchivedCount/);
	assert.equal(button.getAttribute("aria-label"), button.title);
	assert.equal(button.getAttribute("data-tone"), "danger");
	let stopped = false;
	button.emit("click", { stopPropagation: () => { stopped = true; } });
	assert.equal(stopped, true, "点按钮不该把事件冒泡给会话行");
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const text = JSON.stringify(form.props);
	assert.equal(text.includes("delete.archivedTitle"), true);
	assert.equal(text.includes("delete.archivedDesc"), true);
	assert.equal(text.includes("delete.archivedConfirm"), true);
	assert.equal(text.includes("delete.title"), false, "批量删除不该复用单条删除的文案");
});
await check("点「全部删除」→ 调宿主 deleteSessions → 关弹窗", async () => {
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const [, confirmButton] = form.props.footer.props.children;
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.bulkDeleted, [["s1"]]);
	assert.equal(render("session-menu-delete-dialog", { t }), null, "批量删除成功后弹窗应关闭");
});
await check("批量部分失败时报出「已删除 x 个，y 个失败」，并把弹窗留着", async () => {
	setArchivedView(["s1"], ["s1"]);
	headerButton().emit("click", { stopPropagation: () => {} });
	deleteFailure = { ok: true, value: { ok: true, deleted: 1, failed: 1, error: "1 session(s) could not be deleted" } };
	const host = render("session-menu-delete-dialog", { t });
	const form = renderComponent(host.type, host.props);
	const [, confirmButton] = form.props.footer.props.children;
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.ok(render("session-menu-delete-dialog", { t }) !== null, "部分失败时弹窗应留着报数");
	const after = renderComponent(host.type, host.props);
	assert.equal(after.props.children[1].props.children, 'delete.archivedPartial|{"done":1,"failed":1}');
	deleteFailure = null;
	const [, retry] = after.props.footer.props.children;
	retry.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(render("session-menu-delete-dialog", { t }), null);
});
await check("归档行的右键菜单里也有批量删除项，未归档行没有", async () => {
	const item = render("session-menu-delete-archived", menuProps);
	assert.ok(item !== null, "已归档的会话应出现批量删除项");
	assert.equal(item.props.children, "menu.deleteArchived");
	assert.equal(item.props.danger, true);
	workspacesSnapshot = { archivedSessionIds: [], pinnedSessionIds: [] };
	assert.equal(render("session-menu-delete-archived", menuProps), null, "未归档的会话不该出现批量删除项");
	workspacesSnapshot = { archivedSessionIds: ["s1"], pinnedSessionIds: [] };
});
await check("视图里还有未归档的会话时，标题行按钮隐身", async () => {
	setArchivedView(["s1"], ["s1", "s2"]);
	assert.equal(headerButton().style.display, "none");
});
await check("一个归档会话都没有时，标题行按钮隐身", async () => {
	setArchivedView([], ["s2"]);
	assert.equal(headerButton().style.display, "none");
});
await check("标题行不在了（侧边栏收起）时，按钮从 DOM 里摘掉", async () => {
	setArchivedView(["s1"], ["s1"]);
	assert.equal(headerButton().style.display, "");
	headerPresent = false;
	publishWorkspaces();
	assert.equal(headerButton(), void 0, "找不到锚点时应把按钮摘掉");
	headerPresent = true;
	publishWorkspaces();
	assert.ok(headerButton() !== void 0, "锚点回来后应重新挂上");
});
await check("债 7：同名的 jobs 表头不会被挂上按钮（锚点必须是「同板块里有会话行的表头」）", async () => {
	setArchivedView(["s1"], ["s1"]);
	assert.ok(headerButton() !== void 0, "工作区表头里应有按钮");
	assert.equal(jobsHeaderRow.children.some((node) => node.getAttribute("data-session-menu-header") !== null), false, "jobs 面板的表头不该有我们的按钮");
	/* 工作区表头不在、jobs 表头在：按钮应该消失，而不是退而求其次挂进 jobs 菜单。 */
	headerPresent = false;
	publishWorkspaces();
	assert.equal(jobsHeaderRow.children.length, 0, "按钮不许被搬进 jobs 菜单");
	/* 表头在、板块里却没有会话行：同样不挂（真实页面里 jobs 菜单就是这样）。 */
	headerPresent = true;
	const savedRows = visibleSessionRows;
	visibleSessionRows = [];
	publishWorkspaces();
	assert.equal(jobsHeaderRow.children.length, 0, "找不到工作区表头时不许挂到 jobs 菜单里");
	assert.equal(headerButton(), void 0, "没有会话行就不该有锚点");
	visibleSessionRows = savedRows;
	publishWorkspaces();
	assert.ok(headerButton() !== void 0, "会话行回来后按钮应重新挂上");
});
await check("卸载时移除按钮并断开观察器", async () => {
	for (const cleanup of cleanups) cleanup();
	assert.equal(headerButton(), void 0);
	assert.equal(observers.length > 0 && observers.every((observer) => observer.disconnected), true);
});

console.log("# 6. 设置区块（settings.section）与逐项开关");

/**
 * 设置区块的注册 id；八个开关的键与小节里的顺序一致。
 * 键名同时是 `client.js` 里 `ITEM_KEYS` 的契约：少一个就意味着有一项功能永远关不掉。
 */
const SETTINGS_ID = "session-menu";
const SWITCH_KEYS = ["markUnread", "copy", "export", "reveal", "openWith", "delete", "deleteArchived", "statusDots", "hoverInfo", "projectMenu"];
/** 开关的存储键：测试直接读它验持久化。 */
const ITEMS_KEY = "dsh.session-menu.items.v1";
/**
 * 二级开关的存储键：与一级那份**分开**存，旧版本插件重写 items.v1 时不会把它抹掉。
 * 键名同时是 `client.js` 里 `CHILDREN_KEY` 的契约。
 */
const CHILDREN_KEY = "dsh.session-menu.itemChildren.v1";

/**
 * 按属性在渲染树里找一个节点（替身不提交 DOM，只能自己走树）。
 * @param element - 根元素。
 * @param attr - 属性名。
 * @param value - 属性值。
 * @returns 命中的元素，或 undefined。
 */
const findByAttr = (element, attr, value) => {
	if (element === null || typeof element !== "object") return void 0;
	if (element.props?.[attr] === value) return element;
	const children = element.props?.children;
	for (const child of Array.isArray(children) ? children : [children]) {
		const hit = findByAttr(child, attr, value);
		if (hit !== void 0) return hit;
	}
	return void 0;
};

/**
 * 取一个节点的子节点数组：与真实 React 一致，只有一个子节点时 `props.children` 不是数组。
 * @param element - 父元素。
 * @returns 子节点数组（没有子节点时为空数组）。
 */
const childNodes = (element) => {
	const children = element.props?.children;
	if (children === void 0 || children === null) return [];
	return Array.isArray(children) ? children : [children];
};

/**
 * 渲染设置区块并取出八行开关。
 * @param renderSection - 用哪个实例渲染（主实例或某个隔离实例）。
 * @returns `[{ key, row, control }]`。
 */
const readSettings = (renderSection) => {
	const section = renderSection(SETTINGS_ID, { t });
	assert.equal(section.type, "section");
	const rows = [];
	for (const key of SWITCH_KEYS) {
		const row = findByAttr(section, "data-session-menu-setting", key);
		assert.ok(row !== void 0, `设置区块里缺 ${key} 这一行`);
		const control = row.props.children[1];
		assert.equal(control.type, primitives.Switch, `${key} 应渲染官方 Switch`);
		rows.push({ key, row, control });
	}
	return rows;
};

/** 翻动主实例的某个开关（每次都重新渲染设置区块，不拿过期节点）。 */
const toggleSetting = (key, enabled) => {
	const row = readSettings(render).find((entry) => entry.key === key);
	row.control.props.onChange(enabled);
};

/**
 * 假 localStorage。
 * @param stored - 预置在开关那个键下的原文（脏数据用例直接塞别的字符串）。
 * @param fail - true 时读写都抛错（隐私模式 / 配额用尽）。
 * @param childStored - 预置在二级开关那个键下的原文（undefined 表示这台机器没有二级记录）。
 */
function fakeStorage(stored, fail = false, childStored) {
	const map = new Map();
	if (stored !== void 0) map.set(ITEMS_KEY, String(stored));
	if (childStored !== void 0) map.set(CHILDREN_KEY, String(childStored));
	return {
		getItem: (key) => {
			if (fail) throw new Error("storage is not available");
			return map.has(key) ? map.get(key) : null;
		},
		setItem: (key, value) => {
			if (fail) throw new Error("storage is not available");
			map.set(key, String(value));
		},
		removeItem: (key) => map.delete(key),
		/** 读回某个键的原文（断言持久化用）。 */
		raw: (key) => (map.has(key) ? map.get(key) : null)
	};
}

/**
 * 装上假 localStorage，并在 restore() 里还原：插件在工厂期读一次存储，之后只在写的时候回头看。
 * @param raw - 预置的原文，undefined 表示这台机器没有 localStorage。
 * @param fail - true 时读写都抛错。
 * @param childRaw - 预置的二级开关原文。
 */
function useStorage(raw, fail = false, childRaw) {
	const previous = globalThis.localStorage;
	const storage = raw === void 0 && fail === false && childRaw === void 0 ? void 0 : fakeStorage(raw, fail, childRaw);
	if (storage === void 0) delete globalThis.localStorage;
	else globalThis.localStorage = storage;
	return {
		storage,
		restore: () => {
			if (previous === undefined) delete globalThis.localStorage;
			else globalThis.localStorage = previous;
		}
	};
}

/** 隔离实例用到的替身 require：只认 seed 表里的两个包。 */
const requireStub = (name) => {
	if (name === "react") return React;
	if (name === "@deepseek-ai/dsh-client-ui-primitives") return primitives;
	throw new Error(`unexpected require: ${name}`);
};

let instanceSeq = 0;
/**
 * Isolated instances booted so far and not unmounted yet.
 *
 * Every instance installs a row-checkbox observer on document.body, and section 12 counts the checkboxes
 * on a single row, so instances left over from earlier cases must be unmounted before that section runs.
 */
const liveInstances = [];
/** Unmount every isolated instance still alive (called at the top of section 12). */
const unmountLiveInstances = () => {
	for (const instance of [...liveInstances]) instance.unmount();
};
/**
 * 用一份全新的 localStorage 启动同一个 bundle 的第二个实例。
 *
 * 模块缓存按 URL 区分（`?case=N`），所以每个实例都有自己的开关存储、注册表与 effect 清理函数；
 * 服务替身仍共用主实例那一份（sessions / workspaces / remote 的夹具本来就是只读共享的）。
 *
 * @param raw - 预置的存储原文，undefined 表示没有记录。
 * @param fail - true 时存储读写都抛错。
 * @param childRaw - 预置的二级开关原文。
 * @returns 隔离实例的注册表、渲染器与卸载函数。
 */
async function bootInstance(raw, fail = false, childRaw) {
	const { storage, restore } = useStorage(raw, fail, childRaw);
	/* 每个实例都换一块干净的 body：真页面上一个插件只挂一次，替身里多个实例共用 body 会互相看见对方的监听。 */
	const previousBody = globalThis.document?.body;
	if (previousBody !== void 0 && previousBody !== null && typeof globalThis.document === "object") globalThis.document.body = new FakeNode("body");
	try {
		await import(`../client.js?case=${instanceSeq += 1}`);
		const spec = loaded[loaded.length - 1];
		const moduleExports2 = spec.factory(requireStub);
		const regs = [];
		const disposers = [];
		moduleExports2.apply({
			effect: (fn) => {
				const cleanup = fn();
				if (typeof cleanup === "function") disposers.push(cleanup);
				return typeof cleanup === "function" ? cleanup : () => {};
			},
			locale: { register: () => {}, bind: () => t },
			slots: {
				register: (registration, Component) => ({ ...registration, Component }),
				inject: (key, generator) => {
					collectRegistrations(generator, regs);
				},
				/** 与主实例同源：内核自己注册的菜单行。 */
				entriesOfSlot: (key) => (key === "sidebar.workspaces.session.menu.item" ? nativeMenuEntries : [])
			},
			get: (name) => ctx.get(name)
		});
		await new Promise((resolve) => setTimeout(resolve, 5));
		const handle = {
			exports: moduleExports2,
			storage,
			registrations: regs,
			render: (id, props) => renderComponent(regs.find((entry) => entry.id === id).Component, props),
			/** 卸载这个实例：跑掉它自己的 effect 清理函数。 */
			unmount: () => {
				for (const cleanup of disposers) cleanup();
				if (previousBody !== void 0 && previousBody !== null) globalThis.document.body = previousBody;
				const at = liveInstances.indexOf(handle);
				if (at >= 0) liveInstances.splice(at, 1);
			}
		};
		liveInstances.push(handle);
		return handle;
	} finally {
		restore();
	}
}

await check("设置区块按技能那套契约注册：name / id / order / label / locale", async () => {
	assert.equal(globalThis.localStorage, void 0, "本用例的前提是这台机器还没有开关记录");
	const entry = byId(SETTINGS_ID);
	assert.ok(entry !== void 0, "应注册一个 id 为 session-menu 的 settings.section 条目");
	assert.equal(entry.name, "settings.section");
	assert.equal(entry.order, 30);
	assert.equal(entry.locale, "session-menu");
	assert.equal(entry.label(), "settings.title", "导航标题必须走当前语言的字典，而不是写死的字符串");
	assert.equal(typeof entry.Component, "function");
});
await check("没有存储记录时十项全开（默认行为与加设置之前一致）", async () => {
	const switchRows = readSettings(render);
	assert.deepEqual(switchRows.map((entry) => entry.key), SWITCH_KEYS);
	for (const { key, control } of switchRows) assert.equal(control.props.checked, true, `${key} 默认应为开`);
	for (const id of [
		"session-menu-mark-unread",
		"session-menu-copy",
		"session-menu-reveal",
		"session-menu-open-with",
		"session-menu-delete",
		"session-menu-delete-archived",
		"session-menu-hover-info"
	]) {
		assert.ok(render(id, menuProps) !== null, `${id} 默认应在`);
	}
	assert.ok(render("session-menu-row-delete", { sessionId: "s1", displayTitle: "会话一", t }) !== null, "归档行的删除按钮默认应在");
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: "capacity" } };
	assert.ok(render("session-menu-unread-mark", { sessionId: "s1", t }) !== null, "行首状态点默认应在");
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "idle", message: "" } };
});
await check("关掉 markUnread：未读项不渲染，其它项不受影响，改回即恢复（不用重启）", async () => {
	/* 装一份空存储来收写入：插件在工厂期已经读过一次（那时没有存储），之后只在写的时候回头看。 */
	const { storage, restore } = useStorage("{}");
	try {
		/* 先造出一个未读标记：蓝点归 statusDots 管，关掉菜单项不该顺手把点也弄没。 */
		render("session-menu-mark-unread", menuProps).props.onSelect();
		assert.ok(render("session-menu-unread-mark", { sessionId: "s1", t }) !== null, "标记后行首应出现蓝点");
		toggleSetting("markUnread", false);
		assert.equal(render("session-menu-mark-unread", menuProps), null, "关掉后「标记为未读」应完全不渲染");
		for (const id of ["session-menu-copy", "session-menu-reveal", "session-menu-open-with", "session-menu-delete"]) {
			assert.ok(render(id, menuProps) !== null, `${id} 不该受 markUnread 影响`);
		}
		assert.ok(render("session-menu-unread-mark", { sessionId: "s1", t }) !== null, "未读蓝点归 statusDots 管，不该被 markUnread 关掉");
		toggleSetting("markUnread", true);
		assert.ok(render("session-menu-mark-unread", menuProps) !== null, "改回开后立即恢复");
		const persisted = JSON.parse(storage.raw(ITEMS_KEY));
		assert.equal(persisted.markUnread, true);
		assert.deepEqual(Object.keys(persisted).sort(), [...SWITCH_KEYS].sort(), "十一个键都要落盘");
	} finally {
		restore();
	}
});

await check("关掉 delete + deleteArchived：永久删除与批量删除都不渲染，且不残留多余分隔线", async () => {
	setArchivedView(["s1"], ["s1"]);
	toggleSetting("delete", false);
	toggleSetting("deleteArchived", false);
	assert.equal(render("session-menu-delete", menuProps), null, "「永久删除会话」应完全不渲染");
	assert.equal(render("session-menu-delete-archived", menuProps), null, "「删除所有已归档会话」应完全不渲染");
	assert.equal(render("session-menu-row-delete", { sessionId: "s1", displayTitle: "会话一", t }), null, "归档行上的永久删除按钮同属 delete");
	/* 删除项自带的那条分隔线长在它返回的 Fragment 里：返回 null 就一起没了，不会留下孤零零的一条线。 */
	assert.equal(JSON.stringify(render("session-menu-delete", menuProps)), "null");
	/* 反证：还在的复制那组，它自己的分隔线必须留着（别把「不留空壳」做成了「干掉所有分隔线」）。 */
	const { separator } = unwrapTrigger(render("session-menu-copy", submenuProps));
	assert.ok(separator !== null, "复制那组的分隔线不该被牵连");
	toggleSetting("delete", true);
	toggleSetting("deleteArchived", true);
	assert.ok(render("session-menu-delete", menuProps) !== null, "改回开后立即恢复");
	assert.ok(render("session-menu-delete-archived", menuProps) !== null, "改回开后立即恢复");
	assert.ok(render("session-menu-row-delete", { sessionId: "s1", displayTitle: "会话一", t }) !== null, "改回开后立即恢复");
});
await check("关掉 copy：带分隔线的二级菜单整组消失，不留孤零零的一条线", async () => {
	const before = unwrapTrigger(render("session-menu-copy", submenuProps));
	assert.ok(before.separator !== null, "前提：复制那组自带分隔线");
	toggleSetting("copy", false);
	assert.equal(render("session-menu-copy", submenuProps), null, "整组（含分隔线）都不该渲染");
	toggleSetting("copy", true);
	assert.ok(unwrapTrigger(render("session-menu-copy", submenuProps)).separator !== null, "改回开后分隔线应跟着回来");
});
await check("关掉 statusDots：行首的红点与蓝点都不渲染", async () => {
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: "capacity" } };
	assert.ok(render("session-menu-unread-mark", { sessionId: "s1", t }) !== null, "前提：报错时会亮红点");
	toggleSetting("statusDots", false);
	assert.equal(render("session-menu-unread-mark", { sessionId: "s1", t }), null, "红点不该渲染");
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "idle", message: "" } };
	assert.equal(render("session-menu-unread-mark", { sessionId: "s1", t }), null, "蓝点不该渲染");
	toggleSetting("statusDots", true);
	assert.ok(render("session-menu-unread-mark", { sessionId: "s1", t }) !== null, "改回开后立即恢复");
});
await check("关掉 hoverInfo：悬浮卡不再追加插件那几行", async () => {
	assert.ok(render("session-menu-hover-info", { sessionId: "s1", t }) !== null, "前提：悬浮卡里有插件那几行");
	toggleSetting("hoverInfo", false);
	assert.equal(render("session-menu-hover-info", { sessionId: "s1", t }), null, "关掉后不该再追加任何行");
	toggleSetting("hoverInfo", true);
	assert.ok(render("session-menu-hover-info", { sessionId: "s1", t }) !== null, "改回开后立即恢复");
});
await check("关掉 deleteArchived：标题行上的批量删除按钮从 DOM 里摘掉（不是隐藏）", async () => {
	setArchivedView(["s1"], ["s1"]);
	const instance = await bootInstance();
	assert.ok(headerButton() !== void 0, "新实例在归档视图里应把按钮挂上");
	assert.equal(headerButton().style.display, "");
	const toggleHere = (key, enabled) => {
		const entry = readSettings(instance.render).find((row) => row.key === key);
		entry.control.props.onChange(enabled);
	};
	toggleHere("deleteArchived", false);
	assert.equal(headerButton(), void 0, "关掉后按钮应离开 DOM，而不是留在那儿当空壳");
	toggleHere("deleteArchived", true);
	assert.ok(headerButton() !== void 0, "改回开后按钮回来");
	instance.unmount();
	assert.equal(headerButton(), void 0, "实例卸载后按钮也应摘掉");
});
await check("脏数据（不是 JSON / 值类型不对 / 读存储抛错）→ 退回全开且不崩", async () => {
	for (const raw of ["不是JSON", "null", JSON.stringify("字符串"), JSON.stringify([1, 2, 3]), JSON.stringify({ markUnread: "yes", copy: 0, reveal: null })]) {
		const instance = await bootInstance(raw);
		for (const { key, control } of readSettings(instance.render)) {
			assert.equal(control.props.checked, true, `${JSON.stringify(raw)} 下 ${key} 应退回默认（开）`);
		}
		assert.ok(instance.render("session-menu-mark-unread", menuProps) !== null, `${JSON.stringify(raw)} 下菜单不该整块消失`);
		instance.unmount();
	}
	/* 存储本身读不了（隐私模式）：同样退回全开，而且改开关时写失败也不能把界面弄崩。 */
	const broken = await bootInstance(void 0, true);
	assert.equal(readSettings(broken.render).every((entry) => entry.control.props.checked === true), true);
	readSettings(broken.render).find((entry) => entry.key === "copy").control.props.onChange(false);
	assert.equal(broken.render("session-menu-copy", menuProps), null, "写失败也要本次会话内立即生效");
	broken.unmount();
	/* 反过来：存了合法值就必须照做，别把「兜底」做成「一律忽略」。 */
	const stored = await bootInstance(JSON.stringify({ markUnread: false, copy: true }));
	const storedRows = readSettings(stored.render);
	assert.equal(storedRows.find((entry) => entry.key === "markUnread").control.props.checked, false);
	assert.equal(storedRows.find((entry) => entry.key === "copy").control.props.checked, true);
	assert.equal(stored.render("session-menu-mark-unread", menuProps), null);
	assert.ok(stored.render("session-menu-copy", menuProps) !== null);
	stored.unmount();
});
await check("十项全关：插件所有入口都不渲染，设置区块本身还在（否则再也开不回来）", async () => {
	for (const key of SWITCH_KEYS) toggleSetting(key, false);
	for (const id of [
		"session-menu-mark-unread",
		"session-menu-copy",
		"session-menu-reveal",
		"session-menu-open-with",
		"session-menu-delete",
		"session-menu-delete-archived",
		"session-menu-row-delete",
		"session-menu-hover-info",
		"session-menu-unread-mark"
	]) {
		assert.equal(render(id, menuProps), null, `${id} 应完全不渲染`);
	}
	const rows = readSettings(render);
	assert.equal(rows.every((entry) => entry.control.props.checked === false), true, "九个开关都应显示为关");
	for (const key of SWITCH_KEYS) toggleSetting(key, true);
	assert.equal(readSettings(render).every((entry) => entry.control.props.checked === true), true, "全部改回开后设置区块应跟着更新");
});
await check("十项全都长了一行说明，一行不少；整页不再有顶部说明段", async () => {
	const section = render(SETTINGS_ID, { t });
	assert.equal(findByAttr(section, "className", "dsm-settings-title").props.children, "settings.title");
	assert.equal(findByAttr(section, "className", "dsm-settings-desc"), void 0, "顶部那行说明应整段删掉");
	const rows = readSettings(render);
	assert.equal(rows.length, 10, "十项都要渲染出来");
	for (const { key, row } of rows) {
		const column = childNodes(row.props.children[0]);
		const hint = findByAttr(row, "className", "dsm-settings-hint");
		assert.equal(row.props.children[1].props.label, `settings.${key}.label`, `${key} 的标题`);
		assert.equal(column.length, 2, `${key} 应是标题 + 一行说明`);
		assert.equal(hint, column[1], `${key} 的说明行应在标题下面`);
		assert.equal(hint.props.children, `settings.${key}.hint`, `${key} 的说明要取自己的键`);
		const expectedTitle = key === "openWith" || key === "copy" ? "dsm-settings-label-row" : "dsm-settings-label";
		assert.equal(column[0].props.className, expectedTitle, `${key} 的标题仍是原来那个节点`);
	}
});

console.log("# 7. 设置导航图标（走公开的 settings.section.icon 插槽）");

await check("图标注册在 settings.section.icon 上，id 与设置区一致，按 size 出方块", async () => {
	const instance = await bootInstance();
	const entry = instance.registrations.find((item) => item.name === "settings.section.icon");
	assert.ok(entry !== void 0, "应注册 settings.section.icon，而不是改 DOM");
	assert.equal(entry.id, "session-menu", "id 必须等于设置区的 id，内核按它配对");
	assert.equal(entry.order, 30, "顺序跟随设置区");
	assert.equal(typeof entry.Component, "function", "要交出图标组件");
	const icon = entry.Component({ size: 18, active: true });
	assert.equal(icon.props.className, "dsm-settings-nav-glyph");
	assert.equal(icon.props["aria-hidden"], "true");
	assert.deepEqual(icon.props.style, { width: "18px", height: "18px" }, "尺寸跟随内核给的 size");
	const fallback = entry.Component({});
	assert.deepEqual(fallback.props.style, { width: "16px", height: "16px" }, "没给 size 时退回 16px");
	instance.unmount();
});

console.log("# 8. 二级开关（可展开的分组）");

/**
 * 折叠 / 展开某个一级项（两组默认就是展开的），返回重新渲染后的设置区块。
 * @param renderHere - 用哪个实例渲染。
 * @param key - 一级项的键。
 * @returns 点过三角之后的设置区块。
 */
const toggleExpander = (renderHere, key) => {
	const button = findByAttr(renderHere(SETTINGS_ID, { t }), "data-session-menu-expander", key);
	assert.ok(button !== void 0, `${key} 这一行应有一个展开三角`);
	button.props.onClick();
	return renderHere(SETTINGS_ID, { t });
};

/** 取某个分组已展开的二级区（顺带断言它确实展开了）。 */
const childBlock = (renderHere, group) => {
	const block = findByAttr(renderHere(SETTINGS_ID, { t }), "data-session-menu-children", group);
	assert.ok(block !== void 0, `${group} 的二级区应该已经展开`);
	return block;
};

/** 取一条二级开关行。 */
const childRow = (renderHere, group, key) => {
	const row = findByAttr(renderHere(SETTINGS_ID, { t }), "data-session-menu-child", `${group}:${key}`);
	assert.ok(row !== void 0, `设置里应有 ${group}:${key} 这条二级开关`);
	return row;
};

/**
 * 启动一个隔离实例并等它把设置页要用的应用清单拿回来。
 * 主实例在「卸载时移除按钮并断开观察器」那条用例里已经跑过 effect 清理，Remote 句柄没了；
 * 要验「有应用」的分支必须用一个新实例（隔离实例的 Remote 是刚挂上的）。
 */
const bootSettingsInstance = async () => {
	const instance = await bootInstance();
	instance.render(SETTINGS_ID, { t });
	await new Promise((resolve) => setTimeout(resolve, 5));
	return instance;
};

/** 隔离实例返回时会还原全局存储；要断言它的写入，就得在交互期间把存储装回去。 */
const withStorage = (instance, fn) => {
	const previous = globalThis.localStorage;
	globalThis.localStorage = instance.storage;
	try {
		return fn();
	} finally {
		if (previous === undefined) delete globalThis.localStorage;
		else globalThis.localStorage = previous;
	}
};

await check("只有带二级项的分组才有三角，其余六项的行结构一字未变", async () => {
	const section = render(SETTINGS_ID, { t });
	for (const key of ["copy", "openWith"]) {
		const button = findByAttr(section, "data-session-menu-expander", key);
		assert.ok(button !== void 0, `${key} 应有展开三角`);
		assert.equal(button.props["aria-expanded"], true, "默认应是展开的");
		assert.equal(button.props["data-expanded"], "true", "展开时三角指向下");
		assert.equal(button.props.children.type, primitives.IconTriangleRightFillRegular, "三角走官方那个图标组件，不再是自绘实心块");
		assert.equal(button.props.children.props.className, "dsm-settings-triangle", "图标上留着本插件的类名给 CSS 挂钩");
		assert.equal(button.props.children.props.size, void 0, "不传 size，用图标自己的 14px 默认值");
		assert.equal(button.props["aria-label"], "settings.collapse");
	}
	for (const key of SWITCH_KEYS.filter((each) => each !== "copy" && each !== "openWith")) {
		assert.equal(findByAttr(section, "data-session-menu-expander", key), void 0, `${key} 不该有三角`);
	}
	/* 行仍然是「[说明区, Switch]」两段：三角长在说明区内部，没有挤进行结构，所以另外六项原样不变。 */
	for (const { row, control } of readSettings(render)) {
		assert.equal(row.props.children.length, 2, "行的子节点仍是说明区 + Switch");
		assert.equal(control.type, primitives.Switch);
	}
	/* 说明区里现在统一是「标题 + 一行说明」；带分组的那两行标题包在 label-row 里。用 childNodes 取，单子节点与真实 React 一样不包成数组。 */
	const copyColumn = childNodes(findByAttr(section, "data-session-menu-setting", "copy").props.children[0]);
	assert.equal(copyColumn.length, 2, "copy 那行是标题 + 一行说明");
	const labelRow = copyColumn[0];
	assert.equal(labelRow.props.className, "dsm-settings-label-row");
	assert.equal(labelRow.props.children[0].props["data-session-menu-expander"], "copy", "三角应在标题左边");
	assert.equal(labelRow.props.children[1].props.children, "settings.copy.label");
	const plainColumn = childNodes(findByAttr(section, "data-session-menu-setting", "reveal").props.children[0]);
	assert.equal(plainColumn.length, 2, "不能展开的行也是标题 + 说明，只是没有三角");
	assert.equal(plainColumn[0].props.className, "dsm-settings-label", "不能展开的行还是原来那个标题节点");
});

await check("默认就是展开的：不点三角也能看到两组的二级开关", async () => {
	const section = render(SETTINGS_ID, { t });
	const block = findByAttr(section, "data-session-menu-children", "copy");
	assert.ok(block !== void 0, "不点三角就该有 copy 的二级区");
	assert.deepEqual(block.props.children.map((row) => row.props["data-session-menu-child"]), ["copy:sessionId", "copy:cwd"]);
	/* openWith 的清单要活的 Remote 句柄，用隔离实例验。 */
	const instance = await bootSettingsInstance();
	try {
		const apps = findByAttr(instance.render(SETTINGS_ID, { t }), "data-session-menu-children", "openWith");
		assert.ok(apps !== void 0, "不点三角就该有 openWith 的二级区");
		assert.equal(apps.props.children.length, 4, "四个应用都该列出来");
		assert.equal(findByAttr(instance.render(SETTINGS_ID, { t }), "data-session-menu-expander", "openWith").props["aria-expanded"], true);
	} finally {
		instance.unmount();
	}
});

await check("三角的样式对齐左侧栏那个箭头：官方图标色、展开转 90°、带过渡，说明段样式已删", async () => {
	const instance = await bootInstance();
	try {
		const head = globalThis.document.head.children;
		const style = head[head.length - 1];
		assert.equal(style.tagName, "STYLE", "最后注入的样式应是本插件的");
		const css = style.textContent;
		assert.equal(css.includes(".dsm-settings-desc"), false, "顶部说明段的样式应一起删掉");
		assert.match(css, /\.dsm-settings-expander\{[^}]*width:24px;height:24px/, "可点区至少 24×24");
		assert.match(css, /\.dsm-settings-expander\{[^}]*color:var\(--dsw-alias-label-caption\)/, "颜色跟左侧栏工作区行的箭头一致（label-caption）");
		assert.equal(
			css.includes(".dsm-settings-triangle{width:16px;height:16px;background:currentColor"),
			false,
			"不许再有自绘的 16×16 实心黑块"
		);
		assert.equal(css.includes("clip-path"), false, "实心块靠 clip-path 画的，改成官方图标后这里不该再出现 clip-path");
		assert.match(css, /\.dsm-settings-triangle\{transition:transform \.15s var\(--ds-ease-in-out\)\}/, "过渡与左侧栏同一个 token（.15s ds-ease-in-out）");
		assert.equal(
			css.includes('.dsm-settings-expander[data-expanded="true"] .dsm-settings-triangle{transform:rotate(90deg)}'),
			true,
			"展开时转 90°"
		);
		assert.equal(
			css.includes("@media (prefers-reduced-motion:reduce){.dsm-settings-triangle{transition:none}}"),
			true,
			"与上游一样尊重减少动效"
		);
	} finally {
		instance.unmount();
	}
});

await check("二级项看得出从属：二级开关往里收 14px、标签多缩进一档、整组带一条 1px 引导线", async () => {
	const instance = await bootInstance();
	try {
		const head = globalThis.document.head.children;
		const css = head[head.length - 1].textContent;
		/* 一级开关贴在最右：一级行本身没有右侧内边距。 */
		assert.match(css, /\.dsm-settings-row\{[^}]*padding:14px 0/, "一级行不该有右侧内边距，否则两级都往回收就看不出差");
		/* 二级行右侧留出 14px，开关因此比一级明显更靠左。 */
		const childRule = /\.dsm-settings-child\{([^}]*)\}/.exec(css);
		assert.ok(childRule !== null, "应有 .dsm-settings-child 规则");
		assert.match(childRule[1], /padding:6px 14px 6px 0/, "二级行要留 14px 右侧内边距");
		/* 二级块整体缩进，并且左缘挂一条 1px 的浅色竖线标出整组范围。 */
		const blockRule = /\.dsm-settings-children\{([^}]*)\}/.exec(css);
		assert.ok(blockRule !== null, "应有 .dsm-settings-children 规则");
		assert.match(blockRule[1], /border-left:1px solid var\(--dsw-alias-border-l2\)/, "二级块左缘要有 1px 引导线");
		assert.match(blockRule[1], /margin-left:12px/, "二级块要比一级再往里让一档");
		assert.match(blockRule[1], /padding:0 0 12px 18px/, "引导线到标签之间还要留出内边距");
		assert.equal(blockRule[1].includes("border-left:1px solid var(--dsw-alias-border-l4)"), false, "引导线要用最浅那档边框色");
	} finally {
		instance.unmount();
	}
	const section = render(SETTINGS_ID, { t });
	for (const group of ["copy", "openWith"]) {
		const block = findByAttr(section, "data-session-menu-children", group);
		assert.ok(block !== void 0, `${group} 的二级块应已展开`);
		assert.equal(block.props.className, "dsm-settings-children", "二级块要带着引导线挂钩的类名");
		for (const row of block.props.children) {
			if (row.props["data-session-menu-child"] === void 0) continue;
			assert.equal(row.props.className, "dsm-settings-child", "二级行的类名要带着右侧内边距");
			assert.equal(row.props.children.length, 2, "二级行仍是「标签 + Switch」两段");
			assert.equal(row.props.children[1].type, primitives.Switch, "开关还是行的最后一个节点，靠内边距往回收");
		}
	}
});

await check("三角收起 copy 再展开：缩进列出两条二级开关，收起时二级区消失", async () => {
	const collapsed = toggleExpander(render, "copy");
	const button = findByAttr(collapsed, "data-session-menu-expander", "copy");
	assert.equal(button.props["aria-expanded"], false);
	assert.equal(button.props["data-expanded"], "false", "收起时三角指回右边");
	assert.equal(button.props["aria-label"], "settings.expand");
	assert.equal(findByAttr(collapsed, "data-session-menu-children", "copy"), void 0, "收起后二级区应消失");

	const expanded = toggleExpander(render, "copy");
	const reopened = findByAttr(expanded, "data-session-menu-expander", "copy");
	assert.equal(reopened.props["aria-expanded"], true);
	assert.equal(reopened.props["data-expanded"], "true");
	assert.equal(reopened.props["aria-label"], "settings.collapse");
	const block = findByAttr(expanded, "data-session-menu-children", "copy");
	assert.equal(block.props.className, "dsm-settings-children");
	assert.deepEqual(block.props.children.map((row) => row.props["data-session-menu-child"]), ["copy:sessionId", "copy:cwd"]);
	assert.deepEqual(block.props.children.map((row) => row.props.children[0].props.children), ["menu.copyId", "menu.copyPath"]);
	assert.equal(block.props.children.every((row) => row.props.children[1].props.checked === true), true, "默认两条都开");
	assert.equal(block.props.children.every((row) => row.props.children[1].props.disabled === false), true);
});

await check("openWith 默认展开：按宿主探测到的应用逐个列出二级开关", async () => {
	const instance = await bootSettingsInstance();
	try {
		const block = childBlock(instance.render, "openWith");
		assert.deepEqual(block.props.children.map((row) => row.props["data-session-menu-child"]), [
			"openWith:/Applications/Xcode.app",
			"openWith:/Applications/Claude.app",
			"openWith:/Applications/ChatGPT.app",
			"openWith:/System/Applications/Utilities/Terminal.app"
		]);
		/* 应用名走 appName：Xcode 用 .app 文件名（与系统语言无关），终端走字典键。 */
		assert.deepEqual(block.props.children.map((row) => row.props.children[0].props.children), ["Xcode", "Claude", "ChatGPT", "app.terminal"]);
		assert.equal(findByAttr(instance.render(SETTINGS_ID, { t }), "className", "dsm-settings-empty"), void 0, "有清单时不该出现「读不到应用」");
		assert.equal(block.props.children.every((row) => row.props.children[1].props.checked === true), true, "默认每个应用都开");
	} finally {
		instance.unmount();
	}
});

await check("一级关掉：二级变灰且值被记住；一级重开后原样恢复", async () => {
	const { storage, restore } = useStorage("{}");
	try {
		childRow(render, "copy", "cwd").props.children[1].props.onChange(false);
		assert.deepEqual(copyLabels(), ["menu.copyId"], "前提：二级关掉后菜单里只剩一条");

		toggleSetting("copy", false);
		const locked = childBlock(render, "copy");
		assert.equal(locked.props.children.every((row) => row.props.children[1].props.disabled === true), true, "一级关掉 → 二级开关应变灰");
		assert.equal(locked.props.children.every((row) => row.props["data-locked"] === "true"), true);
		assert.equal(locked.props.children[0].props.children[1].props.checked, true, "没动过的那条仍记着「开」");
		assert.equal(locked.props.children[1].props.children[1].props.checked, false, "关掉的那条仍记着「关」");
		assert.match(String(locked.props.children[1].props.children[1].props.title), /^settings\.childLocked/, "变灰时要说明为什么");
		assert.equal(render("session-menu-copy", submenuProps), null, "一级关掉 → 整组从菜单里消失");

		toggleSetting("copy", true);
		const restored = childBlock(render, "copy");
		assert.equal(restored.props.children.every((row) => row.props.children[1].props.disabled === false), true, "重开后二级恢复可点");
		assert.deepEqual(restored.props.children.map((row) => row.props.children[1].props.checked), [true, false], "重开后仍是原来的选择");
		assert.deepEqual(copyLabels(), ["menu.copyId"], "菜单侧跟着恢复成「只剩会话 ID」");

		/* 存储：一级那份扁平 map 不含二级值，二级值在自己的键下。 */
		assert.equal(JSON.parse(storage.raw(ITEMS_KEY)).copy, true);
		assert.deepEqual(JSON.parse(storage.raw(CHILDREN_KEY)), { copy: { cwd: false }, openWith: {} });
		childRow(render, "copy", "cwd").props.children[1].props.onChange(true); // 收尾
	} finally {
		restore();
	}
});

await check("关掉单个二级项只影响那一条（copy 两条互不牵连，openWith 关掉 Xcode 别的还在）", async () => {
	const { storage, restore } = useStorage("{}");
	try {
		childRow(render, "copy", "sessionId").props.children[1].props.onChange(false);
		const copyItems = copyRows();
		assert.deepEqual(copyItems.map((item) => item.props.children), ["menu.copyPath"], "只剩工作目录那一条");
		assert.equal(copyItems[0].props.icon.type, primitives.IconFolderOpenRegular, "剩下的是工作目录那条");
		for (const id of ["session-menu-mark-unread", "session-menu-reveal", "session-menu-delete"]) {
			assert.ok(render(id, menuProps) !== null, `${id} 不该受二级开关影响`);
		}
		assert.equal(JSON.parse(storage.raw(CHILDREN_KEY)).copy.sessionId, false, "关掉的那条落了盘");
		assert.equal(JSON.parse(storage.raw(CHILDREN_KEY)).copy.cwd, true, "没动的那条还是开");
		childRow(render, "copy", "sessionId").props.children[1].props.onChange(true);
	} finally {
		restore();
	}

	/* openWith 那条需要活的 Remote 句柄，用一个隔离实例验。 */
	const instance = await bootSettingsInstance();
	try {
		childRow(instance.render, "openWith", "/Applications/Xcode.app").props.children[1].props.onChange(false);
		instance.render("session-menu-open-with", submenuProps);
		await new Promise((resolve) => setTimeout(resolve, 5));
		const apps = openSubmenu("session-menu-open-with", instance.render).items.map((item) => String(item.props.children));
		assert.equal(apps.length, 4, "关掉一个应用后只少它一条");
		assert.equal(apps.some((label) => label.includes("Xcode")), false, "关掉的 Xcode 不该再列出来");
		assert.equal(apps.filter((label) => label.includes("Claude")).length, 1, "其它应用不受影响");
		childRow(instance.render, "openWith", "/Applications/Xcode.app").props.children[1].props.onChange(true);
		assert.equal(openSubmenu("session-menu-open-with", instance.render).items.length, 5, "改回开后它应回来");
	} finally {
		instance.unmount();
	}
});

await check("copy 两条二级项全关：整组（含分隔线）从菜单消失，不留空壳", async () => {
	const { restore } = useStorage("{}");
	try {
		childRow(render, "copy", "sessionId").props.children[1].props.onChange(false);
		childRow(render, "copy", "cwd").props.children[1].props.onChange(false);
		assert.equal(render("session-menu-copy", submenuProps), null, "一条都不剩时不该留一个点不开的空菜单");
		assert.ok(render("session-menu-delete", menuProps) !== null, "别的分组照旧");
		childRow(render, "copy", "sessionId").props.children[1].props.onChange(true);
		childRow(render, "copy", "cwd").props.children[1].props.onChange(true);
		assert.deepEqual(copyLabels(), ["menu.copyId", "menu.copyPath"]);
	} finally {
		restore();
	}
});

await check("宿主给不出应用清单时：展开区是一句提示，不是空壳也不报错", async () => {
	const savedCatalog = catalogApplications;
	catalogApplications = [];
	const instance = await bootInstance();
	try {
		instance.render(SETTINGS_ID, { t });
		await new Promise((resolve) => setTimeout(resolve, 5));
		const section = instance.render(SETTINGS_ID, { t });
		const block = childBlock(instance.render, "openWith");
		assert.equal(block.props.children.length, 1, "只有一句提示，没有半条开关");
		const hint = block.props.children[0];
		assert.equal(hint.props.className, "dsm-settings-empty");
		assert.equal(hint.props.children, "settings.appsUnavailable");
		assert.equal(block.props.children.every((row) => row.props["data-session-menu-child"] === void 0), true, "不该冒出任何二级开关");
		/* 一级开关本身照旧能用：读不到应用不等于整页坏掉。 */
		const parent = findByAttr(section, "data-session-menu-setting", "openWith").props.children[1];
		assert.equal(parent.props.checked, true);
		assert.equal(parent.props.disabled, void 0);
		/* 一级关掉时这句提示也还在（不是空壳），只是没有开关可灰。 */
		findByAttr(instance.render(SETTINGS_ID, { t }), "data-session-menu-setting", "openWith").props.children[1].props.onChange(false);
		const off = findByAttr(instance.render(SETTINGS_ID, { t }), "data-session-menu-children", "openWith");
		assert.equal(off.props.children[0].props.className, "dsm-settings-empty", "关掉一级也不该把提示弄丢");
	} finally {
		instance.unmount();
		catalogApplications = savedCatalog;
	}
});

await check("旧版扁平存储（没有二级键）照旧生效，写二级只动新键（向后兼容）", async () => {
	/* 已经装在用户机器上的那份原文：八个扁平布尔，没有 itemChildren 这个键。 */
	const legacy = JSON.stringify({ markUnread: false, copy: false, reveal: true, openWith: true, delete: true, deleteArchived: false, statusDots: true, hoverInfo: true });
	const instance = await bootInstance(legacy);
	try {
		instance.render(SETTINGS_ID, { t });
		await new Promise((resolve) => setTimeout(resolve, 5));
		const rows = readSettings(instance.render);
		assert.equal(rows.find((entry) => entry.key === "markUnread").control.props.checked, false, "旧的 false 仍要认");
		assert.equal(rows.find((entry) => entry.key === "copy").control.props.checked, false);
		assert.equal(rows.find((entry) => entry.key === "deleteArchived").control.props.checked, false, "旧的 false 仍要认（批量删除那条）");
		assert.equal(instance.render("session-menu-copy", submenuProps), null, "旧的 copy:false 仍然把整组关掉（含分隔线）");

		/* 二级键从没写过 → 默认全开；一级关着时它们只是变灰，值仍在。 */
		const section = instance.render(SETTINGS_ID, { t });
		const block = findByAttr(section, "data-session-menu-children", "copy");
		assert.ok(block !== void 0, "copy 的二级区默认就展开");
		assert.equal(block.props.children.every((row) => row.props.children[1].props.checked === true), true, "旧记录下二级默认全开");
		assert.equal(block.props.children.every((row) => row.props.children[1].props.disabled === true), true, "一级关着 → 二级变灰");

		withStorage(instance, () => {
			/* 翻一条二级：只写新键，旧的 items.v1 一个字符都不动。 */
			block.props.children[1].props.children[1].props.onChange(false);
			assert.equal(instance.storage.raw(ITEMS_KEY), legacy, "旧键必须原样保留，不能被新功能改写");
			assert.equal(instance.storage.raw(CHILDREN_KEY), JSON.stringify({ copy: { cwd: false }, openWith: {} }));
			assert.equal(instance.render("session-menu-copy", submenuProps), null, "一级仍关着");

			/* 一级重开：记着的选择立刻生效，菜单里只剩会话 ID。 */
			rows.find((entry) => entry.key === "copy").control.props.onChange(true);
		});
		assert.deepEqual(copyLabels(instance.render), ["menu.copyId"], "重开后菜单只剩没被关掉的那条");
		assert.deepEqual(JSON.parse(instance.storage.raw(CHILDREN_KEY)), { copy: { cwd: false }, openWith: {} }, "重开一级不该顺手把二级改回开");
	} finally {
		instance.unmount();
	}
});

await check("二级存储是脏数据（不是 JSON / 类型不对 / 分组不对）时：退回默认全开且不崩", async () => {
	for (const childRaw of [
		"不是JSON",
		"null",
		JSON.stringify("字符串"),
		JSON.stringify([1, 2, 3]),
		JSON.stringify({ copy: { sessionId: "yes", cwd: 0 }, openWith: [1, 2, 3] }),
		JSON.stringify({ 未知分组: { x: false } })
	]) {
		const instance = await bootInstance("{}", false, childRaw);
		try {
			instance.render(SETTINGS_ID, { t });
			await new Promise((resolve) => setTimeout(resolve, 5));
			const block = findByAttr(instance.render(SETTINGS_ID, { t }), "data-session-menu-children", "copy");
			assert.ok(block !== void 0, "copy 的二级区默认就展开");
			assert.equal(block.props.children.every((row) => row.props.children[1].props.checked === true), true, `${childRaw} 下二级应退回默认（开）`);
			assert.equal(block.props.children.every((row) => row.props.children[1].props.disabled === false), true);
			assert.deepEqual(copyLabels(instance.render), ["menu.copyId", "menu.copyPath"], "脏数据不该让菜单少东西");
		} finally {
			instance.unmount();
		}
	}
});

await check("内核已经注册原生「复制会话 ID」时：我们那条默认不出现，整组拍成一行", async () => {
	nativeMenuEntries.push({ options: { id: "session-id" } });
	const instance = await bootInstance("{}");
	try {
		const rows = copyRows(instance.render);
		assert.equal(rows.length, 1, "只剩「复制工作目录」一条");
		assert.equal(rows[0].props.children, "menu.copyPath");
		assert.equal(rows[0].type, primitives.MenuItemButton, "只剩一条时拍平成普通行，不再套一层点开才有内容的二级菜单");
		assert.equal(rows[0].props.icon.type, primitives.IconFolderOpenRegular);
		assert.ok(unwrapTrigger(instance.render("session-menu-copy", submenuProps)).separator !== null, "分隔线要留着");

		/* bootInstance 交回控制权时会把假存储摘掉，交互期间得自己装上，写才落在这份存储里。 */
		withStorage(instance, () => {
			const sessionRow = childRow(instance.render, "copy", "sessionId");
			assert.equal(sessionRow.props.children[1].props.checked, false, "设置里默认关：内核已经有一条了");
			assert.equal(sessionRow.props.children[1].props.disabled, false, "但用户能手动打开");
			assert.equal(instance.storage.raw(CHILDREN_KEY), null, "默认值不落盘：不能把「没人动过」写成「用户关掉了」");
		});
	} finally {
		instance.unmount();
		nativeMenuEntries.length = 0;
	}
});

await check("内核有原生那条时手动打开：两条都回来，且回到二级菜单", async () => {
	nativeMenuEntries.push({ options: { id: "session-id" } });
	const instance = await bootInstance("{}");
	try {
		withStorage(instance, () => {
			childRow(instance.render, "copy", "sessionId").props.children[1].props.onChange(true);
			assert.deepEqual(copyLabels(instance.render), ["menu.copyId", "menu.copyPath"]);
			assert.equal(Array.isArray(unwrapTrigger(instance.render("session-menu-copy", submenuProps)).element.props.items), true, "两条时仍是二级菜单");
			assert.equal(JSON.parse(instance.storage.raw(CHILDREN_KEY)).copy.sessionId, true, "用户的选择要落盘");
		});
	} finally {
		instance.unmount();
		nativeMenuEntries.length = 0;
	}
});

await check("探测不到原生那条（没有 / 形状不对 / 抛错）时，我们自己那条照常显示", async () => {
	const instance = await bootInstance("{}");
	try {
		assert.deepEqual(copyLabels(instance.render), ["menu.copyId", "menu.copyPath"], "旧内核没有原生行时照旧两条");
		for (const entry of [void 0, null, "session-id", 7, {}, { options: {} }, { options: { id: 9 } }, { options: null }, () => {
			throw new Error("探测炸了");
		}]) {
			nativeMenuEntries.push(entry);
			assert.deepEqual(copyLabels(instance.render), ["menu.copyId", "menu.copyPath"], `${JSON.stringify(entry) ?? String(entry)} 该当成「没有原生行」——宁可重复一条，也不能把功能弄丢`);
			nativeMenuEntries.length = 0;
		}
		/* 少一层包装的形状（entry.id 直接挂着）也要认出来：换构建时不该突然多出一条重复的。 */
		nativeMenuEntries.push({ id: "session-id" });
		assert.deepEqual(copyLabels(instance.render), ["menu.copyPath"], "扁平形状同样认出原生行");
		nativeMenuEntries.length = 0;
		assert.deepEqual(copyLabels(instance.render), ["menu.copyId", "menu.copyPath"], "清掉后恢复两条");
	} finally {
		instance.unmount();
		nativeMenuEntries.length = 0;
	}
});

console.log("# 9. 导出会话（导出会话 › 二级菜单 → 预览勾选 → 选位置 → 复制 / 落盘 / 打印）");

/** 导出子菜单里那几行（渲染后的 MenuItemButton 元素）：先是面板内选择，再是四条出口。 */
const exportRows = (renderHere = render) => openSubmenu("session-menu-export", renderHere).items;
/** 同 openSubmenu，但允许换 props —— 文件名用例要拿恶意标题去试。 */
const openExportSubmenu = (props) => {
	const { element: outer } = unwrapTrigger(render("session-menu-export", props));
	const mount = () => renderComponent(outer.type, outer.props);
	const host = mount();
	host.props.onPointerEnter();
	const opened = mount();
	const [, panel] = opened.props.children[1].props.children;
	return panel.props.children;
};
/** 按出口名点一行（`panel` / `copy` / `md` / `html` / `print`）：它只把弹窗打开并开始读历史，真正落盘要等弹窗里再确认一次。 */
const openPicker = async (outlet, props = null) => {
	const rows = props === null ? exportRows() : openExportSubmenu(props);
	const row = rows.find((entry) => entry.props.key === outlet);
	assert.ok(row !== undefined, `导出子菜单里没有 ${outlet} 这一行`);
	row.props.onSelect();
	await flush();
	return render("session-menu-export-dialog", { t });
};
/**
 * 弹窗正文的七个位置：加载中 / 读取失败 / 范围行 / 预览列表 / 保存位置 / 格式行 / 行内错误。
 * 七个位置是固定的（不渲染时是 `false`），所以按下标取最稳。
 */
const pickerParts = (dialog) => ({
	loading: dialog.props.children[0],
	failed: dialog.props.children[1],
	range: dialog.props.children[2],
	list: dialog.props.children[3],
	dest: dialog.props.children[4],
	format: dialog.props.children[5],
	error: dialog.props.children[6]
});
const pickerRow = (dialog, index) => pickerParts(dialog).list.props.children[index];
/** 预览行的正文：label > [input, span.dsm-export-col > [span.dsm-export-meta, span.dsm-export-text]]。 */
const pickerText = (dialog, index) => pickerRow(dialog, index).props.children[1].props.children[1].props.children;
const pickerChecked = (dialog, index) => pickerRow(dialog, index).props.children[0].props.checked;
const confirmButton = (dialog) => dialog.props.footer.props.children[1];
/** 弹窗里的错误文本：读取阶段的错误在第一格，运行阶段的错误在最后一格，都没有就是空串。 */
const pickerError = (dialog) => {
	const { failed, error } = pickerParts(dialog);
	const node = failed === false ? error : failed;
	return node === false ? "" : node.props.children;
};
/** 点一下弹窗里的按钮，再按新的 store 重新渲染弹窗。 */
const clickPicker = async (element) => {
	element.props.onClick();
	await flush();
	return render("session-menu-export-dialog", { t });
};
/** 勾 / 取消一条预览消息。 */
const togglePickerRow = async (dialog, index) => {
	pickerRow(dialog, index).props.children[0].props.onChange();
	await flush();
	return render("session-menu-export-dialog", { t });
};
/** 一条最小可读的历史记录。 */
const userRecord = (seq, text) => ({
	type: "event",
	event: { type: "user/message", seq, time: 1700000000000 + seq, data: { source: { kind: "user" }, content: [{ type: "text", text }] } }
});

await check("导出回合排在复制之后、显示在之前，二级菜单就是五行，且自带分隔线", async () => {
	resetExportStubs();
	const entry = byId("session-menu-export");
	assert.equal(entry.name, "sidebar.workspaces.session.menu.item");
	assert.equal(entry.order, 510);
	assert.equal(entry.locale, "session-menu");
	assert.ok(entry.order > byId("session-menu-copy").order && entry.order < byId("session-menu-reveal").order, "导出应夹在复制与「在访达中显示」之间");
	const { separator, trigger, items } = openSubmenu("session-menu-export");
	assert.ok(separator !== null, "导出组前面要有自绘分隔线");
	assert.equal(trigger.props.children[1].props.children, "menu.exportGroup");
	assert.deepEqual(items.map((row) => row.props.key), ["panel", "copy", "md", "html", "print"]);
	assert.deepEqual(items.map((row) => row.props.children), ["menu.exportPanel", "menu.exportCopyMarkdown", "menu.exportMarkdown", "menu.exportHtml", "menu.exportPrint"]);
});

await check("点导出先开预览弹窗：读历史、逐条可勾选、默认全选，工具调用不进列表", async () => {
	resetExportStubs();
	const dialog = await openPicker("md");
	assert.equal(calls.projections, 1, "先用投影拿切点");
	assert.deepEqual(lastProjectionsRequest, { sessionId: "s1" });
	assert.equal(calls.pages, 1);
	assert.deepEqual(pageRequests[0], { address: { kind: "session", sessionId: "s1" }, throughSeq: 6, maxMessages: 200 });
	assert.equal(dialog.props.title, "export.title");
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 2, total: 2 })}`, "默认全选");
	const { loading, failed, range, list, dest, format, error } = pickerParts(dialog);
	assert.equal(loading, false, "读完就没有加载态了");
	assert.equal(failed, false);
	assert.equal(range.props.children.length, 5, "全选 / 最近 10 / 30 / 50 / 全不选");
	assert.equal(list.props.children.length, 2, "只有用户与助手两条：tool/call 与 turn/end 都不进来");
	assert.equal(pickerText(dialog, 0), "帮我看看这个 bug");
	assert.equal(pickerText(dialog, 1), "看好了。");
	assert.equal(pickerChecked(dialog, 0), true);
	assert.equal(pickerRow(dialog, 0).props.children[1].props.children[0].props.children[0].props.children, "export.roleUser");
	assert.equal(dest.props.children[1].props.children, "export.destinationDefault", "默认存到下载文件夹");
	assert.equal(dest.props.children[2].props.children, "export.chooseFolder");
	assert.equal(format.props.children.length, 5, "格式行 = 标签 + 四个格式");
	assert.ok(format.props.children[2].props.className.includes("dsm-export-format-on"), "当前那一档要选中");
	assert.equal(format.props.children[1].props.className.includes("dsm-export-format-on"), false, "别的档不选中");
	assert.equal(error, false);
	assert.equal(calls.exportFiles.length, 0, "只是打开弹窗，还没到落盘那一步");
	assert.equal(render("session-menu-export-result", { t }), null, "没导出完就不该有结果弹窗");
});

await check("范围快捷键：全不选 / 最近 10 条 / 全选，只改勾选不改预览列表", async () => {
	resetExportStubs();
	pageFixture = () => ({ ok: true, value: { records: Array.from({ length: 12 }, (_, index) => userRecord(index + 1, `第 ${index + 1} 条`)), hasMore: false } });
	let dialog = await openPicker("copy");
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 12, total: 12 })}`);
	assert.equal(pickerParts(dialog).list.props.children.length, 12, "预览始终是整段对话");
	dialog = await clickPicker(pickerParts(dialog).range.props.children[1]);
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 10, total: 12 })}`, "最近 10 条");
	assert.equal(pickerChecked(dialog, 0), false, "从后往前数 10 条，最前面两条落选");
	assert.equal(pickerChecked(dialog, 2), true);
	dialog = await clickPicker(pickerParts(dialog).range.props.children[4]);
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 0, total: 12 })}`, "全不选");
	assert.equal(confirmButton(dialog).props.disabled, true, "一条都没勾时确认按钮禁用");
	dialog = await togglePickerRow(dialog, 0);
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 1, total: 12 })}`, "单条也能勾回来");
	assert.equal(confirmButton(dialog).props.disabled, false);
	dialog = await clickPicker(pickerParts(dialog).range.props.children[0]);
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 12, total: 12 })}`, "全选");
});

await check("复制为 Markdown：确认后只把勾选的消息写进剪贴板，文档里只有对话", async () => {
	resetExportStubs();
	const before = clipboardWrites.length;
	let dialog = await openPicker("copy");
	assert.equal(pickerParts(dialog).dest, false, "复制不落盘，就不给保存位置那一行");
	dialog = await togglePickerRow(dialog, 0);
	assert.equal(dialog.props.description, `export.selected|${JSON.stringify({ selected: 1, total: 2 })}`);
	confirmButton(dialog).props.onClick();
	await flush();
	assert.deepEqual(calls.exportFiles, [], "复制不落盘");
	assert.equal(clipboardWrites.length, before + 1, "只写一次剪贴板");
	const markdown = clipboardWrites.at(-1);
	assert.match(markdown, /^# 会话一\n/);
	assert.match(markdown, /- export\.metaSession: `s1`/);
	assert.match(markdown, /- export\.metaCwd: `\$WORKSPACE`/);
	assert.match(markdown, /- export\.metaMessages: 1\n/, "只算勾选的那一条");
	assert.doesNotMatch(markdown, /帮我看看这个 bug/, "没勾的那条不进文档");
	assert.match(markdown, /## export\.roleAssistant · /);
	assert.match(markdown, /看好了。/);
	assert.equal(render("session-menu-export-dialog", { t }), null, "成功后要关掉选择弹窗");
	const result = render("session-menu-export-result", { t });
	assert.equal(result.props.title, "export.copiedTitle");
	assert.equal(result.props.description, `export.copiedDesc|${JSON.stringify({ messages: 1, characters: markdown.length })}`);
	assert.equal(result.props.footer.props.children[0], null, "复制没有路径，不给「在访达中显示」");
});

await check("导出 .md：带上目录参数交给宿主，弹窗报路径并能「在访达中显示」", async () => {
	resetExportStubs();
	const dialog = await openPicker("md");
	confirmButton(dialog).props.onClick();
	await flush();
	assert.equal(calls.exportFiles.length, 1);
	const { directory, fileName, content } = calls.exportFiles[0];
	assert.equal(directory, "", "没另选目录时交给宿主自己的默认位置");
	assert.match(fileName, /^会话一-\d{8}-\d{4}\.md$/, `文件名 = 标题 + 时间戳 + 扩展名，实际 ${fileName}`);
	assert.match(content, /^# 会话一\n/);
	assert.equal(calls.revealed.length, 0, "导出本身不该顺手打开文件管理器");
	assert.equal(render("session-menu-export-dialog", { t }), null, "写完要关掉选择弹窗");
	const result = render("session-menu-export-result", { t });
	assert.equal(result.props.title, "export.doneTitle");
	assert.match(result.props.description, new RegExp(`/Users/leon/Downloads/${fileName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
	const [reveal, close] = result.props.footer.props.children;
	assert.equal(reveal.props.children, "menu.revealFinder", "darwin 上叫「在访达中显示」");
	assert.equal(close.props.children, "close");
	reveal.props.onClick();
	await flush();
	assert.deepEqual(calls.revealed, [`/Users/leon/Downloads/${fileName}`]);
	assert.equal(render("session-menu-export-result", { t }), null, "点完应关掉弹窗");
});

await check("选择文件夹：走内核的 directoryPicker，取消则保持原样", async () => {
	resetExportStubs();
	directoryPickerValue = "/Users/leon/Documents/导出";
	let dialog = await openPicker("md");
	dialog = await clickPicker(pickerParts(dialog).dest.props.children[2]);
	assert.equal(calls.picked, 1, "选目录要用内核原生的选择器，而不是自己拼路径");
	assert.equal(pickerParts(dialog).dest.props.children[1].props.children, "/Users/leon/Documents/导出", "选完要显示真实路径");
	directoryPickerValue = null;
	dialog = await clickPicker(pickerParts(dialog).dest.props.children[2]);
	assert.equal(calls.picked, 2);
	assert.equal(pickerParts(dialog).dest.props.children[1].props.children, "/Users/leon/Documents/导出", "取消选择不改动已选路径");
	confirmButton(dialog).props.onClick();
	await flush();
	assert.equal(calls.exportFiles[0].directory, "/Users/leon/Documents/导出");
	assert.match(calls.exportFiles[0].content, /^# 会话一\n/);
});

await check("恶意标题不会变成路径：只留 basename，分隔符与控制字符都被替掉", async () => {
	resetExportStubs();
	let dialog = await openPicker("md", { ...submenuProps, displayTitle: "a/b\\c:d*e?f\"g<h>i|j\u0007k" });
	confirmButton(dialog).props.onClick();
	await flush();
	const hostile = calls.exportFiles[0].fileName;
	assert.doesNotMatch(hostile, /[\\/:*?"<>|]/, `文件名里不能出现路径分隔符等字符：${hostile}`);
	assert.doesNotMatch(hostile, /[\u0000-\u001f\u007f]/, `文件名里不能出现控制字符：${hostile}`);
	assert.match(hostile, /^a-b-c-d-e-f-g-h-i-jk-\d{8}-\d{4}\.md$/, `实际是 ${hostile}`);
	resetExportStubs();
	dialog = await openPicker("md", { ...submenuProps, displayTitle: "   " });
	confirmButton(dialog).props.onClick();
	await flush();
	assert.match(calls.exportFiles[0].fileName, /^s1-\d{8}-\d{4}\.md$/, "没有可用标题时退回会话 ID");
});

await check("导出 HTML：一左一右的对话式文档，带时间与复制按钮，且完全自包含", async () => {
	resetExportStubs();
	pageFixture = () => ({
		ok: true,
		value: {
			records: [
				userRecord(1, "帮我看看这个 bug"),
				{ type: "event", event: { type: "assistant/message", seq: 2, time: 1700000000000, data: { content: [{ type: "text", text: "<script>alert(1)</script> & \"x\"" }] } } }
			],
			hasMore: false
		}
	});
	const dialog = await openPicker("html");
	confirmButton(dialog).props.onClick();
	await flush();
	const { fileName, content } = calls.exportFiles[0];
	assert.match(fileName, /\.html$/);
	assert.match(content, /^<!doctype html>/);
	assert.match(content, /<div class="row user">/, "用户一侧");
	assert.match(content, /<div class="row assistant">/, "助手一侧");
	assert.match(content, /<div class="bubble">/, "每条是一个气泡");
	assert.match(content, /<button class="copy" type="button" data-label="export\.copyLabel"/, "每条自带复制按钮");
	assert.match(content, /2023-\d{2}-\d{2} \d{2}:\d{2}/, "每条要带时间");
	assert.match(content, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;x&quot;/);
	assert.doesNotMatch(content, /<script>alert/, "正文要转义");
	assert.match(content, /<style>/, "样式要内联：导出的文件得能离线打开");
	assert.doesNotMatch(content, /<link|<img|src=/, "不能引用任何外部资源");
});

await check("只导出用户与助手的正文：system-reminder、thinking 块、工具调用都进不了文档", async () => {
	resetExportStubs();
	pageFixture = () => ({
		ok: true,
		value: {
			records: [
				{ type: "event", event: { type: "user/message", seq: 1, time: 1700000000000, data: { source: { kind: "user" }, content: [{ type: "text", text: "<system-reminder>\n上下文：一堆注入内容\n</system-reminder>\n帮我看看这个 bug" }] } } },
				{ type: "event", event: { type: "assistant/message", seq: 4, time: 1700000060000, data: { content: [{ type: "thinking", text: "先想想" }, { type: "text", text: "看好了。" }, { type: "tool-call", toolName: "bash" }] } } },
				{ type: "event", event: { type: "tool/call", seq: 5, time: 1700000070000, data: { name: "bash" } } },
				{ type: "event", event: { type: "user/message", seq: 6, time: 1700000080000, data: { source: { kind: "user" }, content: [{ type: "text", text: "<system-reminder>只有注入，没有正文</system-reminder>" }] } } }
			],
			hasMore: false
		}
	});
	const dialog = await openPicker("copy");
	assert.equal(pickerParts(dialog).list.props.children.length, 2, "只有注入内容的那条整条消失");
	assert.equal(pickerText(dialog, 0), "帮我看看这个 bug", "注入的前缀要被剥掉");
	assert.equal(pickerText(dialog, 1), "看好了。");
	confirmButton(dialog).props.onClick();
	await flush();
	const markdown = clipboardWrites.at(-1);
	assert.doesNotMatch(markdown, /system-reminder|上下文：一堆注入内容|先想想/, "注入文本与思考过程都不进文档");
	assert.doesNotMatch(markdown, /export\.roleTool/, "工具调用整条不进文档");
	assert.match(markdown, /帮我看看这个 bug/);
	assert.match(markdown, /看好了。/);
});

await check("长会话倒着翻页读完再拼回正序，边界上重复的事件只算一次", async () => {
	resetExportStubs();
	projectionsValue = { asOfSeq: 9, values: {} };
	const pages = [
		{ ok: true, value: { records: [userRecord(7, "第三段"), userRecord(9, "第四段")], hasMore: true } },
		{ ok: true, value: { records: [userRecord(1, "第一段"), userRecord(7, "第三段")], hasMore: false } }
	];
	pageFixture = () => pages.shift() ?? { ok: true, value: { records: [], hasMore: false } };
	const dialog = await openPicker("copy");
	assert.equal(calls.pages, 2, "hasMore 时要接着往回翻");
	assert.equal(pageRequests[0].beforeSeq, void 0, "第一页从切点开始，不带游标");
	assert.equal(pageRequests[1].beforeSeq, 7, "第二页拿上一页最小的 seq 当游标");
	assert.equal(pickerParts(dialog).list.props.children.length, 3, "边界上重复的「第三段」只留一条");
	confirmButton(dialog).props.onClick();
	await flush();
	const markdown = clipboardWrites.at(-1);
	assert.equal((markdown.match(/第三段/g) ?? []).length, 1);
	assert.ok(markdown.indexOf("第一段") < markdown.indexOf("第四段"), "页面要按日志顺序拼回去");
});

await check("打印：写进隐藏 iframe 再调 print()，不弹新窗口也不落盘", async () => {
	resetExportStubs();
	const frames = [];
	const printed = [];
	const originalCreate = document.createElement;
	document.createElement = (tag) => {
		const node = new FakeNode(tag);
		if (String(tag) === "iframe") {
			node.contentWindow = {
				listeners: {},
				document: {
					open() {},
					write(text) {
						node.written = text;
					},
					close() {}
				},
				addEventListener(type, listener) {
					node.contentWindow.listeners[type] = listener;
				},
				focus() {},
				print() {
					printed.push(node.written);
				}
			};
			frames.push(node);
		}
		return node;
	};
	try {
		const dialog = await openPicker("print");
		assert.equal(confirmButton(dialog).props.children, "export.actionPrint", "打印这一档的按钮就叫打印");
		confirmButton(dialog).props.onClick();
		await flush();
	} finally {
		document.createElement = originalCreate;
	}
	assert.equal(frames.length, 1, "只开一个打印帧");
	assert.match(printed[0] ?? "", /^<!doctype html>/, "打的是整份 HTML 文档");
	assert.match(printed[0] ?? "", /帮我看看这个 bug/);
	assert.equal(frames[0].parentNode, document.body, "打印时帧还挂在文档上（提前摘掉会取消打印）");
	frames[0].contentWindow.listeners.afterprint();
	assert.equal(frames[0].parentNode, null, "afterprint 之后要把帧摘掉");
	assert.equal(calls.exportFiles.length, 0, "打印不落盘");
	assert.equal(render("session-menu-export-dialog", { t }), null, "打印起手就把弹窗收掉");
});

await check("读不到切点 / 空会话 / 写盘失败 / 目录被拒 / 协议失败：都在弹窗里说清楚，不静默", async () => {
	resetExportStubs();
	/* 1) 投影为空（会话正在迁移，切点拿不到）：弹窗自己报错，而不是只弹个 toast */
	projectionsValue = null;
	let dialog = await openPicker("copy");
	assert.equal(pickerParts(dialog).list, false, "读不到历史就不该有预览");
	assert.equal(pickerError(dialog), "export.unavailable");
	render("session-menu-export-dialog", { t }).props.onClose();
	/* 2) 协议层失败：宿主自己的原话照传 */
	resetExportStubs();
	projectionsFailure = { ok: false, error: new Error("remote down") };
	dialog = await openPicker("copy");
	assert.equal(pickerError(dialog), "remote down");
	render("session-menu-export-dialog", { t }).props.onClose();
	/* 3) 会话里没有可导出的消息 */
	resetExportStubs();
	pageFixture = () => ({ ok: true, value: { records: [], hasMore: false } });
	dialog = await openPicker("copy");
	assert.equal(pickerError(dialog), "export.empty");
	render("session-menu-export-dialog", { t }).props.onClose();
	/* 4) 宿主写盘失败：错误码翻成人话，弹窗不关（勾选是花时间挑出来的，不能丢） */
	resetExportStubs();
	writeExportFailure = { ok: true, value: { ok: false, code: "export-write-failed", error: "ENOSPC" } };
	dialog = await openPicker("md");
	confirmButton(dialog).props.onClick();
	await flush();
	assert.equal(calls.exportFiles.length, 1);
	assert.equal(pickerError(render("session-menu-export-dialog", { t })), "host.exportWriteFailed");
	assert.ok(render("session-menu-export-dialog", { t }) !== null, "失败要留在弹窗里");
	assert.equal(render("session-menu-export-result", { t }), null, "失败时不弹结果弹窗");
	/* 5) 目录被宿主拒了：同样翻成人话 */
	resetExportStubs();
	writeExportFailure = { ok: true, value: { ok: false, code: "export-path-invalid", error: "directory must be an existing absolute directory path" } };
	dialog = await openPicker("md");
	confirmButton(dialog).props.onClick();
	await flush();
	assert.equal(calls.exportFiles.length, 1);
	assert.equal(pickerError(render("session-menu-export-dialog", { t })), "host.exportPathInvalid");
	render("session-menu-export-dialog", { t }).props.onClose();
	assert.equal(render("session-menu-export-result", { t }), null, "失败时不弹结果弹窗");
});

await check("设置里关掉导出：菜单项整个消失，改回即恢复", async () => {
	resetExportStubs();
	const { storage, restore } = useStorage("{}");
	try {
		toggleSetting("export", false);
		assert.equal(render("session-menu-export", menuProps), null);
		assert.equal(JSON.parse(storage.raw(ITEMS_KEY)).export, false, "关掉要落盘");
		toggleSetting("export", true);
		assert.ok(render("session-menu-export", menuProps) !== null, "改回即恢复，不用重启");
	} finally {
		restore();
	}
});

console.log("# 10. 悬浮卡上的「复制报错」");

/** 悬浮卡里的报错行是组件元素，替身不递归渲染，所以手动往下走一层。 */
const hoverErrorLine = (renderHere = render) => {
	const tree = renderHere("session-menu-hover-info", { sessionId: "s1", t });
	assert.ok(tree !== null, "悬浮卡应渲染（前面的开关用例必须把开关还原）");
	return tree.props.children.find((node) => node.props.key === "error");
};

await check("报错行多一个复制按钮：拷的是完整原文，提示词随之变「已复制」", async () => {
	const long = "TypeError: cannot read properties of undefined (reading 'sessionMenu') at src/very/long/path/to/file.js:1234";
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: long } };
	try {
		const before = clipboardWrites.length;
		const errorLine = hoverErrorLine();
		assert.ok(errorLine !== void 0, "报错时要有一行报错");
		const rendered = renderComponent(errorLine.type, errorLine.props);
		assert.equal(rendered.props.children[1].props.children, `status.errorWith|${JSON.stringify({ message: long })}`, "卡片上仍是带前缀那句");
		const tooltip = rendered.props.children[2];
		assert.equal(tooltip.props.label, "hover.copyError");
		const button = tooltip.props.children;
		assert.equal(button.type, "button");
		assert.equal(button.props.className, "dsm-icon-button dsm-hover-copy");
		assert.equal(button.props["aria-label"], "hover.copyError", "无障碍名字要走字典");
		let stopped = 0;
		button.props.onClick({ stopPropagation() { stopped += 1; } });
		assert.equal(stopped, 1, "点击不能冒泡到会话行（否则会顺手打开会话）");
		assert.equal(clipboardWrites.length, before + 1, "点一次只写一次剪贴板");
		assert.equal(clipboardWrites.at(-1), long, "复制的是完整报错原文，不是卡片上截过的那句");
		assert.equal(renderComponent(errorLine.type, errorLine.props).props.children[2].props.label, "hover.copied", "复制后提示词要变");
	} finally {
		rows.s1.projectionValues = { sessionMenuStatus: { phase: "idle", message: "" } };
	}
});

await check("没进入报错态就没有复制按钮；报错但没有文本时复制那句通用文案", async () => {
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "idle", message: "" } };
	assert.equal(hoverErrorLine(), void 0, "没报错就不该有报错行");
	/* phase 是 error 但宿主没给 message：按钮照给，复制通用文案。 */
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: "" } };
	const rendered = renderComponent(hoverErrorLine().type, hoverErrorLine().props);
	rendered.props.children[2].props.children.props.onClick({ stopPropagation() {} });
	assert.equal(clipboardWrites.at(-1), "status.error", "没有原文时复制通用文案");
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "idle", message: "" } };
});

console.log("# 11. 小债：打开方式的应用缓存有上限，卸载后清空");
/**
 * 打开方式的应用列表按 `cwd` 缓存（宿主每个目录只问一次），缓存必须有上限：
 * 每条都带着 32×32 图标 data URL，无上限就是一条随「悬停过多少目录」增长的内存。
 * 契约上限与 `client.js` 的 `APPLICATION_CACHE_LIMIT` 逐字一致。
 */
const APPLICATION_CACHE_LIMIT = 32;
await check("债 8：缓存最多留 32 个目录，先淘汰最旧的；卸载后清空", async () => {
	const instance = await bootInstance();
	const originalCwd = rows.s1.cwd;
	const asked = () => calls.apps;
	let askedBefore = asked();
	for (let index = 0; index < APPLICATION_CACHE_LIMIT; index += 1) {
		rows.s1.cwd = `/tmp/dsm-cache-${index}`;
		instance.render("session-menu-open-with", submenuProps);
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	assert.equal(asked() - askedBefore, APPLICATION_CACHE_LIMIT, "每个新目录问一次宿主");
	const filled = asked();
	/* 数字再多的第 33 个目录进来，最旧的（cache-0）该被挤出去。 */
	rows.s1.cwd = `/tmp/dsm-cache-${APPLICATION_CACHE_LIMIT}`;
	instance.render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(asked() - filled, 1, "第 33 个目录仍然要问一次");
	const afterFill = asked();
	rows.s1.cwd = `/tmp/dsm-cache-${APPLICATION_CACHE_LIMIT}`;
	instance.render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(asked() - afterFill, 0, "刚问过的目录必须还在缓存里（淘汰不能把最新那条挤掉）");
	rows.s1.cwd = "/tmp/dsm-cache-0";
	instance.render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(asked() - afterFill, 1, "被淘汰的那个目录应重新问宿主");
	/* 卸载：Remote 句柄与缓存同一处收尾，之后一次都不该再问宿主（缓存清空本身在外部不可观测，
	   这里断言的是收尾真的跑到了：句柄没了就不再发请求）。 */
	const beforeUnmount = asked();
	instance.unmount();
	rows.s1.cwd = "/tmp/dsm-cache-0";
	instance.render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(asked() - beforeUnmount, 0, "卸载后不该再问宿主");
	rows.s1.cwd = originalCwd;
});

console.log("# 12. 面板内选择模式（在对话面板里勾选消息，再从浮条导出）");

/*
 * 这一段单独起一个实例：前面的用例在收尾时把主实例的每个 effect 清理函数都跑过一遍，
 * 勾选框的观察者那时就摘掉了，只有新实例才带着活着的安装器。
 */
unmountLiveInstances();
const selectionInstance = await bootInstance();
const inPanel = (id, props) => selectionInstance.render(id, props);
const panelRows = () => openSubmenu("session-menu-export", inPanel).items;
const panelEntry = () => panelRows().find((row) => row.props.key === "panel");
const selectionBar = () => inPanel("session-menu-selection-bar", { t });
const resultDialog = () => inPanel("session-menu-export-result", { t });

/** 一行对话：只带 ui-chat 真的写在 DOM 上的那几个属性，类名（CSS 模块本地名）一概不用。 */
const makeRow = (nodeId, kind, options = {}) => {
	const row = new FakeNode("div");
	row.setAttribute("data-chat-flow-kind", kind);
	row.setAttribute("data-chat-node-key", nodeId);
	row.setAttribute("data-chat-flow-key", `flow-${nodeId}`);
	if (options.hidden === true) row.setAttribute("data-turn-process-hidden", "");
	if (typeof options.top === "number") row.getBoundingClientRect = () => ({ top: options.top, bottom: options.top + 80 });
	return row;
};
/** 当前 DOM 里的对话行（`data-chat-flow-kind`）—— 换掉它等于换了一屏对话。 */
const setTranscript = (list) => {
	transcriptRows = list;
};
const boxAttrs = "data-session-menu-checkbox";
const boxesOf = (row) => row.children.filter((child) => child.attributes[boxAttrs] !== undefined);
const boxOf = (row) => boxesOf(row)[0];
/** 点一下行上的勾选框：替身直接调 click 处理器，`stopPropagation` 记到事件对象上供断言。 */
const clickBox = (box) => {
	const stopped = [];
	box.emit("click", { stopPropagation: () => stopped.push(true) });
	return stopped;
};
/** 元素树里所有 React 元素（字符串标签与组件都算），按深度优先顺序。 */
const elementsOf = (element, out = []) => {
	if (element === null || element === void 0 || typeof element !== "object") return out;
	if (Array.isArray(element)) {
		for (const child of element) elementsOf(child, out);
		return out;
	}
	if (element.type !== undefined) out.push(element);
	if (element.props?.children !== undefined) elementsOf(element.props.children, out);
	return out;
};
const byClass = (element, className) => elementsOf(element).filter((node) => typeof node.props?.className === "string" && node.props.className.split(" ").includes(className));
const selectionCount = (bar) => byClass(bar, "dsm-selection-count")[0].props.children;
const rangeChip = (bar, label) => byClass(bar, "dsm-export-range").find((node) => node.props.children === label);
const formatChip = (bar, label) => byClass(bar, "dsm-export-format").find((node) => node.props.children === label);
/** 浮条右端那两个按钮：先导出、再取消（顺序即设计）。 */
const barButtons = (bar) => elementsOf(bar).filter((node) => node.props?.variant === "outline");
/** 进模式：主视图必须是这个会话，行也必须是这一屏的。 */
const enterMode = async () => {
	rows.s1.retainedBy = { mainView: 1 };
	panelEntry().props.onSelect();
	await flush(2);
	return selectionBar();
};
/** 退出模式；留下活着的模式会让下一条用例从半路开始。 */
const leaveMode = () => {
	const bar = selectionBar();
	if (bar !== null) barButtons(bar)[1].props.onClick();
	rows.s1.retainedBy = { mainView: 0 };
};

await check("菜单里那一行把模式打开：左右两行长出勾选框，工具行只留左侧槽位，浮条报「已选 0 / 2 条」，栈里没有第二份", async () => {
	resetExportStubs();
	conversationMode = "ready";
	conversationNodes = new Map([
		["n1", { kind: "user", anchorSeq: 1 }],
		["n2", { kind: "assistant-step", anchorSeq: 99, data: { finalNode: { seq: 4 } } }],
		["n3", { kind: "tool-call", anchorSeq: 5 }]
	]);
	setTranscript([makeRow("n1", "user"), makeRow("n2", "assistant-step"), makeRow("n3", "tool-call")]);
	const bar = await enterMode();
	assert.ok(bar !== null, "进模式后浮条要出现");
	assert.equal(selectionCount(bar), t("select.count", { n: 0, total: 2 }), "只有正文行算数：工具行不进总数");
	for (const row of transcriptRows.slice(0, 2)) {
		assert.equal(boxesOf(row).length, 1, "正文行恰好一个勾选框");
	}
	/* 工具调用不进文档，所以那行只留左边槽位、不长勾选框（槽位仍要靠它保持气泡同一条左边线）。 */
	assert.equal(boxesOf(transcriptRows[2]).length, 0, "工具行不该有勾选框");
	for (const row of transcriptRows) {
		assert.equal(row.getAttribute("data-session-menu-selectable") !== null, true, "每行都要打上记号，气泡才对得齐");
	}
	/* 同一屏里只该有一个浮条：它挂在 shell.overlay 上，重复注册会让计数出现两份。 */
	assert.equal(selectionInstance.registrations.filter((entry) => entry.id === "session-menu-selection-bar").length, 1);
});

await check("勾选框只改勾选：不触发行自己的点击；重复同步不会重复挂框，勾选状态跟着共享状态走", async () => {
	const bar = selectionBar();
	assert.equal(selectionCount(bar), t("select.count", { n: 0, total: 2 }));
	const first = transcriptRows[0];
	const stopped = clickBox(boxOf(first));
	assert.equal(stopped.length, 1, "勾选框的点击必须 stopPropagation，否则会顺带打开会话");
	assert.equal(selectionCount(selectionBar()), t("select.count", { n: 1, total: 2 }));
	/* 行被重新渲染（同一节点、同一身份）：框不该再挂一个，勾选状态从共享状态读回来。 */
	const observer = observers.find((entry) => entry.disconnected !== true);
	observer.callback([{ target: document.body, addedNodes: [first], removedNodes: [] }]);
	assert.equal(boxesOf(first).length, 1, "同一行第二次同步仍然是那个框");
	assert.equal(boxOf(first).checked, true, "同步后框的 checked 要反映已勾选");
	clickBox(boxOf(first));
	assert.equal(selectionCount(selectionBar()), t("select.count", { n: 0, total: 2 }));
	leaveMode();
	assert.equal(selectionBar(), null, "取消后浮条应消失");
	for (const row of transcriptRows) assert.equal(boxesOf(row).length, 0, "退出后行上不留勾选框");
});

await check("全选 / 全不选 / 截止到当前位置：都只覆盖已经加载的那几行", async () => {
	const loaded = transcriptRows;
	const bar = await enterMode();
	rangeChip(bar, t("select.all")).props.onClick();
	assert.equal(selectionCount(selectionBar()), t("select.count", { n: 2, total: 2 }), "全选只覆盖能进文档的正文行");
	rangeChip(selectionBar(), t("select.none")).props.onClick();
	assert.equal(selectionCount(selectionBar()), t("select.count", { n: 0, total: 2 }));
	/* 视口：用一个滚动容器把第 3 行挡在可视区外，截止到当前位置应只勾前两行。 */
	const scroller = new FakeNode("div");
	scroller.style.overflowY = "auto";
	scroller.getBoundingClientRect = () => ({ top: 100, bottom: 500 });
	const boxes = [makeRow("n1", "user", { top: 120 }), makeRow("n2", "assistant-step", { top: 700 }), makeRow("n3", "tool-call", { top: 720 })];
	for (const row of boxes) scroller.appendChild(row);
	const previousStyle = globalThis.getComputedStyle;
	globalThis.getComputedStyle = (node) => ({ overflowY: node?.style?.overflowY ?? "visible" });
	try {
		leaveMode();
		setTranscript(boxes);
		const next = await enterMode();
		assert.equal(selectionCount(next), t("select.count", { n: 0, total: 2 }));
		rangeChip(next, t("select.through")).props.onClick();
		assert.equal(selectionCount(selectionBar()), t("select.count", { n: 1, total: 2 }), "折叠线以下的助手行不该被勾上");
		leaveMode();
	} finally {
		globalThis.getComputedStyle = previousStyle;
		setTranscript(loaded);
	}
});

await check("导出 Markdown：只喂勾选的那几条，带上面板里选的目录，完事儿退出模式并出结果弹窗", async () => {
	resetExportStubs();
	const bar = await enterMode();
	/* 勾前两行：用户消息 + 助手消息；工具调用那行不勾。 */
	clickBox(boxOf(transcriptRows[0]));
	clickBox(boxOf(transcriptRows[1]));
	assert.equal(selectionCount(selectionBar()), t("select.count", { n: 2, total: 2 }));
	formatChip(bar, t("menu.exportMarkdown")).props.onClick();
	assert.equal(formatChip(selectionBar(), t("menu.exportMarkdown")).props.className.includes("dsm-export-format-on"), true, "选中的格式要亮起来");
	/* 选目录：走内核的目录选择器。 */
	rangeChip(selectionBar(), t("export.chooseFolder")).props.onClick();
	await flush(2);
	assert.equal(calls.picked, 1);
	const withDirectory = selectionBar();
	assert.ok(rangeChip(withDirectory, "/Users/leon/Documents/导出") !== void 0, "选完目录后浮条上要显示它");
	barButtons(withDirectory)[0].props.onClick();
	await flush();
	assert.equal(calls.exportFiles.length, 1, "落盘只发一次");
	assert.equal(calls.exportFiles[0].directory, "/Users/leon/Documents/导出");
	assert.match(calls.exportFiles[0].fileName, /\.md$/);
	const documentText = calls.exportFiles[0].content;
	assert.match(documentText, /帮我看看这个 bug/);
	assert.match(documentText, /看好了/);
	assert.doesNotMatch(documentText, /bash/, "没勾的工具调用不该进文档");
	assert.equal(selectionBar(), null, "导出成功后模式应退出");
	const result = resultDialog();
	assert.ok(result !== null, "成功后要给结果弹窗（路径 + 在访达中显示）");
	result.props.onClose();
	rows.s1.retainedBy = { mainView: 0 };
});

await check("复制为 Markdown：剪贴板里只有勾选的消息，一条没勾时导出按钮点不动", async () => {
	resetExportStubs();
	clipboardWrites.length = 0;
	const bar = await enterMode();
	assert.equal(barButtons(bar)[0].props.disabled, true, "一条没勾时导出按钮应禁用");
	clickBox(boxOf(transcriptRows[0]));
	barButtons(selectionBar())[0].props.onClick();
	await flush();
	assert.equal(clipboardWrites.length, 1);
	assert.match(clipboardWrites[0], /帮我看看这个 bug/);
	assert.doesNotMatch(clipboardWrites[0], /看好了/);
	assert.equal(selectionBar(), null, "复制成功后模式应退出");
	rows.s1.retainedBy = { mainView: 0 };
});

await check("内核对话服务拿不到节点时退回 DOM 顺序对齐：勾中的正文行各自对上自己的事件", async () => {
	resetExportStubs();
	clipboardWrites.length = 0;
	conversationMode = "missing";
	try {
		/* 只勾助手那一行：对齐落到了别的事件上，用户消息就会被一起带出来。 */
		const bar = await enterMode();
		clickBox(boxOf(transcriptRows[1]));
		barButtons(selectionBar())[0].props.onClick();
		await flush();
		assert.equal(clipboardWrites.length, 1);
		assert.match(clipboardWrites[0], /看好了/);
		assert.doesNotMatch(clipboardWrites[0], /帮我看看这个 bug/, "顺序对齐要落在助手那条事件上");
		/* 全选：两行正文都进文档，工具行既不勾也不导出。 */
		const second = await enterMode();
		rangeChip(second, t("select.all")).props.onClick();
		assert.equal(selectionCount(selectionBar()), t("select.count", { n: 2, total: 2 }));
		barButtons(selectionBar())[0].props.onClick();
		await flush();
		assert.equal(clipboardWrites.length, 2);
		assert.match(clipboardWrites[1], /帮我看看这个 bug/);
		assert.match(clipboardWrites[1], /看好了/);
		assert.doesNotMatch(clipboardWrites[1], /bash/, "工具调用不进文档");
	} finally {
		conversationMode = "ready";
		rows.s1.retainedBy = { mainView: 0 };
	}
});

await check("读历史失败：浮条里报错，模式与勾选都留着（重勾一遍才是真的贵）", async () => {
	resetExportStubs();
	projectionsFailure = { ok: false, error: new Error("session/page: projections unavailable") };
	const bar = await enterMode();
	clickBox(boxOf(transcriptRows[0]));
	barButtons(selectionBar())[0].props.onClick();
	await flush();
	const failed = selectionBar();
	assert.ok(failed !== null, "失败不该把浮条收掉");
	const error = byClass(failed, "dsm-selection-error")[0];
	assert.ok(error !== void 0, "错因要显示在浮条里");
	assert.match(String(error.props.children), /projections unavailable/);
	assert.equal(selectionCount(failed), t("select.count", { n: 1, total: 2 }), "勾选不能丢");
	assert.equal(calls.exportFiles.length, 0);
	leaveMode();
});

await check("主视图换了会话：模式自动退出、行上勾选框一并摘掉", async () => {
	resetExportStubs();
	const bar = await enterMode();
	clickBox(boxOf(transcriptRows[0]));
	assert.equal(selectionCount(selectionBar()), t("select.count", { n: 1, total: 2 }));
	rows.s1.retainedBy = { mainView: 0 };
	publishSessions();
	await flush(2);
	assert.equal(selectionBar(), null, "换了会话就该退出");
	for (const row of transcriptRows) assert.equal(boxesOf(row).length, 0);
});

await check("Esc 退出；主视图不是这个会话时拒绝进入，也不留勾选框", async () => {
	resetExportStubs();
	await enterMode();
	assert.equal(typeof windowListeners.get("keydown"), "function", "进模式后要挂 Esc 监听");
	windowListeners.get("keydown")({ key: "Escape" });
	assert.equal(selectionBar(), null);
	/* 拒绝进入：这条会话不在主视图上时，勾选框无处可挂。 */
	rows.s1.retainedBy = { mainView: 0 };
	panelEntry().props.onSelect();
	await flush(2);
	assert.equal(selectionBar(), null, "没打开该会话就不该进模式");
	for (const row of transcriptRows) assert.equal(boxesOf(row).length, 0);
});
console.log("# 13. 平台差异：打开方式清单合并 / 应用命名 / 在资源管理器中显示");

/**
 * Run one case with the host stub reporting another platform.
 *
 * The plugin asks `hostPlatform()` once per mount and keeps the answer in module state, so a platform switch
 * needs a fresh instance (`bootInstance` above); the stub is restored right after the case.
 * @param platform - `win32` / `darwin`.
 * @param fn - callback.
 */
const withHostPlatform = async (platform, fn) => {
	const previous = hostPlatformValue;
	hostPlatformValue = platform;
	try {
		return await fn();
	} finally {
		hostPlatformValue = previous;
	}
};

/**
 * Run one case with the official Launch Services list replaced.
 * @param entries - the `workspacePathApplications` value.
 * @param fn - callback.
 */
const withOfficialApplications = async (entries, fn) => {
	const original = services.remote.session.workspacePathApplications;
	services.remote.session.workspacePathApplications = async () => {
		calls.apps += 1;
		return { ok: true, value: entries };
	};
	try {
		return await fn();
	} finally {
		services.remote.session.workspacePathApplications = original;
	}
};

/** Render the open-with submenu of an instance and wait for the async application list to land. */
const openWithOf = async (instance) => {
	instance.render("session-menu-open-with", submenuProps);
	await new Promise((resolve) => setTimeout(resolve, 5));
	return openSubmenu("session-menu-open-with", instance.render);
};

await check("宿主是 win32：不合并官方系统列表（MiniMax Code 之类漏不进来），只列宿主清单", async () => {
	await withHostPlatform("win32", async () => {
		const instance = await bootInstance();
		const previousCatalog = catalogApplications;
		catalogApplications = [
			{ id: "C:\\Users\\leon\\AppData\\Local\\Programs\\Trae CN\\Trae CN.exe", name: "Trae CN", kind: "editor", icon: "" },
			{ id: "C:\\Windows\\System32\\cmd.exe", name: "命令提示符", kind: "terminal", icon: "" }
		];
		try {
			await withOfficialApplications([
				{ id: "C:\\Windows\\explorer.exe", name: "Windows 资源管理器", default: true, icon: null },
				{ id: "C:\\Program Files\\MiniMax Code\\MiniMax Code.exe", name: "MiniMax Code", default: false, icon: null },
				{ id: "C:\\Tools\\Trae CN.exe", name: "TRAE CN", default: false, icon: null }
			], async () => {
				const askedBefore = calls.apps;
				const { items } = await openWithOf(instance);
				assert.equal(calls.apps, askedBefore, "win32 上官方列表按扩展名列，对目录没有意义，必须整个不查");
				assert.deepEqual(items.map((item) => item.props.children), [
					'menu.openWith|{"name":"Trae CN"}',
					'menu.openWith|{"name":"app.commandPrompt"}'
				], "子菜单只该有宿主清单两项，顺序照清单");
				assert.equal(items.some((item) => String(item.props.children).includes("MiniMax Code")), false, "MiniMax Code 命中旧名字正则（code），正是 win32 必须跳过官方列表的原因");
				assert.equal(items.some((item) => String(item.props.children).includes("explorer")), false, "官方列表的默认项（资源管理器）也不该混进来");
				assert.equal(items.every((item) => item.props.key.startsWith("C:")), true, "每一项都来自宿主探测到的绝对 .exe 路径");
			});
		} finally {
			catalogApplications = previousCatalog;
			instance.unmount();
		}
	});
});
await check("宿主是 darwin：官方列表照旧合并（默认项 → 宿主清单 → 系统里的开发类应用，按 id 去重）", async () => {
	await withHostPlatform("darwin", async () => {
		const instance = await bootInstance();
		const previousCatalog = catalogApplications;
		catalogApplications = [
			{ id: "/Applications/Xcode.app", name: "Xcode", kind: "editor", icon: "" },
			{ id: "/System/Applications/Utilities/Terminal.app", name: "终端", kind: "terminal", icon: "" }
		];
		try {
			await withOfficialApplications([
				{ id: "/System/Library/CoreServices/Finder.app", name: "访达", default: true, icon: null },
				{ id: "/Applications/Xcode.app", name: "Xcode", default: false, icon: null },
				{ id: "/Applications/Sublime Text.app", name: "Sublime Text", default: false, icon: null },
				{ id: "/Applications/Shadowrocket.app", name: "Shadowrocket", default: false, icon: null }
			], async () => {
				const askedBefore = calls.apps;
				const { items } = await openWithOf(instance);
				assert.equal(calls.apps, askedBefore + 1, "darwin 上仍要问一次官方 Launch Services 列表");
				assert.deepEqual(items.map((item) => item.props.children), [
					'menu.openWith|{"name":"app.finder"}',
					'menu.openWith|{"name":"Xcode"}',
					'menu.openWith|{"name":"app.terminal"}',
					'menu.openWith|{"name":"Sublime Text"}'
				], "顺序：官方默认项 → 宿主清单 → 官方列表里像开发工具的那条；Xcode 两张表都有，去重后只剩一项");
				assert.equal(items.filter((item) => String(item.props.children).includes("Xcode")).length, 1, "同 id 的两条必须去重");
				assert.equal(items.some((item) => String(item.props.children).includes("Shadowrocket")), false, "不命中开发工具正则的系统应用仍被过滤");
			});
		} finally {
			catalogApplications = previousCatalog;
			instance.unmount();
		}
	});
});
await check("win32 应用名：绝对 .exe 路径取文件名，explorer / wt / cmd / powershell 走新字典键", async () => {
	await withHostPlatform("win32", async () => {
		const previousCatalog = catalogApplications;
		catalogApplications = [
			{ id: "C:\\Users\\leon\\AppData\\Local\\Programs\\Trae CN\\Trae CN.exe", name: "TRAE CN（宿主系统名）", kind: "editor", icon: "" },
			{ id: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", name: "Windows PowerShell（宿主系统名）", kind: "terminal", icon: "" },
			{ id: "C:\\Windows\\System32\\cmd.exe", name: "命令提示符（宿主系统名）", kind: "terminal", icon: "" },
			{ id: "C:\\Users\\leon\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe", name: "Windows Terminal（宿主系统名）", kind: "terminal", icon: "" },
			{ id: "C:\\Windows\\explorer.exe", name: "Windows 资源管理器（宿主系统名）", kind: "fileManager", icon: "" },
			{ id: "C:\\Users\\leon\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe", name: "Visual Studio Code（宿主系统名）", kind: "editor", icon: "" }
		];
		const instance = await bootSettingsInstance();
		try {
			const block = childBlock(instance.render, "openWith");
			assert.deepEqual(
				block.props.children.map((row) => row.props["data-session-menu-child"]),
				catalogApplications.map((entry) => `openWith:${entry.id}`),
				"二级开关的 key 仍是宿主给的绝对路径"
			);
			assert.deepEqual(
				block.props.children.map((row) => row.props.children[0].props.children),
				["Trae CN", "app.powershell", "app.commandPrompt", "app.windowsTerminal", "app.explorer", "Code"],
				"名字取 .exe 文件名（与系统语言无关），已知程序走界面语言字典，不照抄宿主报的系统名"
			);
			const { zh, en } = dictionaries[0].dicts;
			for (const key of ["app.explorer", "app.windowsTerminal", "app.commandPrompt", "app.powershell"]) {
				assert.equal(typeof zh[key], "string", `${key} 缺中文文案`);
				assert.equal(typeof en[key], "string", `${key} 缺英文文案`);
				assert.notEqual(zh[key].trim(), "", `${key} 的中文文案不能为空`);
				assert.notEqual(en[key].trim(), "", `${key} 的英文文案不能为空`);
			}
			/* Powershell 的产品名中英一致，其余三项必须真的翻译过。 */
			assert.notEqual(zh["app.explorer"], en["app.explorer"]);
			assert.notEqual(zh["app.windowsTerminal"], en["app.windowsTerminal"]);
			assert.notEqual(zh["app.commandPrompt"], en["app.commandPrompt"]);
		} finally {
			catalogApplications = previousCatalog;
			instance.unmount();
		}
	});
});
await check("宿主是 win32：菜单里那句「在访达中显示」改成「在文件资源管理器中显示」", async () => {
	await withHostPlatform("win32", async () => {
		const instance = await bootInstance();
		try {
			assert.equal(instance.render("session-menu-reveal", menuProps).props.children, "menu.revealExplorer", "win32 走 menu.revealExplorer");
		} finally {
			instance.unmount();
		}
	});
});

console.log("# 14. 项目菜单：⋯ 换成插件菜单，编辑项目，移除与归档");
/** 项目元数据存储键：与 client.js 的 PROJECT_KEY 逐字一致。 */
const PROJECT_KEY = "dsh.session-menu.projects.v1";
/**
 * 项目菜单用一份独立实例：它自己的开关、存储与 body 上的捕获监听。
 * 最后一节才启动，所以它覆盖掉主实例的 body 监听不会影响前面的用例。
 */
const projectInstance = await bootInstance("{}");
/* 本节要断言写入：把实例启动时那份假存储重新挂上，直到本节结束。 */
globalThis.localStorage = projectInstance.storage;
const projectRender = (id, props) => projectInstance.render(id, props);
const ALPHA = "/Users/leon/projects/alpha";
const BETA = "/Users/leon/projects/beta";
const GAMMA = "/Users/leon/projects/gamma";
const DELTA = "/Users/leon/projects/delta";
const projectItems = [
	{ workspaceId: "w-alpha", path: ALPHA, title: "Alpha", sessionIds: ["p1", "p2"], createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
	{ workspaceId: "w-gamma", path: GAMMA, title: "Gamma", sessionIds: ["p3"], createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" }
];
/** 项目存储的当前内容（没写过就是 null）。 */
const projectStoreRaw = () => {
	const raw = projectInstance.storage.raw(PROJECT_KEY);
	return raw === null ? null : JSON.parse(raw);
};
/** 点一下项目行的 ⋯：事件走安装器挂在 body 上的捕获监听。 */
const clickProjectTrigger = (trigger) => {
	const listeners = document.body.listeners?.click ?? [];
	assert.equal(listeners.length > 0, true, "安装器应当在 body 上挂捕获监听");
	let prevented = 0;
	let stopped = 0;
	for (const listener of listeners) listener({ target: trigger, preventDefault: () => { prevented += 1; }, stopPropagation: () => { stopped += 1; } });
	return { prevented, stopped };
};
/** 取当前打开的项目菜单：面板是 Fragment(遮罩, MenuSurface)，六行菜单项挂在 MenuSurface 下。 */
const mountProjectMenu = () => {
	const host = projectRender("session-menu-project-menu", { t });
	assert.ok(host !== null && host !== void 0, "菜单应当是打开的");
	const panel = renderComponent(host.type, host.props);
	const [backdrop, surface] = childNodes(panel);
	return { backdrop, surface, items: childNodes(surface) };
};
/** 编辑弹窗：名称输入框、源文件夹列表（每行已渲染成 div）与底部两个按钮。 */
const editDialog = () => {
	const host = projectRender("session-menu-project-edit", { t });
	if (host === null || host === void 0) return null;
	const form = renderComponent(host.type, host.props);
	const list = form.props.children[1].props.children[1];
	const nodes = childNodes(list);
	return {
		form,
		list,
		rows: nodes.filter((element) => element.type !== "button").map((element) => renderComponent(element.type, element.props)),
		add: nodes.find((element) => element.type === "button")
	};
};
/** 取某一源文件夹行里写着指定文案的那个按钮。 */
const folderAction = (row, label) => {
	const actions = childNodes(row)[2];
	return childNodes(actions).find((element) => element.props?.children === label);
};
/** 开关键：每次都重新渲染设置区块，不拿过期节点。 */
const setProjectMenuSwitch = (enabled) => {
	const control = readSettings(projectInstance.render).find((entry) => entry.key === "projectMenu").control;
	control.props.onChange(enabled);
};

await check("⋯ 打开的是插件菜单：六行、顺序固定、没有未读时「全部标为已读」不可点", async () => {
	const rows = setProjectView(projectItems);
	assert.deepEqual(clickProjectTrigger(rows[0].trigger), { prevented: 1, stopped: 1 }, "⋯ 必须被拦下来，内核菜单才不弹");
	const { backdrop, surface, items } = mountProjectMenu();
	assert.deepEqual(surface.props.style, { left: 84, top: 138 }, "面板从 ⋯ 的左缘往下挂（顶到视口右边才回拉），不在标题那边");
	assert.equal(items.length, 6, "菜单就这六项");
	assert.deepEqual(items.map((item) => item.props.children), [
		"project.pin",
		"project.edit",
		"menu.revealFinder",
		"project.markAllRead",
		"project.archiveAll",
		"project.remove"
	]);
	assert.equal(items[3].props.disabled, true, "一条未读都没有时不该能点");
	assert.equal(items[3].props.separatorBefore, true, "「全部标为已读」前画分隔线");
	assert.equal(items[4].props.disabled, false);
	assert.equal(items[5].props.danger, true, "移除项目是危险项");
	backdrop.props.onPointerDown();
	assert.equal(projectRender("session-menu-project-menu", { t }), null, "点遮罩就收起来");
});

await check("只有 ⋯ 这一个按钮会拦下来：新建会话、标题、未分组行都放行", async () => {
	const rows = setProjectView(projectItems);
	assert.deepEqual(clickProjectTrigger(rows[0].newSession), { prevented: 0, stopped: 0 }, "新建会话按钮不该被拦");
	assert.deepEqual(clickProjectTrigger(rows[0].title), { prevented: 0, stopped: 0 }, "标题本身不是按钮");
	const ungrouped = new FakeNode("div");
	ungrouped.setAttribute("data-row-key", "workspace:");
	const button = new FakeNode("button");
	const actions = new FakeNode("span");
	actions.className = "JoiKIa_rowActions";
	actions.onQuery = (selector) => (selector === "button" ? button : null);
	actions.appendChild(button);
	ungrouped.appendChild(actions);
	ungrouped.onQuery = (selector) => (selector.includes("rowActions") ? actions : null);
	assert.deepEqual(clickProjectTrigger(button), { prevented: 0, stopped: 0 }, "「未分组」没有项目可管");
});

await check("置顶：按路径写进项目存储，行上有钉标记，不再重排内核列表", async () => {
	const rows = setProjectView([projectItems[1], projectItems[0]]);
	clickProjectTrigger(rows[1].trigger);
	let menu = mountProjectMenu();
	assert.equal(menu.items[0].props.children, "project.pin", "还没钉住时是「置顶项目」");
	menu.items[0].props.onSelect();
	assert.deepEqual(projectStoreRaw().pinned, [ALPHA], "钉的是路径，不是会变的 workspaceId");
	assert.deepEqual(calls.workspace.inserted, [], "置顶不再调 insertBefore：置顶区由插件自己画");
	assert.equal(rows[1].row.getAttribute("data-session-menu-project-pinned"), "true", "行上要有钉住标记");
	assert.equal(rows[1].text.children.some((node) => String(node.className).includes("dsm-project-pin")), true, "标题前要有钉图标");
	clickProjectTrigger(rows[1].trigger);
	menu = mountProjectMenu();
	assert.equal(menu.items[0].props.children, "project.unpin", "钉住之后同一项变成「取消置顶」");
	menu.backdrop.props.onPointerDown();
});

await check("置顶区：钉住的项目搬进「置顶」，工作区里藏起来，折叠与展开都记住", async () => {
	/* 搭一段真实形状的侧边栏：header + tree > groupSection > 项目行；用 gamma 做实验，alpha 的钉住状态留给后面的用例 */
	const section = new FakeNode("div");
	section.className = "Kjh-qa_groupSection";
	const tree = new FakeNode("div");
	tree.setAttribute("role", "tree");
	shelfTreeFixture = tree;
	workspaceSection.appendChild(tree);
	globalThis.document.body.appendChild(workspaceSection);
	const rows = setProjectView([projectItems[1], projectItems[0]], [], ["s1"]);
	section.appendChild(rows[0].row);
	tree.appendChild(section);
	const shelfOf = () => workspaceSection.children.find((node) => node.getAttribute("data-session-menu-shelf") !== null);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[0].props.onSelect();
	const shelf = shelfOf();
	assert.ok(shelf !== void 0, "钉住之后要出现置顶区");
	assert.equal(section.style.display, "none", "工作区列表里那份要藏起来");
	assert.ok(shelf.children.length >= 2, "展开时是「表头 + 至少一组」");
	const head = shelf.children[0];
	const caretOf = (node) => node.querySelectorAll(".dsm-shelf-chevron")[0];
	const foldOf = (node) => node.querySelectorAll(".dsm-shelf-fold")[0];
	assert.equal(caretOf(head).getAttribute("data-open"), "true", "展开时箭头朝下");
	assert.ok(foldOf(head) !== void 0, "表头有折叠按钮");
	const headFold = foldOf(head);
	assert.equal(headFold.children[0].textContent, "shelf.title", "标题在左");
	assert.equal(typeof headFold.children[1].getAttribute("data-open"), "string", "折叠箭头跟在标题右边（悬停才露出来）");
	assert.equal(head.querySelectorAll(".dsm-shelf-title")[0].textContent, "shelf.title", "表头写着「置顶」");
	assert.equal(head.querySelectorAll(".dsm-shelf-action").length, 0, "表头干干净净：只有一个折叠箭头，没有排序入口");
	const classes = [];
	const walkShelf = (node) => {
		classes.push(String(node.className ?? ""));
		for (const child of node.children ?? []) walkShelf(child);
	};
	walkShelf(shelf);
	assert.equal(shelf.querySelectorAll(".dsm-shelf-label").some((node) => node.textContent === "Gamma"), true, "置顶区里写着项目名");
	const projectRow = shelf
		.querySelectorAll(".dsm-shelf-project")
		.find((node) => node.querySelectorAll(".dsm-shelf-label").some((label) => label.textContent === "Gamma"));
	const projectActions = projectRow.querySelectorAll(".dsm-shelf-action");
	assert.equal(projectActions.length, 1, "置顶区里的项目行带一个操作按钮（否则没法取消置顶）");
	assert.equal(projectActions[0].getAttribute("aria-label"), 'shelf.actionsNamed|{"name":"Gamma"}', "操作按钮说明是哪个项目");
	projectActions[0].emit("click", { stopPropagation() {} });
	const shelfMenu = mountProjectMenu();
	assert.equal(shelfMenu.items[0].props.children, "project.unpin", "从置顶区打开的还是项目菜单，第一项是取消置顶");
	shelfMenu.backdrop.props.onPointerDown();
	foldOf(head).emit("click", {});
	const folded = shelfOf();
	assert.equal(folded.children.length, 2, "折叠后只剩表头和「项目」小标题");
	assert.equal(caretOf(folded.children[0]).getAttribute("data-open"), "false", "折叠时箭头朝右");
	foldOf(folded.children[0]).emit("click", {});
	assert.ok(shelfOf().children.length >= 2, "再点一次展开展开");
	/* 工作区表头的折叠按钮 */
	const fold = headerRow.children.find((node) => node.getAttribute("data-session-menu-section-fold") !== null);
	assert.ok(fold !== void 0, "工作区表头要长出折叠按钮");
	fold.emit("click", {});
	assert.equal(fold.getAttribute("aria-label"), "shelf.unfoldWorkspaces", "点过之后按钮变成「展开工作区」");
	fold.emit("click", {});
	assert.equal(fold.getAttribute("aria-label"), "shelf.foldWorkspaces", "再点一次回到「折叠工作区」");
	/* 单独钉住的会话：行上有取消置顶按钮，点一下就从内核的钉住集合里摘掉 */
	const loose = shelfOf().querySelectorAll(".dsm-shelf-loose");
	assert.equal(loose.length, 1, "s1 单独钉住时是置顶区里的一条会话");
	const unpin = loose[0].querySelectorAll(".dsm-shelf-action");
	assert.equal(unpin.length, 1, "单独钉住的会话也要能取消");
	assert.equal(unpin[0].getAttribute("aria-label"), "shelf.unpin");
	unpin[0].emit("click", { stopPropagation() {} });
	assert.deepEqual(calls.workspace.unpinned, ["s1"], "取消置顶走内核的 unpinSession");
	await flush(2);
	assert.equal(shelfOf()?.querySelectorAll(".dsm-shelf-loose").length ?? 0, 0, "取消后置顶区里不该再有这条会话");
	/* 收尾：取消 gamma 的钉住，置顶区与隐藏标记都要消失；alpha 的钉住状态保持不变 */
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[0].props.onSelect();
	assert.equal(section.style.display, "", "工作区里那份要放回来");
	assert.equal(rows[0].row.getAttribute("data-session-menu-project-pinned"), null);
	assert.deepEqual(projectStoreRaw().pinned, [ALPHA], "收尾后只剩 alpha 还钉着");
	shelfTreeFixture = null;
	tree.remove();
	globalThis.document.body.children = globalThis.document.body.children.filter((node) => node !== workspaceSection);
});

await check("置顶区：进行中的会话前面转圈，跑完换成状态点", async () => {
	/* 内核在非 idle 时自己画状态（转圈/圆点）而不是渲染插槽；置顶区是自绘的，得照着画一份 */
	const section = new FakeNode("div");
	section.className = "Kjh-qa_groupSection";
	const tree = new FakeNode("div");
	tree.setAttribute("role", "tree");
	shelfTreeFixture = tree;
	workspaceSection.appendChild(tree);
	globalThis.document.body.appendChild(workspaceSection);
	rows.s2 = { id: "s2", displayTitle: "跑着的会话", cwd: DELTA, running: true, blank: false, retainedBy: { mainView: 0 }, projectionValues: { sessionMenuStatus: { phase: "idle", message: "" } } };
	sessionsSnapshot.ids = ["s1", "s2"];
	publishSessions();
	const delta = { workspaceId: "w-delta", path: DELTA, title: "Delta", sessionIds: ["s2"], createdAt: "2026-01-03T00:00:00.000Z", updatedAt: "2026-01-03T00:00:00.000Z" };
	const built = setProjectView([projectItems[0], delta]);
	section.appendChild(built[1].row);
	tree.appendChild(section);
	const shelfOf = () => workspaceSection.children.find((node) => node.getAttribute("data-session-menu-shelf") !== null);
	clickProjectTrigger(built[1].trigger);
	mountProjectMenu().items[0].props.onSelect();
	const running = shelfOf();
	assert.equal(running.querySelectorAll(".dsm-shelf-spinner").length, 1, "进行中的会话前面要转圈");
	assert.equal(running.querySelectorAll(".dsm-shelf-dot").length, 0, "转圈时不再画静态点");
	const cell = running.querySelectorAll(".dsm-shelf-status")[0];
	assert.equal(cell.getAttribute("aria-label"), "shelf.running", "转圈要说明在跑");
	rows.s2.running = false;
	rows.s2.completed = true;
	publishSessions();
	await flush(2);
	const done = shelfOf();
	assert.equal(done.querySelectorAll(".dsm-shelf-spinner").length, 0, "跑完之后转圈要停");
	const dots = done.querySelectorAll(".dsm-shelf-dot");
	assert.equal(dots.length, 1, "跑完留一个状态点");
	assert.equal(dots[0].getAttribute("data-state"), "done");
	/* 外壳的状态源才是实时来源：会话列表摘要要等下一次刷新，跑起来的瞬间只能靠它 */
	rows.s2.running = false;
	rows.s2.completed = false;
	publishSessions();
	await flush(2);
	assert.equal(shelfOf().querySelectorAll(".dsm-shelf-status").length, 1, "状态格一直在，只是空着");
	assert.equal(shelfOf().querySelectorAll(".dsm-shelf-dot").length, 0, "跑结束之后不留点");
	sessionStatuses.set("s2", { running: true, pendingInteraction: void 0, completionUnread: false });
	publishSessionStatuses();
	await flush(2);
	assert.equal(shelfOf().querySelectorAll(".dsm-shelf-spinner").length, 1, "外壳说在跑，置顶区也要转圈");
	assert.equal(shelfOf().querySelectorAll(".dsm-shelf-status")[0].getAttribute("aria-label"), "shelf.running");
	sessionStatuses.set("s2", { running: false, pendingInteraction: { kind: "approval" }, completionUnread: false });
	publishSessionStatuses();
	await flush(2);
	const waiting = shelfOf().querySelectorAll(".dsm-shelf-dot");
	assert.equal(waiting.length, 1, "等你批准的会话不能画成转圈");
	assert.equal(waiting[0].getAttribute("data-state"), "warning", "等你批准是一个黄色状态点");
	sessionStatuses.delete("s2");
	publishSessionStatuses();
	await flush(2);
	clickProjectTrigger(built[1].trigger);
	mountProjectMenu().items[0].props.onSelect();
	delete rows.s2;
	sessionsSnapshot.ids = ["s1"];
	publishSessions();
	setProjectView(projectItems);
	shelfTreeFixture = null;
	tree.remove();
	globalThis.document.body.children = globalThis.document.body.children.filter((node) => node !== workspaceSection);
});

await check("置顶区：内核没挂载的会话从宿主的会话清单里补上", async () => {
	/* 内核只为展开过的项目保留会话行；钉住一个从没展开过的项目时，成员要由宿主清单按 cwd 补 */
	const section = new FakeNode("div");
	section.className = "Kjh-qa_groupSection";
	const tree = new FakeNode("div");
	tree.setAttribute("role", "tree");
	shelfTreeFixture = tree;
	workspaceSection.appendChild(tree);
	globalThis.document.body.appendChild(workspaceSection);
	const built = setProjectView([{ ...projectItems[1], sessionIds: [] }], [], []);
	section.appendChild(built[0].row);
	tree.appendChild(section);
	const shelfOf = () => workspaceSection.children.find((node) => node.getAttribute("data-session-menu-shelf") !== null);
	clickProjectTrigger(built[0].trigger);
	mountProjectMenu().items[0].props.onSelect();
	await flush(8);
	const shelf = shelfOf();
	assert.ok(shelf !== void 0, "钉住之后要出现置顶区");
	assert.deepEqual(shelf.querySelectorAll(".dsm-shelf-session-title").map((node) => node.textContent), ["Remote one"], "只列宿主清单里的真实会话，子代理不算");
	/* 收尾：取消 gamma 的钉住，置顶区与隐藏标记都要消失；alpha 的钉住状态保持不变 */
	clickProjectTrigger(built[0].trigger);
	mountProjectMenu().items[0].props.onSelect();
	assert.deepEqual(projectStoreRaw().pinned, [ALPHA], "收尾后只剩 alpha 还钉着");
	remoteSessionRows = [];
	shelfTreeFixture = null;
	tree.remove();
	globalThis.document.body.children = globalThis.document.body.children.filter((node) => node !== workspaceSection);
});

await check("全部标为已读：一条命令清掉这个项目里所有未读", async () => {
	const rows = setProjectView(projectItems);
	projectRender("session-menu-mark-unread", { sessionId: "p2", displayTitle: "会话三", t, useMenuOpenState: () => [false, () => {}] }).props.onSelect();
	assert.ok(projectRender("session-menu-unread-mark", { sessionId: "p2", t }) !== null, "先把 p2 标成未读");
	clickProjectTrigger(rows[0].trigger);
	let menu = mountProjectMenu();
	assert.equal(menu.items[3].props.disabled, false, "有未读时可以点");
	menu.items[3].props.onSelect();
	assert.equal(projectRender("session-menu-unread-mark", { sessionId: "p2", t }), null, "未读点要消失");
	assert.deepEqual(JSON.parse(projectInstance.storage.raw("dsh.session-menu.unread.v1")).ids, [], "存储里也不能留下未读");
	clickProjectTrigger(rows[0].trigger);
	menu = mountProjectMenu();
	assert.equal(menu.items[3].props.disabled, true, "清空之后又变灰");
	menu.backdrop.props.onPointerDown();
});

await check("移除项目：确认后只摘登记，会话与项目元数据都留着", async () => {
	const rows = setProjectView(projectItems);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[5].props.onSelect();
	const host = projectRender("session-menu-project-confirm", { t });
	const form = renderComponent(host.type, host.props);
	assert.equal(form.props.title, "project.removeTitle");
	assert.match(form.props.description, /project\.removeDesc/);
	const [, confirm] = childNodes(form.props.footer);
	await confirm.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.workspace.deleted, ["w-alpha"], "移除 = 只调 workspace delete");
	assert.deepEqual(calls.workspace.archived, [], "移除项目不该归档任何会话");
	assert.equal(projectRender("session-menu-project-confirm", { t }), null, "成功之后弹窗要关");
	assert.match(projectInstance.storage.raw(PROJECT_KEY) ?? "", /alpha/, "元数据要留着，重新加回文件夹时才能恢复");
});

await check("全部归档：逐个归档并停止活动，失败时给一条提示", async () => {
	const rows = setProjectView(projectItems);
	clickProjectTrigger(rows[1].trigger);
	mountProjectMenu().items[4].props.onSelect();
	let host = projectRender("session-menu-project-confirm", { t });
	let form = renderComponent(host.type, host.props);
	assert.equal(form.props.title, "project.archiveTitle");
	assert.match(form.props.description, /"n":1/);
	await childNodes(form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.workspace.archived, [["p3", { stopActivity: true }]], "每个会话一次 archive，带上停止活动");
	workspaceArchiveFailure = new Error("boom");
	clickProjectTrigger(rows[1].trigger);
	mountProjectMenu().items[4].props.onSelect();
	host = projectRender("session-menu-project-confirm", { t });
	form = renderComponent(host.type, host.props);
	await childNodes(form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	const toast = projectRender("session-menu-open-toast", {});
	assert.ok(toast !== null, "归档失败要弹提示");
	assert.match(toast.props.text, /project\.archiveFailed/);
	toast.props.onDone();
	workspaceArchiveFailure = null;
});

await check("编辑项目：改名、加文件夹，换主文件夹 = 新登记 + 旧文件夹降级", async () => {
	const rows = setProjectView([projectItems[0], projectItems[1]]);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[1].props.onSelect();
	let edit = editDialog();
	assert.ok(edit !== null, "「编辑项目」要打开弹窗");
	assert.equal(edit.rows.length, 1, "一开始只有主文件夹那一行");
	const input = findByAttr(edit.form, "className", "dsm-project-input");
	assert.equal(input.props.value, "Alpha", "名称预填当前标题");
	input.props.onChange({ target: { value: "   " } });
	childNodes(edit.form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	edit = editDialog();
	const errorLine = findByAttr(edit.form, "className", "dsm-error-text");
	assert.ok(errorLine !== void 0, "空名称要拦下来");
	assert.equal(JSON.stringify(errorLine.props.children).includes("project.nameRequired"), true);
	findByAttr(edit.form, "className", "dsm-project-input").props.onChange({ target: { value: "Alpha 2" } });
	childNodes(edit.form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.workspace.renamed.at(-1), ["w-alpha", "Alpha 2"], "改名走 workspace rename");
	assert.equal(editDialog(), null, "保存成功要关弹窗");
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[1].props.onSelect();
	findByAttr(editDialog().form, "className", "dsm-project-input").props.onChange({ target: { value: "Alpha 2" } });
	directoryPickerValue = BETA;
	editDialog().add.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	edit = editDialog();
	assert.equal(edit.rows.length, 2, "主文件夹 + 一个额外文件夹");
	assert.equal(childNodes(edit.rows[1])[1].props.children[0].props.children, "beta", "行上显示文件夹名");
	const promote = folderAction(edit.rows[1], "project.setPrimary");
	assert.ok(promote !== void 0, "额外文件夹能给「设为主要」");
	promote.props.onClick();
	edit = editDialog();
	folderAction(edit.rows[1], "project.primaryConfirmAction").props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.workspace.created, [{ path: BETA }], "换主文件夹 = 给新路径登记一个工作区");
	assert.equal(calls.workspace.deleted.at(-1), "w-alpha", "旧登记随后摘掉");
	assert.deepEqual(calls.workspace.renamed.at(-1), ["w-created-1", "Alpha 2"], "新登记要用项目自己的名字");
	const stored = projectStoreRaw();
	assert.deepEqual(stored.pinned, [BETA], "钉标记跟着主文件夹走");
	assert.deepEqual(stored.folders[BETA], [ALPHA], "旧主文件夹降级成额外文件夹");
	directoryPickerValue = GAMMA;
	editDialog().add.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	edit = editDialog();
	folderAction(edit.rows[2], "project.setPrimary").props.onClick();
	edit = editDialog();
	folderAction(edit.rows[2], "project.primaryConfirmAction").props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	edit = editDialog();
	const taken = findByAttr(edit.form, "className", "dsm-error-text");
	assert.ok(taken !== void 0, "抢别人的目录要报错");
	assert.equal(JSON.stringify(taken.props.children).includes("project.primaryTaken"), true);
	assert.equal(calls.workspace.created.length, 1, "被占用时不该再登记");
	childNodes(edit.form.props.footer)[0].props.onClick();
	assert.equal(editDialog(), null, "取消后弹窗关闭");
});

await check("换主文件夹：目标位置已有空登记就接管，改名冲突先腾名字", async () => {
	const stale = {
		workspaceId: "w-stale",
		path: BETA,
		title: "beta",
		sessionIds: [],
		createdAt: "2026-01-02T00:00:00.000Z",
		updatedAt: "2026-01-02T00:00:00.000Z"
	};
	const rows = setProjectView([projectItems[0], stale]);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[1].props.onSelect();
	directoryPickerValue = BETA;
	editDialog().add.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	let edit = editDialog();
	const renamedBefore = calls.workspace.renamed.length;
	folderAction(edit.rows[1], "project.setPrimary").props.onClick();
	edit = editDialog();
	folderAction(edit.rows[1], "project.primaryConfirmAction").props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.equal(findByAttr(editDialog()?.form ?? {}, "className", "dsm-error-text"), void 0, "空的重复登记不该挡路");
	const renamed = calls.workspace.renamed.slice(renamedBefore);
	assert.equal(renamed.length, 2, "先腾名字、再改新登记，正好两次 rename");
	assert.equal(renamed[0][0], "w-alpha", "旧项目先把名字让出来");
	assert.match(renamed[0][1], /project\.oldTitleSuffix$/, "让出来的名字带「旧」后缀");
	assert.match(renamed[1][0], /^w-created-/, "新登记随后拿走原名");
	assert.equal(renamed[1][1], renamed[0][1].replace(/project\.oldTitleSuffix$/, ""), "两次 rename 用的是同一个项目名");
	assert.equal(calls.workspace.deleted.at(-1), "w-alpha", "旧登记随后摘掉");
	const switched = editDialog();
	assert.ok(switched !== null, "切换后弹窗留着，让用户接着管理文件夹");
	assert.equal(childNodes(switched.rows[0])[1].props.children[1].props.children, BETA, "弹窗里的主文件夹已经换成新路径");
	childNodes(switched.form.props.footer)[0].props.onClick();

	/* 同一个登记：选中的文件夹其实就是当前项目（例如经过符号链接）时，不能把自己删掉 */
	const fresh = setProjectView([projectItems[0]]);
	clickProjectTrigger(fresh[0].trigger);
	mountProjectMenu().items[1].props.onSelect();
	directoryPickerValue = BETA;
	editDialog().add.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const before = calls.workspace.deleted.length;
	workspaceCreateResult = { ...projectItems[0], workspaceId: "w-alpha" };
	folderAction(editDialog().rows[1], "project.setPrimary").props.onClick();
	folderAction(editDialog().rows[1], "project.primaryConfirmAction").props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.equal(calls.workspace.deleted.length, before, "同一个登记的切换不能删除自己");
	assert.equal(editDialog(), null, "没有真正切换时直接关弹窗");
});

await check("开关关掉：⋯ 还给内核菜单，钉标记也一并撤掉", async () => {
	const rows = setProjectView([projectItems[0], projectItems[1], {
		workspaceId: "w-created-1",
		path: BETA,
		title: "Alpha 2",
		sessionIds: [],
		createdAt: "2026-01-03T00:00:00.000Z",
		updatedAt: "2026-01-03T00:00:00.000Z"
	}]);
	assert.equal(rows[2].row.getAttribute("data-session-menu-project-pinned"), "true", "钉住的项目本来有标记");
	setProjectMenuSwitch(false);
	assert.equal(rows[2].row.getAttribute("data-session-menu-project-pinned"), null, "关掉开关要撤掉钉标记");
	assert.equal(rows[2].text.children.some((node) => String(node.className).includes("dsm-project-pin")), false, "图标也要拿掉");
	assert.deepEqual(clickProjectTrigger(rows[0].trigger), { prevented: 0, stopped: 0 }, "关掉之后 ⋯ 不再被拦");
	assert.equal(projectRender("session-menu-project-menu", { t }), null, "关掉之后也不会弹插件菜单");
	setProjectMenuSwitch(true);
	assert.equal(rows[2].row.getAttribute("data-session-menu-project-pinned"), "true", "再打开标记回来");
});

await check("卸载后不留监听与装饰", async () => {
	const instanceBody = globalThis.document.body;
	assert.equal((instanceBody.listeners.click ?? []).length > 0, true, "卸载前 body 上应当挂着捕获监听");
	projectInstance.unmount();
	assert.deepEqual([...(instanceBody.listeners.click ?? [])], [], "卸载要摘掉自己挂的捕获监听");
	delete globalThis.localStorage;
});

console.log("# 15. 未分组：重新链接按钮与弹窗");

/*
 * 未分组行没有工作区记录，所以内核不给它 ⋯ 菜单；插件在那一行注入一个链接按钮，弹窗里选目标文件夹后
 * 交给宿主改写会话头。这里只管「按钮出现在哪一行」「弹窗给了什么选择」「确认时发了什么」。
 */
const RELINK_TARGET = "/Users/leon/Z_AI_WorkSpace/01_Projects/dsh-session-menu";
const RELINK_OLD = "/Users/leon/legacy-project";
rows.o1 = { id: "o1", title: "公众号图片滑动交互优化", cwd: RELINK_OLD, running: false, blank: false, origin: "user", retainedBy: {}, projectionValues: {} };
rows.o2 = { id: "o2", title: "", cwd: RELINK_OLD, running: false, blank: false, origin: "user", retainedBy: {}, projectionValues: {} };
rows.o3 = { id: "o3", title: "接手 skill-hub 并统一到 Magpie 管理", cwd: "", running: false, blank: false, origin: "user", retainedBy: {}, projectionValues: {} };
sessionsSnapshot.ids = ["s1", "o1", "o2", "o3"];
const relinkItems = [
	{ workspaceId: "w-target", path: RELINK_TARGET, title: "dsh-session-menu", sessionIds: ["s1"] },
	{ workspaceId: "", path: "", title: "未分组", sessionIds: [] }
];
const relinkRows = setProjectView(relinkItems);
const relinkInstance = await bootInstance("{}");
globalThis.localStorage = relinkInstance.storage;
publishSessions();
const [groupedRow, ungroupedRow] = relinkRows;
const relinkButtons = () => ungroupedRow.actions.children.filter((node) => String(node.className).includes("dsm-relink-button"));
/** 弹窗当前渲染出来的 Modal 元素；没打开时是 null。 */
const relinkForm = () => {
	const host = relinkInstance.render("session-menu-relink", { t });
	if (host === null) return null;
	const form = renderComponent(host.type, host.props);
	return renderComponent(form.type, form.props);
};
/** 打开弹窗：点那一行注入的按钮（捕获监听挂在 body 上）。 */
const openRelink = () => {
	const [button] = relinkButtons();
	let prevented = 0;
	let stopped = 0;
	globalThis.document.body.emit("click", { target: button, preventDefault: () => { prevented += 1; }, stopPropagation: () => { stopped += 1; } });
	return { prevented, stopped };
};
const relinkSelects = (form) => ({
	source: form.props.children[0].props.children[1],
	list: form.props.children[1].props.children[1],
	target: form.props.children[2].props.children[1],
	folder: form.props.children[2].props.children[2]
});

await check("未分组行出现唯一的链接按钮，普通项目行一个都不多", async () => {
	assert.equal(relinkButtons().length, 1, "未分组行只有一个按钮");
	assert.equal(collectRelinkButtons([groupedRow.row]).length, 0, "普通项目行不注入按钮");
	assert.equal(relinkButtons()[0].getAttribute("aria-label"), "relink.button", "无障碍名字走文案键");
	assert.equal(relinkButtons()[0].getAttribute("data-nothing"), null);
	const click = openRelink();
	assert.deepEqual(click, { prevented: 1, stopped: 1 }, "点插件按钮要阻止内核默认行为");
	const form = relinkForm();
	assert.ok(form !== null, "点完要弹窗");
	assert.equal(form.props.title, "relink.title");
	assert.equal(form.props.className, "dsm-relink-modal");
	const { source, list, target, folder } = relinkSelects(form);
	assert.equal(source.props.value, RELINK_OLD, "默认来源 = 最忙的那个已失效文件夹");
	assert.deepEqual(childNodes(source).map((option) => option.props.value), ["__all", RELINK_OLD, ""], "全部 + 两个来源");
	assert.equal(list.props.children.length, 2, "只列当前来源的两条");
	assert.equal(target.props.value, "", "没有共同目标时不预选");
	assert.equal(folder.props.children, "relink.noTargetPath");
	const [cancelButton, confirmButton] = childNodes(form.props.footer);
	assert.equal(cancelButton.props.children, "project.cancel");
	assert.equal(confirmButton.props.disabled, true, "没选目标不能确认");
	assert.equal(confirmButton.props.children, `relink.confirmCount|{"n":2}`);
});

await check("换目标文件夹 + 换来源：确认时只发当前来源的 id", async () => {
	let form = relinkForm();
	const { source, target } = relinkSelects(form);
	target.props.onChange({ target: { value: RELINK_TARGET } });
	form = relinkForm();
	assert.equal(relinkSelects(form).target.props.value, RELINK_TARGET);
	assert.equal(relinkSelects(form).folder.props.children, RELINK_TARGET);
	assert.equal(childNodes(form.props.footer)[1].props.disabled, false, "选了目标就能确认");
	relinkSelects(form).source.props.onChange({ target: { value: "__all" } });
	form = relinkForm();
	assert.equal(relinkSelects(form).list.props.children.length, 3, "全部来源时三条都在");
	relinkSelects(form).source.props.onChange({ target: { value: RELINK_OLD } });
	form = relinkForm();
	assert.equal(relinkSelects(form).list.props.children.length, 2);
	childNodes(form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.relink, [{ sessionIds: ["o1", "o2"], targetPath: RELINK_TARGET }], "只发当前来源的两条");
	assert.equal(relinkForm(), null, "成功后弹窗关闭");
});

await check("宿主失败：弹窗留着并显示错误；关掉失败注入后恢复", async () => {
	openRelink();
	relinkSelects(relinkForm()).target.props.onChange({ target: { value: RELINK_TARGET } });
	relinkFailure = { ok: false, error: new Error("host offline") };
	childNodes(relinkForm().props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const failed = relinkForm();
	assert.ok(failed !== null, "失败时不能关掉弹窗");
	const error = findByAttr(failed, "className", "dsm-error-text");
	assert.ok(error !== void 0, "要显示错误行");
	assert.equal(JSON.stringify(error.props.children).includes("host offline"), true);
	relinkFailure = null;
	childNodes(failed.props.footer)[0].props.onClick();
	assert.equal(relinkForm(), null, "取消后关闭");
});

await check("没有滞留会话时按钮自己消失；卸载后 body 上不留监听", async () => {
	delete rows.o1;
	delete rows.o2;
	delete rows.o3;
	sessionsSnapshot.ids = ["s1"];
	publishSessions();
	assert.equal(collectRelinkButtons(relinkRows.map((entry) => entry.row)).length, 0, "没东西可链接就不该留按钮");
	const instanceBody = globalThis.document.body;
	assert.ok((instanceBody.listeners.click ?? []).length >= 1, "这一行按钮的捕获监听还在");
	relinkInstance.unmount();
	assert.deepEqual([...(instanceBody.listeners.click ?? [])], [], "卸载要摘掉捕获监听");
	assert.equal(collectRelinkButtons(relinkRows.map((entry) => entry.row)).length, 0, "卸载后按钮也撤掉");
	delete globalThis.localStorage;
});

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
