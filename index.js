/**
 * Host half: the `sessionMenuStatus` session projection, permanent session deletion (DSH only ships archive,
 * there is no delete API), and the developer application list for "Open with" (terminals / Xcode do not
 * register with Launch Services, and Windows has no folder-handler query at all, so the official list does
 * not carry them). The catalog, the probing and the launch command are platform-specific.
 */
import { execFile, spawn } from "node:child_process";
import { access, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { zstdCompressSync, zstdDecompressSync, constants as zstdConstants } from "node:zlib";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";

/** Protocol key of the remote method markers; the `@Remote` decorator also just writes the same descriptor onto the service prototype, so the handwritten equivalent marker needs no decorator syntax. */
const REMOTE_METHODS_KEY = "@deepseek-ai/dsh-typert-protocol/remote-methods";

/** How many sessions one batch delete handles at most: the cap only guards against an accidentally huge list, it does not limit normal use. */
const BATCH_LIMIT = 500;

/** Cache lifetime of the developer application list: installing a new editor should not require an app restart, but the disk should not be probed on every menu open either. */
const APPLICATION_CACHE_MS = 10 * 60 * 1000;

/** How many `-2`, `-3`, … suffixes a colliding export name may try before the write gives up instead of probing forever. */
const EXPORT_NAME_ATTEMPTS = 1000;

/**
 * Lifetime of the cached session corpus: one deletion burst (up to `BATCH_LIMIT` sessions) reuses a single
 * read of the whole corpus instead of one read per session, while a later menu action still sees fresh data.
 */
const SESSION_LIST_CACHE_MS = 5 * 1000;

/** Corpus size above which nothing is cached: holding a huge list in memory costs more than re-reading it. */
const SESSION_LIST_CACHE_LIMIT = 1000;

/**
 * The developer application list for "Open with" on macOS (defaults); the order is the menu order:
 * editors / IDEs → AI assistants → terminals.
 *
 * The official `workspacePathApplications` does not list terminals, Xcode and the like, which are not
 * registered; this list can be overridden wholesale by `config.applications` (see `cordis.patch.yml`), and
 * falls back to these defaults when the config is unusable.
 */
const DARWIN_DEVELOPER_APPS = [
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
  /*
   * Claude and ChatGPT both declare `public.folder`, but they are not on the system list path (their names do
   * not match the client-side filter regex), so they are probed explicitly here to place them between the
   * IDEs and the terminals.
   */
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
 * The developer application list for "Open with" on Windows (defaults): file manager → editors / IDEs →
 * AI assistants → terminals.
 *
 * Paths are environment-variable templates expanded by `expandWindowsPath()` when the catalog is probed;
 * a missing variable simply fails the existence check. The file manager, PowerShell and cmd entries exist
 * on essentially every Windows install, so the submenu cannot collapse to "disabled" again just because no
 * third-party editor is installed. `config.applications` still replaces the whole list on either platform.
 */
const WINDOWS_DEVELOPER_APPS = [
  ["fileManager", ["%SYSTEMROOT%\\explorer.exe"]],
  ["editor", ["%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe", "%PROGRAMFILES%\\Microsoft VS Code\\Code.exe"]],
  ["editor", ["%LOCALAPPDATA%\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe"]],
  ["editor", ["%LOCALAPPDATA%\\Programs\\Cursor\\Cursor.exe"]],
  ["editor", ["%LOCALAPPDATA%\\Programs\\Windsurf\\Windsurf.exe"]],
  ["editor", ["%LOCALAPPDATA%\\Programs\\Zed\\Zed.exe"]],
  ["editor", ["%LOCALAPPDATA%\\Programs\\Trae\\Trae.exe", "%LOCALAPPDATA%\\Programs\\Trae CN\\Trae CN.exe"]],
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
 * The built-in catalog for one platform: Windows has its own list, every other platform keeps the
 * macOS list (the behaviour before Windows support; on Linux that list simply probes nothing).
 * @param platform - `process.platform` value.
 * @returns the default `[kind, paths[]]` list.
 */
function defaultDeveloperApps(platform = process.platform) {
  return platform === "win32" ? WINDOWS_DEVELOPER_APPS : DARWIN_DEVELOPER_APPS;
}

/**
 * Expand `%NAME%` environment placeholders in a Windows path template. Missing variables are left
 * untouched, so the existence check fails instead of probing a made-up path.
 * @param value - candidate path template.
 * @param env - environment table.
 * @returns the expanded path.
 */
function expandWindowsPath(value, env = process.env) {
  return String(value).replace(/%([^%]+)%/g, (match, name) => {
    const key = Object.keys(env).find((candidate) => candidate.toUpperCase() === name.toUpperCase());
    return key === void 0 ? match : String(env[key]);
  });
}

/** Display name of a Windows executable: file name without the `.exe` suffix. */
function windowsAppName(filePath) {
  return basename(filePath).replace(/\.exe$/i, "");
}

/** Display name used when the system cannot supply one. */
function fallbackAppName(filePath, platform = process.platform) {
  return platform === "win32" ? windowsAppName(filePath) : basename(filePath, ".app");
}

/**
 * Normalize the application list from plugin config into `[kind, paths[]]`: the config comes from the cordis
 * patch layer and is untrusted input, so entries with the wrong shape are dropped; when the whole thing is
 * unusable it returns undefined so the caller falls back to the default list (better a default than an
 * entirely empty "Open with" because of one misspelled field).
 *
 * @param value - the value of `config.applications`.
 * @returns the normalized list, or undefined.
 */
function normalizeApplications(value) {
  if (!Array.isArray(value)) return void 0;
  const normalized = [];
  for (const entry of value) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) continue;
    const kind = typeof entry.kind === "string" && entry.kind !== "" ? entry.kind : "editor";
    const candidates = Array.isArray(entry.paths) ? entry.paths : [];
    const paths = candidates.filter((path) => typeof path === "string" && path.trim() !== "");
    if (paths.length === 0) continue;
    normalized.push([kind, paths]);
  }
  return normalized.length === 0 ? void 0 : normalized;
}

/** Ask the system for display names and icons of applications in one batch (32×32 PNG data URL); only the system knows the localized names, so an unreadable result returns an empty table and the client falls back to its own glyphs. */
const DESCRIBE_SCRIPT = `ObjC.import('AppKit');
function run(argv) {
  var workspace = $.NSWorkspace.sharedWorkspace;
  var manager = $.NSFileManager.defaultManager;
  var out = [];
  for (var i = 0; i < argv.length; i++) {
    var path = argv[i];
    var name = ObjC.unwrap(manager.displayNameAtPath(path));
    var image = null;
    try {
      var icon = workspace.iconForFile(path);
      var thumbnail = $.NSImage.alloc.initWithSize($.NSMakeSize(32, 32));
      thumbnail.lockFocus;
      icon.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, 32, 32), $.NSZeroRect, $.NSCompositingOperationSourceOver, 1);
      thumbnail.unlockFocus;
      var bitmap = $.NSBitmapImageRep.imageRepWithData(thumbnail.TIFFRepresentation);
      var png = bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));
      image = png.isNil() ? null : 'data:image/png;base64,' + ObjC.unwrap(png.base64EncodedStringWithOptions(0));
    } catch (error) {
      image = null;
    }
    out.push({ path: path, name: name, icon: image });
  }
  return JSON.stringify(out);
}`;

/**
 * Whether the path exists.
 * @param path - absolute path.
 * @returns whether it exists.
 */
async function pathExists(path) {
  try {
    await access(path);
    return true;
  } catch (_error) {
    return false;
  }
}

/**
 * Probe which developer applications are installed on this machine.
 *
 * macOS looks in `/Applications` and `~/Applications`; Windows expands the `%VAR%` templates and checks the
 * absolute executable path. The whole probe is read-only and never spawns an application.
 *
 * @param applications - the `[kind, paths[]]` list; the order is the menu order.
 * @param internals - platform/environment seam for tests.
 * @returns `[{ id, name, kind }]`, where `id` is the absolute application path.
 */
async function probeDeveloperApps(applications, internals = {}) {
  const platform = internals.platform ?? process.platform;
  const env = internals.env ?? process.env;
  const found = [];
  if (platform === "win32") {
    for (const [kind, candidates] of applications) {
      for (const candidate of candidates) {
        const located = expandWindowsPath(candidate, env);
        if (await pathExists(located)) {
          found.push({ id: located, name: windowsAppName(located), kind });
          break;
        }
      }
    }
    return found;
  }
  const home = join(homedir(), "Applications");
  for (const [kind, candidates] of applications) {
    for (const candidate of candidates) {
      const located = (await pathExists(candidate)) ? candidate : join(home, basename(candidate));
      if (await pathExists(located)) {
        found.push({ id: located, name: basename(located, ".app"), kind });
        break;
      }
    }
  }
  return found;
}

/**
 * Ask the system for display names and icons in one batch (platform-specific backend).
 * @param paths - array of absolute application paths.
 * @param internals - platform seam for tests.
 * @returns `[{ path, name, icon }]`; an empty array on failure.
 */
function describeApplications(paths, internals = {}) {
  if (paths.length === 0) return Promise.resolve([]);
  const platform = internals.platform ?? process.platform;
  return platform === "win32" ? describeWindowsApplications(paths) : describeMacApplications(paths);
}

/**
 * macOS: one osascript JXA batch (display name + NSWorkspace icon).
 * @param paths - array of .app paths.
 * @returns `[{ path, name, icon }]`; an empty array on failure.
 */
function describeMacApplications(paths) {
  return new Promise((done) => {
    execFile(
      "/usr/bin/osascript",
      ["-l", "JavaScript", "-e", DESCRIBE_SCRIPT, ...paths],
      { timeout: 8000, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        if (error !== null) return done([]);
        try {
          const parsed = JSON.parse(String(stdout).trim());
          if (!Array.isArray(parsed)) return done([]);
          return done(parsed.filter((entry) => typeof entry?.path === "string"));
        } catch (_error) {
          return done([]);
        }
      }
    );
  });
}

/**
 * Windows: one PowerShell batch that extracts each executable's associated icon as a 32×32 PNG data URL.
 * PowerShell is the same dependency the kernel itself uses for Windows shell work; when it is missing or
 * blocked the catalog still loads, only without icons (the client already falls back to its own glyph).
 *
 * @param paths - array of absolute executable paths.
 * @returns `[{ path, name, icon }]`; an empty array on failure.
 */
function describeWindowsApplications(paths) {
  const payload = Buffer.from(JSON.stringify(paths), "utf8").toString("base64");
  const script = `$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Drawing
$paths = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payload}')) | ConvertFrom-Json
$out = @()
foreach ($p in $paths) {
  $entry = [ordered]@{ path = $p; name = [IO.Path]::GetFileNameWithoutExtension($p); icon = '' }
  try {
    $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($p)
    if ($null -ne $icon) {
      $bitmap = $icon.ToBitmap()
      $stream = New-Object System.IO.MemoryStream
      $bitmap.Save($stream, [System.Drawing.Imaging.ImageFormat]::Png)
      $entry.icon = 'data:image/png;base64,' + [Convert]::ToBase64String($stream.ToArray())
      $stream.Dispose(); $bitmap.Dispose(); $icon.Dispose()
    }
  } catch { }
  $out += [pscustomobject]$entry
}
ConvertTo-Json -InputObject @($out) -Depth 4 -Compress`;
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const root = process.env.SYSTEMROOT ?? process.env.WINDIR ?? "";
  const executables = [];
  if (root !== "") executables.push(join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"));
  executables.push("powershell.exe", "pwsh.exe");
  const attempt = (index) => new Promise((done) => {
    if (index >= executables.length) return done([]);
    execFile(
      executables[index],
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
      { timeout: 15 * 1000, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        if (error !== null) return void attempt(index + 1).then(done);
        try {
          const parsed = JSON.parse(String(stdout).trim());
          const list = Array.isArray(parsed) ? parsed : [parsed];
          return done(list.filter((entry) => typeof entry?.path === "string"));
        } catch (_error) {
          return void attempt(index + 1).then(done);
        }
      }
    );
  });
  return attempt(0);
}

/**
 * Open a directory with the given application.
 *
 * macOS goes through `open -a` on purpose (without validating the Launch Services registry, so terminals and
 * Xcode are accepted). Windows spawns the catalog executable directly, because a `\` path is not a registered
 * shell handler and the official opener would reject it.
 *
 * @param application - absolute application path (or macOS application name).
 * @param target - an already verified absolute directory.
 * @param kind - catalog kind that selects the Windows launch strategy.
 * @param internals - platform seam for tests.
 * @returns an empty string on success, otherwise the error text shown to the client.
 */
function openWithApplication(application, target, kind = "editor", internals = {}) {
  const platform = internals.platform ?? process.platform;
  if (platform === "win32") return openWindowsApplication(application, target, kind);
  return new Promise((done) => {
    execFile("/usr/bin/open", ["-a", application, target], { timeout: 8000 }, (error, _stdout, stderr) => {
      if (error === null) return done("");
      const message = String(stderr ?? "").trim() || String(error?.message ?? error);
      return done(message);
    });
  });
}

/**
 * The argv one Windows catalog entry needs to open a directory.
 *
 * Editors / IDEs take the directory as their only argument. Explorer opens it. Terminals need their own
 * **visible console** — a detached console process from a GUI host has no console to show — so console
 * shells are launched through `cmd /c start`, which hands them a fresh console with the target as cwd;
 * Windows Terminal and the other terminal emulators that accept a working-directory flag get it directly.
 *
 * @param application - absolute executable path from the catalog.
 * @param kind - catalog kind (`fileManager` / `terminal` / `editor` / `ai` / …).
 * @param target - verified absolute directory.
 * @returns `{ command, args, cwd }`.
 */
function windowsApplicationInvocation(application, kind, target) {
  const executable = basename(application).toLowerCase();
  if (kind === "fileManager" || executable === "explorer.exe") {
    return { command: application, args: [target], cwd: target };
  }
  if (kind === "terminal") {
    if (executable === "wt.exe") return { command: application, args: ["-d", target], cwd: target };
    if (executable.startsWith("wezterm")) return { command: application, args: ["start", "--cwd", target], cwd: target };
    if (executable === "alacritty.exe") return { command: application, args: ["--working-directory", target], cwd: target };
    const shellArguments = executable === "cmd.exe" || executable === "bash.exe" || executable === "git-bash.exe" ? [] : ["-NoExit"];
    return {
      command: process.env.COMSPEC || "cmd.exe",
      args: ["/c", "start", "", application, ...shellArguments],
      cwd: target
    };
  }
  return { command: application, args: [target], cwd: target };
}

/**
 * Start one Windows application detached from the host: the GUI window belongs to the user's desktop,
 * not to the DSH process, and the host must not wait for it.
 * @param application - absolute executable path from the catalog.
 * @param target - verified absolute directory.
 * @param kind - catalog kind.
 * @returns an empty string once the process was created, otherwise the error text.
 */
function openWindowsApplication(application, target, kind) {
  const invocation = windowsApplicationInvocation(application, kind, target);
  return new Promise((done) => {
    let settled = false;
    const finish = (failure) => {
      if (settled) return;
      settled = true;
      done(failure);
    };
    let child;
    try {
      child = spawn(invocation.command, invocation.args, {
        cwd: invocation.cwd,
        detached: true,
        stdio: "ignore",
        windowsHide: false
      });
    } catch (error) {
      return finish(String(error?.message ?? error));
    }
    child.once("error", (error) => finish(String(error?.message ?? error)));
    child.once("spawn", () => {
      child.unref();
      finish("");
    });
  });
}

/**
 * Reduce an untrusted client-supplied name to a plain file name, or undefined when it is not one.
 *
 * The client half is the only caller and it is not trusted with a path: a directory part (`/`, `\`), a
 * traversal (`..`), a hidden name (leading dot), a NUL byte and an empty name are all rejected here, and
 * the caller re-checks the resolved target afterwards.
 *
 * @param value - the `fileName` argument sent by the client.
 * @returns the trimmed plain file name, or undefined when it must be rejected.
 */
function sanitizeExportName(value) {
  if (typeof value !== "string") return void 0;
  const name = value.trim();
  if (name === "" || name === "." || name === "..") return void 0;
  if (name.startsWith(".")) return void 0;
  if (/[/\\\u0000]/.test(name)) return void 0;
  /* `basename` is the same check the delete flow uses: the result must be the input, byte for byte. */
  if (basename(name) !== name) return void 0;
  return name;
}

/**
 * Whether a path exists and is a directory; never throws, so a missing or unreadable path is just `false`.
 *
 * The export target directory is picked by the user in the client half (`directoryPicker`) — or defaults to the
 * host's own `~/Downloads` when the client sends an empty string — so it is untrusted input like any other
 * remote argument: the host re-checks it instead of trusting the picked path.
 *
 * @param path - the absolute candidate path.
 * @returns whether the path is an existing directory.
 */
async function isDirectory(path) {
  try {
    return (await stat(path)).isDirectory();
  } catch (_error) {
    return false;
  }
}

/**
 * Whether a resolved target is strictly inside a directory; `..` in the relative part means it escaped.
 * @param directory - the directory that must contain the target.
 * @param target - the resolved absolute candidate path.
 * @returns whether the target is inside the directory.
 */
function isInsideDirectory(directory, target) {
  const relativePath = relative(directory, target);
  return relativePath !== "" && !relativePath.startsWith("..") && !isAbsolute(relativePath);
}

/**
 * Reveal a path in the platform file manager (`open -R` selects the file itself on macOS).
 * @param target - an already verified absolute path.
 * @returns an empty string on success, otherwise the error text shown to the client.
 */
function revealInFileManager(target, internals = {}) {
  const platform = internals.platform ?? process.platform;
  if (platform === "win32") {
    /* Explorer parses the target after `/select,` itself, so a comma or equals sign inside the path
       would split it; percent-encode those two and keep every other character literal. Explorer also
       hands the request to the already running desktop process and exits 1 even on success. */
    const encoded = target.replaceAll(",", "%2C").replaceAll("=", "%3D");
    return runCommand("explorer.exe", [`/select,${encoded}`], 1);
  }
  const [command, args] =
    platform === "darwin"
      ? ["/usr/bin/open", ["-R", target]]
      : ["/usr/bin/xdg-open", [dirname(target)]];
  return runCommand(command, args);
}

/**
 * Run one short native command.
 * @param command - executable.
 * @param args - argv (never a shell string).
 * @param acceptedExitCode - a non-zero exit code that still counts as success.
 * @returns an empty string on success, otherwise the error text.
 */
function runCommand(command, args, acceptedExitCode) {
  return new Promise((done) => {
    execFile(command, args, { timeout: 8000 }, (error, _stdout, stderr) => {
      if (error === null) return done("");
      if (acceptedExitCode !== void 0 && error.code === acceptedExitCode) return done("");
      return done(String(stderr ?? "").trim() || String(error?.message ?? error));
    });
  });
}

/** The projection state for "this turn had no error". */
function idleStatus() {
  return { phase: "idle", message: "" };
}

/** Projection state schema: session-projection only uses `parse()` to validate cached and wire values, so no schema library is needed. */
const statusSchema = {
  parse(value) {
    if (value === null || typeof value !== "object") return idleStatus();
    return {
      phase: typeof value.phase === "string" && value.phase !== "" ? value.phase : "idle",
      message: typeof value.message === "string" ? value.message : ""
    };
  }
};

/**
 * Session menu status projection: `turn/start` resets it, `turn/end` records the outcome; the red dot lights
 * up only for `phase === "error"`, while `blocked` / `max-tokens` / `aborted` / `interrupted` / `forked` are
 * not errors (see DESIGN.md §4.4).
 */
const sessionMenuStatusProjection = {
  key: "sessionMenuStatus",
  stateVersion: 1,
  stateSchema: statusSchema,
  init: () => idleStatus(),
  apply(state, event) {
    if (event === null || typeof event !== "object") return state;
    if (event.type === "turn/start") return idleStatus();
    if (event.type !== "turn/end") return state;
    const reason = event.data?.reason;
    if (reason === null || typeof reason !== "object") return state;
    return {
      phase: typeof reason.kind === "string" && reason.kind !== "" ? reason.kind : "aborted",
      message: typeof reason.error?.message === "string" ? reason.error.message : ""
    };
  },
  wire: { viewSchema: statusSchema, view: (state) => state }
};

/**
 * Mark a prototype method as remote (equivalent to `@Remote("deleteSession")`, but without decorator syntax).
 * @param prototype - the service prototype.
 * @param method - the name of the method to expose.
 */
function markRemoteMethod(prototype, method) {
  const current = prototype[REMOTE_METHODS_KEY];
  const methods = current !== null && typeof current === "object" && Array.isArray(current.methods) ? current.methods : [];
  Object.defineProperty(prototype, REMOTE_METHODS_KEY, {
    configurable: true,
    value: Object.freeze({
      version: 1,
      methods: Object.freeze([
        ...methods.filter((entry) => entry?.method !== method),
        Object.freeze({ method, invocation: Object.freeze({ kind: "direct" }) })
      ])
    })
  });
}

/** zstd frame magic number, little endian, as written by the persistence backends. */
const ZSTD_MAGIC = 0xfd2fb528;

/** Names a session log may have inside its directory (the compressed one is the default). */
const SESSION_LOG_NAMES = ["session.v4.jsonl.zstd", "session.v4.jsonl"];

/**
 * Node only ships the zstd bindings on recent runtimes; relinking refuses cleanly instead of crashing when
 * they are missing, so an older host keeps working.
 */
const HAS_ZSTD = typeof zstdDecompressSync === "function" && typeof zstdCompressSync === "function";

/**
 * The end offset of the zstd frame that starts at `start`, computed from the frame header and the block
 * table (the same structure the jsonl reader walks). A session log is a concatenation of frames, so this is
 * what lets the header frame be replaced while every later byte stays untouched.
 *
 * @param buffer - file contents.
 * @param start - offset of the frame magic.
 * @returns the offset just past the frame, or -1 when the bytes are not one complete frame.
 */
function zstdFrameEnd(buffer, start = 0) {
  if (buffer.length - start < 9 || buffer.readUInt32LE(start) !== ZSTD_MAGIC) return -1;
  let cursor = start + 4;
  const descriptor = buffer[cursor];
  cursor += 1;
  const contentSizeFlag = descriptor >> 6;
  const singleSegment = (descriptor >> 5) & 1;
  const hasChecksum = (descriptor >> 2) & 1;
  const dictionaryFlag = descriptor & 3;
  /* Window descriptor (single-segment frames fold it into the content size), dictionary id, then the optional frame content size. */
  if (singleSegment === 0) cursor += 1;
  cursor += [0, 1, 2, 4][dictionaryFlag];
  cursor += contentSizeFlag === 0 ? (singleSegment === 1 ? 1 : 0) : [0, 2, 4, 8][contentSizeFlag];
  if (cursor > buffer.length) return -1;
  for (;;) {
    if (cursor + 3 > buffer.length) return -1;
    const header = buffer[cursor] | (buffer[cursor + 1] << 8) | (buffer[cursor + 2] << 16);
    cursor += 3;
    const last = header & 1;
    const type = (header >> 1) & 3;
    const size = header >>> 3;
    /* An RLE block stores its repeated byte once no matter how large the decoded block is. */
    cursor += type === 1 ? 1 : size;
    if (cursor > buffer.length) return -1;
    if (last === 1) break;
  }
  if (hasChecksum === 1) cursor += 4;
  return cursor <= buffer.length ? cursor : -1;
}

/**
 * Serialize the same header with a different cwd.
 *
 * @param text - the original header line (JSON, possibly with its trailing newline).
 * @param cwd - the new working directory.
 * @returns the replacement line, newline included.
 */
function headerLineWithCwd(text, cwd) {
  const parsed = JSON.parse(text);
  parsed.cwd = cwd;
  return `${JSON.stringify(parsed)}${text.endsWith("\n") ? "\n" : ""}`;
}

/**
 * Host service for permanent session deletion; the service key is also the wire namespace (client side
 * `ctx.remote.sessionMenu.*`).
 *
 * **Every failure carries a translatable `code`** (`session-id-required` / `session-ids-required` /
 * `batch-failed` / `path-unverified` / `application-required` / `open-failed` / `export-path-invalid` /
 * `export-name-invalid` / `export-write-failed` / `reveal-failed`); the English sentence in
 * `error` is only a fallback, and a successful return value has no `code`.
 */
class SessionMenuService extends TypertRemoteService {
  /** Declare only the services that are actually used; cordis waits for them when they are missing. */
  static inject = ["sessions", "sessionPersistence", "sessionQuery", "workspaceRegistry", "sessionProjections"];

  constructor(ctx, config) {
    super(ctx, "sessionMenu");
    /** The application list used by "Open with" (`[kind, paths[]]`); falls back to the built-in defaults when the config omits it or is malformed. */
    this.developerApps = normalizeApplications(config?.applications) ?? defaultDeveloperApps();
  }

  /**
   * The platform the host runs on (remote entry): the client uses it to decide what "Reveal in Finder" is
   * called — the open action runs on the **host** machine, which may differ from the browser machine when the
   * Web UI is accessed remotely, so the host platform is what counts.
   *
   * @returns `process.platform`: `darwin` / `win32` / `linux` / …
   */
  hostPlatform() {
    return process.platform;
  }

  /**
   * Permanently delete one session (remote entry); this **also deletes its subagent sessions** (recursively):
   * sub-sessions sit next to their parent on disk, so deleting the parent directory does not touch them, and the
   * orphans left behind would surface as top-level rows on the client.
   *
   * @param sessionId - session id.
   * @returns `{ ok, removed, error }`; on failure there is an extra translatable `code` (see the class comment);
   *          `removed=false` means the session did not exist in the first place (idempotent).
   */
  async deleteSession(sessionId) {
    const id = typeof sessionId === "string" ? sessionId.trim() : "";
    if (id === "") return { ok: false, removed: false, code: "session-id-required", error: "session id is required" };
    const outcome = await this.removeSession(id);
    if (!outcome.ok || !outcome.removed) return outcome;
    const children = (await this.collectSubtree(id)).slice(1);
    /* `collectSubtree` primes the corpus cache; this deletion is not finished yet, so that read must not outlive it. */
    this.invalidateSessionRecords();
    if (children.length === 0) return outcome;
    const batch = await this.deleteSessions(children);
    /* The parent session is already gone, so the main goal is met; when a few child sessions survive, only the count is recorded and `ok` stays unchanged. */
    return batch.failed === 0 ? outcome : { ...outcome, failed: batch.failed };
  }

  /**
   * The session corpus, cached for the duration of one deletion burst.
   *
   * Bulk delete walks the corpus once per session (`coldHeader`) and once more for the subagent tree
   * (`collectSubtree`), so a 500-session batch would re-read the whole corpus hundreds of times. The cache is
   * bounded twice: by `SESSION_LIST_CACHE_MS` and by `SESSION_LIST_CACHE_LIMIT` (a corpus above the limit is
   * never retained), and it is dropped as soon as a session is really deleted.
   *
   * @returns the record list; an unreadable corpus still throws and the caller keeps its own fallback.
   */
  async listSessionRecords() {
    const cached = this.sessionRecords;
    if (cached !== void 0 && Date.now() - cached.at < SESSION_LIST_CACHE_MS) return cached.records;
    const records = await this.ctx.sessionQuery.listSessions();
    const list = Array.isArray(records) ? records : [];
    this.sessionRecords = list.length <= SESSION_LIST_CACHE_LIMIT ? { at: Date.now(), records: list } : void 0;
    return list;
  }

  /** Drop the cached corpus: the next reader must see what is actually on disk. */
  invalidateSessionRecords() {
    this.sessionRecords = void 0;
  }

  /**
   * Collect a session together with all of its subagent sessions (recursive, breadth first).
   *
   * The disk layout is `<root>/<project directory>/<session id>`, and a child session is a **sibling directory**
   * of its parent (the header points back via `parentSession`), so `rm -rf` on the parent directory never
   * touches them.
   *
   * @param id - root session id.
   * @returns the id list, whose first entry is always the input itself.
   */
  async collectSubtree(id) {
    const ids = [id];
    try {
      const records = await this.listSessionRecords();
      const childrenOf = new Map();
      for (const record of records ?? []) {
        const header = record?.header;
        if (typeof header?.id !== "string" || typeof header.parentSession !== "string") continue;
        const list = childrenOf.get(header.parentSession);
        if (list === void 0) childrenOf.set(header.parentSession, [header.id]);
        else list.push(header.id);
      }
      /* Expand and read at the same time, which handles multi-level delegation naturally (`delegationDepth` can be greater than 1). */
      for (let index = 0; index < ids.length; index += 1) {
        for (const child of childrenOf.get(ids[index]) ?? []) {
          if (!ids.includes(child)) ids.push(child);
        }
      }
    } catch (_error) {
      /* When the corpus cannot be read, delete only this session; better than deleting nothing at all. */
    }
    return ids;
  }

  /**
   * Permanently delete sessions in bulk (used by "Delete all archived sessions"); the same flow runs serially for
   * each one — detaching runtimes and deleting directories concurrently could collide with a flush of the same
   * session, and being slow does not matter. A single failure only counts towards `failed` and does not affect
   * the other sessions. The whole batch shares one corpus read (see `listSessionRecords`).
   *
   * @param sessionIds - array of session ids.
   * @returns `{ ok, deleted, failed, error }`; on failure there is an extra translatable `code`; a truthy `ok`
   *          means everything succeeded.
   */
  async deleteSessions(sessionIds) {
    if (!Array.isArray(sessionIds)) return { ok: false, deleted: 0, failed: 0, code: "session-ids-required", error: "session ids are required" };
    const ids = sessionIds
      .filter((value) => typeof value === "string" && value.trim() !== "")
      .map((value) => value.trim())
      .slice(0, BATCH_LIMIT);
    /* One corpus read serves the whole batch: drop anything cached before it, then keep the fresh one until the loop ends. */
    this.invalidateSessionRecords();
    let deleted = 0;
    let failed = 0;
    for (const id of ids) {
      try {
        const outcome = await this.removeSession(id, true);
        /* `removed=false` means this id was already gone (idempotent) and should not count towards "deleted". */
        if (!outcome.ok) failed += 1;
        else if (outcome.removed) deleted += 1;
      } catch (_error) {
        failed += 1;
      }
    }
    this.invalidateSessionRecords();
    if (failed > 0) return { ok: false, deleted, failed, code: "batch-failed", error: `${failed} session(s) could not be deleted` };
    return { ok: true, deleted, failed, error: "" };
  }

  /**
   * The developer application list for "Open with" (remote entry), complementary to the official
   * `workspacePathApplications`: the official one gives the applications registered as "can open a folder",
   * while this one gives common targets such as IDEs / terminals, which are usually not registered.
   *
   * @returns `[{ id, name, kind, icon }]`; `id` is the absolute application path (.app on macOS,
   *          .exe on Windows) and `icon` may be an empty string.
   */
  async workspaceApplications() {
    const cached = this.applicationCache;
    if (cached !== void 0 && Date.now() - cached.at < APPLICATION_CACHE_MS) return await cached.pending;
    const pending = this.describeDeveloperApps();
    this.applicationCache = { at: Date.now(), pending };
    /* A failed probe (the platform helper is blocked, say) should not be cached as an empty table for ten minutes. */
    pending.catch(() => {
      if (this.applicationCache?.pending === pending) this.applicationCache = void 0;
    });
    return await pending;
  }

  /**
   * Probe the developer applications on this machine and fill in display names and icons.
   * @returns `[{ id, name, kind, icon }]`.
   */
  async describeDeveloperApps() {
    const found = await probeDeveloperApps(this.developerApps);
    if (found.length === 0) return [];
    const described = await describeApplications(found.map((entry) => entry.id));
    const known = new Map(described.map((entry) => [entry.path, entry]));
    return found.map((entry) => ({
      id: entry.id,
      name: known.get(entry.id)?.name || entry.name || fallbackAppName(entry.id),
      kind: entry.kind,
      icon: known.get(entry.id)?.icon ?? ""
    }));
  }

  /**
   * Which catalog entry an application id belongs to (and therefore which launch strategy it needs).
   *
   * The client only sends back the id it got from `workspaceApplications`, but the service must not trust
   * that round trip: an unknown id falls back to `editor`, which is the only behaviour the macOS branch
   * has ever had (`open -a` decides by itself there). On Windows the kind selects between a plain
   * directory argument, Explorer, and a fresh console.
   *
   * @param application - application id from the client.
   * @returns the catalog kind, or `editor` for an unknown id.
   */
  applicationKind(application) {
    const wanted = String(application).toLowerCase();
    const platform = process.platform;
    for (const [kind, candidates] of this.developerApps) {
      for (const candidate of candidates) {
        const located = platform === "win32" ? expandWindowsPath(candidate) : candidate;
        if (located.toLowerCase() === wanted) return kind;
      }
    }
    return "editor";
  }

  /**
   * Open a directory with the given application (remote entry): the official `openWorkspacePath` validates
   * registration through Launch Services first, which turns away terminals and Xcode; this method goes straight
   * to the platform launcher instead (macOS `open -a`, Windows a direct spawn).
   *
   * @param path - the working directory of the session.
   * @param application - absolute application path or macOS application name.
   * @returns `{ ok, opened, error }`; on failure there is an extra translatable `code` (`open-failed` wraps the
   *          raw system text).
   */
  async openWorkspaceWith(path, application) {
    const target = await this.verifyWorkspacePath(path);
    if (target === void 0) return { ok: false, opened: false, code: "path-unverified", error: "path has no verified host path" };
    const app = typeof application === "string" ? application.trim() : "";
    if (app === "") return { ok: false, opened: false, code: "application-required", error: "application is required" };
    const failure = await openWithApplication(app, target, this.applicationKind(app));
    return failure === "" ? { ok: true, opened: true, error: "" } : { ok: false, opened: false, code: "open-failed", error: failure };
  }

  /**
   * The same path validation as the official one: it must map to a host path, and the round trip must be stable.
   * @param path - the path sent by the client.
   * @returns the normalized absolute path, or undefined.
   */
  async verifyWorkspacePath(path) {
    if (typeof path !== "string" || path.trim() === "") return void 0;
    const target = resolve(path.trim());
    const fs = this.ctx.get?.("fs");
    try {
      if (fs === void 0) {
        /* Without an fs service this degrades to "exists and is a directory"; the two are equivalent in the local desktop case. */
        const info = await stat(target);
        return info.isDirectory() ? target : void 0;
      }
      const mapped = fs.processPathFromHostPath(target);
      if (mapped === void 0) return void 0;
      const back = await fs.resolve(mapped);
      return fs.processPath(back) === target ? target : void 0;
    } catch (_error) {
      return void 0;
    }
  }

  /**
   * Write one exported file into a directory the user picked in the client half (remote entry).
   *
   * Deliberately dumb: it only writes the bytes it is given, so the client owns every format decision
   * (hand-rolled Markdown / HTML — the client half may not require a formatting library) and the destination
   * decision (the client asks the kernel's directory picker and passes the result through).
   *
   * @param directory - absolute path of an **existing** directory; the host re-validates it instead of trusting
   *                    the picked path, and never creates it (a missing directory is a client bug, not a write).
   *                    An empty string means "the user kept the default destination": the host then writes into
   *                    its own `~/Downloads`, which is the only directory this method creates when missing.
   * @param fileName - desired plain file name (no directory part; the client sends e.g. `session-abc.md`).
   * @param content - the whole file content, UTF-8.
   * @returns `{ ok: true, path }` with the absolute path actually written (a colliding name gets `-2`, `-3`, …
   *          before its extension, so an export never overwrites an earlier one), or `{ ok: false, code, error }`
   *          with a translatable `code` (`export-path-invalid` / `export-name-invalid` / `export-write-failed`).
   */
  async writeExportFile(directory, fileName, content) {
    /* The client sends an empty string when the user did not pick a directory, so the default destination is
       resolved here rather than in the client: the client half must not invent an absolute host path. */
    const chosen = directory === "" ? join(homedir(), "Downloads") : directory;
    if (directory === "") {
      try {
        await mkdir(chosen, { recursive: true });
      } catch (_error) {
        /* A default folder that cannot be created falls through to the guard below and is reported as such. */
      }
    }
    if (typeof chosen !== "string" || !isAbsolute(chosen) || !(await isDirectory(chosen))) {
      return { ok: false, code: "export-path-invalid", error: "directory must be an existing absolute directory path" };
    }
    const name = sanitizeExportName(fileName);
    if (name === void 0) {
      return { ok: false, code: "export-name-invalid", error: "file name must be a plain file name without a directory part" };
    }
    if (typeof content !== "string") {
      return { ok: false, code: "export-write-failed", error: "export content must be a string" };
    }
    /* Second gate after sanitizing: the resolved path must still sit inside the chosen directory. */
    if (!isInsideDirectory(chosen, resolve(chosen, name))) {
      return { ok: false, code: "export-name-invalid", error: `file name "${name}" does not resolve inside the chosen directory` };
    }
    const target = await this.freeExportPath(chosen, name);
    if (target === void 0) {
      return { ok: false, code: "export-write-failed", error: `no free file name for "${name}" in "${chosen}"` };
    }
    try {
      await writeFile(target, content, "utf8");
    } catch (error) {
      return { ok: false, code: "export-write-failed", error: String(error) };
    }
    return { ok: true, path: target };
  }

  /**
   * The first free path for a name inside the export directory.
   * @param directory - an already verified directory.
   * @param name - an already sanitized plain file name.
   * @returns the absolute path to write to, or undefined when every candidate is taken.
   */
  async freeExportPath(directory, name) {
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : "";
    for (let index = 1; index <= EXPORT_NAME_ATTEMPTS; index += 1) {
      const candidate = index === 1 ? name : `${stem}-${index}${extension}`;
      const target = resolve(directory, candidate);
      if (!isInsideDirectory(directory, target)) return void 0;
      if (!(await pathExists(target))) return target;
    }
    return void 0;
  }

  /**
   * Reveal a path in the platform file manager (remote entry); used by the export menu to show the file it
   * just wrote. Unlike `openWorkspaceWith` the target may be a **file**, so the check is "absolute and
   * existing", not "existing directory".
   *
   * @param path - absolute path of the exported file.
   * @returns `{ ok: true }`, or `{ ok: false, code, error }` with a translatable `code`
   *          (`path-unverified` / `reveal-failed`).
   */
  async revealPath(path) {
    const target = typeof path === "string" ? path.trim() : "";
    if (target === "" || !isAbsolute(target) || !(await pathExists(target))) {
      return { ok: false, code: "path-unverified", error: "path has no existing absolute host path" };
    }
    const failure = await revealInFileManager(target);
    return failure === "" ? { ok: true } : { ok: false, code: "reveal-failed", error: failure };
  }

  /**
   * The full flow for deleting one session: stop activity → detach the runtime → delete the on-disk log → clear
   * the workspace ledger → notify the client.
   *
   * The runtime is detached before the files are deleted, so no flush can write the directory back during the
   * deletion.
   *
   * @param id - session id.
   * @param deferInvalidate - keep the cached corpus alive for the rest of a batch (see `deleteSessions`); a
   *                          single delete drops it immediately.
   * @returns `{ ok, removed, error }`; on failure it carries a translatable `code` (`path-unverified` /
   *          `remove-failed`); `removed=false` means the session did not exist in the first place (idempotent).
   */
  async removeSession(id, deferInvalidate = false) {
    const live = this.ctx.sessions.get(id);
    const header = live?.header ?? (await this.coldHeader(id));
    if (header === void 0) {
      await this.forget(id);
      return { ok: true, removed: false, error: "" };
    }

    await this.stopActivity(id, live);
    this.detachLive(live);
    const removed = await this.removeTranscript(header);
    if (!removed.ok) {
      /* Report the failure honestly when it cannot be deleted: neither the ledger nor the runtime is touched, so the user can retry. */
      return { ok: false, removed: false, code: removed.code, error: removed.error };
    }
    if (deferInvalidate !== true) this.invalidateSessionRecords();
    await this.forget(id);
    try {
      this.ctx.emit("api-session/removed", id);
    } catch (_error) {
      /* A failed notification does not change the delete result: the client stops seeing the session at the next list refresh at the latest. */
    }
    return { ok: true, removed: true, error: "" };
  }

  /**
   * Read the header of a non-live session.
   * @param id - session id.
   * @returns the header, or undefined.
   */
  async coldHeader(id) {
    try {
      const records = await this.listSessionRecords();
      for (const record of records ?? []) {
        if (record?.header?.id === id) return record.header;
      }
    } catch (_error) {
      /* Unreadable means it does not exist */
    }
    return void 0;
  }

  /**
   * Stop a running turn before deleting: detaching a session mid-turn would leave a half-written log.
   * @param id - session id.
   * @param live - the live session (skipped when absent).
   */
  async stopActivity(id, live) {
    if (live === void 0) return;
    const running = this.ctx.get("agents")?.get(id)?.status === "running";
    if (!running) return;
    try {
      /* cancel may return a promise; neither failure mode (throwing synchronously / rejecting) should bubble up as an unhandled rejection. */
      void Promise.resolve(this.ctx.sessionController?.cancel({ sessionId: id })).catch(() => {});
    } catch (_error) {
      /* Continue even when the cancel request fails: the next step, detaching the runtime, also prevents further writes. */
    }
    for (let tick = 0; tick < 30; tick += 1) {
      if (this.ctx.get("agents")?.get(id)?.status !== "running") return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  /**
   * Detach the session from the runtime: the `session/disposed` emitted by `detachEntered` is turned into
   * `api-session/removed` by api-session-controller, and the client row disappears right away.
   * @param live - the live session.
   */
  detachLive(live) {
    if (live === void 0) return;
    try {
      const entry = this.ctx.sessions.liveEntryFor(live);
      this.ctx.sessions.detachEntered(entry);
    } catch (error) {
      this.ctx.logger?.warn?.(`dsh-session-menu: detach failed for "${live.header.id}": ${String(error)}`);
    }
  }

  /**
   * Delete the session log directory: prefer the persistence service's `locate()`, otherwise scan one level under
   * `<root>/<project directory>/<session id>`.
   *
   * @param header - the session header.
   */
  async removeTranscript(header) {
    let directory = this.transcriptDirectory(header);
    if (directory === void 0) directory = await this.scanTranscriptDirectory(header);
    /* The directory name must match the session id verbatim before anything may be deleted — this is the only guard against deleting the wrong directory. */
    if (directory === void 0 || basename(directory) !== header.id) {
      return { ok: false, code: "path-unverified", error: `no verified directory for session "${header.id}"` };
    }
    try {
      await rm(directory, { recursive: true, force: true });
    } catch (error) {
      return { ok: false, code: "remove-failed", error: String(error) };
    }
    /*
     * Re-check after deleting: the jsonl write handle is only closed at agent teardown, and its next append / flush
     * runs `mkdir -p` and recreates the directory — so re-check a few times and report an honest failure when it is
     * still there, rather than reporting a fake "permanently deleted".
     */
    for (let tick = 0; tick < 3; tick += 1) {
      if (!(await pathExists(directory))) return { ok: true, directory };
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return { ok: false, code: "remove-failed", error: `directory "${directory}" came back after removal` };
  }

  /**
   * Compute the session directory through the persistence service's locator.
   * @param header - the session header.
   * @returns the directory path, or undefined.
   */
  transcriptDirectory(header) {
    const persistence = this.ctx.sessionPersistence;
    if (persistence === void 0 || typeof persistence.locate !== "function") return void 0;
    try {
      const located = persistence.locate({ id: header.id, cwd: header.cwd });
      if (typeof located?.path === "string" && located.path !== "") return dirname(located.path);
    } catch (_error) {
      /* Fall back to the scan */
    }
    return void 0;
  }

  /**
   * Fallback locator: scan one level of project directories under the persistence root.
   * @param header - the session header.
   * @returns the directory path, or undefined.
   */
  async scanTranscriptDirectory(header) {
    const root = this.ctx.sessionPersistence?.root;
    if (typeof root !== "string" || root === "") return void 0;
    try {
      for (const entry of await readdir(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        if (basename(entry.name) !== entry.name) continue;
        const candidate = join(root, entry.name, header.id);
        const found = await stat(candidate).catch(() => void 0);
        if (found?.isDirectory() === true) return candidate;
      }
    } catch (_error) {
      /* Give up when the scan fails and let the caller deal with it */
    }
    return void 0;
  }

  /**
   * Clear leftovers from the workspace ledger (archived set / pinned set). Both calls are no-ops for an id that is
   * not in the set.
   * @param id - session id.
   */
  /**
   * Relink sessions that fell into "未分组" back into a project (remote entry).
   *
   * The kernel groups a session into a workspace by its **stored header cwd**, so a session whose folder was
   * renamed (or whose workspace registration was lost) can never be attached as long as that cwd differs
   * from the workspace path. This is the missing "move session into workspace": the header frame of the log is
   * rewritten to the target folder (the rest of the log stays byte-identical, and the previous cwd is kept in
   * a small backup file next to it), the registry header index is refreshed for exactly those sessions, and
   * each one is attached to the workspace that owns the target folder. A workspace is created for the folder
   * when there is none yet, which is what makes "point these conversations at that project" a single step.
   *
   * Sessions that are live, already accounted or unreadable are left alone and reported as skipped/failed.
   *
   * @param sessionIds - ids of the stranded sessions.
   * @param targetPath - existing directory the sessions should be moved to.
   * @returns `{ ok, linked, skipped, failed, details, error }`; on failure there is an extra translatable
   *          `code` (`session-ids-required` / `path-unverified` / `workspace-unavailable` /
   *          `workspace-create-failed` / `relink-failed`).
   */
  async relinkSessions(sessionIds, targetPath) {
    if (!Array.isArray(sessionIds)) return { ok: false, linked: 0, skipped: 0, failed: 0, details: [], code: "session-ids-required", error: "session ids are required" };
    const ids = [...new Set(sessionIds.filter((value) => typeof value === "string" && value.trim() !== "").map((value) => value.trim()))].slice(0, BATCH_LIMIT);
    if (ids.length === 0) return { ok: false, linked: 0, skipped: 0, failed: 0, details: [], code: "session-ids-required", error: "session ids are required" };
    const target = await this.verifyWorkspacePath(targetPath);
    if (target === void 0) return { ok: false, linked: 0, skipped: 0, failed: 0, details: [], code: "path-unverified", error: "the target folder is not an existing directory" };
    const registry = this.ctx.workspaceRegistry;
    if (registry === void 0 || typeof registry.create !== "function" || typeof registry.indexHeaders !== "function") {
      return { ok: false, linked: 0, skipped: 0, failed: 0, details: [], code: "workspace-unavailable", error: "the workspace registry cannot relink sessions on this host" };
    }
    let entity;
    try {
      entity = await registry.create(target);
    } catch (error) {
      return { ok: false, linked: 0, skipped: 0, failed: 0, details: [], code: "workspace-create-failed", error: String(error?.message ?? error) };
    }
    if (entity === void 0 || typeof entity.attachSession !== "function") {
      return { ok: false, linked: 0, skipped: 0, failed: 0, details: [], code: "workspace-unavailable", error: "the workspace registry cannot attach sessions on this host" };
    }
    /*
     * The registry stores the canonical path (`realpath`), and `attachSession` compares the session header's
     * cwd against exactly that. Rewrite to the canonical form too, otherwise a folder reached through a symlink
     * would pass the existence check but fail every attach.
     */
    const destination = typeof entity.path === "string" && entity.path !== "" ? entity.path : target;
    let accounted = new Set();
    try {
      for (const workspace of registry.list()) for (const id of workspace.record?.sessionIds ?? []) accounted.add(id);
    } catch (_error) {
      /* An unreadable ledger only costs an idempotent attach; every attach is harmless when the id is already there. */
      accounted = new Set();
    }
    const pending = [];
    const details = [];
    let skipped = 0;
    for (const id of ids) {
      if (accounted.has(id)) {
        skipped += 1;
        continue;
      }
      if (this.ctx.sessions.get(id) !== void 0) {
        /* A live session owns an open handle; rewriting its log under that handle would be lost at the next flush. */
        details.push({ sessionId: id, reason: "running" });
        skipped += 1;
        continue;
      }
      let header;
      try {
        header = await this.coldHeader(id);
      } catch (_error) {
        header = void 0;
      }
      if (header === void 0 || typeof header.cwd !== "string" || header.cwd === "") {
        details.push({ sessionId: id, reason: "unreadable" });
        continue;
      }
      const nextHeader = { ...header, cwd: destination };
      if (header.cwd === destination) {
        pending.push({ id, header: nextHeader });
        continue;
      }
      const file = await this.transcriptFile(header);
      if (file === void 0) {
        details.push({ sessionId: id, reason: "unverified-path" });
        continue;
      }
      try {
        await this.relinkTranscript(file, header, destination);
        pending.push({ id, header: nextHeader });
      } catch (error) {
        details.push({ sessionId: id, reason: "rewrite-failed", message: String(error?.message ?? error) });
      }
    }
    let linked = 0;
    if (pending.length > 0) {
      try {
        /* Only these headers changed, so refreshing exactly them keeps every other mapping (live sessions included) intact. */
        await registry.indexHeaders(pending.map((entry) => entry.header));
      } catch (error) {
        return { ok: false, linked: 0, skipped, failed: details.length + pending.length, details, code: "relink-failed", error: `the header index could not be refreshed: ${String(error?.message ?? error)}` };
      }
      for (const entry of pending) {
        try {
          await entity.attachSession(entry.id);
          linked += 1;
        } catch (error) {
          details.push({ sessionId: entry.id, reason: "attach-failed", message: String(error?.message ?? error) });
        }
      }
    }
    const failed = details.filter((entry) => entry.reason !== "running").length;
    if (linked === 0 && failed > 0) {
      return { ok: false, linked, skipped, failed, details: details.slice(0, 8), code: "relink-failed", error: `${failed} session(s) could not be relinked` };
    }
    return { ok: failed === 0, linked, skipped, failed, details: details.slice(0, 8), error: failed > 0 ? `${failed} session(s) could not be relinked` : "" };
  }

  /**
   * The log file of a cold session, verified to sit in a directory named after the session id.
   *
   * @param header - session header.
   * @returns the absolute file path, or undefined.
   */
  async transcriptFile(header) {
    let directory = this.transcriptDirectory(header);
    if (directory === void 0) directory = await this.scanTranscriptDirectory(header);
    if (directory === void 0 || basename(directory) !== header.id) return void 0;
    for (const name of SESSION_LOG_NAMES) {
      const candidate = join(directory, name);
      try {
        await access(candidate);
        return candidate;
      } catch (_error) {
        /* Try the next layout name. */
      }
    }
    return void 0;
  }

  /**
   * Rewrite the header frame of one session log so that it carries a new cwd.
   *
   * The header is the first frame / first line, so everything after it is copied verbatim: a rewritten log
   * stays a valid session log with the same events. The previous cwd goes into a tiny backup file next to the
   * log, which is what makes this reversible without keeping a multi-megabyte copy.
   *
   * @param file - the session log path.
   * @param header - the header before the change.
   * @param cwd - the new working directory.
   */
  /**
   * Move one session log to the storage folder that its new cwd names, then rewrite its header.
   *
   * The persistence layer derives the project folder from the header cwd, so a header rewritten inside the
   * old folder leaves a log whose location denies its own content: the next boot rejects it as a corrupt
   * session log and the workspace registry refuses to start. Both halves therefore have to happen together.
   *
   * @param file - the current log file.
   * @param header - the stored header.
   * @param cwd - the target folder.
   * @returns the log path after the move.
   */
  async relinkTranscript(file, header, cwd) {
    const sourceDir = dirname(file);
    let targetPath;
    try {
      const located = this.ctx.sessionPersistence?.locate?.({ id: header.id, cwd });
      if (typeof located?.path === "string" && located.path !== "") targetPath = located.path;
    } catch (_error) {
      targetPath = void 0;
    }
    if (targetPath === void 0) {
      /* Without a locator the header rewrite still works; the caller reports the session as unverified. */
      await this.rewriteSessionHeader(file, header, cwd);
      return file;
    }
    const destinationDir = dirname(targetPath);
    if (destinationDir === sourceDir) {
      await this.rewriteSessionHeader(file, header, cwd);
      return file;
    }
    const occupied = await stat(destinationDir).then(() => true, () => false);
    if (occupied) throw new Error(`the destination session folder already exists: ${destinationDir}`);
    await mkdir(dirname(destinationDir), { recursive: true });
    await rename(sourceDir, destinationDir);
    try {
      await this.rewriteSessionHeader(targetPath, header, cwd);
    } catch (error) {
      /* Put the folder back: a half-relinked log would be rejected by the next boot. */
      await rename(destinationDir, sourceDir).catch(() => void 0);
      throw error;
    }
    await this.patchProjectionCache(dirname(dirname(sourceDir)), header.id, header.cwd, cwd);
    return targetPath;
  }

  /**
   * Point a session's projection cache entry at its new folder.
   *
   * The cache is identity-checked by `(formatVersion, createdAt, cwd, isSeeded)` only, so a stale cwd drops the
   * cached rows - the displayed title included - even though the log still holds them. Rewriting the cached
   * identity keeps the row named until the next fold. This is cosmetic: any failure leaves a cache miss.
   *
   * @param sessionsRoot - the persistence root (`<dsh home>/sessions`).
   * @param id - session id.
   * @param previousCwd - the cwd the cached record was folded under.
   * @param cwd - the new cwd.
   */
  async patchProjectionCache(sessionsRoot, id, previousCwd, cwd) {
    const file = join(dirname(sessionsRoot), "storages", "session_projcache", "sessions", `${id}.json`);
    let parsed;
    try {
      parsed = JSON.parse(await readFile(file, "utf8"));
    } catch (_error) {
      return;
    }
    const record = parsed?.record;
    if (record === void 0 || record.identity?.cwd !== previousCwd) return;
    record.identity.cwd = cwd;
    try {
      const temporary = `${file}.relink-tmp`;
      await writeFile(temporary, `${JSON.stringify(parsed)}\n`, "utf8");
      await rename(temporary, file);
    } catch (_error) {
      /* The cached title is only a nicety; a cache miss must not fail the relink. */
    }
  }

  async rewriteSessionHeader(file, header, cwd) {
    const original = await readFile(file);
    let next;
    if (original.length >= 4 && original.readUInt32LE(0) === ZSTD_MAGIC) {
      if (!HAS_ZSTD) throw new Error("this host runtime has no zstd support");
      const end = zstdFrameEnd(original);
      if (end < 0) throw new Error("the session log header frame is incomplete");
      const line = headerLineWithCwd(zstdDecompressSync(original.subarray(0, end)).toString("utf8"), cwd);
      /* The reader decodes every frame on its own, so a checksum-flagged frame of the same text is enough. */
      const frame = zstdCompressSync(Buffer.from(line, "utf8"), { params: { [zstdConstants.ZSTD_c_checksumFlag]: 1 } });
      next = Buffer.concat([frame, original.subarray(end)]);
    } else {
      const text = original.toString("utf8");
      const breakAt = text.indexOf("\n");
      if (breakAt < 0) throw new Error("the session log has no header line");
      next = Buffer.from(`${headerLineWithCwd(text.slice(0, breakAt), cwd)}\n${text.slice(breakAt + 1)}`, "utf8");
    }
    const backup = `${file}.cwd-backup.json`;
    const record = { sessionId: header.id, previousCwd: header.cwd, rewrittenAt: new Date().toISOString() };
    await writeFile(backup, `${JSON.stringify(record)}\n`, "utf8");
    const temporary = `${file}.relink-tmp`;
    await writeFile(temporary, next);
    await rename(temporary, file);
    /* Read the header back: a log that cannot be read again is restored before the caller hears "linked". */
    try {
      const written = await readFile(file);
      const verify = written.length >= 4 && written.readUInt32LE(0) === ZSTD_MAGIC
        ? zstdDecompressSync(written.subarray(0, zstdFrameEnd(written))).toString("utf8")
        : written.toString("utf8").split("\n", 1)[0];
      if (JSON.parse(verify).cwd !== cwd) throw new Error("the rewritten header does not carry the new cwd");
    } catch (error) {
      await writeFile(file, original);
      throw error;
    }
  }

  async forget(id) {
    for (const method of ["unarchiveSession", "unpinSession"]) {
      try {
        await this.ctx.workspaceRegistry?.[method]?.(id);
      } catch (_error) {
        /* A failed ledger cleanup does not affect the already deleted log; skip it */
      }
    }
  }
}

markRemoteMethod(SessionMenuService.prototype, "hostPlatform");
markRemoteMethod(SessionMenuService.prototype, "deleteSession");
markRemoteMethod(SessionMenuService.prototype, "deleteSessions");
markRemoteMethod(SessionMenuService.prototype, "workspaceApplications");
markRemoteMethod(SessionMenuService.prototype, "openWorkspaceWith");
markRemoteMethod(SessionMenuService.prototype, "writeExportFile");
markRemoteMethod(SessionMenuService.prototype, "revealPath");
markRemoteMethod(SessionMenuService.prototype, "relinkSessions");

/** The host services this plugin needs. */
export const inject = ["sessionProjections"];

/**
 * Register the plugin: session status projection + delete session service.
 * @param ctx - host plugin context.
 * @param config - plugin config; currently only `applications` (the "Open with" application list) is recognized.
 */
export function apply(ctx, config) {
  ctx.sessionProjections.register(sessionMenuStatusProjection);
  ctx.plugin(SessionMenuService, config ?? {});
}
