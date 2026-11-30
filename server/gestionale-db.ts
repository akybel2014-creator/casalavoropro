import { Pool, type QueryResult, type QueryResultRow } from "pg";
import { getNeonGestionaleConnectionString } from "./env.ts";
import { normalizeNeonConnectionString } from "./neon-core.ts";
import {
  GESTIONALE_SCHEMA_STATEMENTS,
  isNeonGestionaleConfiguredCore,
} from "./gestionale-core.ts";

let gestionalePool: Pool | null = null;
let gestionaleSchemaReady = false;
let gestionaleSchemaPromise: Promise<void> | null = null;

export function isNeonGestionaleConfigured(): boolean {
  return isNeonGestionaleConfiguredCore();
}

export function getGestionalePool(): Pool | null {
  const rawConn = getNeonGestionaleConnectionString();
  if (!/^postgres(?:ql)?:\/\//i.test(rawConn)) return null;
  const conn = normalizeNeonConnectionString(rawConn, true);

  if (!gestionalePool) {
    const isLocal = /localhost|127\.0\.0\.1/i.test(conn);
    gestionalePool = new Pool({
      connectionString: conn,
      max: 8,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });

    gestionalePool.on("error", (err) => {
      console.error("[Neon Gestionale PostgreSQL] Errore inatteso del pool:", err.message);
    });
  }
  return gestionalePool;
}

export async function ensureNeonGestionaleSchema(): Promise<void> {
  if (gestionaleSchemaReady) return;
  if (gestionaleSchemaPromise) return gestionaleSchemaPromise;

  const p = getGestionalePool();
  if (!p) return;

  gestionaleSchemaPromise = (async () => {
    for (const stmt of GESTIONALE_SCHEMA_STATEMENTS) {
      await p.query(stmt);
    }
    gestionaleSchemaReady = true;
  })().catch((err) => {
    gestionaleSchemaPromise = null;
    throw err;
  });

  return gestionaleSchemaPromise;
}

export async function gestionaleQuery<T extends QueryResultRow = any>(
  text: string,
  params: any[] = []
): Promise<QueryResult<T>> {
  const p = getGestionalePool();
  if (!p) {
    throw new Error("Database Neon Gestionale non configurato (NEON_GESTIONALE_DATABASE_URL mancante).");
  }
  await ensureNeonGestionaleSchema();
  return p.query<T>(text, params);
}
