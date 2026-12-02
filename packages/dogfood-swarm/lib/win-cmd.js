/**
 * win-cmd.js — Windows `.cmd`/`.bat` batch-shim resolution and cmd.exe quoting.
 *
 * Node 26 emits DEP0190 whenever `execFileSync`/`spawnSync` is called with
 * non-empty `args` and `{ shell: true }`. Direct binaries (`node`, `git`,
 * `cargo`, `pytest`, `godot`) execute cleanly with `{ shell: false }`. Only
 * Windows batch shims (`npm.cmd`, `npx.cmd`, `*.cmd`, `*.bat`) cannot be
 * spawned directly by `CreateProcess` and must be invoked via `cmd.exe /d /s /c`
 * with `windowsVerbatimArguments: true` (and `shell: false`).
 */

import { statSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';

/**
 * Resolve `cmd` on Windows to its full `.cmd` or `.bat` path when PATHEXT /
 * explicit extension resolution hits a batch shim; return `null` when `cmd`
 * resolves to a native executable (`.exe`/`.com`) or is absent on PATH (so
 * callers run directly with `shell: false` and receive real `ENOENT`).
 *
 * @param {string} cmd
 * @param {string} [cwd]
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string | null}
 */
export function resolveWindowsShim(cmd, cwd = process.cwd(), env = process.env) {
  if (process.platform !== 'win32') return null;
  if (!cmd || typeof cmd !== 'string') return null;

  const hasPathSep = cmd.includes('\\') || cmd.includes('/');
  const hasExt = /\.[a-z0-9]+$/i.test(cmd);
  const pathExtRaw = env.PATHEXT || '.COM;.EXE;.BAT;.CMD';
  const exts = hasExt ? [''] : pathExtRaw.split(';').filter(Boolean);

  const searchDirs = hasPathSep
    ? [cwd || process.cwd()]
    : [cwd || process.cwd(), ...(env.PATH || env.Path || '').split(delimiter).filter(Boolean)];

  for (const dir of searchDirs) {
    for (const ext of exts) {
      const candidate = hasPathSep ? resolve(dir, cmd + ext) : join(dir, cmd + ext);
      try {
        if (statSync(candidate).isFile()) {
          return /\.(cmd|bat)$/i.test(candidate) ? candidate : null;
        }
      } catch { /* not present */ }
    }
  }
  return null;
}

/**
 * Escape a single argument for `cmd.exe /d /s /c` passing through a `.cmd`/`.bat`
 * shim (`%*` re-expansion) to `CommandLineToArgvW`, neutralizing spaces, quotes,
 * `%VAR%`, `!VAR!`, and cmd metacharacters (`& | < > ^ ( ) ; ,`).
 *
 * @param {string} arg
 * @returns {string}
 */
export function escapeCmdExeArg(arg) {
  const s = String(arg);
  if (s === '') return '""';
  let out = '';
  let inQuote = false;
  let bs = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\') {
      bs++;
      continue;
    }
    if (ch === '"' || ch === '%' || ch === '!') {
      if (ch === '"') {
        if (inQuote) { out += '"'; inQuote = false; }
        out += '\\'.repeat(bs * 2 + 1) + '^"';
      } else {
        // F-64928826: double trailing backslashes before closing the quote so
        // CommandLineToArgvW parses `\\"` as a literal `\` + closing quote
        // instead of an escaped literal `"` that swallows subsequent args.
        if (bs > 0) {
          if (!inQuote) { out += '"'; inQuote = true; }
          out += '\\'.repeat(bs * 2);
        }
        if (inQuote) { out += '"'; inQuote = false; }
        out += '^' + ch;
      }
      bs = 0;
    } else {
      if (!inQuote) { out += '"'; inQuote = true; }
      if (bs > 0) { out += '\\'.repeat(bs); bs = 0; }
      out += ch;
    }
  }
  if (bs > 0) {
    if (!inQuote) { out += '"'; inQuote = true; }
    out += '\\'.repeat(bs * 2);
  }
  if (inQuote) out += '"';
  return out || '""';
}

/**
 * Build the single outer-quoted command string for `cmd.exe /d /s /c`.
 *
 * @param {string} cmdPath
 * @param {string[]} [args]
 * @returns {string}
 */
export function buildCmdExeCommand(cmdPath, args = []) {
  const parts = [escapeCmdExeArg(cmdPath), ...args.map(escapeCmdExeArg)];
  return `"${parts.join(' ')}"`;
}

/**
 * Resolve the Windows command interpreter path from `env` (case-insensitively
 * matching `ComSpec`/`COMSPEC`) with `'cmd.exe'` fallback.
 *
 * @param {NodeJS.ProcessEnv | Record<string, string | undefined>} [env]
 * @returns {string}
 */
export function resolveWindowsShell(env = process.env) {
  if (env?.ComSpec) return env.ComSpec;
  if (env) {
    for (const key of Object.keys(env)) {
      if (key.toUpperCase() === 'COMSPEC' && env[key]) return env[key];
    }
  }
  return 'cmd.exe';
}
