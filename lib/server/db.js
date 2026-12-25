import fs from "node:fs";
import path from "node:path";
import { migrate } from "./migrations.js";
import { schema } from "./schema.js";
import { seed } from "./seed.js";

// The only file that knows which database is behind the site. Everything else calls all / get / run / tx.
export const dataDir = path.resolve(process.env.DATA_DIR || "data");

async function connect() {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  fs.mkdirSync(path.join(dataDir, "photos"), { recursive: true });
  const raw = new DatabaseSync(path.join(dataDir, "hellorabat.db"), { timeout: 5000 });
  raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  raw.exec(schema);
  migrate(raw, dataDir);

  const direct = {
    all: async (sql, ...params) => raw.prepare(sql).all(...params).map((row) => ({ ...row })),
    get: async (sql, ...params) => {
      const row = raw.prepare(sql).get(...params);
      return row && { ...row };
    },
    run: async (sql, ...params) => raw.prepare(sql).run(...params),
  };

  // One connection for everybody: a query must never slip into somebody else's transaction
  let queue = Promise.resolve();
  const inTurn = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };
  const tx = (work) =>
    inTurn(async () => {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(direct);
        raw.exec("COMMIT");
        return result;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    });

  if (!(await direct.get("SELECT 1 AS ok FROM settings WHERE key = 'seeded'"))) await tx((q) => seed(q, dataDir));

  return {
    all: (...args) => inTurn(() => direct.all(...args)),
    get: (...args) => inTurn(() => direct.get(...args)),
    run: (...args) => inTurn(() => direct.run(...args)),
    tx,
    close: () => inTurn(async () => raw.close()),
  };
}

// Kept across hot reloads in development
function db() {
  globalThis.hellorabatDb ??= connect().catch((error) => {
    globalThis.hellorabatDb = undefined;
    throw error;
  });
  return globalThis.hellorabatDb;
}

export const all = async (...args) => (await db()).all(...args);
export const get = async (...args) => (await db()).get(...args);
export const run = async (...args) => (await db()).run(...args);

// Inside a transaction, use only the `q` it is given: all / get / run would wait for it to finish.
export const tx = async (work) => (await db()).tx(work);

export const isDuplicate = (error) => error?.errcode === 1555 || error?.errcode === 2067;
export const nowIso = () => new Date().toISOString();
