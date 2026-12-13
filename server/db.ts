import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { getNeonConnectionString } from "./env.ts";
import {
  ALLOWED_IMPORT_TABLES,
  type AllowedImportTable,
  CATEGORIE_ANNUNCI_CORE,
  CATEGORY_SYNONYMS_SERVER,
  HOME_CATEGORY_CARD_LIST,
  HOME_CATEGORY_SYNONYM_MAP,
  LEGACY_CATEGORIE_ANNUNCI_KEYS,
  NEON_DDL_TIMEOUT_MS,
  NEON_QUERY_TIMEOUT_MS,
  NEON_SCHEMA_STATEMENTS,
  type GeoJsonPoint,
  type NeonSchemaMeta,
  type NormalizedMarketplaceProduct,
  PRODUCT_CATEGORY_FLAT_CORE,
  PRODUCT_CATEGORY_TREE_CORE,
  PUBLIC_AZIENDA_SQL,
  REGISTERED_AZIENDA_SQL,
  REQUIRED_SCHEMA_COLUMNS,
  SERVICE_CATEGORIES_CORE,
  SERVICE_CATEGORY_CATALOG_CORE,
  SERVICE_SUBCATEGORIES_CORE,
  TIPI_ANNUNCI_CORE,
  adaptArrayForColumn,
  adaptIdForColumn,
  aggregateCategoryCounts,
  buildGeocodeQueryCandidates,
  buildImportStatement,
  buildOrderedAnnunciMetaCore,
  buildProductTreeFromRowsCore,
  buildSchemaMetaFromInfoRows,
  executeWithTimeout,
  expandCategorySynonymsServer,
  extractStarRatingFromText,
  filterAndSortAziendeCore,
  flattenProductCategoryTreeCore,
  geocodeAddressNominatimCore,
  getAnnuncioCategoryFilterTermsCore,
  hasAllRequiredSchemaColumns,
  isAllowedImportTable,
  isCompanyProfiloRow,
  isImportedOrUnclaimedRow,
  isIntegerColumn,
  isJsonColumn,
  isNeonConfiguredCore,
  isUuidColumn,
  isValidAnnuncioCategory,
  isValidUuid,
  mapAziendaRow,
  mapCompanyReviewRow,
  mapInterventoRow,
  mapMercatinoRow,
  mapMessaggioRow,
  mapPrenotazioneRow,
  mapProdottoMarketplaceRow,
  mapProfiloRow,
  mapProfiloToAziendaFallback,
  mapRichiestaRow,
  mapRispostaRow,
  mergeAziendeWithProfiliFallback,
  newUuidOrHex,
  normalizeBoolean,
  normalizeGeoLocationPoint,
  normalizeImportRow,
  normalizeJsonb,
  normalizeMarketplaceProductInput,
  normalizeNeonConnectionString,
  normalizeNullableId,
  normalizeNumber,
  normalizeProductCondizione,
  normalizeReviewCreatedAt,
  normalizeTextArray,
  parseCsvRows,
  parseImportPayload,
  parseReviewRatingValue,
  resolveAnnuncioCategoryCore,
  resolveProductCategoryNodeCore,
  sanitizePgError,
} from "./neon-core.ts";

export {
  ALLOWED_IMPORT_TABLES,
  type AllowedImportTable,
  CATEGORIE_ANNUNCI_CORE,
  CATEGORY_SYNONYMS_SERVER,
  HOME_CATEGORY_CARD_LIST,
  HOME_CATEGORY_SYNONYM_MAP,
  LEGACY_CATEGORIE_ANNUNCI_KEYS,
  type GeoJsonPoint,
  type NeonSchemaMeta,
  type NormalizedMarketplaceProduct,
  PRODUCT_CATEGORY_FLAT_CORE,
  PRODUCT_CATEGORY_TREE_CORE,
  PUBLIC_AZIENDA_SQL,
  REGISTERED_AZIENDA_SQL,
  REQUIRED_SCHEMA_COLUMNS,
  SERVICE_CATEGORIES_CORE,
  SERVICE_CATEGORY_CATALOG_CORE,
  SERVICE_SUBCATEGORIES_CORE,
  TIPI_ANNUNCI_CORE,
  adaptArrayForColumn,
  adaptIdForColumn,
  aggregateCategoryCounts,
  buildGeocodeQueryCandidates,
  buildOrderedAnnunciMetaCore,
  buildProductTreeFromRowsCore,
  buildSchemaMetaFromInfoRows,
  expandCategorySynonymsServer,
  extractStarRatingFromText,
  filterAndSortAziendeCore,
  flattenProductCategoryTreeCore,
  geocodeAddressNominatimCore,
  getAnnuncioCategoryFilterTermsCore,
  getNeonConnectionString,
  hasAllRequiredSchemaColumns,
  isAllowedImportTable,
  isCompanyProfiloRow,
  isImportedOrUnclaimedRow,
  isIntegerColumn,
  isJsonColumn,
  isUuidColumn,
  isValidAnnuncioCategory,
  isValidUuid,
  mapAziendaRow,
  mapCompanyReviewRow,
  mapInterventoRow,
  mapMercatinoRow,
  mapMessaggioRow,
  mapPrenotazioneRow,
  mapProdottoMarketplaceRow,
  mapProfiloRow,
  mapProfiloToAziendaFallback,
  mapRichiestaRow,
  mapRispostaRow,
  mergeAziendeWithProfiliFallback,
  newUuidOrHex,
  normalizeBoolean,
  normalizeGeoLocationPoint,
  normalizeImportRow,
  normalizeJsonb,
  normalizeMarketplaceProductInput,
  normalizeNullableId,
  normalizeNumber,
  normalizeProductCondizione,
  normalizeReviewCreatedAt,
  normalizeTextArray,
  parseCsvRows,
  parseImportPayload,
  parseReviewRatingValue,
  resolveAnnuncioCategoryCore,
  resolveProductCategoryNodeCore,
  sanitizePgError,
};

let pool: Pool | null = null;
let schemaReady = false;
let schemaInitPromise: Promise<void> | null = null;
let cachedSchemaMeta: NeonSchemaMeta | null = null;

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
      connectionTimeoutMillis: 6000,
      query_timeout: NEON_QUERY_TIMEOUT_MS,
      statement_timeout: NEON_QUERY_TIMEOUT_MS,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });

    pool.on("error", (err) => {
      console.error("[Neon PostgreSQL] Errore inatteso del pool:", err.message);
    });
  }
  return pool;
}

async function refreshSchemaMeta(p: Pool): Promise<NeonSchemaMeta> {
  const tables = Object.keys(REQUIRED_SCHEMA_COLUMNS);
  const { rows } = await executeWithTimeout(
    () =>
      p.query(
        `SELECT table_name, column_name, data_type, udt_name, is_nullable
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [tables]
      ),
    NEON_DDL_TIMEOUT_MS,
    "Neon schema meta"
  );
  cachedSchemaMeta = buildSchemaMetaFromInfoRows(rows);
  return cachedSchemaMeta;
}

export async function getNeonSchemaMeta(forceRefresh = false): Promise<NeonSchemaMeta | null> {
  const p = getPool();
  if (!p) return null;
  await ensureNeonSchema();
  if (forceRefresh || !cachedSchemaMeta) {
    return refreshSchemaMeta(p);
  }
  return cachedSchemaMeta;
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
  try {
    return await executeWithTimeout(() => p.query<T>(text, params), NEON_QUERY_TIMEOUT_MS, "Neon query");
  } catch (err: any) {
    const code = String(err?.code || "").toUpperCase();
    const lowMsg = String(err?.message || "").toLowerCase();
    if (
      code === "42703" ||
      code === "42P01" ||
      (lowMsg.includes("column") && lowMsg.includes("does not exist")) ||
      (lowMsg.includes("relation") && lowMsg.includes("does not exist"))
    ) {
      schemaReady = false;
      schemaInitPromise = null;
      cachedSchemaMeta = null;
      await ensureNeonSchema();
      return await executeWithTimeout(() => p.query<T>(text, params), NEON_QUERY_TIMEOUT_MS, "Neon query retry");
    }
    throw err;
  }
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
      try {
        await p.query(stmt);
      } catch (err: any) {
        const code = String(err?.code || "").toUpperCase();
        // Ignora errori DDL innocui/idempotenti su tabelle legacy pre-esistenti (colonna/tabella/indice già esistenti)
        if (code === "42701" || code === "42P07" || code === "42710" || code === "42P16" || code === "23505") {
          continue;
        }
        throw err;
      }
    }
    await refreshSchemaMeta(p);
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
  cachedSchemaMeta = null;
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

  const schemaMeta = await getNeonSchemaMeta();

  if (table === "aziende") {
    const geoCache = new Map<string, GeoJsonPoint | null>();
    let geoAttempts = 0;
    for (const row of normalized) {
      if (row.location) continue;
      if (geoAttempts >= 25) break;
      geoAttempts++;
      const pt = await geocodeAddressNominatimCore(
        {
          indirizzo: row.indirizzo,
          indirizzo_2: row.indirizzo_2,
          indirizzo_3: row.indirizzo_3,
          zone: row.zone,
        },
        geoCache,
        3000
      );
      if (pt) row.location = pt;
    }
  }

  if (table === "mercatino") {
    const slugs = Array.from(
      new Set(normalized.map((r) => String(r.categoria_slug || "").trim()).filter(Boolean))
    );
    if (slugs.length > 0) {
      try {
        const catRes = await neonQuery(
          `SELECT id, slug FROM categorie_prodotti WHERE slug = ANY($1::text[])`,
          [slugs]
        );
        const bySlug = new Map<string, number>();
        for (const r of catRes.rows) {
          if (r?.slug && r?.id !== undefined && r?.id !== null) {
            bySlug.set(String(r.slug), Number(r.id));
          }
        }
        for (const row of normalized) {
          if ((row.categoria_id === null || row.categoria_id === undefined) && row.categoria_slug) {
            const foundId = bySlug.get(String(row.categoria_slug));
            if (foundId !== undefined) row.categoria_id = foundId;
          }
        }
      } catch {
        // tabella opzionale se non ancora migrata
      }
    }
  }

  return withNeonTransaction(async (client) => {
    let imported = 0;
    let skipped = 0;

    for (const row of normalized) {
      const stmt = buildImportStatement(table, row, mode, schemaMeta);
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
