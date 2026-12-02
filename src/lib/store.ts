import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { BoardData } from "@/types";
import { ACTIVITY_LIMIT, boardHasContent, emptyBoard, normalizeBoardData } from "@/lib/board";
import { applyChange, diffBoards, isEmptyChange, type BoardChange } from "@/lib/sync";
import { BOARD_KEY, getRedis } from "@/lib/redis";
import { devRead, devStoreEnabled, devWrite } from "@/lib/devStore";

export interface BoardStore {
  kind: "postgres" | "redis" | "file";
  /** null = úložiště je úplně prázdné (nikdy se do něj nezapisovalo). */
  load(): Promise<BoardData | null>;
  apply(change: BoardChange): Promise<void>;
  /** Denní kopie celého stavu (jen Postgres). */
  snapshot?(board: BoardData): Promise<void>;
  getMeta?(key: string): Promise<unknown>;
  setMeta?(key: string, value: unknown): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* Postgres (Neon)                                                     */
/* ------------------------------------------------------------------ */

const SNAPSHOT_DAYS = 60;

function schemaName(): string {
  const name = process.env.DB_SCHEMA || "public";
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error("Neplatný název schématu DB_SCHEMA.");
  return name;
}

type Sql = NeonQueryFunction<false, false>;
let schemaReady: { key: string; promise: Promise<void> } | null = null;

function ensureSchema(sql: Sql, schema: string): Promise<void> {
  const key = schema;
  if (schemaReady?.key === key) return schemaReady.promise;
  const t = (name: string) => `"${schema}"."${name}"`;
  const promise = sql
    .transaction([
      sql.query(`create schema if not exists "${schema}"`),
      sql.query(
        `create table if not exists ${t("companies")} (id text primary key, data jsonb not null, updated_at timestamptz not null default now(), deleted_at timestamptz)`
      ),
      sql.query(
        `create table if not exists ${t("tasks")} (id text primary key, data jsonb not null, updated_at timestamptz not null default now(), deleted_at timestamptz)`
      ),
      sql.query(`create table if not exists ${t("activity")} (id text primary key, at timestamptz not null, data jsonb not null)`),
      sql.query(`create index if not exists activity_at_idx on ${t("activity")} (at desc)`),
      sql.query(
        `create table if not exists ${t("meta")} (key text primary key, value jsonb not null, updated_at timestamptz not null default now())`
      ),
      sql.query(
        `create table if not exists ${t("snapshots")} (day date primary key, data jsonb not null, created_at timestamptz not null default now())`
      ),
    ])
    .then(() => undefined)
    .catch((error) => {
      schemaReady = null;
      throw error;
    });
  schemaReady = { key, promise };
  return promise;
}

function validDate(value: string | undefined): string {
  return value && !Number.isNaN(Date.parse(value)) ? value : new Date().toISOString();
}

function postgresStore(url: string): BoardStore {
  const sql = neon(url);
  const schema = schemaName();
  const t = (name: string) => `"${schema}"."${name}"`;
  const ready = () => ensureSchema(sql, schema);

  return {
    kind: "postgres",

    async load() {
      await ready();
      const [companies, tasks, activity, meta] = await sql.transaction(
        [
          sql.query(`select data from ${t("companies")} where deleted_at is null`),
          sql.query(`select data from ${t("tasks")} where deleted_at is null`),
          sql.query(`select data from ${t("activity")} order by at desc limit ${ACTIVITY_LIMIT}`),
          sql.query(`select key, value from ${t("meta")} where key in ('columns', 'settings')`),
        ],
        { readOnly: true }
      );

      const rows = (r: unknown) => r as Record<string, unknown>[];
      if (rows(companies).length + rows(tasks).length + rows(activity).length + rows(meta).length === 0) return null;

      const metaMap = new Map(rows(meta).map((m) => [m.key as string, m.value]));
      const board = {
        ...emptyBoard(),
        companies: Object.fromEntries(rows(companies).map((r) => [(r.data as { id: string }).id, r.data])),
        tasks: Object.fromEntries(rows(tasks).map((r) => [(r.data as { id: string }).id, r.data])),
        activity: rows(activity).map((r) => r.data),
        columns: (metaMap.get("columns") as BoardData["columns"]) ?? {},
        settings: (metaMap.get("settings") as BoardData["settings"]) ?? {},
      } as BoardData;
      return normalizeBoardData(board);
    },

    async apply(change) {
      await ready();
      const q = [];
      for (const c of change.companies.upsert) {
        q.push(
          sql.query(
            `insert into ${t("companies")} (id, data, updated_at, deleted_at) values ($1, $2::jsonb, now(), null)
             on conflict (id) do update set data = excluded.data, updated_at = now(), deleted_at = null`,
            [c.id, JSON.stringify(c)]
          )
        );
      }
      if (change.companies.remove.length) {
        // Měkké smazání: řádek zůstane a jde ho kdykoli vrátit.
        q.push(
          sql.query(`update ${t("companies")} set deleted_at = now() where id = any($1::text[]) and deleted_at is null`, [
            change.companies.remove,
          ])
        );
      }
      for (const task of change.tasks.upsert) {
        q.push(
          sql.query(
            `insert into ${t("tasks")} (id, data, updated_at, deleted_at) values ($1, $2::jsonb, now(), null)
             on conflict (id) do update set data = excluded.data, updated_at = now(), deleted_at = null`,
            [task.id, JSON.stringify(task)]
          )
        );
      }
      if (change.tasks.remove.length) {
        q.push(
          sql.query(`update ${t("tasks")} set deleted_at = now() where id = any($1::text[]) and deleted_at is null`, [
            change.tasks.remove,
          ])
        );
      }
      for (const a of change.activity.add) {
        q.push(
          sql.query(`insert into ${t("activity")} (id, at, data) values ($1, $2::timestamptz, $3::jsonb) on conflict (id) do nothing`, [
            a.id,
            validDate(a.at),
            JSON.stringify(a),
          ])
        );
      }
      if (change.activity.remove.length) {
        q.push(sql.query(`delete from ${t("activity")} where id = any($1::text[])`, [change.activity.remove]));
      }
      for (const [key, value] of [
        ["columns", change.columns],
        ["settings", change.settings],
      ] as const) {
        if (value === undefined) continue;
        q.push(
          sql.query(
            `insert into ${t("meta")} (key, value, updated_at) values ($1, $2::jsonb, now())
             on conflict (key) do update set value = excluded.value, updated_at = now()`,
            [key, JSON.stringify(value)]
          )
        );
      }
      if (q.length) await sql.transaction(q);
    },

    async snapshot(board) {
      await ready();
      await sql.transaction([
        sql.query(`insert into ${t("snapshots")} (day, data) values (current_date, $1::jsonb) on conflict (day) do nothing`, [
          JSON.stringify(board),
        ]),
        sql.query(`delete from ${t("snapshots")} where day < current_date - ${SNAPSHOT_DAYS}`),
      ]);
    },

    async getMeta(key) {
      await ready();
      const rows = (await sql.query(`select value from ${t("meta")} where key = $1`, [key])) as Record<string, unknown>[];
      return rows[0]?.value ?? null;
    },

    async setMeta(key, value) {
      await ready();
      await sql.query(
        `insert into ${t("meta")} (key, value, updated_at) values ($1, $2::jsonb, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [key, JSON.stringify(value)]
      );
    },
  };
}

/* ------------------------------------------------------------------ */
/* Celý board jako jeden JSON (původní Upstash Redis, lokální soubor)  */
/* ------------------------------------------------------------------ */

function jsonStore(
  kind: "redis" | "file",
  read: () => Promise<BoardData | null>,
  write: (data: BoardData) => Promise<void>
): BoardStore {
  return {
    kind,
    async load() {
      const data = await read();
      return data ? normalizeBoardData(data) : null;
    },
    async apply(change) {
      const current = (await read()) ?? emptyBoard();
      await write(applyChange(normalizeBoardData(current), change));
    },
  };
}

function redisStore(): BoardStore | null {
  const redis = getRedis();
  if (!redis) return null;
  return jsonStore(
    "redis",
    async () => (await redis.get<BoardData>(BOARD_KEY)) ?? null,
    async (data) => {
      await redis.set(BOARD_KEY, data);
    }
  );
}

const fileStore = jsonStore("file", () => devRead<BoardData>(), (data) => devWrite(data));

function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

/** Hlavní úložiště: Postgres, když je připojený; jinak Redis; při vývoji soubor. */
export function getStore(): BoardStore | null {
  const url = databaseUrl();
  if (url) return postgresStore(url);
  const redis = redisStore();
  if (redis) return redis;
  return devStoreEnabled() ? fileStore : null;
}

/** Odkud převzít data při prvním spuštění nad Postgresem. */
function legacyStore(): BoardStore | null {
  return redisStore() ?? (devStoreEnabled() ? fileStore : null);
}

/**
 * Načte data. Když je Postgres ještě úplně prázdný, jednorázově do něj
 * převezme data z původního úložiště (Upstash Redis).
 */
export async function loadBoard(store: BoardStore): Promise<BoardData | null> {
  const data = await store.load();
  if (data || store.kind !== "postgres" || !store.getMeta || !store.setMeta) return data;

  if (await store.getMeta("migrated")) return data;

  const legacy = legacyStore();
  const old = legacy ? await legacy.load() : null;
  if (old && boardHasContent(old)) {
    await store.apply(diffBoards(emptyBoard(), old));
  }
  await store.setMeta("migrated", {
    from: legacy?.kind ?? null,
    at: new Date().toISOString(),
    companies: old ? Object.keys(old.companies).length : 0,
    tasks: old ? Object.keys(old.tasks).length : 0,
  });
  return store.load();
}

export type CommitResult = { ok: true } | { ok: false; reason: "would-empty" };

/**
 * Společná cesta pro každý zápis (aplikace i Claude přes MCP): denní snímek,
 * kontrola, že změna nevyprázdní uložená data (pokud to uživatel výslovně
 * nepotvrdil), a zápis.
 */
export async function commitChange(
  store: BoardStore,
  change: BoardChange,
  options?: { allowEmpty?: boolean; current?: BoardData }
): Promise<CommitResult> {
  const current = options?.current ?? (await loadBoard(store)) ?? emptyBoard();
  const next = applyChange(current, change);

  if (!options?.allowEmpty && boardHasContent(current) && !boardHasContent(next)) {
    return { ok: false, reason: "would-empty" };
  }

  if (store.snapshot && boardHasContent(current)) await store.snapshot(current);
  if (!isEmptyChange(change)) await store.apply(change);
  return { ok: true };
}
