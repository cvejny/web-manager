import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

/**
 * Jen pro lokální vývoj bez připojeného Redisu: data se drží v .data/board.json.
 * V produkci se nepoužije nikdy - tam chybějící Redis znamená chybu.
 */
const FILE = path.join(process.cwd(), ".data", "board.json");

export function devStoreEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

export async function devRead<T>(): Promise<T | null> {
  try {
    return JSON.parse(await readFile(FILE, "utf-8")) as T;
  } catch {
    return null;
  }
}

export async function devWrite(data: unknown): Promise<void> {
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(data, null, 2), "utf-8");
}
