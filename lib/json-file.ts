import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export async function readJsonFile<T>(name: string): Promise<T | null> {
  const paths = [join(process.cwd(), "data", name), join("/tmp", `pbanc-alarm-${name}`)];
  for (const path of paths) {
    try {
      const raw = await readFile(path, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      /* try next */
    }
  }
  return null;
}

export async function writeJsonFile(name: string, value: unknown): Promise<void> {
  const body = `${JSON.stringify(value, null, 2)}\n`;
  const paths = [join(process.cwd(), "data", name), join("/tmp", `pbanc-alarm-${name}`)];
  let lastError: unknown;
  for (const path of paths) {
    try {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body, { encoding: "utf8", mode: 0o600 });
      return;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("파일을 저장하지 못했습니다.");
}
