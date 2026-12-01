import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { getNeonConnectionString } from "./env.ts";
import {
  ALLOWED_IMPORT_TABLES,
  type AllowedImportTable,
  NEON_SCHEMA_STATEMENTS,
  PUBLIC_AZIENDA_SQL,
  buildImportStatement,
  isAllowedImportTable,
  isImportedOrUnclaimedRow,
  isNeonConfiguredCore,
  mapAziendaRow,
  mapMercatinoRow,
  mapProfiloRow,
  newUuidOrHex,
  normalizeBoolean,
  normalizeImportRow,
  normalizeJsonb,
  normalizeNeonConnectionString,
  normalizeNumber,
  normalizeTextArray,
  parseCsvRows,
  parseImportPayload,
  sanitizePgError,
} from "./neon-core.ts";

export {
  ALLOWED_IMPORT_TABLES,
  type AllowedImportTable,
  PUBLIC_AZIENDA_SQL,
  getNeonConnectionString,
  isAllowedImportTable,
  isImportedOrUnclaimedRow,
  mapAziendaRow,
  mapMercatinoRow,
  mapProfiloRow,
  newUuidOrHex,
  normalizeBoolean,
  normalizeImportRow,
  normalizeJsonb,
  normalizeNumber,
  normalizeTextArray,
  parseCsvRows,
  parseImportPayload,
  sanitizePgError,
};

let pool: Pool | null = null;
let schemaReady = false;
let schemaInitPromise: Promise<void> | null = null;

export function isNeonConfigured(): boolean {
  return isNeonConfiguredCore();
}

export function getPool(): Pool | null {
  const rawConn = getNeonConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(rawConn)) return null;
  const conn = normalizeNeonConnectionString(rawConn, true);

  if (!pool) {
    const isLocal = /localhost|127\.0\.0\.1/i.test(conn);
    pool = new Pool({
      connectionString: conn,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });

    pool.on("error", (err) => {
      console.error("[Neon PostgreSQL] Errore inatteso del pool:", err.message);
    });
  }
  return pool;
}

export async function neonQuery<T extends QueryResultRow = any>(
  text: string,
  params: any[] = []
): Promise<QueryResult<T>> {
  const p = getPool();
  if (!p) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  await ensureNeonSchema();
  return p.query<T>(text, params);
}

export async function withNeonTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const p = getPool();
  if (!p) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  await ensureNeonSchema();
  const client = await p.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureNeonSchema(): Promise<void> {
  if (schemaReady) return;
  if (schemaInitPromise) return schemaInitPromise;

  const p = getPool();
  if (!p) return;

  schemaInitPromise = (async () => {
    for (const stmt of NEON_SCHEMA_STATEMENTS) {
      await p.query(stmt);
    }
    schemaReady = true;
  })().catch((err) => {
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}

export function resetSchemaCacheForTests() {
  schemaReady = false;
  schemaInitPromise = null;
}

export async function importRowsIntoNeon(
  table: AllowedImportTable,
  rawRows: Array<Record<string, any>>,
  mode: "upsert" | "skip" = "upsert"
) {
  if (!isNeonConfigured()) {
    throw new Error("Database Neon non configurato. Imposta NEON_DATABASE_URL o DATABASE_URL sul server.");
  }
  if (rawRows.length === 0) {
    throw new Error("Nessuna riga valida da importare.");
  }
  if (rawRows.length > 500) {
    throw new Error("Massimo 500 righe per singola importazione.");
  }

  const normalized = rawRows.map((r, idx) => {
    try {
      return normalizeImportRow(table, r);
    } catch (e: any) {
      throw new Error(`Riga ${idx + 1}: ${e?.message || "dati non validi"}`);
    }
  });

  return withNeonTransaction(async (client) => {
    let imported = 0;
    let skipped = 0;

    for (const row of normalized) {
      const stmt = buildImportStatement(table, row, mode);
      const res = await client.query(stmt.text, stmt.params);
      if ((res.rowCount || 0) > 0) imported++;
      else skipped++;
    }

    return {
      total: normalized.length,
      imported,
      skipped,
    };
  });
}
