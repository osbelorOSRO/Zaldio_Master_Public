import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_IGNORES = new Set(['node_modules', 'dist', 'coverage', '.git']);

export async function walkFiles(rootDir, options = {}) {
  const {
    extensions = ['.ts', '.js', '.mjs', '.json', '.sql', '.md'],
    ignoreDirs = DEFAULT_IGNORES,
  } = options;
  const results = [];

  async function walk(current) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && ignoreDirs.has(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (extensions.includes(path.extname(entry.name))) results.push(full);
    }
  }

  await walk(rootDir);
  return results.sort();
}

export async function fileExists(filePath) {
  try {
    const s = await stat(filePath);
    return s.isFile();
  } catch {
    return false;
  }
}

export async function readText(filePath) {
  return readFile(filePath, 'utf8');
}

export function rel(rootDir, filePath) {
  return path.relative(rootDir, filePath).replaceAll(path.sep, '/');
}

export function lineNumberForIndex(text, index) {
  return text.slice(0, index).split('\n').length;
}

export function findMatches(text, pattern) {
  const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'gi');
  if (!regex.global) {
    const flags = `${regex.flags}g`;
    return findMatches(text, new RegExp(regex.source, flags));
  }
  const matches = [];
  for (const match of text.matchAll(regex)) {
    matches.push({
      index: match.index ?? 0,
      value: match[0],
      groups: match.groups ?? {},
    });
  }
  return matches;
}

export function hasAny(text, patterns) {
  return patterns.some((pattern) =>
    pattern instanceof RegExp ? pattern.test(text) : text.includes(pattern),
  );
}
