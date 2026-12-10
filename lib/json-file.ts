import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

type FileCache = typeof globalThis & { __pbancFileCache?: Map<string, unknown> };

function cache(): Map<string, unknown> {
  const g = globalThis as FileCache;
  g.__pbancFileCache ??= new Map();
  return g.__pbancFileCache;
}

function pathsFor(name: string): string[] {
  return [join(process.cwd(), "data", name), join("/tmp", `pbanc-alarm-${name}`)];
}

export async function readJsonFile<T>(name: string): Promise<T | null> {
  if (cache().has(name)) return cache().get(name) as T;
  for (const path of pathsFor(name)) {
    try {
      const raw = await readFile(path, "utf8");
      const parsed = JSON.parse(raw) as T;
      cache().set(name, parsed);
      return parsed;
    } catch {
      /* try next */
    }
  }
  return null;
}

export async function writeJsonFile(name: string, value: unknown): Promise<void> {
  cache().set(name, value);
  const body = `${JSON.stringify(value, null, 2)}\n`;
  let lastError: unknown;
  let wrote = false;
  for (const path of pathsFor(name)) {
    try {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body, { encoding: "utf8", mode: 0o600 });
      wrote = true;
    } catch (err) {
      lastError = err;
    }
  }
  if (!wrote) {
    throw lastError instanceof Error ? lastError : new Error("파일을 저장하지 못했습니다.");
  }
}
