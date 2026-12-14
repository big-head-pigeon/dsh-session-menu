import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { apply } from "../index.js";

const signal = () => new AbortController().signal;
const agentFor = (id, cwd) => ({ session: { id, header: { id, cwd } } });
const draft = (workspace, edit = {}) => ({
  name: workspace.title, primary: workspace.path, paths: [], baselinePaths: [], tickets: [], remove: false, ...edit,
});

function harness({ saved = new Map(), supported = true } = {}) {
  const hooks = new Map();
  const cleanup = [];
  const workspaces = new Map();
  const selections = new Map();
  const grants = new Map();
  const calls = { open: 0, close: 0, choose: 0, create: 0, delete: [], warnings: [] };
  const failures = {};
  const table = {
    get: id => saved.get(id),
    put: async (id, paths) => {
      await failures.put?.(id, paths);
      saved.set(id, paths);
    },
    delete: async id => saved.delete(id),
  };
  const addWorkspace = (id, path, title = "Project", sessionIds = []) => {
    const workspace = {
      id, path, title, sessionIds,
      async setTitle(name) { this.title = name; },
    };
    workspaces.set(id, workspace);
    return workspace;
  };
  const registry = {
    get: id => workspaces.get(id),
    list: () => [...workspaces.values()],
    async create(path, title) {
      calls.create++;
      await failures.create?.(path);
      const existing = registry.list().find(workspace => workspace.path === path);
      return existing ?? addWorkspace(`new-${calls.create}`, path, title);
    },
    async delete(id) {
      calls.delete.push(id);
      await failures.delete?.(id);
      return workspaces.delete(id);
    },
    async insertBefore(id, beforeId) {
      const workspace = workspaces.get(id);
      workspaces.delete(id);
      const following = registry.list().slice(registry.list().findIndex(entry => entry.id === beforeId));
      for (const entry of following) workspaces.delete(entry.id);
      workspaces.set(id, workspace);
      for (const entry of following) workspaces.set(entry.id, entry);
    },
  };
  let choose = async () => null;
  let pickerKind = "native";
  const services = {
    storageDomain: {
      async open(spec) {
        calls.open++;
        for (const dirs of saved.values()) spec.tables.projects.valueSchema.parse(dirs);
        return {
          table(name) { assert.equal(name, "projects"); return table; },
          async close() { calls.close++; },
        };
      },
    },
    workingDirectory: { host: session => selections.get(session) },
    sandboxPolicy: supported ? {
      registerWritableRoot(session, directory) {
        let paths = grants.get(session);
        if (paths === undefined) grants.set(session, paths = new Set());
        assert.equal(paths.has(directory), false);
        paths.add(directory);
        return () => assert.equal(paths.delete(directory), true);
      },
    } : {},
    directoryPicker: {
      capability: () => ({
        kind: pickerKind,
        pick: (...args) => { calls.choose++; return choose(...args); },
      }),
    },
  };
  const ctx = {
    sessionProjections: { register() {} },
    workspaceRegistry: registry,
    get: key => services[key],
    invocation: { peer: { principal: { kind: "owner" } }, signal: signal() },
    logger: { warn: message => calls.warnings.push(message) },
    effect: setup => cleanup.push(setup()),
    on: (name, listener) => hooks.set(name, listener),
    plugin: (Class, config) => { ctx.service = new Class(ctx, config); },
  };
  apply(ctx);
  const emit = (name, ...args) => hooks.get(name)(...args);
  return {
    ctx, calls, saved, workspaces, addWorkspace, failures,
    service: ctx.service,
    setPicker(fn, kind = "native") { choose = fn; pickerKind = kind; },
    worktreeOrHost(agent, cwd, host) {
      selections.set(agent.session, host);
      emit("session/event", agent.session, { type: "workspace-root/change", data: { cwd, host } });
    },
    paths: agent => [...grants.get(agent.session) ?? []],
    create: (agent, source = "startup") => emit("agent/created", { agent, source, signal: signal() }),
    dispose: agent => emit("agent/disposed", { agent }),
    step: agent => emit("agent/pre-step", { agent, signal: signal() }, async () => "next"),
    change: change => emit("domain/changed", { domain: "workspace", operation: "put", ...change }),
    close: () => Promise.all(cleanup.map(dispose => dispose())),
  };
}

async function temporary(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "dsh-project-access-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("native picks change nothing until Save; grants persist for exact ledger membership", async t => {
  const root = await temporary(t);
  const directory = join(root, "extra");
  await mkdir(directory);
  const h = harness();
  t.after(h.close);
  const project = h.addWorkspace("project", join(root, "project"));
  const member = agentFor("member", project.path);
  const loose = agentFor("loose", project.path);
  await h.create(member);
  await h.create(loose);
  h.setPicker(async () => directory);
  const picked = await h.service.pickProjectDirectory(project.id);
  assert.deepEqual(picked, { ok: true, path: directory, ticket: picked.ticket });
  assert.equal(typeof picked.ticket, "string");
  assert.equal(h.saved.size, 0);
  assert.deepEqual(h.paths(member), []);
  assert.deepEqual(await h.service.projectDirectoryAccess(project.id), { ok: true, paths: [], canAdd: true });
  assert.deepEqual(await h.service.saveProjectEdit(project.id, draft(project, { paths: [directory], tickets: [picked.ticket] })), {
    ok: true, workspaceId: project.id, paths: [directory], canAdd: true, removed: false,
  });
  project.sessionIds = [member.session.id];
  assert.equal(await h.step(member), "next");
  assert.equal(await h.step(loose), "next");
  assert.deepEqual(h.paths(member), [directory]);
  assert.deepEqual(h.paths(loose), []);
  assert.deepEqual(h.saved.get(project.id), [directory]);
  h.dispose(member);
  assert.deepEqual(h.paths(member), []);
  const restored = agentFor(member.session.id, project.path);
  await h.create(restored, "resume");
  assert.deepEqual(h.paths(restored), [directory]);
  await h.close();
  assert.deepEqual(h.paths(restored), []);
  const reopened = harness({ saved: h.saved });
  t.after(reopened.close);
  reopened.workspaces.set(project.id, project);
  await reopened.create(restored, "resume");
  assert.deepEqual(reopened.paths(restored), [directory]);
});

test("remote selection, ledger removal and explicit revoke drop only the affected grants", async t => {
  const root = await temporary(t);
  const extra = join(root, "extra");
  const other = join(root, "other");
  await Promise.all([mkdir(extra), mkdir(other)]);
  const h = harness({ saved: new Map([["p", [extra, other]], ["q", [extra]]]) });
  t.after(h.close);
  const agent = agentFor("a", join(root, "p"));
  const neighbour = agentFor("b", join(root, "q"));
  const workspace = h.addWorkspace("p", join(root, "p"), "P", [agent.session.id]);
  h.addWorkspace("q", join(root, "q"), "Q", [neighbour.session.id]);
  await h.create(agent, "resume");
  await h.create(neighbour, "resume");
  h.worktreeOrHost(agent, join(root, "worktree"));
  assert.deepEqual(h.paths(agent), [extra, other]);
  h.worktreeOrHost(agent, root, { id: "remote", cwd: root });
  assert.deepEqual(h.paths(agent), []);
  await h.step(agent);
  assert.deepEqual(h.paths(agent), []);
  h.worktreeOrHost(agent, root);
  await h.step(agent);
  assert.deepEqual(h.paths(agent), [extra, other]);
  assert.deepEqual(await h.service.saveProjectEdit("p", draft(workspace, { baselinePaths: [extra, other], paths: [other] })), {
    ok: true, workspaceId: "p", paths: [other], canAdd: true, removed: false,
  });
  assert.deepEqual(h.paths(agent), [other]);
  assert.deepEqual(h.paths(neighbour), [extra]);
  h.change({ table: "workspaces", key: "p", value: { sessionIds: [] } });
  assert.deepEqual(h.paths(agent), []);
  workspace.sessionIds = [];
  await h.step(agent);
  assert.deepEqual(h.paths(agent), []);
});

test("missing owner, browse picker, cancellation and old Hosts fail closed", async t => {
  const root = await temporary(t);
  const h = harness();
  t.after(h.close);
  const project = h.addWorkspace("project", root);
  const owner = h.ctx.invocation;
  h.ctx.invocation = { ...owner, peer: { principal: { kind: "guest" } } };
  for (const result of await Promise.all([
    h.service.projectDirectoryAccess("project"),
    h.service.pickProjectDirectory("project"),
    h.service.saveProjectEdit("project", draft(project)),
  ])) assert.equal(result.code, "not-authorized");
  h.ctx.invocation = undefined;
  assert.equal((await h.service.pickProjectDirectory("project")).code, "not-authorized");
  assert.equal(h.calls.open, 0);
  assert.equal(h.calls.choose, 0);
  h.ctx.invocation = owner;
  h.setPicker(async () => root, "browse");
  assert.deepEqual(await h.service.projectDirectoryAccess("project"), { ok: true, paths: [], canAdd: false });
  assert.equal((await h.service.pickProjectDirectory("project")).code, "unsupported");
  assert.equal(h.calls.choose, 0);
  h.setPicker(async () => null);
  assert.deepEqual(await h.service.pickProjectDirectory("project"), { ok: true, path: null, ticket: null });
  const aborted = new AbortController();
  h.ctx.invocation = { ...owner, signal: aborted.signal };
  h.setPicker(async () => { aborted.abort(); return root; });
  assert.equal((await h.service.pickProjectDirectory("project")).ok, false);
  assert.equal(h.saved.size, 0);
  const legacy = harness({ supported: false });
  t.after(legacy.close);
  const old = legacy.addWorkspace("project", root, "Project", ["session"]);
  await legacy.create(agentFor("session", root));
  for (const result of await Promise.all([
    legacy.service.projectDirectoryAccess("project"),
    legacy.service.pickProjectDirectory("project"),
    legacy.service.saveProjectEdit("project", draft(old)),
  ])) assert.equal(result.code, "unsupported");
  assert.equal(legacy.calls.open, 0);
});

test("invalid chooser results and directories replaced by links do not grant writes", async t => {
  const root = await temporary(t);
  const path = join(root, "granted");
  const replacement = join(root, "replacement");
  const file = join(root, "file");
  await mkdir(path);
  await mkdir(replacement);
  await writeFile(file, "regular file");
  const h = harness();
  t.after(h.close);
  const agent = agentFor("a", root);
  const project = h.addWorkspace("p", root, "Project", [agent.session.id]);
  await h.create(agent);
  for (const bad of ["relative", join(root, "missing"), file]) {
    h.setPicker(async () => bad);
    assert.equal((await h.service.pickProjectDirectory("p")).ok, false);
  }
  h.setPicker(async () => path);
  const { ticket } = await h.service.pickProjectDirectory("p");
  await rename(path, join(root, "moved"));
  await mkdir(path);
  assert.equal((await h.service.saveProjectEdit("p", draft(project, { paths: [path], tickets: [ticket] }))).code, "path-not-authorized");
  const approved = await h.service.pickProjectDirectory("p");
  assert.equal((await h.service.saveProjectEdit("p", draft(project, { paths: [path], tickets: [approved.ticket] }))).ok, true);
  assert.deepEqual(h.paths(agent), [path]);
  await rm(path, { recursive: true });
  await symlink(replacement, path, process.platform === "win32" ? "junction" : "dir");
  await h.step(agent);
  assert.deepEqual(h.paths(agent), []);
  assert.equal((await h.service.pickProjectDirectory("p")).ok, false);
});

test("chooser tickets are bound to owner peer, project, and path and are consumed on Save", async t => {
  const root = await temporary(t);
  const h = harness();
  t.after(h.close);
  const extra = join(root, "extra");
  const other = join(root, "other");
  await Promise.all([mkdir(extra), mkdir(other)]);
  const source = h.addWorkspace("p", join(root, "p"));
  const neighbour = h.addWorkspace("q", join(root, "q"));
  h.setPicker(async () => extra);
  const { ticket } = await h.service.pickProjectDirectory("p");
  const owner = h.ctx.invocation;
  h.ctx.invocation = { ...owner, peer: { principal: owner.peer.principal } };
  assert.equal((await h.service.saveProjectEdit("p", draft(source, { paths: [extra], tickets: [ticket] }))).code, "path-not-authorized");
  h.ctx.invocation = { ...owner, signal: signal() };
  assert.equal((await h.service.saveProjectEdit("q", draft(neighbour, { paths: [extra], tickets: [ticket] }))).code, "path-not-authorized");
  assert.equal((await h.service.saveProjectEdit("p", draft(source, { paths: [other], tickets: [ticket] }))).code, "path-not-authorized");
  assert.equal((await h.service.saveProjectEdit("p", draft(source, { primary: other, tickets: [ticket] }))).code, "path-not-authorized");
  assert.equal(h.saved.size, 0);
  assert.equal((await h.service.saveProjectEdit("p", draft(source, { paths: [extra], tickets: [ticket] }))).ok, true);
  assert.equal((await h.service.saveProjectEdit("p", draft(source, { baselinePaths: [extra] }))).ok, true);
  assert.equal((await h.service.saveProjectEdit("p", draft(source, { paths: [extra], tickets: [ticket] }))).code, "path-not-authorized");
});

test("abandoned chooser tickets expire and the host keeps a bounded number", async t => {
  const root = await temporary(t);
  const h = harness();
  t.after(h.close);
  const project = h.addWorkspace("p", join(root, "primary"));
  h.setPicker(async () => root);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const expired = await h.service.pickProjectDirectory("p");
  now += 16 * 60 * 1000;
  const edit = tickets => draft(project, { paths: [root], tickets });
  assert.equal((await h.service.saveProjectEdit("p", edit([expired.ticket]))).code, "path-not-authorized");
  const abandoned = await h.service.pickProjectDirectory("p");
  let latest;
  for (let index = 0; index < 256; index++) latest = await h.service.pickProjectDirectory("p");
  assert.equal((await h.service.saveProjectEdit("p", edit([abandoned.ticket]))).code, "path-not-authorized");
  assert.equal((await h.service.saveProjectEdit("p", edit([latest.ticket]))).ok, true);
});

test("changing primary preserves title and order, and removes only the old registration", async t => {
  const root = await temporary(t);
  const h = harness();
  t.after(h.close);
  const primary = join(root, "old");
  const next = join(root, "new");
  await Promise.all([mkdir(primary), mkdir(next)]);
  const diskFile = join(primary, "conversation.jsonl");
  await writeFile(diskFile, "session log");
  h.addWorkspace("before", join(root, "before"));
  const project = h.addWorkspace("project", primary, "Chosen title", ["session"]);
  h.addWorkspace("after", join(root, "after"));
  h.saved.set(project.id, [next]);
  const agent = agentFor("session", primary);
  await h.create(agent);
  assert.deepEqual(h.paths(agent), [next]);
  assert.deepEqual([...h.workspaces.keys()], ["before", "project", "after"]);
  const result = await h.service.saveProjectEdit("project", draft(project, { primary: next, baselinePaths: [next] }));
  assert.deepEqual(result, { ok: true, workspaceId: "new-1", paths: [], canAdd: true, removed: false });
  assert.deepEqual([...h.workspaces.keys()], ["before", "new-1", "after"]);
  assert.equal(h.workspaces.get(result.workspaceId).title, "Chosen title");
  assert.deepEqual(h.paths(agent), []);
  assert.equal(h.saved.size, 0);
  assert.equal(await readFile(diskFile, "utf8"), "session log");
  const replacement = h.workspaces.get(result.workspaceId);
  const removed = await h.service.saveProjectEdit(result.workspaceId, draft(replacement, { remove: true }));
  assert.deepEqual(removed, { ok: true, workspaceId: null, paths: [], canAdd: true, removed: true });
  assert.deepEqual([...h.workspaces.keys()], ["before", "after"]);
  assert.equal(await readFile(diskFile, "utf8"), "session log");
  assert.equal(await realpath(next), next);
});

test("changing primary can explicitly keep the old primary as an authorized extra", async t => {
  const root = await temporary(t);
  const primary = join(root, "old");
  const next = join(root, "new");
  await Promise.all([mkdir(primary), mkdir(next)]);
  const h = harness();
  t.after(h.close);
  const project = h.addWorkspace("project", primary, "Chosen title");
  h.setPicker(async () => next);
  const { ticket } = await h.service.pickProjectDirectory("project");
  const result = await h.service.saveProjectEdit("project", draft(project, { primary: next, paths: [primary], tickets: [ticket] }));
  assert.deepEqual(result, { ok: true, workspaceId: "new-1", paths: [primary], canAdd: true, removed: false });
  assert.deepEqual(h.saved.get(result.workspaceId), [primary]);
});

test("Save rejects stale grants, occupied paths and conflicting names before registry mutations", async t => {
  const root = await temporary(t);
  const primary = join(root, "primary");
  const extra = join(root, "extra");
  const occupied = join(root, "occupied");
  await Promise.all([mkdir(primary), mkdir(extra), mkdir(occupied)]);
  const h = harness({ saved: new Map([["p", [extra]]]) });
  t.after(h.close);
  const project = h.addWorkspace("p", primary, "First");
  const neighbour = h.addWorkspace("q", occupied, "Second");
  h.setPicker(async () => occupied);
  const { ticket } = await h.service.pickProjectDirectory("p");
  assert.equal((await h.service.saveProjectEdit("p", draft(project, { remove: true }))).code, "conflict");
  assert.equal((await h.service.saveProjectEdit("p", draft(project, { name: "Second", baselinePaths: [extra], paths: [extra] }))).code, "conflict");
  assert.equal((await h.service.saveProjectEdit("p", draft(project, { primary: occupied, baselinePaths: [extra], tickets: [ticket] }))).code, "conflict");
  assert.equal(h.calls.create, 0);
  assert.deepEqual(h.calls.delete, []);
  assert.equal(h.workspaces.get("q"), neighbour);
  const concurrentEdit = await Promise.all([
    h.service.saveProjectEdit("p", draft(project, { baselinePaths: [extra] })),
    h.service.saveProjectEdit("p", draft(project, { name: "Later", baselinePaths: [extra], paths: [extra] })),
  ]);
  assert.equal(concurrentEdit[0].ok, true);
  assert.equal(concurrentEdit[1].code, "conflict");
  assert.equal(project.title, "First");
});

test("a primary switch leaves a concurrently created destination untouched", async t => {
  const root = await temporary(t);
  const primary = join(root, "primary");
  const destination = join(root, "destination");
  await Promise.all([mkdir(primary), mkdir(destination)]);
  const h = harness();
  t.after(h.close);
  const project = h.addWorkspace("p", primary, "Project title");
  h.setPicker(async () => destination);
  const { ticket } = await h.service.pickProjectDirectory("p");
  h.failures.create = path => h.addWorkspace("raced", path, project.title);
  const result = await h.service.saveProjectEdit("p", draft(project, { primary: destination, tickets: [ticket] }));
  assert.equal(result.code, "conflict");
  assert.deepEqual(h.calls.delete, []);
  assert.deepEqual([...h.workspaces.keys()], ["p", "raced"]);
});

test("failed edits restore the original registration, title and grants and permit retry", async t => {
  const root = await temporary(t);
  const primary = join(root, "primary");
  const next = join(root, "next");
  const extra = join(root, "extra");
  await Promise.all([mkdir(primary), mkdir(next), mkdir(extra)]);
  const h = harness({ saved: new Map([["p", [extra]]]) });
  t.after(h.close);
  const project = h.addWorkspace("p", primary, "First", ["session"]);
  const agent = agentFor("session", primary);
  await h.create(agent);
  h.setPicker(async () => next);
  const { ticket } = await h.service.pickProjectDirectory("p");
  h.failures.put = () => { throw new Error("table unavailable"); };
  const titleAndPaths = draft(project, { name: "Renamed", paths: [extra, next], baselinePaths: [extra], tickets: [ticket] });
  assert.equal((await h.service.saveProjectEdit("p", titleAndPaths)).code, "operation-failed");
  assert.equal(project.title, "First");
  assert.deepEqual(h.paths(agent), [extra]);
  h.failures.put = undefined;
  h.failures.delete = id => { if (id === "p") throw new Error("cannot delete"); };
  const primaryEdit = draft(project, { primary: next, paths: [extra], baselinePaths: [extra], tickets: [ticket] });
  assert.equal((await h.service.saveProjectEdit("p", primaryEdit)).code, "operation-failed");
  assert.deepEqual([...h.workspaces.keys()], ["p"]);
  assert.deepEqual([...h.saved.entries()], [["p", [extra]]]);
  assert.deepEqual(h.paths(agent), [extra]);
  h.failures.delete = undefined;
  assert.equal((await h.service.saveProjectEdit("p", primaryEdit)).ok, true);
});
