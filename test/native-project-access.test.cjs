// Run with ELECTRON_RUN_AS_NODE=1 and the installed DSH Desktop executable.
// Use the bundled Cordis and filesystem sandbox, without modifying the profile.
const assert = require('node:assert/strict');
const { mkdir, mkdtemp, readFile, realpath, rm } = require('node:fs/promises');
const { registerHooks } = require('node:module');
const { homedir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');

const installDir = process.env.DSH_INSTALL_DIR;

async function mounted(ctx, key) {
  for (let i = 0; i < 100; i++) {
    const service = ctx.get(key);
    if (service) return service;
    await delay(5);
  }
  assert.fail(`bundled service did not mount: ${key}`);
}

async function mountProjectAccess(plugin, ctx, { additional, member, other }) {
  const services = {
    sessions: { list: () => [member, other], get: id => [member, other].find(session => session.id === id) },
    sessionPersistence: { list: async () => [] },
    sessionQuery: {},
    workingDirectory: { host: () => undefined, get: (session) => session.header.cwd },
    agents: { list: () => [{ session: member }, { session: other }] },
    directoryPicker: { capability: () => ({ kind: 'native', pick: async () => additional }) },
    typert: { local: { get: () => undefined, hasSeen: () => false }, lookups: { definitions: () => [] } },
    remoteAccess: { decide: () => ({ kind: 'deny', reason: 'fixture' }) },
  };
  for (const [name, service] of Object.entries(services)) ctx.provide(name, service);
  plugin.apply(ctx);
  await mounted(ctx, 'sessionMenu');
}

test('Project folders extend only the authorized live Session’s native write policy', {
  skip: !process.versions.electron || !installDir,
}, async (t) => {
  const kernelPath = (name) => require.resolve(`@deepseek-ai/${name}`, { paths: [installDir] });
  const { Context } = require(kernelPath('cordis'));
  const { SandboxPolicyService } = require(kernelPath('dsh-sandbox-policy'));
  const { SandboxedFileSystem } = require(kernelPath('dsh-fs-sandbox'));
  const { Storage } = require(kernelPath('dsh-storage'));
  const { WorkspaceRegistry } = require(kernelPath('dsh-workspace'));
  const { TypertGatewayService } = require(kernelPath('dsh-api-gateway'));
  const storageJson = require(kernelPath('dsh-storage-json'));
  const storageDomain = require(kernelPath('dsh-storage-domain'));
  const pluginPath = resolve(__dirname, '../index.js');
  const pluginUrl = pathToFileURL(pluginPath).href;
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL === pluginUrl && specifier === '@deepseek-ai/dsh-typert-protocol') {
      return next(pathToFileURL(kernelPath('dsh-typert-protocol')).href, context);
    }
    return next(specifier, context);
  } });
  t.after(() => hooks.deregister());
  const plugin = await import(pluginUrl);

  /*
   * The fixture must live outside the platform temp areas, or the sandbox would
   * permit writes to it for reasons unrelated to the grants under test. Home is
   * the default; a workspace-write session cannot create anything there, so
   * DSM_NATIVE_FIXTURE_BASE points the same layout at a writable directory.
   */
  const parent = await realpath(process.env.DSM_NATIVE_FIXTURE_BASE ?? homedir());
  const fixture = await mkdtemp(join(parent, '.dsm-project-access-test-'));
  assert.equal(dirname(fixture), parent);
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const primary = join(fixture, 'primary');
  const additional = join(fixture, 'additional');
  const outsider = join(fixture, 'outsider');
  await Promise.all([primary, additional, outsider].map((path) => mkdir(path)));

  const ctx = new Context();
  ctx.provide('sessionProjections', { register: async () => ({ stateOf: () => null }) });
  ctx.plugin(Storage);
  ctx.plugin(storageJson, { root: join(fixture, 'store') });
  ctx.plugin(storageDomain, { backend: 'json' });
  await mounted(ctx, 'storageDomain');
  ctx.plugin(SandboxPolicyService, { mode: 'workspace-write', workspaceRoot: primary });
  ctx.plugin(SandboxedFileSystem, {});
  const sandbox = await mounted(ctx, 'sandboxPolicy');
  const fs = await mounted(ctx, 'fs');
  const session = (id, cwd) => ({ id, header: { id, cwd } });
  const member = session('fixture-member', primary);
  const other = session('fixture-other', primary);
  const write = async (session, directory, text, mode) => fs.writeText(
    await fs.resolve(join(directory, 'proof.txt')), text, undefined, undefined, sandbox.resolve({ session, mode }),
  );
  const denied = { code: 'FS_SANDBOX_DENIED' };
  await write(member, primary, 'primary remains writable');
  await assert.rejects(write(member, additional, 'denied before grant'), denied);

  ctx.plugin(WorkspaceRegistry, {});
  ctx.plugin(TypertGatewayService, { websocketCompression: 'none' });
  await mountProjectAccess(plugin, ctx, { additional, member, other });
  const registry = await mounted(ctx, 'workspaceRegistry');
  const gateway = await mounted(ctx, 'typertGateway');
  const peer = { principal: { kind: 'owner' }, signal: new AbortController().signal };
  const remote = (method, args, caller = peer) => gateway.invoke({ namespace: 'sessionMenu', method, peer: caller, args });
  const workspace = await registry.create(primary, 'Custom title');
  await workspace.attachSession(member.id);
  const { ok, ticket, path } = await remote('pickProjectDirectory', { workspaceId: workspace.id });
  assert.equal(ok, true);
  assert.equal(path, additional);
  await assert.rejects(write(member, additional, 'denied while folder is still a draft'), denied);
  const edit = { name: workspace.title, primary, paths: [additional], baselinePaths: [], tickets: [ticket], remove: false };
  const stolen = await remote('saveProjectEdit', { workspaceId: workspace.id, edit }, { ...peer });
  assert.equal(stolen.code, 'path-not-authorized');
  const granted = await remote('saveProjectEdit', { workspaceId: workspace.id, edit });
  assert.equal(granted.ok, true, granted.error);
  assert.deepEqual(granted.paths, [additional]);
  await write(member, additional, 'native grant works');
  assert.equal(await readFile(join(additional, 'proof.txt'), 'utf8'), 'native grant works');
  await assert.rejects(write(other, additional, 'other session stays isolated'), denied);
  await assert.rejects(write(member, outsider, 'unselected folder stays isolated'), denied);
  await assert.rejects(write(member, additional, 'read-only still applies', 'read-only'), denied);

  const save = (workspaceId, edit) => remote('saveProjectEdit', { workspaceId, edit });
  const revoked = await save(workspace.id, { ...edit, paths: [], baselinePaths: [additional], tickets: [] });
  assert.equal(revoked.ok, true, revoked.error);
  assert.deepEqual(revoked.paths, []);
  await assert.rejects(write(member, additional, 'denied after revoke'), denied);

  const occupied = await registry.create(additional, 'Occupied');
  const destination = await remote('pickProjectDirectory', { workspaceId: workspace.id });
  const switchEdit = {
    ...edit, primary: additional, paths: [primary], tickets: [destination.ticket],
  };
  assert.equal((await save(workspace.id, switchEdit)).code, 'conflict');
  assert.equal((await save(workspace.id, { ...edit, name: occupied.title, paths: [], tickets: [] })).code, 'conflict');
  assert.equal(await registry.delete(occupied.id), true);
  const switched = await save(workspace.id, switchEdit);
  assert.equal(switched.ok, true, switched.error);
  const replacement = registry.get(switched.workspaceId);
  assert.deepEqual(registry.list().map(project => [project.path, project.title]), [[additional, 'Custom title']]);
  assert.deepEqual(replacement.sessionIds, []);
  assert.equal(await readFile(join(primary, 'proof.txt'), 'utf8'), 'primary remains writable');
  const removed = await save(replacement.id, { ...edit, baselinePaths: [primary], remove: true });
  assert.equal(removed.ok, true, removed.error);
  assert.deepEqual(registry.list(), []);
  assert.equal(await readFile(join(additional, 'proof.txt'), 'utf8'), 'native grant works');
});
