#!/usr/bin/env python3
"""Extract the real protocol packages out of the installed app.asar.

Run this again after a DSH update, or after the OS cleaned the temp directory:

  python3 test/extract-asar-pkgs.py                       # default paths for this platform
  python3 test/extract-asar-pkgs.py --asar <app.asar> --out <dir/node_modules>

The snapshot is self-contained: @deepseek-ai/dsh-typert-protocol and
@deepseek-ai/cordis are extracted with their compiled `lib/` tree, and the two
dependencies they resolve as bare imports (@deepseek-ai/cosmokit,
@standard-schema/spec) are extracted from the same archive instead of being
symlinked from a user profile. kernel.json is written next to the output tree so
real-protocol.test.mjs can refuse a snapshot from a different kernel.
"""
import argparse
import json
import os
import re
import shutil
import struct
import sys
import tempfile
from pathlib import Path

# Imported directly by the real-protocol suite: the compiled lib/ tree plus the
# manifest is all the runtime needs (sources and type declarations are not).
#
# Everything else comes from discovery: every bare import in the extracted
# JavaScript is followed, and the package it names is extracted whole from the
# same archive. A DSH release that splits another package out of the protocol
# (0.3.0 moved RemoteError into `@deepseek-ai/dsh-error`) therefore needs no
# edit here - the old hard-coded dependency list did.
PACKAGES = ["@deepseek-ai/dsh-typert-protocol", "@deepseek-ai/cordis"]

# `from "x"` / `import("x")` / `require("x")`, with either quote style.
BARE_IMPORT = re.compile(r"""(?:from\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["']([^"']+)["']""")

# The official desktop build packs production dependencies under `dsh/`, the
# community build ships a plain node_modules tree; probe both, do not sniff.
ASAR_PREFIXES = ("/dsh/node_modules/", "/node_modules/")

MACOS_ASAR = "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar"


class Asar:
    """Minimal asar reader: directory table plus on-demand file reads."""

    def __init__(self, path):
        self.path = Path(path)
        with self.path.open("rb") as handle:
            header = handle.read(16)
            size = struct.unpack("<I", header[12:16])[0]
            self.directory = json.loads(handle.read(size).decode("utf-8"))
            self.base = 16 + size
            if self.base % 4:
                self.base += 4 - (self.base % 4)

    def walk(self, node=None, prefix="/"):
        node = self.directory if node is None else node
        for name, entry in node.get("files", {}).items():
            path = f"{prefix}{name}"
            if "files" in entry:
                yield from self.walk(entry, f"{path}/")
            else:
                yield path, entry

    def read(self, path):
        entry = self.directory
        for part in path.strip("/").split("/"):
            entry = entry["files"][part]
        with self.path.open("rb") as handle:
            handle.seek(self.base + int(entry["offset"]))
            return handle.read(int(entry["size"]))


def windows_asar_candidates():
    """The standard Windows install locations, most likely first."""
    candidates = []
    for key, extra in (
        ("LOCALAPPDATA", ("Programs",)),
        ("PROGRAMFILES", ()),
        ("PROGRAMFILES(X86)", ()),
        ("ProgramW6432", ()),
    ):
        value = os.environ.get(key)
        if not value:
            continue
        candidate = Path(value).joinpath(*extra, "DeepSeek Harness", "resources", "app.asar")
        if candidate not in candidates:
            candidates.append(candidate)
    return candidates


def default_asar():
    """The installed app.asar for this platform; DSH_ASAR overrides discovery."""
    override = os.environ.get("DSH_ASAR", "").strip()
    if override:
        return override
    candidates = windows_asar_candidates() if sys.platform == "win32" else [Path(MACOS_ASAR)]
    for candidate in candidates:
        if candidate.is_file():
            return str(candidate)
    return str(candidates[0])


def default_out():
    """The snapshot lives under the OS temp dir so the platform decides where it is."""
    return str(Path(tempfile.gettempdir()) / "dsm-real" / "node_modules")


def package_prefix(members, package):
    """The asar prefix a package was packed under, or None when it is absent."""
    for prefix in ASAR_PREFIXES:
        if f"{prefix}{package}/package.json" in members:
            return prefix
    return None


def package_root(specifier):
    """The package a bare specifier points at (`@scope/name/sub` -> `@scope/name`)."""
    if specifier.startswith((".", "/", "node:", "#")) or specifier == "":
        return None
    parts = specifier.split("/")
    return "/".join(parts[:2]) if specifier.startswith("@") else parts[0]


def bare_imports(source):
    """Every bare package specifier one JavaScript file imports."""
    found = set()
    for specifier in BARE_IMPORT.findall(source):
        root = package_root(specifier)
        if root is not None:
            found.add(root)
    return found


def main():
    # A Windows console defaults to a legacy code page; write UTF-8 so the
    # messages stay readable when a harness captures stdout.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--asar", default=default_asar(), help="path to the installed app.asar")
    parser.add_argument("--out", default=default_out(), help="node_modules directory to extract into")
    args = parser.parse_args()

    asar_path = Path(args.asar)
    if not asar_path.is_file():
        print(f"错误：找不到 app.asar：{asar_path}")
        return 1
    asar = Asar(asar_path)
    out = Path(args.out)
    # Start clean: a leftover file from a previous kernel would silently keep the
    # snapshot looking valid after an update.
    if out.exists():
        shutil.rmtree(out)
    unpacked_root = Path(f"{asar_path}.unpacked")

    members = list(asar.walk())
    by_path = {member: entry for member, entry in members}
    written = 0
    extracted = set()
    # (package, whole_tree): the two roots carry only lib/ + manifest, every
    # discovered dependency is extracted whole so Node resolves it from the
    # snapshot instead of falling back to the profile's node_modules.
    pending = [(package, False) for package in PACKAGES]
    while pending:
        package, whole = pending.pop(0)
        if package in extracted:
            continue
        prefix = package_prefix(by_path, package)
        if prefix is None:
            if whole:
                # Type-only dependencies are not packed; a runtime one that is
                # missing will fail loudly in real-protocol.test.mjs.
                print(f"  (skip) {package}: not packed in this archive")
                extracted.add(package)
                continue
            print(f"错误：asar 里没有 {package}（试过 {', '.join(ASAR_PREFIXES)}）")
            return 1
        base = f"{prefix}{package}/"
        if whole:
            selected = [item for item in members if item[0].startswith(base)]
        else:
            selected = [
                item
                for item in members
                if item[0] == f"{base}package.json" or item[0].startswith(f"{base}lib/")
            ]
        imported = set()
        for member, entry in selected:
            if entry.get("unpacked"):
                source = unpacked_root / member.lstrip("/")
                if not source.is_file():
                    print(f"错误：{member} 标为 unpacked，但 {source} 不存在")
                    return 1
                data = source.read_bytes()
            elif "offset" in entry:
                data = asar.read(member)
            else:
                continue
            target = out / member[len(prefix):]
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            written += 1
            if member.endswith((".js", ".cjs", ".mjs")):
                imported |= bare_imports(data.decode("utf-8", "replace"))
        extracted.add(package)
        print(f"  {package}{'（整包）' if whole else ''}: {len(selected)} 个成员")
        for dependency in sorted(imported):
            if dependency not in extracted and all(dependency != queued for queued, _ in pending):
                pending.append((dependency, True))
    print(f"解出 {written} 个文件 → {out}")

    kernel = None
    for member in ("dsh/package.json", "node_modules/@deepseek-ai/dsh/package.json"):
        try:
            kernel = json.loads(asar.read(member).decode("utf-8"))
            break
        except (KeyError, ValueError):
            kernel = None
    stamp = out.parent / "kernel.json"
    if kernel and kernel.get("version"):
        stamp.write_text(
            json.dumps({"asar": str(asar_path), "package": kernel.get("name"), "version": kernel["version"]}, indent=2),
            encoding="utf-8",
        )
        print(f"内核版本戳 {kernel.get('name')}@{kernel['version']} → {stamp}")
    else:
        print(f"警告：读不到内核版本，未写版本戳 {stamp}（真协议测试将无法确认快照新旧）")

    missing = [name for name in PACKAGES if not (out / name / "package.json").is_file()]
    if missing:
        print(f"错误：{', '.join(missing)} 没有被完整解出，真协议启动会解析失败")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
