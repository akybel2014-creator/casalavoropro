import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { getNeonConnectionString } from "./env.ts";
import {
  ALLOWED_IMPORT_TABLES,
  AZIENDA_HERO_SUMMARY_COLUMNS,
  type AllowedImportTable,
  CATEGORIE_ANNUNCI_CORE,
  CATEGORY_SYNONYMS_SERVER,
  HOME_CATEGORY_CARD_LIST,
  HOME_CATEGORY_SYNONYM_MAP,
  LEGACY_CATEGORIE_ANNUNCI_KEYS,
  NEON_CREATED_AT_MIGRATION_STATEMENTS,
  NEON_DDL_TIMEOUT_MS,
  NEON_QUERY_TIMEOUT_MS,
  NEON_SCHEMA_STATEMENTS,
  type GeoJsonPoint,
  type LocationSearchResultItem,
  type NeonSchemaMeta,
  type NoleggioModalitaPrezzo,
  type NormalizedMarketplaceProduct,
  type ParsedCompanySaleProduct,
  PRODUCT_CATEGORY_FLAT_CORE,
  PRODUCT_CATEGORY_TREE_CORE,
  PROFILO_PUBLIC_SAFE_COLUMNS,
  PUBLIC_AZIENDA_SQL,
  REGISTERED_AZIENDA_SQL,
  REGISTRATION_TERMS_VERSION,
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
  buildPreventivoFromRichiestaCore,
  buildProductTreeFromRowsCore,
  buildSchemaMetaFromInfoRows,
  buildServiceCatalogFromRowsCore,
  getNotificationDedupeModeCore,
  QUOTES_DASHBOARD_LINK,
  executeWithTimeout,
  expandCategorySynonymsServer,
  extractRequestAuditContextCore,
  extractStarRatingFromText,
  filterAndSortAziendeCore,
  flattenProductCategoryTreeCore,
  geocodeAddressNominatimCore,
  getAnnuncioCategoryFilterTermsCore,
  getLegacySubcategoryCompatSqlCore,
  hasAllRequiredSchemaColumns,
  hasOptionalShopColumns,
  hasOptionalTableColumn,
  isAllowedImportTable,
  isCompanyProfiloRow,
  isImportedOrUnclaimedRow,
  isIntegerColumn,
  isJsonColumn,
  isLikelyPecAddress,
  isNeonConfiguredCore,
  isNeonQuotaErrorCore,
  isUuidColumn,
  isValidAnnuncioCategory,
  isValidOptionalEmailCore,
  validateAndNormalizeRegistrationPhoneCore,
  isValidUuid,
  mapAziendaRow,
  mapCompanyReviewRow,
  mapPlatformReviewRow,
  normalizeAdminReviewStatusFilter,
  mapInterventoRow,
  mapMercatinoRow,
  mapMessaggioRow,
  mapPrenotazioneRow,
  mapProdottoMarketplaceRow,
  mapProfiloRow,
  mapProfiloToAziendaFallback,
  mapRichiestaRow,
  mapRispostaRow,
  matchesAziendaZoneCore,
  mergeAziendeWithProfiliFallback,
  newUuidOrHex,
  normalizeBoolean,
  normalizeCompanyEmailAndPec,
  buildAdminNewCompanyWhatsAppMessage,
  notifyAdminNewCompanyWhatsApp,
  normalizeDuplicateTitleKeyCore,
  normalizeGeoLocationPoint,
  normalizeImportRow,
  normalizeIvaInclusaCore,
  normalizeJsonb,
  normalizeMarketplaceProductInput,
  normalizeNeonConnectionString,
  normalizeNoleggioPricingCore,
  normalizeNullableId,
  normalizeNumber,
  normalizeProductCondizione,
  normalizeReviewCreatedAt,
  normalizeTextArray,
  parseCompanySaleProductInputCore,
  parseCsvRows,
  parseImageDataUrlCore,
  parseImportPayload,
  parsePlatformReviewInputCore,
  parseReviewRatingValue,
  parseZonaComuneProvinciaCore,
  resolveAnnuncioCategoryCore,
  resolveAziendaLocaleAndCountryCore,
  resolveLocationSearchParamsCore,
  resolveOrderCreatedAtExpr,
  resolveProductCategoryNodeCore,
  resolveSelectCreatedAtExpr,
  SUPPORTED_CATEGORY_LOCALES,
  normalizeTranslationsJsonCore,
  sanitizePgError,
  searchLocationsNominatimCore,
  slugifyCategorySegmentCore,
  slugifyNegozioName,
  normalizeTipoVenditoreCore,
  normalizeConsegnaCore,
  normalizeQuantitaCore,
  normalizeOptionalAziendaIdCore,
  sanitizeShopLogoUrlCore,
  mapNegozioRow,
  validateItalianPartitaIvaCore,
  validateRegistrationTaxIdCore,
} from "./neon-core.ts";

export {
  ALLOWED_IMPORT_TABLES,
  AZIENDA_HERO_SUMMARY_COLUMNS,
  type AllowedImportTable,
  CATEGORIE_ANNUNCI_CORE,
  CATEGORY_SYNONYMS_SERVER,
  HOME_CATEGORY_CARD_LIST,
  HOME_CATEGORY_SYNONYM_MAP,
  LEGACY_CATEGORIE_ANNUNCI_KEYS,
  type GeoJsonPoint,
  type LocationSearchResultItem,
  type NeonSchemaMeta,
  type NoleggioModalitaPrezzo,
  type NormalizedMarketplaceProduct,
  type ParsedCompanySaleProduct,
  PRODUCT_CATEGORY_FLAT_CORE,
  PRODUCT_CATEGORY_TREE_CORE,
  PROFILO_PUBLIC_SAFE_COLUMNS,
  PUBLIC_AZIENDA_SQL,
  REGISTERED_AZIENDA_SQL,
  REGISTRATION_TERMS_VERSION,
  NEON_CREATED_AT_MIGRATION_STATEMENTS,
  REQUIRED_SCHEMA_COLUMNS,
  resolveOrderCreatedAtExpr,
  resolveSelectCreatedAtExpr,
  SERVICE_CATEGORIES_CORE,
  SERVICE_CATEGORY_CATALOG_CORE,
  SERVICE_SUBCATEGORIES_CORE,
  TIPI_ANNUNCI_CORE,
  adaptArrayForColumn,
  adaptIdForColumn,
  aggregateCategoryCounts,
  buildGeocodeQueryCandidates,
  buildOrderedAnnunciMetaCore,
  buildPreventivoFromRichiestaCore,
  buildProductTreeFromRowsCore,
  buildSchemaMetaFromInfoRows,
  buildServiceCatalogFromRowsCore,
  getNotificationDedupeModeCore,
  QUOTES_DASHBOARD_LINK,
  expandCategorySynonymsServer,
  extractRequestAuditContextCore,
  extractStarRatingFromText,
  filterAndSortAziendeCore,
  flattenProductCategoryTreeCore,
  geocodeAddressNominatimCore,
  getAnnuncioCategoryFilterTermsCore,
  getLegacySubcategoryCompatSqlCore,
  getNeonConnectionString,
  hasAllRequiredSchemaColumns,
  hasOptionalShopColumns,
  hasOptionalTableColumn,
  isAllowedImportTable,
  isCompanyProfiloRow,
  isImportedOrUnclaimedRow,
  isIntegerColumn,
  isJsonColumn,
  isLikelyPecAddress,
  isNeonQuotaErrorCore,
  isUuidColumn,
  isValidAnnuncioCategory,
  isValidOptionalEmailCore,
  validateAndNormalizeRegistrationPhoneCore,
  isValidUuid,
  mapAziendaRow,
  mapCompanyReviewRow,
  mapPlatformReviewRow,
  normalizeAdminReviewStatusFilter,
  mapInterventoRow,
  mapMercatinoRow,
  mapNegozioRow,
  mapMessaggioRow,
  normalizeConsegnaCore,
  normalizeQuantitaCore,
  normalizeOptionalAziendaIdCore,
  normalizeTipoVenditoreCore,
  sanitizeShopLogoUrlCore,
  slugifyNegozioName,
  mapPrenotazioneRow,
  mapProdottoMarketplaceRow,
  mapProfiloRow,
  mapProfiloToAziendaFallback,
  mapRichiestaRow,
  mapRispostaRow,
  matchesAziendaZoneCore,
  mergeAziendeWithProfiliFallback,
  newUuidOrHex,
  normalizeBoolean,
  normalizeCompanyEmailAndPec,
  buildAdminNewCompanyWhatsAppMessage,
  notifyAdminNewCompanyWhatsApp,
  normalizeDuplicateTitleKeyCore,
  normalizeGeoLocationPoint,
  normalizeImportRow,
  normalizeIvaInclusaCore,
  normalizeJsonb,
  normalizeMarketplaceProductInput,
  normalizeNoleggioPricingCore,
  normalizeNullableId,
  normalizeNumber,
  normalizeProductCondizione,
  normalizeReviewCreatedAt,
  normalizeTextArray,
  parseCompanySaleProductInputCore,
  parseCsvRows,
  parseImageDataUrlCore,
  parseImportPayload,
  parsePlatformReviewInputCore,
  parseReviewRatingValue,
  parseZonaComuneProvinciaCore,
  resolveAnnuncioCategoryCore,
  resolveAziendaLocaleAndCountryCore,
  resolveLocationSearchParamsCore,
  resolveProductCategoryNodeCore,
  SUPPORTED_CATEGORY_LOCALES,
  normalizeTranslationsJsonCore,
  sanitizePgError,
  searchLocationsNominatimCore,
  slugifyCategorySegmentCore,
  validateItalianPartitaIvaCore,
  validateRegistrationTaxIdCore,
};

let pool: Pool | null = null;
let schemaReady = false;
let schemaInitPromise: Promise<void> | null = null;
let cachedSchemaMeta: NeonSchemaMeta | null = null;
const NEON_QUOTA_COOLDOWN_MS = 60_000;
let quotaBlockedUntilMs = 0;

function createQuotaCooldownError() {
  const err: any = new Error("Quota temporanea database Neon raggiunta. Riprova tra poco.");
  err.status = 402;
  err.code = "NEON_QUOTA_EXCEEDED";
  return err;
}

function recordQuotaErrorIfNeeded(err: any) {
  if (isNeonQuotaErrorCore(err)) {
    quotaBlockedUntilMs = Date.now() + NEON_QUOTA_COOLDOWN_MS;
    if (err && typeof err === "object") {
      err.status = 402;
    }
    return true;
  }
  return false;
}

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
  const tables = Array.from(new Set([...Object.keys(REQUIRED_SCHEMA_COLUMNS), "negozi"]));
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
  if (Date.now() < quotaBlockedUntilMs) {
    throw createQuotaCooldownError();
  }
  const p = getPool();
  if (!p) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  await ensureNeonSchema();
  try {
    return await executeWithTimeout(() => p.query<T>(text, params), NEON_QUERY_TIMEOUT_MS, "Neon query");
  } catch (err: any) {
    if (recordQuotaErrorIfNeeded(err)) {
      throw err;
    }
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

export async function neonQueryRaw<T extends QueryResultRow = any>(
  text: string,
  params: any[] = []
): Promise<QueryResult<T>> {
  if (Date.now() < quotaBlockedUntilMs) {
    throw createQuotaCooldownError();
  }
  const p = getPool();
  if (!p) {
    throw new Error("Database Neon non configurato (variabile NEON_DATABASE_URL / DATABASE_URL mancante).");
  }
  try {
    return await executeWithTimeout(() => p.query<T>(text, params), NEON_QUERY_TIMEOUT_MS, "Neon raw query");
  } catch (err: any) {
    recordQuotaErrorIfNeeded(err);
    throw err;
  }
}

export async function withNeonTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  if (Date.now() < quotaBlockedUntilMs) {
    throw createQuotaCooldownError();
  }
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
    recordQuotaErrorIfNeeded(err);
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureNeonSchema(): Promise<void> {
  if (schemaReady) return;
  if (Date.now() < quotaBlockedUntilMs) {
    throw createQuotaCooldownError();
  }
  if (schemaInitPromise) return schemaInitPromise;

  const p = getPool();
  if (!p) return;

  schemaInitPromise = (async () => {
    for (const stmt of NEON_SCHEMA_STATEMENTS) {
      try {
        await p.query(stmt);
      } catch (err: any) {
        if (recordQuotaErrorIfNeeded(err)) {
          throw err;
        }
        const code = String(err?.code || "").toUpperCase();
        // Ignora errori DDL innocui/idempotenti su tabelle legacy pre-esistenti o privilegi ristretti
        if (code === "42701" || code === "42P07" || code === "42710" || code === "42P16" || code === "23505") {
          continue;
        }
        if (code === "42501" || code === "55P03" || code === "57014") {
          console.warn("[Neon Schema] Statement DDL saltato (non bloccante):", {
            code,
            message: String(err?.message || "").slice(0, 180),
          });
          continue;
        }
        throw err;
      }
    }
    await refreshSchemaMeta(p);
    schemaReady = true;
  })().catch((err) => {
    recordQuotaErrorIfNeeded(err);
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}

export function resetSchemaCacheForTests() {
  schemaReady = false;
  schemaInitPromise = null;
  cachedSchemaMeta = null;
  quotaBlockedUntilMs = 0;
}

export async function importRowsIntoNeon(
  table: AllowedImportTable,
  rawRows: Array<Record<string, any>>,
  mode: "upsert" | "skip" = "upsert",
  rowOverrides?: Record<string, { email?: string; pec?: string }>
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
      const base = normalizeImportRow(table, r);
      const ov = rowOverrides?.[String(idx)];
      if (table === "aziende" && ov && typeof ov === "object") {
        const nextEmail = ov.email !== undefined ? String(ov.email || "").trim().toLowerCase() : base.email;
        const nextPec = ov.pec !== undefined ? String(ov.pec || "").trim().toLowerCase() : base.pec;
        if (!isValidOptionalEmailCore(nextEmail)) {
          throw new Error(`Email ordinaria non valida: "${nextEmail}".`);
        }
        if (!isValidOptionalEmailCore(nextPec)) {
          throw new Error(`Email PEC non valida: "${nextPec}".`);
        }
        base.email = nextEmail;
        base.pec = nextPec;
      }
      return base;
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

    const azIds = Array.from(
      new Set(normalized.filter((r) => !r.venditore_privato && r.azienda_id).map((r) => String(r.azienda_id).trim()))
    );
    if (azIds.length > 0) {
      try {
        const azRes = await neonQuery(
          `SELECT id, nome, telefono, whatsapp, email, zone, owner_id, verified, verificata, is_verified
           FROM aziende WHERE id::text = ANY($1::text[])`,
          [azIds]
        );
        const byAzId = new Map<string, any>();
        for (const az of azRes.rows) {
          if (az?.id) byAzId.set(String(az.id).trim(), az);
        }
        for (const row of normalized) {
          if (row.venditore_privato || !row.azienda_id) continue;
          const az = byAzId.get(String(row.azienda_id).trim());
          if (!az) continue;
          if (!row.azienda_nome) row.azienda_nome = String(az.nome || "").trim();
          row.azienda_verified = Boolean(az.is_verified ?? az.verificata ?? az.verified ?? row.azienda_verified);
          const azPhone = String(az.telefono || "").trim();
          const azWa = String(az.whatsapp || az.telefono || "").trim();
          const azEmail = String(az.email || "").trim().toLowerCase();
          if (!row.azienda_telefono) row.azienda_telefono = azPhone;
          if (!row.telefono_whatsapp) row.telefono_whatsapp = azWa;
          if (!row.contatto_telefono) row.contatto_telefono = row.telefono_whatsapp || azPhone;
          if (!row.email_contatto) row.email_contatto = azEmail;
          if (!row.zona && Array.isArray(az.zone) && az.zone[0]) row.zona = String(az.zone[0]).trim();
          if (!row.comune && row.zona) row.comune = row.zona;
          if (!row.owner_id && az.owner_id) row.owner_id = String(az.owner_id).trim();
        }
      } catch {
        // fallback silenzioso
      }
    }
  }

  async function storeDataUrlInBlobs(client: PoolClient, rawUrl: unknown, prefix: string, ownerId = "import"): Promise<string | null> {
    const str = String(rawUrl || "").trim();
    if (!str) return null;
    const parsed = parseImageDataUrlCore(str);
    if (!parsed) return str;
    const hexId = newUuidOrHex().replace(/[^a-zA-Z0-9]/g, "").slice(0, 24) || `${Date.now()}`;
    const blobPath = `casalavoripro/${prefix}/${hexId}.${parsed.ext}`;
    const fname = `media-${hexId.slice(0, 8)}.${parsed.ext}`;
    const createdAt = new Date().toISOString();
    await client.query(
      `INSERT INTO file_blobs (path, owner_id, content_type, filename, data_base64, size_bytes, is_public, is_deleted, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, FALSE, $7::timestamptz)
       ON CONFLICT (path) DO NOTHING`,
      [blobPath, ownerId || "import", parsed.mime, fname, parsed.base64, parsed.sizeBytes, createdAt]
    );
    return `/api/files/${blobPath}`;
  }

  return withNeonTransaction(async (client) => {
    let imported = 0;
    let skipped = 0;
    const seenMercKeys = new Set<string>();

    if (table === "mercatino") {
      try {
        const existingRes = await client.query(
          `SELECT titolo, azienda_id::text AS azienda_id, LOWER(COALESCE(azienda_nome, '')) AS azienda_nome, owner_id::text AS owner_id FROM mercatino`
        );
        for (const r of existingRes.rows) {
          const tKey = normalizeDuplicateTitleKeyCore(r.titolo);
          if (!tKey) continue;
          const scopeKey = String(r.azienda_id || r.azienda_nome || r.owner_id || "global").trim().toLowerCase();
          seenMercKeys.add(`${scopeKey}::${tKey}`);
        }
      } catch {
        // ignore if mercatino is empty
      }
    }

    for (const row of normalized) {
      if (table === "aziende") {
        const azOwner = String(row.owner_id || row.id || "import");
        if (row.logo_url) {
          row.logo_url = await storeDataUrlInBlobs(client, row.logo_url, `logo/${row.id}`, azOwner);
        }
        if (Array.isArray(row.foto) && row.foto.length > 0) {
          const nextFoto: any[] = [];
          for (const f of row.foto) {
            if (typeof f === "string") {
              const extUrl = await storeDataUrlInBlobs(client, f, `gallery/${row.id}`, azOwner);
              if (extUrl) nextFoto.push({ id: newUuidOrHex(), path: extUrl, filename: "foto.webp", created_at: row.created_at });
            } else if (f && typeof f === "object" && f.path) {
              const extUrl = await storeDataUrlInBlobs(client, f.path, `gallery/${row.id}`, azOwner);
              if (extUrl) nextFoto.push({ ...f, path: extUrl });
            }
          }
          row.foto = nextFoto;
        }
      } else if (table === "mercatino") {
        const tKey = normalizeDuplicateTitleKeyCore(row.titolo);
        const scopeKey = String(row.azienda_id || row.azienda_nome || row.owner_id || "global").trim().toLowerCase();
        const dupKey = `${scopeKey}::${tKey}`;
        if (!tKey || seenMercKeys.has(dupKey)) {
          skipped++;
          continue;
        }
        seenMercKeys.add(dupKey);
        const azFolder = String(row.azienda_id || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
        const owner = String(row.owner_id || "import");
        if (row.immagine_url) {
          row.immagine_url = await storeDataUrlInBlobs(client, row.immagine_url, `noleggio/${azFolder}`, owner);
        }
        if (Array.isArray(row.foto) && row.foto.length > 0) {
          const nextFoto: any[] = [];
          for (const f of row.foto) {
            if (typeof f === "string") {
              const extUrl = await storeDataUrlInBlobs(client, f, `noleggio/${azFolder}`, owner);
              if (extUrl) nextFoto.push({ id: newUuidOrHex(), path: extUrl, filename: "foto.webp", created_at: row.created_at });
            } else if (f && typeof f === "object" && f.path) {
              const extUrl = await storeDataUrlInBlobs(client, f.path, `noleggio/${azFolder}`, owner);
              if (extUrl) nextFoto.push({ ...f, path: extUrl });
            }
          }
          row.foto = nextFoto;
          if (!row.immagine_url && nextFoto[0]?.path) row.immagine_url = nextFoto[0].path;
        }
      }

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
