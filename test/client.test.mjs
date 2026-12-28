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
workspaceSection.onQuery = (selector) => (selector.includes("data-row-key") ? visibleSessionRows[0] ?? null : null);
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

globalThis.document = {
	createElement: (tag) => new FakeNode(tag),
	createElementNS: (namespaceURI, tag) => Object.assign(new FakeNode(tag), { namespaceURI }),
	head: new FakeNode("head"),
	body: new FakeNode("body"),
	querySelector: (selector) => {
		if (selector.includes("sectionHeader") && headerPresent) return headerRow;
		if (selector === '[data-row-key="workspace:"]') {
			return visibleWorkspaceRows.find((row) => row.getAttribute("data-row-key") === "workspace:") ?? null;
		}
		return null;
	},
	querySelectorAll: (selector) => {
		/* jobs 面板先于工作区（真实页面里它 position:fixed，文档序不保证）——旧实现会选中它。 */
		if (selector.includes("sectionHeader")) return headerPresent ? [jobsHeaderRow, headerRow] : [jobsHeaderRow];
		if (selector.includes("workspace:")) return visibleWorkspaceRows;
		if (selector.includes("data-row-key")) return visibleSessionRows;
		if (selector.includes('[role="dialog"]')) return settingsNavButtons;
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
const windowListeners = new Map();
/** Fire every window-level listener registered for a type. */
const emitWindow = (type, event) => {
	for (const listener of [...(windowListeners.get(type) ?? [])]) listener(event);
};
globalThis.window = {
	addEventListener(type, listener) {
		const list = windowListeners.get(type) ?? [];
		if (!list.includes(listener)) list.push(listener);
		windowListeners.set(type, list);
	},
	removeEventListener(type, listener) {
		const list = windowListeners.get(type);
		if (list === void 0) return;
		windowListeners.set(type, list.filter((entry) => entry !== listener));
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
const calls = { mounted: 0, deleted: [], bulkDeleted: [], openedWith: [], clearedMain: 0, revealed: [], workspace: { created: [], renamed: [], deleted: [], archived: [] }, relink: [], createPicked: 0, createdProjects: [] };
/** 项目操作用到的失败注入：null 表示照常成功。 */
let workspaceCreateFailure = null;
/* 让 create 返回一条已经存在的登记，模拟「选中的文件夹其实就是当前项目」。 */
let workspaceCreateResult = null;
let workspaceRenameFailure = null;
let workspaceDeleteFailure = null;
let workspaceArchiveFailure = null;
/** 重新链接的失败注入：null 表示照常成功。 */
let relinkFailure = null;
/** 宿主平台：`hostPlatform()` 的返回值，用来验「在访达中显示」按平台换名字。 */
let hostPlatformValue = "darwin";
/** Probe result behind `workspaceApplications`: the catalogs each test wants the submenu to show. */
let developerApplications = [];
let openWithFailure = null;
let deleteFailure = null;
/** 宿主 reveal 的失败注入：null 表示照常成功。 */
let revealFailure = null;
/** 目录选择器：`null` 表示用户在面板里按了取消。 */
/** Create-project picker/result overrides (null result means the user cancelled the native chooser). */
let createPickPaths = [];
let createAccessResult = { ok: true, canAdd: true };
let createProjectFailure = null;
/** 模拟真实 cordis 的 dotted key 解析：`remote.sessionMenu` 只有 $mount 之后才存在。 */
let namespaceMounted = false;
let ungroupedDirectoryResult = { ok: true, value: { ok: true, path: "/dsh-state/session-menu-ungrouped/session-test" } };
/** 挂载时插件交进来的 contribution —— 用来核对 descriptor 与宿主方法是否逐字对齐。 */
let mountContribution = null;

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
const moveProviders = new Set();
const notices = [];
const transferCalls = [];
let transferResult = { ok: true, value: { ok: true, linked: 1 } };
const services = {
	contextMenus: {
		register: (provider) => {
			moveProviders.add(provider);
			return () => moveProviders.delete(provider);
		},
		notify: (text, success = false) => notices.push({ text, success })
	},
	sessions: {
		list: {
			getSnapshot: () => sessionsSnapshot,
			subscribe: (listener) => {
				sessionsListeners.add(listener);
				return () => sessionsListeners.delete(listener);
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
		archiveSession: async (sessionId, options) => {
			calls.workspace.archived.push([sessionId, options ?? null]);
			if (workspaceArchiveFailure !== null) throw workspaceArchiveFailure;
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
			hostPlatform: async () => ({ ok: true, value: hostPlatformValue }),
			workspaceApplications: async () => ({ ok: true, value: developerApplications }),
			openWorkspaceWith: async (path, application) => {
				calls.openedWith.push({ path, application });
				if (openWithFailure !== null) return openWithFailure;
				return { ok: true, value: { ok: true, opened: true, error: "" } };
			},
			revealPath: async (path) => {
				calls.revealed.push(path);
				if (revealFailure !== null) return revealFailure;
				return { ok: true, value: { ok: true } };
			},
			projectDirectoryAccess: async (workspaceId) => directoryAccessRemote("list", workspaceId),
			pickProjectDirectory: async (workspaceId) => directoryAccessRemote("pick", workspaceId),
			saveProjectEdit: async (workspaceId, edit) => directoryAccessRemote("save", workspaceId, edit),
			projectCreateAccess: async () => ({ ok: true, value: createAccessResult }),
			pickProjectCreateDirectory: async () => {
				calls.createPicked += 1;
				const next = createPickPaths.shift();
				if (next === void 0) return { ok: true, value: { ok: true, path: null, ticket: null } };
				return { ok: true, value: { ok: true, path: next.path, ticket: next.ticket } };
			},
			createProject: async (name, edit) => {
				calls.createdProjects.push({ name, edit });
				if (createProjectFailure !== null) return createProjectFailure;
				return { ok: true, value: { ok: true, workspaceId: "w-new" } };
			},
			prepareUngroupedDirectory: async () => ungroupedDirectoryResult,
			relinkSessions: async (_sessionIds, _targetPath) => { throw new Error("Do not move by path"); },
			moveToProject: async (sessionIds, workspaceId) => {
				calls.relink.push({ sessionIds: [...sessionIds], workspaceId });
				if (relinkFailure !== null) return relinkFailure;
				return { ok: true, value: { ok: true, linked: sessionIds.length, skipped: 0, failed: 0, details: [], error: "" } };
			},
			transferSessionToProject: async (sessionId, sourceWorkspaceId, workspaceId) => {
				transferCalls.push([sessionId, sourceWorkspaceId, workspaceId]);
				return transferResult;
			}
		}
	}
};

/** 文案替身：把 key 与参数拼成可断言的字符串（真实实现返回人话）。 */
const t = (key, params) => (params === void 0 ? key : `${key}|${JSON.stringify(params)}`);

const unavailableDirectoryAccess = async () => ({ ok: true, value: { ok: false, code: "unsupported" } });
let directoryAccessRemote = unavailableDirectoryAccess;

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
		}
	},
	get: (name) => {
		if (name.startsWith("remote.")) {
			const namespace = name.slice("remote.".length);
			// `remote.sessionMenu` 由本插件的 $mount 建立，挂载前不存在（与真实 cordis 一致）
			if (namespace === "sessionMenu") return namespaceMounted ? services.remote.sessionMenu : void 0;
			return services.remote[namespace];
		}
		/* Dotted names (`uiSession.sessionStatus`) resolve through the same tree, like a real cordis context. */
		return name.split(".").reduce((node, part) => (node === void 0 || node === null ? node : node[part]), services);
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
	const table = registrations.map((entry) => `${entry.name}#${entry.id ?? entry.key}@${entry.order}`).sort();
	assert.deepEqual(table, [
		"contextMenu.icon#session-menu.project@undefined",
		"settings.section#session-menu@30",
		"settings.section.icon#session-menu@30",
		"shell.overlay#session-menu-delete-dialog@60",
		"shell.overlay#session-menu-open-toast@61",
		"shell.overlay#session-menu-project-confirm@67",
		"shell.overlay#session-menu-project-edit@66",
		"shell.overlay#session-menu-project-menu@65",
		"shell.overlay#session-menu-relink@68",
		"sidebar.session.row.hover#session-menu-hover-info@20",
		"sidebar.workspaces.session.menu.item#session-menu-copy@500",
		"sidebar.workspaces.session.menu.item#session-menu-delete-archived@610",
		"sidebar.workspaces.session.menu.item#session-menu-delete@600",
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
	assert.equal(zh["menu.copyPath"], "复制工作目录");
	assert.match(en["delete.title"], /Delete .*session\?/i);
	/* 已删掉的功能不该在字典里留下任何一句文案。 */
	for (const dropped of ["menu.exportGroup", "export.title", "select.mode", "shelf.title", "shelf.unpin", "project.pin", "project.unpin", "host.exportNameInvalid"]) {
		assert.equal(zh[dropped], void 0, `${dropped} 不该再留在中文包里`);
		assert.equal(en[dropped], void 0, `${dropped} 不该再留在英文包里`);
	}
});
await check("设置面板文案就是定好的那张表：六项开关各一条标签与说明，删掉的键一个都不留", async () => {
	const { zh, en } = dictionaries[0].dicts;
	/** `[键, 中文, 英文]` —— 与设置页那张表逐条对应，改文案必须先改这里。 */
	const expected = [
		["settings.title", "会话菜单", "Session menu"],
		["settings.copy.label", "复制", "Copy"],
		["settings.copy.hint", "把会话的工作目录复制到剪贴板", "Copies the session's working directory to the clipboard"],
		["settings.reveal.label", "在文件管理器中显示", "Show in file manager"],
		["settings.reveal.hint", "在文件管理器里打开会话目录并选中它", "Reveals the session folder in your file manager"],
		["settings.openWith.label", "其他应用打开", "Open with another app"],
		["settings.openWith.hint", "用本机装了的 IDE、编辑器或终端打开工作目录，补上系统列表里没有的那些", "Opens the working directory with an installed IDE, editor or terminal the system does not list"],
		["settings.delete.label", "永久删除会话", "Delete session"],
		["settings.delete.hint", "从磁盘上删掉日志文件，子会话一起删", "Removes the log from disk, child sessions too"],
		["settings.deleteArchived.label", "删除所有已归档会话", "Delete all archived sessions"],
		["settings.deleteArchived.hint", "一次清空所有已归档会话的日志文件", "Clears the logs of every archived session at once"],
		["settings.hoverInfo.label", "悬浮卡", "Hover card"],
		["settings.hoverInfo.hint", "鼠标停在会话行上，显示工作目录和上次报错", "Shows the working directory and last error on hover"],
		["settings.projectMenu.label", "项目菜单", "Project menu"],
		["settings.projectMenu.hint", "把项目行右侧的 ⋯ 换成编辑项目、归档与移除，并管理额外的源文件夹。", "Turns the ⋯ on a project row into edit project, archive and remove, and manages extra source folders."]
	];
	for (const [key, zhText, enText] of expected) {
		assert.equal(zh[key], zhText, `${key} 的中文`);
		assert.equal(en[key], enText, `${key} 的英文`);
	}
	assert.deepEqual(
		Object.keys(zh).filter((key) => key.startsWith("settings.")).sort(),
		expected.map(([key]) => key).sort(),
		"设置项就是这 15 个键，不多不少"
	);
	/* Every one of the six switches needs a hint line, not one missing. */
	for (const key of ["copy", "reveal", "delete", "deleteArchived", "hoverInfo", "projectMenu"]) {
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
await check("effect 覆盖样式 / 文案 / 服务 / remote / 标题行按钮 / 项目菜单 / 创建项目 / 重链按钮", async () => {
	assert.deepEqual(effects, [
		`${PKG}: style`,
		`${PKG}: dictionaries`,
		`${PKG}: lists`,
		`${PKG}: remote`,
		`${PKG}: move menu`,
		`${PKG}: header button`,
		`${PKG}: project menu`,
		`${PKG}: create project`,
		`${PKG}: relink button`
	]);
	assert.equal(calls.mounted, 1);
});
/**
 * descriptor 与宿主方法必须逐字对齐：内核客户端先按 `descriptor.parameters.length` 断言实参个数，
 * 再按位置把实参写进 `args[parameter.wire]`。少写一个参数，真机上第一次调用就抛
 * `client api: sessionMenu/deleteSessions expected 1 argument(s), got 2`（本轮真机验收前抓到的那条）。
 * 四套里只有这一项能在离线状态下发现它 —— 宿主侧的 `toString()` 正则只看宿主自己，看不到 descriptor。
 */
await check("Remote 端点的 descriptor 与宿主方法形参逐字对齐（名字、顺序、个数）", async () => {
	assert.ok(mountContribution !== null, "挂载时插件应当把 contribution 交进来");
	const descriptors = mountContribution.descriptors;
	const host = readFileSync(new URL("../index.js", import.meta.url), "utf8");
	/** 从 index.js 上抄下每个被标记方法的形参名：`async openWorkspaceWith(path, application) {`。 */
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
await check("四个菜单项都能渲染", async () => {
	for (const id of [
		"session-menu-copy",
		"session-menu-reveal",
		"session-menu-delete",
		"session-menu-delete-archived"
	]) {
		const element = render(id, menuProps);
		assert.ok(element !== null && element !== void 0, `${id} 不应返回空`);
	}
});

/** 菜单打开时按选中的项收起来；二级面板用例只需要一个能被调用的关闭函数。 */
const submenuProps = { ...menuProps, useMenuOpenState: () => [true, () => {}] };

/**
 * 打开二级面板：模拟指针进入触发行并重渲染（替身的 setState 不会自动触发重渲染）。
 * @param id - 菜单项注册 id。
 * @param renderHere - 用哪个实例渲染（默认主实例；隔离实例的存储与 body 都是独立的）。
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

/** 复制这一项是普通行（没有二级），只取它的分隔线和那一行本身。 */
const copyRow = (renderHere = render) => {
	const { separator, element: row } = unwrapTrigger(renderHere("session-menu-copy", submenuProps));
	return { separator, row };
};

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

await check("打开失败：在访达中显示失败也会提示", async () => {
	revealFailure = { ok: false, error: new Error("path has no verified host path") };
	render("session-menu-reveal", menuProps).props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	const toast = render("session-menu-open-toast", { t });
	assert.equal(toast.props.text, 'open.failedWith|{"message":"path has no verified host path"}');
	toast.props.onDone();
	revealFailure = null;
});
await check("复制项就是普通一行：文件夹图标 + 工作目录，点了直接写剪贴板", async () => {
	const { row } = copyRow();
	assert.equal(row.type, primitives.MenuItemButton, "没有二级菜单，就是一行");
	assert.equal(row.props.children, "menu.copyPath");
	assert.equal(row.props.icon.type, primitives.IconFolderOpenRegular);
	row.props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(clipboardWrites, ["$WORKSPACE"], "只复制工作目录");
});
await check("用开发者工具打开：列出宿主探测到的 IDE / 终端，点一条走 openWorkspaceWith", async () => {
	developerApplications = [
		{ id: "/Applications/Xcode.app", name: "Xcode", kind: "editor", icon: "data:image/png;base64,XC" },
		{ id: "/System/Applications/Utilities/Terminal.app", name: "终端", kind: "terminal", icon: "" }
	];
	try {
		/* The probed list arrives asynchronously: render once so the effect lands before the submenu opens. */
		render("session-menu-open-with", submenuProps);
		await new Promise((resolve) => setTimeout(resolve, 5));
		const { trigger, items } = openSubmenu("session-menu-open-with");
		assert.equal(trigger.props.children[1].props.children, "menu.openWithTitle");
		assert.deepEqual(items.map((item) => item.props.children), [
			'menu.openWith|{"name":"Xcode"}',
			'menu.openWith|{"name":"app.terminal"}'
		], "有字典项的应用走界面语言，其余用 .app 文件名");
		assert.equal(items[0].props.icon.type, "img", "宿主给了图标就渲染 <img>");
		assert.equal(items[1].props.icon.type, primitives.IconRightUpOutlineRegular, "没图标退回箭头");
		items[0].props.onSelect();
		await new Promise((resolve) => setTimeout(resolve, 5));
		assert.deepEqual(calls.openedWith, [{ path: "$WORKSPACE", application: "/Applications/Xcode.app" }]);
	} finally {
		developerApplications = [];
		calls.openedWith.length = 0;
	}
});
await check("macOS 上同名的 Explorer.app 不套用 Windows 资源管理器文案", async () => {
	developerApplications = [
		{ id: "/Applications/Explorer.app", name: "Explorer", kind: "fileManager", icon: "" }
	];
	try {
		render("session-menu-open-with", submenuProps);
		await new Promise((resolve) => setTimeout(resolve, 5));
		const { items } = openSubmenu("session-menu-open-with");
		assert.deepEqual(items.map((item) => item.props.children), [
			'menu.openWith|{"name":"Explorer"}'
		]);
	} finally {
		developerApplications = [];
	}
});
await check("悬浮卡补充工作目录 / 报错", async () => {
	const idle = render("session-menu-hover-info", { sessionId: "s1", t });
	const idleLines = idle.props.children;
	assert.equal(idleLines.length, 1, "没报错时只有工作目录那一条");
	assert.equal(JSON.stringify(idleLines).includes("$WORKSPACE"), true, "应显示工作目录");
	rows.s1.projectionValues = { sessionMenuStatus: { phase: "error", message: "capacity" } };
	/* 报错行本身是个组件（行尾还挂着「复制报错」按钮），替身不递归渲染，所以手动往下走一层。 */
	const errorLine = render("session-menu-hover-info", { sessionId: "s1", t }).props.children.find((node) => node.props.key === "error");
	const failed = JSON.stringify(renderComponent(errorLine.type, errorLine.props));
	assert.equal(failed.includes("status.errorWith"), true, "应带上错误原因");
	assert.equal(failed.includes("capacity"), true, "错误原因应原样带出");
});
await check("「在访达中显示」用行上的 cwd 调本插件宿主（0.3 已删官方 openWorkspacePath）", async () => {
	const before = calls.revealed.length;
	render("session-menu-reveal", menuProps).props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.revealed.at(-1), "$WORKSPACE");
	assert.equal(calls.revealed.length, before + 1);
});
await check("「在访达中显示」这句标签跟着宿主平台走（宿主报 darwin → 访达）", async () => {
	/*
	 * 平台只在插件挂载 Remote 时问一次并常驻，所以这里只能验当前那一次拿到的值；
	 * Windows / Linux 两个分支是同表查键，由上面的「中英文案键完全对齐」兜住键都存在。
	 */
	assert.equal(hostPlatformValue, "darwin", "本用例的前提是宿主 stub 报 darwin");
	assert.equal(render("session-menu-reveal", menuProps).props.children, "menu.revealFinder");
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
await check("点确认 → 调宿主 deleteSession → 关弹窗", async () => {
	const form = globalThis.__form;
	const [cancelButton, confirmButton] = form.props.footer.props.children;
	assert.equal(cancelButton.props.children, "delete.cancel");
	confirmButton.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.deleted, ["s1"]);
	const host = render("session-menu-delete-dialog", { t });
	assert.equal(host, null, "删除成功后弹窗应关闭");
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

await check("单条删除完成后以当前引用为准：不清掉新会话，列表已移除旧行也能清理旧视图", async () => {
	const original = Symbol.for("cordis.original");
	const navigation = { mainReference: { sessionId: "s1" } };
	services.uiWorkspace[original] = navigation;
	const before = calls.clearedMain;
	const confirm = () => {
		clickDelete();
		const host = render("session-menu-delete-dialog", { t });
		renderComponent(host.type, host.props).props.footer.props.children[1].props.onClick();
	};
	try {
		let finish;
		deleteFailure = new Promise(resolve => { finish = resolve; });
		confirm();
		assert.equal(calls.deleted.at(-1), "s1");
		navigation.mainReference = { sessionId: "s2" };
		finish({ ok: true, value: { ok: true, removed: true } });
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.equal(calls.clearedMain, before);
		assert.equal(render("session-menu-delete-dialog", { t }), null);

		navigation.mainReference = { sessionId: "s1" };
		deleteFailure = { ok: true, value: { ok: true, removed: false } };
		confirm();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.equal(calls.clearedMain, before);

		assert.equal(rows.s1.retainedBy.mainView, 0);
		deleteFailure = null;
		confirm();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.equal(calls.clearedMain, before + 1);
		assert.equal(render("session-menu-delete-dialog", { t }), null);
	} finally {
		deleteFailure = null;
		delete services.uiWorkspace[original];
	}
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

await check("原生删除失败显示对应原因，保持弹窗且允许重试", async () => {
	for (const [code, key] of [
		["delete-busy", "host.deleteBusy"],
		["delete-stop-timeout", "host.deleteStopTimeout"],
		["delete-unsupported", "host.deleteUnsupported"],
		["delete-native-failed", "host.deleteNativeFailed"]
	]) {
		deleteFailure = { ok: true, value: { ok: false, removed: false, code, error: "Host diagnostic detail" } };
		clickDelete();
		const host = render("session-menu-delete-dialog", { t });
		const form = renderComponent(host.type, host.props);
		form.props.footer.props.children[1].props.onClick();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.notEqual(render("session-menu-delete-dialog", { t }), null, code);
		const after = renderComponent(host.type, host.props);
		assert.equal(after.props.children[2].props.children, `delete.failedWith|${JSON.stringify({ message: key })}`, code);
		assert.equal(after.props.footer.props.children[1].props.disabled, false, code);
		deleteFailure = null;
		after.props.footer.props.children[1].props.onClick();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.equal(render("session-menu-delete-dialog", { t }), null, code);
	}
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
		if (selector.includes("dsm-relink-button")) {
			return actions.children.find((node) => String(node.className).includes("dsm-relink-button")) ?? null;
		}
		return null;
	};
	return { row, trigger, newSession, text, title, actions };
};
/**
 * 换一份项目列表：快照里的 `items` 是菜单取数据的唯一来源，DOM 只管行本身。
 * @param items - `[{ workspaceId, path, title, sessionIds }]`。
 * @param archivedIds - 归档集。
 * @returns 造出来的行（`[{ row, trigger, ... }]`），顺序与 items 一致。
 */
const setProjectView = (items, archivedIds = []) => {
	const built = items.map((item) => makeWorkspaceRow(item.workspaceId));
	workspacesSnapshot = { archivedSessionIds: archivedIds, pinnedSessionIds: [], items, state: "ready" };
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
await check("批量部分失败保持弹窗，只清理宿主确认已移除的当前会话；旧宿主仅返回计数时不猜", async () => {
	setArchivedView(["s1", "s2"], ["s1", "s2"]);
	rows.s1.retainedBy = { mainView: 1 };
	const before = calls.clearedMain;
	try {
		headerButton().emit("click", { stopPropagation: () => {} });
		const host = render("session-menu-delete-dialog", { t });
		const confirm = () => renderComponent(host.type, host.props).props.footer.props.children[1].props.onClick();
		deleteFailure = { ok: true, value: { ok: false, deleted: 1, failed: 1, removedIds: ["s2"], code: "batch-failed" } };
		confirm();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.notEqual(render("session-menu-delete-dialog", { t }), null);
		assert.equal(renderComponent(host.type, host.props).props.children[1].props.children, 'delete.archivedPartial|{"done":1,"failed":1}');
		assert.equal(calls.clearedMain, before);

		deleteFailure = { ok: true, value: { ok: false, deleted: 1, failed: 1, removedIds: ["s1"], code: "batch-failed" } };
		confirm();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.notEqual(render("session-menu-delete-dialog", { t }), null);
		assert.equal(calls.clearedMain, before + 1);

		deleteFailure = { ok: true, value: { ok: true, deleted: 1, failed: 0 } };
		confirm();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.equal(render("session-menu-delete-dialog", { t }), null);
		assert.equal(calls.clearedMain, before + 1);
	} finally {
		rows.s1.retainedBy = { mainView: 0 };
		deleteFailure = null;
		setArchivedView(["s1"], ["s1"]);
	}
});

await check("超过 500 条归档会话时显示限制，不向旧宿主提交可能被截断的批量删除", async () => {
	const ids = Array.from({ length: 501 }, (_, index) => `s${index + 1}`);
	setArchivedView(ids, ["s1"]);
	const before = calls.bulkDeleted.length;
	try {
		headerButton().emit("click", { stopPropagation: () => {} });
		const host = render("session-menu-delete-dialog", { t });
		const form = renderComponent(host.type, host.props);
		const [cancel, confirm] = form.props.footer.props.children;
		assert.equal(form.props.children[2].props.children, 'delete.failedWith|{"message":"host.deleteBatchLimit"}');
		assert.equal(confirm.props.disabled, true);
		confirm.props.onClick();
		await new Promise(resolve => setTimeout(resolve, 5));
		assert.equal(calls.bulkDeleted.length, before);
		cancel.props.onClick();
		assert.equal(render("session-menu-delete-dialog", { t }), null);
	} finally {
		setArchivedView(["s1"], ["s1"]);
	}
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
 * 设置区块的注册 id；六个开关的键与小节里的顺序一致。
 * 键名同时是 `client.js` 里 `ITEM_KEYS` 的契约：少一个就意味着有一项功能永远关不掉。
 */
const SETTINGS_ID = "session-menu";
const SWITCH_KEYS = ["copy", "reveal", "delete", "deleteArchived", "hoverInfo", "projectMenu"];
/** 开关的存储键：测试直接读它验持久化。 */
const ITEMS_KEY = "dsh.session-menu.items.v1";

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
 * 渲染设置区块并取出六行开关。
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
 */
function fakeStorage(stored, fail = false) {
	const map = new Map();
	if (stored !== void 0) map.set(ITEMS_KEY, String(stored));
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
 */
function useStorage(raw, fail = false) {
	const previous = globalThis.localStorage;
	const storage = raw === void 0 && fail === false ? void 0 : fakeStorage(raw, fail);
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
 * 用一份全新的 localStorage 启动同一个 bundle 的第二个实例。
 *
 * 模块缓存按 URL 区分（`?case=N`），所以每个实例都有自己的开关存储、注册表与 effect 清理函数；
 * 服务替身仍共用主实例那一份（sessions / workspaces / remote 的夹具本来就是只读共享的）。
 *
 * @param raw - 预置的存储原文，undefined 表示没有记录。
 * @param fail - true 时存储读写都抛错。
 * @returns 隔离实例的注册表、渲染器与卸载函数。
 */
async function bootInstance(raw, fail = false, extras = {}) {
	const { storage, restore } = useStorage(raw, fail);
	/* 每个实例都换一块干净的 body：真页面上一个插件只挂一次，替身里多个实例共用 body 会互相看见对方的监听。 */
	const previousBody = globalThis.document?.body;
	if (previousBody !== void 0 && previousBody !== null && typeof globalThis.document === "object") globalThis.document.body = new FakeNode("body");
	try {
		await import(`../client.js?case=${instanceSeq += 1}`);
		const spec = loaded[loaded.length - 1];
		const moduleExports2 = spec.factory(requireStub);
		const regs = [];
		const disposers = [];
		const instanceCtx = {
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
				...extras.slots
			},
			get: (name) => extras.services?.[name] ?? ctx.get(name)
		};
	if (extras.inject) instanceCtx.inject = (keys, mount) => extras.inject(keys, mount, instanceCtx);
	else if (extras.services?.uiWorkspace) instanceCtx.inject = (_keys, mount) => mount(instanceCtx);
		moduleExports2.apply(instanceCtx);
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
			}
		};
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
await check("没有存储记录时六项全开（默认行为与加设置之前一致）", async () => {
	const switchRows = readSettings(render);
	assert.deepEqual(switchRows.map((entry) => entry.key), SWITCH_KEYS);
	for (const { key, control } of switchRows) assert.equal(control.props.checked, true, `${key} 默认应为开`);
	for (const id of [
		"session-menu-copy",
		"session-menu-reveal",
		"session-menu-delete",
		"session-menu-delete-archived",
		"session-menu-hover-info"
	]) {
		assert.ok(render(id, menuProps) !== null, `${id} 默认应在`);
	}
	assert.ok(render("session-menu-row-delete", { sessionId: "s1", displayTitle: "会话一", t }) !== null, "归档行的删除按钮默认应在");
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
await check("关掉 copy：带分隔线的复制项整条消失，不留孤零零的一条线", async () => {
	const { separator } = copyRow();
	assert.ok(separator !== null, "前提：复制项自带分隔线");
	toggleSetting("copy", false);
	assert.equal(render("session-menu-copy", submenuProps), null, "整条（含分隔线）都不该渲染");
	toggleSetting("copy", true);
	assert.ok(copyRow().separator !== null, "改回开后分隔线应跟着回来");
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
	for (const raw of ["不是JSON", "null", JSON.stringify("字符串"), JSON.stringify([1, 2, 3]), JSON.stringify({ copy: "yes", projectMenu: 0, reveal: null })]) {
		const instance = await bootInstance(raw);
		for (const { key, control } of readSettings(instance.render)) {
			assert.equal(control.props.checked, true, `${JSON.stringify(raw)} 下 ${key} 应退回默认（开）`);
		}
		assert.ok(instance.render("session-menu-copy", menuProps) !== null, `${JSON.stringify(raw)} 下菜单不该整块消失`);
		instance.unmount();
	}
	/* 存储本身读不了（隐私模式）：同样退回全开，而且改开关时写失败也不能把界面弄崩。 */
	const broken = await bootInstance(void 0, true);
	assert.equal(readSettings(broken.render).every((entry) => entry.control.props.checked === true), true);
	readSettings(broken.render).find((entry) => entry.key === "copy").control.props.onChange(false);
	assert.equal(broken.render("session-menu-copy", menuProps), null, "写失败也要本次会话内立即生效");
	broken.unmount();
	/* 反过来：存了合法值就必须照做，别把「兜底」做成「一律忽略」。 */
	const stored = await bootInstance(JSON.stringify({ copy: false, projectMenu: true }));
	const storedRows = readSettings(stored.render);
	assert.equal(storedRows.find((entry) => entry.key === "copy").control.props.checked, false);
	assert.equal(storedRows.find((entry) => entry.key === "projectMenu").control.props.checked, true);
	assert.equal(stored.render("session-menu-copy", menuProps), null);
	stored.unmount();
});
await check("六项全关：插件所有入口都不渲染，设置区块本身还在（否则再也开不回来）", async () => {
	for (const key of SWITCH_KEYS) toggleSetting(key, false);
	for (const id of [
		"session-menu-copy",
		"session-menu-reveal",
		"session-menu-delete",
		"session-menu-delete-archived",
		"session-menu-row-delete",
		"session-menu-hover-info"
	]) {
		assert.equal(render(id, menuProps), null, `${id} 应完全不渲染`);
	}
	const rows = readSettings(render);
	assert.equal(rows.every((entry) => entry.control.props.checked === false), true, "六个开关都应显示为关");
	for (const key of SWITCH_KEYS) toggleSetting(key, true);
	assert.equal(readSettings(render).every((entry) => entry.control.props.checked === true), true, "全部改回开后设置区块应跟着更新");
});
await check("六项全都长了一行说明，一行不少；整页不再有顶部说明段", async () => {
	const section = render(SETTINGS_ID, { t });
	assert.equal(findByAttr(section, "className", "dsm-settings-title").props.children, "settings.title");
	assert.equal(findByAttr(section, "className", "dsm-settings-desc"), void 0, "顶部那行说明应整段删掉");
	const rows = readSettings(render);
	assert.equal(rows.length, 6, "六项都要渲染出来");
	for (const { key, row } of rows) {
		const column = childNodes(row.props.children[0]);
		const hint = findByAttr(row, "className", "dsm-settings-hint");
		assert.equal(row.props.children[1].props.label, `settings.${key}.label`, `${key} 的标题`);
		assert.equal(column.length, 2, `${key} 应是标题 + 一行说明`);
		assert.equal(hint, column[1], `${key} 的说明行应在标题下面`);
		assert.equal(hint.props.children, `settings.${key}.hint`, `${key} 的说明要取自己的键`);
		assert.equal(column[0].props.className, "dsm-settings-label", "每行都是扁平结构，没有三角");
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

console.log("# 8. 悬浮卡上的「复制报错」");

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

console.log("# 9. 平台差异：「在文件管理器中显示」按宿主平台换名字");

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

await check("Windows 资源管理器在打开方式菜单里显示本地化名称，而不是 explorer.exe", async () => {
	const { zh, en } = dictionaries[0].dicts;
	assert.equal(zh["app.explorer"], "文件资源管理器");
	assert.equal(en["app.explorer"], "File Explorer");
	await withHostPlatform("win32", async () => {
		developerApplications = [
			{ id: "C:\\Windows\\explorer.exe", name: "explorer", kind: "fileManager", icon: "" }
		];
		const instance = await bootInstance();
		try {
			instance.render("session-menu-open-with", submenuProps);
			await new Promise((resolve) => setTimeout(resolve, 5));
			const { items } = openSubmenu("session-menu-open-with", instance.render);
			assert.deepEqual(items.map((item) => item.props.children), ['menu.openWith|{"name":"app.explorer"}']);
		} finally {
			developerApplications = [];
			instance.unmount();
		}
	});
});

console.log("# 10. 项目菜单：⋯ 换成插件菜单，编辑项目，移除与归档");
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
const projectItems = [
	{ workspaceId: "w-alpha", path: ALPHA, title: "Alpha", sessionIds: ["p1", "p2"], createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
	{ workspaceId: "w-gamma", path: GAMMA, title: "Gamma", sessionIds: ["p3"], createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" }
];
/** 项目存储的当前内容（没写过就是 null）。 */
/** 点一下项目行的 ⋯：事件走安装器挂在 body 上的捕获监听。 */
const clickProjectTrigger = (trigger) => {
	const listeners = document.body.listeners?.click ?? [];
	assert.equal(listeners.length > 0, true, "安装器应当在 body 上挂捕获监听");
	let prevented = 0;
	let stopped = 0;
	for (const listener of listeners) listener({ target: trigger, preventDefault: () => { prevented += 1; }, stopPropagation: () => { stopped += 1; } });
	return { prevented, stopped };
};
/** 取当前打开的项目菜单：面板是 Fragment(遮罩, MenuSurface)，五行菜单项挂在 MenuSurface 下。 */
const mountProjectMenu = () => {
	const host = projectRender("session-menu-project-menu", { t });
	assert.ok(host !== null && host !== void 0, "菜单应当是打开的");
	const panel = renderComponent(host.type, host.props);
	const [backdrop, surface] = childNodes(panel);
	return { backdrop, surface, items: childNodes(surface) };
};
/** 编辑弹窗：名称输入框、源文件夹列表（每行已渲染成 div）与底部两个按钮。 */
const projectEditTree = () => {
	const host = projectRender("session-menu-project-edit", { t });
	if (host === null || host === void 0) return null;
	return renderComponent(host.type, host.props);
};
const editDialog = () => {
	const tree = projectEditTree();
	if (tree === null) return null;
	const form = tree.type === Fragment ? tree.props.children[0] : tree;
	const list = form.props.children[1].props.children[1];
	const nodes = childNodes(list);
	return {
		form,
		list,
		rows: nodes.filter((element) => element.type !== "button" && element.props?.className !== "dsm-project-empty")
			.map((element) => renderComponent(element.type, element.props)),
		add: nodes.find((element) => element.type === "button")
	};
};
/** The stacked confirmation modal inside the edit dialog, or null when it is closed. */
const removeConfirm = () => {
	const tree = projectEditTree();
	if (tree === null || tree.type !== Fragment) return null;
	return renderComponent(tree.props.children[1].type, tree.props.children[1].props);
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

await check("⋯ 打开的是插件菜单：四行、顺序固定、归档不可用与移除是危险项", async () => {
	const rows = setProjectView(projectItems);
	assert.deepEqual(clickProjectTrigger(rows[0].trigger), { prevented: 1, stopped: 1 }, "⋯ 必须被拦下来，内核菜单才不弹");
	const { backdrop, surface, items } = mountProjectMenu();
	assert.deepEqual(surface.props.style, { left: 84, top: 138 }, "面板从 ⋯ 的左缘往下挂（顶到视口右边才回拉），不在标题那边");
	assert.equal(items.length, 4, "菜单就这四项");
	assert.deepEqual(items.map((item) => item.props.children), [
		"project.edit",
		"menu.revealFinder",
		"project.archiveAll",
		"project.remove"
	]);
	assert.equal(items[2].props.disabled, false, "有会话时「全部归档」可点");
	assert.equal(items[3].props.separatorBefore, true, "移除项目前画分隔线");
	assert.equal(items[3].props.danger, true, "移除项目是危险项");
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

await check("移除项目：确认后只摘登记，会话与项目元数据都留着", async () => {
	const rows = setProjectView(projectItems);
	const beforeStore = projectInstance.storage.raw(PROJECT_KEY);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[3].props.onSelect();
	const host = projectRender("session-menu-project-confirm", { t });
	const form = renderComponent(host.type, host.props);
	assert.equal(form.props.title, 'project.removeTitle|{"name":"Alpha"}');
	assert.match(form.props.description, /project\.removeDesc/);
	const [, confirm] = childNodes(form.props.footer);
	await confirm.props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.workspace.deleted, ["w-alpha"], "移除 = 只调 workspace delete");
	assert.deepEqual(calls.workspace.archived, [], "移除项目不该归档任何会话");
	assert.equal(projectRender("session-menu-project-confirm", { t }), null, "成功之后弹窗要关");
	assert.equal(projectInstance.storage.raw(PROJECT_KEY), beforeStore, "移除项目不该改动插件自己的文件夹元数据");
});

await check("全部归档：逐个归档并停止活动，失败时给一条提示", async () => {
	const rows = setProjectView(projectItems);
	clickProjectTrigger(rows[1].trigger);
	mountProjectMenu().items[2].props.onSelect();
	let host = projectRender("session-menu-project-confirm", { t });
	let form = renderComponent(host.type, host.props);
	assert.equal(form.props.title, "project.archiveTitle");
	assert.match(form.props.description, /"n":1/);
	await childNodes(form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.deepEqual(calls.workspace.archived, [["p3", { stopActivity: true }]], "每个会话一次 archive，带上停止活动");
	workspaceArchiveFailure = new Error("boom");
	clickProjectTrigger(rows[1].trigger);
	mountProjectMenu().items[2].props.onSelect();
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

await check("Project edits stay in the dialog until one save and can all be cancelled", async () => {
	const rows = setProjectView(projectItems);
	const requested = [];
	let fail = true;
	directoryAccessRemote = async (...args) => {
		requested.push(args);
		if (args[0] === "list") return { ok: true, value: { ok: true, paths: [BETA], canAdd: true } };
		if (args[0] === "pick") return { ok: true, value: { ok: true, path: GAMMA, ticket: "chooser-ticket" } };
		return { ok: true, value: fail ? { ok: false, error: "Save rejected" } : { ok: true } };
	};
	const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
	const open = async () => {
		clickProjectTrigger(rows[0].trigger);
		mountProjectMenu().items[0].props.onSelect();
		await turn();
	};
	const footer = () => childNodes(editDialog().form.props.footer);
	const removeFolder = (row) => findByAttr(editDialog().rows[row], "aria-label", "project.removeFolder").props.onClick();
	try {
		await open();
		assert.equal(editDialog().rows.length, 2);
		assert.match(JSON.stringify(editDialog().add), /project.accessAdd/);
		editDialog().add.props.onClick();
		await turn();
		assert.equal(editDialog().rows.length, 3);
		folderAction(editDialog().rows[2], "project.setPrimary").props.onClick();
		assert.equal(editDialog().rows[2].props["data-primary"], "true");
		assert.equal(findByAttr(editDialog().form, "className", "dsm-project-input").props.value, "Alpha");
		removeFolder(1);
		footer()[0].props.onClick();
		assert.ok(removeConfirm() !== null, "点移除本地项目先弹二次确认");
		assert.equal(removeConfirm().props.title, 'project.removeTitle|{"name":"Alpha"}');
		const confirmButtons = childNodes(removeConfirm().props.footer);
		assert.equal(confirmButtons[0].props.children, "project.cancel");
		assert.match(JSON.stringify(confirmButtons[1].props.children), /project\.removeConfirm/);
		childNodes(removeConfirm().props.footer)[0].props.onClick();
		assert.equal(removeConfirm(), null, "取消确认只关确认弹窗");
		assert.ok(editDialog() !== null, "编辑弹窗还在");
		footer()[1].props.onClick();
		assert.equal(editDialog(), null);
		assert.deepEqual(requested, [["list", "w-alpha"], ["pick", "w-alpha"]]);

		await open();
		assert.equal(editDialog().rows.length, 2);
		removeFolder(0);
		assert.equal(editDialog().rows[0].props["data-primary"], "true");
		footer()[2].props.onClick();
		await turn();
		assert.deepEqual(requested.at(-1), ["save", "w-alpha", {
			name: "Alpha", primary: BETA, paths: [], baselinePaths: [BETA], tickets: [], remove: false
		}]);
		assert.match(JSON.stringify(editDialog().form), /Save rejected/);
		fail = false;
		footer()[2].props.onClick();
		await turn();
		assert.equal(editDialog(), null);

		await open();
		footer()[0].props.onClick();
		assert.ok(removeConfirm() !== null);
		childNodes(removeConfirm().props.footer)[1].props.onClick();
		await turn();
		assert.equal(requested.at(-1)[0], "save");
		assert.equal(requested.at(-1)[2].remove, true);
		assert.equal(editDialog(), null);
	} finally {
		directoryAccessRemote = unavailableDirectoryAccess;
		if (removeConfirm() !== null) childNodes(removeConfirm().props.footer)[0].props.onClick();
		if (editDialog()) footer()[1].props.onClick();
	}
});

await check("An older host offers rename and removal without a record-only folder picker", async () => {
	const rows = setProjectView(projectItems);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().items[0].props.onSelect();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.equal(editDialog().add.props.disabled, true);
	findByAttr(editDialog().form, "className", "dsm-project-input").props.onChange({ target: { value: "Alpha 2" } });
	childNodes(editDialog().form.props.footer)[2].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.workspace.renamed.at(-1), ["w-alpha", "Alpha 2"]);
	assert.equal(editDialog(), null);
});

/** The kernel's add-workspace button carries the shortcut attribute, which is what the plugin matches. */
const makeAddWorkspaceButton = () => {
	const button = new FakeNode("button");
	button.setAttribute("aria-label", "添加工作区");
	button.setAttribute("aria-keyshortcuts", "Meta+O");
	return button;
};
/** Click the native add-workspace button through every body capture listener. */
const clickAddWorkspace = (button) => {
	const listeners = document.body.listeners?.click ?? [];
	const result = { prevented: 0, stopped: 0, immediate: 0 };
	for (const listener of listeners) {
		listener({
			target: button,
			preventDefault: () => { result.prevented += 1; },
			stopPropagation: () => { result.stopped += 1; },
			stopImmediatePropagation: () => { result.immediate += 1; }
		});
	}
	return result;
};
/** Press Cmd+O through the window capture listeners. */
const pressAddWorkspaceShortcut = (overrides = {}) => {
	const result = { prevented: 0, stopped: 0, immediate: 0 };
	emitWindow("keydown", {
		code: "KeyO",
		key: "o",
		metaKey: true,
		ctrlKey: false,
		altKey: false,
		shiftKey: false,
		defaultPrevented: false,
		repeat: false,
		isComposing: false,
		preventDefault: () => { result.prevented += 1; },
		stopPropagation: () => { result.stopped += 1; },
		stopImmediatePropagation: () => { result.immediate += 1; },
		...overrides
	});
	return result;
};
const createFooter = () => childNodes(editDialog().form.props.footer).filter(Boolean);
const createNameInput = () => findByAttr(editDialog().form, "className", "dsm-project-input");
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));

await check("创建项目弹窗：从侧栏入口填写名称与多个文件夹后创建", async () => {
	const rows = setProjectView(projectItems);
	clickProjectTrigger(rows[0].trigger);
	mountProjectMenu().backdrop.props.onPointerDown();
	createAccessResult = { ok: true, canAdd: true };
	createPickPaths = [{ path: ALPHA, ticket: "ticket-a" }, { path: BETA, ticket: "ticket-b" }];
	calls.createPicked = 0;
	calls.createdProjects.length = 0;
	try {
		const addButton = makeAddWorkspaceButton();
		assert.deepEqual(clickAddWorkspace(addButton), { prevented: 1, stopped: 1, immediate: 1 }, "添加工作区按钮必须被拦下");
		await turn();
		assert.ok(editDialog() !== null, "应当打开创建项目弹窗");
		assert.equal(editDialog().form.props.title, "project.createTitle");
		assert.equal(createNameInput().props.value, "");
		assert.equal(createNameInput().props.placeholder, "project.namePlaceholder");
		assert.equal(createNameInput().props.autoFocus, true);
		assert.equal(editDialog().rows.length, 0, "刚开始没有源文件夹");
		assert.equal(editDialog().add.props.disabled, false);
		assert.equal(createFooter()[1].props.disabled, true, "没有源文件夹时不能创建");

		createNameInput().props.onChange({ target: { value: "  My Project  " } });
		assert.equal(createFooter()[1].props.disabled, true, "只填名称仍不能创建");
		editDialog().add.props.onClick();
		await turn();
		assert.equal(calls.createPicked, 1);
		assert.equal(editDialog().rows.length, 1);
		assert.equal(editDialog().rows[0].props["data-primary"], "true", "第一个文件夹自动成为主文件夹");
		editDialog().add.props.onClick();
		await turn();
		assert.equal(editDialog().rows.length, 2);
		folderAction(editDialog().rows[1], "project.setPrimary").props.onClick();
		assert.equal(editDialog().rows[1].props["data-primary"], "true");
		assert.equal(createNameInput().props.value, "  My Project  ");
		assert.equal(createFooter()[1].props.disabled, false);
		createFooter()[1].props.onClick();
		await turn();
		assert.deepEqual(calls.createdProjects, [{
			name: "My Project",
			edit: { primary: BETA, paths: [ALPHA], tickets: ["ticket-a", "ticket-b"] }
		}]);
		assert.equal(editDialog(), null, "创建成功后弹窗关闭");
	} finally {
		createPickPaths = [];
		if (editDialog() !== null) createFooter()[0].props.onClick();
	}
});

await check("创建项目：留空可以提交主要文件夹名，支持跨平台目录与根目录", async () => {
	setProjectView(projectItems);
	createAccessResult = { ok: true, canAdd: true };
	calls.createdProjects.length = 0;
	try {
		for (const [path, expectedName] of [["/workspace/agent-commerce", "agent-commerce"], ["C:\\Projects\\Billing\\", "Billing"], ["/", "/"]]) {
			createPickPaths = [{ path, ticket: "chosen" }];
			clickAddWorkspace(makeAddWorkspaceButton());
			await turn();
			editDialog().add.props.onClick();
			await turn();
			assert.equal(createNameInput().props.value, "");
			assert.equal(createNameInput().props.placeholder, expectedName);
			assert.equal(createFooter()[1].props.disabled, false);
			createFooter()[1].props.onClick();
			await turn();
			assert.deepEqual(calls.createdProjects.at(-1), { name: expectedName, edit: { primary: path, paths: [], tickets: ["chosen"] } });
			assert.equal(editDialog(), null);
		}
	} finally {
		createPickPaths = [];
		if (editDialog() !== null) createFooter()[0].props.onClick();
	}
});

await check("创建项目：默认名称随主要文件夹切换和移除，最后一个移除后禁用创建", async () => {
	setProjectView(projectItems);
	createAccessResult = { ok: true, canAdd: true };
	createPickPaths = [{ path: ALPHA, ticket: "a" }, { path: BETA, ticket: "b" }];
	calls.createdProjects.length = 0;
	try {
		clickAddWorkspace(makeAddWorkspaceButton());
		await turn();
		for (const _ of [ALPHA, BETA]) {
			editDialog().add.props.onClick();
			await turn();
		}
		assert.equal(createNameInput().props.placeholder, "alpha");
		folderAction(editDialog().rows[1], "project.setPrimary").props.onClick();
		assert.equal(createNameInput().props.placeholder, "beta");
		createNameInput().props.onChange({ target: { value: "   " } });
		assert.equal(createFooter()[1].props.disabled, false);
		createNameInput().props.onBlur({ target: { value: "   " } });
		assert.equal(createNameInput().props.value, "");
		const removeFolder = (i) => findByAttr(editDialog().rows[i], "aria-label", "project.removeFolder").props.onClick();
		removeFolder(1);
		assert.equal(createNameInput().props.placeholder, "alpha");
		assert.equal(createFooter()[1].props.disabled, false);
		removeFolder(0);
		assert.equal(createNameInput().props.placeholder, "project.namePlaceholder");
		assert.equal(createFooter()[1].props.disabled, true);
		createFooter()[1].props.onClick();
		assert.equal(calls.createdProjects.length, 0);
	} finally {
		createPickPaths = [];
		if (editDialog() !== null) createFooter()[0].props.onClick();
	}
});

await check("只拦截侧栏按钮声明的快捷键；取消不创建，开关关掉后原生入口恢复", async () => {
	setProjectView(projectItems);
	createAccessResult = { ok: true, canAdd: true };
	createPickPaths = [];
	calls.createdProjects.length = 0;
	const button = document.body.appendChild(makeAddWorkspaceButton());
	button.setAttribute("aria-keyshortcuts", "Alt+Meta+O");
	try {
		assert.equal(pressAddWorkspaceShortcut().prevented, 0, "网页不拦截未声明的 Cmd+O");
		assert.deepEqual(pressAddWorkspaceShortcut({ altKey: true }), { prevented: 1, stopped: 1, immediate: 1 });
		await turn();
		assert.ok(editDialog() !== null, "快捷键应打开创建项目弹窗");
		assert.equal(editDialog().form.props.title, "project.createTitle");
		createFooter()[0].props.onClick();
		assert.equal(editDialog(), null);
		assert.equal(calls.createdProjects.length, 0, "取消不能创建项目");

		assert.equal(pressAddWorkspaceShortcut({ altKey: true, shiftKey: true }).prevented, 0);
		button.setAttribute("aria-keyshortcuts", "Control+O");
		assert.equal(pressAddWorkspaceShortcut({ metaKey: false, ctrlKey: true }).prevented, 1);
		createFooter()[0].props.onClick();

		setProjectMenuSwitch(false);
		try {
			assert.deepEqual(clickAddWorkspace(makeAddWorkspaceButton()), { prevented: 0, stopped: 0, immediate: 0 }, "关掉开关后按钮交给内核");
			assert.deepEqual(pressAddWorkspaceShortcut({ metaKey: false, ctrlKey: true }), { prevented: 0, stopped: 0, immediate: 0 });
			assert.equal(editDialog(), null);
		} finally {
			setProjectMenuSwitch(true);
		}
	} finally {
		button.remove();
		createPickPaths = [];
		if (editDialog() !== null) createFooter()[0].props.onClick();
	}
});

await check("创建项目：没有 ticket 的文件夹会被宿主拒绝时留在弹窗报错", async () => {
	setProjectView(projectItems);
	createAccessResult = { ok: true, canAdd: true };
	createPickPaths = [{ path: ALPHA, ticket: "ticket-a" }];
	createProjectFailure = { ok: true, value: { ok: false, code: "path-not-authorized", error: "Use the Host folder chooser to approve the selected folder." } };
	try {
		clickAddWorkspace(makeAddWorkspaceButton());
		await turn();
		createNameInput().props.onChange({ target: { value: "New" } });
		editDialog().add.props.onClick();
		await turn();
		createFooter()[1].props.onClick();
		await turn();
		assert.ok(editDialog() !== null, "宿主拒绝时弹窗必须留着");
		const errorNode = childNodes(editDialog().form).find((node) => node?.props?.role === "alert");
		assert.ok(errorNode !== undefined, "应显示宿主返回的错误");
		assert.match(JSON.stringify(errorNode), /Use the Host folder chooser/);
	} finally {
		createProjectFailure = null;
		createPickPaths = [];
		if (editDialog() !== null) createFooter()[0].props.onClick();
	}
});

await check("开关关掉：⋯ 还给内核菜单", async () => {
	const rows = setProjectView([projectItems[0], projectItems[1]]);
	setProjectMenuSwitch(false);
	assert.deepEqual(clickProjectTrigger(rows[0].trigger), { prevented: 0, stopped: 0 }, "关掉之后 ⋯ 不再被拦");
	assert.equal(projectRender("session-menu-project-menu", { t }), null, "关掉之后也不会弹插件菜单");
	setProjectMenuSwitch(true);
	assert.deepEqual(clickProjectTrigger(rows[0].trigger), { prevented: 1, stopped: 1 }, "再打开又交给插件菜单");
	mountProjectMenu().backdrop.props.onPointerDown();
});

await check("卸载后不留监听与装饰", async () => {
	const instanceBody = globalThis.document.body;
	assert.equal((instanceBody.listeners.click ?? []).length > 0, true, "卸载前 body 上应当挂着捕获监听");
	projectInstance.unmount();
	assert.deepEqual([...(instanceBody.listeners.click ?? [])], [], "卸载要摘掉自己挂的捕获监听");
	delete globalThis.localStorage;
});

console.log("# 11. 未分组：项目子菜单与批量归类");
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
const moveProvider = [...moveProviders].at(-1);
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
	globalThis.document.body.emit("click", { target: button.firstChild.firstChild, preventDefault: () => { prevented += 1; }, stopPropagation: () => { stopped += 1; } });
	return { prevented, stopped };
};
const relinkSelects = (form) => ({
	source: form.props.children[0].props.children[1],
	list: form.props.children[1].props.children[1],
	target: form.props.children[2].props.children[1]
});

await check("未分组行出现唯一的链接按钮，普通项目行一个都不多", async () => {
	assert.equal(relinkButtons().length, 1, "未分组行只有一个按钮");
	assert.equal(collectRelinkButtons([groupedRow.row]).length, 0, "普通项目行不注入按钮");
	const [button] = relinkButtons();
	assert.equal(button.getAttribute("aria-label"), "relink.button");
	assert.equal(button.getAttribute("aria-haspopup"), "dialog");
	const icon = button.firstChild;
	assert.equal(icon.getAttribute("aria-hidden"), "true");
	assert.equal(icon.getAttribute("width"), "14");
	assert.equal(icon.getAttribute("height"), "14");
	assert.equal(icon.firstChild.getAttribute("href"), "#dsw-icon-link-outline-regular");
	const click = openRelink();
	assert.deepEqual(click, { prevented: 1, stopped: 1 }, "点插件按钮要阻止内核默认行为");
	const form = relinkForm();
	assert.ok(form !== null, "点完要弹窗");
	assert.equal(form.props.title, "relink.title");
	assert.equal(form.props.className, "dsm-relink-modal");
	const { source, list, target } = relinkSelects(form);
	assert.equal(source.props.value, RELINK_OLD, "默认来源 = 最忙的那个已失效文件夹");
	assert.deepEqual(childNodes(source).map((option) => option.props.value), ["__all", RELINK_OLD, ""], "全部 + 两个来源");
	assert.equal(list.props.children.length, 2, "只列当前来源的两条");
	assert.equal(target.props.value, "", "没有共同目标时不预选");
	assert.deepEqual(childNodes(target).map((option) => option.props.value), ["", "w-target"]);
	const [cancelButton, confirmButton] = childNodes(form.props.footer);
	assert.equal(cancelButton.props.children, "project.cancel");
	assert.equal(confirmButton.props.disabled, true, "没选目标不能确认");
	assert.equal(confirmButton.props.children, `relink.confirmCount|{"n":2}`);
});

await check("换目标文件夹 + 换来源：确认时只发当前来源的 id", async () => {
	let form = relinkForm();
	const { target } = relinkSelects(form);
	target.props.onChange({ target: { value: "w-target" } });
	form = relinkForm();
	assert.equal(relinkSelects(form).target.props.value, "w-target");
	assert.equal(childNodes(form.props.footer)[1].props.disabled, false, "选了目标就能确认");
	relinkSelects(form).source.props.onChange({ target: { value: "__all" } });
	form = relinkForm();
	assert.equal(relinkSelects(form).list.props.children.length, 3, "全部来源时三条都在");
	relinkSelects(form).source.props.onChange({ target: { value: RELINK_OLD } });
	form = relinkForm();
	assert.equal(relinkSelects(form).list.props.children.length, 2);
	childNodes(form.props.footer)[1].props.onClick();
	await new Promise((resolve) => setTimeout(resolve, 0));
	assert.deepEqual(calls.relink, [{ sessionIds: ["o1", "o2"], workspaceId: "w-target" }], "只发当前来源的两条");
	assert.equal(relinkForm(), null, "成功后弹窗关闭");
	assert.deepEqual(notices.at(-1), { text: 'relink.done|{"linked":2}', success: true });
});

await check("宿主失败：弹窗留着并显示错误；关掉失败注入后恢复", async () => {
	openRelink();
	relinkSelects(relinkForm()).target.props.onChange({ target: { value: "w-target" } });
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

await check("单条移至项目：内核子菜单区分同名，只送一次工作区 ID，不弹窗", async () => {
	const second = { workspaceId: "w-second", path: "/fixtures/设计", title: relinkItems[0].title, sessionIds: [] };
	workspacesSnapshot = { ...workspacesSnapshot, items: [relinkItems[0], second] };
	assert.equal(moveProvider.target, "session");
	assert.equal(moveProvider.order, 510);
	assert.deepEqual(moveProvider.resolve({ sessionId: "s1" }), []);
	calls.relink.length = 0;
	try {
		const [action] = moveProvider.resolve({ sessionId: "o1" });
		assert.equal(action.label, "menu.moveToProject");
		assert.deepEqual(action.children.map(({ id, label }) => [id, label]), [["w-target", "dsh-session-menu"], ["w-second", "dsh-session-menu · 设计"]]);
		assert.deepEqual(calls.relink, []);
		await Promise.all([action.children[1].run(), action.children[1].run()]);
		assert.deepEqual(calls.relink, [{ sessionIds: ["o1"], workspaceId: "w-second" }]);
		assert.deepEqual(notices.at(-1), { text: 'relink.moved|{"name":"dsh-session-menu · 设计"}', success: true });
		assert.equal(relinkForm(), null);
	} finally {
		workspacesSnapshot = { ...workspacesSnapshot, items: relinkItems };
	}
});

await check("单条移至项目：无项目、运行中、项目消失和宿主拒绝均不报成功", async () => {
	const resolve = () => moveProvider.resolve({ sessionId: "o1" })[0].children[0];
	const action = resolve();
	const before = calls.relink.length;
	try {
		rows.o1.running = true;
		assert.deepEqual(resolve(), { id: "unavailable", disabled: true, label: "relink.running" });
		await action.run();
		assert.deepEqual(notices.at(-1), { text: "relink.running", success: false });
		rows.o1.running = false;
		workspacesSnapshot = { ...workspacesSnapshot, items: [] };
		assert.deepEqual(resolve(), { id: "unavailable", disabled: true, label: "relink.noProjects" });
		await action.run();
		assert.deepEqual(notices.at(-1), { text: "relink.changed", success: false });
		assert.equal(calls.relink.length, before);
		workspacesSnapshot = { ...workspacesSnapshot, items: relinkItems };
		relinkFailure = { ok: true, value: { ok: true, linked: 0, skipped: 1, failed: 0 } };
		await action.run();
		assert.deepEqual(notices.at(-1), { text: "relink.running", success: false });
		relinkFailure = { ok: false, error: new Error("host offline") };
		await action.run();
		assert.deepEqual(notices.at(-1), { text: "host offline", success: false });
	} finally {
		rows.o1.running = false;
		workspacesSnapshot = { ...workspacesSnapshot, items: relinkItems };
		relinkFailure = null;
	}
});

await check("项目内会话排除原项目，直接提交源和目标标识；失效选择与失败不报成功", async () => {
	const source = { ...relinkItems[0], defaultEnvironmentId: "env-1" };
	const target = { ...source, workspaceId: "w-destination", defaultEnvironmentId: "env-2", path: "/另一个目录", sessionIds: [] };
	const state = workspacesSnapshot;
	const resolve = () => moveProvider.resolve({ sessionId: "s1" });
	try {
		workspacesSnapshot = { ...state, items: [source] };
		assert.deepEqual(resolve()[0].children, [{ id: "unavailable", disabled: true, label: "relink.noOtherProjects" }]);
		workspacesSnapshot = { ...state, items: [source, target] };
		const [destination] = resolve()[0].children;
		assert.equal(destination.id, "w-destination");
		assert.equal(destination.label, "dsh-session-menu · 另一个目录");
		await Promise.all([destination.run(), destination.run()]);
		assert.deepEqual(transferCalls, [["s1", "w-target", "w-destination"]]);
		assert.equal(notices.at(-1).success, true);
		assert.equal(relinkForm(), null);
		transferResult = { ok: true, value: { ok: false, code: "transfer-recovery-failed" } };
		await destination.run();
		assert.deepEqual(notices.at(-1), { text: "relink.recoveryFailed", success: false });
		workspacesSnapshot = { ...state, items: [{ ...source, sessionIds: [] }, { ...target, sessionIds: ["s1"] }] };
		await destination.run();
		assert.equal(transferCalls.length, 2);
		assert.deepEqual(notices.at(-1), { text: "relink.changed", success: false });
		workspacesSnapshot = { ...state, items: [source, target], archivedSessionIds: ["s1"] };
		assert.deepEqual(resolve(), []);
	} finally {
		transferResult = { ok: true, value: { ok: true, linked: 1 } };
		workspacesSnapshot = state;
	}
});

await check("菜单服务晚于插件启动或恢复时挂载；没有环境 ID 的缓存行也可选择目标", async () => {
	const providerCount = moveProviders.size;
	const state = workspacesSnapshot;
	let mountMenuService;
	const instance = await bootInstance("{}", false, {
		services: { workspaces: { ...services.workspaces, environments: { getSnapshot: () => ({}) } } },
		inject: (keys, mount, ctx) => {
			if (keys[0] !== "contextMenus") return;
			mountMenuService = () => {
				let cleanup;
				mount({ ...ctx, get: name => name === "contextMenus" ? services.contextMenus : ctx.get(name), effect: fn => { cleanup = fn(); } });
				return cleanup;
			};
		}
	});
	try {
		assert.equal(moveProviders.size, providerCount);
		const source = relinkItems[0];
		const target = { workspaceId: "another", path: "/projects/another", title: "Another", sessionIds: [] };
		assert.equal(source.defaultEnvironmentId, void 0);
		workspacesSnapshot = { ...state, items: [source, target] };
		for (let cycle = 0; cycle < 2; cycle += 1) {
			const dispose = mountMenuService();
			try {
				assert.equal(moveProviders.size, providerCount + 1);
				const [action] = [...moveProviders].at(-1).resolve({ sessionId: "s1" });
				assert.equal(action.children[0].id, "another");
			} finally { dispose(); }
			assert.equal(moveProviders.size, providerCount);
		}
	} finally {
		workspacesSnapshot = state;
		instance.unmount();
	}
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
	assert.equal(moveProviders.has(moveProvider), false, "卸载要注销子菜单提供者");
	assert.deepEqual([...(instanceBody.listeners.click ?? [])], [], "卸载要摘掉捕获监听");
	assert.equal(collectRelinkButtons(relinkRows.map((entry) => entry.row)).length, 0, "卸载后按钮也撤掉");
	delete globalThis.localStorage;
});

console.log("# 12. 新会话：默认不在项目中工作");

function projectlessFixture() {
	const events = [];
	const project = { workspaceId: "p-team", title: "Team", path: "/projects/team", sessionIds: ["project-blank"] };
	const workspaces = { items: [project], archivedSessionIds: [] };
	const catalog = { byId: { "project-blank": { blank: true, cwd: project.path, projectionValues: { agentPreset: "standard" } } } };
	const nativeStart = (...args) => events.push(["native", ...args]);
	const native = ({ renderSlot, variant }) => h(Fragment, null,
		renderSlot("conversation.hero.workspace", { open: true, anchorRef: { current: null }, selectedId: variant === "embedded" ? project.workspaceId : void 0,
			onPick: id => events.push(["pick", id]), onClose: () => {} }),
		renderSlot("conversation.composer.bar", { variant: "hero", disabled: true, placeholder: "native gate", onRequestWorkspace: () => {} }));
	const factory = { module: "@deepseek-ai/dsh-client-ui-conversation", scope: "session-maybe", component: native,
		children: { "conversation.composer.bar": {}, "conversation.hero.workspace": {} } };
	const navigation = { startSession: nativeStart, openSession: id => events.push(["open", id]) };
	const opts = { cwd: "/dsh-state/session-menu-ungrouped/session-test" };
	let controller;
	const layout = { beginNavigation: () => {
		controller?.abort();
		controller = new AbortController();
		return controller.signal;
	} };
	const extras = {
		services: {
			sessions: {
				list: { getSnapshot: () => catalog, subscribe: () => () => {} },
				create: async request => {
					events.push(["create", request]);
					const id = `new-${events.length}`;
					catalog.byId[id] = { blank: true, cwd: request.cwd };
					return id;
				},
				using: async (id, options, onReady) => {
					assert.equal(options.facets.conversation, true);
					events.push(["retain", id]);
					await onReady({ ready: Promise.resolve() });
				}
			},
			workspaces: { list: { getSnapshot: () => workspaces, subscribe: () => () => {} } },
			uiWorkspace: { [Symbol.for("cordis.original")]: navigation }, layout
		},
		slots: { _core: { factory: () => factory, subscribeFactory: () => () => {} } }
	};
	const renderHero = (sessionId, block, variant = "main") => {
		const wrapped = renderComponent(factory.component, {
			variant, sessionId, t,
			useSessions: select => select(catalog), useWorkspaces: select => select(workspaces),
			useComposerBlock: select => select(block), useRemoteAccess: () => true,
			renderSlot: (name, props) => h(name, props), moveDraft: id => events.push(["moveDraft", id])
		});
		return childNodes(renderComponent(wrapped.type, wrapped.props));
	};
	return { events, factory, native, extras, opts, navigation, nativeStart, layout, renderHero };
}

await check("全局新会话只传独立目录；显式项目与业务草稿调用保持原路，卸载恢复", async () => {
	const f = projectlessFixture();
	const instance = await bootInstance("{}", false, f.extras);
	try {
		f.navigation.startSession("p-team");
		f.navigation.startSession(void 0, { prompt: "Provided by another plugin" });
		f.navigation.startSession();
		f.navigation.startSession();
		await turn();
		assert.deepEqual(f.events, [["native", "p-team"], ["native", void 0, { prompt: "Provided by another plugin" }], ["create", f.opts], ["open", "new-3"]]);
		f.navigation.startSession();
		await turn();
		assert.deepEqual(f.events.slice(4), [["open", "new-3"]]);
	} finally { instance.unmount(); }
	assert.equal(f.navigation.startSession, f.nativeStart);
	assert.equal(f.factory.component, f.native);
});

await check("项目选择器用原生菜单，切回未分组保留完整草稿，且不绕过模型阻止条件", async () => {
	const f = projectlessFixture();
	const instance = await bootInstance("{}", false, f.extras);
	try {
		const [picker, originalComposer] = f.renderHero("project-blank");
		assert.equal(originalComposer.props.disabled, true);
		const menu = renderComponent(picker.type, picker.props);
		const none = menu.props.footer.find(item => item.label === "new.withoutProject");
		assert.ok(none);
		assert.equal(menu.props.search.label, "new.searchProjects");
		assert.equal(menu.props.items[0].id, "p-team");
		menu.props.onSelect(none.id);
		await turn();
		assert.deepEqual(f.events, [["create", { ...f.opts, agentPreset: "standard" }], ["retain", "new-1"], ["moveDraft", "new-1"], ["open", "new-1"]]);
		const block = { reason: "Pick a model" };
		const [ungroupedPicker, composer] = f.renderHero("new-1", block);
		assert.equal(composer.props.disabled, void 0);
		assert.equal(composer.props.onRequestWorkspace, void 0);
		assert.equal(composer.props.blocked, block);
		const ungroupedMenu = renderComponent(ungroupedPicker.type, ungroupedPicker.props);
		assert.equal(ungroupedMenu.props.selectedId, none.id);
		ungroupedMenu.props.onSelect("p-team");
		assert.deepEqual(f.events.at(-1), ["pick", "p-team"]);
		assert.equal(f.renderHero("new-1", block, "embedded")[1].props.disabled, true);
	} finally { instance.unmount(); }
});

await check("项目外目录准备失败不回退到旧项目，晚到的导航不抢占用户选择", async () => {
	const f = projectlessFixture();
	const instance = await bootInstance("{}", false, f.extras);
	const previous = ungroupedDirectoryResult;
	try {
		ungroupedDirectoryResult = { ok: true, value: { ok: false, error: "Directory refused" } };
		f.navigation.startSession();
		await turn();
		assert.deepEqual(f.events, []);
		assert.match(notices.at(-1).text, /Directory refused/);
		ungroupedDirectoryResult = previous;
		f.navigation.startSession();
		f.layout.beginNavigation();
		await turn();
		assert.deepEqual(f.events, []);
	} finally {
		ungroupedDirectoryResult = previous;
		instance.unmount();
	}
});

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
