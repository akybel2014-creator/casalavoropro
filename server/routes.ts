import express from "express";
import crypto from "crypto";
import multer from "multer";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import {
  invalidateListingTranslationsCache,
  localizeListingItemsForRead,
  resolveRequestTranslationLang,
  translateListingToItalianSilently,
} from "./translate.ts";
import {
  db,
  newId,
  nowIso,
  hashPassword,
  verifyPassword,
  haversineKm,
  cleanUser,
  cleanAzienda,
  getPublicAziendeStore,
  isPublicAziendaDoc,
  isRegisteredAziendaDoc,
  aziendaForUser,
  proStatus,
  notify,
  notifyAdmins,
  setAuthCookies,
  getUserFromRequest,
  requireAuth,
  requireRoles,
  JWT_SECRET,
  CATEGORIE_ANNUNCI,
  TIPI_ANNUNCI,
  UNITA_ANNUNCI,
  STATI_USATO,
  TIPI_CONTRATTO,
  type AuthedRequest,
  type FotoEntry,
  type LeadDoc,
} from "./store.ts";
import {
  ALLOWED_IMPORT_TABLES,
  AZIENDA_HERO_SUMMARY_COLUMNS,
  CATEGORY_SYNONYMS_SERVER,
  PROFILO_PUBLIC_SAFE_COLUMNS,
  REGISTERED_AZIENDA_SQL,
  SERVICE_CATEGORIES_CORE,
  SERVICE_CATEGORY_CATALOG_CORE,
  SERVICE_SUBCATEGORIES_CORE,
  adaptArrayForColumn,
  adaptIdForColumn,
  aggregateCategoryCounts,
  buildOrderedAnnunciMetaCore,
  ensureNeonSchema,
  expandCategorySynonymsServer,
  extractStarRatingFromText,
  filterAndSortAziendeCore,
  geocodeAddressNominatimCore,
  getAnnuncioCategoryFilterTermsCore,
  getLegacySubcategoryCompatSqlCore,
  getNeonConnectionString,
  getNeonSchemaMeta,
  hasOptionalShopColumns,
  importRowsIntoNeon,
  isAllowedImportTable,
  isCompanyProfiloRow,
  isIntegerColumn,
  isJsonColumn,
  QUOTES_DASHBOARD_LINK,
  buildPreventivoFromRichiestaCore,
  getNotificationDedupeModeCore,
  isNeonConfigured,
  isNeonQuotaErrorCore,
  isValidAnnuncioCategory,
  isValidOptionalEmailCore,
  isValidUuid,
  validateAndNormalizeRegistrationPhoneCore,
  mapAziendaRow,
  mapCompanyReviewRow,
  mapInterventoRow,
  mapMercatinoRow,
  mapNegozioRow,
  mapMessaggioRow,
  mapPlatformReviewRow,
  mapPrenotazioneRow,
  mapProdottoMarketplaceRow,
  mapProfiloRow,
  mapProfiloToAziendaFallback,
  mapRichiestaRow,
  mapRispostaRow,
  matchesAziendaZoneCore,
  mergeAziendeWithProfiliFallback,
  neonQuery,
  neonQueryRaw,
  newUuidOrHex,
  normalizeCompanyEmailAndPec,
  normalizeConsegnaCore,
  notifyAdminNewCompanyWhatsApp,
  normalizeDuplicateTitleKeyCore,
  normalizeGeoLocationPoint,
  normalizeImportRow,
  normalizeIvaInclusaCore,
  normalizeJsonb,
  normalizeMarketplaceProductInput,
  normalizeNoleggioPricingCore,
  normalizeNullableId,
  normalizeOptionalAziendaIdCore,
  normalizeProductCondizione,
  normalizeQuantitaCore,
  normalizeReviewCreatedAt,
  normalizeTextArray,
  normalizeTipoVenditoreCore,
  parseCompanySaleProductInputCore,
  parseImageDataUrlCore,
  parseImportPayload,
  parsePlatformReviewInputCore,
  parseReviewRatingValue,
  parseZonaComuneProvinciaCore,
  resolveAnnuncioCategoryCore,
  resolveAziendaLocaleAndCountryCore,
  resolveOrderCreatedAtExpr,
  resolveProductCategoryNodeCore,
  resolveSelectCreatedAtExpr,
  sanitizePgError,
  sanitizeShopLogoUrlCore,
  searchLocationsNominatimCore,
  slugifyNegozioName,
  type GeoJsonPoint,
  type NormalizedMarketplaceProduct,
  type ParsedCompanySaleProduct,
  REGISTRATION_TERMS_VERSION,
  extractRequestAuditContextCore,
  validateItalianPartitaIvaCore,
  validateRegistrationTaxIdCore,
  withNeonTransaction,
} from "./db.ts";
import { getAdminImportKey, serverEnv } from "./env.ts";
import { INDEXNOW_ENDPOINT, isValidIndexNowKey, submitIndexNowUrls } from "./indexnow.ts";
import {
  generateTemporaryPassword,
  isValidEmail,
  resolveBaseAppOrigin,
  resolveImpostaPasswordUrl,
  resolveLoginUrl,
  sendActivationLinkEmail,
  sendPlatformReviewInviteEmail,
  sendReviewRequestEmail,
  sendTestEmail,
  sendWelcomeCredentialsEmail,
  sha256Hex,
} from "./email.ts";
import { getMediaHealthStatus } from "./media.ts";
import {
  fetchPublicProductMetaFromDb,
  fetchPublicServiceMetaFromDb,
  handleAdminCreateCategory,
  handleAdminDeleteCategory,
  handleAdminGetCategories,
  handleAdminSyncServiceCategories,
  handleAdminUpdateCategory,
} from "./admin-categories.ts";
import {
  handleAdminCreateReviewInvite,
  handleAdminListReviewInvites,
  handleAdminRevokeReviewInvite,
  handlePublicGetReviewInvite,
  handlePublicSubmitReviewInvite,
  resolveCanonicalPublicOrigin,
  resolveSafeCompanyLogo,
} from "./review-invites.ts";
import {
  buildPlatformReviewInviteSharePayload,
  derivePrivatoDisplayName,
  handleAdminCreatePlatformReviewInvite,
  handlePublicGetPlatformReviewInvite,
  handlePublicSubmitPlatformReviewInvite,
  normalizeInviteExpiryDays,
  signPlatformReviewInviteToken,
  verifyPlatformReviewInviteToken,
} from "./platform-review-invites.ts";
import {
  fetchActiveServiceCategoryNames,
  handleGetCategorie,
  handlePostCategorie,
  invalidateCategorieCache,
} from "./categorie-api.ts";

export const apiRouter = express.Router();

// Idra in memoria gli utenti/aziende autenticati presenti su Neon PostgreSQL
apiRouter.use(async (req, _res, next) => {
  if (!isNeonConfigured()) {
    next();
    return;
  }
  try {
    let token = "";
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.access_token) {
      token = req.cookies.access_token;
    } else if (typeof (req.query as any)?.token === "string") {
      token = String((req.query as any).token).trim();
    }
    if (!token) {
      next();
      return;
    }
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; type?: string };
    if (payload.type && payload.type !== "access") {
      next();
      return;
    }
    const { rows } = await neonQuery(
      `SELECT * FROM profili WHERE id::text = $1 LIMIT 1`,
      [payload.sub]
    );
    const existingIdx = db.users.findIndex((u) => u.id === payload.sub);
    if (rows[0]) {
      const mapped = mapProfiloRow(rows[0])!;
      const hydratedUser = {
        ...mapped,
        password_hash: rows[0].password_hash,
      };
      if (existingIdx >= 0) {
        db.users[existingIdx] = hydratedUser;
      } else {
        db.users.push(hydratedUser);
      }
    } else if (existingIdx >= 0) {
      db.users.splice(existingIdx, 1);
    }
    if (!db.aziende.some((a) => a.owner_id === payload.sub)) {
      let { rows: azRows } = await neonQuery(
        `SELECT * FROM aziende WHERE owner_id::text = $1 ORDER BY created_at DESC LIMIT 1`,
        [payload.sub]
      );
      if (!azRows[0]) {
        const userRec = db.users.find((u) => u.id === payload.sub);
        const userEmail = String(userRec?.email || "").trim().toLowerCase();
        if (userEmail) {
          const emailAz = await neonQuery(
            `SELECT * FROM aziende WHERE LOWER(COALESCE(email, '')) = $1 ORDER BY created_at DESC LIMIT 1`,
            [userEmail]
          );
          if (emailAz.rows[0]) {
            azRows = emailAz.rows;
            if (!emailAz.rows[0].owner_id) {
              await neonQuery(
                `UPDATE aziende SET owner_id = $1, is_claimed = TRUE WHERE id::text = $2`,
                [payload.sub, String(emailAz.rows[0].id)]
              ).catch(() => {});
              azRows[0] = { ...azRows[0], owner_id: payload.sub, is_claimed: true };
            }
          }
        }
      }
      if (azRows[0]) {
        db.aziende.push(mapAziendaRow(azRows[0], false));
      }
    }
  } catch {
    /* token assente o scaduto: gestito dai middleware successivi */
  }
  next();
});

async function resolveAziendaForUserExpress(user: {
  id: string;
  email?: string;
  name?: string;
  role?: string;
  telefono?: string;
  avatar_url?: string | null;
  created_at?: string;
}): Promise<{ rawRow: any | null; mapped: any | null; isSyntheticProfilo: boolean }> {
  const userId = String(user?.id || "").trim();
  const userEmail = String(user?.email || "").trim().toLowerCase();

  if (isNeonConfigured()) {
    try {
      const ownerRes = await neonQuery(
        `SELECT * FROM aziende WHERE owner_id::text = $1 ORDER BY created_at DESC LIMIT 1`,
        [userId]
      );
      if (ownerRes.rows[0]) {
        return {
          rawRow: ownerRes.rows[0],
          mapped: mapAziendaRow(ownerRes.rows[0], false),
          isSyntheticProfilo: false,
        };
      }
      if (userEmail) {
        const emailRes = await neonQuery(
          `SELECT * FROM aziende WHERE LOWER(COALESCE(email, '')) = $1 ORDER BY created_at DESC LIMIT 1`,
          [userEmail]
        );
        if (emailRes.rows[0]) {
          let row = emailRes.rows[0];
          if (!row.owner_id) {
            await neonQuery(
              `UPDATE aziende SET owner_id = $1, is_claimed = TRUE WHERE id::text = $2`,
              [userId, String(row.id)]
            ).catch(() => {});
            row = { ...row, owner_id: userId, is_claimed: true };
          }
          return {
            rawRow: row,
            mapped: mapAziendaRow(row, false),
            isSyntheticProfilo: false,
          };
        }
      }
      if (user.role === "azienda") {
        const profRes = await neonQuery(
          `SELECT id, email, name, role, telefono, avatar_url, suspended, created_at
           FROM profili WHERE id::text = $1 LIMIT 1`,
          [userId]
        ).catch(() => ({ rows: [] as any[] }));
        const profRow = profRes.rows[0] || {
          id: userId,
          email: userEmail,
          name: user.name || "",
          role: user.role,
          telefono: user.telefono || "",
          avatar_url: user.avatar_url || null,
          suspended: false,
          created_at: user.created_at || nowIso(),
        };
        return {
          rawRow: null,
          mapped: mapProfiloToAziendaFallback(profRow, false),
          isSyntheticProfilo: true,
        };
      }
    } catch {
      /* fallback in-memory sotto */
    }
  }

  let memAz = db.aziende.find((a) => a.owner_id === userId);
  if (!memAz && userEmail) {
    memAz = db.aziende.find((a) => String(a.email || "").trim().toLowerCase() === userEmail);
    if (memAz && !memAz.owner_id) {
      memAz.owner_id = userId;
    }
  }
  if (memAz) {
    return { rawRow: memAz, mapped: cleanAzienda(memAz), isSyntheticProfilo: false };
  }
  if (user.role === "azienda") {
    return {
      rawRow: null,
      mapped: mapProfiloToAziendaFallback(
        {
          id: userId,
          email: userEmail,
          name: user.name || "",
          role: "azienda",
          telefono: user.telefono || "",
          avatar_url: user.avatar_url || null,
          suspended: false,
          created_at: user.created_at || nowIso(),
        },
        false
      ),
      isSyntheticProfilo: true,
    };
  }
  return { rawRow: null, mapped: null, isSyntheticProfilo: false };
}

async function ensureRealAziendaRowForUserExpress(user: {
  id: string;
  email?: string;
  name?: string;
  role?: string;
  telefono?: string;
  avatar_url?: string | null;
  created_at?: string;
}) {
  const resolved = await resolveAziendaForUserExpress(user);
  if (resolved.rawRow && !resolved.isSyntheticProfilo) {
    return resolved.rawRow;
  }
  if (!resolved.isSyntheticProfilo || !resolved.mapped) {
    return null;
  }
  const s = resolved.mapped;
  if (isNeonConfigured()) {
    const cleanEmail = String(s.email || user.email || "").trim().toLowerCase();
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const azId = adaptIdForColumn(schemaMeta, "aziende", "id", undefined, { allowNull: false, generateIfEmpty: true })!;
      const ownerVal = adaptIdForColumn(schemaMeta, "aziende", "owner_id", user.id, { allowNull: false });
      const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", Array.isArray(s.categorie) ? s.categorie : []);
      const subParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", Array.isArray(s.sottocategorie) ? s.sottocategorie : []);
      const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", Array.isArray(s.zone) ? s.zone : []);
      const createdAt = nowIso();
      const inserted = await neonQuery(
        `INSERT INTO aziende (
           id, owner_id, nome, email, telefono, descrizione, categorie, sottocategorie, zone,
           created_by_admin, is_claimed, verified, verificato, verificata, is_verified,
           verification_status, verified_at, piano, plan, is_premium, subscription_status,
           founder50, attivo, suspended, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7${catParam.cast}, $8${subParam.cast}, $9${zoneParam.cast},
           FALSE, TRUE, FALSE, FALSE, FALSE, FALSE,
           'pending', NULL, 'free', 'free', FALSE, 'none',
           FALSE, TRUE, FALSE, $10::timestamptz
         ) RETURNING *`,
        [
          azId,
          ownerVal,
          s.nome || user.name || "Azienda",
          cleanEmail,
          s.telefono || user.telefono || "",
          s.descrizione || "",
          catParam.value,
          subParam.value,
          zoneParam.value,
          createdAt,
        ]
      );
      const row = inserted.rows[0] || null;
      if (row) {
        db.aziende.push(mapAziendaRow(row, false) as any);
      }
      return row;
    } catch {
      const existing = await neonQuery(
        `SELECT * FROM aziende
         WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(COALESCE(email, '')) = $2)
         ORDER BY (CASE WHEN owner_id::text = $1 THEN 0 ELSE 1 END), created_at DESC
         LIMIT 1`,
        [String(user.id || "").trim(), cleanEmail]
      ).catch(() => ({ rows: [] as any[] }));
      return existing.rows[0] || null;
    }
  }

  let memAz = aziendaForUser(user.id);
  if (!memAz) {
    memAz = { ...s, id: newId(), owner_id: user.id };
    db.aziende.push(memAz!);
  }
  return memAz;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function handleAnyUpload(req: express.Request, res: express.Response, next: express.NextFunction) {
  upload.any()(req, res, (err: any) => {
    if (err) {
      res.status(400).json({ detail: err?.message || "Errore durante il caricamento del file." });
      return;
    }
    next();
  });
}

function extractUploadedImageFiles(req: express.Request): Express.Multer.File[] {
  const raw = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : req.file ? [req.file] : [];
  return raw.filter((f) => f && (f.fieldname === "files" || f.fieldname === "file" || f.fieldname === "foto" || String(f.mimetype || "").startsWith("image/")));
}

const ALLOWED_IMG_MIMES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/x-png": "png",
  "image/webp": "webp",
};

function resolveUploadedImageMime(mime?: string, filename?: string): string | null {
  const cleanMime = String(mime || "").split(";")[0].trim().toLowerCase();
  if (ALLOWED_IMG_MIMES[cleanMime]) {
    if (cleanMime === "image/jpg" || cleanMime === "image/pjpeg") return "image/jpeg";
    if (cleanMime === "image/x-png") return "image/png";
    return cleanMime;
  }
  const cleanName = String(filename || "").trim().toLowerCase();
  if (cleanName.endsWith(".jpg") || cleanName.endsWith(".jpeg")) return "image/jpeg";
  if (cleanName.endsWith(".png")) return "image/png";
  if (cleanName.endsWith(".webp")) return "image/webp";
  return null;
}

function storeUploadedFile(ownerId: string, prefix: string, buffer: Buffer, mimeType: string, filename: string, isPublic = true): FotoEntry {
  const normalizedMime = resolveUploadedImageMime(mimeType, filename) || "image/jpeg";
  const ext = ALLOWED_IMG_MIMES[normalizedMime] || "jpg";
  const id = newId();
  const path = `casalavoripro/${prefix}/${id}.${ext}`;
  const created_at = nowIso();
  db.files.set(path, {
    path,
    data: buffer,
    content_type: normalizedMime,
    owner_id: ownerId,
    is_deleted: false,
    is_public: isPublic,
    created_at,
  });
  return { id, path, filename: filename || `foto.${ext}`, created_at };
}

async function storeUploadedFilePersistent(
  ownerId: string,
  prefix: string,
  buffer: Buffer,
  mimeType: string,
  filename: string,
  isPublic = true
): Promise<FotoEntry> {
  const entry = storeUploadedFile(ownerId, prefix, buffer, mimeType, filename, isPublic);
  if (isNeonConfigured()) {
    const stored = db.files.get(entry.path);
    const contentType = stored?.content_type || "image/jpeg";
    await neonQuery(
      `INSERT INTO file_blobs (path, owner_id, content_type, filename, data_base64, size_bytes, is_public, is_deleted, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, $8::timestamptz)
       ON CONFLICT (path) DO UPDATE SET
         content_type = EXCLUDED.content_type,
         filename = EXCLUDED.filename,
         data_base64 = EXCLUDED.data_base64,
         size_bytes = EXCLUDED.size_bytes,
         is_public = EXCLUDED.is_public,
         is_deleted = FALSE`,
      [entry.path, ownerId, contentType, entry.filename, buffer.toString("base64"), buffer.length, isPublic, entry.created_at]
    );
  }
  return entry;
}

async function markFileDeletedPersistent(filePath: string) {
  const raw = String(filePath || "").trim();
  if (!raw) return;
  const cleanPath = raw.replace(/^\/?api\/files\//i, "").trim();
  if (!cleanPath) return;
  const stored = db.files.get(cleanPath);
  if (stored) stored.is_deleted = true;
  if (isNeonConfigured()) {
    await neonQuery(`UPDATE file_blobs SET is_deleted = TRUE WHERE path = $1`, [cleanPath]).catch(() => {});
  }
}

async function externalizeImageDataUrlExpress(
  rawUrl: unknown,
  ownerId: string,
  prefix: string,
  filenameHint = "media.webp"
): Promise<string | null> {
  const str = String(rawUrl || "").trim();
  if (!str) return null;
  const parsed = parseImageDataUrlCore(str);
  if (!parsed) return str;
  const buf = Buffer.from(parsed.base64, "base64");
  const baseHint = String(filenameHint || "media").replace(/\.[^/.]+$/, "") || "media";
  const entry = await storeUploadedFilePersistent(
    ownerId || "admin",
    prefix,
    buf,
    parsed.mime,
    `${baseHint}.${parsed.ext}`,
    true
  );
  return `/api/files/${entry.path}`;
}

async function externalizeFotoArrayExpress(
  rawFoto: unknown,
  ownerId: string,
  prefix: string
): Promise<FotoEntry[]> {
  const list = normalizeJsonb(rawFoto, [], "foto");
  const out: FotoEntry[] = [];
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (typeof f === "string") {
      const extUrl = await externalizeImageDataUrlExpress(f, ownerId, prefix, `foto-${i + 1}`);
      if (extUrl) {
        out.push({ id: newId(), path: extUrl, filename: `foto-${i + 1}.webp`, created_at: nowIso() });
      }
      continue;
    }
    if (f && typeof f === "object") {
      const rawPath = String(f.path || f.url || "").trim();
      if (!rawPath) continue;
      const extUrl = await externalizeImageDataUrlExpress(rawPath, ownerId, prefix, String(f.filename || `foto-${i + 1}`));
      if (extUrl) {
        out.push({
          id: String(f.id || newId()),
          path: extUrl,
          filename: String(f.filename || `foto-${i + 1}.webp`),
          created_at: String(f.created_at || nowIso()),
        });
      }
    }
  }
  return out;
}

async function findDuplicateMercatinoExpress(opts: {
  titolo: string;
  aziendaId?: string | null;
  ownerId?: string | null;
  aziendaNome?: string | null;
  excludeId?: string | null;
}): Promise<boolean> {
  const targetKey = normalizeDuplicateTitleKeyCore(opts.titolo);
  if (!targetKey) return false;
  const azId = String(opts.aziendaId || "").trim();
  const ownerId = String(opts.ownerId || "").trim();
  const azNome = String(opts.aziendaNome || "").trim().toLowerCase();
  const excludeId = String(opts.excludeId || "").trim();

  if (isNeonConfigured()) {
    const clauses: string[] = [];
    const params: any[] = [];
    let pIdx = 1;
    if (azId) {
      clauses.push(`m.azienda_id::text = $${pIdx++}`);
      params.push(azId);
    }
    if (ownerId) {
      clauses.push(`m.owner_id::text = $${pIdx++}`);
      params.push(ownerId);
    }
    if (!azId && !ownerId && azNome) {
      clauses.push(`LOWER(COALESCE(m.azienda_nome, '')) = $${pIdx++}`);
      params.push(azNome);
    }
    if (clauses.length === 0) return false;
    const { rows } = await neonQuery(
      `SELECT m.id::text AS id, m.titolo FROM mercatino m WHERE (${clauses.join(" OR ")})`,
      params
    );
    for (const r of rows) {
      if (excludeId && String(r.id) === excludeId) continue;
      if (normalizeDuplicateTitleKeyCore(r.titolo) === targetKey) return true;
    }
    if (azId) {
      const { rows: pmRows } = await neonQuery(
        `SELECT pm.id, pm.titolo FROM prodotti_marketplace pm WHERE pm.azienda_id::text = $1`,
        [azId]
      ).catch(() => ({ rows: [] as any[] }));
      for (const r of pmRows) {
        if (excludeId && `pm-${r.id}` === excludeId) continue;
        if (normalizeDuplicateTitleKeyCore(r.titolo) === targetKey) return true;
      }
    }
    return false;
  }

  return db.annunci.some((a) => {
    if (excludeId && String(a.id) === excludeId) return false;
    if (azId && String(a.azienda_id || "") !== azId) return false;
    if (!azId && ownerId && String(a.owner_id || "") !== ownerId) return false;
    if (!azId && !ownerId && azNome && String(a.azienda_nome || "").trim().toLowerCase() !== azNome) return false;
    return normalizeDuplicateTitleKeyCore(a.titolo) === targetKey;
  });
}

async function getNotificheRecipientMetaExpress(): Promise<{ hasUtenteId: boolean; recipientExpr: string }> {
  const meta = await getNeonSchemaMeta().catch(() => null);
  const hasUtenteId = Boolean(meta?.notifiche?.utente_id);
  return {
    hasUtenteId,
    recipientExpr: hasUtenteId ? "COALESCE(NULLIF(BTRIM(user_id::text), ''), utente_id::text)" : "user_id::text",
  };
}

async function notifyPersistent(userId: string, titolo: string, testo: string, link = "") {
  const cleanUserId = String(userId || "").trim();
  const cleanTitolo = String(titolo || "").trim();
  const cleanTesto = String(testo || "").trim();
  if (!cleanUserId) return;

  const dedupeMode = getNotificationDedupeModeCore(cleanTitolo);
  const titleLow = cleanTitolo.toLowerCase();
  const textLow = cleanTesto.toLowerCase();

  if (dedupeMode) {
    const dupMem = db.notifiche.some(
      (n) =>
        String(n.user_id || "") === cleanUserId &&
        String(n.titolo || "").trim().toLowerCase() === titleLow &&
        (dedupeMode === "permanent" || String(n.testo || "").trim().toLowerCase() === textLow)
    );
    if (!dupMem) {
      notify(cleanUserId, cleanTitolo, cleanTesto, link);
    }
  } else {
    notify(cleanUserId, cleanTitolo, cleanTesto, link);
  }

  if (isNeonConfigured()) {
    try {
      const { hasUtenteId, recipientExpr } = await getNotificheRecipientMetaExpress();
      if (dedupeMode === "permanent") {
        const dupRes = await neonQuery(
          `SELECT 1 FROM notifiche
           WHERE ${recipientExpr} = $1 AND LOWER(BTRIM(COALESCE(titolo, ''))) = LOWER(BTRIM($2))
           LIMIT 1`,
          [cleanUserId, cleanTitolo]
        );
        if (dupRes.rows.length > 0) return;
      } else if (dedupeMode === "by_text") {
        const dupRes = await neonQuery(
          `SELECT 1 FROM notifiche
           WHERE ${recipientExpr} = $1
             AND LOWER(BTRIM(COALESCE(titolo, ''))) = LOWER(BTRIM($2))
             AND LOWER(BTRIM(COALESCE(testo, ''))) = LOWER(BTRIM($3))
           LIMIT 1`,
          [cleanUserId, cleanTitolo, cleanTesto]
        );
        if (dupRes.rows.length > 0) return;
      }
      if (hasUtenteId) {
        await neonQuery(
          `INSERT INTO notifiche (id, user_id, utente_id, titolo, testo, link, letto, created_at)
           VALUES ($1, $2, $2, $3, $4, $5, FALSE, NOW())`,
          [newUuidOrHex(), cleanUserId, cleanTitolo, cleanTesto, link]
        );
      } else {
        await neonQuery(
          `INSERT INTO notifiche (id, user_id, titolo, testo, link, letto, created_at)
           VALUES ($1, $2, $3, $4, $5, FALSE, NOW())`,
          [newUuidOrHex(), cleanUserId, cleanTitolo, cleanTesto, link]
        );
      }
    } catch {
      // Non bloccare il flusso chiamante se la notifica fallisce
    }
  }
}

async function insertPreventivoFromRichiestaPersistent(input: {
  richiesta_id?: string | null;
  utente_id?: string | null;
  azienda_id?: string | null;
  titolo?: string | null;
  client_name?: string | null;
  categoria?: string | null;
  sottocategoria?: string | null;
  zona?: string | null;
  comune?: string | null;
  provincia?: string | null;
  budget?: unknown;
  descrizione?: string | null;
  foto?: unknown;
}) {
  if (!isNeonConfigured()) return;
  try {
    const colRes = await neonQuery(
      `SELECT column_name, data_type, udt_name, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'preventivi'`
    );
    const cols = new Map<string, { dataType: string; udtName: string; hasDefault: boolean }>();
    for (const r of colRes.rows) {
      const name = String(r?.column_name || "").trim().toLowerCase();
      if (!name) continue;
      cols.set(name, {
        dataType: String(r?.data_type || "").toLowerCase(),
        udtName: String(r?.udt_name || "").toLowerCase(),
        hasDefault: r?.column_default !== null && r?.column_default !== undefined,
      });
    }
    if (cols.size === 0) {
      console.warn("[preventivi] tabella public.preventivi non trovata; sincronizzazione saltata.");
      return;
    }

    const mapped = buildPreventivoFromRichiestaCore(input);

    const execInsert = async (clienteVal: string | null, aziendaVal: string | null) => {
      const entries: Array<[string, string, unknown]> = [];
      const idMeta = cols.get("id");
      if (idMeta && !idMeta.hasDefault) {
        const nextId = isValidUuid(input.richiesta_id) ? String(input.richiesta_id).trim() : newUuidOrHex();
        entries.push(["id", idMeta.udtName === "uuid" ? "::uuid" : "", nextId]);
      }
      if (cols.has("oggetto")) {
        entries.push(["oggetto", "", mapped.oggetto]);
      }
      const clienteMeta = cols.get("cliente_id");
      if (clienteMeta) {
        const safeCliente = clienteVal && isValidUuid(clienteVal) ? clienteVal : null;
        entries.push(["cliente_id", clienteMeta.udtName === "uuid" ? "::uuid" : "", safeCliente]);
      }
      const azMeta = cols.get("azienda_id");
      if (azMeta) {
        const safeAz =
          aziendaVal && (azMeta.udtName !== "uuid" || isValidUuid(aziendaVal)) ? aziendaVal : null;
        entries.push(["azienda_id", azMeta.udtName === "uuid" ? "::uuid" : "", safeAz]);
      }
      const dettagliMeta = cols.get("dettagli");
      if (dettagliMeta) {
        const isJson =
          dettagliMeta.udtName === "jsonb" ||
          dettagliMeta.udtName === "json" ||
          dettagliMeta.dataType.includes("json");
        entries.push(["dettagli", isJson ? "::jsonb" : "", JSON.stringify(mapped.dettagli)]);
      }
      const totaleMeta = cols.get("totale");
      if (totaleMeta) {
        const isNum =
          totaleMeta.dataType.includes("numeric") ||
          totaleMeta.dataType.includes("double") ||
          totaleMeta.dataType.includes("real") ||
          totaleMeta.dataType.includes("integer");
        entries.push(["totale", isNum ? "::numeric" : "", mapped.totale]);
      }
      if (cols.has("stato")) {
        entries.push(["stato", "", mapped.stato]);
      }
      const createdMeta = cols.get("created_at");
      if (createdMeta && !createdMeta.hasDefault) {
        entries.push(["created_at", "::timestamptz", nowIso()]);
      }
      if (entries.length === 0) return;

      const colSql = entries.map(([col]) => col).join(", ");
      const valSql = entries.map(([, cast], idx) => `$${idx + 1}${cast}`).join(", ");
      await neonQuery(
        `INSERT INTO public.preventivi (${colSql}) VALUES (${valSql})`,
        entries.map(([, , val]) => val)
      );
    };

    try {
      await execInsert(mapped.cliente_id, mapped.azienda_id);
    } catch (firstErr: any) {
      const code = String(firstErr?.code || firstErr?.pgCode || firstErr?.sourceError?.code || "").toUpperCase();
      const msg = String(firstErr?.message || "").toLowerCase();
      if (code === "23503" || code === "22P02") {
        const dropCliente = msg.includes("cliente");
        await execInsert(dropCliente ? null : mapped.cliente_id, null);
      } else {
        throw firstErr;
      }
    }
  } catch (err: any) {
    console.warn("[preventivi] sincronizzazione da richieste non riuscita:", sanitizePgError(err, "errore DB"));
  }
}

async function upsertPreventivoFromRispostaPersistent(input: {
  richiesta_id: string;
  risposta_id: string;
  azienda_id: string;
  azienda_nome: string;
  cliente_id: string;
  titolo: string;
  categoria?: string;
  sottocategoria?: string;
  zona?: string;
  client_name?: string;
  descrizione?: string;
  foto?: unknown;
  budget?: unknown;
  prezzo: number;
  durata_giorni: number;
  messaggio: string;
}) {
  if (!isNeonConfigured()) return;
  try {
    const colRes = await neonQuery(
      `SELECT column_name, data_type, udt_name, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'preventivi'`
    );
    const cols = new Map<string, { dataType: string; udtName: string; hasDefault: boolean }>();
    for (const r of colRes.rows) {
      const name = String(r?.column_name || "").trim().toLowerCase();
      if (!name) continue;
      cols.set(name, {
        dataType: String(r?.data_type || "").toLowerCase(),
        udtName: String(r?.udt_name || "").toLowerCase(),
        hasDefault: r?.column_default !== null && r?.column_default !== undefined,
      });
    }
    if (cols.size === 0) return;

    const loc = parseZonaComuneProvinciaCore(input.zona);
    const dettagliObj = {
      richiesta_id: input.richiesta_id,
      risposta_id: input.risposta_id,
      azienda_nome: input.azienda_nome,
      categoria: String(input.categoria || "").trim(),
      sottocategoria: String(input.sottocategoria || "").trim(),
      comune: loc.comune,
      provincia: loc.provincia,
      zona: loc.zona,
      budget: input.budget === null || input.budget === undefined ? "" : String(input.budget).trim(),
      client_name: String(input.client_name || "").trim(),
      descrizione: String(input.descrizione || "").trim(),
      foto: Array.isArray(input.foto) ? input.foto : [],
      durata_giorni: input.durata_giorni,
      messaggio: input.messaggio,
    };
    const safeCliente = isValidUuid(input.cliente_id) ? input.cliente_id.trim() : null;
    const oggetto = String(input.titolo || "Preventivo").trim().slice(0, 240);
    const azMeta = cols.get("azienda_id");
    const isJsonDettagli = (() => {
      const dm = cols.get("dettagli");
      return Boolean(dm && (dm.udtName === "jsonb" || dm.udtName === "json" || dm.dataType.includes("json")));
    })();
    const isNumTotale = (() => {
      const tm = cols.get("totale");
      return Boolean(
        tm &&
          (tm.dataType.includes("numeric") ||
            tm.dataType.includes("double") ||
            tm.dataType.includes("real") ||
            tm.dataType.includes("integer"))
      );
    })();

    let existingId: string | null = null;
    let existingDettagli: Record<string, any> = {};
    if (cols.has("id") && isJsonDettagli) {
      const lookupRes = await neonQuery(
        `SELECT id::text AS id, dettagli, ${cols.has("azienda_id") ? "azienda_id::text AS azienda_id" : "NULL::text AS azienda_id"}
         FROM public.preventivi
         WHERE dettagli->>'richiesta_id' = $1
         ${cols.has("azienda_id") ? "AND (azienda_id::text = $2 OR azienda_id IS NULL)" : ""}
         ORDER BY ${cols.has("azienda_id") ? "(azienda_id::text = $2) DESC," : ""} id DESC
         LIMIT 1`,
        cols.has("azienda_id") ? [input.richiesta_id, input.azienda_id] : [input.richiesta_id]
      ).catch(() => ({ rows: [] as any[] }));
      if (lookupRes.rows[0]?.id) {
        existingId = String(lookupRes.rows[0].id);
        const parsedPrev = normalizeJsonb(lookupRes.rows[0].dettagli, {}, "object");
        if (parsedPrev && typeof parsedPrev === "object" && !Array.isArray(parsedPrev)) {
          existingDettagli = parsedPrev as Record<string, any>;
        }
      }
    }
    const mergedDettagli = { ...existingDettagli, ...dettagliObj };

    const execSave = async (clienteVal: string | null, aziendaVal: string | null) => {
      if (existingId && cols.has("id")) {
        const sets: string[] = [];
        const params: unknown[] = [];
        let idx = 1;
        if (cols.has("oggetto")) {
          sets.push(`oggetto = $${idx++}`);
          params.push(oggetto);
        }
        const cm = cols.get("cliente_id");
        if (cm) {
          sets.push(`cliente_id = $${idx++}${cm.udtName === "uuid" ? "::uuid" : ""}`);
          params.push(clienteVal && isValidUuid(clienteVal) ? clienteVal : null);
        }
        if (azMeta) {
          sets.push(`azienda_id = $${idx++}${azMeta.udtName === "uuid" ? "::uuid" : ""}`);
          params.push(aziendaVal && (azMeta.udtName !== "uuid" || isValidUuid(aziendaVal)) ? aziendaVal : null);
        }
        if (cols.has("dettagli")) {
          sets.push(`dettagli = $${idx++}${isJsonDettagli ? "::jsonb" : ""}`);
          params.push(JSON.stringify(mergedDettagli));
        }
        if (cols.has("totale")) {
          sets.push(`totale = $${idx++}${isNumTotale ? "::numeric" : ""}`);
          params.push(input.prezzo);
        }
        if (cols.has("stato")) {
          sets.push(`stato = $${idx++}`);
          params.push("inviato");
        }
        if (cols.has("updated_at")) {
          sets.push(`updated_at = NOW()`);
        }
        if (sets.length === 0) return;
        params.push(existingId);
        await neonQuery(`UPDATE public.preventivi SET ${sets.join(", ")} WHERE id::text = $${idx}`, params);
        return;
      }

      const entries: Array<[string, string, unknown]> = [];
      const idMeta = cols.get("id");
      if (idMeta && !idMeta.hasDefault) {
        entries.push(["id", idMeta.udtName === "uuid" ? "::uuid" : "", newUuidOrHex()]);
      }
      if (cols.has("oggetto")) entries.push(["oggetto", "", oggetto]);
      const cm = cols.get("cliente_id");
      if (cm) {
        entries.push(["cliente_id", cm.udtName === "uuid" ? "::uuid" : "", clienteVal && isValidUuid(clienteVal) ? clienteVal : null]);
      }
      if (azMeta) {
        entries.push([
          "azienda_id",
          azMeta.udtName === "uuid" ? "::uuid" : "",
          aziendaVal && (azMeta.udtName !== "uuid" || isValidUuid(aziendaVal)) ? aziendaVal : null,
        ]);
      }
      if (cols.has("dettagli")) {
        entries.push(["dettagli", isJsonDettagli ? "::jsonb" : "", JSON.stringify(mergedDettagli)]);
      }
      if (cols.has("totale")) {
        entries.push(["totale", isNumTotale ? "::numeric" : "", input.prezzo]);
      }
      if (cols.has("stato")) entries.push(["stato", "", "inviato"]);
      const createdMeta = cols.get("created_at");
      if (createdMeta && !createdMeta.hasDefault) {
        entries.push(["created_at", "::timestamptz", nowIso()]);
      }
      if (entries.length === 0) return;
      const colSql = entries.map(([col]) => col).join(", ");
      const valSql = entries.map(([, cast], i) => `$${i + 1}${cast}`).join(", ");
      await neonQuery(`INSERT INTO public.preventivi (${colSql}) VALUES (${valSql})`, entries.map(([, , v]) => v));
    };

    try {
      await execSave(safeCliente, input.azienda_id);
    } catch (firstErr: any) {
      const code = String(firstErr?.code || firstErr?.pgCode || firstErr?.sourceError?.code || "").toUpperCase();
      const msg = String(firstErr?.message || "").toLowerCase();
      if (code === "23503" || code === "22P02") {
        await execSave(msg.includes("cliente") ? null : safeCliente, null);
      } else {
        throw firstErr;
      }
    }
  } catch (err: any) {
    console.warn("[preventivi] aggiornamento da risposta non riuscito:", sanitizePgError(err, "errore DB"));
  }
}

function matchesAziendaCategory(
  azCats: string[],
  reqCategoria: string,
  azSubcats: string[] = [],
  reqSubcategoria = ""
): boolean {
  const combinedAz = [...(azCats || []), ...(azSubcats || [])].map((c) => String(c || "").trim()).filter(Boolean);
  if (combinedAz.length === 0) return true;
  const reqTokens = [
    ...String(reqCategoria || "").split("|"),
    ...String(reqSubcategoria || "").split("|"),
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqTokens.length === 0) return true;
  const allowed = new Set<string>(
    reqTokens.flatMap((tok) => expandCategorySynonymsServer(tok).map((x) => x.toLowerCase()))
  );
  for (const c of combinedAz) {
    const cl = c.toLowerCase();
    if (allowed.has(cl)) return true;
    const mapped = expandCategorySynonymsServer(c);
    if (mapped.some((m) => allowed.has(m.toLowerCase()))) return true;
  }
  return false;
}

const HERO_STATS_CACHE_TTL_MS = 5_000;
let heroStatsCacheExpress: { payload: any; expiresAt: number } | null = null;
function invalidateHeroStatsCacheExpress() {
  heroStatsCacheExpress = null;
}

async function fetchActiveAziendeAndProfiliExpress(dropOwner = true, heroSummaryOnly = false) {
  const aziendaCols = heroSummaryOnly ? AZIENDA_HERO_SUMMARY_COLUMNS : "*";
  const aziendeRows = await neonQuery(
    `SELECT ${aziendaCols} FROM aziende WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE`
  )
    .then((r) => r.rows || [])
    .catch((err) => {
      if (isNeonQuotaErrorCore(err)) throw err;
      return neonQuery(`SELECT ${aziendaCols} FROM aziende`)
        .then((r) => (r.rows || []).filter((x: any) => !Boolean(x.suspended) && x.attivo !== false))
        .catch((innerErr) => {
          if (isNeonQuotaErrorCore(innerErr)) throw innerErr;
          return [] as any[];
        });
    });

  // Fonte canonica pubblica: solo righe attive realmente presenti in public.aziende.
  // Non effettuiamo più il merge con public.profili per evitare di riportare online
  // aziende già eliminate da public.aziende (es. profili orfani con role='azienda').
  return (aziendeRows || [])
    .filter((r: any) => r && !Boolean(r.suspended) && r.attivo !== false)
    .map((r: any) => mapAziendaRow(r, dropOwner))
    .filter(Boolean);
}

// ---------- HEALTH, STATS & PUBLIC META ----------

apiRouter.get("/", (_req, res) => {
  res.json({ message: "CasaLavoroPRO API", database: isNeonConfigured() ? "neon" : "memory" });
});

apiRouter.get("/media/health", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const status = await getMediaHealthStatus({
    runtime: "express",
    queryFn: neonQuery,
  });
  res.status(status.ok ? 200 : 503).json(status);
});

apiRouter.get("/__diag", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const hasNeon = isNeonConfigured();
  let host: string | null = null;
  if (hasNeon) {
    try {
      host = new URL(getNeonConnectionString()).hostname || null;
    } catch {
      host = null;
    }
  }
  const pooled = Boolean(host && /-pooler\./i.test(host));
  res.json({
    driver: hasNeon ? "neon" : "memory",
    hasNeon,
    host,
    pooled,
  });
});

apiRouter.get("/locations/search", async (req, res) => {
  const result = await searchLocationsNominatimCore({
    q: req.query?.q,
    countrycodes: req.query?.countrycodes,
    country_code: req.query?.country_code,
    country: req.query?.country,
    lang: req.query?.lang,
    locale: req.query?.locale,
    limit: req.query?.limit,
  });
  res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
  res.json(result);
});

apiRouter.get("/stats/hero", async (req, res) => {
  if (isNeonConfigured()) {
    const bypassCache =
      Boolean(req.query?._t || req.query?.refresh) ||
      String(req.headers["cache-control"] || "").toLowerCase().includes("no-cache");
    const now = Date.now();
    res.setHeader("Cache-Control", "no-store");
    if (!bypassCache && heroStatsCacheExpress && heroStatsCacheExpress.expiresAt > now) {
      res.json(heroStatsCacheExpress.payload);
      return;
    }
    try {
      const [allItems, revRes] = await Promise.all([
        fetchActiveAziendeAndProfiliExpress(true, true),
        neonQuery(
          `SELECT
             (COUNT(r.*) + COALESCE((SELECT COUNT(*)::int FROM company_reviews cr LEFT JOIN aziende ca ON ca.id::text = cr.azienda_id::text WHERE COALESCE(cr.is_active, TRUE) = TRUE AND (cr.azienda_id IS NULL OR ca.id IS NULL OR COALESCE(ca.suspended, FALSE) = FALSE)), 0))::int AS rev_count,
             COALESCE(ROUND((
               NULLIF((COALESCE(SUM(NULLIF(r.voto, 0)), 0) + COALESCE((SELECT SUM(cr.rating) FROM company_reviews cr LEFT JOIN aziende ca ON ca.id::text = cr.azienda_id::text WHERE COALESCE(cr.is_active, TRUE) = TRUE AND (cr.azienda_id IS NULL OR ca.id IS NULL OR COALESCE(ca.suspended, FALSE) = FALSE)), 0)), 0)::numeric
               / NULLIF((COUNT(NULLIF(r.voto, 0)) + COALESCE((SELECT COUNT(*) FROM company_reviews cr LEFT JOIN aziende ca ON ca.id::text = cr.azienda_id::text WHERE COALESCE(cr.is_active, TRUE) = TRUE AND (cr.azienda_id IS NULL OR ca.id IS NULL OR COALESCE(ca.suspended, FALSE) = FALSE)), 0)), 0)::numeric
             ), 1), 0)::float AS rev_avg
           FROM recensioni r
           JOIN aziende a ON a.id::text = r.azienda_id::text
           WHERE COALESCE(a.suspended, FALSE) = FALSE`
        ).catch((err) => {
          if (isNeonQuotaErrorCore(err)) throw err;
          return { rows: [{ rev_count: 0, rev_avg: 0 }] };
        }),
      ]);
      const revAgg = revRes.rows[0] || {};
      const sortedForAvatars = [...allItems].sort((a, b) => {
        const aImg = Number(Boolean(a.logo_url || a.logo || (Array.isArray(a.foto) && a.foto.length > 0)));
        const bImg = Number(Boolean(b.logo_url || b.logo || (Array.isArray(b.foto) && b.foto.length > 0)));
        if (aImg !== bImg) return bImg - aImg;
        const av = Number(Boolean(a.is_verified ?? a.verificata ?? a.verified));
        const bv = Number(Boolean(b.is_verified ?? b.verificata ?? b.verified));
        if (av !== bv) return bv - av;
        return String(b.created_at || "").localeCompare(String(a.created_at || ""));
      });
      const totalCount = allItems.length;
      const verifiedItems = allItems.filter((a) => Boolean(a.is_verified ?? a.verificata ?? a.verified));
      const verifiedCount = verifiedItems.length > 0 ? verifiedItems.length : totalCount;
      const totalRecensioni = Math.max(
        allItems.reduce((s, a) => s + (Number(a.recensioni_count ?? a.recensioni ?? 0) || 0), 0),
        Number(revAgg.rev_count || 0)
      );
      const rated = allItems.filter((a) => (Number(a.rating) || 0) > 0);
      const azAvg = rated.length
        ? Math.round((rated.reduce((s, a) => s + Number(a.rating), 0) / rated.length) * 10) / 10
        : 0;
      const revAvg = Number(revAgg.rev_avg || 0);
      const avgRating = revAvg > 0 ? revAvg : azAvg > 0 ? azAvg : 4.8;
      const payload = {
        avatars: sortedForAvatars.slice(0, 5),
        verified_count: verifiedCount,
        total_count: totalCount,
        avg_rating: avgRating,
        total_recensioni: totalRecensioni,
      };
      heroStatsCacheExpress = { payload, expiresAt: now + HERO_STATS_CACHE_TTL_MS };
      res.setHeader("Cache-Control", "no-store");
      res.json(payload);
      return;
    } catch (err: any) {
      res.setHeader("Cache-Control", "no-store");
      res
        .status(isNeonQuotaErrorCore(err) ? 402 : 500)
        .json({ detail: sanitizePgError(err, "Errore nel caricamento delle statistiche homepage.") });
      return;
    }
  }

  const publicAziende = getPublicAziendeStore(true);
  const verif = publicAziende.filter((a) => a.verified !== false);
  const withLogo = [...publicAziende].sort((a, b) => Number(Boolean(b.logo)) - Number(Boolean(a.logo)));
  const rated = publicAziende.filter((a) => (a.rating || 0) > 0);
  const publicIds = new Set(publicAziende.map((a) => a.id));
  const publicReviews = db.recensioni.filter((r) => publicIds.has(r.azienda_id));
  const totalRec = Math.max(
    publicAziende.reduce((s, a) => s + (a.recensioni || 0), 0),
    publicReviews.length
  );
  res.json({
    avatars: (withLogo.length > 0 ? withLogo : verif).slice(0, 5),
    verified_count: verif.length > 0 ? verif.length : publicAziende.length,
    total_count: publicAziende.length,
    avg_rating: rated.length
      ? rated.reduce((s, a) => s + a.rating, 0) / rated.length
      : publicReviews.length
        ? publicReviews.reduce((s, r) => s + (r.voto || 0), 0) / publicReviews.length
        : 4.8,
    total_recensioni: totalRec,
  });
});

apiRouter.get("/stats/visits", async (_req, res) => {
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT count FROM statistiche_sito WHERE id = 'homepage_visits' LIMIT 1`
      );
      res.json({ count: Number(rows[0]?.count ?? 0) });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile leggere il contatore visite.") });
      return;
    }
  }
  res.json({ count: db.site_visits });
});

apiRouter.post("/stats/visits", async (_req, res) => {
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `INSERT INTO statistiche_sito (id, count, updated_at)
         VALUES ('homepage_visits', 1, NOW())
         ON CONFLICT (id) DO UPDATE
           SET count = statistiche_sito.count + 1,
               updated_at = NOW()
         RETURNING count`
      );
      res.json({ count: Number(rows[0]?.count ?? 1) });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile aggiornare il contatore visite.") });
      return;
    }
  }
  db.site_visits += 1;
  res.json({ count: db.site_visits });
});

apiRouter.get("/founder-offer", (_req, res) => {
  res.json({ total: 0, taken: 0, remaining: 0, active: false });
});

// Tabella canonica public.categorie_servizi: GET pubblico (attiva=true, ordine/nome) e POST admin con gestione conflitti slug/nome
apiRouter.get("/categorie", async (req, res) => {
  const bypassCache =
    Boolean(req.query?._t || req.query?.refresh) ||
    String(req.headers["cache-control"] || "").toLowerCase().includes("no-cache");
  const result = await handleGetCategorie(neonQuery, {
    neonConfigured: isNeonConfigured(),
    bypassCache,
  });
  res.setHeader("Cache-Control", result.cacheControl);
  res.status(result.status).json(result.body);
});

apiRouter.post("/categorie", requireAdminAccess, async (req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handlePostCategorie(neonQuery, req.body || {});
  res.setHeader("Cache-Control", result.cacheControl);
  res.status(result.status).json(result.body);
});

apiRouter.get("/categorie/meta", async (_req, res) => {
  if (isNeonConfigured()) {
    const payload = await fetchPublicServiceMetaFromDb(neonQuery);
    res.setHeader("Cache-Control", "no-store");
    res.json(payload);
    return;
  }
  res.json({
    source: "static",
    categorie: [...SERVICE_CATEGORIES_CORE],
    sottocategorie: SERVICE_SUBCATEGORIES_CORE,
    catalog: SERVICE_CATEGORY_CATALOG_CORE,
  });
});

apiRouter.get("/company-reviews", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 24)));
  const offset = Math.max(0, Number(req.query.offset || 0));
  const category = String(req.query.category || "").trim();
  const aziendaId = String(req.query.azienda_id || "").trim();

  if (isNeonConfigured()) {
    try {
      const baseConds = [
        "COALESCE(cr.is_active, TRUE) = TRUE",
        "(cr.azienda_id IS NULL OR a.id IS NULL OR COALESCE(a.suspended, FALSE) = FALSE)",
      ];
      const baseParams: any[] = [];
      let baseIdx = 1;
      if (aziendaId) {
        baseConds.push(`cr.azienda_id::text = $${baseIdx++}`);
        baseParams.push(aziendaId);
      }

      const listConds = [...baseConds];
      const listParams = [...baseParams];
      let listIdx = baseIdx;
      if (category) {
        listConds.push(`COALESCE(cr.service_category, '') ILIKE $${listIdx++}`);
        listParams.push(category);
      }

      const baseWhereSql = `WHERE ${baseConds.join(" AND ")}`;
      const listWhereSql = `WHERE ${listConds.join(" AND ")}`;

      const [listRes, statsRes] = await Promise.all([
        neonQuery(
          `SELECT cr.id, cr.azienda_id, COALESCE(NULLIF(BTRIM(cr.azienda_nome), ''), a.nome) AS azienda_nome,
                  cr.author_name, cr.author_meta, cr.avatar_url, cr.rating, cr.comment, cr.positiva,
                  cr.location, cr.service_category, cr.period_label, cr.is_active, cr.created_at
           FROM company_reviews cr
           LEFT JOIN aziende a ON a.id::text = cr.azienda_id::text
           ${listWhereSql}
           ORDER BY cr.created_at DESC
           LIMIT $${listIdx++} OFFSET $${listIdx++}`,
          [...listParams, limit, offset]
        ),
        neonQuery(
          `SELECT
             COUNT(*)::int AS total,
             COALESCE(ROUND(AVG(cr.rating)::numeric, 1), 0)::float AS average_rating
           FROM company_reviews cr
           LEFT JOIN aziende a ON a.id::text = cr.azienda_id::text
           ${baseWhereSql}`,
          baseParams
        ),
      ]);
      const stats = statsRes.rows[0] || {};
      res.json({
        items: listRes.rows.map((r) => mapCompanyReviewRow(r)),
        total: Number(stats.total ?? 0),
        average_rating: Number(stats.average_rating ?? 0),
      });
      return;
    } catch (err) {
      console.warn("[company-reviews] fallback vuoto dopo errore query Neon:", sanitizePgError(err, "errore DB"));
      res.json({ items: [], total: 0, average_rating: 0 });
      return;
    }
  }

  const suspendedIds = new Set(db.aziende.filter((a) => Boolean(a.suspended)).map((a) => a.id));
  const activeBase = db.company_reviews
    .filter((r) => r.is_active && (!r.azienda_id || !suspendedIds.has(r.azienda_id)))
    .filter((r) => !aziendaId || r.azienda_id === aziendaId)
    .map((r) => {
      if (r.azienda_id && !r.azienda_nome) {
        const az = db.aziende.find((a) => a.id === r.azienda_id);
        if (az) return { ...r, azienda_nome: az.nome };
      }
      return r;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const filtered = category
    ? activeBase.filter((r) => (r.service_category || "").toLowerCase() === category.toLowerCase())
    : activeBase;
  const total = activeBase.length;
  const avg = total > 0 ? Math.round((activeBase.reduce((s, r) => s + r.rating, 0) / total) * 10) / 10 : 0;

  res.json({
    items: filtered.slice(offset, offset + limit),
    total,
    average_rating: avg,
  });
});

// ---------- RECENSIONI PIATTAFORMA (SOLO UTENTI REGISTRATI) ----------

apiRouter.get("/platform-reviews", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
  const offset = Math.max(0, Number(req.query.offset || 0));

  if (isNeonConfigured()) {
    try {
      const [listRes, statsRes] = await Promise.all([
        neonQuery(
          `SELECT id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at
           FROM platform_reviews
           WHERE COALESCE(is_active, TRUE) = TRUE
           ORDER BY created_at DESC
           LIMIT $1 OFFSET $2`,
          [limit, offset]
        ),
        neonQuery(
          `SELECT COUNT(*)::int AS total,
                  COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS average_rating
           FROM platform_reviews
           WHERE COALESCE(is_active, TRUE) = TRUE`
        ),
      ]);
      const stats = statsRes.rows[0] || {};
      res.json({
        items: listRes.rows.map((r) => mapPlatformReviewRow(r)).filter(Boolean),
        total: Number(stats.total ?? 0),
        average_rating: Number(stats.average_rating ?? 0),
      });
      return;
    } catch (err) {
      console.warn("[platform-reviews] fallback vuoto dopo errore query Neon:", sanitizePgError(err, "errore DB"));
      res.json({ items: [], total: 0, average_rating: 0 });
      return;
    }
  }

  const active = db.platform_reviews
    .filter((r) => r.is_active)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const total = active.length;
  const avg = total > 0 ? Math.round((active.reduce((s, r) => s + r.rating, 0) / total) * 10) / 10 : 0;
  res.json({
    items: active.slice(offset, offset + limit),
    total,
    average_rating: avg,
  });
});

apiRouter.post("/platform-reviews", requireAuth, async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  const user = req.user!;
  const parsed = parsePlatformReviewInputCore(req.body || {});
  if ("error" in parsed && parsed.error) {
    res.status(400).json({ detail: parsed.error });
    return;
  }
  const { rating, comment } = parsed.data!;

  if (isNeonConfigured()) {
    try {
      const profRes = await neonQuery(
        `SELECT id, email, name, role, suspended
         FROM profili
         WHERE id::text = $1
         LIMIT 1`,
        [user.id]
      );
      const prof = profRes.rows[0];
      if (!prof || Boolean(prof.suspended)) {
        res.status(403).json({
          detail: "Solo i clienti privati e gli artigiani registrati attivi possono lasciare una recensione sulla piattaforma.",
        });
        return;
      }
      const rawRole = String(prof.role || user.role || "privato").trim().toLowerCase();
      const userRole: "privato" | "azienda" = rawRole === "azienda" || rawRole === "company" ? "azienda" : "privato";
      let aziendaId: string | null = null;
      let authorName = String(prof.name || user.name || "").trim();
      let authorLabel = userRole === "azienda" ? "Artigiano / Azienda iscritta" : "Privato iscritto";

      if (userRole === "azienda") {
        const azRes = await neonQuery(
          `SELECT id, nome, suspended, attivo
           FROM aziende
           WHERE owner_id::text = $1 OR (LOWER(COALESCE(email, '')) = $2 AND $2 <> '')
           ORDER BY (owner_id::text = $1) DESC, created_at DESC
           LIMIT 1`,
          [String(prof.id), String(prof.email || "").trim().toLowerCase()]
        );
        const az = azRes.rows[0];
        if (az && (Boolean(az.suspended) || az.attivo === false)) {
          res.status(403).json({ detail: "Il tuo profilo aziendale non risulta attivo per inviare recensioni." });
          return;
        }
        if (az) {
          aziendaId = String(az.id).trim();
          if (String(az.nome || "").trim()) {
            authorName = String(az.nome).trim();
          }
        }
      }
      if (!authorName) {
        authorName = String(prof.email || "Utente").split("@")[0];
      }
      if (rawRole === "admin") {
        authorLabel = "Utente iscritto";
      }

      const id = newUuidOrHex();
      const createdAt = nowIso();
      const insRes = await neonQuery(
        `INSERT INTO platform_reviews (id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9::timestamptz)
         RETURNING id, user_id, user_role, azienda_id, author_name, author_label, rating, comment, is_active, created_at`,
        [id, String(prof.id), userRole, aziendaId, authorName, authorLabel, rating, comment, createdAt]
      );
      res.status(201).json({ ok: true, item: mapPlatformReviewRow(insRes.rows[0]) });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio della recensione.") });
      return;
    }
  }

  const rawRole = String(user.role || "privato").trim().toLowerCase();
  const userRole: "privato" | "azienda" = rawRole === "azienda" || rawRole === "company" ? "azienda" : "privato";
  const az = userRole === "azienda" ? db.aziende.find((a) => a.owner_id === user.id && !a.suspended) : undefined;
  const authorName = String(az?.nome || user.name || user.email.split("@")[0]).trim();
  const doc = {
    id: newUuidOrHex(),
    user_id: user.id,
    user_role: userRole,
    azienda_id: az?.id || null,
    author_name: authorName,
    author_label: userRole === "azienda" ? "Artigiano / Azienda iscritta" : "Privato iscritto",
    rating,
    comment,
    is_active: true,
    created_at: nowIso(),
  };
  db.platform_reviews.unshift(doc);
  res.status(201).json({ ok: true, item: doc });
});

// ---------- INVITI RECENSIONE PIATTAFORMA PER UTENTI PRIVATI (LINK DIRETTO HMAC, NO LOGIN) ----------

apiRouter.get("/platform-review-invites/:token", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const rawToken = String(req.params.token || "");
  if (isNeonConfigured()) {
    const result = await handlePublicGetPlatformReviewInvite(neonQuery, rawToken);
    res.status(result.status).json(result.body);
    return;
  }
  const verified = verifyPlatformReviewInviteToken(rawToken);
  if (!verified.valid || !verified.payload) {
    const reason = verified.reason || "invalid";
    res.status(reason === "expired" ? 410 : 404).json({
      valid: false,
      reason,
      detail: reason === "expired" ? "Questo link di recensione è scaduto." : "Link di recensione non valido.",
    });
    return;
  }
  const user = db.users.find((u) => u.id === verified.payload!.sub && String(u.role || "privato").toLowerCase() === "privato");
  if (!user || user.suspended || user.attivo === false || user.active === false) {
    res.status(403).json({ valid: false, reason: "unavailable", detail: "Questo account non risulta attivo." });
    return;
  }
  const fullName = derivePrivatoDisplayName(user);
  const parts = fullName.split(/\s+/).filter(Boolean);
  const shortName = parts.length > 1 ? `${parts[0]} ${parts[1][0].toUpperCase()}.` : parts[0] || "Cliente privato";
  res.json({
    valid: true,
    display_name: shortName,
    author_label: "Privato iscritto",
    expires_at: new Date(verified.payload.exp * 1000).toISOString(),
  });
});

apiRouter.post("/platform-review-invites/:token", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const rawToken = String(req.params.token || "");
  const fwd = String(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || req.ip || "");
  const clientIp = fwd.split(",")[0]?.trim() || "";
  if (isNeonConfigured()) {
    const result = await handlePublicSubmitPlatformReviewInvite(neonQuery, rawToken, req.body || {}, clientIp);
    res.status(result.status).json(result.body);
    return;
  }
  const verified = verifyPlatformReviewInviteToken(rawToken);
  if (!verified.valid || !verified.payload) {
    const reason = verified.reason || "invalid";
    res.status(reason === "expired" ? 410 : 404).json({
      detail: reason === "expired" ? "Questo link di recensione è scaduto." : "Link di recensione non valido.",
    });
    return;
  }
  const parsed = parsePlatformReviewInputCore(req.body || {});
  if ("error" in parsed && parsed.error) {
    res.status(400).json({ detail: parsed.error });
    return;
  }
  const user = db.users.find((u) => u.id === verified.payload.sub && String(u.role || "privato").toLowerCase() === "privato");
  if (!user || user.suspended || user.attivo === false || user.active === false) {
    res.status(403).json({ detail: "Questo account non risulta attivo per inviare una recensione." });
    return;
  }
  const already = db.platform_reviews.some(
    (r) => r.user_id === user.id && Date.parse(r.created_at) >= (verified.payload.iat - 2) * 1000
  );
  if (already) {
    res.status(409).json({ detail: "Hai già inviato la tua recensione tramite questo link." });
    return;
  }
  const doc = {
    id: newUuidOrHex(),
    user_id: user.id,
    user_role: "privato" as const,
    azienda_id: null,
    author_name: derivePrivatoDisplayName(user),
    author_label: "Privato iscritto",
    rating: parsed.data!.rating,
    comment: parsed.data!.comment,
    is_active: true,
    created_at: nowIso(),
  };
  db.platform_reviews.unshift(doc);
  res.status(201).json({ ok: true, item: doc });
});

// ---------- INVITI RECENSIONE DIRETTA TRAMITE LINK WHATSAPP (NO LOGIN) ----------

apiRouter.get("/review-invites/:token", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isNeonConfigured()) {
    res.status(503).json({
      valid: false,
      reason: "unavailable",
      detail: "Servizio momentaneamente non disponibile.",
    });
    return;
  }
  const result = await handlePublicGetReviewInvite(neonQuery, String(req.params.token || ""));
  res.status(result.status).json(result.body);
});

apiRouter.post("/review-invites/:token", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isNeonConfigured()) {
    res.status(503).json({
      valid: false,
      reason: "unavailable",
      detail: "Servizio momentaneamente non disponibile.",
    });
    return;
  }
  const fwd = String(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || req.ip || "");
  const clientIp = fwd.split(",")[0]?.trim() || "";
  const result = await handlePublicSubmitReviewInvite(
    neonQuery,
    String(req.params.token || ""),
    req.body || {},
    clientIp
  );
  res.status(result.status).json(result.body);
});

// ---------- VERIFICA AZIENDA PER LINK RECENSIONE ----------

apiRouter.get("/recensioni/verifica-azienda", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const aziendaId = String(req.query.azienda_id || req.query.azienda || req.query.aziendaId || "").trim();
  if (!aziendaId) {
    res.json({
      registered: false,
      reason: "missing_id",
      detail: "Link recensione incompleto: nessuna azienda specificata.",
    });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const azRes = await neonQuery(
        `SELECT id, nome, zone, logo_url, foto, is_verified, verificata, verified, rating, recensioni_count, suspended, attivo
         FROM aziende
         WHERE id::text = $1
         LIMIT 1`,
        [aziendaId]
      );
      const az = azRes.rows[0];
      if (az) {
        if (Boolean(az.suspended) || az.attivo === false) {
          res.json({
            registered: false,
            reason: "inactive",
            detail: "Questa azienda non risulta attualmente attiva su CasaLavoroPRO e non può ricevere nuove recensioni.",
          });
          return;
        }
        const mapped = mapAziendaRow(az, true)!;
        const safeLogo = resolveSafeCompanyLogo(az, mapped);
        res.json({
          registered: true,
          azienda: {
            id: mapped.id,
            nome: mapped.nome,
            zone: mapped.zone,
            logo: safeLogo,
            logo_url: safeLogo,
            is_verified: mapped.is_verified,
            rating: mapped.rating,
            recensioni: mapped.recensioni,
          },
        });
        return;
      }
      if (aziendaId.startsWith("profilo-")) {
        const profId = aziendaId.slice("profilo-".length).trim();
        if (profId) {
          const profRes = await neonQuery(
            `SELECT id, email, name, role, telefono, avatar_url, suspended, created_at
             FROM profili
             WHERE id::text = $1 AND LOWER(COALESCE(role, '')) IN ('azienda', 'company')
             LIMIT 1`,
            [profId]
          );
          const prof = profRes.rows[0];
          if (prof && !Boolean(prof.suspended)) {
            const fallbackAz = mapProfiloToAziendaFallback(prof);
            if (fallbackAz) {
              const safeLogo = resolveSafeCompanyLogo(prof, fallbackAz);
              res.json({
                registered: true,
                azienda: {
                  id: fallbackAz.id,
                  nome: fallbackAz.nome,
                  zone: fallbackAz.zone,
                  logo: safeLogo,
                  logo_url: safeLogo,
                  is_verified: fallbackAz.is_verified,
                  rating: fallbackAz.rating,
                  recensioni: fallbackAz.recensioni,
                },
              });
              return;
            }
          }
        }
      }
      res.json({
        registered: false,
        reason: "not_registered",
        detail: "Questa azienda non risulta registrata su CasaLavoroPRO. Solo le aziende iscritte possono ricevere recensioni.",
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nella verifica dell'azienda.") });
      return;
    }
  }

  const allStore = getPublicAziendeStore(true);
  const found = allStore.find((a) => a.id === aziendaId);
  if (!found || found.suspended || found.attivo === false) {
    res.json({
      registered: false,
      reason: "not_registered",
      detail: "Questa azienda non risulta registrata o attiva su CasaLavoroPRO. Solo le aziende iscritte possono ricevere recensioni.",
    });
    return;
  }
  res.json({
    registered: true,
    azienda: {
      id: found.id,
      nome: found.nome,
      zone: found.zone,
      logo: found.logo,
      is_verified: found.is_verified,
      rating: found.rating,
      recensioni: found.recensioni,
    },
  });
});

// ---------- AUTH ----------

apiRouter.post("/auth/register", async (req, res) => {
  const { name, email: rawEmail, password, azienda: azIn } = req.body || {};
  const rawRole = String(req.body?.ruolo ?? req.body?.role ?? req.body?.type ?? "privato")
    .trim()
    .toLowerCase();
  const ruolo = rawRole === "company" || rawRole === "azienda" ? "azienda" : rawRole === "privato" ? "privato" : "";
  const email = String(rawEmail || "").toLowerCase().trim();
  const cleanName = String(name || "").trim();

  if (cleanName.length < 2) {
    res.status(400).json({ detail: "Inserisci un nome valido (min 2 caratteri)" });
    return;
  }
  if (!email.includes("@")) {
    res.status(400).json({ detail: "Indirizzo email non valido" });
    return;
  }
  if (!password || String(password).length < 8) {
    res.status(400).json({ detail: "La password deve contenere almeno 8 caratteri" });
    return;
  }
  if (!ruolo) {
    res.status(400).json({ detail: "Ruolo non valido" });
    return;
  }

  const userId = newId();
  const pwHash = hashPassword(String(password));
  const createdAt = nowIso();

  const rawCats = Array.isArray(azIn?.categorie)
    ? azIn.categorie
    : Array.isArray(req.body?.categorie)
      ? req.body.categorie
      : [];
  const azCats = rawCats.map((c: unknown) => String(c || "").trim()).filter(Boolean);
  const cleanCats = azCats;
  const rawSubcats = Array.isArray(azIn?.sottocategorie)
    ? azIn.sottocategorie
    : Array.isArray(req.body?.sottocategorie)
      ? req.body.sottocategorie
      : [];
  const azSubcats = rawSubcats.map((s: unknown) => String(s || "").trim()).filter(Boolean);
  const rawZone = Array.isArray(azIn?.zone)
    ? azIn.zone
    : Array.isArray(req.body?.zone)
      ? req.body.zone
      : [];
  const azZone = rawZone.map((z: unknown) => String(z || "").trim()).filter(Boolean);
  const azNome = String(azIn?.nome || req.body?.azienda_nome || cleanName).trim() || cleanName;
  const rawAzPiva = String(azIn?.piva || req.body?.piva || "").trim();
  const acceptedTerms = Boolean(
    req.body?.accepted_terms ?? req.body?.acceptedTerms ?? req.body?.dichiarazione_veridicita
  );
  const termsVersion =
    String(req.body?.terms_version || REGISTRATION_TERMS_VERSION).trim().slice(0, 64) ||
    REGISTRATION_TERMS_VERSION;
  const auditCtx = extractRequestAuditContextCore(
    (name) => req.headers[name.toLowerCase()],
    req.ip
  );
  const regLang = String(req.body?.lang || req.body?.locale || azIn?.lang || "").trim();
  const regCountry = String(req.body?.country || azIn?.country || "").trim();
  const { locale: azLocaleCol, country_code: azCountryCodeCol } =
    resolveAziendaLocaleAndCountryCore(regLang, regCountry);
  const pivaCheck = validateRegistrationTaxIdCore(rawAzPiva, {
    required: ruolo === "azienda",
    lang: regLang,
    country: regCountry,
  });
  if (ruolo === "azienda" && cleanCats.length === 0) {
    res.status(400).json({ detail: "Seleziona almeno una categoria di lavoro." });
    return;
  }
  if (ruolo === "azienda" && !pivaCheck.valid) {
    res.status(400).json({ detail: pivaCheck.error });
    return;
  }
  if (ruolo === "azienda" && !acceptedTerms) {
    res.status(400).json({
      detail:
        "Devi confermare sotto la tua responsabilità di essere il titolare o il legale rappresentante autorizzato dell'azienda inserita.",
    });
    return;
  }
  const azPiva = pivaCheck.normalized;
  const azDesc = String(azIn?.descrizione || req.body?.descrizione || "").trim();
  const azIndirizzo = String(azIn?.indirizzo || req.body?.indirizzo || "").trim();
  const azPec = String(azIn?.pec ?? req.body?.pec ?? "").trim().toLowerCase();
  if (ruolo === "azienda" && !isValidOptionalEmailCore(azPec)) {
    res.status(400).json({ detail: "Indirizzo Email PEC non valido" });
    return;
  }
  const rawTelefono = azIn?.telefono || req.body?.telefono || "";
  const phoneCheck = validateAndNormalizeRegistrationPhoneCore(rawTelefono);
  if (!phoneCheck.valid) {
    res.status(400).json({ detail: phoneCheck.error });
    return;
  }
  const telefono = phoneCheck.normalized;
  let azLocation = normalizeGeoLocationPoint(
    azIn?.location ?? req.body?.location,
    azIn?.lat ?? req.body?.lat,
    azIn?.lng ?? req.body?.lng
  );
  if (ruolo === "azienda" && !azLocation && (azIndirizzo || azZone.length > 0)) {
    azLocation = await geocodeAddressNominatimCore({
      indirizzo: azIndirizzo,
      zone: azZone,
      lang: regLang,
      country_code: azCountryCodeCol,
    }).catch(() => null);
  }

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const existing = await neonQuery(`SELECT id FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [email]);
      if (existing.rows.length > 0) {
        res.status(400).json({ detail: "Email già registrata" });
        return;
      }

      const dbUserId = newUuidOrHex();
      const rawNome = String(req.body?.nome || "").trim();
      const rawCognome = String(req.body?.cognome || "").trim();
      const nameParts = cleanName.split(/\s+/).filter(Boolean);
      const profNome = rawNome || nameParts[0] || "";
      const profCognome = rawCognome || (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");
      const profFullName = `${profNome} ${profCognome}`.trim() || cleanName;
      const profCitta = String(req.body?.citta || "").trim();
      const profProvincia = String(req.body?.provincia || "").trim().toUpperCase().slice(0, 10);
      const profCap = String(req.body?.cap || "").trim();
      const profIndirizzo = String(req.body?.indirizzo || "").trim();

      const acceptedTermsAtIso = createdAt;
      const aziendaOut = await withNeonTransaction(async (client) => {
        await client.query(
          `INSERT INTO profili (
             id, email, password_hash, name, nome, cognome, full_name, role, telefono,
             citta, provincia, cap, indirizzo, verificato, verified, attivo, active, suspended, note_admin,
             ip_address, user_agent, accepted_terms_at, terms_version, created_at
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9,
             $10, $11, $12, $13, FALSE, FALSE, TRUE, TRUE, FALSE, '',
             $14, $15, $16::timestamptz, $17, $18::timestamptz
           )`,
          [
            dbUserId,
            email,
            pwHash,
            cleanName,
            profNome,
            profCognome,
            profFullName,
            ruolo,
            telefono,
            profCitta,
            profProvincia,
            profCap,
            profIndirizzo,
            auditCtx.ipAddress,
            auditCtx.userAgent,
            acceptedTermsAtIso,
            termsVersion,
            createdAt,
          ]
        );

        let mappedAzienda: any = null;
        if (ruolo === "azienda") {
          const azId = newUuidOrHex();
          const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", cleanCats);
          const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", azSubcats);
          const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", azZone);
          const hasLocaleCols = Boolean(
            schemaMeta?.aziende?.locale && schemaMeta?.aziende?.country_code
          );
          const insertedAz = await client.query(
            hasLocaleCols
              ? `INSERT INTO aziende (
                   id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, email, pec,
                   indirizzo, location, verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status, verified_at,
                   plan, piano, subscription_status, founder50, trial_used, trial_ends_at, attivo, suspended,
                   ip_address, user_agent, accepted_terms_at, terms_version, locale, country_code, created_at
                 ) VALUES (
                   $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10, $11,
                   $12, $13::jsonb, FALSE, FALSE, FALSE, TRUE, FALSE, FALSE, 'pending', NULL,
                   'free', 'free', 'none', FALSE, FALSE, NULL, TRUE, FALSE,
                   $14, $15, $16::timestamptz, $17, $18, $19, $20::timestamptz
                 ) RETURNING *`
              : `INSERT INTO aziende (
                   id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, email, pec,
                   indirizzo, location, verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status, verified_at,
                   plan, piano, subscription_status, founder50, trial_used, trial_ends_at, attivo, suspended,
                   ip_address, user_agent, accepted_terms_at, terms_version, created_at
                 ) VALUES (
                   $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10, $11,
                   $12, $13::jsonb, FALSE, FALSE, FALSE, TRUE, FALSE, FALSE, 'pending', NULL,
                   'free', 'free', 'none', FALSE, FALSE, NULL, TRUE, FALSE,
                   $14, $15, $16::timestamptz, $17, $18::timestamptz
                 ) RETURNING *`,
            hasLocaleCols
              ? [
                  azId,
                  dbUserId,
                  azNome,
                  catParam.value,
                  subcatParam.value,
                  zoneParam.value,
                  azPiva,
                  azDesc,
                  telefono,
                  email,
                  azPec,
                  azIndirizzo,
                  azLocation ? JSON.stringify(azLocation) : null,
                  auditCtx.ipAddress,
                  auditCtx.userAgent,
                  acceptedTermsAtIso,
                  termsVersion,
                  azLocaleCol,
                  azCountryCodeCol,
                  createdAt,
                ]
              : [
                  azId,
                  dbUserId,
                  azNome,
                  catParam.value,
                  subcatParam.value,
                  zoneParam.value,
                  azPiva,
                  azDesc,
                  telefono,
                  email,
                  azPec,
                  azIndirizzo,
                  azLocation ? JSON.stringify(azLocation) : null,
                  auditCtx.ipAddress,
                  auditCtx.userAgent,
                  acceptedTermsAtIso,
                  termsVersion,
                  createdAt,
                ]
          );
          mappedAzienda = mapAziendaRow(insertedAz.rows[0], false);
        }

        await client.query(
          `INSERT INTO registration_audit_logs (
             id, user_id, azienda_id, role, email, piva, ip_address, user_agent,
             accepted_terms, accepted_terms_at, terms_version, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8,
             $9, $10::timestamptz, $11, $12::timestamptz
           )`,
          [
            newUuidOrHex(),
            dbUserId,
            mappedAzienda?.id || null,
            ruolo,
            email,
            azPiva,
            auditCtx.ipAddress,
            auditCtx.userAgent,
            ruolo === "azienda" ? acceptedTerms : true,
            acceptedTermsAtIso,
            termsVersion,
            createdAt,
          ]
        );
        return mappedAzienda;
      });

      if (aziendaOut) {
        db.aziende.push(aziendaOut);
      }

      const userDoc = {
        id: dbUserId,
        email,
        password_hash: pwHash,
        name: cleanName,
        nome: profNome,
        cognome: profCognome,
        full_name: profFullName,
        role: ruolo as "privato" | "azienda",
        telefono,
        citta: profCitta,
        provincia: profProvincia,
        cap: profCap,
        indirizzo: profIndirizzo,
        verificato: false,
        verified: false,
        attivo: true,
        active: true,
        suspended: false,
        note_admin: "",
        created_at: createdAt,
      };
      db.users.push(userDoc);
      const tokens = setAuthCookies(req, res, dbUserId, email);
      await notifyPersistent(dbUserId, "Benvenuto su CasaLavoroPRO", "Il tuo account è attivo. Esplora la piattaforma e inizia subito.");
      if (aziendaOut) {
        await notifyAdminNewCompanyWhatsApp({
          id: String(aziendaOut.id || ""),
          nome: String(aziendaOut.nome || azNome || ""),
          piva: String(aziendaOut.piva || azPiva || ""),
          citta: profCitta,
          provincia: profProvincia,
          zone: aziendaOut.zone || azZone,
          indirizzo: String(aziendaOut.indirizzo || azIndirizzo || ""),
          categorie: aziendaOut.categorie || cleanCats,
          source: "register",
        }).catch(() => {});
      }
      res.json({ user: cleanUser(userDoc), azienda: aziendaOut, ...tokens });
      return;
    } catch (err: any) {
      if (String(err?.code || "") === "23505") {
        res.status(400).json({ detail: "Email già registrata" });
        return;
      }
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la registrazione su Neon.") });
      return;
    }
  }

  if (db.users.some((u) => u.email === email)) {
    res.status(400).json({ detail: "Email già registrata" });
    return;
  }

  const memNome = String(req.body?.nome || "").trim() || cleanName.split(/\s+/)[0] || "";
  const memCognome = String(req.body?.cognome || "").trim() || (cleanName.includes(" ") ? cleanName.split(/\s+/).slice(1).join(" ") : "");
  const userDoc = {
    id: userId,
    email,
    password_hash: pwHash,
    name: cleanName,
    nome: memNome,
    cognome: memCognome,
    full_name: `${memNome} ${memCognome}`.trim() || cleanName,
    role: ruolo as "privato" | "azienda",
    telefono,
    citta: String(req.body?.citta || "").trim(),
    provincia: String(req.body?.provincia || "").trim().toUpperCase().slice(0, 10),
    cap: String(req.body?.cap || "").trim(),
    indirizzo: String(req.body?.indirizzo || "").trim(),
    verificato: false,
    verified: false,
    attivo: true,
    active: true,
    suspended: false,
    note_admin: "",
    created_at: createdAt,
  };
  db.users.push(userDoc);

  let aziendaOut = null;
  if (ruolo === "azienda") {
    const azDoc = {
      id: newId(),
      owner_id: userId,
      nome: azNome,
      categorie: cleanCats,
      sottocategorie: azSubcats,
      zone: azZone,
      piva: azPiva,
      descrizione: azDesc,
      telefono,
      email,
      pec: azPec,
      sito: "",
      foto: [],
      docs: [],
      verified: false,
      verificato: false,
      verificata: false,
      is_claimed: true,
      is_verified: false,
      is_premium: false,
      verification_status: "pending" as const,
      verified_at: null,
      plan: "free" as const,
      piano: "free" as const,
      subscription_status: "none",
      founder50: false,
      trial_used: false,
      trial_ends_at: null,
      emergenze: false,
      emergenze_weekend: false,
      emergenze_notturno: false,
      emergenze_telefono: "",
      location: azLocation || undefined,
      rating: 0.0,
      recensioni: 0,
      attivo: true,
      suspended: false,
      created_at: createdAt,
    };
    db.aziende.push(azDoc);
    aziendaOut = cleanAzienda(azDoc);
  }

  const tokens = setAuthCookies(req, res, userId, email);
  notify(userId, "Benvenuto su CasaLavoroPRO", "Il tuo account è attivo. Esplora la piattaforma e inizia subito.");
  if (aziendaOut) {
    await notifyAdminNewCompanyWhatsApp({
      id: String(aziendaOut.id || ""),
      nome: String(aziendaOut.nome || azNome || ""),
      piva: String(aziendaOut.piva || azPiva || ""),
      citta: String(req.body?.citta || "").trim(),
      provincia: String(req.body?.provincia || "").trim(),
      zone: aziendaOut.zone || azZone,
      indirizzo: String(aziendaOut.indirizzo || azIndirizzo || ""),
      categorie: aziendaOut.categorie || cleanCats,
      source: "register",
    }).catch(() => {});
  }
  res.json({ user: cleanUser(userDoc), azienda: aziendaOut, ...tokens });
});

apiRouter.post("/auth/login", async (req, res) => {
  const email = String(req.body?.email || "").toLowerCase().trim();
  const password = String(req.body?.password || "");

  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT * FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
        [email]
      );
      const row = rows[0];
      if (!row || !verifyPassword(password, row.password_hash)) {
        res.status(401).json({ detail: "Email o password non validi" });
        return;
      }
      if (row.suspended || row.attivo === false || row.active === false) {
        res.status(403).json({ detail: "Account sospeso o disattivato. Contatta l'assistenza." });
        return;
      }

      const cleanU = mapProfiloRow(row)!;
      const existingIdx = db.users.findIndex((u) => u.id === cleanU.id);
      if (existingIdx >= 0) {
        db.users[existingIdx] = { ...cleanU, password_hash: row.password_hash };
      } else {
        db.users.push({ ...cleanU, password_hash: row.password_hash });
      }

      let aziendaOut: any = null;
      if (cleanU.role === "azienda") {
        const resolved = await resolveAziendaForUserExpress(cleanU).catch(() => null);
        if (resolved?.mapped && !resolved.isSyntheticProfilo) {
          aziendaOut = resolved.mapped;
          if (!db.aziende.some((a) => a.id === aziendaOut.id)) {
            db.aziende.push(aziendaOut);
          }
        }
      }

      const tokens = setAuthCookies(req, res, cleanU.id, cleanU.email);
      res.json({ user: cleanU, azienda: aziendaOut, ...tokens });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'accesso.") });
      return;
    }
  }

  const user = db.users.find((u) => u.email === email);
  const validPrimary = user ? verifyPassword(password, user.password_hash) : false;
  const validExtra = user?.extra_passwords?.some((h) => verifyPassword(password, h)) || false;

  if (!user || (!validPrimary && !validExtra)) {
    res.status(401).json({ detail: "Credenziali non valide" });
    return;
  }
  if (user.suspended || user.attivo === false || user.active === false) {
    res.status(403).json({ detail: "Account sospeso o disattivato. Contatta l'assistenza." });
    return;
  }

  const tokens = setAuthCookies(req, res, user.id, user.email);
  const az = aziendaForUser(user.id);
  res.json({ user: cleanUser(user), azienda: az ? cleanAzienda(az) : null, ...tokens });
});

apiRouter.post("/auth/logout", (_req, res) => {
  res.clearCookie("access_token", { path: "/" });
  res.clearCookie("refresh_token", { path: "/" });
  res.json({ ok: true });
});

apiRouter.get("/auth/me", async (req: AuthedRequest, res) => {
  const emptyPro = {
    plan: null,
    pro_active: false,
    subscription_status: null,
    trial: false,
    trial_days_left: 0,
    trial_ends_at: null,
  };
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json({ authenticated: false, user: null, azienda: null, pro: emptyPro });
    return;
  }
  const user = cleanUser(rawUser);
  let az: any = null;
  if (user.role === "azienda") {
    try {
      const resolved = await resolveAziendaForUserExpress(user);
      az = resolved.mapped || mapProfiloToAziendaFallback(user, false);
    } catch {
      az = mapProfiloToAziendaFallback(user, false);
    }
  }
  const active = user.role === "azienda" && Boolean(az) && !Boolean(az.suspended) && az.attivo !== false;
  const planStr =
    user.role === "azienda" && az && (String(az.plan || az.piano || "free").trim().toLowerCase() === "pro" || Boolean(az.is_premium))
      ? "pro"
      : "free";
  const pro = user.role === "azienda" && az
    ? {
        plan: planStr,
        pro_active: active,
        subscription_status: String(az.subscription_status || (planStr === "pro" ? "active" : "none")),
        trial: false,
        trial_days_left: 0,
        trial_ends_at: null,
      }
    : emptyPro;
  res.json({ authenticated: true, user, azienda: az, pro });
});

apiRouter.patch("/auth/me/telefono", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.status(401).json({ detail: "Autenticazione richiesta" });
    return;
  }
  const phoneCheck = validateAndNormalizeRegistrationPhoneCore(req.body?.telefono);
  if (!phoneCheck.valid) {
    res.status(400).json({ detail: phoneCheck.error });
    return;
  }
  const telefono = phoneCheck.normalized;
  if (isNeonConfigured()) {
    try {
      const updated = await neonQuery(
        `UPDATE profili SET telefono = $1 WHERE id::text = $2 RETURNING *`,
        [telefono, String(rawUser.id)]
      );
      if (updated.rows.length === 0) {
        res.status(404).json({ detail: "Profilo non trovato" });
        return;
      }
      const mapped = mapProfiloRow(updated.rows[0]);
      const memIdx = db.users.findIndex((u) => String(u.id) === String(rawUser.id));
      if (memIdx >= 0) db.users[memIdx].telefono = telefono;
      res.json({ user: mapped || { ...cleanUser(rawUser), telefono } });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento del numero di telefono.") });
      return;
    }
  }
  const memIdx = db.users.findIndex((u) => String(u.id) === String(rawUser.id));
  if (memIdx >= 0) {
    db.users[memIdx].telefono = telefono;
    res.json({ user: cleanUser(db.users[memIdx]) });
    return;
  }
  res.json({ user: cleanUser({ ...rawUser, telefono }) });
});

apiRouter.post("/auth/refresh", async (req, res) => {
  const token = req.cookies?.refresh_token || req.body?.refresh_token;
  if (!token) {
    res.status(401).json({ detail: "Non autenticato" });
    return;
  }
  try {
    const payload = jwt.verify(String(token), JWT_SECRET) as { sub: string; type?: string };
    if (payload.type !== "refresh") {
      res.status(401).json({ detail: "Token non valido" });
      return;
    }
    if (isNeonConfigured()) {
      const { rows } = await neonQuery(
        `SELECT id, email, suspended, attivo, active FROM profili WHERE id::text = $1 LIMIT 1`,
        [payload.sub]
      );
      const userRow = rows[0];
      if (!userRow || userRow.suspended || userRow.attivo === false || userRow.active === false) {
        res.status(401).json({ detail: "Account non attivo o sospeso" });
        return;
      }
      const tokens = setAuthCookies(req, res, userRow.id, userRow.email);
      res.json({ ok: true, ...tokens });
      return;
    }
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user || user.suspended || user.attivo === false || user.active === false) {
      res.status(401).json({ detail: "Account non attivo o sospeso" });
      return;
    }
    const tokens = setAuthCookies(req, res, user.id, user.email);
    res.json({ ok: true, ...tokens });
  } catch {
    res.status(401).json({ detail: "Sessione scaduta" });
  }
});

apiRouter.post("/auth/forgot-password", async (req, res) => {
  const email = String(req.body?.email || "").toLowerCase().trim();
  const token = cryptoRandomToken();
  const expiresAt = Date.now() + 60 * 60 * 1000;

  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(`SELECT id FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [email]);
      if (rows[0]) {
        await neonQuery(
          `INSERT INTO password_reset_tokens (token, email, used, expires_at) VALUES ($1, $2, FALSE, $3)`,
          [token, email, expiresAt]
        );
      }
    } catch {
      /* risposta neutra per privacy */
    }
    res.json({ ok: true });
    return;
  }

  const user = db.users.find((u) => u.email === email);
  if (user) {
    db.password_reset_tokens.push({
      token,
      email,
      used: false,
      expires_at: expiresAt,
    });
  }
  res.json({ ok: true });
});

apiRouter.post("/auth/reset-password", async (req, res) => {
  const { token, password } = req.body || {};
  if (!password || String(password).length < 8) {
    res.status(400).json({ detail: "La password deve contenere almeno 8 caratteri" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT token, email, used, expires_at FROM password_reset_tokens WHERE token = $1 LIMIT 1`,
        [String(token || "")]
      );
      const rec = rows[0];
      if (!rec || rec.used || Date.now() > Number(rec.expires_at)) {
        res.status(400).json({ detail: "Token non valido o scaduto" });
        return;
      }
      const newHash = hashPassword(String(password));
      await neonQuery(
        `UPDATE profili SET password_hash = $1, deve_cambiare_password = FALSE WHERE LOWER(email) = $2`,
        [newHash, String(rec.email || "").toLowerCase()]
      );
      await neonQuery(`UPDATE password_reset_tokens SET used = TRUE WHERE token = $1`, [rec.token]);
      const memUser = db.users.find((u) => u.email.toLowerCase() === String(rec.email || "").toLowerCase());
      if (memUser) {
        memUser.password_hash = newHash;
        memUser.deve_cambiare_password = false;
      }
      res.json({ ok: true });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento della password.") });
      return;
    }
  }

  const rec = db.password_reset_tokens.find((r) => r.token === token && !r.used);
  if (!rec || Date.now() > rec.expires_at) {
    res.status(400).json({ detail: "Token non valido o scaduto" });
    return;
  }
  const user = db.users.find((u) => u.email === rec.email);
  if (user) {
    user.password_hash = hashPassword(String(password));
    user.deve_cambiare_password = false;
  }
  rec.used = true;
  res.json({ ok: true });
});

apiRouter.post("/auth/change-password", requireAuth, async (req: AuthedRequest, res) => {
  const newPassword = String(req.body?.new_password || "");
  const currentPassword = String(req.body?.current_password || "");
  if (newPassword.length < 8) {
    res.status(400).json({ detail: "La nuova password deve contenere almeno 8 caratteri." });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT id, email, password_hash, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at
         FROM profili WHERE id::text = $1 LIMIT 1`,
        [req.user!.id]
      );
      const row = rows[0];
      if (!row) {
        res.status(404).json({ detail: "Profilo utente non trovato." });
        return;
      }
      if (!row.deve_cambiare_password) {
        if (!currentPassword || !verifyPassword(currentPassword, row.password_hash)) {
          res.status(400).json({ detail: "La password attuale non è corretta." });
          return;
        }
      } else if (verifyPassword(newPassword, row.password_hash)) {
        res.status(400).json({ detail: "Scegli una nuova password diversa dalla password temporanea." });
        return;
      }

      const newHash = hashPassword(newPassword);
      const updated = await neonQuery(
        `UPDATE profili
         SET password_hash = $1, deve_cambiare_password = FALSE
         WHERE id::text = $2
         RETURNING id, email, password_hash, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at`,
        [newHash, req.user!.id]
      );
      const mapped = mapProfiloRow(updated.rows[0])!;
      const idx = db.users.findIndex((u) => u.id === mapped.id);
      if (idx >= 0) {
        db.users[idx] = { ...mapped, password_hash: newHash };
      } else {
        db.users.push({ ...mapped, password_hash: newHash });
      }
      res.json({ ok: true, user: mapped });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il cambio password.") });
      return;
    }
  }

  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ detail: "Profilo utente non trovato." });
    return;
  }
  if (!user.deve_cambiare_password) {
    if (!currentPassword || !verifyPassword(currentPassword, user.password_hash)) {
      res.status(400).json({ detail: "La password attuale non è corretta." });
      return;
    }
  } else if (verifyPassword(newPassword, user.password_hash)) {
    res.status(400).json({ detail: "Scegli una nuova password diversa dalla password temporanea." });
    return;
  }
  user.password_hash = hashPassword(newPassword);
  user.deve_cambiare_password = false;
  res.json({ ok: true, user: cleanUser(user) });
});

function cryptoRandomToken(): string {
  return newId() + newId();
}

apiRouter.post("/imposta-password", async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const nuovaPassword = String(req.body?.nuova_password ?? req.body?.password ?? req.body?.new_password ?? "");

  if (!token) {
    res.status(400).json({ detail: "Token di attivazione mancante." });
    return;
  }
  if (nuovaPassword.length < 8) {
    res.status(400).json({ detail: "La nuova password deve contenere almeno 8 caratteri." });
    return;
  }
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Database Neon non configurato sul server." });
    return;
  }

  try {
    await ensureNeonSchema();
    const { rows } = await neonQuery(
      `SELECT id, nome_ditta, email
       FROM artigiani
       WHERE reset_token = $1
         AND reset_token_scadenza IS NOT NULL
         AND reset_token_scadenza > NOW()
       LIMIT 1`,
      [token]
    );
    const artigiano = rows[0];
    if (!artigiano) {
      res.status(400).json({ detail: "Link non valido o scaduto. Richiedi un nuovo link di attivazione." });
      return;
    }

    const sha256PasswordHash = await sha256Hex(nuovaPassword);
    const updatedArtigianoRes = await neonQuery(
      `UPDATE artigiani
       SET password_hash = $1,
           deve_cambiare_password = FALSE,
           reset_token = NULL,
           reset_token_scadenza = NULL
       WHERE id = $2 AND reset_token = $3
       RETURNING id, nome_ditta, email, categoria, citta, deve_cambiare_password, creato_il`,
      [sha256PasswordHash, artigiano.id, token]
    );
    if (!updatedArtigianoRes.rows[0]) {
      res.status(400).json({ detail: "Link già utilizzato o scaduto." });
      return;
    }

    const cleanEmail = String(artigiano.email || "").trim().toLowerCase();
    const bcryptHash = hashPassword(nuovaPassword);
    const profUpdateRes = await neonQuery(
      `UPDATE profili
       SET password_hash = $1, deve_cambiare_password = FALSE, suspended = FALSE
       WHERE LOWER(email) = $2
       RETURNING id, email, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at`,
      [bcryptHash, cleanEmail]
    );

    let mappedUser: any = profUpdateRes.rows[0] ? mapProfiloRow(profUpdateRes.rows[0]) : null;
    if (mappedUser) {
      const idx = db.users.findIndex((u) => u.id === mappedUser.id);
      if (idx >= 0) db.users[idx] = { ...mappedUser, password_hash: bcryptHash };
      else db.users.push({ ...mappedUser, password_hash: bcryptHash });
    }

    const azRes = mappedUser
      ? await neonQuery(
          `SELECT * FROM aziende WHERE owner_id::text = $1 OR LOWER(email) = $2 ORDER BY created_at DESC LIMIT 1`,
          [mappedUser.id, cleanEmail]
        )
      : await neonQuery(
          `SELECT * FROM aziende WHERE LOWER(email) = $1 ORDER BY created_at DESC LIMIT 1`,
          [cleanEmail]
        );
    const mappedAz = azRes.rows[0] ? mapAziendaRow(azRes.rows[0], false) : null;

    const redirectTo = mappedAz?.id ? `/aziende/${mappedAz.id}` : "/dashboard";
    const tokens = mappedUser ? setAuthCookies(req, res, mappedUser.id, mappedUser.email) : {};

    res.json({
      ok: true,
      message: "Password impostata con successo.",
      redirect_to: redirectTo,
      artigiano: updatedArtigianoRes.rows[0],
      user: mappedUser,
      azienda: mappedAz,
      ...tokens,
    });
  } catch (err: any) {
    res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'impostazione della password.") });
  }
});

// ---------- AZIENDE & GALLERY ----------

apiRouter.get("/aziende/categorie-count", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (isNeonConfigured()) {
    try {
      const bypassCache =
        Boolean(req.query?._t || req.query?.refresh) ||
        String(req.headers["cache-control"] || "").toLowerCase().includes("no-cache");
      const [allItems, activeCategoryNames] = await Promise.all([
        fetchActiveAziendeAndProfiliExpress(true),
        fetchActiveServiceCategoryNames(neonQuery, { bypassCache }),
      ]);
      res.json(aggregateCategoryCounts(allItems, activeCategoryNames));
      return;
    } catch (err: any) {
      res
        .status(isNeonQuotaErrorCore(err) ? 402 : 500)
        .json({ detail: sanitizePgError(err, "Errore nel calcolo delle categorie.") });
      return;
    }
  }

  const activeAziende = getPublicAziendeStore(true);
  res.json(aggregateCategoryCounts(activeAziende));
});

apiRouter.get("/aziende/mine", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json(null);
    return;
  }
  const u = cleanUser(rawUser);
  if (u.role !== "azienda") {
    res.json(null);
    return;
  }
  try {
    const resolved = await resolveAziendaForUserExpress(u);
    res.json(resolved.mapped || mapProfiloToAziendaFallback(u, false));
  } catch {
    res.json(mapProfiloToAziendaFallback(u, false));
  }
});

apiRouter.put("/aziende/mine", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  if (req.user?.deve_cambiare_password) {
    res.status(403).json({
      detail: "Cambio password obbligatorio al primo accesso.",
      code: "PASSWORD_CHANGE_REQUIRED",
    });
    return;
  }
  const b = req.body || {};
  const resolved = await resolveAziendaForUserExpress(req.user!);

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      if (!resolved.rawRow) {
        const azId = adaptIdForColumn(schemaMeta, "aziende", "id", undefined, { allowNull: false, generateIfEmpty: true })!;
        const ownerVal = adaptIdForColumn(schemaMeta, "aziende", "owner_id", req.user!.id, { allowNull: false });
        const nome = String(b.nome || req.user!.name || req.user!.email.split("@")[0] || "Azienda").trim();
        const nextCats = Array.isArray(b.categorie)
          ? b.categorie.map((c: unknown) => String(c || "").trim()).filter(Boolean)
          : [];
        const nextSubcats = Array.isArray(b.sottocategorie)
          ? b.sottocategorie.map((s: unknown) => String(s || "").trim()).filter(Boolean)
          : [];
        const nextZones = Array.isArray(b.zone)
          ? b.zone.map((z: unknown) => String(z || "").trim()).filter(Boolean)
          : [];
        const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", nextCats);
        const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", nextSubcats);
        const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", nextZones);
        const rawAddr1 = String(b.indirizzo || "").trim();
        const rawAddr2 = String(b.indirizzo_2 || "").trim();
        const rawAddr3 = String(b.indirizzo_3 || "").trim();
        let nextLocation = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
        if (!nextLocation && (rawAddr1 || rawAddr2 || rawAddr3 || nextZones.length > 0)) {
          nextLocation = await geocodeAddressNominatimCore({
            indirizzo: rawAddr1,
            indirizzo_2: rawAddr2,
            indirizzo_3: rawAddr3,
            zone: nextZones,
          }).catch(() => null);
        }
        const contactEmail = b.email !== undefined && b.email !== null ? String(b.email).trim().toLowerCase() : String(req.user!.email || "").trim().toLowerCase();
        const contactPec = b.pec !== undefined && b.pec !== null ? String(b.pec).trim().toLowerCase() : "";
        if (!isValidOptionalEmailCore(contactEmail)) {
          res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
          return;
        }
        if (!isValidOptionalEmailCore(contactPec)) {
          res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
          return;
        }
        const createdAt = nowIso();
        const inserted = await neonQuery(
          `INSERT INTO aziende (
             id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, email, pec,
             sito, indirizzo, indirizzo_2, indirizzo_3, emergenze, emergenze_weekend, emergenze_notturno, emergenze_telefono,
             location, verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status, verified_at,
             plan, piano, subscription_status, founder50, attivo, suspended, created_at
           ) VALUES (
             $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17, $18, $19,
             $20::jsonb, FALSE, FALSE, FALSE, TRUE, FALSE, FALSE, 'pending', NULL,
             'free', 'free', 'none', FALSE, TRUE, FALSE, $21::timestamptz
           ) RETURNING *`,
          [
            azId,
            ownerVal,
            nome,
            catParam.value,
            subcatParam.value,
            zoneParam.value,
            String(b.piva || "").trim(),
            String(b.descrizione || ""),
            String(b.telefono ?? req.user!.telefono ?? "").trim(),
            contactEmail,
            contactPec,
            String(b.sito || "").trim(),
            String(b.indirizzo || "").trim(),
            String(b.indirizzo_2 || "").trim(),
            String(b.indirizzo_3 || "").trim(),
            Boolean(b.emergenze),
            Boolean(b.emergenze_weekend),
            Boolean(b.emergenze_notturno),
            String(b.emergenze_telefono || "").trim(),
            nextLocation ? JSON.stringify(nextLocation) : null,
            createdAt,
          ]
        );
        const mapped = mapAziendaRow(inserted.rows[0], false);
        db.aziende.push(mapped as any);
        res.json(mapped);
        return;
      }

      const cur = resolved.rawRow;
      const nextCats = Array.isArray(b.categorie)
        ? b.categorie.map((c: unknown) => String(c || "").trim()).filter(Boolean)
        : normalizeTextArray(cur.categorie);
      const nextSubcats = Array.isArray(b.sottocategorie)
        ? b.sottocategorie.map((s: unknown) => String(s || "").trim()).filter(Boolean)
        : normalizeTextArray(cur.sottocategorie);
      const nextZones = Array.isArray(b.zone)
        ? b.zone.map((z: unknown) => String(z || "").trim()).filter(Boolean)
        : normalizeTextArray(cur.zone);
      const nextIndirizzo = b.indirizzo !== undefined && b.indirizzo !== null ? String(b.indirizzo).trim() : cur.indirizzo || "";
      const nextIndirizzo2 = b.indirizzo_2 !== undefined && b.indirizzo_2 !== null ? String(b.indirizzo_2).trim() : cur.indirizzo_2 || "";
      const nextIndirizzo3 = b.indirizzo_3 !== undefined && b.indirizzo_3 !== null ? String(b.indirizzo_3).trim() : cur.indirizzo_3 || "";
      const explicitLoc = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
      const existingLoc = normalizeGeoLocationPoint(cur.location);
      const addressChanged =
        nextIndirizzo !== String(cur.indirizzo || "").trim() ||
        nextIndirizzo2 !== String(cur.indirizzo_2 || "").trim() ||
        nextIndirizzo3 !== String(cur.indirizzo_3 || "").trim() ||
        nextZones.join("|") !== normalizeTextArray(cur.zone).join("|");
      let nextLocation = explicitLoc || existingLoc;
      if (!explicitLoc && (!existingLoc || addressChanged)) {
        const geocoded = await geocodeAddressNominatimCore({
          indirizzo: nextIndirizzo,
          indirizzo_2: nextIndirizzo2,
          indirizzo_3: nextIndirizzo3,
          zone: nextZones,
        }).catch(() => null);
        if (geocoded) nextLocation = geocoded;
      }
      const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", nextCats);
      const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", nextSubcats);
      const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", nextZones);

      const nextEmail = b.email !== undefined && b.email !== null ? String(b.email).trim().toLowerCase() : String(cur.email || "").trim().toLowerCase();
      const nextPec = b.pec !== undefined && b.pec !== null ? String(b.pec).trim().toLowerCase() : String(cur.pec || "").trim().toLowerCase();
      if (!isValidOptionalEmailCore(nextEmail)) {
        res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
        return;
      }
      if (!isValidOptionalEmailCore(nextPec)) {
        res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
        return;
      }

      const updated = await neonQuery(
        `UPDATE aziende SET
           nome = $1,
           categorie = $2${catParam.cast},
           sottocategorie = $3${subcatParam.cast},
           zone = $4${zoneParam.cast},
           piva = $5,
           descrizione = $6,
           telefono = $7,
           sito = $8,
           emergenze = $9,
           emergenze_weekend = $10,
           emergenze_notturno = $11,
           emergenze_telefono = $12,
           location = $13::jsonb,
           indirizzo = $14,
           indirizzo_2 = $15,
           indirizzo_3 = $16,
           email = $17,
           pec = $18
         WHERE id::text = $19
         RETURNING *`,
        [
          b.nome !== undefined && b.nome !== null ? String(b.nome).trim() : cur.nome,
          catParam.value,
          subcatParam.value,
          zoneParam.value,
          b.piva !== undefined && b.piva !== null ? String(b.piva).trim() : cur.piva || "",
          b.descrizione !== undefined && b.descrizione !== null ? String(b.descrizione) : cur.descrizione || "",
          b.telefono !== undefined && b.telefono !== null ? String(b.telefono).trim() : cur.telefono || "",
          b.sito !== undefined && b.sito !== null ? String(b.sito).trim() : cur.sito || "",
          b.emergenze !== undefined && b.emergenze !== null ? Boolean(b.emergenze) : Boolean(cur.emergenze),
          b.emergenze_weekend !== undefined && b.emergenze_weekend !== null ? Boolean(b.emergenze_weekend) : Boolean(cur.emergenze_weekend),
          b.emergenze_notturno !== undefined && b.emergenze_notturno !== null ? Boolean(b.emergenze_notturno) : Boolean(cur.emergenze_notturno),
          b.emergenze_telefono !== undefined && b.emergenze_telefono !== null ? String(b.emergenze_telefono).trim() : cur.emergenze_telefono || "",
          nextLocation ? JSON.stringify(nextLocation) : null,
          b.indirizzo !== undefined && b.indirizzo !== null ? String(b.indirizzo).trim() : cur.indirizzo || "",
          b.indirizzo_2 !== undefined && b.indirizzo_2 !== null ? String(b.indirizzo_2).trim() : cur.indirizzo_2 || "",
          b.indirizzo_3 !== undefined && b.indirizzo_3 !== null ? String(b.indirizzo_3).trim() : cur.indirizzo_3 || "",
          nextEmail,
          nextPec,
          cur.id,
        ]
      );
      const mapped = mapAziendaRow(updated.rows[0], false);
      const idx = db.aziende.findIndex((a) => a.id === mapped.id);
      if (idx >= 0) db.aziende[idx] = mapped;
      else db.aziende.push(mapped as any);
      res.json(mapped);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento del profilo aziendale.") });
      return;
    }
  }

  let az = aziendaForUser(req.user!.id);
  if (!az && resolved.isSyntheticProfilo && resolved.mapped) {
    az = { ...resolved.mapped, id: newId(), owner_id: req.user!.id };
    db.aziende.push(az!);
  }
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  if (b.email !== undefined && b.email !== null && !isValidOptionalEmailCore(b.email)) {
    res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
    return;
  }
  if (b.pec !== undefined && b.pec !== null && !isValidOptionalEmailCore(b.pec)) {
    res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
    return;
  }
  const fields = [
    "nome",
    "categorie",
    "sottocategorie",
    "zone",
    "piva",
    "descrizione",
    "telefono",
    "indirizzo",
    "indirizzo_2",
    "indirizzo_3",
    "sito",
    "emergenze",
    "emergenze_weekend",
    "emergenze_notturno",
    "emergenze_telefono",
  ] as const;

  for (const k of fields) {
    if (b[k] !== undefined && b[k] !== null) {
      (az as any)[k] = b[k];
    }
  }
  if (b.email !== undefined && b.email !== null) az.email = String(b.email).trim().toLowerCase();
  if (b.pec !== undefined && b.pec !== null) az.pec = String(b.pec).trim().toLowerCase();
  if (typeof b.lat === "number" && typeof b.lng === "number") {
    az.location = { type: "Point", coordinates: [b.lng, b.lat] };
  }
  res.json(cleanAzienda(az));
});

apiRouter.post("/aziende/mine/verifica", requireRoles("azienda"), (req: AuthedRequest, res) => {
  const az = aziendaForUser(req.user!.id);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  if (az.verification_status === "in_attesa") {
    res.status(400).json({ detail: "Richiesta gia in lavorazione" });
    return;
  }
  if (!az.piva) {
    res.status(400).json({ detail: "Inserisci la Partita IVA prima di richiedere la verifica" });
    return;
  }
  az.verification_status = "in_attesa";
  az.docs = [
    { tipo: "P.IVA", valore: az.piva },
  ];
  az.docs_uploaded_at = nowIso();
  notifyAdmins(
    "Nuova richiesta di verifica",
    `L'azienda ${az.nome} ha inviato la Partita IVA per la verifica PRO.`
  );
  res.json({ ok: true, verification_status: "in_attesa" });
});

apiRouter.get("/aziende/mine/foto", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json({ foto: [] });
    return;
  }
  const u = cleanUser(rawUser);
  if (u.role !== "azienda") {
    res.json({ foto: [] });
    return;
  }
  if (isNeonConfigured()) {
    try {
      const cleanEmail = String(u.email || "").trim().toLowerCase();
      const { rows } = await neonQuery(
        `SELECT foto FROM aziende
         WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(COALESCE(email, '')) = $2)
         ORDER BY (CASE WHEN owner_id::text = $1 THEN 0 ELSE 1 END), created_at DESC
         LIMIT 1`,
        [u.id, cleanEmail]
      );
      const foto = rows[0] ? (normalizeJsonb(rows[0].foto, [], "foto") as FotoEntry[]) : [];
      res.json({ foto });
      return;
    } catch {
      res.json({ foto: [] });
      return;
    }
  }
  const az = aziendaForUser(u.id);
  res.json({ foto: Array.isArray(az?.foto) ? az.foto : [] });
});

apiRouter.post("/aziende/mine/foto", requireRoles("azienda"), handleAnyUpload, async (req: AuthedRequest, res) => {
  const files = extractUploadedImageFiles(req).slice(0, 6);
  if (files.length === 0) {
    res.status(400).json({ detail: "Seleziona almeno una foto da caricare" });
    return;
  }
  const normalizedMimes: string[] = [];
  for (const f of files) {
    const resolvedMime = resolveUploadedImageMime(f.mimetype, f.originalname);
    if (!resolvedMime) {
      res.status(400).json({ detail: "Formato non supportato: usa JPG, PNG o WEBP" });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      res.status(400).json({ detail: "Immagine troppo grande (max 5 MB)" });
      return;
    }
    normalizedMimes.push(resolvedMime);
  }

  if (isNeonConfigured()) {
    try {
      const cur = await ensureRealAziendaRowForUserExpress(req.user!);
      if (!cur) {
        res.status(404).json({ detail: "Profilo azienda non trovato" });
        return;
      }
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as FotoEntry[];
      if (curFoto.length + files.length > 6) {
        res.status(400).json({ detail: `Massimo 6 foto nel portfolio: puoi aggiungerne ancora ${Math.max(0, 6 - curFoto.length)}` });
        return;
      }
      const nextFoto = [...curFoto];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        nextFoto.push(await storeUploadedFilePersistent(req.user!.id, `gallery/${cur.id}`, f.buffer, normalizedMimes[i], f.originalname, true));
      }
      await neonQuery(`UPDATE aziende SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), cur.id]);
      const memAz = aziendaForUser(req.user!.id);
      if (memAz) memAz.foto = nextFoto;
      res.json({ foto: nextFoto });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il caricamento delle foto.") });
      return;
    }
  }

  const az = (await ensureRealAziendaRowForUserExpress(req.user!)) || aziendaForUser(req.user!.id);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  az.foto = az.foto || [];
  if (az.foto.length + files.length > 6) {
    res.status(400).json({ detail: `Massimo 6 foto nel portfolio: puoi aggiungerne ancora ${Math.max(0, 6 - az.foto.length)}` });
    return;
  }
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    az.foto.push(storeUploadedFile(req.user!.id, `gallery/${az.id}`, f.buffer, normalizedMimes[i], f.originalname));
  }
  res.json({ foto: az.foto });
});

apiRouter.delete("/aziende/mine/foto/:foto_id", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const cur = await ensureRealAziendaRowForUserExpress(req.user!);
      if (!cur) {
        res.status(404).json({ detail: "Profilo azienda non trovato" });
        return;
      }
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as FotoEntry[];
      const target = curFoto.find((f) => f.id === req.params.foto_id);
      if (!target) {
        res.status(404).json({ detail: "Foto non trovata" });
        return;
      }
      await markFileDeletedPersistent(target.path);
      const nextFoto = curFoto.filter((f) => f.id !== req.params.foto_id);
      await neonQuery(`UPDATE aziende SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), cur.id]);
      const memAz = aziendaForUser(req.user!.id);
      if (memAz) memAz.foto = nextFoto;
      res.json({ foto: nextFoto });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la rimozione della foto.") });
      return;
    }
  }

  const az = aziendaForUser(req.user!.id);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  az.foto = az.foto || [];
  const target = az.foto.find((f) => f.id === req.params.foto_id);
  if (!target) {
    res.status(404).json({ detail: "Foto non trovata" });
    return;
  }
  const stored = db.files.get(target.path);
  if (stored) stored.is_deleted = true;
  az.foto = az.foto.filter((f) => f.id !== req.params.foto_id);
  res.json({ foto: az.foto });
});

apiRouter.post("/aziende/mine/logo", requireRoles("azienda"), handleAnyUpload, async (req: AuthedRequest, res) => {
  const f = extractUploadedImageFiles(req)[0];
  const resolvedMime = f ? resolveUploadedImageMime(f.mimetype, f.originalname) : null;
  if (!f || !resolvedMime) {
    res.status(400).json({ detail: "Formato non supportato: usa JPG, PNG o WEBP" });
    return;
  }
  if (f.size > 5 * 1024 * 1024) {
    res.status(400).json({ detail: "Immagine troppo grande (max 5 MB)" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const cur = await ensureRealAziendaRowForUserExpress(req.user!);
      if (!cur) {
        res.status(404).json({ detail: "Profilo azienda non trovato" });
        return;
      }
      const entry = await storeUploadedFilePersistent(req.user!.id, `logo/${cur.id}`, f.buffer, resolvedMime, f.originalname, true);
      await neonQuery(`UPDATE aziende SET logo_url = $1 WHERE id::text = $2`, [entry.path, cur.id]);
      const memAz = aziendaForUser(req.user!.id);
      if (memAz) memAz.logo = entry.path;
      res.json({ logo: entry.path, logo_url: entry.path });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il caricamento del logo.") });
      return;
    }
  }

  const az = (await ensureRealAziendaRowForUserExpress(req.user!)) || aziendaForUser(req.user!.id);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  const entry = storeUploadedFile(req.user!.id, `logo/${az.id}`, f.buffer, resolvedMime, f.originalname);
  az.logo = entry.path;
  res.json({ logo: az.logo, logo_url: az.logo });
});

apiRouter.delete("/aziende/mine/logo", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const cur = await ensureRealAziendaRowForUserExpress(req.user!);
      if (!cur) {
        res.status(404).json({ detail: "Profilo azienda non trovato" });
        return;
      }
      if (cur.logo_url) {
        await markFileDeletedPersistent(String(cur.logo_url));
      }
      await neonQuery(`UPDATE aziende SET logo_url = NULL WHERE id::text = $1`, [cur.id]);
      const memAz = aziendaForUser(req.user!.id);
      if (memAz) memAz.logo = null;
      res.json({ logo: null, logo_url: null });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la rimozione del logo.") });
      return;
    }
  }

  const az = aziendaForUser(req.user!.id);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  if (az.logo && db.files.has(az.logo)) {
    db.files.get(az.logo)!.is_deleted = true;
  }
  az.logo = null;
  res.json({ logo: null, logo_url: null });
});

apiRouter.get("/files/*", async (req, res) => {
  const filePath = String((req.params as any)[0] || "").trim();
  if (!filePath) {
    res.status(404).json({ detail: "File non trovato" });
    return;
  }
  let rec = db.files.get(filePath);
  if ((!rec || rec.is_deleted) && isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT path, owner_id, content_type, filename, data_base64, is_public, is_deleted, created_at
         FROM file_blobs
         WHERE path = $1 AND COALESCE(is_deleted, FALSE) = FALSE
         LIMIT 1`,
        [filePath]
      );
      if (rows[0] && rows[0].data_base64) {
        rec = {
          path: String(rows[0].path),
          data: Buffer.from(String(rows[0].data_base64), "base64"),
          content_type: String(rows[0].content_type || "image/jpeg"),
          owner_id: String(rows[0].owner_id || ""),
          is_deleted: false,
          is_public: rows[0].is_public !== false,
          created_at: rows[0].created_at instanceof Date ? rows[0].created_at.toISOString() : String(rows[0].created_at || nowIso()),
        };
        db.files.set(filePath, rec);
      }
    } catch {
      /* fallback */
    }
  }

  if (!rec || rec.is_deleted) {
    res.status(404).json({ detail: "File non trovato" });
    return;
  }

  // Se il file è privato (es. foto dei lavori di una richiesta preventivo), verifica i permessi
  if (!rec.is_public) {
    const u = getUserFromRequest(req);
    if (!u) {
      res.status(401).json({ detail: "Autenticazione richiesta per visualizzare questo file" });
      return;
    }

    const isOwner = rec.owner_id === u.id || u.role === "admin";
    let isAuthorizedAzienda = false;

    if (!isOwner && u.role === "azienda") {
      if (isNeonConfigured()) {
        try {
          const resolvedAz = await resolveAziendaForUserExpress(u);
          if (resolvedAz.mapped) {
            const azId = String(resolvedAz.mapped.id);
            const azCats = normalizeTextArray(resolvedAz.mapped.categorie);
            const reqRes = await neonQuery(
              `SELECT id, categoria, stato, foto FROM richieste WHERE COALESCE(foto::text, '') ILIKE $1`,
              [`%${filePath}%`]
            );
            for (const r of reqRes.rows) {
              const fotos = normalizeJsonb(r.foto, [], "foto") as FotoEntry[];
              if (!fotos.some((f) => f.path === filePath)) continue;
              const respRes = await neonQuery(
                `SELECT 1 FROM risposte WHERE richiesta_id::text = $1 AND azienda_id::text = $2 LIMIT 1`,
                [String(r.id), azId]
              );
              if (respRes.rows.length > 0 || (String(r.stato || "") !== "chiusa" && matchesAziendaCategory(azCats, String(r.categoria || "")))) {
                isAuthorizedAzienda = true;
                break;
              }
            }
          }
        } catch {
          /* ignore */
        }
      } else {
        const az = aziendaForUser(u.id);
        if (az) {
          isAuthorizedAzienda = db.richieste.some((r) => {
            const hasPhoto = r.foto?.some((f) => f.path === filePath);
            if (!hasPhoto) return false;
            const responded = db.risposte.some((ris) => ris.richiesta_id === r.id && ris.azienda_id === az.id);
            return responded || (r.stato !== "chiusa" && matchesAziendaCategory(az.categorie, r.categoria));
          });
        }
      }
    }

    if (!isOwner && !isAuthorizedAzienda) {
      res.status(403).json({ detail: "Accesso non autorizzato a questo file protetto" });
      return;
    }
  }

  res.setHeader("Content-Type", rec.content_type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", rec.is_public ? "public, max-age=31536000, immutable" : "private, no-cache");
  res.send(rec.data);
});

apiRouter.get("/aziende", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const categoria = String(req.query.categoria || "").trim();
  const sottocategoria = String(req.query.sottocategoria || "").trim();
  const zona = String(req.query.zona || "").trim();
  const q = String(req.query.q || "").trim();
  const verificate = req.query.verificate === "true";
  const emergenze = req.query.emergenze === "true";
  const weekend = req.query.weekend === "true";
  const notturno = req.query.notturno === "true";
  const lat = req.query.lat !== undefined && req.query.lat !== "" ? Number(req.query.lat) : null;
  const lng = req.query.lng !== undefined && req.query.lng !== "" ? Number(req.query.lng) : null;
  const radiusKm = req.query.radius_km ? Number(req.query.radius_km) : 25;
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const offset = Math.max(0, Number(req.query.offset || 0));
  const paginated = req.query.paginated === "1" || req.query.paginated === "true";

  const filterOpts = {
    categoria,
    sottocategoria,
    zona,
    q,
    verificate,
    emergenze,
    weekend,
    notturno,
    lat,
    lng,
    radiusKm,
  };

  if (isNeonConfigured()) {
    try {
      const allItems = await fetchActiveAziendeAndProfiliExpress(true);
      const filtered = filterAndSortAziendeCore(allItems, filterOpts);
      const paged = filtered.slice(offset, offset + limit);
      const hasMore = offset + limit < filtered.length;

      if (paginated) {
        res.json({ items: paged, has_more: hasMore });
      } else {
        res.json(paged);
      }
      return;
    } catch (err: any) {
      res
        .status(isNeonQuotaErrorCore(err) ? 402 : 500)
        .json({ detail: sanitizePgError(err, "Impossibile caricare l'elenco delle aziende da Neon.") });
      return;
    }
  }

  const allItems = getPublicAziendeStore(true);
  const filtered = filterAndSortAziendeCore(allItems, filterOpts);
  const paged = filtered.slice(offset, offset + limit);
  if (paginated) {
    res.json({ items: paged, has_more: offset + limit < filtered.length });
  } else {
    res.json(paged);
  }
});

apiRouter.get("/aziende/:azienda_id", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const adminAccess = isAdminAuthorized(req);
  const reqId = String(req.params.azienda_id || "").trim();
  const profiloId = reqId.startsWith("profilo-") ? reqId.slice("profilo-".length) : reqId;
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [reqId]);
      if (rows[0]) {
        if ((Boolean(rows[0].suspended) || rows[0].attivo === false) && !adminAccess) {
          res.status(404).json({ detail: "Azienda non trovata" });
          return;
        }
        res.json(mapAziendaRow(rows[0], !adminAccess));
        return;
      }
      if (adminAccess) {
        const pRes = await neonQuery(
          `SELECT * FROM profili WHERE id::text = $1 LIMIT 1`,
          [profiloId]
        ).catch(() => ({ rows: [] as any[] }));
        if (pRes.rows[0] && String(pRes.rows[0].role || "").toLowerCase() === "azienda") {
          res.json(mapProfiloToAziendaFallback(pRes.rows[0], false));
          return;
        }
      }
      res.status(404).json({ detail: "Azienda non trovata" });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento del profilo azienda.") });
      return;
    }
  }
  const allStore = getPublicAziendeStore(!adminAccess);
  const az =
    db.aziende.find((a) => a.id === reqId) ||
    allStore.find((a) => a.id === reqId || a.id === `profilo-${profiloId}`);
  if (!az || ((az.suspended || az.attivo === false) && !adminAccess)) {
    res.status(404).json({ detail: "Azienda non trovata" });
    return;
  }
  res.json(cleanAzienda(az, !adminAccess));
});

apiRouter.get("/aziende/:azienda_id/recensioni", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const adminAccess = isAdminAuthorized(req);
  const aziendaId = req.params.azienda_id;
  if (isNeonConfigured()) {
    try {
      const azRes = await neonQuery(
        `SELECT id, nome, suspended, attivo FROM aziende WHERE id::text = $1 LIMIT 1`,
        [aziendaId]
      );
      if (azRes.rows[0] && (Boolean(azRes.rows[0].suspended) || azRes.rows[0].attivo === false) && !adminAccess) {
        res.status(404).json({ detail: "Azienda non trovata" });
        return;
      }
      const azNome = azRes.rows[0]?.nome ? String(azRes.rows[0].nome) : null;
      const schemaMeta = await getNeonSchemaMeta().catch(() => null);
      const hasSourceCol = Boolean(schemaMeta?.company_reviews?.source);
      const [jobRes, companyRevRes] = await Promise.all([
        neonQuery(
          `SELECT r.id, r.richiesta_id, r.azienda_id, r.client_id, r.client_name, r.voto, r.commento, r.created_at,
                  COALESCE(p.verified, p.verificato, FALSE) AS client_verified,
                  p.avatar_url AS client_avatar_url,
                  COALESCE(p.citta, '') AS client_citta
           FROM recensioni r
           LEFT JOIN profili p ON p.id::text = r.client_id::text
           WHERE r.azienda_id::text = $1
           ORDER BY r.created_at DESC
           LIMIT 50`,
          [aziendaId]
        ),
        neonQuery(
          `SELECT id, azienda_id, azienda_nome, author_name, author_meta, avatar_url, rating, comment, positiva, location, service_category, period_label, ${
            hasSourceCol ? "source" : "NULL::text AS source"
          }, is_active, created_at
           FROM company_reviews
           WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE
           ORDER BY created_at DESC LIMIT 50`,
          [aziendaId]
        ),
      ]);
      const normalizedJob = jobRes.rows.map((r: any) => {
        const clientVerified = Boolean(r.client_verified);
        const parsedVoto = parseReviewRatingValue(r.voto);
        return {
          id: String(r.id),
          richiesta_id: r.richiesta_id || null,
          azienda_id: String(r.azienda_id || aziendaId),
          azienda_nome: azNome,
          client_id: r.client_id || null,
          client_name: String(r.client_name || "").trim(),
          client_verified: clientVerified,
          author_name: String(r.client_name || "").trim(),
          author_badge: clientVerified ? "Cliente verificato" : "Cliente",
          author_meta: null,
          avatar_url: r.client_avatar_url ? String(r.client_avatar_url) : null,
          voto: parsedVoto,
          rating: parsedVoto,
          commento: String(r.commento || "").trim(),
          comment: String(r.commento || "").trim(),
          positiva: null,
          location: r.client_citta ? String(r.client_citta).trim() : null,
          service_category: null,
          period_label: null,
          created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIso()),
        };
      });
      const normalizedCompany = companyRevRes.rows.map((r: any) => {
        const mapped = mapCompanyReviewRow(r)!;
        return {
          ...mapped,
          azienda_nome: mapped.azienda_nome || azNome,
          client_name: mapped.author_name,
          voto: mapped.rating,
          commento: mapped.comment,
        };
      });
      const combined = [...normalizedCompany, ...normalizedJob].sort((a, b) =>
        String(b.created_at).localeCompare(String(a.created_at))
      );
      res.json(combined.slice(0, 50));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle recensioni.") });
      return;
    }
  }
  const az = db.aziende.find((a) => a.id === aziendaId);
  if (!az || (az.suspended && !adminAccess)) {
    res.status(404).json({ detail: "Azienda non trovata" });
    return;
  }
  const jobDocs = db.recensioni
    .filter((r) => r.azienda_id === az.id)
    .map((r) => {
      const clientUser = db.users.find((u) => u.id === r.client_id);
      const clientVerified = Boolean(clientUser?.verified ?? clientUser?.verificato ?? false);
      return {
        ...r,
        azienda_nome: az.nome,
        client_verified: clientVerified,
        author_name: r.client_name,
        author_badge: clientVerified ? "Cliente verificato" : "Cliente",
        author_meta: null,
        avatar_url: clientUser?.avatar_url || null,
        rating: r.voto,
        comment: r.commento,
        positiva: null,
        location: clientUser?.citta || null,
        service_category: null,
        period_label: null,
      };
    });
  const companyDocs = db.company_reviews
    .filter((r) => r.azienda_id === az.id && r.is_active)
    .map((r) => ({
      ...r,
      azienda_nome: r.azienda_nome || az.nome,
      client_name: r.author_name,
      voto: r.rating,
      commento: r.comment,
    }));
  const combined = [...companyDocs, ...jobDocs].sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json(combined);
});

apiRouter.post("/aziende/:azienda_id/recensioni", async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  const aziendaId = String(req.params.azienda_id || "").trim();
  const b = req.body || {};
  const authedUser = getUserFromRequest(req);

  const rating = parseReviewRatingValue(b.rating ?? b.voto ?? b.stelle ?? b.punteggio ?? b.stars);
  if (rating === null || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ detail: "Seleziona una valutazione valida da 1 a 5 stelle." });
    return;
  }
  const comment = String(b.comment ?? b.commento ?? b.testo ?? "").trim();
  if (comment.length < 5) {
    res.status(400).json({ detail: "Scrivi almeno 5 caratteri nel commento della recensione." });
    return;
  }
  if (comment.length > 1800) {
    res.status(400).json({ detail: "Il testo della recensione può contenere al massimo 1800 caratteri." });
    return;
  }
  const authorName = String(b.author_name ?? b.client_name ?? b.autore ?? authedUser?.name ?? "").trim();
  if (authorName.length < 2) {
    res.status(400).json({ detail: "Inserisci il tuo nome (minimo 2 caratteri)." });
    return;
  }
  const serviceCategory = b.service_category ? String(b.service_category).trim().slice(0, 120) : null;
  const location = b.location ? String(b.location).trim().slice(0, 120) : null;

  if (isNeonConfigured()) {
    try {
      let targetAzId = aziendaId;
      let azNome = "";
      const azRes = await neonQuery(
        `SELECT id, nome, suspended, attivo FROM aziende WHERE id::text = $1 LIMIT 1`,
        [aziendaId]
      );
      if (azRes.rows[0]) {
        const az = azRes.rows[0];
        if (Boolean(az.suspended) || az.attivo === false) {
          res.status(403).json({
            detail: "Solo le aziende registrate e attive su CasaLavoroPRO possono ricevere recensioni.",
          });
          return;
        }
        targetAzId = String(az.id).trim();
        azNome = String(az.nome || "").trim();
      } else if (aziendaId.startsWith("profilo-")) {
        const profId = aziendaId.slice("profilo-".length).trim();
        const profRes = await neonQuery(
          `SELECT id, name, email, suspended FROM profili WHERE id::text = $1 AND LOWER(COALESCE(role, '')) IN ('azienda', 'company') LIMIT 1`,
          [profId]
        );
        const prof = profRes.rows[0];
        if (!prof || Boolean(prof.suspended)) {
          res.status(403).json({
            detail: "Questa azienda non risulta registrata su CasaLavoroPRO. Solo le aziende iscritte possono ricevere recensioni.",
          });
          return;
        }
        azNome = String(prof.name || prof.email || "").trim();
      } else {
        res.status(403).json({
          detail: "Questa azienda non risulta registrata su CasaLavoroPRO. Solo le aziende iscritte possono ricevere recensioni.",
        });
        return;
      }

      const schemaMeta = await getNeonSchemaMeta();
      const useAutoId = isIntegerColumn(schemaMeta, "company_reviews", "id");
      const createdAt = nowIso();
      const authorMeta = authedUser ? "Utente registrato CasaLavoroPRO" : "Cliente tramite link diretto";
      const inserted = useAutoId
        ? await neonQuery(
            `INSERT INTO company_reviews (azienda_id, azienda_nome, author_name, author_meta, avatar_url, rating, comment, positiva, location, service_category, period_label, is_active, created_at)
             VALUES ($1, $2, $3, $4, NULL, $5, $6, NULL, $7, $8, 'Recensione diretta', TRUE, $9::timestamptz)
             RETURNING *`,
            [targetAzId, azNome || null, authorName, authorMeta, rating, comment, location, serviceCategory, createdAt]
          )
        : await neonQuery(
            `INSERT INTO company_reviews (id, azienda_id, azienda_nome, author_name, author_meta, avatar_url, rating, comment, positiva, location, service_category, period_label, is_active, created_at)
             VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, NULL, $8, $9, 'Recensione diretta', TRUE, $10::timestamptz)
             RETURNING *`,
            [newUuidOrHex(), targetAzId, azNome || null, authorName, authorMeta, rating, comment, location, serviceCategory, createdAt]
          );

      await recomputeAziendaRatingNeon(targetAzId).catch(() => {});
      const mapped = mapCompanyReviewRow(inserted.rows[0])!;
      res.status(201).json({
        ok: true,
        item: {
          ...mapped,
          client_name: mapped.author_name,
          voto: mapped.rating,
          commento: mapped.comment,
        },
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio della recensione.") });
      return;
    }
  }

  const allStore = getPublicAziendeStore(true);
  const az = allStore.find((a) => a.id === aziendaId);
  if (!az || az.suspended || az.attivo === false) {
    res.status(403).json({
      detail: "Questa azienda non risulta registrata o attiva su CasaLavoroPRO. Solo le aziende iscritte possono ricevere recensioni.",
    });
    return;
  }
  const doc = {
    id: newUuidOrHex(),
    azienda_id: az.id,
    azienda_nome: az.nome,
    author_name: authorName,
    author_meta: authedUser ? "Utente registrato CasaLavoroPRO" : "Cliente tramite link diretto",
    avatar_url: null,
    rating,
    comment,
    positiva: null,
    location,
    service_category: serviceCategory,
    period_label: "Recensione diretta",
    is_active: true,
    created_at: nowIso(),
  };
  db.company_reviews.unshift(doc);
  recomputeAziendaRating(az.id);
  res.status(201).json({
    ok: true,
    item: {
      ...doc,
      client_name: doc.author_name,
      voto: doc.rating,
      commento: doc.comment,
    },
  });
});

apiRouter.get("/aziende/:azienda_id/offerte-lavoro", async (req, res) => {
  const adminAccess = isAdminAuthorized(req);
  if (isNeonConfigured()) {
    try {
      const azRes = await neonQuery(
        `SELECT id, suspended FROM aziende WHERE id::text = $1 LIMIT 1`,
        [req.params.azienda_id]
      );
      if (azRes.rows[0] && Boolean(azRes.rows[0].suspended) && !adminAccess) {
        res.status(404).json({ detail: "Azienda non trovata" });
        return;
      }
      const { rows } = await neonQuery(
        `SELECT id, titolo, descrizione, zona, tipo_contratto, retribuzione, contatto_email, contatto_telefono, in_evidenza, attivo, azienda_id, azienda_nome, azienda_verified, created_at
         FROM offerte_lavoro WHERE azienda_id::text = $1 AND attivo = true ORDER BY created_at DESC LIMIT 50`,
        [req.params.azienda_id]
      );
      res.json(rows);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle offerte di lavoro.") });
      return;
    }
  }
  const az = db.aziende.find((a) => a.id === req.params.azienda_id);
  if (az && az.suspended && !adminAccess) {
    res.status(404).json({ detail: "Azienda non trovata" });
    return;
  }
  const docs = db.offerte_lavoro
    .filter((o) => o.azienda_id === req.params.azienda_id && o.attivo)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ owner_id, ...rest }) => rest);
  res.json(docs);
});

// ---------- RICHIESTE, PREVENTIVI, RECENSIONI & CHAT ----------

apiRouter.post("/richieste", requireRoles("privato"), upload.array("files", 6), async (req: AuthedRequest, res) => {
  let { titolo, categoria, sottocategoria, zona, comune, provincia, azienda_id, budget, descrizione, urgente = false, foto_base64 } = req.body || {};

  categoria = String(categoria || "").trim();
  if (!categoria || categoria.length < 2) {
    categoria = "Edilizia & Muratura";
  }
  sottocategoria = String(sottocategoria || "").trim();

  zona = String(zona || "").trim();
  if (!zona || zona.length < 2) {
    res.status(400).json({ detail: "Inserisci la zona o città dell'intervento" });
    return;
  }

  descrizione = String(descrizione || "").trim();
  if (!descrizione || descrizione.length < 5) {
    descrizione = `Richiesta di intervento per ${categoria} in zona ${zona}`;
  }

  if (!titolo || String(titolo).trim().length < 3) {
    titolo = descrizione.length > 50 ? `${descrizione.slice(0, 47)}...` : descrizione;
  }

  const rawFiles = (req.files as Express.Multer.File[]) || [];
  if (rawFiles.length > 6) {
    res.status(400).json({ detail: "Massimo 6 foto consentite per richiesta" });
    return;
  }

  const normalizedMimes: string[] = [];
  for (const f of rawFiles) {
    const resolvedMime = resolveUploadedImageMime(f.mimetype, f.originalname);
    if (!resolvedMime) {
      res.status(400).json({ detail: "Formato foto non valido: usa solo JPG, PNG o WEBP" });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      res.status(400).json({ detail: `Il file ${f.originalname} supera i 5 MB consentiti` });
      return;
    }
    normalizedMimes.push(resolvedMime);
  }

  const docId = isNeonConfigured() ? newUuidOrHex() : newId();
  const fotoList: FotoEntry[] = [];

  try {
    // Salva foto caricate via multipart
    for (let i = 0; i < rawFiles.length; i++) {
      const f = rawFiles[i];
      const entry = await storeUploadedFilePersistent(req.user!.id, `richieste/${docId}`, f.buffer, normalizedMimes[i], f.originalname, false);
      fotoList.push(entry);
    }

    // Supporto opzionale per foto inviate in base64 (es. ripristinate da sessione locale)
    if (foto_base64) {
      let parsedList: any[] = [];
      try {
        parsedList = typeof foto_base64 === "string" ? JSON.parse(foto_base64) : foto_base64;
      } catch {
        parsedList = [];
      }
      if (Array.isArray(parsedList)) {
        for (const item of parsedList) {
          if (fotoList.length >= 6) break;
          if (!item || !item.data) continue;
          const dataStr = String(item.data);
          const match = dataStr.match(/^data:([^;]+);base64,(.+)$/);
          let buffer: Buffer;
          let rawMime = item.mime || "image/jpeg";
          if (match) {
            rawMime = match[1];
            buffer = Buffer.from(match[2], "base64");
          } else {
            buffer = Buffer.from(dataStr, "base64");
          }
          const mime = resolveUploadedImageMime(rawMime, item.name || "foto.jpg");
          if (!mime) continue;
          if (buffer.length > 5 * 1024 * 1024) continue;
          const entry = await storeUploadedFilePersistent(req.user!.id, `richieste/${docId}`, buffer, mime, item.name || "foto.jpg", false);
          fotoList.push(entry);
        }
      }
    }

    const doc = {
      id: docId,
      client_id: req.user!.id,
      client_name: req.user!.name,
      titolo: String(titolo).trim(),
      categoria: String(categoria).trim(),
      sottocategoria,
      zona: String(zona).trim(),
      budget: String(budget || ""),
      descrizione: String(descrizione).trim(),
      urgente: urgente === true || urgente === "true",
      stato: "aperta" as const,
      risposte_count: 0,
      foto: fotoList,
      created_at: nowIso(),
    };

    if (isNeonConfigured()) {
      await neonQuery(
        `INSERT INTO richieste (
           id, client_id, client_name, titolo, categoria, sottocategoria, zona, budget, descrizione, urgente, stato, risposte_count, foto, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'aperta', 0, $11::jsonb, $12::timestamptz)`,
        [
          doc.id,
          doc.client_id,
          doc.client_name,
          doc.titolo,
          doc.categoria,
          doc.sottocategoria,
          doc.zona,
          doc.budget,
          doc.descrizione,
          doc.urgente,
          JSON.stringify(doc.foto),
          doc.created_at,
        ]
      );
      const explicitAzRaw = String(azienda_id || "").trim();
      let targetAziendaId: string | null = null;
      if (explicitAzRaw) {
        const azCheck = await neonQuery(
          `SELECT id::text AS id FROM aziende WHERE id::text = $1 AND COALESCE(suspended, FALSE) = FALSE LIMIT 1`,
          [explicitAzRaw]
        ).catch(() => ({ rows: [] as any[] }));
        targetAziendaId = azCheck.rows[0]?.id ? String(azCheck.rows[0].id) : null;
      }

      const azRes = await neonQuery(
        `SELECT id::text AS id, owner_id, categorie, sottocategorie FROM aziende WHERE COALESCE(suspended, FALSE) = FALSE AND owner_id IS NOT NULL AND BTRIM(owner_id::text) <> ''`
      );
      const matchedAz = azRes.rows.filter((a) =>
        matchesAziendaCategory(
          normalizeTextArray(a.categorie),
          doc.categoria,
          normalizeTextArray(a.sottocategorie),
          doc.sottocategoria || ""
        )
      );
      if (!targetAziendaId && matchedAz.length === 1 && matchedAz[0]?.id) {
        targetAziendaId = String(matchedAz[0].id);
      }

      await insertPreventivoFromRichiestaPersistent({
        richiesta_id: doc.id,
        utente_id: doc.client_id,
        azienda_id: targetAziendaId,
        titolo: doc.titolo,
        client_name: doc.client_name,
        categoria: doc.categoria,
        sottocategoria: doc.sottocategoria,
        zona: doc.zona,
        comune: comune ? String(comune).trim() : "",
        provincia: provincia ? String(provincia).trim() : "",
        budget: doc.budget,
        descrizione: doc.descrizione,
        foto: doc.foto,
      });

      const notifiedOwners = new Set<string>();
      for (const a of matchedAz) {
        const ownerId = String(a.owner_id || "").trim();
        if (!ownerId || notifiedOwners.has(ownerId)) continue;
        notifiedOwners.add(ownerId);
        await notifyPersistent(
          ownerId,
          doc.urgente ? "Richiesta URGENTE di preventivo" : "Nuova richiesta di preventivo",
          `${req.user!.name} cerca: ${doc.titolo} (${doc.zona})${doc.foto.length > 0 ? ` · ${doc.foto.length} foto allegate` : ""}`,
          QUOTES_DASHBOARD_LINK
        );
      }
    } else {
      const notifiedOwners = new Set<string>();
      for (const a of db.aziende) {
        if (matchesAziendaCategory(a.categorie, doc.categoria, a.sottocategorie || [], doc.sottocategoria || "")) {
          const ownerId = String(a.owner_id || "").trim();
          if (!ownerId || notifiedOwners.has(ownerId)) continue;
          notifiedOwners.add(ownerId);
          notify(
            ownerId,
            doc.urgente ? "Richiesta URGENTE di preventivo" : "Nuova richiesta di preventivo",
            `${req.user!.name} cerca: ${doc.titolo} (${doc.zona})${doc.foto.length > 0 ? ` · ${doc.foto.length} foto allegate` : ""}`,
            QUOTES_DASHBOARD_LINK
          );
        }
      }
    }

    db.richieste.unshift(doc);
    res.json(doc);
  } catch (err: any) {
    res.status(500).json({ detail: sanitizePgError(err, "Impossibile inviare la richiesta.") });
  }
});

apiRouter.post("/richieste/:richiesta_id/foto", requireRoles("privato"), upload.array("files", 6), async (req: AuthedRequest, res) => {
  const richiestaId = String(req.params.richiesta_id || "").trim();
  const rawFiles = (req.files as Express.Multer.File[]) || [];
  if (rawFiles.length === 0) {
    res.status(400).json({ detail: "Seleziona almeno una foto da caricare" });
    return;
  }

  const normalizedMimes: string[] = [];
  for (const f of rawFiles) {
    const resolvedMime = resolveUploadedImageMime(f.mimetype, f.originalname);
    if (!resolvedMime) {
      res.status(400).json({ detail: "Formato non supportato: usa JPG, PNG o WEBP" });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      res.status(400).json({ detail: `Il file ${f.originalname} supera i 5 MB consentiti` });
      return;
    }
    normalizedMimes.push(resolvedMime);
  }

  if (isNeonConfigured()) {
    try {
      const existing = await neonQuery(`SELECT id, client_id, foto FROM richieste WHERE id::text = $1 LIMIT 1`, [richiestaId]);
      const row = existing.rows[0];
      if (!row) {
        res.status(404).json({ detail: "Richiesta non trovata" });
        return;
      }
      if (String(row.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const curFoto = normalizeJsonb(row.foto, [], "foto") as FotoEntry[];
      if (curFoto.length + rawFiles.length > 6) {
        res.status(400).json({ detail: `Massimo 6 foto per richiesta: puoi aggiungerne ancora ${Math.max(0, 6 - curFoto.length)}` });
        return;
      }
      const nextFoto = [...curFoto];
      for (let i = 0; i < rawFiles.length; i++) {
        const f = rawFiles[i];
        nextFoto.push(await storeUploadedFilePersistent(req.user!.id, `richieste/${richiestaId}`, f.buffer, normalizedMimes[i], f.originalname, false));
      }
      await neonQuery(`UPDATE richieste SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), richiestaId]);
      const memReq = db.richieste.find((x) => x.id === richiestaId);
      if (memReq) memReq.foto = nextFoto;
      res.json({ foto: nextFoto });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il caricamento delle foto.") });
      return;
    }
  }

  const r = db.richieste.find((x) => x.id === richiestaId);
  if (!r) {
    res.status(404).json({ detail: "Richiesta non trovata" });
    return;
  }
  if (r.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  r.foto = r.foto || [];
  if (r.foto.length + rawFiles.length > 6) {
    res.status(400).json({ detail: `Massimo 6 foto per richiesta: puoi aggiungerne ancora ${Math.max(0, 6 - r.foto.length)}` });
    return;
  }
  for (let i = 0; i < rawFiles.length; i++) {
    const f = rawFiles[i];
    r.foto.push(storeUploadedFile(req.user!.id, `richieste/${r.id}`, f.buffer, normalizedMimes[i], f.originalname, false));
  }
  res.json({ foto: r.foto });
});

apiRouter.delete("/richieste/:richiesta_id/foto/:foto_id", requireRoles("privato"), async (req: AuthedRequest, res) => {
  const richiestaId = String(req.params.richiesta_id || "").trim();
  const fotoId = String(req.params.foto_id || "").trim();

  if (isNeonConfigured()) {
    try {
      const existing = await neonQuery(`SELECT id, client_id, foto FROM richieste WHERE id::text = $1 LIMIT 1`, [richiestaId]);
      const row = existing.rows[0];
      if (!row) {
        res.status(404).json({ detail: "Richiesta non trovata" });
        return;
      }
      if (String(row.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const curFoto = normalizeJsonb(row.foto, [], "foto") as FotoEntry[];
      const target = curFoto.find((f) => f.id === fotoId);
      if (!target) {
        res.status(404).json({ detail: "Foto non trovata" });
        return;
      }
      await markFileDeletedPersistent(target.path);
      const nextFoto = curFoto.filter((f) => f.id !== fotoId);
      await neonQuery(`UPDATE richieste SET foto = $1::jsonb WHERE id::text = $2`, [JSON.stringify(nextFoto), richiestaId]);
      const memReq = db.richieste.find((x) => x.id === richiestaId);
      if (memReq) memReq.foto = nextFoto;
      res.json({ foto: nextFoto });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la rimozione della foto.") });
      return;
    }
  }

  const r = db.richieste.find((x) => x.id === richiestaId);
  if (!r) {
    res.status(404).json({ detail: "Richiesta non trovata" });
    return;
  }
  if (r.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  r.foto = r.foto || [];
  const target = r.foto.find((f) => f.id === fotoId);
  if (!target) {
    res.status(404).json({ detail: "Foto non trovata" });
    return;
  }
  const stored = db.files.get(target.path);
  if (stored) stored.is_deleted = true;
  r.foto = r.foto.filter((f) => f.id !== fotoId);
  res.json({ foto: r.foto });
});

apiRouter.get("/richieste/mine", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const reqRes = await neonQuery(
        `SELECT * FROM richieste WHERE client_id::text = $1 ORDER BY created_at DESC`,
        [req.user!.id]
      );
      if (reqRes.rows.length === 0) {
        res.json([]);
        return;
      }
      const reqIds = reqRes.rows.map((r) => String(r.id));
      const [rispRes, recRes] = await Promise.all([
        neonQuery(`SELECT * FROM risposte WHERE richiesta_id::text = ANY($1::text[]) ORDER BY created_at DESC`, [reqIds]),
        neonQuery(`SELECT * FROM recensioni WHERE richiesta_id::text = ANY($1::text[])`, [reqIds]),
      ]);
      const rispByReq = new Map<string, any[]>();
      for (const x of rispRes.rows) {
        const mapped = mapRispostaRow(x)!;
        const arr = rispByReq.get(mapped.richiesta_id) || [];
        arr.push(mapped);
        rispByReq.set(mapped.richiesta_id, arr);
      }
      const recByReq = new Map<string, any>();
      for (const rc of recRes.rows) {
        recByReq.set(String(rc.richiesta_id || ""), {
          id: String(rc.id),
          richiesta_id: String(rc.richiesta_id || ""),
          azienda_id: String(rc.azienda_id || ""),
          client_id: String(rc.client_id || ""),
          client_name: String(rc.client_name || ""),
          voto: Number(rc.voto) || 5,
          commento: String(rc.commento || ""),
          created_at: rc.created_at instanceof Date ? rc.created_at.toISOString() : String(rc.created_at || nowIso()),
        });
      }
      const clientVerified = Boolean(req.user!.verified ?? req.user!.verificato ?? false);
      const out = reqRes.rows.map((r) => {
        const mapped = mapRichiestaRow(r)!;
        return {
          ...mapped,
          client_verified: clientVerified,
          risposte: rispByReq.get(mapped.id) || [],
          recensione: recByReq.get(mapped.id) || null,
        };
      });
      res.json(out);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle richieste.") });
      return;
    }
  }

  const clientVerifiedMem = Boolean(req.user!.verified ?? req.user!.verificato ?? false);
  const reqs = db.richieste
    .filter((r) => r.client_id === req.user!.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const out = reqs.map((r) => ({
    ...r,
    client_verified: clientVerifiedMem,
    risposte: db.risposte
      .filter((x) => x.richiesta_id === r.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    recensione: db.recensioni.find((rc) => rc.richiesta_id === r.id) || null,
  }));
  res.json(out);
});

apiRouter.get("/richieste/feed", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json([]);
    return;
  }
  const u = cleanUser(rawUser);
  if (u.role !== "azienda") {
    res.json([]);
    return;
  }
  if (isNeonConfigured()) {
    try {
      const resolved = await resolveAziendaForUserExpress(u);
      const az = resolved.mapped;
      if (!az) {
        res.json([]);
        return;
      }
      const azId = String(az.id);
      const azCats = normalizeTextArray(az.categorie);
      const [reqRes, rispRes] = await Promise.all([
        neonQuery(
          `SELECT rq.id, rq.client_id, rq.client_name, rq.titolo, rq.categoria, rq.sottocategoria, rq.zona, rq.budget, rq.descrizione, rq.urgente, rq.stato, rq.risposte_count, rq.risposta_accettata, rq.foto, rq.created_at,
                  COALESCE(p.verified, p.verificato, FALSE) AS client_verified,
                  (COALESCE(p.suspended, FALSE) = TRUE OR COALESCE(p.attivo, TRUE) = FALSE OR COALESCE(p.active, TRUE) = FALSE) AS client_suspended
           FROM richieste rq
           LEFT JOIN profili p ON p.id::text = rq.client_id::text
           ORDER BY rq.created_at DESC
           LIMIT 100`
        ).catch(() => ({ rows: [] as any[] })),
        neonQuery(`SELECT id, richiesta_id FROM risposte WHERE azienda_id::text = $1`, [azId]).catch(() => ({
          rows: [] as any[],
        })),
      ]);
      const respondedMap = new Map<string, string>(
        rispRes.rows.map((x) => [String(x.richiesta_id), String(x.id)])
      );
      const suspendedByReq = new Map<string, boolean>(
        reqRes.rows.map((x) => [String(x.id), Boolean(x.client_suspended)])
      );
      const verifiedByReq = new Map<string, boolean>(
        reqRes.rows.map((x) => [String(x.id), Boolean(x.client_verified)])
      );
      const out = reqRes.rows
        .map((r) => mapRichiestaRow(r))
        .filter((r): r is NonNullable<ReturnType<typeof mapRichiestaRow>> => Boolean(r))
        .filter((r) => {
          if (respondedMap.has(r.id)) return true;
          if (suspendedByReq.get(r.id)) return false;
          if (r.stato === "chiusa") return false;
          return matchesAziendaCategory(
            azCats,
            r.categoria,
            Array.isArray(resolved.mapped.sottocategorie) ? resolved.mapped.sottocategorie : [],
            r.sottocategoria || ""
          );
        })
        .map((r) => ({
          ...r,
          client_verified: Boolean(verifiedByReq.get(r.id)),
          risposto: respondedMap.has(r.id),
          risposta_id: respondedMap.get(r.id) || null,
        }));
      res.json(out);
      return;
    } catch (err) {
      console.warn("[richieste/feed] fallback vuoto dopo errore query Neon:", sanitizePgError(err, "errore DB"));
      res.json([]);
      return;
    }
  }

  const resolvedMem = await resolveAziendaForUserExpress(u);
  const az = resolvedMem.mapped;
  if (!az) {
    res.json([]);
    return;
  }
  const mieRisposte = db.risposte.filter((r) => r.azienda_id === az.id);
  const respondedMap = new Map(mieRisposte.map((r) => [r.richiesta_id, r.id]));

  const reqs = db.richieste
    .filter((r) => {
      if (respondedMap.has(r.id)) return true;
      const clientUser = db.users.find((cu) => cu.id === r.client_id);
      if (clientUser && (clientUser.suspended || clientUser.attivo === false || clientUser.active === false)) {
        return false;
      }
      if (r.stato === "chiusa") return false;
      return matchesAziendaCategory(az.categorie, r.categoria, az.sottocategorie || [], r.sottocategoria || "");
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => {
      const clientUser = db.users.find((cu) => cu.id === r.client_id);
      return {
        ...r,
        client_verified: Boolean(clientUser?.verified ?? clientUser?.verificato ?? false),
        risposto: respondedMap.has(r.id),
        risposta_id: respondedMap.get(r.id) || null,
      };
    });

  res.json(reqs);
});

apiRouter.get("/aziende/me/richieste", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const resolved = await resolveAziendaForUserExpress(req.user!);
      const az = resolved.mapped;
      if (!az) {
        res.json([]);
        return;
      }
      const azId = String(az.id);
      const azCats = normalizeTextArray(az.categorie);
      const azSubcats = normalizeTextArray(az.sottocategorie);
      const azZoneContext = {
        zone: az.zone,
        indirizzo: az.indirizzo,
        indirizzo_2: az.indirizzo_2,
        indirizzo_3: az.indirizzo_3,
        location: az.location,
      };
      // Leggi sempre zone/indirizzo/location aggiornati da public.aziende (mai colonne inesistenti come provincia/comune)
      if (!resolved.isSyntheticProfilo) {
        const azGeoRes = await neonQuery(
          `SELECT zone, indirizzo, indirizzo_2, indirizzo_3, location, categorie, sottocategorie
           FROM public.aziende WHERE id::text = $1 LIMIT 1`,
          [azId]
        ).catch(() => ({ rows: [] as any[] }));
        if (azGeoRes.rows[0]) {
          const g = azGeoRes.rows[0];
          azZoneContext.zone = g.zone ?? azZoneContext.zone;
          azZoneContext.indirizzo = g.indirizzo ?? azZoneContext.indirizzo;
          azZoneContext.indirizzo_2 = g.indirizzo_2 ?? azZoneContext.indirizzo_2;
          azZoneContext.indirizzo_3 = g.indirizzo_3 ?? azZoneContext.indirizzo_3;
          azZoneContext.location = g.location ?? azZoneContext.location;
          if (Array.isArray(g.categorie) && g.categorie.length > 0) {
            azCats.splice(0, azCats.length, ...normalizeTextArray(g.categorie));
          }
          if (Array.isArray(g.sottocategorie) && g.sottocategorie.length > 0) {
            azSubcats.splice(0, azSubcats.length, ...normalizeTextArray(g.sottocategorie));
          }
        }
      }

      const [reqRes, rispRes, prevRes] = await Promise.all([
        neonQuery(
          `SELECT rq.id, rq.client_id, rq.client_name, rq.titolo, rq.categoria, rq.sottocategoria, rq.zona, rq.budget, rq.descrizione, rq.urgente, rq.stato, rq.risposte_count, rq.risposta_accettata, rq.foto, rq.created_at,
                  COALESCE(p.verified, p.verificato, FALSE) AS client_verified,
                  (COALESCE(p.suspended, FALSE) = TRUE OR COALESCE(p.attivo, TRUE) = FALSE OR COALESCE(p.active, TRUE) = FALSE) AS client_suspended
           FROM public.richieste rq
           LEFT JOIN public.profili p ON p.id::text = rq.client_id::text
           ORDER BY rq.created_at DESC
           LIMIT 150`
        ).catch(() => ({ rows: [] as any[] })),
        neonQuery(`SELECT id::text AS id, richiesta_id::text AS richiesta_id, prezzo, durata_giorni, stato FROM public.risposte WHERE azienda_id::text = $1`, [azId]).catch(() => ({
          rows: [] as any[],
        })),
        neonQuery(
          `SELECT dettagli->>'richiesta_id' AS richiesta_id, stato, totale
           FROM public.preventivi
           WHERE azienda_id::text = $1 AND dettagli->>'richiesta_id' IS NOT NULL`,
          [azId]
        ).catch(() => ({ rows: [] as any[] })),
      ]);

      const respondedMap = new Map<string, any>(
        rispRes.rows.map((x) => [String(x.richiesta_id), x])
      );
      const prevMap = new Map<string, { stato: string; totale: number | null }>();
      for (const pv of prevRes.rows) {
        const rid = String(pv?.richiesta_id || "").trim();
        if (!rid) continue;
        prevMap.set(rid, {
          stato: String(pv?.stato || ""),
          totale: pv?.totale !== null && pv?.totale !== undefined && Number.isFinite(Number(pv.totale)) ? Number(pv.totale) : null,
        });
      }
      const suspendedByReq = new Map<string, boolean>(reqRes.rows.map((x) => [String(x.id), Boolean(x.client_suspended)]));
      const verifiedByReq = new Map<string, boolean>(reqRes.rows.map((x) => [String(x.id), Boolean(x.client_verified)]));

      const out = reqRes.rows
        .map((r) => mapRichiestaRow(r))
        .filter((r): r is NonNullable<ReturnType<typeof mapRichiestaRow>> => Boolean(r))
        .filter((r) => {
          if (respondedMap.has(r.id)) return true;
          if (suspendedByReq.get(r.id)) return false;
          if (r.stato === "chiusa") return false;
          const catOk = matchesAziendaCategory(azCats, r.categoria, azSubcats, r.sottocategoria || "");
          if (!catOk) return false;
          return matchesAziendaZoneCore(azZoneContext, r.zona);
        })
        .map((r) => {
          const resp = respondedMap.get(r.id);
          const pv = prevMap.get(r.id);
          const loc = parseZonaComuneProvinciaCore(r.zona);
          return {
            ...r,
            comune: loc.comune,
            provincia: loc.provincia,
            client_verified: Boolean(verifiedByReq.get(r.id)),
            risposto: Boolean(resp),
            risposta_id: resp ? String(resp.id) : null,
            preventivo_stato: pv?.stato || (resp ? "inviato" : null),
            preventivo_totale: pv?.totale ?? (resp ? Number(resp.prezzo) || null : null),
          };
        });
      res.json(out);
      return;
    } catch (err: any) {
      console.warn("[aziende/me/richieste] errore query:", sanitizePgError(err, "errore DB"));
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle richieste di preventivo.") });
      return;
    }
  }

  const resolvedMem = await resolveAziendaForUserExpress(req.user!);
  const az = resolvedMem.mapped;
  if (!az) {
    res.json([]);
    return;
  }
  const mieRisposte = db.risposte.filter((r) => r.azienda_id === az.id);
  const respondedMap = new Map(mieRisposte.map((r) => [r.richiesta_id, r]));
  const reqs = db.richieste
    .filter((r) => {
      if (respondedMap.has(r.id)) return true;
      const clientUser = db.users.find((cu) => cu.id === r.client_id);
      if (clientUser && (clientUser.suspended || clientUser.attivo === false || clientUser.active === false)) {
        return false;
      }
      if (r.stato === "chiusa") return false;
      const catOk = matchesAziendaCategory(az.categorie, r.categoria, az.sottocategorie || [], r.sottocategoria || "");
      if (!catOk) return false;
      return matchesAziendaZoneCore(
        { zone: az.zone, indirizzo: az.indirizzo, location: az.location },
        r.zona
      );
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => {
      const clientUser = db.users.find((cu) => cu.id === r.client_id);
      const resp = respondedMap.get(r.id);
      const loc = parseZonaComuneProvinciaCore(r.zona);
      return {
        ...r,
        comune: loc.comune,
        provincia: loc.provincia,
        client_verified: Boolean(clientUser?.verified ?? clientUser?.verificato ?? false),
        risposto: Boolean(resp),
        risposta_id: resp?.id || null,
        preventivo_stato: resp ? "inviato" : null,
        preventivo_totale: resp ? Number(resp.prezzo) || null : null,
      };
    });
  res.json(reqs);
});

apiRouter.post("/richieste/:richiesta_id/risposte", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  const prezzo = Number(req.body?.prezzo);
  const durata_giorni = Number(req.body?.durata_giorni);
  const messaggio = String(req.body?.messaggio || "").trim();
  if (!(prezzo > 0)) {
    res.status(400).json({ detail: "Prezzo non valido" });
    return;
  }
  if (messaggio.length < 10) {
    res.status(400).json({ detail: "Il messaggio deve avere almeno 10 caratteri" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const resolved = await resolveAziendaForUserExpress(req.user!);
      const az = resolved.mapped;
      if (!az) {
        res.status(404).json({ detail: "Profilo azienda non trovato" });
        return;
      }
      const reqRes = await neonQuery(
        `SELECT id, client_id, client_name, titolo, categoria, sottocategoria, zona, budget, descrizione, foto, stato, risposte_count
         FROM richieste WHERE id::text = $1 LIMIT 1`,
        [req.params.richiesta_id]
      );
      const r = reqRes.rows[0];
      if (!r) {
        res.status(404).json({ detail: "Richiesta non trovata" });
        return;
      }
      if (r.stato === "chiusa") {
        res.status(400).json({ detail: "Richiesta gia chiusa" });
        return;
      }
      const dupRes = await neonQuery(
        `SELECT id FROM risposte WHERE richiesta_id::text = $1 AND azienda_id::text = $2 LIMIT 1`,
        [String(r.id), String(az.id)]
      );
      if (dupRes.rows.length > 0) {
        res.status(400).json({ detail: "Hai gia inviato un preventivo per questa richiesta" });
        return;
      }
      const doc = {
        id: newUuidOrHex(),
        richiesta_id: String(r.id),
        azienda_id: String(az.id),
        azienda_nome: String(az.nome || ""),
        azienda_verified: Boolean(az.is_verified ?? az.verificata ?? az.verified),
        prezzo,
        durata_giorni: Math.max(1, Math.min(365, durata_giorni || 1)),
        messaggio,
        stato: "inviata" as const,
        created_at: nowIso(),
      };
      await neonQuery(
        `INSERT INTO risposte (id, richiesta_id, azienda_id, azienda_nome, azienda_verified, prezzo, durata_giorni, messaggio, stato, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'inviata', $9::timestamptz)`,
        [doc.id, doc.richiesta_id, doc.azienda_id, doc.azienda_nome, doc.azienda_verified, doc.prezzo, doc.durata_giorni, doc.messaggio, doc.created_at]
      );
      await neonQuery(
        `UPDATE richieste SET risposte_count = COALESCE(risposte_count, 0) + 1, stato = 'in_lavorazione' WHERE id::text = $1`,
        [doc.richiesta_id]
      );
      await upsertPreventivoFromRispostaPersistent({
        richiesta_id: doc.richiesta_id,
        risposta_id: doc.id,
        azienda_id: doc.azienda_id,
        azienda_nome: doc.azienda_nome,
        cliente_id: String(r.client_id || ""),
        titolo: String(r.titolo || ""),
        categoria: String(r.categoria || ""),
        sottocategoria: String(r.sottocategoria || ""),
        zona: String(r.zona || ""),
        client_name: String(r.client_name || ""),
        descrizione: String(r.descrizione || ""),
        foto: normalizeJsonb(r.foto, [], "foto"),
        budget: r.budget,
        prezzo: doc.prezzo,
        durata_giorni: doc.durata_giorni,
        messaggio: doc.messaggio,
      });
      await notifyPersistent(
        String(r.client_id),
        "Nuovo preventivo ricevuto",
        `${doc.azienda_nome} ha inviato un preventivo per: ${r.titolo}`,
        "/area-privato?tab=richieste"
      );
      db.risposte.unshift(doc);
      res.json(doc);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'invio del preventivo.") });
      return;
    }
  }

  const az = aziendaForUser(req.user!.id);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  const r = db.richieste.find((x) => x.id === req.params.richiesta_id);
  if (!r) {
    res.status(404).json({ detail: "Richiesta non trovata" });
    return;
  }
  if (r.stato === "chiusa") {
    res.status(400).json({ detail: "Richiesta gia chiusa" });
    return;
  }
  if (db.risposte.some((x) => x.richiesta_id === r.id && x.azienda_id === az.id)) {
    res.status(400).json({ detail: "Hai gia inviato un preventivo per questa richiesta" });
    return;
  }

  const doc = {
    id: newId(),
    richiesta_id: r.id,
    azienda_id: az.id,
    azienda_nome: az.nome,
    azienda_verified: az.verified,
    prezzo,
    durata_giorni: Math.max(1, Math.min(365, durata_giorni || 1)),
    messaggio,
    stato: "inviata" as const,
    created_at: nowIso(),
  };
  db.risposte.unshift(doc);
  r.risposte_count += 1;
  r.stato = "in_lavorazione";

  notify(r.client_id, "Nuovo preventivo ricevuto", `${az.nome} ha inviato un preventivo per: ${r.titolo}`, "/area-privato");
  res.json(doc);
});

apiRouter.get("/richieste/:richiesta_id/risposte", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const rRes = await neonQuery(`SELECT id, client_id FROM richieste WHERE id::text = $1 LIMIT 1`, [
        req.params.richiesta_id,
      ]);
      const r = rRes.rows[0];
      if (!r) {
        res.status(404).json({ detail: "Richiesta non trovata" });
        return;
      }
      if (String(r.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const { rows } = await neonQuery(
        `SELECT * FROM risposte WHERE richiesta_id::text = $1 ORDER BY created_at DESC`,
        [String(r.id)]
      );
      res.json(rows.map((x) => mapRispostaRow(x)));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento dei preventivi.") });
      return;
    }
  }

  const r = db.richieste.find((x) => x.id === req.params.richiesta_id);
  if (!r) {
    res.status(404).json({ detail: "Richiesta non trovata" });
    return;
  }
  if (r.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  res.json(db.risposte.filter((x) => x.richiesta_id === r.id));
});

apiRouter.post("/risposte/:risposta_id/accetta", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const rispRes = await neonQuery(`SELECT * FROM risposte WHERE id::text = $1 LIMIT 1`, [req.params.risposta_id]);
      const risp = rispRes.rows[0];
      if (!risp) {
        res.status(404).json({ detail: "Preventivo non trovato" });
        return;
      }
      const reqRes = await neonQuery(`SELECT id, client_id, titolo, stato FROM richieste WHERE id::text = $1 LIMIT 1`, [
        String(risp.richiesta_id),
      ]);
      const r = reqRes.rows[0];
      if (!r || String(r.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      if (r.stato === "chiusa") {
        res.status(400).json({ detail: "Richiesta gia chiusa" });
        return;
      }
      await withNeonTransaction(async (client) => {
        await client.query(
          `UPDATE risposte SET stato = CASE WHEN id::text = $1 THEN 'accettata' ELSE 'rifiutata' END WHERE richiesta_id::text = $2`,
          [String(risp.id), String(r.id)]
        );
        await client.query(
          `UPDATE richieste SET stato = 'chiusa', risposta_accettata = $1 WHERE id::text = $2`,
          [String(risp.id), String(r.id)]
        );
      });
      const azRes = await neonQuery(`SELECT owner_id FROM aziende WHERE id::text = $1 LIMIT 1`, [String(risp.azienda_id)]);
      if (azRes.rows[0]?.owner_id) {
        await notifyPersistent(
          String(azRes.rows[0].owner_id),
          "Preventivo accettato",
          `Il cliente ha accettato il tuo preventivo per: ${r.titolo}`,
          QUOTES_DASHBOARD_LINK
        );
      }
      res.json({ ok: true });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'accettazione del preventivo.") });
      return;
    }
  }

  const risp = db.risposte.find((x) => x.id === req.params.risposta_id);
  if (!risp) {
    res.status(404).json({ detail: "Preventivo non trovato" });
    return;
  }
  const r = db.richieste.find((x) => x.id === risp.richiesta_id);
  if (!r || r.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (r.stato === "chiusa") {
    res.status(400).json({ detail: "Richiesta gia chiusa" });
    return;
  }
  for (const other of db.risposte) {
    if (other.richiesta_id === r.id) {
      other.stato = other.id === risp.id ? "accettata" : "rifiutata";
    }
  }
  r.stato = "chiusa";
  r.risposta_accettata = risp.id;

  const az = db.aziende.find((a) => a.id === risp.azienda_id);
  if (az) {
    notify(az.owner_id, "Preventivo accettato", `Il cliente ha accettato il tuo preventivo per: ${r.titolo}`, "/dashboard");
  }
  res.json({ ok: true });
});

function recomputeAziendaRating(aziendaId: string) {
  if (!aziendaId) return;
  const jobRevs = db.recensioni.filter((r) => r.azienda_id === aziendaId);
  const rentRevs = db.recensioni_noleggio.filter((r) => r.azienda_id === aziendaId);
  const compRevs = db.company_reviews.filter((r) => r.azienda_id === aziendaId && r.is_active);
  const totalCount = jobRevs.length + rentRevs.length + compRevs.length;
  const az = db.aziende.find((a) => a.id === aziendaId);
  if (!az) return;
  if (totalCount === 0) {
    az.rating = 0;
    az.recensioni = 0;
    return;
  }
  const sum =
    jobRevs.reduce((s, r) => s + r.voto, 0) +
    rentRevs.reduce((s, r) => s + r.voto_azienda, 0) +
    compRevs.reduce((s, r) => s + r.rating, 0);
  az.rating = Math.round((sum / totalCount) * 10) / 10;
  az.recensioni = totalCount;
}

async function recomputeAziendaRatingNeon(aziendaId: string | null | undefined) {
  const cleanId = String(aziendaId || "").trim();
  if (!cleanId) return;
  const aggRes = await neonQuery(
    `SELECT
       (
         (SELECT COUNT(*)::int FROM recensioni WHERE azienda_id::text = $1) +
         (SELECT COUNT(*)::int FROM company_reviews WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE)
       ) AS total_count,
       (
         COALESCE((SELECT SUM(voto)::float FROM recensioni WHERE azienda_id::text = $1), 0) +
         COALESCE((SELECT SUM(rating)::float FROM company_reviews WHERE azienda_id::text = $1 AND COALESCE(is_active, TRUE) = TRUE), 0)
       ) AS total_sum`,
    [cleanId]
  );
  const totalCount = Number(aggRes.rows[0]?.total_count ?? 0);
  const totalSum = Number(aggRes.rows[0]?.total_sum ?? 0);
  const avg = totalCount > 0 ? Math.round((totalSum / totalCount) * 10) / 10 : 0;
  await neonQuery(
    `UPDATE aziende SET rating = $1, recensioni_count = $2 WHERE id::text = $3`,
    [avg, totalCount, cleanId]
  );
}

apiRouter.post("/risposte/:risposta_id/recensione", requireRoles("privato"), async (req: AuthedRequest, res) => {
  const voto = parseReviewRatingValue(
    req.body?.voto ?? req.body?.rating ?? req.body?.stelle ?? req.body?.punteggio ?? req.body?.stars
  );
  if (voto === null) {
    res.status(400).json({ detail: "Seleziona una valutazione valida da 1 a 5 stelle" });
    return;
  }
  const commento = String(req.body?.commento || req.body?.comment || "").trim();
  if (commento.length < 5) {
    res.status(400).json({ detail: "Scrivi un commento di almeno 5 caratteri" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const rispRes = await neonQuery(`SELECT * FROM risposte WHERE id::text = $1 LIMIT 1`, [req.params.risposta_id]);
      const risp = rispRes.rows[0];
      if (!risp) {
        res.status(404).json({ detail: "Preventivo non trovato" });
        return;
      }
      const reqRes = await neonQuery(`SELECT id, client_id, titolo, stato FROM richieste WHERE id::text = $1 LIMIT 1`, [
        String(risp.richiesta_id),
      ]);
      const r = reqRes.rows[0];
      if (!r || String(r.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      if (r.stato !== "chiusa" || risp.stato !== "accettata") {
        res.status(400).json({ detail: "Puoi recensire solo dopo aver accettato un preventivo" });
        return;
      }
      const dupRes = await neonQuery(`SELECT id FROM recensioni WHERE richiesta_id::text = $1 LIMIT 1`, [String(r.id)]);
      if (dupRes.rows.length > 0) {
        res.status(400).json({ detail: "Hai gia recensito questo lavoro" });
        return;
      }
      const doc = {
        id: newUuidOrHex(),
        richiesta_id: String(r.id),
        azienda_id: String(risp.azienda_id),
        client_id: req.user!.id,
        client_name: req.user!.name,
        voto,
        commento,
        created_at: nowIso(),
      };
      await neonQuery(
        `INSERT INTO recensioni (id, richiesta_id, azienda_id, client_id, client_name, voto, commento, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz)`,
        [doc.id, doc.richiesta_id, doc.azienda_id, doc.client_id, doc.client_name, doc.voto, doc.commento, doc.created_at]
      );
      await recomputeAziendaRatingNeon(doc.azienda_id);
      const azRes = await neonQuery(`SELECT owner_id FROM aziende WHERE id::text = $1 LIMIT 1`, [doc.azienda_id]);
      if (azRes.rows[0]?.owner_id) {
        await notifyPersistent(
          String(azRes.rows[0].owner_id),
          "Nuova recensione ricevuta",
          `${req.user!.name} ha lasciato una recensione (${voto}/5) per: ${r.titolo}`,
          "/dashboard"
        );
      }
      res.json(doc);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio della recensione.") });
      return;
    }
  }

  const risp = db.risposte.find((x) => x.id === req.params.risposta_id);
  if (!risp) {
    res.status(404).json({ detail: "Preventivo non trovato" });
    return;
  }
  const r = db.richieste.find((x) => x.id === risp.richiesta_id);
  if (!r || r.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (r.stato !== "chiusa" || risp.stato !== "accettata") {
    res.status(400).json({ detail: "Puoi recensire solo dopo aver accettato un preventivo" });
    return;
  }
  if (db.recensioni.some((rc) => rc.richiesta_id === r.id)) {
    res.status(400).json({ detail: "Hai gia recensito questo lavoro" });
    return;
  }
  const doc = {
    id: newId(),
    richiesta_id: r.id,
    azienda_id: risp.azienda_id,
    client_id: req.user!.id,
    client_name: req.user!.name,
    voto,
    commento,
    created_at: nowIso(),
  };
  db.recensioni.unshift(doc);
  recomputeAziendaRating(risp.azienda_id);

  const az = db.aziende.find((a) => a.id === risp.azienda_id);
  if (az) {
    notify(az.owner_id, "Nuova recensione ricevuta", `${req.user!.name} ha lasciato una recensione (${voto}/5) per: ${r.titolo}`, "/dashboard");
  }
  res.json(doc);
});

function chatContext(rispostaId: string, user: { id: string; role: string }) {
  const risp = db.risposte.find((x) => x.id === rispostaId);
  if (!risp) return { err: [404, "Preventivo non trovato"] as const };
  const req = db.richieste.find((x) => x.id === risp.richiesta_id);
  if (!req) return { err: [404, "Richiesta non trovata"] as const };
  if (user.role === "privato" && req.client_id === user.id) {
    return { risp, req, ruolo: "privato" as const };
  }
  if (user.role === "azienda") {
    const az = aziendaForUser(user.id);
    if (az && az.id === risp.azienda_id) {
      return { risp, req, ruolo: "azienda" as const };
    }
  }
  return { err: [403, "Permesso negato"] as const };
}

async function chatContextNeon(rispostaId: string, user: { id: string; role: string; email?: string }) {
  const rispRes = await neonQuery(`SELECT * FROM risposte WHERE id::text = $1 LIMIT 1`, [rispostaId]);
  const risp = rispRes.rows[0];
  if (!risp) return { err: [404, "Preventivo non trovato"] as const };
  const reqRes = await neonQuery(`SELECT * FROM richieste WHERE id::text = $1 LIMIT 1`, [String(risp.richiesta_id)]);
  const reqDoc = reqRes.rows[0];
  if (!reqDoc) return { err: [404, "Richiesta non trovata"] as const };
  if (user.role === "privato" && String(reqDoc.client_id || "") === user.id) {
    return { risp: mapRispostaRow(risp)!, req: mapRichiestaRow(reqDoc)!, ruolo: "privato" as const };
  }
  if (user.role === "azienda") {
    const userEmail = String(user.email || "").trim().toLowerCase();
    const azRes = await neonQuery(
      `SELECT id, owner_id FROM aziende WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(COALESCE(email, '')) = $2) ORDER BY created_at DESC LIMIT 5`,
      [user.id, userEmail]
    );
    if (azRes.rows.some((r) => String(r.id) === String(risp.azienda_id))) {
      return { risp: mapRispostaRow(risp)!, req: mapRichiestaRow(reqDoc)!, ruolo: "azienda" as const };
    }
  }
  return { err: [403, "Permesso negato"] as const };
}

apiRouter.get("/risposte/:risposta_id/messaggi", requireAuth, async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const ctx = await chatContextNeon(req.params.risposta_id, req.user!);
      if ("err" in ctx) {
        res.status(ctx.err[0]).json({ detail: ctx.err[1] });
        return;
      }
      const { rows } = await neonQuery(
        `SELECT * FROM messaggi WHERE risposta_id::text = $1 ORDER BY created_at ASC`,
        [req.params.risposta_id]
      );
      await neonQuery(
        `UPDATE messaggi SET letto = TRUE WHERE risposta_id::text = $1 AND sender_id::text <> $2 AND COALESCE(letto, FALSE) = FALSE`,
        [req.params.risposta_id, req.user!.id]
      ).catch(() => {});
      res.json(rows.map((m) => mapMessaggioRow(m)));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento dei messaggi.") });
      return;
    }
  }

  const ctx = chatContext(req.params.risposta_id, req.user!);
  if ("err" in ctx) {
    res.status(ctx.err[0]).json({ detail: ctx.err[1] });
    return;
  }
  const msgs = db.messaggi
    .filter((m) => m.risposta_id === req.params.risposta_id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const m of msgs) {
    if (m.sender_id !== req.user!.id) m.letto = true;
  }
  res.json(msgs);
});

apiRouter.post("/risposte/:risposta_id/messaggi", requireAuth, async (req: AuthedRequest, res) => {
  const testo = String(req.body?.testo || "").trim();
  if (!testo) {
    res.status(400).json({ detail: "Messaggio vuoto" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const ctx = await chatContextNeon(req.params.risposta_id, req.user!);
      if ("err" in ctx) {
        res.status(ctx.err[0]).json({ detail: ctx.err[1] });
        return;
      }
      const doc = {
        id: newUuidOrHex(),
        risposta_id: req.params.risposta_id,
        sender_id: req.user!.id,
        sender_role: ctx.ruolo,
        sender_name: req.user!.name,
        testo,
        letto: false,
        created_at: nowIso(),
      };
      await neonQuery(
        `INSERT INTO messaggi (id, risposta_id, sender_id, sender_role, sender_name, testo, letto, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7::timestamptz)`,
        [doc.id, doc.risposta_id, doc.sender_id, doc.sender_role, doc.sender_name, doc.testo, doc.created_at]
      );
      const msgPreview = testo.length > 90 ? `${testo.slice(0, 87)}...` : testo;
      const notifTitle = `Nuovo messaggio da ${req.user!.name || (ctx.ruolo === "privato" ? "cliente" : "azienda")}`;
      const notifBody = `${String(ctx.req.titolo || "Richiesta di preventivo")}: ${msgPreview}`;
      if (ctx.ruolo === "privato") {
        const azRes = await neonQuery(`SELECT owner_id FROM aziende WHERE id::text = $1 LIMIT 1`, [ctx.risp.azienda_id]);
        if (azRes.rows[0]?.owner_id) {
          await notifyPersistent(
            String(azRes.rows[0].owner_id),
            notifTitle,
            notifBody,
            `${QUOTES_DASHBOARD_LINK}?risposta=${encodeURIComponent(req.params.risposta_id)}`
          );
        }
      } else {
        await notifyPersistent(
          ctx.req.client_id,
          notifTitle,
          notifBody,
          `/area-privato?tab=richieste&risposta=${encodeURIComponent(req.params.risposta_id)}`
        );
      }
      res.json(doc);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'invio del messaggio.") });
      return;
    }
  }

  const ctx = chatContext(req.params.risposta_id, req.user!);
  if ("err" in ctx) {
    res.status(ctx.err[0]).json({ detail: ctx.err[1] });
    return;
  }
  const doc = {
    id: newId(),
    risposta_id: req.params.risposta_id,
    sender_id: req.user!.id,
    sender_role: ctx.ruolo,
    sender_name: req.user!.name,
    testo,
    letto: false,
    created_at: nowIso(),
  };
  db.messaggi.push(doc);

  const msgPreviewMem = testo.length > 90 ? `${testo.slice(0, 87)}...` : testo;
  const notifTitleMem = `Nuovo messaggio da ${req.user!.name || (ctx.ruolo === "privato" ? "cliente" : "azienda")}`;
  const notifBodyMem = `${String(ctx.req.titolo || "Richiesta di preventivo")}: ${msgPreviewMem}`;
  if (ctx.ruolo === "privato") {
    const az = db.aziende.find((a) => a.id === ctx.risp.azienda_id);
    if (az) {
      await notifyPersistent(
        az.owner_id,
        notifTitleMem,
        notifBodyMem,
        `${QUOTES_DASHBOARD_LINK}?risposta=${encodeURIComponent(req.params.risposta_id)}`
      );
    }
  } else {
    await notifyPersistent(
      ctx.req.client_id,
      notifTitleMem,
      notifBodyMem,
      `/area-privato?tab=richieste&risposta=${encodeURIComponent(req.params.risposta_id)}`
    );
  }
  res.json(doc);
});

apiRouter.get("/chat/unread-count", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json({ total: 0, per_risposta: {} });
    return;
  }
  const u = cleanUser(rawUser);
  if (isNeonConfigured()) {
    try {
      const userEmail = String(u.email || "").trim().toLowerCase();
      let rows: any[] = [];
      if (u.role === "privato") {
        const resUnread = await neonQuery(
          `SELECT m.risposta_id, COUNT(*)::int AS cnt
           FROM messaggi m
           JOIN risposte r ON r.id::text = m.risposta_id::text
           JOIN richieste rq ON rq.id::text = r.richiesta_id::text
           WHERE rq.client_id::text = $1
             AND m.sender_id::text <> $1
             AND COALESCE(m.letto, FALSE) = FALSE
           GROUP BY m.risposta_id`,
          [u.id]
        );
        rows = resUnread.rows;
      } else if (u.role === "azienda") {
        const resUnread = await neonQuery(
          `SELECT m.risposta_id, COUNT(*)::int AS cnt
           FROM messaggi m
           JOIN risposte r ON r.id::text = m.risposta_id::text
           LEFT JOIN aziende a ON a.id::text = r.azienda_id::text
           WHERE m.sender_id::text <> $1
             AND COALESCE(m.letto, FALSE) = FALSE
             AND (
               r.azienda_id::text = $3
               OR a.owner_id::text = $1
               OR ($2 <> '' AND LOWER(COALESCE(a.email, '')) = $2)
             )
           GROUP BY m.risposta_id`,
          [u.id, userEmail, `profilo-${u.id}`]
        );
        rows = resUnread.rows;
      }
      const per_risposta: Record<string, number> = {};
      let total = 0;
      for (const row of rows) {
        const cnt = Number(row.cnt || 0);
        per_risposta[String(row.risposta_id)] = cnt;
        total += cnt;
      }
      res.json({ total, per_risposta });
      return;
    } catch (err: any) {
      if (isNeonQuotaErrorCore(err)) {
        res.status(402).json({ detail: sanitizePgError(err, "Quota temporanea database Neon raggiunta.") });
        return;
      }
      res.json({ total: 0, per_risposta: {} });
      return;
    }
  }

  let rispostaIds: string[] = [];
  if (u.role === "privato") {
    const reqIds = new Set(db.richieste.filter((r) => r.client_id === u.id).map((r) => r.id));
    rispostaIds = db.risposte.filter((x) => reqIds.has(x.richiesta_id)).map((x) => x.id);
  } else if (u.role === "azienda") {
    const az = aziendaForUser(u.id);
    const matchIds = new Set([`profilo-${u.id}`, ...(az ? [az.id] : [])]);
    rispostaIds = db.risposte.filter((x) => matchIds.has(x.azienda_id)).map((x) => x.id);
  }
  const allowed = new Set(rispostaIds);
  const per_risposta: Record<string, number> = {};
  let total = 0;
  for (const m of db.messaggi) {
    if (allowed.has(m.risposta_id) && m.sender_id !== u.id && !m.letto) {
      per_risposta[m.risposta_id] = (per_risposta[m.risposta_id] || 0) + 1;
      total += 1;
    }
  }
  res.json({ total, per_risposta });
});

// ---------- NOTIFICHE & PREFERITI ----------

apiRouter.get("/notifiche", requireAuth, async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const { recipientExpr } = await getNotificheRecipientMetaExpress();
      const { rows } = await neonQuery(
        `SELECT id, ${recipientExpr} AS user_id, titolo, testo, link, letto, created_at
         FROM notifiche WHERE ${recipientExpr} = $1 ORDER BY created_at DESC LIMIT 40`,
        [req.user!.id]
      );
      res.json(
        rows.map((r) => ({
          id: String(r.id),
          user_id: String(r.user_id || ""),
          titolo: String(r.titolo || ""),
          testo: String(r.testo || ""),
          messaggio: String(r.testo || ""),
          link: String(r.link || ""),
          letto: Boolean(r.letto),
          created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || nowIso()),
        }))
      );
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  res.json(
    db.notifiche
      .filter((n) => n.user_id === req.user!.id)
      .map((n) => ({ ...n, messaggio: n.messaggio || n.testo }))
  );
});

apiRouter.post("/notifiche/leggi-tutte", requireAuth, async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    const { recipientExpr } = await getNotificheRecipientMetaExpress();
    await neonQuery(`UPDATE notifiche SET letto = TRUE WHERE ${recipientExpr} = $1`, [req.user!.id]).catch(() => {});
  }
  for (const n of db.notifiche) {
    if (n.user_id === req.user!.id) n.letto = true;
  }
  res.json({ ok: true });
});

apiRouter.post("/notifiche/:id/letta", requireAuth, async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    const { recipientExpr } = await getNotificheRecipientMetaExpress();
    await neonQuery(`UPDATE notifiche SET letto = TRUE WHERE id::text = $1 AND ${recipientExpr} = $2`, [
      req.params.id,
      req.user!.id,
    ]).catch(() => {});
  }
  const n = db.notifiche.find((x) => x.id === req.params.id && x.user_id === req.user!.id);
  if (n) n.letto = true;
  res.json({ ok: true });
});

apiRouter.get("/preferiti/ids", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(`SELECT azienda_id FROM preferiti WHERE user_id::text = $1`, [req.user!.id]);
      res.json(rows.map((r) => r.azienda_id));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento dei preferiti.") });
      return;
    }
  }
  res.json(db.preferiti.filter((p) => p.user_id === req.user!.id).map((p) => p.azienda_id));
});

apiRouter.get("/preferiti", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta().catch(() => null);
      const prefSelectCreated = resolveSelectCreatedAtExpr(schemaMeta, "preferiti", "p").replace(/AS created_at$/, "AS saved_at");
      const prefOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "preferiti", "p");
      const { rows } = await neonQuery(
        `SELECT a.*, ${prefSelectCreated}
         FROM preferiti p
         JOIN aziende a ON a.id::text = p.azienda_id::text
         WHERE p.user_id::text = $1 AND COALESCE(a.suspended, FALSE) = FALSE
         ORDER BY ${prefOrderCreated} DESC
         LIMIT 100`,
        [req.user!.id]
      );
      res.json(rows.map((r) => ({ ...mapAziendaRow(r, true), saved_at: r.saved_at })));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle aziende preferite.") });
      return;
    }
  }
  const prefs = db.preferiti.filter((p) => p.user_id === req.user!.id);
  const out = [];
  for (const p of prefs) {
    const a = db.aziende.find((x) => x.id === p.azienda_id && !x.suspended);
    if (a) out.push({ ...cleanAzienda(a, true), saved_at: p.created_at });
  }
  res.json(out);
});

apiRouter.put("/preferiti/:azienda_id", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const check = await neonQuery(`SELECT id FROM aziende WHERE id::text = $1 AND COALESCE(suspended, FALSE) = FALSE LIMIT 1`, [
        req.params.azienda_id,
      ]);
      if (!check.rows[0]) {
        res.status(404).json({ detail: "Azienda non trovata" });
        return;
      }
      await neonQuery(
        `INSERT INTO preferiti (user_id, azienda_id, created_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
        [req.user!.id, req.params.azienda_id]
      );
      res.json({ ok: true, saved: true });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio nei preferiti.") });
      return;
    }
  }
  const az = db.aziende.find((x) => x.id === req.params.azienda_id && !x.suspended);
  if (!az) {
    res.status(404).json({ detail: "Azienda non trovata" });
    return;
  }
  if (!db.preferiti.some((p) => p.user_id === req.user!.id && p.azienda_id === az.id)) {
    db.preferiti.unshift({ user_id: req.user!.id, azienda_id: az.id, created_at: nowIso() });
  }
  res.json({ ok: true, saved: true });
});

apiRouter.delete("/preferiti/:azienda_id", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      await neonQuery(`DELETE FROM preferiti WHERE user_id::text = $1 AND azienda_id::text = $2`, [
        req.user!.id,
        req.params.azienda_id,
      ]);
      res.json({ ok: true, saved: false });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la rimozione dai preferiti.") });
      return;
    }
  }
  db.preferiti = db.preferiti.filter((p) => !(p.user_id === req.user!.id && p.azienda_id === req.params.azienda_id));
  res.json({ ok: true, saved: false });
});

apiRouter.get("/preferiti-annunci/ids", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json([]);
    return;
  }
  const u = cleanUser(rawUser);
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT annuncio_id FROM preferiti_annunci WHERE user_id::text = $1 LIMIT 100`,
        [u.id]
      );
      res.json(rows.map((r) => String(r.annuncio_id)));
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  res.json(db.preferiti_annunci.filter((p) => p.user_id === u.id).map((p) => p.annuncio_id));
});

apiRouter.get("/preferiti-annunci", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json([]);
    return;
  }
  const u = cleanUser(rawUser);
  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta().catch(() => null);
      const prefAnnOrder = resolveOrderCreatedAtExpr(schemaMeta, "preferiti_annunci");
      const { rows } = await neonQuery(
        `SELECT annuncio_id FROM preferiti_annunci WHERE user_id::text = $1 ORDER BY ${prefAnnOrder} DESC LIMIT 100`,
        [u.id]
      );
      const favIds = rows.map((r) => String(r.annuncio_id));
      if (favIds.length === 0) {
        res.json([]);
        return;
      }
      const pmNums = favIds
        .filter((id) => id.startsWith("pm-"))
        .map((id) => Number(id.slice(3)))
        .filter((n) => Number.isInteger(n) && n > 0);
      const mercIds = favIds.filter((id) => !id.startsWith("pm-"));
      const [mercRes, pmRes] = await Promise.all([
        mercIds.length > 0
          ? neonQuery(`SELECT * FROM mercatino WHERE id::text = ANY($1::text[])`, [mercIds]).catch(() => ({
              rows: [] as any[],
            }))
          : Promise.resolve({ rows: [] as any[] }),
        pmNums.length > 0
          ? neonQuery(
              `SELECT
                 pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
                 pm.categoria_id, pm.categoria_slug, pm.categoria_path,
                 pm.condizione, pm.stato_prodotto, pm.prezzo, pm.disponibilita,
                 pm.immagine_url, pm.creato_il,
                 a.nome_ditta, a.email AS azienda_email, a.citta,
                 COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
                 COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
                 az.telefono AS azienda_telefono,
                 az.whatsapp AS azienda_whatsapp,
                 COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
                 COALESCE(az.rating, 0) AS rating,
                 COALESCE(az.recensioni_count, 0) AS recensioni
               FROM prodotti_marketplace pm
               LEFT JOIN artigiani a ON a.id = pm.artigiano_id
               LEFT JOIN LATERAL (
                 SELECT id, nome, telefono, whatsapp, verified, verificata, is_verified, rating, recensioni_count
                 FROM aziende
                 WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                    OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
                 ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
                 LIMIT 1
               ) az ON TRUE
               WHERE pm.id = ANY($1::int[])`,
              [pmNums]
            ).catch(() => ({ rows: [] as any[] }))
          : Promise.resolve({ rows: [] as any[] }),
      ]);
      const byId = new Map<string, any>();
      for (const r of mercRes.rows) {
        const m = mapMercatinoRow(r, true);
        if (m) byId.set(String(m.id), m);
      }
      for (const r of pmRes.rows) {
        const p = mapProdottoMarketplaceRow(r);
        if (p) byId.set(String(p.id), p);
      }
      res.json(favIds.map((id) => byId.get(id)).filter(Boolean));
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  const prefs = db.preferiti_annunci.filter((p) => p.user_id === u.id);
  const out = [];
  for (const p of prefs) {
    const a = db.annunci.find((x) => x.id === p.annuncio_id);
    if (a) {
      const { owner_id, ...rest } = a;
      out.push(rest);
    }
  }
  res.json(out);
});

apiRouter.put("/preferiti-annunci/:annuncio_id", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      await ensureNeonSchema();
      const annId = String(req.params.annuncio_id || "").trim();
      let found = false;
      if (annId.startsWith("pm-")) {
        const pmNumId = Number(annId.slice(3));
        if (Number.isInteger(pmNumId) && pmNumId > 0) {
          const check = await neonQuery(`SELECT id FROM prodotti_marketplace WHERE id = $1 LIMIT 1`, [pmNumId]);
          found = Boolean(check.rows[0]);
        }
      } else {
        const check = await neonQuery(`SELECT id FROM mercatino WHERE id::text = $1 LIMIT 1`, [annId]);
        found = Boolean(check.rows[0]);
      }
      if (!found) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      await neonQuery(
        `INSERT INTO preferiti_annunci (user_id, annuncio_id, created_at) VALUES ($1, $2, NOW()) ON CONFLICT DO NOTHING`,
        [req.user!.id, annId]
      );
      res.json({ ok: true, saved: true });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio nei preferiti.") });
      return;
    }
  }
  const a = db.annunci.find((x) => x.id === req.params.annuncio_id);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (!db.preferiti_annunci.some((p) => p.user_id === req.user!.id && p.annuncio_id === a.id)) {
    db.preferiti_annunci.unshift({ user_id: req.user!.id, annuncio_id: a.id, created_at: nowIso() });
  }
  res.json({ ok: true, saved: true });
});

apiRouter.delete("/preferiti-annunci/:annuncio_id", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      await ensureNeonSchema();
      await neonQuery(`DELETE FROM preferiti_annunci WHERE user_id::text = $1 AND annuncio_id::text = $2`, [
        req.user!.id,
        req.params.annuncio_id,
      ]);
      res.json({ ok: true, saved: false });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la rimozione dai preferiti.") });
      return;
    }
  }
  db.preferiti_annunci = db.preferiti_annunci.filter(
    (p) => !(p.user_id === req.user!.id && p.annuncio_id === req.params.annuncio_id)
  );
  res.json({ ok: true, saved: false });
});

// ---------- ANNUNCI (NOLEGGIO & MARKETPLACE) ----------

async function resolveProductCategoryIdExpress(slug: string | null): Promise<number | null> {
  if (!slug || !isNeonConfigured()) return null;
  try {
    const { rows } = await neonQuery(`SELECT id FROM categorie_prodotti WHERE slug = $1 LIMIT 1`, [slug]);
    return rows[0]?.id !== undefined && rows[0]?.id !== null ? Number(rows[0].id) : null;
  } catch {
    return null;
  }
}

async function resolveProductCategoryIdMapExpress(slugs: Array<string | null | undefined>): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const unique = Array.from(new Set(slugs.map((s) => String(s || "").trim()).filter(Boolean)));
  if (unique.length === 0 || !isNeonConfigured()) return map;
  try {
    const { rows } = await neonQuery(
      `SELECT id, slug FROM categorie_prodotti WHERE slug = ANY($1::text[])`,
      [unique]
    );
    for (const r of rows) {
      if (r?.slug && r?.id !== undefined && r?.id !== null) {
        map.set(String(r.slug), Number(r.id));
      }
    }
  } catch {
    // tabella opzionale se non ancora migrata
  }
  return map;
}

function buildResolvedAnnuncioCategoryFields(rawCategoria: unknown, rawSottocategoria?: unknown, rawSlug?: unknown) {
  const node = resolveProductCategoryNodeCore(rawCategoria, rawSottocategoria, rawSlug);
  const cleanCat = String(rawCategoria || "").trim();
  const cleanSub = String(rawSottocategoria || "").trim();
  const resolvedCat = node ? node.root_nome : resolveAnnuncioCategoryCore(cleanCat) || cleanCat;
  const resolvedSub = node ? (node.sub_path || cleanSub || null) : (cleanSub || null);
  const categoriaSlug = node ? node.slug : (String(rawSlug || "").trim().toLowerCase() || null);
  const categoriaPath = node
    ? node.path
    : resolvedCat
      ? resolvedSub
        ? `${resolvedCat} > ${resolvedSub}`
        : resolvedCat
      : null;
  return {
    categoria: resolvedCat,
    sottocategoria: resolvedSub,
    categoria_slug: categoriaSlug,
    categoria_path: categoriaPath,
  };
}

apiRouter.get("/annunci/meta", async (_req, res) => {
  if (isNeonConfigured()) {
    const payload = await fetchPublicProductMetaFromDb(neonQuery);
    res.setHeader("Cache-Control", "no-store");
    res.json(payload);
    return;
  }
  res.json(buildOrderedAnnunciMetaCore([], { fromNeon: false }));
});

async function resolveOwnedMercatinoScopeExpress(
  user: { id: string; email?: string; name?: string; role?: string; telefono?: string },
  schemaMeta?: any
): Promise<{ ownerIds: string[]; aziendaIds: string[] }> {
  const ownerSet = new Set<string>();
  const rawUserId = String(user?.id || "").trim();
  if (rawUserId) {
    ownerSet.add(rawUserId);
    const adaptedOwner = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", rawUserId, { allowNull: true });
    if (adaptedOwner) ownerSet.add(adaptedOwner);
  }

  const aziendaSet = new Set<string>();
  if (user?.role === "azienda" || user?.role === "admin") {
    try {
      const resolved = await resolveAziendaForUserExpress(user);
      if (resolved?.mapped && !resolved.isSyntheticProfilo && resolved.mapped.id) {
        const azId = String(resolved.mapped.id).trim();
        if (azId) {
          aziendaSet.add(azId);
          const adaptedAz = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", azId, { allowNull: true });
          if (adaptedAz) aziendaSet.add(adaptedAz);
        }
      }
    } catch {
      // ignora fallback risoluzione azienda
    }
  }

  return {
    ownerIds: Array.from(ownerSet),
    aziendaIds: Array.from(aziendaSet),
  };
}

function isMercatinoRowOwnedExpress(
  row: any,
  user: { id: string; role?: string },
  scope: { ownerIds: string[]; aziendaIds: string[] }
): boolean {
  if (!row || !user) return false;
  if (user.role === "admin") return true;
  const rowOwner = String(row.owner_id || "").trim();
  if (rowOwner && scope.ownerIds.includes(rowOwner)) return true;
  const rowAz = String(row.azienda_id || "").trim();
  if (user.role === "azienda" && rowAz && scope.aziendaIds.includes(rowAz)) return true;
  return false;
}

apiRouter.get("/annunci/mine", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
      const azOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "aziende");
      const scope = await resolveOwnedMercatinoScopeExpress(req.user!, schemaMeta);
      const includeShops = hasOptionalShopColumns(schemaMeta);
      const runMercMineQuery = (withShops: boolean, orderExpr = mercOrderCreated) => {
        const shopSelect = withShops
          ? `neg.slug::text AS negozio_slug,
             neg.nome::text AS negozio_nome,
             neg.logo_url::text AS negozio_logo_url,
             neg.tipo_venditore::text AS negozio_tipo_venditore,
             neg.citta::text AS negozio_citta,
             neg.provincia::text AS negozio_provincia`
          : `NULL::text AS negozio_slug,
             NULL::text AS negozio_nome,
             NULL::text AS negozio_logo_url,
             CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END::text AS negozio_tipo_venditore,
             NULL::text AS negozio_citta,
             NULL::text AS negozio_provincia`;
        const shopJoin = withShops
          ? `LEFT JOIN negozi neg ON m.venditore_privato = TRUE AND neg.owner_id::text = m.owner_id::text`
          : "";
        return scope.aziendaIds.length > 0
          ? neonQuery(
              `SELECT m.*,
                      COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                      COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                      COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
                      ${shopSelect}
               FROM mercatino m
               LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
               ${shopJoin}
               WHERE m.owner_id::text = ANY($1::text[])
                  OR m.azienda_id::text = ANY($2::text[])
               ORDER BY ${orderExpr} DESC
               LIMIT 250`,
              [scope.ownerIds, scope.aziendaIds]
            )
          : neonQuery(
              `SELECT m.*,
                      COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                      COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                      COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
                      ${shopSelect}
               FROM mercatino m
               LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
               ${shopJoin}
               WHERE m.owner_id::text = ANY($1::text[])
               ORDER BY ${orderExpr} DESC
               LIMIT 250`,
              [scope.ownerIds]
            );
      };
      let mercRows: any[] = [];
      try {
        const resMerc = await runMercMineQuery(includeShops);
        mercRows = resMerc.rows;
      } catch (mercErr: any) {
        const code = String(mercErr?.code || mercErr?.pgCode || mercErr?.sourceError?.code || "").toUpperCase();
        const msg = String(mercErr?.message || "").toLowerCase();
        const isMissingSchema =
          code === "42P01" ||
          code === "42703" ||
          ((msg.includes("column") || msg.includes("relation")) && msg.includes("does not exist"));
        if (isMissingSchema) {
          const safeOrder = msg.includes("created_at") ? "m.id" : mercOrderCreated;
          const fallbackMerc = await runMercMineQuery(false, safeOrder);
          mercRows = fallbackMerc.rows;
        } else {
          throw mercErr;
        }
      }
      const mercItems = mercRows.map((r) => mapMercatinoRow(r, false));

      let pmItems: any[] = [];
      if (req.user!.role === "azienda" || req.user!.role === "admin") {
        const userEmail = String(req.user!.email || "").trim().toLowerCase();
        const { rows: pmRows } = await neonQuery(
          `SELECT
             pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
             pm.categoria_id, pm.categoria_slug, pm.categoria_path,
             pm.condizione, pm.stato_prodotto, pm.prezzo, COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa, pm.disponibilita,
             pm.immagine_url, pm.creato_il,
             a.nome_ditta, COALESCE(a.email, az.email, '') AS azienda_email, a.citta,
             COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
             COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
             az.telefono AS azienda_telefono,
             az.whatsapp AS azienda_whatsapp,
             az.zone AS azienda_zone,
             COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
             COALESCE(az.rating, 0) AS rating,
             COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, owner_id
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, ${azOrderCreated} DESC
             LIMIT 1
           ) az ON TRUE
           WHERE ($1 <> '' AND a.email IS NOT NULL AND LOWER(a.email) = $1)
              OR az.owner_id::text = ANY($2::text[])
              OR (cardinality($3::text[]) > 0 AND pm.azienda_id::text = ANY($3::text[]))
           ORDER BY pm.creato_il DESC
           LIMIT 300`,
          [userEmail, scope.ownerIds, scope.aziendaIds]
        );
        pmItems = pmRows
          .map((r) =>
            mapProdottoMarketplaceRow({
              ...r,
              citta: r.citta || (Array.isArray(r.azienda_zone) ? r.azienda_zone[0] : ""),
            })
          )
          .filter(Boolean);
      }

      const seenIds = new Set<string>();
      const combined = [...mercItems, ...pmItems]
        .filter((item) => {
          const k = String(item?.id || "");
          if (!k || seenIds.has(k)) return false;
          seenIds.add(k);
          return true;
        })
        .sort((a, b) => String(b?.created_at || "").localeCompare(String(a?.created_at || "")));
      res.json(combined);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento dei tuoi annunci.") });
      return;
    }
  }
  const memScope = await resolveOwnedMercatinoScopeExpress(req.user!);
  res.json(
    db.annunci
      .filter((a) => isMercatinoRowOwnedExpress(a, req.user!, memScope))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

apiRouter.get("/annunci", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const tipo = String(req.query.tipo || "").trim().toLowerCase();
  const condizioneParam = String(req.query.condizione || "").trim().toLowerCase();
  const categoria = String(req.query.categoria || "").trim();
  const sottocategoria = String(req.query.sottocategoria || "").trim();
  const categoriaSlug = String(req.query.categoria_slug || "").trim().toLowerCase();
  const zona = String(req.query.zona || req.query.comune || "").trim();
  const q = String(req.query.q || "").trim();
  const aziendaIdFilter = String(req.query.azienda_id || "").trim();
  const tipoVenditoreFilterRaw = String(req.query.tipo_venditore || "").trim().toLowerCase();
  const tipoVenditoreFilter =
    tipoVenditoreFilterRaw === "privato" || tipoVenditoreFilterRaw === "artigiano"
      ? tipoVenditoreFilterRaw
      : "";
  const prezzoMin = req.query.prezzo_min !== undefined && req.query.prezzo_min !== "" ? Number(req.query.prezzo_min) : null;
  const prezzoMax = req.query.prezzo_max !== undefined && req.query.prezzo_max !== "" ? Number(req.query.prezzo_max) : null;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 24)));
  const offset = Math.max(0, Number(req.query.offset || 0));
  const paginated = req.query.paginated === "1" || req.query.paginated === "true";
  const effectiveCondizione =
    condizioneParam === "nuovo" || condizioneParam === "usato"
      ? condizioneParam
      : tipo === "nuovo"
        ? "nuovo"
        : "";

  if (isNeonConfigured()) {
    try {
      const includeMarketplaceProducts = tipo !== "noleggio";
      const mercConditions: string[] = [
        `COALESCE(m.disponibile, true) = true`,
        `COALESCE(m.attivo, true) = true`,
        `COALESCE(m.venduto, false) = false`,
      ];
      if (tipo === "usato" || tipo === "vendita" || tipo === "marketplace") {
        mercConditions.push(`m.tipo IN ('vendita', 'usato', 'marketplace', 'nuovo')`);
      } else if (tipo === "nuovo") {
        mercConditions.push(
          `(m.tipo = 'nuovo' OR LOWER(COALESCE(m.condizione, '')) = 'nuovo' OR (m.tipo IN ('vendita', 'usato', 'marketplace') AND LOWER(COALESCE(m.stato, '')) = 'nuovo'))`
        );
      } else if (tipo === "noleggio") {
        mercConditions.push(`(m.tipo = 'noleggio' OR m.tipo IS NULL OR m.tipo = '')`);
      }

      const outerConditions: string[] = [];
      const params: any[] = [];
      let pIdx = 1;

      if (categoriaSlug) {
        const slugNode = resolveProductCategoryNodeCore("", "", categoriaSlug);
        if (slugNode && slugNode.sub_path) {
          const catTerms = getAnnuncioCategoryFilterTermsCore(slugNode.root_nome).map((t) => `%${t}%`);
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1} OR (NULLIF(BTRIM(categoria_slug), '') IS NULL AND categoria ILIKE ANY($${pIdx + 2}::text[]) AND (COALESCE(sottocategoria, '') ILIKE $${pIdx + 3} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 4} OR categoria ILIKE $${pIdx + 5})))`
          );
          params.push(
            categoriaSlug,
            `${categoriaSlug}/%`,
            catTerms,
            slugNode.sub_path,
            `${slugNode.sub_path} > %`,
            `%${slugNode.nome}%`
          );
          pIdx += 6;
        } else if (slugNode) {
          const catTerms = getAnnuncioCategoryFilterTermsCore(slugNode.root_nome).map((t) => `%${t}%`);
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1} OR categoria ILIKE ANY($${pIdx + 2}::text[]))`
          );
          params.push(categoriaSlug, `${categoriaSlug}/%`, catTerms);
          pIdx += 3;
        } else {
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1})`
          );
          params.push(categoriaSlug, `${categoriaSlug}/%`);
          pIdx += 2;
        }
      } else if (sottocategoria && sottocategoria !== "Tutti") {
        const scopedSubNode =
          categoria && categoria !== "Tutti"
            ? resolveProductCategoryNodeCore(categoria, sottocategoria, "")
            : sottocategoria.includes(">")
              ? resolveProductCategoryNodeCore("", sottocategoria, "")
              : null;
        const legacySubSql = getLegacySubcategoryCompatSqlCore(sottocategoria);
        const legacyClause = legacySubSql ? ` OR (${legacySubSql})` : "";
        if (scopedSubNode && scopedSubNode.depth >= 2) {
          outerConditions.push(
            `(LOWER(COALESCE(categoria_slug, '')) = $${pIdx} OR LOWER(COALESCE(categoria_slug, '')) LIKE $${pIdx + 1} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 2} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 3} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 4} OR COALESCE(categoria, '') ILIKE $${pIdx + 4}${legacyClause})`
          );
          params.push(
            scopedSubNode.slug,
            `${scopedSubNode.slug}/%`,
            scopedSubNode.sub_path,
            `${scopedSubNode.sub_path} > %`,
            sottocategoria
          );
          pIdx += 5;
        } else {
          outerConditions.push(
            `(COALESCE(sottocategoria, '') ILIKE $${pIdx} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 1} OR COALESCE(sottocategoria, '') ILIKE $${pIdx + 2} OR COALESCE(categoria, '') ILIKE $${pIdx}${legacyClause})`
          );
          params.push(sottocategoria, `${sottocategoria} > %`, `% > ${sottocategoria}`);
          pIdx += 3;
        }
      }
      if (effectiveCondizione === "nuovo") {
        outerConditions.push(
          `LOWER(COALESCE(NULLIF(BTRIM(condizione), ''), CASE WHEN LOWER(COALESCE(stato, '')) = 'nuovo' THEN 'nuovo' ELSE '' END)) = 'nuovo'`
        );
      } else if (effectiveCondizione === "usato") {
        outerConditions.push(
          `LOWER(COALESCE(NULLIF(BTRIM(condizione), ''), CASE WHEN LOWER(COALESCE(stato, '')) = 'nuovo' THEN 'nuovo' WHEN tipo IN ('vendita', 'usato', 'marketplace') THEN 'usato' ELSE '' END)) = 'usato'`
        );
      }
      if (categoria && categoria !== "Tutti") {
        const catTerms = getAnnuncioCategoryFilterTermsCore(categoria).map((t) => `%${t}%`);
        outerConditions.push(`categoria ILIKE ANY($${pIdx++}::text[])`);
        params.push(catTerms);
      }
      if (zona) {
        outerConditions.push(`(comune ILIKE $${pIdx} OR zona ILIKE $${pIdx})`);
        params.push(`%${zona}%`);
        pIdx++;
      }
      if (q) {
        outerConditions.push(
          `(titolo ILIKE $${pIdx} OR descrizione ILIKE $${pIdx} OR categoria ILIKE $${pIdx} OR COALESCE(sottocategoria, '') ILIKE $${pIdx} OR COALESCE(categoria_path, '') ILIKE $${pIdx} OR comune ILIKE $${pIdx} OR zona ILIKE $${pIdx} OR azienda_nome ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }
      if (aziendaIdFilter) {
        outerConditions.push(`COALESCE(azienda_id, '') = $${pIdx++}`);
        params.push(aziendaIdFilter);
      }
      if (tipoVenditoreFilter === "privato") {
        outerConditions.push(
          `(venditore_privato = TRUE AND COALESCE(NULLIF(LOWER(BTRIM(negozio_tipo_venditore)), ''), 'privato') = 'privato')`
        );
      } else if (tipoVenditoreFilter === "artigiano") {
        outerConditions.push(
          `(venditore_privato = FALSE OR LOWER(COALESCE(negozio_tipo_venditore, '')) = 'artigiano')`
        );
      }
      if (prezzoMin !== null && !Number.isNaN(prezzoMin)) {
        outerConditions.push(`(prezzo IS NOT NULL AND prezzo >= $${pIdx++})`);
        params.push(prezzoMin);
      }
      if (prezzoMax !== null && !Number.isNaN(prezzoMax)) {
        outerConditions.push(`(prezzo IS NOT NULL AND prezzo <= $${pIdx++})`);
        params.push(prezzoMax);
      }

      const schemaMeta = await getNeonSchemaMeta().catch((metaErr: any) => {
        console.warn("[GET /api/annunci] schema meta non disponibile, uso fallback compatibile:", {
          tipo: tipo || "all",
          code: String(metaErr?.code || metaErr?.pgCode || ""),
          message: String(metaErr?.message || "").slice(0, 180),
        });
        return null;
      });
      const includeShops = hasOptionalShopColumns(schemaMeta);
      const mercSelectCreated = resolveSelectCreatedAtExpr(schemaMeta, "mercatino", "m");
      const azOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "aziende");
      const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
      const buildMercSelect = (withShops: boolean) => `
        SELECT
          m.id::text AS id,
          m.tipo::text AS tipo,
          m.titolo::text AS titolo,
          COALESCE(m.descrizione, '')::text AS descrizione,
          COALESCE(m.categoria, 'Edilizia')::text AS categoria,
          m.sottocategoria::text AS sottocategoria,
          m.categoria_id::int AS categoria_id,
          m.categoria_slug::text AS categoria_slug,
          m.categoria_path::text AS categoria_path,
          COALESCE(m.comune, '')::text AS comune,
          COALESCE(m.zona, '')::text AS zona,
          m.prezzo::numeric AS prezzo,
          COALESCE(m.unita, 'giorno')::text AS unita,
          COALESCE(m.unita_misura, 'giorno')::text AS unita_misura,
          COALESCE(
            NULLIF(BTRIM(m.modalita_prezzo), ''),
            CASE
              WHEN m.tipo = 'noleggio' AND COALESCE(m.chiedi_info, FALSE) = TRUE THEN 'chiedi_info'
              WHEN m.tipo = 'noleggio' AND LOWER(COALESCE(m.unita, m.unita_misura, '')) = 'ora' THEN 'ora'
              WHEN m.tipo = 'noleggio' THEN 'giorno'
              WHEN m.prezzo IS NULL OR COALESCE(m.chiedi_info, FALSE) = TRUE THEN 'chiedi_info'
              ELSE 'fisso'
            END
          )::text AS modalita_prezzo,
          COALESCE(m.chiedi_info, FALSE) AS chiedi_info,
          COALESCE(m.iva_inclusa, FALSE) AS iva_inclusa,
          m.stato::text AS stato,
          COALESCE(
            NULLIF(BTRIM(m.condizione), ''),
            CASE
              WHEN m.tipo = 'nuovo' OR LOWER(COALESCE(m.stato, '')) = 'nuovo' THEN 'nuovo'
              WHEN m.tipo IN ('vendita', 'usato', 'marketplace') THEN 'usato'
              ELSE NULL
            END
          )::text AS condizione,
          m.cauzione::numeric AS cauzione,
          m.immagine_url::text AS immagine_url,
          COALESCE(m.foto, '[]'::jsonb) AS foto,
          COALESCE(m.disponibile, TRUE) AS disponibile,
          COALESCE(m.attivo, TRUE) AS attivo,
          COALESCE(m.venduto, FALSE) AS venduto,
          COALESCE(m.contatto_telefono, '')::text AS contatto_telefono,
          COALESCE(m.azienda_telefono, '')::text AS azienda_telefono,
          COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
          COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
          m.azienda_id::text AS azienda_id,
          COALESCE(m.azienda_nome, '')::text AS azienda_nome,
          COALESCE(m.azienda_verified, FALSE) AS azienda_verified,
          COALESCE(m.venditore_privato, FALSE) AS venditore_privato,
          ${withShops ? "COALESCE(m.quantita, 1)::int" : "1::int"} AS quantita,
          ${withShops ? "COALESCE(NULLIF(BTRIM(m.consegna), ''), 'ritiro')::text" : "'ritiro'::text"} AS consegna,
          ${withShops ? "neg.slug::text" : "NULL::text"} AS negozio_slug,
          ${withShops ? "neg.nome::text" : "NULL::text"} AS negozio_nome,
          ${withShops ? "neg.logo_url::text" : "NULL::text"} AS negozio_logo_url,
          ${
            withShops
              ? "COALESCE(NULLIF(BTRIM(neg.tipo_venditore), ''), CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END)::text"
              : "CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END::text"
          } AS negozio_tipo_venditore,
          ${withShops ? "neg.citta::text" : "NULL::text"} AS negozio_citta,
          ${withShops ? "neg.provincia::text" : "NULL::text"} AS negozio_provincia,
          COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
          COALESCE(m.rating, 0)::numeric AS rating,
          COALESCE(m.recensioni, 0)::int AS recensioni,
          ${mercSelectCreated}
        FROM mercatino m
        LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
        ${withShops ? "LEFT JOIN negozi neg ON m.venditore_privato = TRUE AND neg.owner_id::text = m.owner_id::text AND COALESCE(neg.attivo, TRUE) = TRUE" : ""}
        WHERE ${mercConditions.join(" AND ")}
      `;

      const prodottiSelect = `
        UNION ALL
        SELECT
          ('pm-' || pm.id::text) AS id,
          (CASE
            WHEN LOWER(COALESCE(NULLIF(BTRIM(pm.condizione), ''), NULLIF(BTRIM(pm.stato_prodotto), ''), 'nuovo')) = 'usato'
              THEN 'usato'
            ELSE 'nuovo'
          END)::text AS tipo,
          pm.titolo::text AS titolo,
          COALESCE(pm.descrizione, '')::text AS descrizione,
          COALESCE(NULLIF(BTRIM(pm.categoria), ''), 'Vendita & Usato')::text AS categoria,
          NULLIF(BTRIM(pm.sottocategoria), '')::text AS sottocategoria,
          pm.categoria_id::int AS categoria_id,
          pm.categoria_slug::text AS categoria_slug,
          pm.categoria_path::text AS categoria_path,
          COALESCE(NULLIF(BTRIM(a.citta), ''), NULLIF(BTRIM(az.zone[1]), ''), '')::text AS comune,
          COALESCE(NULLIF(BTRIM(a.citta), ''), NULLIF(BTRIM(az.zone[1]), ''), '')::text AS zona,
          pm.prezzo::numeric AS prezzo,
          'fisso'::text AS unita,
          'fisso'::text AS unita_misura,
          (CASE WHEN pm.prezzo IS NULL THEN 'chiedi_info' ELSE 'fisso' END)::text AS modalita_prezzo,
          (pm.prezzo IS NULL) AS chiedi_info,
          COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa,
          (CASE
            WHEN LOWER(COALESCE(NULLIF(BTRIM(pm.condizione), ''), NULLIF(BTRIM(pm.stato_prodotto), ''), 'nuovo')) = 'usato'
              THEN 'Buono'
            ELSE 'Nuovo'
          END)::text AS stato,
          COALESCE(NULLIF(BTRIM(pm.condizione), ''), NULLIF(BTRIM(pm.stato_prodotto), ''), 'nuovo')::text AS condizione,
          NULL::numeric AS cauzione,
          pm.immagine_url::text AS immagine_url,
          '[]'::jsonb AS foto,
          COALESCE(pm.disponibilita, TRUE) AS disponibile,
          TRUE AS attivo,
          FALSE AS venduto,
          COALESCE(az.telefono, '')::text AS contatto_telefono,
          COALESCE(az.telefono, '')::text AS azienda_telefono,
          COALESCE(NULLIF(BTRIM(az.whatsapp), ''), az.telefono, '')::text AS telefono_whatsapp,
          COALESCE(a.email, az.email, '')::text AS email_contatto,
          COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
          COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '')::text AS azienda_nome,
          COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
          FALSE AS venditore_privato,
          1::int AS quantita,
          'ritiro'::text AS consegna,
          NULL::text AS negozio_slug,
          NULL::text AS negozio_nome,
          NULL::text AS negozio_logo_url,
          'artigiano'::text AS negozio_tipo_venditore,
          NULL::text AS negozio_citta,
          NULL::text AS negozio_provincia,
          COALESCE(a.email, az.email, '')::text AS azienda_email,
          COALESCE(az.rating, 0)::numeric AS rating,
          COALESCE(az.recensioni_count, 0)::int AS recensioni,
          COALESCE(pm.creato_il, NOW()) AS created_at
        FROM prodotti_marketplace pm
        LEFT JOIN artigiani a ON a.id = pm.artigiano_id
        LEFT JOIN LATERAL (
          SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, suspended
          FROM aziende
          WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
             OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
          ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, ${azOrderCreated} DESC
          LIMIT 1
        ) az ON TRUE
        WHERE COALESCE(pm.disponibilita, TRUE) = TRUE
          AND COALESCE(az.suspended, FALSE) = FALSE
      `;

      const whereOuter = outerConditions.length > 0 ? `WHERE ${outerConditions.join(" AND ")}` : "";
      const queryParams = [...params, limit + 1, offset];
      const buildCombinedSql = (withShops: boolean, withMarketplace: boolean) => `
        SELECT * FROM (
          ${buildMercSelect(withShops)}
          ${withMarketplace ? prodottiSelect : ""}
        ) combined
        ${whereOuter}
        ORDER BY created_at DESC
        LIMIT $${pIdx} OFFSET $${pIdx + 1}
      `;

      const logAnnunciErr = (branch: string, err: any) => {
        console.error("[GET /api/annunci] Errore query:", {
          route: "GET /api/annunci",
          tipo: tipo || "all",
          branch,
          status: isNeonQuotaErrorCore(err) ? 402 : 500,
          code: String(err?.code || err?.pgCode || err?.sourceError?.code || ""),
          message: String(err?.message || "").slice(0, 220),
        });
      };

      const attempts: Array<{ branch: string; sql: string; args: any[]; raw: boolean }> = [
        {
          branch: includeShops ? "primary_with_shops" : "primary_legacy_no_shops",
          sql: buildCombinedSql(includeShops, includeMarketplaceProducts),
          args: queryParams,
          raw: true,
        },
      ];
      if (includeShops) {
        attempts.push({
          branch: "fallback_no_shops",
          sql: buildCombinedSql(false, includeMarketplaceProducts),
          args: queryParams,
          raw: true,
        });
      }
      if (includeMarketplaceProducts) {
        attempts.push({
          branch: "fallback_mercatino_only",
          sql: buildCombinedSql(false, false),
          args: queryParams,
          raw: true,
        });
      }

      // Fallback minimo diretto su mercatino (nessun JOIN negozi/aziende/prodotti_marketplace)
      const directWhere: string[] = [...mercConditions];
      const directParams: any[] = [];
      let dIdx = 1;
      if (categoria && categoria !== "Tutti") {
        const catTerms = getAnnuncioCategoryFilterTermsCore(categoria).map((t) => `%${t}%`);
        directWhere.push(`COALESCE(m.categoria, '') ILIKE ANY($${dIdx++}::text[])`);
        directParams.push(catTerms);
      }
      if (zona) {
        directWhere.push(`(COALESCE(m.comune, '') ILIKE $${dIdx} OR COALESCE(m.zona, '') ILIKE $${dIdx})`);
        directParams.push(`%${zona}%`);
        dIdx++;
      }
      if (q) {
        directWhere.push(`(COALESCE(m.titolo, '') ILIKE $${dIdx} OR COALESCE(m.descrizione, '') ILIKE $${dIdx})`);
        directParams.push(`%${q}%`);
        dIdx++;
      }
      if (aziendaIdFilter) {
        directWhere.push(`COALESCE(m.azienda_id::text, '') = $${dIdx++}`);
        directParams.push(aziendaIdFilter);
      }
      if (tipoVenditoreFilter === "privato") {
        directWhere.push(`COALESCE(m.venditore_privato, FALSE) = TRUE`);
      } else if (tipoVenditoreFilter === "artigiano") {
        directWhere.push(`COALESCE(m.venditore_privato, FALSE) = FALSE`);
      }
      directParams.push(limit + 1, offset);
      attempts.push({
        branch: "fallback_direct_mercatino",
        sql: `SELECT m.* FROM mercatino m WHERE ${directWhere.join(" AND ")} ORDER BY ${mercOrderCreated} DESC LIMIT $${dIdx} OFFSET $${dIdx + 1}`,
        args: directParams,
        raw: true,
      });
      if (mercOrderCreated !== "m.id") {
        attempts.push({
          branch: "fallback_direct_mercatino_by_id",
          sql: `SELECT m.* FROM mercatino m WHERE ${directWhere.join(" AND ")} ORDER BY m.id DESC LIMIT $${dIdx} OFFSET $${dIdx + 1}`,
          args: directParams,
          raw: true,
        });
      }

      let rows: any[] | null = null;
      let lastErr: any = null;
      for (const attempt of attempts) {
        try {
          const result = attempt.raw
            ? await neonQueryRaw(attempt.sql, attempt.args)
            : await neonQuery(attempt.sql, attempt.args);
          rows = result.rows;
          break;
        } catch (err: any) {
          lastErr = err;
          logAnnunciErr(attempt.branch, err);
          if (isNeonQuotaErrorCore(err)) {
            break;
          }
        }
      }

      if (!rows) {
        throw lastErr || new Error("Errore nel caricamento del catalogo da Neon.");
      }

      const hasMore = rows.length > limit;
      const mappedItems = rows
        .slice(0, limit)
        .map((r) => (String(r.id || "").startsWith("pm-") ? mapProdottoMarketplaceRow(r) : mapMercatinoRow(r, true)))
        .filter(Boolean);
      const reqLang = resolveRequestTranslationLang({
        queryLang: req.query.lang ?? req.query.locale,
        headerLang: req.headers["x-lang"],
        cookieHeader: req.headers.cookie,
      });
      const items = await localizeListingItemsForRead(mappedItems as any[], reqLang, neonQuery);

      if (paginated) {
        res.json({ items, has_more: hasMore });
      } else {
        res.json(items);
      }
      return;
    } catch (err: any) {
      const status = isNeonQuotaErrorCore(err) ? 402 : 500;
      res.status(status).json({ detail: sanitizePgError(err, "Errore nel caricamento del catalogo da Neon.") });
      return;
    }
  }

  const zonaLow = zona.toLowerCase();
  const qLow = q.toLowerCase();
  const subLow = sottocategoria.toLowerCase();
  const filtered = db.annunci
    .filter((a) => {
      if (!a.attivo || a.venduto) return false;
      if (aziendaIdFilter && String(a.azienda_id || "") !== aziendaIdFilter) return false;
      if (tipoVenditoreFilter === "privato") {
        const shop = db.negozi.find((n) => n.owner_id === a.owner_id && n.attivo !== false);
        const eff = shop?.tipo_venditore || a.negozio_tipo_venditore || (a.venditore_privato ? "privato" : "artigiano");
        if (!a.venditore_privato || eff !== "privato") return false;
      } else if (tipoVenditoreFilter === "artigiano") {
        const shop = db.negozi.find((n) => n.owner_id === a.owner_id && n.attivo !== false);
        const eff = shop?.tipo_venditore || a.negozio_tipo_venditore || (a.venditore_privato ? "privato" : "artigiano");
        if (a.venditore_privato && eff !== "artigiano") return false;
      }
      if ((tipo === "usato" || tipo === "marketplace" || tipo === "vendita") && a.tipo === "noleggio") return false;
      if (tipo === "nuovo" && (a.tipo === "noleggio" || (a.condizione || (a.stato === "Nuovo" ? "nuovo" : "usato")) !== "nuovo")) {
        return false;
      }
      if (tipo === "noleggio" && a.tipo !== "noleggio") return false;
      const itemCond = a.condizione || (a.tipo === "nuovo" || a.stato === "Nuovo" ? "nuovo" : a.tipo !== "noleggio" ? "usato" : "");
      if (effectiveCondizione && itemCond !== effectiveCondizione) return false;
      if (categoriaSlug) {
        const itemSlug = String(a.categoria_slug || "").toLowerCase();
        if (itemSlug) {
          if (itemSlug !== categoriaSlug && !itemSlug.startsWith(`${categoriaSlug}/`)) {
            return false;
          }
        } else {
          const slugNode = resolveProductCategoryNodeCore("", "", categoriaSlug);
          if (!slugNode) return false;
          const catTerms = getAnnuncioCategoryFilterTermsCore(slugNode.root_nome).map((t) => t.toLowerCase());
          const itemCatLow = String(a.categoria || "").toLowerCase();
          if (!catTerms.some((t) => itemCatLow.includes(t))) return false;
        }
      }
      if (categoria && categoria !== "Tutti") {
        const catTerms = getAnnuncioCategoryFilterTermsCore(categoria).map((t) => t.toLowerCase());
        const itemCatLow = String(a.categoria || "").toLowerCase();
        if (!catTerms.some((t) => itemCatLow.includes(t))) return false;
      }
      if (subLow && subLow !== "tutti") {
        const itemSub = String(a.sottocategoria || "").toLowerCase();
        const itemCatLow = String(a.categoria || "").toLowerCase();
        const directSubMatch =
          itemSub === subLow ||
          itemSub.startsWith(`${subLow} > `) ||
          itemSub.endsWith(` > ${subLow}`) ||
          itemCatLow === subLow;
        if (!directSubMatch) {
          const hay = `${a.titolo || ""} ${a.descrizione || ""}`.toLowerCase();
          let legacyOk = false;
          if (subLow === "carrelli elevatori elettrici") {
            legacyOk = (itemSub.startsWith("carrelli elevatori e sollevatori telescopici") && hay.includes("elettric")) || (hay.includes("carrell") && hay.includes("elettric"));
          } else if (subLow === "carrelli elevatori diesel") {
            legacyOk = (itemSub.startsWith("carrelli elevatori e sollevatori telescopici") && hay.includes("diesel")) || (hay.includes("carrell") && hay.includes("diesel"));
          } else if (subLow === "miniescavatori") {
            legacyOk = itemSub.startsWith("movimento terra") && (hay.includes("miniescavator") || hay.includes("escavator"));
          } else if (subLow === "mini dumper") {
            legacyOk = itemSub.startsWith("movimento terra") && hay.includes("dumper");
          } else if (subLow === "stoccatori elettrici autocaricanti") {
            legacyOk = hay.includes("stoccator") && hay.includes("autocaricant");
          } else if (subLow === "transpallet") {
            legacyOk = itemSub.startsWith("transpallet manuali ed elettrici");
          } else if (subLow === "stoccatori elettrici") {
            legacyOk = (itemSub.startsWith("transpallet manuali ed elettrici") && hay.includes("stoccator")) || (hay.includes("stoccator") && hay.includes("elettric"));
          }
          if (!legacyOk) return false;
        }
      }
      if (zonaLow && !a.zona.toLowerCase().includes(zonaLow)) return false;
      if (
        qLow &&
        !a.titolo.toLowerCase().includes(qLow) &&
        !a.descrizione.toLowerCase().includes(qLow) &&
        !(a.sottocategoria || "").toLowerCase().includes(qLow) &&
        !(a.categoria_path || "").toLowerCase().includes(qLow) &&
        !(a.azienda_nome || "").toLowerCase().includes(qLow)
      ) {
        return false;
      }
      if (prezzoMin !== null && !Number.isNaN(prezzoMin) && (a.chiedi_info || a.prezzo === null || a.prezzo === undefined || a.prezzo < prezzoMin)) return false;
      if (prezzoMax !== null && !Number.isNaN(prezzoMax) && (a.chiedi_info || a.prezzo === null || a.prezzo === undefined || a.prezzo > prezzoMax)) return false;
      return true;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ owner_id, ...rest }) => rest);

  const rawPaged = filtered.slice(offset, offset + limit);
  const reqLangMem = resolveRequestTranslationLang({
    queryLang: req.query.lang ?? req.query.locale,
    headerLang: req.headers["x-lang"],
    cookieHeader: req.headers.cookie,
  });
  const paged = await localizeListingItemsForRead(rawPaged as any[], reqLangMem, null);
  if (paginated) {
    res.json({ items: paged, has_more: offset + limit < filtered.length });
  } else {
    res.json(paged);
  }
});

apiRouter.post("/annunci/ai-compila-foto", requireAuth, (_req: AuthedRequest, res) => {
  res.status(410).json({
    detail: "Funzionalità AI disattivata sul portale CasaLavoroPRO. Compila i campi manualmente.",
  });
});

apiRouter.post("/annunci", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  const realRaw = await ensureRealAziendaRowForUserExpress(req.user!);
  const az = realRaw ? (isNeonConfigured() ? mapAziendaRow(realRaw, false) : cleanAzienda(realRaw as any)) : null;
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  if (az.suspended) {
    res.status(403).json({ detail: "Profilo azienda sospeso o non attivo" });
    return;
  }
  const b = req.body || {};
  let titolo = String(b.titolo || "").trim();
  let descrizione = String(b.descrizione || "").trim();
  if (titolo.length < 2) {
    res.status(400).json({ detail: "Inserisci un titolo valido per l'annuncio." });
    return;
  }
  const writeTr = await translateListingToItalianSilently(titolo, descrizione);
  titolo = writeTr.titolo;
  descrizione = writeTr.descrizione;
  const rawTipo = String(b.tipo || "").trim().toLowerCase();
  if (!(TIPI_ANNUNCI as readonly string[]).includes(rawTipo)) {
    res.status(400).json({ detail: "Tipo annuncio non valido" });
    return;
  }
  const tipo = rawTipo as "noleggio" | "usato" | "nuovo" | "marketplace";
  const isNoleggio = tipo === "noleggio";
  if (!isNoleggio) {
    const numPrezzo = Number(b.prezzo);
    if (!Number.isFinite(numPrezzo) || numPrezzo < 0) {
      res.status(400).json({ detail: "Inserisci un prezzo valido." });
      return;
    }
  } else if (b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
    const rawNum = Number(b.prezzo);
    if (Number.isFinite(rawNum) && rawNum < 0) {
      res.status(400).json({ detail: "Inserisci un prezzo valido." });
      return;
    }
  }
  const pricing = normalizeNoleggioPricingCore({
    tipo,
    prezzo: b.prezzo,
    unita: b.unita,
    unita_misura: b.unita_misura,
    modalita_prezzo: b.modalita_prezzo,
    chiedi_info: b.chiedi_info,
    iva_inclusa: b.iva_inclusa,
  });
  const isDuplicate = await findDuplicateMercatinoExpress({
    titolo,
    aziendaId: az.id,
    ownerId: req.user!.id,
    aziendaNome: az.nome,
  });
  if (isDuplicate) {
    res.status(409).json({ detail: `Esiste già un annuncio "${titolo}" per questa azienda.` });
    return;
  }
  const resolvedCatFields = buildResolvedAnnuncioCategoryFields(b.categoria, b.sottocategoria, b.categoria_slug);
  if (!isValidAnnuncioCategory(resolvedCatFields.categoria || b.categoria)) {
    res.status(400).json({ detail: "Categoria non valida" });
    return;
  }
  const condizione: "nuovo" | "usato" | null = isNoleggio
    ? null
    : tipo === "nuovo"
      ? "nuovo"
      : normalizeProductCondizione(b.condizione ?? b.stato, "usato");
  const unita = pricing.unita;
  const stato = isNoleggio ? null : condizione === "nuovo" ? "Nuovo" : String(b.stato || "Buono").trim() || "Buono";
  const categoriaId = await resolveProductCategoryIdExpress(resolvedCatFields.categoria_slug);
  const incomingFoto = await externalizeFotoArrayExpress(b.foto, req.user!.id, `annunci/${az.id}`);
  const firstFotoPath = incomingFoto[0]?.path ? String(incomingFoto[0].path).trim() : "";
  const immagineUrl =
    (await externalizeImageDataUrlExpress(b.immagine_url, req.user!.id, `annunci/${az.id}`)) || firstFotoPath || null;
  const telefonoWhatsapp = String(
    b.telefono_whatsapp ?? b.whatsapp ?? b.contatto_telefono ?? b.telefono ?? az.whatsapp ?? az.telefono ?? ""
  ).trim();
  const emailContatto = String(
    b.email_contatto ?? b.azienda_email ?? b.email ?? az.email ?? req.user?.email ?? ""
  )
    .trim()
    .toLowerCase();
  const contattoTelefono = String(b.contatto_telefono ?? b.telefono ?? telefonoWhatsapp ?? az.telefono ?? "").trim();

  const doc = {
    id: newUuidOrHex(),
    tipo,
    titolo,
    descrizione,
    categoria: resolvedCatFields.categoria || String(b.categoria).trim(),
    sottocategoria: resolvedCatFields.sottocategoria,
    categoria_id: categoriaId,
    categoria_slug: resolvedCatFields.categoria_slug,
    categoria_path: resolvedCatFields.categoria_path,
    zona: String(b.zona || "").trim(),
    prezzo: pricing.prezzo,
    unita,
    modalita_prezzo: pricing.modalita_prezzo,
    chiedi_info: pricing.chiedi_info,
    iva_inclusa: pricing.iva_inclusa,
    stato,
    condizione,
    attivo: b.attivo !== false,
    azienda_id: az.id,
    azienda_nome: az.nome,
    azienda_verified: az.verified,
    azienda_telefono: contattoTelefono || az.telefono || "",
    azienda_whatsapp: az.whatsapp || telefonoWhatsapp,
    azienda_email: emailContatto || az.email || "",
    telefono_whatsapp: telefonoWhatsapp,
    email_contatto: emailContatto,
    owner_id: req.user!.id,
    immagine_url: immagineUrl || undefined,
    foto: incomingFoto,
    created_at: nowIso(),
  };

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const dbId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true }) || doc.id;
      const dbOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", req.user!.id, { allowNull: false }) ?? req.user!.id;
      const dbAzId = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", az.id, { allowNull: true }) ?? az.id;
      const inserted = await neonQuery(
        `INSERT INTO mercatino (
           id, tipo, titolo, descrizione, categoria, sottocategoria,
           categoria_id, categoria_slug, categoria_path, comune, zona,
           prezzo, unita, unita_misura, modalita_prezzo, chiedi_info, iva_inclusa, stato, condizione, disponibile, attivo, venduto,
           azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
           venditore_privato, owner_id, immagine_url, foto, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, FALSE,
           $22, $23, $24, $25, $26, $27, $28,
           FALSE, $29, $30, $31::jsonb, $32::timestamptz
         ) RETURNING *`,
        [
          dbId,
          doc.tipo,
          doc.titolo,
          doc.descrizione,
          doc.categoria,
          doc.sottocategoria,
          doc.categoria_id,
          doc.categoria_slug,
          doc.categoria_path,
          doc.zona,
          doc.zona,
          doc.prezzo,
          doc.unita,
          doc.unita,
          doc.modalita_prezzo,
          doc.chiedi_info,
          doc.iva_inclusa,
          doc.stato,
          doc.condizione,
          doc.attivo,
          doc.attivo,
          dbAzId,
          doc.azienda_nome,
          doc.azienda_verified,
          doc.azienda_telefono,
          contattoTelefono || az.telefono || "",
          doc.telefono_whatsapp,
          doc.email_contatto,
          dbOwnerId,
          immagineUrl,
          JSON.stringify(doc.foto),
          doc.created_at,
        ]
      );
      const mapped = mapMercatinoRow(inserted.rows[0], true);
      res.status(201).json(mapped);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile salvare l'annuncio su Neon.") });
      return;
    }
  }

  db.annunci.unshift(doc as any);
  const { owner_id, ...out } = doc;
  res.status(201).json(out);
});

apiRouter.post("/annunci/bulk-csv", requireRoles("azienda", "admin"), async (req: AuthedRequest, res) => {
  const b = req.body || {};
  let rawRows: any[] = [];
  if (Array.isArray(b.rows)) {
    rawRows = b.rows;
  } else if (Array.isArray(b.prodotti)) {
    rawRows = b.prodotti;
  } else if (typeof b.csv === "string" && b.csv.trim()) {
    try {
      rawRows = parseImportPayload(b.csv, "csv");
    } catch (err: any) {
      res.status(400).json({ detail: err?.message || "Formato CSV non valido." });
      return;
    }
  }

  if (rawRows.length === 0) {
    res.status(400).json({ detail: "Il file CSV non contiene righe valide da importare." });
    return;
  }
  if (rawRows.length > 1000) {
    res.status(400).json({ detail: "Massimo 1000 prodotti per singola importazione CSV." });
    return;
  }

  const defaultCondizione = normalizeProductCondizione(
    b.default_condizione ?? b.default_modalita ?? b.condizione,
    "nuovo"
  );
  const rawDefaultCat = String(b.default_categoria || "").trim();
  if (rawDefaultCat && !isValidAnnuncioCategory(rawDefaultCat)) {
    res.status(400).json({ detail: "Categoria predefinita non valida." });
    return;
  }
  const defaultCategoria = rawDefaultCat ? resolveAnnuncioCategoryCore(rawDefaultCat) : "Vendita & Usato";
  const defaultSottocategoria = String(b.default_sottocategoria || "").trim() || null;
  const defaultCategoriaSlug = String(b.default_categoria_slug || "").trim() || null;

  const seenBatchTitles = new Set<string>();
  const normalizedItems: NormalizedMarketplaceProduct[] = [];
  let skipped = 0;
  for (const row of rawRows) {
    const norm = normalizeMarketplaceProductInput(row, {
      categoria: defaultCategoria,
      sottocategoria: defaultSottocategoria,
      categoria_slug: defaultCategoriaSlug,
      condizione: defaultCondizione,
    });
    if (!norm) {
      skipped++;
      continue;
    }
    const tKey = normalizeDuplicateTitleKeyCore(norm.titolo);
    if (!tKey || seenBatchTitles.has(tKey)) {
      skipped++;
      continue;
    }
    seenBatchTitles.add(tKey);
    normalizedItems.push(norm);
  }

  if (normalizedItems.length === 0) {
    res.status(400).json({
      detail: "Nessun prodotto valido trovato nel CSV (verifica che ogni riga abbia titolo e prezzo valido).",
    });
    return;
  }

  if (!isNeonConfigured()) {
    const az = aziendaForUser(req.user!.id);
    const createdAt = nowIso();
    let importedMem = 0;
    const existingMemKeys = new Set(
      db.annunci
        .filter((a) => !az || String(a.azienda_id || "") === String(az.id))
        .map((a) => normalizeDuplicateTitleKeyCore(a.titolo))
        .filter(Boolean)
    );
    for (const item of normalizedItems) {
      const tKey = normalizeDuplicateTitleKeyCore(item.titolo);
      if (existingMemKeys.has(tKey)) {
        skipped++;
        continue;
      }
      existingMemKeys.add(tKey);
      db.annunci.unshift({
        id: `pm-${newId()}`,
        tipo: item.condizione === "usato" ? "usato" : "nuovo",
        titolo: item.titolo,
        descrizione: item.descrizione || "",
        categoria: item.categoria,
        sottocategoria: item.sottocategoria,
        categoria_slug: item.categoria_slug,
        categoria_path: item.categoria_path,
        zona: String(b.ditta_citta || az?.zone?.[0] || ""),
        prezzo: item.prezzo ?? 0,
        unita: "fisso",
        iva_inclusa: Boolean(item.iva_inclusa),
        stato: item.condizione === "usato" ? "Buono" : "Nuovo",
        condizione: item.condizione,
        attivo: item.disponibilita,
        azienda_id: az?.id || String(b.azienda_id || ""),
        azienda_nome: String(b.ditta_nome || az?.nome || req.user!.name || "Azienda"),
        azienda_verified: az?.verified ?? true,
        azienda_telefono: az?.telefono || "",
        owner_id: req.user!.id,
        foto: item.immagine_url ? [{ id: newId(), path: item.immagine_url, filename: "prodotto.jpg", created_at: createdAt }] : [],
        immagine_url: item.immagine_url || undefined,
        created_at: createdAt,
      });
      importedMem++;
    }
    res.json({ ok: true, imported: importedMem, skipped });
    return;
  }

  try {
    await ensureNeonSchema();
    const requestedAzId = String(b.azienda_id || "").trim();
    let targetAz: any = null;
    if (req.user!.role === "azienda") {
      const resolved = await resolveAziendaForUserExpress(req.user!);
      targetAz = resolved.mapped;
      if (!targetAz) {
        res.status(404).json({ detail: "Profilo azienda non trovato." });
        return;
      }
      if (targetAz.suspended) {
        res.status(403).json({ detail: "Profilo azienda sospeso o non attivo." });
        return;
      }
    } else if (requestedAzId) {
      const azRes = await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [requestedAzId]);
      targetAz = azRes.rows[0] ? mapAziendaRow(azRes.rows[0], false) : null;
    }

    const dittaEmail = String(b.ditta_email || targetAz?.email || req.user!.email || "").trim().toLowerCase();
    const dittaNome = String(b.ditta_nome || targetAz?.nome || req.user!.name || "Azienda CasaLavoroPRO").trim();
    const dittaCitta = String(b.ditta_citta || (Array.isArray(targetAz?.zone) ? targetAz.zone[0] : "") || "Italia").trim();
    const targetAzIdStr = String(targetAz?.id || requestedAzId || "").trim();
    const existingKeys = new Set<string>();
    if (targetAzIdStr) {
      const [exPm, exMerc] = await Promise.all([
        neonQuery(`SELECT titolo FROM prodotti_marketplace WHERE azienda_id::text = $1`, [targetAzIdStr]).catch(() => ({ rows: [] as any[] })),
        neonQuery(`SELECT titolo FROM mercatino WHERE azienda_id::text = $1`, [targetAzIdStr]).catch(() => ({ rows: [] as any[] })),
      ]);
      for (const r of [...exPm.rows, ...exMerc.rows]) {
        const k = normalizeDuplicateTitleKeyCore(r.titolo);
        if (k) existingKeys.add(k);
      }
    }
    const itemsToInsert: NormalizedMarketplaceProduct[] = [];
    for (const prod of normalizedItems) {
      const k = normalizeDuplicateTitleKeyCore(prod.titolo);
      if (!k || existingKeys.has(k)) {
        skipped++;
        continue;
      }
      existingKeys.add(k);
      if (prod.immagine_url) {
        prod.immagine_url =
          (await externalizeImageDataUrlExpress(
            prod.immagine_url,
            req.user!.id,
            `noleggio/${targetAzIdStr || "csv"}`
          )) || null;
      }
      itemsToInsert.push(prod);
    }

    const catIdBySlug = await resolveProductCategoryIdMapExpress(itemsToInsert.map((p) => p.categoria_slug));

    const result = await withNeonTransaction(async (client) => {
      let artigianoId = Number(b.artigiano_id || 0);
      if (!Number.isInteger(artigianoId) || artigianoId <= 0) {
        const artRes = await client.query(
          `INSERT INTO artigiani (nome_ditta, email, categoria, citta, deve_cambiare_password)
           VALUES ($1, $2, $3, $4, FALSE)
           ON CONFLICT (email) DO UPDATE SET
             nome_ditta = COALESCE(NULLIF(BTRIM(EXCLUDED.nome_ditta), ''), artigiani.nome_ditta),
             citta = COALESCE(NULLIF(BTRIM(EXCLUDED.citta), ''), artigiani.citta)
           RETURNING id`,
          [dittaNome, dittaEmail, defaultCategoria, dittaCitta]
        );
        artigianoId = Number(artRes.rows[0].id);
      }

      let imported = 0;
      const BATCH_SIZE = 200;
      for (let i = 0; i < itemsToInsert.length; i += BATCH_SIZE) {
        const batch = itemsToInsert.slice(i, i + BATCH_SIZE);
        const placeholders: string[] = [];
        const batchParams: any[] = [];
        let idx = 1;
        for (const prod of batch) {
          const catId = prod.categoria_slug ? (catIdBySlug.get(prod.categoria_slug) ?? null) : null;
          placeholders.push(
            `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`
          );
          batchParams.push(
            artigianoId,
            targetAz?.id || (requestedAzId || null),
            prod.titolo,
            prod.categoria,
            prod.sottocategoria,
            catId,
            prod.categoria_slug,
            prod.categoria_path,
            prod.condizione,
            prod.stato_prodotto,
            prod.descrizione,
            prod.prezzo,
            Boolean(prod.iva_inclusa),
            prod.disponibilita,
            prod.immagine_url
          );
        }
        await client.query(
          `INSERT INTO prodotti_marketplace (
             artigiano_id, azienda_id, titolo, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, condizione, stato_prodotto,
             descrizione, prezzo, iva_inclusa, disponibilita, immagine_url
           ) VALUES ${placeholders.join(", ")}`,
          batchParams
        );
        imported += batch.length;
      }

      return { imported, artigianoId };
    });

    res.json({
      ok: true,
      imported: result.imported,
      skipped,
      artigiano_id: result.artigianoId,
      azienda_id: targetAz?.id || null,
      ditta_nome: dittaNome,
    });
  } catch (err: any) {
    res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'importazione CSV su Neon.") });
  }
});

apiRouter.post("/annunci/privato", requireRoles("privato"), async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  let titolo = String(b.titolo || "").trim();
  let descrizione = String(b.descrizione || "").trim();
  if (titolo.length < 2) {
    res.status(400).json({ detail: "Inserisci un titolo valido per il prodotto." });
    return;
  }
  const writeTrPriv = await translateListingToItalianSilently(titolo, descrizione);
  titolo = writeTrPriv.titolo;
  descrizione = writeTrPriv.descrizione;
  const prezzo = Number(b.prezzo);
  if (!Number.isFinite(prezzo) || prezzo < 0) {
    res.status(400).json({ detail: "Inserisci un prezzo valido." });
    return;
  }
  const resolvedCatFields = buildResolvedAnnuncioCategoryFields(b.categoria, b.sottocategoria, b.categoria_slug);
  if (!isValidAnnuncioCategory(resolvedCatFields.categoria || b.categoria)) {
    res.status(400).json({ detail: "Categoria non valida" });
    return;
  }
  const isDupPrivato = await findDuplicateMercatinoExpress({
    titolo,
    ownerId: req.user!.id,
  });
  if (isDupPrivato) {
    res.status(409).json({ detail: `Hai già pubblicato un annuncio intitolato "${titolo}".` });
    return;
  }
  const condizione = normalizeProductCondizione(b.condizione ?? b.stato, "usato");
  const quantita = normalizeQuantitaCore(b.quantita, 1);
  const consegna = normalizeConsegnaCore(b.consegna);
  const ivaInclusa = normalizeIvaInclusaCore(b.iva_inclusa, false);
  const categoriaId = await resolveProductCategoryIdExpress(resolvedCatFields.categoria_slug);
  const incomingFoto = await externalizeFotoArrayExpress(b.foto, req.user!.id, `annunci/privato-${req.user!.id}`);
  const firstFotoPath = incomingFoto[0]?.path ? String(incomingFoto[0].path).trim() : "";
  const immagineUrl =
    (await externalizeImageDataUrlExpress(b.immagine_url, req.user!.id, `annunci/privato-${req.user!.id}`)) ||
    firstFotoPath ||
    null;

  let shopRowForCreate: any = null;
  if (isNeonConfigured()) {
    const sRes = await neonQuery(`SELECT * FROM negozi WHERE owner_id::text = $1 LIMIT 1`, [req.user!.id]).catch(() => ({ rows: [] as any[] }));
    shopRowForCreate = sRes.rows[0] || null;
  } else {
    shopRowForCreate = db.negozi.find((n) => n.owner_id === req.user!.id) || null;
  }

  const doc = {
    id: newUuidOrHex(),
    tipo: (condizione === "nuovo" ? "nuovo" : "usato") as "nuovo" | "usato",
    titolo,
    descrizione,
    categoria: resolvedCatFields.categoria || String(b.categoria).trim(),
    sottocategoria: resolvedCatFields.sottocategoria,
    categoria_id: categoriaId,
    categoria_slug: resolvedCatFields.categoria_slug,
    categoria_path: resolvedCatFields.categoria_path,
    zona: String(b.zona || "").trim(),
    prezzo,
    unita: "fisso",
    unita_misura: "fisso",
    modalita_prezzo: "fisso" as const,
    chiedi_info: false,
    iva_inclusa: ivaInclusa,
    stato: condizione === "nuovo" ? "Nuovo" : String(b.stato || "Buono").trim() || "Buono",
    condizione,
    quantita,
    consegna,
    attivo: true,
    azienda_id: "",
    azienda_nome: String(shopRowForCreate?.nome || req.user!.name || "Venditore privato").trim(),
    azienda_verified: false,
    azienda_telefono: String(b.telefono || shopRowForCreate?.telefono || "").trim(),
    contatto_telefono: String(b.telefono || shopRowForCreate?.telefono || "").trim(),
    telefono_whatsapp: String(b.telefono_whatsapp || b.telefono || shopRowForCreate?.telefono || "").trim(),
    email_contatto: String(b.email_contatto || shopRowForCreate?.email_contatto || req.user!.email || "").trim().toLowerCase(),
    azienda_email: String(b.email_contatto || shopRowForCreate?.email_contatto || req.user!.email || "").trim().toLowerCase(),
    venditore_privato: true,
    negozio_slug: shopRowForCreate?.slug || null,
    negozio_nome: shopRowForCreate?.nome || null,
    negozio_logo_url: shopRowForCreate?.logo_url || null,
    negozio_tipo_venditore: shopRowForCreate?.tipo_venditore ? normalizeTipoVenditoreCore(shopRowForCreate.tipo_venditore) : ("privato" as const),
    negozio_citta: shopRowForCreate?.citta || null,
    negozio_provincia: shopRowForCreate?.provincia || null,
    owner_id: req.user!.id,
    immagine_url: immagineUrl || undefined,
    foto: incomingFoto,
    created_at: nowIso(),
  };

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const dbId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true }) || doc.id;
      const dbOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", req.user!.id, { allowNull: false }) ?? req.user!.id;
      const inserted = await neonQuery(
        `INSERT INTO mercatino (
           id, tipo, titolo, descrizione, categoria, sottocategoria,
           categoria_id, categoria_slug, categoria_path, comune, zona,
           prezzo, unita, unita_misura, modalita_prezzo, chiedi_info, iva_inclusa, stato, condizione, quantita, consegna, disponibile, attivo, venduto,
           azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
           venditore_privato, owner_id, immagine_url, foto, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, 'fisso', FALSE, $15, $16, $17, $18, $19, TRUE, TRUE, FALSE,
           $20, $21, FALSE, $22, $23, $24, $25,
           TRUE, $26, $27, $28::jsonb, $29::timestamptz
         ) RETURNING *`,
        [
          dbId,
          doc.tipo,
          doc.titolo,
          doc.descrizione,
          doc.categoria,
          doc.sottocategoria,
          doc.categoria_id,
          doc.categoria_slug,
          doc.categoria_path,
          doc.zona,
          doc.zona,
          doc.prezzo,
          doc.unita,
          doc.unita,
          doc.iva_inclusa,
          doc.stato,
          doc.condizione,
          doc.quantita,
          doc.consegna,
          null,
          doc.azienda_nome,
          doc.azienda_telefono,
          doc.contatto_telefono,
          doc.telefono_whatsapp,
          doc.email_contatto,
          dbOwnerId,
          immagineUrl,
          JSON.stringify(doc.foto),
          doc.created_at,
        ]
      );
      const mapped = mapMercatinoRow(
        {
          ...inserted.rows[0],
          negozio_slug: shopRowForCreate?.slug || null,
          negozio_nome: shopRowForCreate?.nome || null,
          negozio_logo_url: shopRowForCreate?.logo_url || null,
          negozio_tipo_venditore: shopRowForCreate?.tipo_venditore || "privato",
          negozio_citta: shopRowForCreate?.citta || null,
          negozio_provincia: shopRowForCreate?.provincia || null,
        },
        true
      );
      res.status(201).json(mapped);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile pubblicare l'annuncio su Neon.") });
      return;
    }
  }

  db.annunci.unshift(doc);
  const { owner_id, ...out } = doc;
  res.status(201).json(out);
});

apiRouter.get("/annunci/:annuncio_id", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (isNeonConfigured()) {
    try {
      const rawId = String(req.params.annuncio_id || "").trim();
      if (rawId.startsWith("pm-")) {
        const pmNumId = Number(rawId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          res.status(404).json({ detail: "Annuncio non trovato" });
          return;
        }
        const { rows: pmRows } = await neonQuery(
          `SELECT
             pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
             pm.categoria_id, pm.categoria_slug, pm.categoria_path,
             pm.condizione, pm.stato_prodotto, pm.prezzo, COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa,
             pm.disponibilita, pm.immagine_url, pm.creato_il,
             a.nome_ditta, COALESCE(a.email, az.email, '') AS azienda_email, a.citta,
             COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
             COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
             az.telefono AS azienda_telefono,
             az.whatsapp AS azienda_whatsapp,
             az.zone AS azienda_zone,
             COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
             COALESCE(az.rating, 0) AS rating,
             COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, suspended
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1 AND COALESCE(az.suspended, FALSE) = FALSE
           LIMIT 1`,
          [pmNumId]
        );
        if (!pmRows[0]) {
          res.status(404).json({ detail: "Annuncio non trovato" });
          return;
        }
        const row = pmRows[0];
        const mappedPm = mapProdottoMarketplaceRow({ ...row, citta: row.citta || (Array.isArray(row.azienda_zone) ? row.azienda_zone[0] : "") });
        const reqLangPm = resolveRequestTranslationLang({
          queryLang: req.query.lang ?? req.query.locale,
          headerLang: req.headers["x-lang"],
          cookieHeader: req.headers.cookie,
        });
        const outPm = mappedPm ? (await localizeListingItemsForRead([mappedPm as any], reqLangPm, neonQuery))[0] : mappedPm;
        res.json(outPm);
        return;
      }

      const schemaMeta = await getNeonSchemaMeta().catch(() => null);
      const includeShops = hasOptionalShopColumns(schemaMeta);
      const runMercDetailQuery = (withShops: boolean) => {
        const shopSelect = withShops
          ? `neg.slug::text AS negozio_slug,
             neg.nome::text AS negozio_nome,
             neg.logo_url::text AS negozio_logo_url,
             neg.tipo_venditore::text AS negozio_tipo_venditore,
             neg.citta::text AS negozio_citta,
             neg.provincia::text AS negozio_provincia`
          : `NULL::text AS negozio_slug,
             NULL::text AS negozio_nome,
             NULL::text AS negozio_logo_url,
             CASE WHEN COALESCE(m.venditore_privato, FALSE) THEN 'privato' ELSE 'artigiano' END::text AS negozio_tipo_venditore,
             NULL::text AS negozio_citta,
             NULL::text AS negozio_provincia`;
        const shopJoin = withShops
          ? `LEFT JOIN negozi neg ON m.venditore_privato = TRUE AND neg.owner_id::text = m.owner_id::text AND COALESCE(neg.attivo, TRUE) = TRUE`
          : "";
        return neonQuery(
          `SELECT m.*,
                  COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email,
                  ${shopSelect}
           FROM mercatino m
           LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
           ${shopJoin}
           WHERE m.id::text = $1
           LIMIT 1`,
          [rawId]
        );
      };
      let rows: any[] = [];
      try {
        const detailRes = await runMercDetailQuery(includeShops);
        rows = detailRes.rows;
      } catch (detailErr: any) {
        const code = String(detailErr?.code || detailErr?.pgCode || detailErr?.sourceError?.code || "").toUpperCase();
        const msg = String(detailErr?.message || "").toLowerCase();
        const isMissingSchema =
          code === "42P01" ||
          code === "42703" ||
          ((msg.includes("column") || msg.includes("relation")) && msg.includes("does not exist"));
        if (includeShops && isMissingSchema) {
          const fallbackRes = await runMercDetailQuery(false);
          rows = fallbackRes.rows;
        } else {
          throw detailErr;
        }
      }
      if (!rows[0]) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      const mappedMerc = mapMercatinoRow(rows[0], true);
      const reqLangMerc = resolveRequestTranslationLang({
        queryLang: req.query.lang ?? req.query.locale,
        headerLang: req.headers["x-lang"],
        cookieHeader: req.headers.cookie,
      });
      const outMerc = mappedMerc ? (await localizeListingItemsForRead([mappedMerc as any], reqLangMerc, neonQuery))[0] : mappedMerc;
      res.json(outMerc);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento dell'annuncio.") });
      return;
    }
  }
  const a = db.annunci.find((x) => x.id === req.params.annuncio_id);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  const { owner_id, ...out } = a;
  const reqLangMemDet = resolveRequestTranslationLang({
    queryLang: req.query.lang ?? req.query.locale,
    headerLang: req.headers["x-lang"],
    cookieHeader: req.headers.cookie,
  });
  const localizedDet = (await localizeListingItemsForRead([out as any], reqLangMemDet, null))[0] || out;
  res.json(localizedDet);
});

apiRouter.put("/annunci/:annuncio_id", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  const b = req.body || {};
  const rawId = String(req.params.annuncio_id || "").trim();
  if (isNeonConfigured()) {
    try {
      if (rawId.startsWith("pm-")) {
        const pmNumId = Number(rawId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const { rows: pmRows } = await neonQuery(
          `SELECT pm.*, a.nome_ditta, COALESCE(a.email, az.email, '') AS artigiano_email, a.citta,
                  az.id AS az_id, az.nome AS az_nome, az.telefono AS az_telefono, az.whatsapp AS az_whatsapp, az.owner_id AS az_owner_id,
                  COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS az_verified,
                  COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, email, telefono, whatsapp, owner_id, verified, verificata, is_verified, rating, recensioni_count
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1
           LIMIT 1`,
          [pmNumId]
        );
        const curPm = pmRows[0];
        if (!curPm) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const userEmail = String(req.user!.email || "").trim().toLowerCase();
        const isOwner =
          req.user!.role === "admin" ||
          String(curPm.az_owner_id || "") === req.user!.id ||
          (userEmail && String(curPm.artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) {
          res.status(403).json({ detail: "Permesso negato" });
          return;
        }

        const nextCond =
          b.condizione !== undefined || b.stato !== undefined || b.tipo !== undefined
            ? normalizeProductCondizione(b.condizione ?? b.stato ?? b.tipo, "nuovo")
            : normalizeProductCondizione(curPm.condizione ?? curPm.stato_prodotto, "nuovo");
        const nextDisp =
          b.attivo !== undefined
            ? Boolean(b.attivo)
            : b.disponibilita !== undefined
              ? Boolean(b.disponibilita)
              : Boolean(curPm.disponibilita !== false);

        const catInput = b.categoria !== undefined ? String(b.categoria).trim() : curPm.categoria;
        const subInput = b.sottocategoria !== undefined ? String(b.sottocategoria || "").trim() : curPm.sottocategoria;
        const slugInput =
          b.categoria_slug !== undefined
            ? b.categoria_slug
            : b.categoria === undefined && b.sottocategoria === undefined
              ? curPm.categoria_slug
              : "";
        const catFields = buildResolvedAnnuncioCategoryFields(catInput, subInput, slugInput);
        const nextCatId = catFields.categoria_slug
          ? await resolveProductCategoryIdExpress(catFields.categoria_slug)
          : null;

        const nextIvaInclusa =
          b.iva_inclusa !== undefined
            ? normalizeIvaInclusaCore(b.iva_inclusa, false)
            : normalizeIvaInclusaCore(curPm.iva_inclusa, false);
        let nextTitoloPm = b.titolo !== undefined ? String(b.titolo).trim() : String(curPm.titolo || "").trim();
        let nextDescPm = b.descrizione !== undefined ? String(b.descrizione).trim() : String(curPm.descrizione || "").trim();
        const pmTextChanged = b.titolo !== undefined || b.descrizione !== undefined;
        if (pmTextChanged) {
          const pmTr = await translateListingToItalianSilently(nextTitoloPm, nextDescPm);
          nextTitoloPm = pmTr.titolo;
          nextDescPm = pmTr.descrizione;
        }
        const upd = await neonQuery(
          `UPDATE prodotti_marketplace SET
             titolo = $1,
             descrizione = $2,
             categoria = $3,
             sottocategoria = $4,
             categoria_id = $5,
             categoria_slug = $6,
             categoria_path = $7,
             condizione = $8,
             stato_prodotto = $9,
             prezzo = $10,
             iva_inclusa = $11,
             disponibilita = $12
           WHERE id = $13
           RETURNING *`,
          [
            nextTitoloPm,
            nextDescPm,
            catFields.categoria || curPm.categoria,
            catFields.sottocategoria,
            nextCatId,
            catFields.categoria_slug,
            catFields.categoria_path,
            nextCond,
            nextCond,
            b.prezzo !== undefined ? Number(b.prezzo) : Number(curPm.prezzo),
            nextIvaInclusa,
            nextDisp,
            pmNumId,
          ]
        );
        if (pmTextChanged) {
          await invalidateListingTranslationsCache(neonQuery, `pm-${pmNumId}`);
        }
        res.json(
          mapProdottoMarketplaceRow({
            ...upd.rows[0],
            nome_ditta: curPm.nome_ditta,
            azienda_email: curPm.artigiano_email,
            citta: curPm.citta,
            azienda_id: curPm.azienda_id || curPm.az_id,
            azienda_nome: curPm.az_nome,
            azienda_telefono: curPm.az_telefono,
            azienda_whatsapp: curPm.az_whatsapp,
            azienda_verified: curPm.az_verified,
            rating: curPm.rating,
            recensioni: curPm.recensioni,
          })
        );
        return;
      }

      const schemaMeta = await getNeonSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeExpress(req.user!, schemaMeta);
      const { rows } = await neonQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [rawId]);
      const cur = rows[0];
      if (!cur) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      if (!isMercatinoRowOwnedExpress(cur, req.user!, scope)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const nextAttivo = b.attivo !== undefined ? Boolean(b.attivo) : Boolean(cur.attivo);
      const nextZona = b.zona !== undefined ? String(b.zona).trim() : cur.zona;
      const nextTel = b.telefono !== undefined ? String(b.telefono).trim() : cur.contatto_telefono;
      const nextWhatsapp =
        b.telefono_whatsapp !== undefined
          ? String(b.telefono_whatsapp || "").trim()
          : b.whatsapp !== undefined
            ? String(b.whatsapp || "").trim()
            : String(cur.telefono_whatsapp || nextTel || "").trim();
      const nextEmailContatto =
        b.email_contatto !== undefined
          ? String(b.email_contatto || "").trim().toLowerCase()
          : String(cur.email_contatto || "").trim().toLowerCase();
      const isMarketItem = String(cur.tipo || "noleggio").toLowerCase() !== "noleggio";
      let nextTitolo = b.titolo !== undefined ? String(b.titolo).trim() : String(cur.titolo || "").trim();
      let nextDescrizione = b.descrizione !== undefined ? String(b.descrizione).trim() : String(cur.descrizione || "").trim();
      const mercTextChanged = b.titolo !== undefined || b.descrizione !== undefined;
      if (mercTextChanged) {
        const mercTr = await translateListingToItalianSilently(nextTitolo, nextDescrizione);
        nextTitolo = mercTr.titolo;
        nextDescrizione = mercTr.descrizione;
      }
      if (b.titolo !== undefined && normalizeDuplicateTitleKeyCore(nextTitolo) !== normalizeDuplicateTitleKeyCore(cur.titolo)) {
        const isDupEdit = await findDuplicateMercatinoExpress({
          titolo: nextTitolo,
          aziendaId: cur.azienda_id,
          ownerId: cur.owner_id,
          aziendaNome: cur.azienda_nome,
          excludeId: String(cur.id),
        });
        if (isDupEdit) {
          res.status(409).json({ detail: `Esiste già un annuncio "${nextTitolo}" per questa azienda.` });
          return;
        }
      }
      const nextIvaInclusa =
        b.iva_inclusa !== undefined
          ? normalizeIvaInclusaCore(b.iva_inclusa, false)
          : normalizeIvaInclusaCore(cur.iva_inclusa, false);
      const pricing = isMarketItem
        ? {
            prezzo: b.prezzo !== undefined ? Number(b.prezzo) : Number(cur.prezzo),
            unita: String(cur.unita || "fisso"),
            modalita_prezzo: "fisso" as const,
            chiedi_info: false,
            iva_inclusa: nextIvaInclusa,
          }
        : normalizeNoleggioPricingCore({
            tipo: "noleggio",
            prezzo: b.prezzo !== undefined ? b.prezzo : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info" ? null : cur.prezzo,
            unita: b.unita !== undefined ? b.unita : cur.unita,
            unita_misura: b.unita_misura !== undefined ? b.unita_misura : cur.unita_misura,
            modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : cur.modalita_prezzo,
            chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : cur.chiedi_info,
            iva_inclusa: nextIvaInclusa,
          });
      if (isMarketItem && (!Number.isFinite(pricing.prezzo) || Number(pricing.prezzo) < 0)) {
        res.status(400).json({ detail: "Prezzo non valido." });
        return;
      }
      const nextUnita = pricing.unita;
      const nextCond = isMarketItem
        ? b.condizione !== undefined || b.stato !== undefined
          ? normalizeProductCondizione(b.condizione ?? b.stato, cur.condizione === "nuovo" || cur.tipo === "nuovo" ? "nuovo" : "usato")
          : cur.condizione || (cur.tipo === "nuovo" || cur.stato === "Nuovo" ? "nuovo" : "usato")
        : null;
      const nextStato = isMarketItem
        ? nextCond === "nuovo"
          ? "Nuovo"
          : b.stato !== undefined
            ? b.stato
            : cur.stato
        : cur.stato;

      const catInput = b.categoria !== undefined ? String(b.categoria).trim() : cur.categoria;
      const subInput = b.sottocategoria !== undefined ? String(b.sottocategoria || "").trim() : cur.sottocategoria;
      const slugInput =
        b.categoria_slug !== undefined
          ? b.categoria_slug
          : b.categoria === undefined && b.sottocategoria === undefined
            ? cur.categoria_slug
            : "";
      const catFields = buildResolvedAnnuncioCategoryFields(catInput, subInput, slugInput);
      const nextCatId = catFields.categoria_slug
        ? await resolveProductCategoryIdExpress(catFields.categoria_slug)
        : null;

      const nextQuantita =
        b.quantita !== undefined ? normalizeQuantitaCore(b.quantita, 1) : normalizeQuantitaCore(cur.quantita, 1);
      const nextConsegna =
        b.consegna !== undefined ? normalizeConsegnaCore(b.consegna) : normalizeConsegnaCore(cur.consegna);

      const updated = await neonQuery(
        `UPDATE mercatino SET
           titolo = $1,
           descrizione = $2,
           categoria = $3,
           sottocategoria = $4,
           categoria_id = $5,
           categoria_slug = $6,
           categoria_path = $7,
           zona = $8,
           comune = $9,
           prezzo = $10,
           unita = $11,
           unita_misura = $12,
           modalita_prezzo = $13,
           chiedi_info = $14,
           iva_inclusa = $15,
           stato = $16,
           condizione = $17,
           quantita = $18,
           consegna = $19,
           azienda_telefono = $20,
           contatto_telefono = $21,
           telefono_whatsapp = $22,
           email_contatto = $23,
           attivo = $24,
           disponibile = $25,
           venduto = $26
         WHERE id::text = $27
         RETURNING *`,
        [
          nextTitolo,
          nextDescrizione,
          catFields.categoria || cur.categoria,
          catFields.sottocategoria,
          nextCatId,
          catFields.categoria_slug,
          catFields.categoria_path,
          nextZona,
          nextZona,
          pricing.prezzo,
          nextUnita,
          nextUnita,
          pricing.modalita_prezzo,
          pricing.chiedi_info,
          pricing.iva_inclusa,
          nextStato,
          nextCond,
          nextQuantita,
          nextConsegna,
          nextTel,
          nextTel,
          nextWhatsapp,
          nextEmailContatto,
          nextAttivo,
          nextAttivo,
          b.venduto !== undefined ? Boolean(b.venduto) : Boolean(cur.venduto),
          cur.id,
        ]
      );
      if (mercTextChanged) {
        await invalidateListingTranslationsCache(neonQuery, String(cur.id));
      }
      res.json(mapMercatinoRow(updated.rows[0], false));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile aggiornare l'annuncio.") });
      return;
    }
  }

  const a = db.annunci.find((x) => x.id === rawId);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (a.owner_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (b.titolo !== undefined || b.descrizione !== undefined) {
    const rawNextTitleMem = b.titolo !== undefined ? String(b.titolo).trim() : String(a.titolo || "").trim();
    const rawNextDescMem = b.descrizione !== undefined ? String(b.descrizione).trim() : String(a.descrizione || "").trim();
    const memTr = await translateListingToItalianSilently(rawNextTitleMem, rawNextDescMem);
    a.titolo = memTr.titolo;
    a.descrizione = memTr.descrizione;
    await invalidateListingTranslationsCache(null, String(a.id));
  }
  if (b.categoria !== undefined || b.sottocategoria !== undefined || b.categoria_slug !== undefined) {
    const catFields = buildResolvedAnnuncioCategoryFields(
      b.categoria !== undefined ? b.categoria : a.categoria,
      b.sottocategoria !== undefined ? b.sottocategoria : a.sottocategoria,
      b.categoria_slug !== undefined
        ? b.categoria_slug
        : b.categoria === undefined && b.sottocategoria === undefined
          ? a.categoria_slug
          : ""
    );
    a.categoria = catFields.categoria || a.categoria;
    a.sottocategoria = catFields.sottocategoria;
    a.categoria_slug = catFields.categoria_slug;
    a.categoria_path = catFields.categoria_path;
  }
  if (b.zona !== undefined) a.zona = String(b.zona).trim();
  if (b.iva_inclusa !== undefined) {
    a.iva_inclusa = normalizeIvaInclusaCore(b.iva_inclusa, false);
  }
  if (a.tipo === "noleggio") {
    const pricing = normalizeNoleggioPricingCore({
      tipo: "noleggio",
      prezzo: b.prezzo !== undefined ? b.prezzo : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info" ? null : a.prezzo,
      unita: b.unita !== undefined ? b.unita : a.unita,
      unita_misura: b.unita_misura !== undefined ? b.unita_misura : a.unita_misura,
      modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : a.modalita_prezzo,
      chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : a.chiedi_info,
      iva_inclusa: a.iva_inclusa,
    });
    a.prezzo = pricing.prezzo;
    a.unita = pricing.unita;
    a.unita_misura = pricing.unita;
    a.modalita_prezzo = pricing.modalita_prezzo;
    a.chiedi_info = pricing.chiedi_info;
    a.iva_inclusa = pricing.iva_inclusa;
  } else {
    if (b.prezzo !== undefined) a.prezzo = Number(b.prezzo);
    if (b.condizione !== undefined) a.condizione = normalizeProductCondizione(b.condizione, "usato");
    if (b.stato !== undefined) a.stato = b.stato;
    if (b.quantita !== undefined) a.quantita = normalizeQuantitaCore(b.quantita, 1);
    if (b.consegna !== undefined) a.consegna = normalizeConsegnaCore(b.consegna);
  }
  if (b.telefono !== undefined) {
    a.azienda_telefono = String(b.telefono).trim();
    a.contatto_telefono = String(b.telefono).trim();
  }
  if (b.telefono_whatsapp !== undefined || b.whatsapp !== undefined) {
    a.telefono_whatsapp = String(b.telefono_whatsapp ?? b.whatsapp ?? "").trim();
  }
  if (b.email_contatto !== undefined) {
    a.email_contatto = String(b.email_contatto || "").trim().toLowerCase();
    a.azienda_email = a.email_contatto;
  }
  if (b.attivo !== undefined) a.attivo = Boolean(b.attivo);
  if (b.venduto !== undefined) a.venduto = Boolean(b.venduto);
  res.json(a);
});

apiRouter.delete("/annunci/:annuncio_id", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  const rawId = String(req.params.annuncio_id || "").trim();
  if (isNeonConfigured()) {
    try {
      if (rawId.startsWith("pm-")) {
        const pmNumId = Number(rawId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const { rows: pmRows } = await neonQuery(
          `SELECT pm.id, a.email AS artigiano_email, az.owner_id AS az_owner_id
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT owner_id FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1 LIMIT 1`,
          [pmNumId]
        );
        if (!pmRows[0]) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const userEmail = String(req.user!.email || "").trim().toLowerCase();
        const isOwner =
          req.user!.role === "admin" ||
          String(pmRows[0].az_owner_id || "") === req.user!.id ||
          (userEmail && String(pmRows[0].artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) {
          res.status(403).json({ detail: "Permesso negato" });
          return;
        }
        await neonQuery(`DELETE FROM prodotti_marketplace WHERE id = $1`, [pmNumId]);
        res.json({ ok: true });
        return;
      }

      const schemaMeta = await getNeonSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeExpress(req.user!, schemaMeta);
      const { rows } = await neonQuery(`SELECT id, owner_id, azienda_id FROM mercatino WHERE id::text = $1 LIMIT 1`, [
        rawId,
      ]);
      if (!rows[0]) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      if (!isMercatinoRowOwnedExpress(rows[0], req.user!, scope)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      await neonQuery(`DELETE FROM mercatino WHERE id::text = $1`, [rawId]);
      db.annunci = db.annunci.filter((x) => x.id !== rawId);
      res.json({ ok: true });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile eliminare l'annuncio.") });
      return;
    }
  }

  const a = db.annunci.find((x) => x.id === rawId);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (a.owner_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  for (const f of a.foto) {
    if (db.files.has(f.path)) db.files.get(f.path)!.is_deleted = true;
  }
  db.annunci = db.annunci.filter((x) => x.id !== a.id);
  res.json({ ok: true });
});

async function addPhotosFromUrls(ownerId: string, annId: string, existing: FotoEntry[], rawUrls: string[]) {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const raw of rawUrls || []) {
    const u = String(raw || "").trim();
    if (/^https?:\/\//i.test(u) && !seen.has(u)) {
      seen.add(u);
      urls.push(u);
    }
  }
  const room = 10 - existing.length;
  const uploaded: FotoEntry[] = [];
  const errori: Array<{ url: string; motivo: string }> = [];

  for (const u of urls) {
    if (uploaded.length >= room) {
      errori.push({ url: u, motivo: "limite 10 foto raggiunto" });
      continue;
    }
    try {
      const resp = await fetch(u);
      if (!resp.ok) {
        errori.push({ url: u, motivo: "download non riuscito" });
        continue;
      }
      const ct = (resp.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
      const mime = resolveUploadedImageMime(ct, u) || "image/jpeg";
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length > 5 * 1024 * 1024) {
        errori.push({ url: u, motivo: "immagine troppo grande (max 5 MB)" });
        continue;
      }
      const entry = await storeUploadedFilePersistent(ownerId, `annunci/${annId}`, buf, mime, "foto.jpg", true);
      existing.push(entry);
      uploaded.push(entry);
    } catch {
      errori.push({ url: u, motivo: "download non riuscito" });
    }
  }
  return { uploaded, errori };
}

apiRouter.post("/annunci/:annuncio_id/foto", requireRoles("azienda", "privato", "admin"), upload.array("files", 10), async (req: AuthedRequest, res) => {
  const annuncioId = String(req.params.annuncio_id || "").trim();
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    res.status(400).json({ detail: "Seleziona almeno una foto da caricare" });
    return;
  }
  const normalizedMimes: string[] = [];
  for (const f of files) {
    const resolvedMime = resolveUploadedImageMime(f.mimetype, f.originalname);
    if (!resolvedMime) {
      res.status(400).json({ detail: "Formato non supportato: usa JPG, PNG o WEBP" });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      res.status(400).json({ detail: "Immagine troppo grande (max 5 MB)" });
      return;
    }
    normalizedMimes.push(resolvedMime);
  }

  if (isNeonConfigured()) {
    try {
      if (annuncioId.startsWith("pm-")) {
        const pmNumId = Number(annuncioId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const { rows: pmRows } = await neonQuery(
          `SELECT pm.*, a.nome_ditta, a.email AS artigiano_email, a.citta,
                  az.id AS az_id, az.nome AS az_nome, az.telefono AS az_telefono, az.owner_id AS az_owner_id,
                  COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS az_verified,
                  COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, telefono, owner_id, verified, verificata, is_verified, rating, recensioni_count
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1
           LIMIT 1`,
          [pmNumId]
        );
        const curPm = pmRows[0];
        if (!curPm) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const userEmail = String(req.user!.email || "").trim().toLowerCase();
        const isOwner =
          req.user!.role === "admin" ||
          String(curPm.az_owner_id || "") === req.user!.id ||
          (userEmail && String(curPm.artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) {
          res.status(403).json({ detail: "Permesso negato" });
          return;
        }
        const f = files[0];
        const entry = await storeUploadedFilePersistent(req.user!.id, `annunci/${annuncioId}`, f.buffer, normalizedMimes[0], f.originalname, true);
        const imageUrl = `/api/files/${entry.path}`;
        const upd = await neonQuery(
          `UPDATE prodotti_marketplace SET immagine_url = $1 WHERE id = $2 RETURNING *`,
          [imageUrl, pmNumId]
        );
        res.json(
          mapProdottoMarketplaceRow({
            ...upd.rows[0],
            nome_ditta: curPm.nome_ditta,
            azienda_email: curPm.artigiano_email,
            citta: curPm.citta,
            azienda_id: curPm.azienda_id || curPm.az_id,
            azienda_nome: curPm.az_nome,
            azienda_telefono: curPm.az_telefono,
            azienda_verified: curPm.az_verified,
            rating: curPm.rating,
            recensioni: curPm.recensioni,
          })
        );
        return;
      }

      const schemaMeta = await getNeonSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeExpress(req.user!, schemaMeta);
      const { rows } = await neonQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      if (!isMercatinoRowOwnedExpress(cur, req.user!, scope)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as FotoEntry[];
      if (curFoto.length + files.length > 10) {
        res.status(400).json({ detail: "Massimo 10 foto per annuncio" });
        return;
      }
      const nextFoto = [...curFoto];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        nextFoto.push(await storeUploadedFilePersistent(req.user!.id, `annunci/${annuncioId}`, f.buffer, normalizedMimes[i], f.originalname, true));
      }
      const nextImmagineUrl = String(cur.immagine_url || "").trim() || (nextFoto[0]?.path ? String(nextFoto[0].path) : null);
      const updated = await neonQuery(
        `UPDATE mercatino SET foto = $1::jsonb, immagine_url = $2 WHERE id::text = $3 RETURNING *`,
        [JSON.stringify(nextFoto), nextImmagineUrl, annuncioId]
      );
      const memItem = db.annunci.find((x) => x.id === annuncioId);
      if (memItem) {
        memItem.foto = nextFoto;
        memItem.immagine_url = nextImmagineUrl || undefined;
      }
      res.json(mapMercatinoRow(updated.rows[0], false));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il caricamento delle foto.") });
      return;
    }
  }

  const a = db.annunci.find((x) => x.id === annuncioId);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (a.owner_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (a.foto.length + files.length > 10) {
    res.status(400).json({ detail: "Massimo 10 foto per annuncio" });
    return;
  }
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    a.foto.push(storeUploadedFile(req.user!.id, `annunci/${a.id}`, f.buffer, normalizedMimes[i], f.originalname));
  }
  res.json(a);
});

apiRouter.post("/annunci/:annuncio_id/foto-url", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  const annuncioId = String(req.params.annuncio_id || "").trim();
  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeExpress(req.user!, schemaMeta);
      const { rows } = await neonQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      if (!isMercatinoRowOwnedExpress(cur, req.user!, scope)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const nextFoto = [...(normalizeJsonb(cur.foto, [], "foto") as FotoEntry[])];
      const { uploaded, errori } = await addPhotosFromUrls(req.user!.id, annuncioId, nextFoto, req.body?.urls || []);
      const nextImmagineUrl = String(cur.immagine_url || "").trim() || (nextFoto[0]?.path ? String(nextFoto[0].path) : null);
      const updated = await neonQuery(
        `UPDATE mercatino SET foto = $1::jsonb, immagine_url = $2 WHERE id::text = $3 RETURNING *`,
        [JSON.stringify(nextFoto), nextImmagineUrl, annuncioId]
      );
      const memItem = db.annunci.find((x) => x.id === annuncioId);
      if (memItem) {
        memItem.foto = nextFoto;
        memItem.immagine_url = nextImmagineUrl || undefined;
      }
      res.json({ ...mapMercatinoRow(updated.rows[0], false), aggiunte: uploaded.length, errori });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiunta delle foto da URL.") });
      return;
    }
  }

  const a = db.annunci.find((x) => x.id === annuncioId);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (a.owner_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  const { uploaded, errori } = await addPhotosFromUrls(req.user!.id, a.id, a.foto, req.body?.urls || []);
  res.json({ ...a, aggiunte: uploaded.length, errori });
});

apiRouter.delete("/annunci/:annuncio_id/foto/:foto_id", requireRoles("azienda", "privato", "admin"), async (req: AuthedRequest, res) => {
  const annuncioId = String(req.params.annuncio_id || "").trim();
  const fotoId = String(req.params.foto_id || "").trim();

  if (isNeonConfigured()) {
    try {
      if (annuncioId.startsWith("pm-")) {
        const pmNumId = Number(annuncioId.slice(3));
        if (!Number.isInteger(pmNumId) || pmNumId <= 0) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const { rows: pmRows } = await neonQuery(
          `SELECT pm.*, a.nome_ditta, a.email AS artigiano_email, a.citta,
                  az.id AS az_id, az.nome AS az_nome, az.telefono AS az_telefono, az.owner_id AS az_owner_id,
                  COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS az_verified,
                  COALESCE(az.rating, 0) AS rating, COALESCE(az.recensioni_count, 0) AS recensioni
           FROM prodotti_marketplace pm
           LEFT JOIN artigiani a ON a.id = pm.artigiano_id
           LEFT JOIN LATERAL (
             SELECT id, nome, telefono, owner_id, verified, verificata, is_verified, rating, recensioni_count
             FROM aziende
             WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
             ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, id DESC
             LIMIT 1
           ) az ON TRUE
           WHERE pm.id = $1
           LIMIT 1`,
          [pmNumId]
        );
        const curPm = pmRows[0];
        if (!curPm) {
          res.status(404).json({ detail: "Prodotto non trovato" });
          return;
        }
        const userEmail = String(req.user!.email || "").trim().toLowerCase();
        const isOwner =
          req.user!.role === "admin" ||
          String(curPm.az_owner_id || "") === req.user!.id ||
          (userEmail && String(curPm.artigiano_email || "").trim().toLowerCase() === userEmail);
        if (!isOwner) {
          res.status(403).json({ detail: "Permesso negato" });
          return;
        }
        const imgUrl = String(curPm.immagine_url || "").trim();
        if (imgUrl.startsWith("/api/files/")) {
          await markFileDeletedPersistent(imgUrl.slice("/api/files/".length));
        }
        const upd = await neonQuery(
          `UPDATE prodotti_marketplace SET immagine_url = NULL WHERE id = $1 RETURNING *`,
          [pmNumId]
        );
        res.json(
          mapProdottoMarketplaceRow({
            ...upd.rows[0],
            nome_ditta: curPm.nome_ditta,
            azienda_email: curPm.artigiano_email,
            citta: curPm.citta,
            azienda_id: curPm.azienda_id || curPm.az_id,
            azienda_nome: curPm.az_nome,
            azienda_telefono: curPm.az_telefono,
            azienda_verified: curPm.az_verified,
            rating: curPm.rating,
            recensioni: curPm.recensioni,
          })
        );
        return;
      }

      const schemaMeta = await getNeonSchemaMeta();
      const scope = await resolveOwnedMercatinoScopeExpress(req.user!, schemaMeta);
      const { rows } = await neonQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      const cur = rows[0];
      if (!cur) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      if (!isMercatinoRowOwnedExpress(cur, req.user!, scope)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const curFoto = normalizeJsonb(cur.foto, [], "foto") as FotoEntry[];
      const f = curFoto.find((x) => x.id === fotoId);
      if (!f) {
        res.status(404).json({ detail: "Foto non trovata" });
        return;
      }
      await markFileDeletedPersistent(f.path);
      const nextFoto = curFoto.filter((x) => x.id !== fotoId);
      const curImg = String(cur.immagine_url || "").trim();
      const nextImmagineUrl =
        !curImg || curImg === f.path || curImg === `/api/files/${f.path}`
          ? nextFoto[0]?.path
            ? String(nextFoto[0].path)
            : null
          : curImg;
      const updated = await neonQuery(
        `UPDATE mercatino SET foto = $1::jsonb, immagine_url = $2 WHERE id::text = $3 RETURNING *`,
        [JSON.stringify(nextFoto), nextImmagineUrl, annuncioId]
      );
      const memItem = db.annunci.find((x) => x.id === annuncioId);
      if (memItem) {
        memItem.foto = nextFoto;
        memItem.immagine_url = nextImmagineUrl || undefined;
      }
      res.json(mapMercatinoRow(updated.rows[0], false));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la rimozione della foto.") });
      return;
    }
  }

  const a = db.annunci.find((x) => x.id === annuncioId);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (a.owner_id !== req.user!.id && req.user!.role !== "admin") {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  const f = a.foto.find((x) => x.id === fotoId);
  if (!f) {
    res.status(404).json({ detail: "Foto non trovata" });
    return;
  }
  if (db.files.has(f.path)) db.files.get(f.path)!.is_deleted = true;
  a.foto = a.foto.filter((x) => x.id !== fotoId);
  res.json(a);
});

// ---------- PRENOTAZIONI NOLEGGIO ----------

function calcolaTotale(prezzo: number | null | undefined, unita: string, giorni: number): number {
  const p = Number(prezzo);
  if (!Number.isFinite(p) || p <= 0) return 0;
  if (unita === "ora") return Math.round(p * giorni * 8 * 100) / 100;
  if (unita === "settimana") return Math.round(p * Math.ceil(giorni / 7) * 100) / 100;
  if (unita === "mese") return Math.round(p * Math.ceil(giorni / 30) * 100) / 100;
  return Math.round(p * giorni * 100) / 100;
}

function calcolaCaparra(totale: number): number {
  return Math.round(Math.max(10, totale * 0.2) * 100) / 100;
}

apiRouter.get("/annunci/:annuncio_id/disponibilita", async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT dal, al, stato
         FROM prenotazioni
         WHERE annuncio_id::text = $1
           AND stato IN ('richiesta', 'confermata')
           AND al >= $2
         ORDER BY dal ASC`,
        [req.params.annuncio_id, today]
      );
      res.json(rows.map((p) => ({ dal: String(p.dal), al: String(p.al), stato: String(p.stato) })));
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  const a = db.annunci.find((x) => x.id === req.params.annuncio_id);
  if (!a) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  const docs = db.prenotazioni
    .filter((p) => p.annuncio_id === a.id && (p.stato === "richiesta" || p.stato === "confermata") && p.al >= today)
    .map((p) => ({ dal: p.dal, al: p.al, stato: p.stato }));
  res.json(docs);
});

apiRouter.get("/annunci/:annuncio_id/recensioni", (req, res) => {
  const docs = db.recensioni_noleggio
    .filter((r) => r.annuncio_id === req.params.annuncio_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ client_id, ...rest }) => rest);
  res.json(docs);
});

apiRouter.post("/annunci/:annuncio_id/prenotazioni", requireRoles("privato"), async (req: AuthedRequest, res) => {
  const dal = String(req.body?.dal || "").trim();
  const al = String(req.body?.al || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dal) || !/^\d{4}-\d{2}-\d{2}$/.test(al)) {
    res.status(400).json({ detail: "Data non valida (formato AAAA-MM-GG)" });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (dal < today) {
    res.status(400).json({ detail: "La data di inizio non può essere nel passato" });
    return;
  }
  if (al < dal) {
    res.status(400).json({ detail: "La data di fine deve essere successiva all'inizio" });
    return;
  }
  const giorni = Math.round((new Date(al).getTime() - new Date(dal).getTime()) / (1000 * 60 * 60 * 24)) + 1;
  if (giorni > 180) {
    res.status(400).json({ detail: "Massimo 180 giorni per prenotazione" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT * FROM mercatino WHERE id::text = $1 AND COALESCE(attivo, TRUE) = TRUE LIMIT 1`,
        [req.params.annuncio_id]
      );
      const annRow = rows[0];
      if (!annRow) {
        res.status(404).json({ detail: "Annuncio non trovato" });
        return;
      }
      const ann = mapMercatinoRow(annRow, false)!;
      if (ann.tipo !== "noleggio") {
        res.status(400).json({ detail: "Le prenotazioni sono disponibili solo per il noleggio" });
        return;
      }
      const overlapRes = await neonQuery(
        `SELECT 1 FROM prenotazioni
         WHERE annuncio_id::text = $1
           AND stato IN ('richiesta', 'confermata')
           AND dal <= $2 AND al >= $3
         LIMIT 1`,
        [ann.id, al, dal]
      );
      if (overlapRes.rows.length > 0) {
        res.status(409).json({ detail: "Il mezzo non è disponibile in queste date: scegli un altro periodo" });
        return;
      }
      const numericAnnPrice = Number(ann.prezzo) || 0;
      const totale = calcolaTotale(numericAnnPrice, ann.unita || "giorno", giorni);
      const doc = {
        id: newUuidOrHex(),
        annuncio_id: ann.id,
        annuncio_titolo: ann.titolo,
        azienda_id: ann.azienda_id || "",
        azienda_nome: ann.azienda_nome || "",
        owner_id: String(annRow.owner_id || ""),
        client_id: req.user!.id,
        client_name: req.user!.name,
        dal,
        al,
        giorni,
        prezzo: numericAnnPrice,
        unita: ann.unita || "giorno",
        totale,
        nota: String(req.body?.nota || "").trim(),
        stato: "richiesta" as const,
        created_at: nowIso(),
      };
      await neonQuery(
        `INSERT INTO prenotazioni (
           id, annuncio_id, annuncio_titolo, azienda_id, azienda_nome, owner_id,
           client_id, client_name, dal, al, giorni, prezzo, unita, totale, nota, stato, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12, $13, $14, $15, 'richiesta', $16::timestamptz
         )`,
        [
          doc.id,
          doc.annuncio_id,
          doc.annuncio_titolo,
          doc.azienda_id,
          doc.azienda_nome,
          doc.owner_id,
          doc.client_id,
          doc.client_name,
          doc.dal,
          doc.al,
          doc.giorni,
          doc.prezzo,
          doc.unita,
          doc.totale,
          doc.nota,
          doc.created_at,
        ]
      );
      await notifyPersistent(
        doc.owner_id,
        "Nuova richiesta di noleggio",
        `${req.user!.name} chiede «${ann.titolo}» dal ${dal} al ${al} (${giorni} gg).`,
        "/dashboard"
      );
      const { owner_id: _drop, ...out } = doc;
      res.json(out);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la creazione della prenotazione.") });
      return;
    }
  }

  const ann = db.annunci.find((x) => x.id === req.params.annuncio_id && x.attivo);
  if (!ann) {
    res.status(404).json({ detail: "Annuncio non trovato" });
    return;
  }
  if (ann.tipo !== "noleggio") {
    res.status(400).json({ detail: "Le prenotazioni sono disponibili solo per il noleggio" });
    return;
  }
  const overlap = db.prenotazioni.some(
    (p) =>
      p.annuncio_id === ann.id &&
      (p.stato === "richiesta" || p.stato === "confermata") &&
      p.dal <= al &&
      p.al >= dal
  );
  if (overlap) {
    res.status(409).json({ detail: "Il mezzo non è disponibile in queste date: scegli un altro periodo" });
    return;
  }
  const doc = {
    id: newId(),
    annuncio_id: ann.id,
    annuncio_titolo: ann.titolo,
    azienda_id: ann.azienda_id,
    azienda_nome: ann.azienda_nome,
    owner_id: ann.owner_id,
    client_id: req.user!.id,
    client_name: req.user!.name,
    dal,
    al,
    giorni,
    prezzo: Number(ann.prezzo) || 0,
    unita: ann.unita || "giorno",
    totale: calcolaTotale(ann.prezzo, ann.unita || "giorno", giorni),
    nota: String(req.body?.nota || "").trim(),
    stato: "richiesta" as const,
    created_at: nowIso(),
  };
  db.prenotazioni.push(doc);
  notify(ann.owner_id, "Nuova richiesta di noleggio", `${req.user!.name} chiede «${ann.titolo}» dal ${dal} al ${al} (${giorni} gg).`, "/dashboard");
  const { owner_id, ...out } = doc;
  res.json(out);
});

apiRouter.get("/prenotazioni/mine", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT * FROM prenotazioni WHERE client_id::text = $1 ORDER BY dal ASC LIMIT 200`,
        [req.user!.id]
      );
      res.json(rows.map((r) => mapPrenotazioneRow(r, true)));
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  const docs = db.prenotazioni
    .filter((p) => p.client_id === req.user!.id)
    .sort((a, b) => a.dal.localeCompare(b.dal))
    .map(({ owner_id, ...rest }) => rest);
  res.json(docs);
});

apiRouter.get("/prenotazioni/azienda", async (req: AuthedRequest, res) => {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json([]);
    return;
  }
  const u = cleanUser(rawUser);
  if (u.role !== "azienda") {
    res.json([]);
    return;
  }
  if (isNeonConfigured()) {
    try {
      const resolved = await resolveAziendaForUserExpress(u);
      const azId = String(resolved.mapped?.id || "");
      const { rows } = await neonQuery(
        `SELECT * FROM prenotazioni
         WHERE owner_id::text = $1 OR ($2 <> '' AND azienda_id::text = $2)
         ORDER BY dal ASC
         LIMIT 200`,
        [u.id, azId]
      );
      res.json(rows.map((r) => mapPrenotazioneRow(r, true)));
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  const resolvedMem = await resolveAziendaForUserExpress(u);
  const azId = String(resolvedMem.mapped?.id || "");
  const docs = db.prenotazioni
    .filter((p) => p.owner_id === u.id || (azId && p.azienda_id === azId))
    .sort((a, b) => a.dal.localeCompare(b.dal))
    .map(({ owner_id, ...rest }) => rest);
  res.json(docs);
});

apiRouter.post("/prenotazioni/:id/stato", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  const stato = req.body?.stato;
  if (stato !== "confermata" && stato !== "rifiutata") {
    res.status(400).json({ detail: "Stato non valido" });
    return;
  }
  if (isNeonConfigured()) {
    try {
      const resolved = await resolveAziendaForUserExpress(req.user!);
      const azId = String(resolved.mapped?.id || "");
      const { rows } = await neonQuery(`SELECT * FROM prenotazioni WHERE id::text = $1 LIMIT 1`, [req.params.id]);
      const p = rows[0];
      if (!p) {
        res.status(404).json({ detail: "Prenotazione non trovata" });
        return;
      }
      if (String(p.owner_id || "") !== req.user!.id && (!azId || String(p.azienda_id || "") !== azId)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      if (p.stato !== "richiesta") {
        res.status(400).json({ detail: "La prenotazione è già stata gestita" });
        return;
      }
      const updatedAt = nowIso();
      const caparraImporto = stato === "confermata" ? calcolaCaparra(Number(p.totale || 0)) : p.caparra_importo;
      const caparraStato = stato === "confermata" ? "da_pagare" : p.caparra_stato;
      const upd = await neonQuery(
        `UPDATE prenotazioni SET
           stato = $1,
           updated_at = $2::timestamptz,
           caparra_importo = $3,
           caparra_stato = $4
         WHERE id::text = $5
         RETURNING *`,
        [stato, updatedAt, caparraImporto, caparraStato, p.id]
      );
      const label = stato === "confermata" ? "confermato" : "rifiutato";
      await notifyPersistent(
        String(p.client_id),
        `Noleggio ${label}`,
        `${p.azienda_nome} ha ${label} il noleggio di «${p.annuncio_titolo}» dal ${p.dal} al ${p.al}.`,
        "/area-privato"
      );
      res.json(mapPrenotazioneRow(upd.rows[0], true));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento della prenotazione.") });
      return;
    }
  }

  const p = db.prenotazioni.find((x) => x.id === req.params.id);
  if (!p) {
    res.status(404).json({ detail: "Prenotazione non trovata" });
    return;
  }
  if (p.owner_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (p.stato !== "richiesta") {
    res.status(400).json({ detail: "La prenotazione è già stata gestita" });
    return;
  }
  p.stato = stato;
  p.updated_at = nowIso();
  if (stato === "confermata") {
    p.caparra_importo = calcolaCaparra(p.totale);
    p.caparra_stato = "da_pagare";
  }
  const label = stato === "confermata" ? "confermato" : "rifiutato";
  notify(p.client_id, `Noleggio ${label}`, `${p.azienda_nome} ha ${label} il noleggio di «${p.annuncio_titolo}» dal ${p.dal} al ${p.al}.`, "/area-privato");
  const { owner_id, ...out } = p;
  res.json(out);
});

apiRouter.post("/prenotazioni/:id/annulla", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(`SELECT * FROM prenotazioni WHERE id::text = $1 LIMIT 1`, [req.params.id]);
      const p = rows[0];
      if (!p) {
        res.status(404).json({ detail: "Prenotazione non trovata" });
        return;
      }
      if (String(p.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      if (p.stato !== "richiesta" && p.stato !== "confermata") {
        res.status(400).json({ detail: "Prenotazione già chiusa" });
        return;
      }
      if (p.caparra_stato === "pagata") {
        res.status(400).json({ detail: "Caparra già pagata: per annullare contatta direttamente l'azienda" });
        return;
      }
      const upd = await neonQuery(
        `UPDATE prenotazioni SET stato = 'annullata', updated_at = NOW() WHERE id::text = $1 RETURNING *`,
        [p.id]
      );
      await notifyPersistent(
        String(p.owner_id || ""),
        "Noleggio annullato",
        `${req.user!.name} ha annullato la richiesta per «${p.annuncio_titolo}».`,
        "/dashboard"
      );
      res.json(mapPrenotazioneRow(upd.rows[0], true));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'annullamento della prenotazione.") });
      return;
    }
  }

  const p = db.prenotazioni.find((x) => x.id === req.params.id);
  if (!p) {
    res.status(404).json({ detail: "Prenotazione non trovata" });
    return;
  }
  if (p.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (p.stato !== "richiesta" && p.stato !== "confermata") {
    res.status(400).json({ detail: "Prenotazione già chiusa" });
    return;
  }
  if (p.caparra_stato === "pagata") {
    res.status(400).json({ detail: "Caparra già pagata: per annullare contatta direttamente l'azienda" });
    return;
  }
  p.stato = "annullata";
  p.updated_at = nowIso();
  notify(p.owner_id, "Noleggio annullato", `${req.user!.name} ha annullato la richiesta per «${p.annuncio_titolo}».`, "/dashboard");
  const { owner_id, ...out } = p;
  res.json(out);
});

apiRouter.post("/prenotazioni/:id/annulla-azienda", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const resolved = await resolveAziendaForUserExpress(req.user!);
      const azId = String(resolved.mapped?.id || "");
      const { rows } = await neonQuery(`SELECT * FROM prenotazioni WHERE id::text = $1 LIMIT 1`, [req.params.id]);
      const p = rows[0];
      if (!p) {
        res.status(404).json({ detail: "Prenotazione non trovata" });
        return;
      }
      if (String(p.owner_id || "") !== req.user!.id && (!azId || String(p.azienda_id || "") !== azId)) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      const motivo = String(req.body?.motivo || "").trim();
      const nextCapStato = p.caparra_stato === "pagata" ? "rimborsata" : p.caparra_stato;
      const upd = await neonQuery(
        `UPDATE prenotazioni SET
           stato = 'annullata',
           annullata_da = 'azienda',
           motivo_annullamento = $1,
           caparra_stato = $2,
           caparra_refunded_at = CASE WHEN $2 = 'rimborsata' THEN NOW() ELSE caparra_refunded_at END,
           updated_at = NOW()
         WHERE id::text = $3
         RETURNING *`,
        [motivo, nextCapStato, p.id]
      );
      await notifyPersistent(
        String(p.client_id),
        "Noleggio annullato dall'azienda",
        `${p.azienda_nome} ha annullato il noleggio di «${p.annuncio_titolo}».`,
        "/area-privato"
      );
      res.json(mapPrenotazioneRow(upd.rows[0], true));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'annullamento.") });
      return;
    }
  }

  const p = db.prenotazioni.find((x) => x.id === req.params.id);
  if (!p) {
    res.status(404).json({ detail: "Prenotazione non trovata" });
    return;
  }
  if (p.owner_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  p.stato = "annullata";
  p.annullata_da = "azienda";
  p.motivo_annullamento = String(req.body?.motivo || "").trim();
  p.updated_at = nowIso();
  if (p.caparra_stato === "pagata") {
    p.caparra_stato = "rimborsata";
    p.caparra_refunded_at = nowIso();
  }
  notify(p.client_id, "Noleggio annullato dall'azienda", `${p.azienda_nome} ha annullato il noleggio di «${p.annuncio_titolo}».`, "/area-privato");
  const { owner_id, ...out } = p;
  res.json(out);
});

apiRouter.post("/prenotazioni/:id/caparra/checkout", requireRoles("privato"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(`SELECT * FROM prenotazioni WHERE id::text = $1 LIMIT 1`, [req.params.id]);
      const p = rows[0];
      if (!p) {
        res.status(404).json({ detail: "Prenotazione non trovata" });
        return;
      }
      if (String(p.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      if (p.stato !== "confermata") {
        res.status(400).json({ detail: "La caparra si paga solo dopo la conferma dell'azienda" });
        return;
      }
      if (p.caparra_stato === "pagata") {
        res.status(400).json({ detail: "Caparra già pagata" });
        return;
      }
      const importo = Number(p.caparra_importo || calcolaCaparra(Number(p.totale || 0)));
      const sessionId = `sim_cap_${newId()}`;
      const originUrl = String(req.body?.origin_url || "").replace(/\/$/, "");
      await neonQuery(
        `UPDATE prenotazioni SET caparra_importo = $1, caparra_stato = 'pagata', caparra_paid_at = NOW(), updated_at = NOW() WHERE id::text = $2`,
        [importo, p.id]
      );
      await notifyPersistent(
        String(p.owner_id || ""),
        "Caparra pagata",
        `${p.client_name} ha pagato la caparra per «${p.annuncio_titolo}».`,
        "/dashboard"
      );
      res.json({
        checkout_url: `${originUrl}/payment/success?session_id=${sessionId}&tipo=caparra`,
        session_id: sessionId,
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il pagamento caparra.") });
      return;
    }
  }
  // TODO: Replace simulated deposit checkout with real payment provider integration in production
  const p = db.prenotazioni.find((x) => x.id === req.params.id);
  if (!p) {
    res.status(404).json({ detail: "Prenotazione non trovata" });
    return;
  }
  if (p.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (p.stato !== "confermata") {
    res.status(400).json({ detail: "La caparra si paga solo dopo la conferma dell'azienda" });
    return;
  }
  if (p.caparra_stato === "pagata") {
    res.status(400).json({ detail: "Caparra già pagata" });
    return;
  }
  const importo = p.caparra_importo || calcolaCaparra(p.totale);
  const sessionId = `sim_cap_${newId()}`;
  const originUrl = String(req.body?.origin_url || "").replace(/\/$/, "");
  db.payment_transactions.push({
    session_id: sessionId,
    user_id: req.user!.id,
    kind: "caparra",
    prenotazione_id: p.id,
    amount: Math.round(importo * 100),
    currency: "eur",
    status: "completed",
    payment_status: "paid",
    created_at: nowIso(),
    updated_at: nowIso(),
  });
  p.caparra_stato = "pagata";
  p.caparra_paid_at = nowIso();
  notify(p.owner_id, "Caparra pagata", `${p.client_name} ha pagato la caparra per «${p.annuncio_titolo}».`, "/dashboard");
  res.json({
    checkout_url: `${originUrl}/payment/success?session_id=${sessionId}&tipo=caparra`,
    session_id: sessionId,
  });
});

apiRouter.post("/prenotazioni/:id/recensione", requireRoles("privato"), async (req: AuthedRequest, res) => {
  const voto_mezzo = Math.max(1, Math.min(5, Number(req.body?.voto_mezzo || 5)));
  const voto_azienda = Math.max(1, Math.min(5, Number(req.body?.voto_azienda || 5)));
  const commento = String(req.body?.commento || "").trim();
  if (commento.length < 5) {
    res.status(400).json({ detail: "Scrivi un commento di almeno 5 caratteri" });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(`SELECT * FROM prenotazioni WHERE id::text = $1 LIMIT 1`, [req.params.id]);
      const p = rows[0];
      if (!p) {
        res.status(404).json({ detail: "Prenotazione non trovata" });
        return;
      }
      if (String(p.client_id || "") !== req.user!.id) {
        res.status(403).json({ detail: "Permesso negato" });
        return;
      }
      if (p.stato !== "confermata") {
        res.status(400).json({ detail: "Puoi recensire solo un noleggio confermato" });
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      if (String(p.al || "") >= today) {
        res.status(400).json({ detail: "Potrai recensire il noleggio dopo la fine del periodo" });
        return;
      }
      if (p.recensione) {
        res.status(400).json({ detail: "Hai già recensito questo noleggio" });
        return;
      }
      const rec = {
        id: newUuidOrHex(),
        prenotazione_id: String(p.id),
        annuncio_id: String(p.annuncio_id),
        annuncio_titolo: String(p.annuncio_titolo || ""),
        azienda_id: String(p.azienda_id || ""),
        client_id: req.user!.id,
        client_name: req.user!.name,
        voto_mezzo,
        voto_azienda,
        commento,
        created_at: nowIso(),
      };
      await neonQuery(
        `UPDATE prenotazioni SET recensione = $1::jsonb, updated_at = NOW() WHERE id::text = $2`,
        [JSON.stringify({ voto_mezzo, voto_azienda, commento }), p.id]
      );
      await notifyPersistent(
        String(p.owner_id || ""),
        "Nuova recensione sul noleggio",
        `${req.user!.name} ha valutato «${p.annuncio_titolo}».`,
        "/dashboard"
      );
      res.json(rec);
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio della recensione.") });
      return;
    }
  }

  const p = db.prenotazioni.find((x) => x.id === req.params.id);
  if (!p) {
    res.status(404).json({ detail: "Prenotazione non trovata" });
    return;
  }
  if (p.client_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  if (p.stato !== "confermata") {
    res.status(400).json({ detail: "Puoi recensire solo un noleggio confermato" });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (p.al >= today) {
    res.status(400).json({ detail: "Potrai recensire il noleggio dopo la fine del periodo" });
    return;
  }
  if (db.recensioni_noleggio.some((r) => r.prenotazione_id === p.id)) {
    res.status(400).json({ detail: "Hai già recensito questo noleggio" });
    return;
  }
  const rec = {
    id: newId(),
    prenotazione_id: p.id,
    annuncio_id: p.annuncio_id,
    annuncio_titolo: p.annuncio_titolo,
    azienda_id: p.azienda_id,
    client_id: req.user!.id,
    client_name: req.user!.name,
    voto_mezzo,
    voto_azienda,
    commento,
    created_at: nowIso(),
  };
  db.recensioni_noleggio.unshift(rec);
  p.recensione = { voto_mezzo, voto_azienda, commento };

  const annRevs = db.recensioni_noleggio.filter((r) => r.annuncio_id === p.annuncio_id);
  const ann = db.annunci.find((a) => a.id === p.annuncio_id);
  if (ann && annRevs.length) {
    ann.rating = Math.round((annRevs.reduce((s, r) => s + r.voto_mezzo, 0) / annRevs.length) * 10) / 10;
    ann.recensioni = annRevs.length;
  }
  recomputeAziendaRating(p.azienda_id);
  notify(p.owner_id, "Nuova recensione sul noleggio", `${req.user!.name} ha valutato «${p.annuncio_titolo}».`, "/dashboard");
  res.json(rec);
});

// ---------- OFFERTE DI LAVORO & INTERVENTI ----------

apiRouter.get("/offerte-lavoro/meta", (_req, res) => {
  res.json({ tipi_contratto: [...TIPI_CONTRATTO] });
});

apiRouter.get("/offerte-lavoro/mine", requireRoles("azienda"), (req: AuthedRequest, res) => {
  res.json(
    db.offerte_lavoro
      .filter((o) => o.owner_id === req.user!.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  );
});

apiRouter.post("/offerte-lavoro", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  const resolved = await resolveAziendaForUserExpress(req.user!);
  const az = resolved.mapped;
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  if (az.suspended) {
    res.status(403).json({ detail: "Profilo azienda sospeso o non attivo" });
    return;
  }
  const b = req.body || {};
  if (!(TIPI_CONTRATTO as readonly string[]).includes(b.tipo_contratto)) {
    res.status(400).json({ detail: "Tipo di contratto non valido" });
    return;
  }
  const doc = {
    id: newId(),
    titolo: String(b.titolo || "").trim(),
    descrizione: String(b.descrizione || "").trim(),
    zona: String(b.zona || "").trim(),
    tipo_contratto: String(b.tipo_contratto),
    retribuzione: b.retribuzione || null,
    contatto_email: b.contatto_email || null,
    contatto_telefono: b.contatto_telefono || null,
    in_evidenza: Boolean(b.in_evidenza),
    attivo: b.attivo !== false,
    azienda_id: az.id,
    azienda_nome: az.nome,
    azienda_verified: az.verified,
    owner_id: req.user!.id,
    created_at: nowIso(),
  };
  db.offerte_lavoro.unshift(doc);
  const { owner_id, ...out } = doc;
  res.json(out);
});

apiRouter.put("/offerte-lavoro/:id", requireRoles("azienda"), (req: AuthedRequest, res) => {
  const o = db.offerte_lavoro.find((x) => x.id === req.params.id);
  if (!o) {
    res.status(404).json({ detail: "Offerta non trovata" });
    return;
  }
  if (o.owner_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  const b = req.body || {};
  if (b.titolo !== undefined) o.titolo = String(b.titolo).trim();
  if (b.descrizione !== undefined) o.descrizione = String(b.descrizione).trim();
  if (b.zona !== undefined) o.zona = String(b.zona).trim();
  if (b.tipo_contratto !== undefined) o.tipo_contratto = String(b.tipo_contratto);
  if (b.retribuzione !== undefined) o.retribuzione = b.retribuzione;
  if (b.contatto_email !== undefined) o.contatto_email = b.contatto_email;
  if (b.contatto_telefono !== undefined) o.contatto_telefono = b.contatto_telefono;
  if (b.attivo !== undefined) o.attivo = Boolean(b.attivo);
  o.updated_at = nowIso();
  const { owner_id, ...out } = o;
  res.json(out);
});

apiRouter.delete("/offerte-lavoro/:id", requireRoles("azienda"), (req: AuthedRequest, res) => {
  const o = db.offerte_lavoro.find((x) => x.id === req.params.id);
  if (!o) {
    res.status(404).json({ detail: "Offerta non trovata" });
    return;
  }
  if (o.owner_id !== req.user!.id) {
    res.status(403).json({ detail: "Permesso negato" });
    return;
  }
  db.offerte_lavoro = db.offerte_lavoro.filter((x) => x.id !== o.id);
  res.json({ ok: true });
});

async function listInterventiMineHandler(req: AuthedRequest, res: express.Response) {
  const rawUser = getUserFromRequest(req);
  if (!rawUser) {
    res.json([]);
    return;
  }
  const u = cleanUser(rawUser);
  if (u.role !== "azienda") {
    res.json([]);
    return;
  }
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT * FROM interventi WHERE user_id::text = $1 ORDER BY created_at DESC LIMIT 200`,
        [u.id]
      );
      res.json(rows.map((r) => mapInterventoRow(r)).filter(Boolean));
      return;
    } catch {
      res.json([]);
      return;
    }
  }
  res.json(db.interventi.filter((i) => i.user_id === u.id));
}

apiRouter.get("/interventi", listInterventiMineHandler);
apiRouter.get("/interventi/mine", listInterventiMineHandler);

apiRouter.post("/interventi", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  const realRaw = await ensureRealAziendaRowForUserExpress(req.user!);
  const az = realRaw ? (isNeonConfigured() ? mapAziendaRow(realRaw, false) : cleanAzienda(realRaw as any)) : null;
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato" });
    return;
  }
  if (az.suspended) {
    res.status(403).json({ detail: "Profilo azienda sospeso o non attivo" });
    return;
  }
  const titolo = String(req.body?.titolo || "").trim();
  if (!titolo) {
    res.status(400).json({ detail: "Il titolo è obbligatorio" });
    return;
  }
  const statoRaw = req.body?.stato;
  const stato = ["pianificato", "in_corso", "completato"].includes(statoRaw) ? statoRaw : "pianificato";
  const importoVal = req.body?.importo != null && req.body?.importo !== "" ? Number(req.body.importo) : null;
  const doc = {
    id: isNeonConfigured() ? newUuidOrHex() : newId(),
    user_id: req.user!.id,
    titolo,
    cliente: String(req.body?.cliente || "").trim() || null,
    indirizzo: String(req.body?.indirizzo || "").trim() || null,
    data: String(req.body?.data || "").trim() || null,
    importo: importoVal !== null && Number.isFinite(importoVal) ? importoVal : null,
    note: String(req.body?.note || "").trim() || null,
    stato,
    created_at: nowIso(),
  };
  if (isNeonConfigured()) {
    try {
      const inserted = await neonQuery(
        `INSERT INTO interventi (id, user_id, titolo, cliente, indirizzo, data, importo, note, stato, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz)
         RETURNING *`,
        [doc.id, doc.user_id, doc.titolo, doc.cliente, doc.indirizzo, doc.data, doc.importo, doc.note, doc.stato, doc.created_at]
      );
      res.json(mapInterventoRow(inserted.rows[0]));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio dell'intervento.") });
      return;
    }
  }
  db.interventi.unshift(doc);
  res.json(doc);
});

async function updateInterventoStatoHandler(req: AuthedRequest, res: express.Response) {
  const stato = req.body?.stato;
  if (!["pianificato", "in_corso", "completato"].includes(stato)) {
    res.status(400).json({ detail: "Stato non valido" });
    return;
  }
  if (isNeonConfigured()) {
    try {
      const upd = await neonQuery(
        `UPDATE interventi SET stato = $1 WHERE id::text = $2 AND user_id::text = $3 RETURNING id, stato`,
        [stato, req.params.id, req.user!.id]
      );
      if (!upd.rows[0]) {
        res.status(404).json({ detail: "Intervento non trovato" });
        return;
      }
      res.json({ ok: true, stato });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento dell'intervento.") });
      return;
    }
  }
  const item = db.interventi.find((i) => i.id === req.params.id && i.user_id === req.user!.id);
  if (!item) {
    res.status(404).json({ detail: "Intervento non trovato" });
    return;
  }
  item.stato = stato;
  res.json({ ok: true, stato });
}

apiRouter.patch("/interventi/:id/stato", requireRoles("azienda"), updateInterventoStatoHandler);
apiRouter.put("/interventi/:id/stato", requireRoles("azienda"), updateInterventoStatoHandler);

async function updateInterventoFullHandler(req: AuthedRequest, res: express.Response) {
  const b = req.body || {};
  if (isNeonConfigured()) {
    try {
      const curRes = await neonQuery(
        `SELECT * FROM interventi WHERE id::text = $1 AND user_id::text = $2 LIMIT 1`,
        [req.params.id, req.user!.id]
      );
      const cur = curRes.rows[0];
      if (!cur) {
        res.status(404).json({ detail: "Intervento non trovato" });
        return;
      }
      const nextStato = ["pianificato", "in_corso", "completato"].includes(b.stato) ? b.stato : cur.stato;
      const nextImporto =
        b.importo === undefined
          ? cur.importo
          : b.importo === null || b.importo === ""
            ? null
            : Number.isFinite(Number(b.importo))
              ? Number(b.importo)
              : cur.importo;
      const upd = await neonQuery(
        `UPDATE interventi
         SET titolo = $1, cliente = $2, indirizzo = $3, data = $4, importo = $5, note = $6, stato = $7
         WHERE id::text = $8 AND user_id::text = $9
         RETURNING *`,
        [
          b.titolo !== undefined ? String(b.titolo).trim() || cur.titolo : cur.titolo,
          b.cliente !== undefined ? String(b.cliente || "").trim() || null : cur.cliente,
          b.indirizzo !== undefined ? String(b.indirizzo || "").trim() || null : cur.indirizzo,
          b.data !== undefined ? String(b.data || "").trim() || null : cur.data,
          nextImporto,
          b.note !== undefined ? String(b.note || "").trim() || null : cur.note,
          nextStato,
          req.params.id,
          req.user!.id,
        ]
      );
      res.json(mapInterventoRow(upd.rows[0]));
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento dell'intervento.") });
      return;
    }
  }
  const item = db.interventi.find((i) => i.id === req.params.id && i.user_id === req.user!.id);
  if (!item) {
    res.status(404).json({ detail: "Intervento non trovato" });
    return;
  }
  if (b.titolo !== undefined && String(b.titolo).trim()) item.titolo = String(b.titolo).trim();
  if (b.cliente !== undefined) item.cliente = String(b.cliente || "").trim() || null;
  if (b.indirizzo !== undefined) item.indirizzo = String(b.indirizzo || "").trim() || null;
  if (b.data !== undefined) item.data = String(b.data || "").trim() || null;
  if (b.importo !== undefined) item.importo = b.importo === null || b.importo === "" ? null : Number(b.importo);
  if (b.note !== undefined) item.note = String(b.note || "").trim() || null;
  if (["pianificato", "in_corso", "completato"].includes(b.stato)) item.stato = b.stato;
  res.json(item);
}

apiRouter.patch("/interventi/:id", requireRoles("azienda"), updateInterventoFullHandler);
apiRouter.put("/interventi/:id", requireRoles("azienda"), updateInterventoFullHandler);

apiRouter.delete("/interventi/:id", requireRoles("azienda"), async (req: AuthedRequest, res) => {
  if (isNeonConfigured()) {
    try {
      const del = await neonQuery(
        `DELETE FROM interventi WHERE id::text = $1 AND user_id::text = $2 RETURNING id`,
        [req.params.id, req.user!.id]
      );
      if (!del.rows[0]) {
        res.status(404).json({ detail: "Intervento non trovato" });
        return;
      }
      res.json({ ok: true });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'eliminazione dell'intervento.") });
      return;
    }
  }
  const exists = db.interventi.some((i) => i.id === req.params.id && i.user_id === req.user!.id);
  if (!exists) {
    res.status(404).json({ detail: "Intervento non trovato" });
    return;
  }
  db.interventi = db.interventi.filter((i) => !(i.id === req.params.id && i.user_id === req.user!.id));
  res.json({ ok: true });
});

// ---------- BILLING (TODO PLACEHOLDER) ----------

const PLANS = [
  {
    id: "free",
    nome: "Base",
    prezzo: "Gratis",
    features: [
      "Profilo azienda nella directory",
      "Ricevi richieste della tua categoria",
      "Invia fino a 2 preventivi al mese",
    ],
  },
  {
    id: "pro",
    nome: "Pro",
    lookup_key: "pro_monthly",
    prezzo: "4,99 EUR/mese",
    prezzo_annuo: "49,99 EUR/anno",
    lookup_key_annuo: "pro_yearly",
    features: [
      "Badge PRO e posizionamento in evidenza",
      "Preventivi illimitati",
      "Richieste di tutte le categorie della tua zona",
      "Priorita nelle ricerche dei privati",
    ],
  },
];

apiRouter.get("/billing/plans", (_req, res) => {
  res.json({ plans: PLANS });
});

apiRouter.get("/billing/me", requireAuth, (req: AuthedRequest, res) => {
  res.json(proStatus(req.user!));
});

apiRouter.get("/billing/trial", requireRoles("azienda"), (_req: AuthedRequest, res) => {
  res.json({ eligible: false, days: 0 });
});

apiRouter.post("/payments/checkout", requireRoles("azienda"), (_req: AuthedRequest, res) => {
  res.status(404).json({
    detail: "Nessun abbonamento attivo: tutte le funzioni sono incluse gratuitamente senza modalità di prova.",
  });
});

apiRouter.post("/billing/portal", requireRoles("azienda"), (_req, res) => {
  res.status(404).json({
    detail: "Gestione fatturazione non attiva durante il periodo promozionale gratuito.",
  });
});

apiRouter.get("/payments/status/:session_id", (req, res) => {
  const rec = db.payment_transactions.find((t) => t.session_id === req.params.session_id);
  if (!rec) {
    res.status(404).json({ detail: "Transazione non trovata" });
    return;
  }
  res.json({
    session_id: rec.session_id,
    status: rec.status,
    payment_status: rec.payment_status,
    kind: rec.kind,
  });
});

// ---------- DISATTIVAZIONE FUNZIONALITA' AI ----------

apiRouter.post("/analizza-bolletta", requireAuth, (_req: AuthedRequest, res) => {
  res.status(410).json({
    detail: "Funzionalità AI disattivata sul portale CasaLavoroPRO. Compila i campi manualmente.",
  });
});

apiRouter.get("/lead/mine", requireAuth, (req: AuthedRequest, res) => {
  const docs = db.leads
    .filter((l) => l.user_id === req.user!.id)
    .map(({ user_id, ...rest }) => rest);
  res.json(docs);
});

apiRouter.get("/lead/:lead_id", requireAuth, (req: AuthedRequest, res) => {
  const lead = db.leads.find((l) => l.id === req.params.lead_id && l.user_id === req.user!.id);
  if (!lead) {
    res.status(404).json({ detail: "Analisi non trovata" });
    return;
  }
  const { user_id, ...out } = lead;
  res.json({ lead: out });
});

apiRouter.post("/lead/:lead_id/risparmia", requireAuth, (req: AuthedRequest, res) => {
  const lead = db.leads.find((l) => l.id === req.params.lead_id && l.user_id === req.user!.id);
  if (!lead) {
    res.status(404).json({ detail: "Lead non trovato" });
    return;
  }
  if (lead.inviato_broker) {
    res.status(409).json({ detail: "Pratica gia inviata" });
    return;
  }
  lead.stato = "inviato_broker";
  lead.inviato_broker = true;
  lead.broker_simulato = true;
  lead.inviato_at = nowIso();
  res.json({ ok: true, inviato: true, simulato: true });
});

apiRouter.get("/report/pubblico/:token", (req, res) => {
  const lead = db.leads.find((l) => l.share_token === req.params.token);
  if (!lead) {
    res.status(404).json({ detail: "Report non trovato o scaduto" });
    return;
  }
  const u = db.users.find((x) => x.id === lead.user_id);
  const cliente_nome = (u?.name || "").trim().split(" ")[0] || "";
  const d = lead.dati || {};
  res.json({
    fornitore: d.fornitore ?? null,
    tipo_fornitura: d.tipo_fornitura ?? null,
    consumo_annuo: d.consumo_annuo ?? null,
    unita_consumo: d.unita_consumo ?? null,
    spesa_annua_stimata: d.spesa_annua_stimata ?? null,
    risparmio_stimato_annuo: d.risparmio_stimato_annuo ?? null,
    note: d.note ?? null,
    created_at: lead.created_at,
    cliente_nome,
  });
});

apiRouter.get("/report/pubblico/:token/qr.png", async (req, res) => {
  const lead = db.leads.find((l) => l.share_token === req.params.token);
  if (!lead) {
    res.status(404).json({ detail: "Report non trovato" });
    return;
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host = req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000";
  const targetUrl = `${proto}://${host}/r/${req.params.token}`;
  const pngBuffer = await QRCode.toBuffer(targetUrl, { type: "png", width: 256, margin: 1 });
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.send(pngBuffer);
});

apiRouter.post("/report/pubblico/:token/richiedi", (req, res) => {
  const lead = db.leads.find((l) => l.share_token === req.params.token);
  if (!lead) {
    res.status(404).json({ detail: "Report non trovato o scaduto" });
    return;
  }
  const nome = String(req.body?.nome || "").trim();
  const telefono = String(req.body?.telefono || "").trim();
  if (!nome || !telefono) {
    res.status(400).json({ detail: "Nome e telefono sono obbligatori" });
    return;
  }
  db.leads.unshift({
    id: newId(),
    user_id: lead.user_id,
    tipo: "richiesta_pubblica",
    stato: "lead_in_attesa",
    origine_share_token: req.params.token,
    contatto: {
      nome,
      telefono,
      email: String(req.body?.email || "").trim() || null,
    },
    dati: lead.dati || {},
    created_at: nowIso(),
    inviato_broker: false,
  });
  notifyAdmins(
    "Nuovo lead da report condiviso",
    `${nome} (${telefono}) ha richiesto un'offerta aprendo un report di risparmio condiviso.`
  );
  res.json({ ok: true });
});

apiRouter.post("/analizza-macchinario", requireAuth, (_req: AuthedRequest, res) => {
  res.status(410).json({
    detail: "Funzionalità AI disattivata sul portale CasaLavoroPRO. Compila i campi manualmente.",
  });
});

// ---------- ADMIN NEON IMPORT & DIAGNOSTICS ----------

function isAdminAuthorized(req: express.Request): boolean {
  const user = getUserFromRequest(req);
  if (user && user.role === "admin") return true;

  const cookieToken = req.cookies?.admin_session;
  const headerToken = typeof req.headers["x-admin-session"] === "string" ? req.headers["x-admin-session"].trim() : "";
  for (const candidate of [cookieToken, headerToken]) {
    if (!candidate) continue;
    try {
      const payload = jwt.verify(String(candidate), JWT_SECRET) as { role?: string; type?: string };
      if (payload.type === "admin_import" && payload.role === "admin") return true;
    } catch {
      /* token non valido o scaduto */
    }
  }
  return false;
}

function requireAdminAccess(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!isAdminAuthorized(req)) {
    const user = getUserFromRequest(req);
    if (user) {
      res.status(403).json({ detail: "Accesso negato: area riservata esclusivamente all'amministratore." });
      return;
    }
    res.status(401).json({ detail: "Accesso amministratore richiesto." });
    return;
  }
  next();
}

apiRouter.post("/admin/auth", (req, res) => {
  const expected = getAdminImportKey();
  if (!expected) {
    res.status(503).json({
      detail: "Chiave amministratore non configurata sul server (imposta ADMIN_IMPORT_KEY nelle variabili d'ambiente).",
    });
    return;
  }
  const provided = String(req.body?.key || "").trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ detail: "Chiave amministratore non valida." });
    return;
  }

  const adminToken = jwt.sign({ role: "admin", type: "admin_import" }, JWT_SECRET, { expiresIn: "4h" });
  const isSecure = req.secure || req.headers["x-forwarded-proto"] === "https";
  const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  res.cookie("admin_session", adminToken, {
    httpOnly: true,
    path: "/",
    sameSite: isSecure && fetchSite === "cross-site" ? "none" : "lax",
    secure: isSecure,
    maxAge: 4 * 60 * 60 * 1000,
  });
  res.json({ ok: true, admin_token: adminToken });
});

apiRouter.post("/admin/logout", (_req, res) => {
  res.clearCookie("admin_session", { path: "/" });
  res.json({ ok: true });
});

apiRouter.get("/admin/status", async (req, res) => {
  const user = getUserFromRequest(req);
  const authorized = isAdminAuthorized(req);
  const forbidden = Boolean(user && !authorized);
  const neonConfigured = isNeonConfigured();
  const adminKeyConfigured = Boolean(getAdminImportKey());
  const counts: Record<string, number> = {};
  let neonConnected = false;
  let neonError = "";

  if (neonConfigured && authorized) {
    try {
      await ensureNeonSchema();
      neonConnected = true;
      for (const tbl of ALLOWED_IMPORT_TABLES) {
        // tbl proviene rigorosamente dalla whitelist statica ALLOWED_IMPORT_TABLES
        const r = await neonQuery(`SELECT COUNT(*)::int AS c FROM ${tbl}`);
        counts[tbl] = Number(r.rows[0]?.c ?? 0);
      }
      const privRes = await neonQuery(
        `SELECT COUNT(*)::int AS c FROM profili WHERE LOWER(COALESCE(role, 'privato')) = 'privato'`
      ).catch(() => ({ rows: [{ c: 0 }] }));
      counts.privati = Number(privRes.rows[0]?.c ?? 0);
    } catch (err: any) {
      neonError = sanitizePgError(err, "Errore di connessione a Neon PostgreSQL.");
    }
  } else if (!neonConfigured && authorized) {
    counts.aziende = db.aziende.length;
    counts.mercatino = db.annunci.length;
    counts.profili = db.users.length;
    counts.privati = db.users.filter((u) => String(u.role || "privato").toLowerCase() === "privato").length;
    counts.recensioni = db.recensioni.length;
    counts.offerte_lavoro = db.offerte_lavoro.length;
  }

  res.json({
    authorized,
    forbidden,
    user_role: user?.role || null,
    neon_configured: neonConfigured,
    neon_connected: neonConnected,
    neon_error: neonError,
    admin_key_configured: adminKeyConfigured,
    tables: [...ALLOWED_IMPORT_TABLES],
    counts,
  });
});

apiRouter.get("/admin/aziende", requireAdminAccess, async (req, res) => {
  const q = String(req.query.q || "").trim();
  const categoria = String(req.query.categoria || "").trim();
  const zona = String(req.query.zona || "").trim();
  const rawScope = String(req.query.scope || "all").trim().toLowerCase();
  const scope = rawScope === "imported" || rawScope === "registered" ? rawScope : "all";
  const rawStatus = String(req.query.status || "all").trim().toLowerCase();
  const statusFilter = ["approved", "pending", "suspended"].includes(rawStatus) ? rawStatus : "all";
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const offset = Math.max(0, Number(req.query.offset || 0));

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const conditions: string[] = [];
      const params: any[] = [];
      let pIdx = 1;

      if (scope === "imported") {
        conditions.push(`NOT ${REGISTERED_AZIENDA_SQL}`);
      } else if (scope === "registered") {
        conditions.push(REGISTERED_AZIENDA_SQL);
      }

      if (statusFilter === "approved") {
        conditions.push(`COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = TRUE`);
      } else if (statusFilter === "pending") {
        conditions.push(`COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = FALSE`);
      } else if (statusFilter === "suspended") {
        conditions.push(`(COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE)`);
      }

      if (categoria) {
        const cats = CATEGORY_SYNONYMS_SERVER[categoria] || [categoria];
        if (isJsonColumn(schemaMeta, "aziende", "categorie")) {
          conditions.push(`categorie::jsonb ?| $${pIdx++}::text[]`);
        } else {
          conditions.push(`categorie && $${pIdx++}::text[]`);
        }
        params.push(cats);
      }
      if (zona) {
        conditions.push(
          `(COALESCE(zone::text, '') ILIKE $${pIdx} OR COALESCE(indirizzo, '') ILIKE $${pIdx} OR COALESCE(indirizzo_2, '') ILIKE $${pIdx} OR COALESCE(indirizzo_3, '') ILIKE $${pIdx})`
        );
        params.push(`%${zona}%`);
        pIdx++;
      }
      if (q) {
        conditions.push(
          `(id::text ILIKE $${pIdx} OR COALESCE(nome, '') ILIKE $${pIdx} OR COALESCE(email, '') ILIKE $${pIdx} OR COALESCE(pec, '') ILIKE $${pIdx} OR COALESCE(piva, '') ILIKE $${pIdx} OR COALESCE(indirizzo, '') ILIKE $${pIdx} OR COALESCE(indirizzo_2, '') ILIKE $${pIdx} OR COALESCE(indirizzo_3, '') ILIKE $${pIdx} OR COALESCE(zone::text, '') ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const [listRes, totalRes, countsRes] = await Promise.all([
        neonQuery(
          `SELECT * FROM aziende ${whereSql} ORDER BY created_at DESC, nome ASC LIMIT $${pIdx++} OFFSET $${pIdx++}`,
          [...params, limit, offset]
        ),
        neonQuery(`SELECT COUNT(*)::int AS total FROM aziende ${whereSql}`, params),
        neonQuery(
          `SELECT
             COUNT(*)::int AS all_total,
             COUNT(*) FILTER (WHERE NOT ${REGISTERED_AZIENDA_SQL})::int AS imported_total,
             COUNT(*) FILTER (WHERE ${REGISTERED_AZIENDA_SQL})::int AS registered_total,
             COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = TRUE)::int AS approved_total,
             COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(is_verified, verificato, verificata, verified, FALSE) = FALSE)::int AS pending_total,
             COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE)::int AS suspended_total
           FROM aziende`
        ),
      ]);

      const c = countsRes.rows[0] || {};
      res.json({
        items: listRes.rows.map((r) => mapAziendaRow(r, false)),
        total: Number(totalRes.rows[0]?.total ?? 0),
        all_total: Number(c.all_total ?? 0),
        imported_total: Number(c.imported_total ?? 0),
        registered_total: Number(c.registered_total ?? 0),
        approved_total: Number(c.approved_total ?? 0),
        pending_total: Number(c.pending_total ?? 0),
        suspended_total: Number(c.suspended_total ?? 0),
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle aziende.") });
      return;
    }
  }

  const qLow = q.toLowerCase();
  const zonaLow = zona.toLowerCase();
  const isMemSuspended = (a: any) => Boolean(a.suspended) || a.attivo === false;
  const isMemVerified = (a: any) => Boolean(a.is_verified ?? a.verificato ?? a.verificata ?? a.verified);
  const filtered = db.aziende.filter((a) => {
    if (scope === "imported" && isRegisteredAziendaDoc(a)) return false;
    if (scope === "registered" && !isRegisteredAziendaDoc(a)) return false;
    if (statusFilter === "approved" && (isMemSuspended(a) || !isMemVerified(a))) return false;
    if (statusFilter === "pending" && (isMemSuspended(a) || isMemVerified(a))) return false;
    if (statusFilter === "suspended" && !isMemSuspended(a)) return false;
    if (categoria) {
      const cats = CATEGORY_SYNONYMS_SERVER[categoria] || [categoria];
      if (!a.categorie.some((c) => cats.includes(c))) return false;
    }
    const addrAll = [a.indirizzo, a.indirizzo_2, a.indirizzo_3].filter(Boolean).join(" ").toLowerCase();
    if (zonaLow && !a.zone.some((z) => z.toLowerCase().includes(zonaLow)) && !addrAll.includes(zonaLow)) return false;
    if (
      qLow &&
      !a.id.toLowerCase().includes(qLow) &&
      !a.nome.toLowerCase().includes(qLow) &&
      !(a as any).email?.toLowerCase().includes(qLow) &&
      !(a as any).pec?.toLowerCase().includes(qLow) &&
      !addrAll.includes(qLow) &&
      !a.zone.some((z) => z.toLowerCase().includes(qLow)) &&
      !a.piva.toLowerCase().includes(qLow)
    ) {
      return false;
    }
    return true;
  });
  const importedTotal = db.aziende.filter((a) => !isRegisteredAziendaDoc(a)).length;
  const registeredTotal = db.aziende.length - importedTotal;
  const approvedTotal = db.aziende.filter((a) => !isMemSuspended(a) && isMemVerified(a)).length;
  const pendingTotal = db.aziende.filter((a) => !isMemSuspended(a) && !isMemVerified(a)).length;
  const suspendedTotal = db.aziende.filter((a) => isMemSuspended(a)).length;
  res.json({
    items: filtered.slice(offset, offset + limit).map((a) => cleanAzienda(a, false)),
    total: filtered.length,
    all_total: db.aziende.length,
    imported_total: importedTotal,
    registered_total: registeredTotal,
    approved_total: approvedTotal,
    pending_total: pendingTotal,
    suspended_total: suspendedTotal,
  });
});

function parseIncomingReviewInput(raw: any, index?: number) {
  const prefix = index !== undefined ? `Recensione #${index + 1}: ` : "";
  const authorName = String(raw?.author_name ?? raw?.client_name ?? raw?.autore ?? "").trim();
  const comment = String(raw?.comment ?? raw?.commento ?? raw?.testo ?? "").trim();
  const rating = parseReviewRatingValue(
    raw?.rating ?? raw?.voto ?? raw?.stelle ?? raw?.punteggio ?? raw?.stars
  );
  if (authorName.length < 2) {
    return { error: `${prefix}Inserisci il nome dell'autore o cliente (minimo 2 caratteri).` };
  }
  if (rating === null || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: `${prefix}La valutazione deve essere compresa tra 1 e 5 stelle.` };
  }
  if (comment.length < 3) {
    return { error: `${prefix}Inserisci il testo della recensione.` };
  }
  const rawSource = String(raw?.source ?? "").trim().toLowerCase();
  const source = rawSource || "google";
  return {
    data: {
      author_name: authorName,
      author_meta: raw?.author_meta ? String(raw.author_meta).trim() : null,
      avatar_url: source === "google" ? null : raw?.avatar_url ? String(raw.avatar_url).trim() : null,
      rating,
      comment,
      positiva: raw?.positiva ? String(raw.positiva).trim() : null,
      location: raw?.location ? String(raw.location).trim() : null,
      service_category: raw?.service_category ? String(raw.service_category).trim() : null,
      period_label: raw?.period_label ? String(raw.period_label).trim() : null,
      source,
      is_active: raw?.is_active !== undefined ? Boolean(raw.is_active) : true,
      created_at: normalizeReviewCreatedAt(raw?.created_at),
    },
  };
}

async function provisionArtisanProfileNeon(params: {
  schemaMeta: any;
  email: string;
  nome: string;
  telefono: string;
}): Promise<{ profileId: string; temporaryPassword: string } | { error: string; status: number }> {
  const cleanEmail = String(params.email || "").trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { error: "Inserisci un indirizzo email valido per generare le credenziali dell'artigiano.", status: 400 };
  }
  const temporaryPassword = generateTemporaryPassword(12);
  const passwordHash = hashPassword(temporaryPassword);

  const existingProfileRes = await neonQuery(
    `SELECT id, email, role FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
    [cleanEmail]
  );
  const existingProfile = existingProfileRes.rows[0];
  if (existingProfile && String(existingProfile.role || "").toLowerCase() === "admin") {
    return { error: "Non è possibile associare o sovrascrivere un account amministratore.", status: 400 };
  }

  let profileId = "";
  if (existingProfile) {
    profileId = String(existingProfile.id);
    const updatedRes = await neonQuery(
      `UPDATE profili
       SET password_hash = $1,
           deve_cambiare_password = TRUE,
           name = CASE WHEN COALESCE(BTRIM(name), '') = '' THEN $2 ELSE name END,
           role = CASE WHEN role = 'privato' THEN 'azienda' ELSE role END,
           telefono = CASE WHEN COALESCE(BTRIM(telefono), '') = '' THEN $3 ELSE telefono END,
           suspended = FALSE
       WHERE id::text = $4
       RETURNING id, email, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at`,
      [passwordHash, params.nome, params.telefono, profileId]
    );
    if (updatedRes.rows[0]) {
      const mapped = mapProfiloRow(updatedRes.rows[0])!;
      const idx = db.users.findIndex((u) => u.id === mapped.id);
      if (idx >= 0) db.users[idx] = { ...mapped, password_hash: passwordHash };
      else db.users.push({ ...mapped, password_hash: passwordHash });
    }
  } else {
    profileId = adaptIdForColumn(params.schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
    const createdAt = nowIso();
    const insertedRes = await neonQuery(
      `INSERT INTO profili (id, email, password_hash, name, role, telefono, suspended, deve_cambiare_password, created_at)
       VALUES ($1, $2, $3, $4, 'azienda', $5, FALSE, TRUE, $6::timestamptz)
       RETURNING id, email, name, role, telefono, avatar_url, suspended, deve_cambiare_password, created_at`,
      [profileId, cleanEmail, passwordHash, params.nome, params.telefono, createdAt]
    );
    if (insertedRes.rows[0]) {
      const mapped = mapProfiloRow(insertedRes.rows[0])!;
      db.users.push({ ...mapped, password_hash: passwordHash });
    }
  }

  return { profileId, temporaryPassword };
}

function getRequestOriginForEmail(req: express.Request): string {
  const originHdr = String(req.headers.origin || "").trim();
  if (originHdr) return resolveBaseAppOrigin(originHdr);
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").trim();
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
  return resolveBaseAppOrigin(host ? `${proto}://${host}` : "");
}

apiRouter.post("/admin/test-email", requireAdminAccess, async (req, res) => {
  const to = String(req.body?.to || req.body?.email || "").trim().toLowerCase();
  const companyName = String(req.body?.company_name || "").trim();
  if (!isValidEmail(to)) {
    res.status(400).json({ ok: false, detail: "Inserisci un indirizzo email valido per il test." });
    return;
  }
  const result = await sendTestEmail({ to, companyName });
  if (!result.ok) {
    res.status(result.status || 502).json({
      ok: false,
      detail: result.error || "Invio email di prova non riuscito.",
      from: result.from,
      to: result.to,
    });
    return;
  }
  res.json({
    ok: true,
    id: result.id || null,
    from: result.from,
    to: result.to,
    message: `Email di prova inviata da info@mail.casalavoropro.com a ${result.to}.`,
  });
});

apiRouter.post("/admin/aziende/geocode-missing", requireAdminAccess, async (req, res) => {
  const b = req.body || {};
  const rawLimit = Number(b.limit ?? req.query?.limit ?? 10);
  const limit = Math.min(25, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 10));
  const includeSuspended = Boolean(b.include_suspended);

  if (isNeonConfigured()) {
    try {
      const missingWhere = `
        (${includeSuspended ? "TRUE" : "(COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE)"})
        AND (
          location IS NULL
          OR BTRIM(location::text) IN ('', 'null', '{}', '[]')
          OR NOT (location::jsonb ? 'coordinates')
        )
      `;
      const { rows } = await neonQuery(
        `SELECT id, nome, indirizzo, indirizzo_2, indirizzo_3, zone
         FROM aziende
         WHERE ${missingWhere}
         ORDER BY created_at DESC
         LIMIT $1`,
        [limit]
      );

      const cache = new Map<string, GeoJsonPoint | null>();
      let updated = 0;
      let failed = 0;
      const details: Array<{ id: string; nome: string; status: "updated" | "not_found"; coordinates?: [number, number] }> = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const pt = await geocodeAddressNominatimCore(
          {
            indirizzo: r.indirizzo,
            indirizzo_2: r.indirizzo_2,
            indirizzo_3: r.indirizzo_3,
            zone: normalizeTextArray(r.zone),
          },
          cache,
          3500
        );
        if (pt) {
          await neonQuery(`UPDATE aziende SET location = $1::jsonb WHERE id::text = $2`, [
            JSON.stringify(pt),
            String(r.id),
          ]);
          updated++;
          const memIdx = db.aziende.findIndex((a) => a.id === String(r.id));
          if (memIdx >= 0) db.aziende[memIdx].location = pt;
          details.push({ id: String(r.id), nome: String(r.nome || ""), status: "updated", coordinates: pt.coordinates });
        } else {
          failed++;
          details.push({ id: String(r.id), nome: String(r.nome || ""), status: "not_found" });
        }
        if (i < rows.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 450));
        }
      }

      const remRes = await neonQuery(
        `SELECT COUNT(*)::int AS cnt FROM aziende WHERE ${missingWhere}`
      );
      const remaining = Number(remRes.rows[0]?.cnt ?? 0);

      res.json({
        ok: true,
        processed: rows.length,
        updated,
        failed,
        remaining,
        items: details,
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il geocoding delle aziende.") });
      return;
    }
  }

  const missing = db.aziende.filter((a) => !normalizeGeoLocationPoint(a.location) && (includeSuspended || !a.suspended));
  const batch = missing.slice(0, limit);
  const cache = new Map<string, GeoJsonPoint | null>();
  let updated = 0;
  let failed = 0;
  const details: Array<{ id: string; nome: string; status: "updated" | "not_found"; coordinates?: [number, number] }> = [];
  for (const a of batch) {
    const pt = await geocodeAddressNominatimCore(
      { indirizzo: a.indirizzo, indirizzo_2: a.indirizzo_2, indirizzo_3: a.indirizzo_3, zone: a.zone },
      cache,
      3500
    );
    if (pt) {
      a.location = pt;
      updated++;
      details.push({ id: a.id, nome: a.nome, status: "updated", coordinates: pt.coordinates });
    } else {
      failed++;
      details.push({ id: a.id, nome: a.nome, status: "not_found" });
    }
  }
  const remaining = db.aziende.filter((a) => !normalizeGeoLocationPoint(a.location) && (includeSuspended || !a.suspended)).length;
  res.json({ ok: true, processed: batch.length, updated, failed, remaining, items: details });
});

apiRouter.post("/admin/aziende", requireAdminAccess, async (req, res) => {
  const b = req.body || {};
  const nome = String(b.nome || "").trim();
  if (!nome) {
    res.status(400).json({ detail: "Il nome dell'azienda è obbligatorio." });
    return;
  }

  const rawReviews = Array.isArray(b.reviews) ? b.reviews : [];
  const parsedReviews: Array<{
    author_name: string;
    author_meta: string | null;
    avatar_url: string | null;
    rating: number;
    comment: string;
    positiva: string | null;
    location: string | null;
    service_category: string | null;
    period_label: string | null;
    source: string;
    is_active: boolean;
    created_at: string;
  }> = [];
  for (let i = 0; i < rawReviews.length; i++) {
    const check = parseIncomingReviewInput(rawReviews[i], i);
    if ("error" in check && check.error) {
      res.status(400).json({ detail: check.error });
      return;
    }
    if (check.data) parsedReviews.push(check.data);
  }

  const parseArrayField = (val: unknown): string[] => {
    if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
    if (typeof val === "string") return val.split(/[,|]/).map((x) => x.trim()).filter(Boolean);
    return [];
  };

  const schemaMeta = isNeonConfigured() ? await getNeonSchemaMeta() : null;
  const id = adaptIdForColumn(schemaMeta, "aziende", "id", b.id, { allowNull: false, generateIfEmpty: true })!;
  const categorie = parseArrayField(b.categorie);
  const sottocategorie = parseArrayField(b.sottocategorie);
  const zone = parseArrayField(b.zone);
  const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", categorie);
  const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", sottocategorie);
  const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", zone);
  const piva = String(b.piva || "").trim();
  const descrizione = String(b.descrizione || "").trim();
  const telefono = String(b.telefono || "").trim();
  const tipoTelefono = String(b.tipo_telefono || "").trim();
  const { email, pec } = normalizeCompanyEmailAndPec(
    b.email ?? b.email_ordinaria ?? "",
    b.pec ?? b.email_pec ?? "",
    { autoClassifyFromEmail: false }
  );
  if (!isValidOptionalEmailCore(email)) {
    res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
    return;
  }
  if (!isValidOptionalEmailCore(pec)) {
    res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
    return;
  }
  const indirizzo = String(b.indirizzo || "").trim();
  if (!indirizzo) {
    res.status(400).json({ detail: "L'indirizzo principale / sede legale è obbligatorio." });
    return;
  }
  const indirizzo2 = String(b.indirizzo_2 || "").trim();
  const indirizzo3 = String(b.indirizzo_3 || "").trim();
  const sito = String(b.sito || "").trim();
  const whatsapp = String(b.whatsapp || "").trim();
  const logoRaw = b.logo_url ?? b.logo;
  let logoUrl = logoRaw ? String(logoRaw).trim() : null;
  let foto = normalizeJsonb(b.foto ?? b.work_photos ?? b.portfolio, [], "foto");
  if (isNeonConfigured()) {
    logoUrl = await externalizeImageDataUrlExpress(logoUrl, "admin", `logo/${id}`, "logo.webp");
    foto = await externalizeFotoArrayExpress(foto, "admin", `gallery/${id}`);
  }
  const rawVerifiedInput = b.verified ?? b.verificata ?? b.verificato ?? b.is_verified;
  const verified = rawVerifiedInput !== undefined && rawVerifiedInput !== null ? Boolean(rawVerifiedInput) : false;
  const attivo = b.attivo !== undefined ? Boolean(b.attivo) : !Boolean(b.suspended);
  const suspended = !attivo;
  const plan =
    String(b.plan ?? b.piano ?? (b.is_premium ? "pro" : "free")).trim().toLowerCase() === "pro" ? "pro" : "free";
  const isPremium = plan === "pro";
  const emergenze = Boolean(b.emergenze);
  const emergenzeWeekend = Boolean(b.emergenze_weekend);
  const emergenzeNotturno = Boolean(b.emergenze_notturno);
  const emergenzeTelefono = String(b.emergenze_telefono || "").trim();
  const isPublic = Boolean(b.is_public);
  const createdByAdmin = !isPublic;
  const accountEmail = email || pec;
  const shouldCreateAccount =
    b.create_account !== undefined ? Boolean(b.create_account) : Boolean(accountEmail);
  const sendWelcomeEmail = Boolean(b.send_welcome_email);
  const createdAt = nowIso();

  const rawProdotti = Array.isArray(b.prodotti) ? b.prodotti : Array.isArray(b.products) ? b.products : [];
  const parsedProdotti: ParsedCompanySaleProduct[] = [];
  const seenProdTitles = new Set<string>();
  for (let i = 0; i < rawProdotti.length; i++) {
    const prodCheck = parseCompanySaleProductInputCore(rawProdotti[i], i, {
      defaultZone: zone[0] || "",
      defaultWhatsapp: whatsapp || telefono,
      defaultEmail: email || pec,
    });
    if (prodCheck.error) {
      res.status(400).json({ detail: prodCheck.error });
      return;
    }
    if (prodCheck.data) {
      const tKey = normalizeDuplicateTitleKeyCore(prodCheck.data.titolo);
      if (tKey && !seenProdTitles.has(tKey)) {
        seenProdTitles.add(tKey);
        parsedProdotti.push(prodCheck.data);
      }
    }
  }

  if (sendWelcomeEmail && !shouldCreateAccount) {
    res.status(400).json({ detail: "Attiva la generazione della password temporanea per inviare l'email di benvenuto." });
    return;
  }
  if (shouldCreateAccount && !isValidEmail(accountEmail)) {
    res.status(400).json({ detail: "Inserisci un indirizzo Email ordinaria o PEC valido per generare l'account." });
    return;
  }

  if (isNeonConfigured()) {
    try {
      let ownerId: string | null = null;
      let generatedTempPassword = "";
      if (shouldCreateAccount) {
        const prov = await provisionArtisanProfileNeon({
          schemaMeta,
          email: accountEmail,
          nome,
          telefono,
        });
        if ("error" in prov) {
          res.status(prov.status).json({ detail: prov.error });
          return;
        }
        ownerId = prov.profileId;
        generatedTempPassword = prov.temporaryPassword;
      }
      const isClaimed = isPublic || Boolean(ownerId);
      let resolvedLocation = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
      if (!resolvedLocation) {
        resolvedLocation = await geocodeAddressNominatimCore({
          indirizzo,
          indirizzo_2: indirizzo2,
          indirizzo_3: indirizzo3,
          zone,
        }).catch(() => null);
      }

      const inserted = await neonQuery(
        `INSERT INTO aziende (
           id, owner_id, nome, categorie, sottocategorie, zone, piva, descrizione, telefono, tipo_telefono,
           email, pec, indirizzo, indirizzo_2, indirizzo_3, sito, whatsapp, logo_url, foto, docs,
           verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status, verified_at,
           plan, piano, subscription_status, founder50, emergenze, emergenze_weekend, emergenze_notturno,
           emergenze_telefono, location, attivo, suspended, created_by_admin, created_at
         ) VALUES (
           $1, $2, $3, $4${catParam.cast}, $5${subcatParam.cast}, $6${zoneParam.cast}, $7, $8, $9, $10,
           $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb, '[]'::jsonb,
           $20, $20, $20, $21, $20, $22, $23, $24::timestamptz,
           $25, $25, $26, FALSE, $27, $28, $29,
           $30, $31::jsonb, $32, $33, $34, $35::timestamptz
         )
         RETURNING *`,
        [
          id,
          ownerId,
          nome,
          catParam.value,
          subcatParam.value,
          zoneParam.value,
          piva,
          descrizione,
          telefono,
          tipoTelefono,
          email,
          pec,
          indirizzo,
          indirizzo2,
          indirizzo3,
          sito,
          whatsapp,
          logoUrl,
          JSON.stringify(foto),
          verified,
          isClaimed,
          isPremium,
          verified ? "verificata" : "pending",
          verified ? createdAt : null,
          plan,
          isPremium ? "active" : "none",
          emergenze,
          emergenzeWeekend,
          emergenzeNotturno,
          emergenzeTelefono,
          resolvedLocation ? JSON.stringify(resolvedLocation) : null,
          attivo,
          suspended,
          createdByAdmin,
          createdAt,
        ]
      );

      const useAutoReviewId = isIntegerColumn(schemaMeta, "company_reviews", "id");
      const hasReviewSourceCol = Boolean(schemaMeta?.company_reviews?.source);
      const insertedReviews: any[] = [];
      for (const rev of parsedReviews) {
        const safeAvatarUrl =
          rev.source === "google"
            ? null
            : await externalizeImageDataUrlExpress(rev.avatar_url, "admin", `reviews/${id}`, "avatar.webp");
        const revCols = [
          ...(useAutoReviewId ? [] : ["id"]),
          "azienda_id",
          "azienda_nome",
          "author_name",
          "author_meta",
          "avatar_url",
          "rating",
          "comment",
          "positiva",
          "location",
          "service_category",
          "period_label",
          ...(hasReviewSourceCol ? ["source"] : []),
          "is_active",
          "created_at",
        ];
        const revParams: any[] = [
          ...(useAutoReviewId ? [] : [newUuidOrHex()]),
          id,
          nome,
          rev.author_name,
          rev.author_meta,
          safeAvatarUrl,
          rev.rating,
          rev.comment,
          rev.positiva,
          rev.location,
          rev.service_category,
          rev.period_label,
          ...(hasReviewSourceCol ? [rev.source || "google"] : []),
          rev.is_active,
          rev.created_at,
        ];
        const revVals = revParams.map((_, i) =>
          i === revParams.length - 1 ? `$${i + 1}::timestamptz` : `$${i + 1}`
        );
        const revRes = await neonQuery(
          `INSERT INTO company_reviews (${revCols.join(", ")})
           VALUES (${revVals.join(", ")})
           RETURNING *`,
          revParams
        );
        insertedReviews.push(mapCompanyReviewRow(revRes.rows[0]));
      }
      if (parsedReviews.length > 0) {
        await recomputeAziendaRatingNeon(id);
      }
      const refreshed = parsedReviews.length > 0
        ? await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [id])
        : inserted;
      const mapped = mapAziendaRow(refreshed.rows[0] || inserted.rows[0], false);
      db.aziende.unshift(mapped);
      invalidateHeroStatsCacheExpress();

      const insertedProdotti: any[] = [];
      for (const prod of parsedProdotti) {
        const prodId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true })!;
        const prodCatId = await resolveProductCategoryIdExpress(prod.categoria_slug);
        const prodAzId = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", id, { allowNull: true });
        const prodOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", ownerId, { allowNull: true });
        const extProdFoto = await externalizeFotoArrayExpress(prod.foto, "admin", `noleggio/${id}`);
        const extProdImg =
          (await externalizeImageDataUrlExpress(prod.immagine_url, "admin", `noleggio/${id}`)) ||
          extProdFoto[0]?.path ||
          null;
        const prodRes = await neonQuery(
          `INSERT INTO mercatino (
             id, tipo, titolo, descrizione, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, comune, zona,
             prezzo, unita, unita_misura, modalita_prezzo, chiedi_info, iva_inclusa, stato, condizione, cauzione, disponibile, attivo, venduto,
             azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
             venditore_privato, owner_id, immagine_url, foto, created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17, $18, $19, NULL, $20, $21, FALSE,
             $22, $23, $24, $25, $26, $27, $28,
             FALSE, $29, $30, $31::jsonb, TRUE, $32::timestamptz
           )
           RETURNING *`,
          [
            prodId,
            prod.tipo,
            prod.titolo,
            prod.descrizione,
            prod.categoria,
            prod.sottocategoria,
            prodCatId,
            prod.categoria_slug,
            prod.categoria_path,
            prod.comune,
            prod.zona,
            prod.prezzo,
            prod.unita,
            prod.unita,
            prod.modalita_prezzo,
            prod.chiedi_info,
            Boolean(prod.iva_inclusa),
            prod.stato,
            prod.condizione,
            prod.disponibile,
            prod.attivo,
            prodAzId,
            nome,
            verified,
            telefono,
            prod.contatto_telefono || telefono,
            prod.telefono_whatsapp || whatsapp || telefono,
            prod.email_contatto || email || pec,
            prodOwnerId,
            extProdImg,
            JSON.stringify(extProdFoto),
            createdAt,
          ]
        );
        const mappedProd = mapMercatinoRow(prodRes.rows[0], false);
        insertedProdotti.push(mappedProd);
        db.annunci.unshift({ ...mappedProd, zona: mappedProd.zona || mappedProd.comune });
      }

      const loginUrl = resolveLoginUrl(getRequestOriginForEmail(req));
      let welcomeEmailStatus: any = null;
      if (shouldCreateAccount && sendWelcomeEmail) {
        const emailRes = await sendWelcomeCredentialsEmail({
          to: accountEmail,
          companyName: nome,
          loginUrl,
          temporaryPassword: generatedTempPassword,
        });
        welcomeEmailStatus = {
          requested: true,
          sent: emailRes.ok,
          id: emailRes.id || null,
          from: emailRes.from,
          to: emailRes.to,
          error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
        };
      }

      await notifyAdminNewCompanyWhatsApp({
        id: String(mapped?.id || ""),
        nome: String(mapped?.nome || nome || ""),
        piva: String(mapped?.piva || ""),
        zone: mapped?.zone,
        indirizzo: String(mapped?.indirizzo || ""),
        categorie: mapped?.categorie,
        source: "admin_create",
      }).catch(() => {});

      res.status(201).json({
        ok: true,
        item: mapped,
        reviews: insertedReviews,
        prodotti: insertedProdotti,
        credentials: shouldCreateAccount
          ? {
              profile_id: ownerId,
              email: accountEmail,
              temporary_password: generatedTempPassword,
              login_url: loginUrl,
              deve_cambiare_password: true,
            }
          : null,
        welcome_email: welcomeEmailStatus,
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la creazione dell'azienda.") });
      return;
    }
  }

  let memOwnerId = "";
  let memTempPassword = "";
  if (shouldCreateAccount) {
    const existingMem = db.users.find((u) => u.email.toLowerCase() === accountEmail);
    if (existingMem && existingMem.role === "admin") {
      res.status(400).json({ detail: "Non è possibile associare o sovrascrivere un account amministratore." });
      return;
    }
    memTempPassword = generateTemporaryPassword(12);
    const pwHash = hashPassword(memTempPassword);
    if (existingMem) {
      memOwnerId = existingMem.id;
      existingMem.password_hash = pwHash;
      existingMem.deve_cambiare_password = true;
      if (existingMem.role === "privato") existingMem.role = "azienda";
      existingMem.suspended = false;
    } else {
      memOwnerId = newId();
      db.users.push({
        id: memOwnerId,
        email: accountEmail,
        password_hash: pwHash,
        name: nome,
        role: "azienda",
        telefono,
        suspended: false,
        deve_cambiare_password: true,
        created_at: createdAt,
      });
    }
  }

  const isClaimed = isPublic || Boolean(memOwnerId);
  const doc: any = {
    id,
    owner_id: memOwnerId,
    nome,
    categorie,
    sottocategorie,
    zone,
    piva,
    descrizione,
    telefono,
    tipo_telefono: tipoTelefono,
    email,
    pec,
    indirizzo,
    indirizzo_2: indirizzo2,
    indirizzo_3: indirizzo3,
    sito,
    whatsapp,
    logo: logoUrl,
    logo_url: logoUrl,
    foto,
    docs: [],
    verified,
    verificato: verified,
    verificata: verified,
    is_claimed: isClaimed,
    is_verified: verified,
    is_premium: isPremium,
    verification_status: verified ? "verificata" : "pending",
    verified_at: verified ? createdAt : null,
    plan,
    piano: plan,
    subscription_status: isPremium ? "active" : "none",
    founder50: false,
    emergenze,
    emergenze_weekend: emergenzeWeekend,
    emergenze_notturno: emergenzeNotturno,
    emergenze_telefono: emergenzeTelefono,
    rating: 0,
    recensioni: 0,
    attivo,
    suspended,
    created_by_admin: createdByAdmin,
    created_at: createdAt,
  };
  db.aziende.unshift(doc);
  const createdReviews: any[] = [];
  for (const rev of parsedReviews) {
    const rDoc = {
      id: newUuidOrHex(),
      azienda_id: id,
      azienda_nome: nome,
      ...rev,
    };
    db.company_reviews.unshift(rDoc);
    createdReviews.push(rDoc);
  }
  if (createdReviews.length > 0) {
    recomputeAziendaRating(id);
  }

  const createdProdotti: any[] = [];
  for (const prod of parsedProdotti) {
    const prodDoc: any = {
      id: newUuidOrHex(),
      tipo: prod.tipo,
      titolo: prod.titolo,
      descrizione: prod.descrizione,
      categoria: prod.categoria,
      sottocategoria: prod.sottocategoria,
      categoria_slug: prod.categoria_slug,
      categoria_path: prod.categoria_path,
      comune: prod.comune,
      zona: prod.zona,
      prezzo: prod.prezzo,
      unita: prod.unita,
      unita_misura: prod.unita,
      modalita_prezzo: prod.modalita_prezzo,
      chiedi_info: prod.chiedi_info,
      stato: prod.stato,
      condizione: prod.condizione,
      cauzione: null,
      disponibile: prod.disponibile,
      attivo: prod.attivo,
      venduto: false,
      azienda_id: id,
      azienda_nome: nome,
      azienda_verified: verified,
      azienda_telefono: telefono,
      contatto_telefono: prod.contatto_telefono || telefono,
      telefono_whatsapp: prod.telefono_whatsapp || whatsapp || telefono,
      email_contatto: prod.email_contatto || email || pec,
      azienda_email: prod.email_contatto || email || pec,
      venditore_privato: false,
      owner_id: memOwnerId,
      immagine_url: prod.immagine_url,
      foto: prod.foto,
      rating: 0,
      recensioni: 0,
      created_by_admin: true,
      created_at: createdAt,
    };
    db.annunci.unshift(prodDoc);
    createdProdotti.push(prodDoc);
  }

  const loginUrl = resolveLoginUrl(getRequestOriginForEmail(req));
  let welcomeEmailStatus: any = null;
  if (shouldCreateAccount && sendWelcomeEmail) {
    const emailRes = await sendWelcomeCredentialsEmail({
      to: accountEmail,
      companyName: nome,
      loginUrl,
      temporaryPassword: memTempPassword,
    });
    welcomeEmailStatus = {
      requested: true,
      sent: emailRes.ok,
      id: emailRes.id || null,
      from: emailRes.from,
      to: emailRes.to,
      error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
    };
  }

  await notifyAdminNewCompanyWhatsApp({
    id: String(doc.id || ""),
    nome: String(doc.nome || nome || ""),
    piva: String(doc.piva || ""),
    zone: doc.zone,
    indirizzo: String(doc.indirizzo || ""),
    categorie: doc.categorie,
    source: "admin_create",
  }).catch(() => {});

  res.status(201).json({
    ok: true,
    item: cleanAzienda(doc, false),
    reviews: createdReviews,
    prodotti: createdProdotti,
    credentials: shouldCreateAccount
      ? {
          profile_id: memOwnerId,
          email: accountEmail,
          temporary_password: memTempPassword,
          login_url: loginUrl,
          deve_cambiare_password: true,
        }
      : null,
    welcome_email: welcomeEmailStatus,
  });
});

const handleAdminUpdateAziendaExpress = async (req: express.Request, res: express.Response) => {
  const aziendaId = String(req.params.azienda_id || "").trim();
  const b: any = req.body || {};

  const parseArrayField = (val: unknown, fallback: string[]) => {
    if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
    if (typeof val === "string") return val.split(/[,|]/).map((x) => x.trim()).filter(Boolean);
    return fallback;
  };

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const existing = await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
      if (!existing.rows[0]) {
        res.status(404).json({ detail: "Profilo azienda non trovato." });
        return;
      }
      const cur = existing.rows[0];
      const nextNome = b.nome !== undefined ? String(b.nome).trim() : cur.nome;
      if (!nextNome) {
        res.status(400).json({ detail: "Il nome dell'azienda è obbligatorio." });
        return;
      }
      const nextIndirizzo = b.indirizzo !== undefined ? String(b.indirizzo).trim() : cur.indirizzo || "";
      if (b.indirizzo !== undefined && !nextIndirizzo) {
        res.status(400).json({ detail: "L'indirizzo principale / sede legale è obbligatorio." });
        return;
      }
      const nextIndirizzo2 = b.indirizzo_2 !== undefined ? String(b.indirizzo_2).trim() : cur.indirizzo_2 || "";
      const nextIndirizzo3 = b.indirizzo_3 !== undefined ? String(b.indirizzo_3).trim() : cur.indirizzo_3 || "";
      const nextCats = parseArrayField(b.categorie, normalizeTextArray(cur.categorie));
      const nextSubcats = parseArrayField(b.sottocategorie, normalizeTextArray(cur.sottocategorie));
      const nextZones = parseArrayField(b.zone, normalizeTextArray(cur.zone));
      const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", nextCats);
      const subcatParam = adaptArrayForColumn(schemaMeta, "aziende", "sottocategorie", nextSubcats);
      const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", nextZones);
      const rawVerifiedInput = b.verified ?? b.verificata ?? b.verificato ?? b.is_verified;
      const nextVerified =
        rawVerifiedInput !== undefined && rawVerifiedInput !== null
          ? Boolean(rawVerifiedInput)
          : Boolean(cur.is_verified ?? cur.verificato ?? cur.verificata ?? cur.verified);
      const nextSuspended =
        b.suspended !== undefined
          ? Boolean(b.suspended)
          : b.attivo !== undefined
            ? !Boolean(b.attivo)
            : Boolean(cur.suspended) || cur.attivo === false;
      const nextAttivo = !nextSuspended;
      const nextLogoUrlRaw =
        b.logo_url !== undefined
          ? b.logo_url
            ? String(b.logo_url).trim()
            : null
          : b.logo !== undefined
            ? b.logo
              ? String(b.logo).trim()
              : null
            : cur.logo_url || null;
      const nextFotoRaw =
        b.foto !== undefined || b.work_photos !== undefined || b.portfolio !== undefined
          ? normalizeJsonb(b.foto ?? b.work_photos ?? b.portfolio, [], "foto")
          : normalizeJsonb(cur.foto, [], "foto");
      const nextLogoUrl = await externalizeImageDataUrlExpress(nextLogoUrlRaw, "admin", `logo/${aziendaId}`, "logo.webp");
      const nextFoto = await externalizeFotoArrayExpress(nextFotoRaw, "admin", `gallery/${aziendaId}`);
      const nextPlan =
        b.plan !== undefined || b.piano !== undefined
          ? String(b.plan ?? b.piano).trim().toLowerCase() === "pro"
            ? "pro"
            : "free"
          : b.is_premium !== undefined
            ? Boolean(b.is_premium)
              ? "pro"
              : "free"
            : Boolean(cur.is_premium || cur.plan === "pro" || cur.piano === "pro")
              ? "pro"
              : "free";
      const nextPremium = nextPlan === "pro";
      const nextVerificationStatus = nextVerified ? "verificata" : "pending";
      const nextVerifiedAt = nextVerified ? cur.verified_at || nowIso() : null;
      const hasEmailIn = b.email !== undefined || b.email_ordinaria !== undefined;
      const hasPecIn = b.pec !== undefined || b.email_pec !== undefined;
      const nextEmail = hasEmailIn
        ? String(b.email ?? b.email_ordinaria ?? "").trim().toLowerCase()
        : String(cur.email || "").trim().toLowerCase();
      const nextPec = hasPecIn
        ? String(b.pec ?? b.email_pec ?? "").trim().toLowerCase()
        : String(cur.pec || "").trim().toLowerCase();
      if (!isValidOptionalEmailCore(nextEmail)) {
        res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
        return;
      }
      if (!isValidOptionalEmailCore(nextPec)) {
        res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
        return;
      }
      const nextTelefono = b.telefono !== undefined ? String(b.telefono).trim() : cur.telefono || "";
      const nextWhatsapp = b.whatsapp !== undefined ? String(b.whatsapp).trim() : cur.whatsapp || "";

      const rawProdotti = Array.isArray(b.prodotti) ? b.prodotti : Array.isArray(b.products) ? b.products : [];
      const parsedProdotti: ParsedCompanySaleProduct[] = [];
      for (let i = 0; i < rawProdotti.length; i++) {
        const prodCheck = parseCompanySaleProductInputCore(rawProdotti[i], i, {
          defaultZone: nextZones[0] || "",
          defaultWhatsapp: nextWhatsapp || nextTelefono,
          defaultEmail: nextEmail || nextPec,
        });
        if (prodCheck.error) {
          res.status(400).json({ detail: prodCheck.error });
          return;
        }
        if (prodCheck.data) {
          parsedProdotti.push(prodCheck.data);
        }
      }

      const generateCredentials = Boolean(b.generate_credentials || b.create_account);
      const sendWelcomeEmail = Boolean(b.send_welcome_email);
      if (sendWelcomeEmail && !generateCredentials) {
        res.status(400).json({ detail: "Attiva la generazione di una nuova password temporanea per inviare l'email di benvenuto." });
        return;
      }
      const accountEmail = nextEmail || nextPec;
      if (generateCredentials && !isValidEmail(accountEmail)) {
        res.status(400).json({ detail: "Inserisci un indirizzo Email ordinaria o PEC valido per generare l'account." });
        return;
      }

      let nextOwnerId = cur.owner_id || null;
      let nextIsClaimed = Boolean(cur.is_claimed);
      let generatedTempPassword = "";
      if (generateCredentials) {
        const prov = await provisionArtisanProfileNeon({
          schemaMeta,
          email: accountEmail,
          nome: nextNome,
          telefono: nextTelefono,
        });
        if ("error" in prov) {
          res.status(prov.status).json({ detail: prov.error });
          return;
        }
        nextOwnerId = prov.profileId;
        nextIsClaimed = true;
        generatedTempPassword = prov.temporaryPassword;
      }

      const explicitLocation = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
      const existingLocation = normalizeGeoLocationPoint(cur.location);
      const addressChanged =
        nextIndirizzo !== String(cur.indirizzo || "").trim() ||
        nextIndirizzo2 !== String(cur.indirizzo_2 || "").trim() ||
        nextIndirizzo3 !== String(cur.indirizzo_3 || "").trim() ||
        nextZones.join("|") !== normalizeTextArray(cur.zone).join("|");
      let nextLocation = explicitLocation || existingLocation;
      if (!explicitLocation && (!existingLocation || addressChanged)) {
        const geocoded = await geocodeAddressNominatimCore({
          indirizzo: nextIndirizzo,
          indirizzo_2: nextIndirizzo2,
          indirizzo_3: nextIndirizzo3,
          zone: nextZones,
        }).catch(() => null);
        if (geocoded) nextLocation = geocoded;
      }

      const updated = await neonQuery(
        `UPDATE aziende SET
           nome = $1,
           categorie = $2${catParam.cast},
           sottocategorie = $3${subcatParam.cast},
           zone = $4${zoneParam.cast},
           piva = $5,
           descrizione = $6,
           telefono = $7,
           tipo_telefono = $8,
           email = $9,
           pec = $10,
           indirizzo = $11,
           indirizzo_2 = $12,
           indirizzo_3 = $13,
           sito = $14,
           whatsapp = $15,
           logo_url = $16,
           foto = $17::jsonb,
           emergenze = $18,
           emergenze_weekend = $19,
           emergenze_notturno = $20,
           emergenze_telefono = $21,
           verified = $22,
           verificato = $22,
           verificata = $22,
           is_verified = $22,
           verification_status = $23,
           verified_at = $24::timestamptz,
           plan = $25,
           piano = $25,
           is_premium = $26,
           subscription_status = $27,
           attivo = $28,
           suspended = $29,
           owner_id = $30,
           is_claimed = $31,
           location = $32::jsonb
         WHERE id::text = $33
         RETURNING *`,
        [
          nextNome,
          catParam.value,
          subcatParam.value,
          zoneParam.value,
          b.piva !== undefined ? String(b.piva).trim() : cur.piva || "",
          b.descrizione !== undefined ? String(b.descrizione) : cur.descrizione || "",
          nextTelefono,
          b.tipo_telefono !== undefined ? String(b.tipo_telefono).trim() : cur.tipo_telefono || "",
          nextEmail,
          nextPec,
          nextIndirizzo,
          nextIndirizzo2,
          nextIndirizzo3,
          b.sito !== undefined ? String(b.sito).trim() : cur.sito || "",
          b.whatsapp !== undefined ? String(b.whatsapp).trim() : cur.whatsapp || "",
          nextLogoUrl,
          JSON.stringify(nextFoto),
          b.emergenze !== undefined ? Boolean(b.emergenze) : Boolean(cur.emergenze),
          b.emergenze_weekend !== undefined ? Boolean(b.emergenze_weekend) : Boolean(cur.emergenze_weekend),
          b.emergenze_notturno !== undefined ? Boolean(b.emergenze_notturno) : Boolean(cur.emergenze_notturno),
          b.emergenze_telefono !== undefined ? String(b.emergenze_telefono).trim() : cur.emergenze_telefono || "",
          nextVerified,
          nextVerificationStatus,
          nextVerifiedAt,
          nextPlan,
          nextPremium,
          nextPremium ? "active" : "none",
          nextAttivo,
          nextSuspended,
          nextOwnerId,
          nextIsClaimed,
          nextLocation ? JSON.stringify(nextLocation) : null,
          aziendaId,
        ]
      );
      const mapped = mapAziendaRow(updated.rows[0], false);
      if (b.nome !== undefined) {
        await neonQuery(`UPDATE company_reviews SET azienda_nome = $1 WHERE azienda_id::text = $2`, [nextNome, aziendaId]).catch(() => {});
      }
      const idx = db.aziende.findIndex((a) => a.id === aziendaId);
      if (idx >= 0) db.aziende[idx] = mapped;
      invalidateHeroStatsCacheExpress();

      const insertedProdotti: any[] = [];
      const seenEditProdKeys = new Set<string>();
      for (const prod of parsedProdotti) {
        const tKey = normalizeDuplicateTitleKeyCore(prod.titolo);
        if (!tKey || seenEditProdKeys.has(tKey)) continue;
        seenEditProdKeys.add(tKey);
        const isDupExisting = await findDuplicateMercatinoExpress({
          titolo: prod.titolo,
          aziendaId,
          ownerId: nextOwnerId,
          aziendaNome: nextNome,
        });
        if (isDupExisting) continue;
        const prodId = adaptIdForColumn(schemaMeta, "mercatino", "id", null, { allowNull: false, generateIfEmpty: true })!;
        const prodCatId = await resolveProductCategoryIdExpress(prod.categoria_slug);
        const prodAzId = adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", aziendaId, { allowNull: true });
        const prodOwnerId = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", nextOwnerId, { allowNull: true });
        const extProdFoto = await externalizeFotoArrayExpress(prod.foto, "admin", `noleggio/${aziendaId}`);
        const extProdImg =
          (await externalizeImageDataUrlExpress(prod.immagine_url, "admin", `noleggio/${aziendaId}`)) ||
          extProdFoto[0]?.path ||
          null;
        const prodRes = await neonQuery(
          `INSERT INTO mercatino (
             id, tipo, titolo, descrizione, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, comune, zona,
             prezzo, unita, unita_misura, modalita_prezzo, chiedi_info, iva_inclusa, stato, condizione, cauzione, disponibile, attivo, venduto,
             azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
             venditore_privato, owner_id, immagine_url, foto, created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17, $18, $19, NULL, $20, $21, FALSE,
             $22, $23, $24, $25, $26, $27, $28,
             FALSE, $29, $30, $31::jsonb, TRUE, $32::timestamptz
           )
           RETURNING *`,
          [
            prodId,
            prod.tipo,
            prod.titolo,
            prod.descrizione,
            prod.categoria,
            prod.sottocategoria,
            prodCatId,
            prod.categoria_slug,
            prod.categoria_path,
            prod.comune,
            prod.zona,
            prod.prezzo,
            prod.unita,
            prod.unita,
            prod.modalita_prezzo,
            prod.chiedi_info,
            Boolean(prod.iva_inclusa),
            prod.stato,
            prod.condizione,
            prod.disponibile,
            prod.attivo,
            prodAzId,
            nextNome,
            nextVerified,
            nextTelefono,
            prod.contatto_telefono || nextTelefono,
            prod.telefono_whatsapp || nextWhatsapp || nextTelefono,
            prod.email_contatto || nextEmail || nextPec,
            prodOwnerId,
            extProdImg,
            JSON.stringify(extProdFoto),
            nowIso(),
          ]
        );
        const mappedProd = mapMercatinoRow(prodRes.rows[0], false);
        insertedProdotti.push(mappedProd);
        db.annunci.unshift({ ...mappedProd, zona: mappedProd.zona || mappedProd.comune });
      }

      const loginUrl = resolveLoginUrl(getRequestOriginForEmail(req));
      let welcomeEmailStatus: any = null;
      if (generateCredentials && sendWelcomeEmail) {
        const emailRes = await sendWelcomeCredentialsEmail({
          to: accountEmail,
          companyName: nextNome,
          loginUrl,
          temporaryPassword: generatedTempPassword,
        });
        welcomeEmailStatus = {
          requested: true,
          sent: emailRes.ok,
          id: emailRes.id || null,
          from: emailRes.from,
          to: emailRes.to,
          error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
        };
      }

      res.json({
        ok: true,
        item: mapped,
        prodotti: insertedProdotti,
        credentials: generateCredentials
          ? {
              profile_id: nextOwnerId,
              email: accountEmail,
              temporary_password: generatedTempPassword,
              login_url: loginUrl,
              deve_cambiare_password: true,
            }
          : null,
        welcome_email: welcomeEmailStatus,
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento del profilo azienda.") });
      return;
    }
  }

  const az = db.aziende.find((a) => a.id === aziendaId);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato." });
    return;
  }
  if (b.nome !== undefined) {
    const cleanNome = String(b.nome).trim();
    if (!cleanNome) {
      res.status(400).json({ detail: "Il nome dell'azienda è obbligatorio." });
      return;
    }
    az.nome = cleanNome;
    for (const r of db.company_reviews) {
      if (r.azienda_id === aziendaId) r.azienda_nome = cleanNome;
    }
  }
  if (b.indirizzo !== undefined) {
    const cleanAddr = String(b.indirizzo).trim();
    if (!cleanAddr) {
      res.status(400).json({ detail: "L'indirizzo principale / sede legale è obbligatorio." });
      return;
    }
    (az as any).indirizzo = cleanAddr;
  }
  if (b.email !== undefined || b.email_ordinaria !== undefined) {
    const memEmail = String(b.email ?? b.email_ordinaria ?? "").trim().toLowerCase();
    if (!isValidOptionalEmailCore(memEmail)) {
      res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
      return;
    }
    (az as any).email = memEmail;
  }
  if (b.pec !== undefined || b.email_pec !== undefined) {
    const memPec = String(b.pec ?? b.email_pec ?? "").trim().toLowerCase();
    if (!isValidOptionalEmailCore(memPec)) {
      res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
      return;
    }
    (az as any).pec = memPec;
  }
  if (b.indirizzo_2 !== undefined) (az as any).indirizzo_2 = String(b.indirizzo_2).trim();
  if (b.indirizzo_3 !== undefined) (az as any).indirizzo_3 = String(b.indirizzo_3).trim();
  if (b.categorie !== undefined) az.categorie = parseArrayField(b.categorie, az.categorie);
  if (b.sottocategorie !== undefined) az.sottocategorie = parseArrayField(b.sottocategorie, az.sottocategorie || []);
  if (b.zone !== undefined) az.zone = parseArrayField(b.zone, az.zone);
  if (b.piva !== undefined) az.piva = String(b.piva).trim();
  if (b.descrizione !== undefined) az.descrizione = String(b.descrizione);
  if (b.telefono !== undefined) az.telefono = String(b.telefono).trim();
  if (b.sito !== undefined) az.sito = String(b.sito).trim();
  if (b.logo_url !== undefined || b.logo !== undefined) {
    const logoVal = b.logo_url !== undefined ? b.logo_url : b.logo;
    az.logo = logoVal ? String(logoVal).trim() : null;
  }
  if (b.foto !== undefined || b.work_photos !== undefined || b.portfolio !== undefined) {
    az.foto = normalizeJsonb(b.foto ?? b.work_photos ?? b.portfolio, [], "foto");
  }
  if (b.suspended !== undefined || b.attivo !== undefined) {
    const nextSuspended = b.suspended !== undefined ? Boolean(b.suspended) : !Boolean(b.attivo);
    az.suspended = nextSuspended;
    az.attivo = !nextSuspended;
  }
  if (b.emergenze !== undefined) az.emergenze = Boolean(b.emergenze);
  if (b.emergenze_weekend !== undefined) az.emergenze_weekend = Boolean(b.emergenze_weekend);
  if (b.emergenze_notturno !== undefined) az.emergenze_notturno = Boolean(b.emergenze_notturno);
  if (b.emergenze_telefono !== undefined) az.emergenze_telefono = String(b.emergenze_telefono).trim();
  const memVerIn = b.verified ?? b.verificata ?? b.verificato ?? b.is_verified;
  if (memVerIn !== undefined && memVerIn !== null) {
    const nextVer = Boolean(memVerIn);
    az.verified = nextVer;
    az.verificato = nextVer;
    az.verificata = nextVer;
    az.is_verified = nextVer;
    az.verification_status = nextVer ? "verificata" : "pending";
    az.verified_at = nextVer ? az.verified_at || nowIso() : null;
  }
  if (b.plan !== undefined || b.piano !== undefined || b.is_premium !== undefined) {
    const nextPlan =
      b.plan !== undefined || b.piano !== undefined
        ? String(b.plan ?? b.piano).trim().toLowerCase() === "pro"
          ? "pro"
          : "free"
        : Boolean(b.is_premium)
          ? "pro"
          : "free";
    az.plan = nextPlan;
    az.piano = nextPlan;
    az.is_premium = nextPlan === "pro";
    az.subscription_status = nextPlan === "pro" ? "active" : "none";
  }
  const explicitMemLoc = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
  if (explicitMemLoc) az.location = explicitMemLoc;

  const rawMemProdotti = Array.isArray(b.prodotti) ? b.prodotti : Array.isArray(b.products) ? b.products : [];
  const createdMemProdotti: any[] = [];
  for (let i = 0; i < rawMemProdotti.length; i++) {
    const prodCheck = parseCompanySaleProductInputCore(rawMemProdotti[i], i, {
      defaultZone: az.zone?.[0] || "",
      defaultWhatsapp: az.whatsapp || az.telefono || "",
      defaultEmail: az.email || az.pec || "",
    });
    if (prodCheck.error) {
      res.status(400).json({ detail: prodCheck.error });
      return;
    }
    if (prodCheck.data) {
      const prod = prodCheck.data;
      const prodDoc: any = {
        id: newUuidOrHex(),
        tipo: prod.tipo,
        titolo: prod.titolo,
        descrizione: prod.descrizione,
        categoria: prod.categoria,
        sottocategoria: prod.sottocategoria,
        categoria_slug: prod.categoria_slug,
        categoria_path: prod.categoria_path,
        comune: prod.comune,
        zona: prod.zona,
        prezzo: prod.prezzo,
        unita: prod.unita,
        unita_misura: prod.unita,
        modalita_prezzo: prod.modalita_prezzo,
        chiedi_info: prod.chiedi_info,
        stato: prod.stato,
        condizione: prod.condizione,
        cauzione: null,
        disponibile: prod.disponibile,
        attivo: prod.attivo,
        venduto: false,
        azienda_id: aziendaId,
        azienda_nome: az.nome,
        azienda_verified: Boolean(az.verified),
        azienda_telefono: az.telefono || "",
        contatto_telefono: prod.contatto_telefono || az.telefono || "",
        telefono_whatsapp: prod.telefono_whatsapp || az.whatsapp || az.telefono || "",
        email_contatto: prod.email_contatto || az.email || az.pec || "",
        azienda_email: prod.email_contatto || az.email || az.pec || "",
        venditore_privato: false,
        owner_id: az.owner_id || "",
        immagine_url: prod.immagine_url,
        foto: prod.foto,
        rating: 0,
        recensioni: 0,
        created_by_admin: true,
        created_at: nowIso(),
      };
      db.annunci.unshift(prodDoc);
      createdMemProdotti.push(prodDoc);
    }
  }

  res.json({ ok: true, item: cleanAzienda(az, false), prodotti: createdMemProdotti, credentials: null, welcome_email: null });
};

apiRouter.put("/admin/aziende/:azienda_id", requireAdminAccess, handleAdminUpdateAziendaExpress);
apiRouter.patch("/admin/aziende/:azienda_id", requireAdminAccess, handleAdminUpdateAziendaExpress);

apiRouter.post("/admin/aziende/:azienda_id/geocode", requireAdminAccess, async (req, res) => {
  const aziendaId = String(req.params.azienda_id || "").trim();
  const b = req.body || {};

  if (isNeonConfigured()) {
    try {
      const existing = await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
      const cur = existing.rows[0];
      if (!cur) {
        res.status(404).json({ detail: "Profilo azienda non trovato." });
        return;
      }
      const explicitLoc = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
      const nextLoc =
        explicitLoc ||
        (await geocodeAddressNominatimCore(
          {
            indirizzo: b.indirizzo !== undefined ? String(b.indirizzo) : cur.indirizzo,
            indirizzo_2: b.indirizzo_2 !== undefined ? String(b.indirizzo_2) : cur.indirizzo_2,
            indirizzo_3: b.indirizzo_3 !== undefined ? String(b.indirizzo_3) : cur.indirizzo_3,
            zone: b.zone !== undefined ? normalizeTextArray(b.zone) : normalizeTextArray(cur.zone),
          },
          undefined,
          4500
        ));
      if (!nextLoc) {
        res.status(422).json({
          detail: "Impossibile trovare le coordinate da indirizzo/zona. Verifica o imposta manualmente la posizione in Modifica.",
        });
        return;
      }
      const updated = await neonQuery(
        `UPDATE aziende SET location = $1::jsonb WHERE id::text = $2 RETURNING *`,
        [JSON.stringify(nextLoc), aziendaId]
      );
      const mapped = mapAziendaRow(updated.rows[0], false);
      const memIdx = db.aziende.findIndex((a) => a.id === aziendaId);
      if (memIdx >= 0) db.aziende[memIdx] = mapped;
      res.json({ ok: true, item: mapped, location: nextLoc });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la geolocalizzazione dell'azienda.") });
      return;
    }
  }

  const az = db.aziende.find((a) => a.id === aziendaId);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato." });
    return;
  }
  const explicitLoc = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
  const nextLoc =
    explicitLoc ||
    (await geocodeAddressNominatimCore(
      {
        indirizzo: b.indirizzo !== undefined ? String(b.indirizzo) : az.indirizzo,
        indirizzo_2: b.indirizzo_2 !== undefined ? String(b.indirizzo_2) : az.indirizzo_2,
        indirizzo_3: b.indirizzo_3 !== undefined ? String(b.indirizzo_3) : az.indirizzo_3,
        zone: b.zone !== undefined ? normalizeTextArray(b.zone) : az.zone,
      },
      undefined,
      4500
    ));
  if (!nextLoc) {
    res.status(422).json({
      detail: "Impossibile trovare le coordinate da indirizzo/zona. Verifica o imposta manualmente la posizione in Modifica.",
    });
    return;
  }
  az.location = nextLoc;
  res.json({ ok: true, item: cleanAzienda(az, false), location: nextLoc });
});

apiRouter.post("/admin/aziende/:azienda_id/send-welcome-email", requireAdminAccess, async (req, res) => {
  const aziendaId = String(req.params.azienda_id || "").trim();
  const b = req.body || {};
  const loginUrl = resolveLoginUrl(getRequestOriginForEmail(req));

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const azRes = await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
      const az = azRes.rows[0];
      if (!az) {
        res.status(404).json({ detail: "Profilo azienda non trovato." });
        return;
      }
      const targetEmail = String(b.email || az.email || az.pec || "").trim().toLowerCase();
      if (!isValidEmail(targetEmail)) {
        res.status(400).json({ detail: "Inserisci un indirizzo email valido per l'artigiano." });
        return;
      }

      const providedTempPw = String(b.temporary_password || "").trim();
      const regenerate = Boolean(b.regenerate_password);
      let tempPassword = "";
      let profileId = String(az.owner_id || "");

      if (!regenerate && providedTempPw && profileId) {
        const profRes = await neonQuery(
          `SELECT id, email, password_hash FROM profili WHERE id::text = $1 LIMIT 1`,
          [profileId]
        );
        const prof = profRes.rows[0];
        if (prof && String(prof.email || "").toLowerCase() === targetEmail && verifyPassword(providedTempPw, prof.password_hash)) {
          tempPassword = providedTempPw;
        }
      }

      if (!tempPassword) {
        const prov = await provisionArtisanProfileNeon({
          schemaMeta,
          email: targetEmail,
          nome: String(az.nome || "Azienda"),
          telefono: String(az.telefono || ""),
        });
        if ("error" in prov) {
          res.status(prov.status).json({ detail: prov.error });
          return;
        }
        profileId = prov.profileId;
        tempPassword = prov.temporaryPassword;
        const isTargetPecOnly = Boolean(az.pec && String(az.pec).trim().toLowerCase() === targetEmail && !String(az.email || "").trim());
        await neonQuery(
          isTargetPecOnly
            ? `UPDATE aziende SET owner_id = $1, is_claimed = TRUE WHERE id::text = $2`
            : `UPDATE aziende SET owner_id = $1, email = $2, is_claimed = TRUE WHERE id::text = $3`,
          isTargetPecOnly ? [profileId, aziendaId] : [profileId, targetEmail, aziendaId]
        );
      }

      const emailRes = await sendWelcomeCredentialsEmail({
        to: targetEmail,
        companyName: String(az.nome || "Azienda"),
        loginUrl,
        temporaryPassword: tempPassword,
      });

      const credentials = {
        profile_id: profileId,
        email: targetEmail,
        temporary_password: tempPassword,
        login_url: loginUrl,
        deve_cambiare_password: true,
      };
      const welcomeEmail = {
        requested: true,
        sent: emailRes.ok,
        id: emailRes.id || null,
        from: emailRes.from,
        to: emailRes.to,
        error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
      };

      if (!emailRes.ok) {
        res.status(emailRes.status || 502).json({
          ok: false,
          detail: emailRes.error || "Invio email di benvenuto non riuscito.",
          credentials,
          welcome_email: welcomeEmail,
        });
        return;
      }

      res.json({ ok: true, credentials, welcome_email: welcomeEmail });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'invio dell'email di benvenuto.") });
      return;
    }
  }

  const az = db.aziende.find((a) => a.id === aziendaId);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato." });
    return;
  }
  const targetEmail = String(b.email || az.email || "").trim().toLowerCase();
  if (!isValidEmail(targetEmail)) {
    res.status(400).json({ detail: "Inserisci un indirizzo email valido per l'artigiano." });
    return;
  }
  const providedTempPw = String(b.temporary_password || "").trim();
  const regenerate = Boolean(b.regenerate_password);
  let user = db.users.find((u) => u.id === az.owner_id || u.email.toLowerCase() === targetEmail);
  let tempPassword = "";
  if (!regenerate && providedTempPw && user && verifyPassword(providedTempPw, user.password_hash)) {
    tempPassword = providedTempPw;
  } else {
    tempPassword = generateTemporaryPassword(12);
    const pwHash = hashPassword(tempPassword);
    if (user) {
      user.password_hash = pwHash;
      user.deve_cambiare_password = true;
    } else {
      user = {
        id: newId(),
        email: targetEmail,
        password_hash: pwHash,
        name: az.nome,
        role: "azienda",
        telefono: az.telefono || "",
        deve_cambiare_password: true,
        created_at: nowIso(),
      };
      db.users.push(user);
    }
    az.owner_id = user.id;
    az.email = targetEmail;
  }
  const emailRes = await sendWelcomeCredentialsEmail({
    to: targetEmail,
    companyName: az.nome,
    loginUrl,
    temporaryPassword: tempPassword,
  });
  const credentials = {
    profile_id: user.id,
    email: targetEmail,
    temporary_password: tempPassword,
    login_url: loginUrl,
    deve_cambiare_password: true,
  };
  const welcomeEmail = {
    requested: true,
    sent: emailRes.ok,
    id: emailRes.id || null,
    from: emailRes.from,
    to: emailRes.to,
    error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
  };
  if (!emailRes.ok) {
    res.status(emailRes.status || 502).json({
      ok: false,
      detail: emailRes.error || "Invio email di benvenuto non riuscito.",
      credentials,
      welcome_email: welcomeEmail,
    });
    return;
  }
  res.json({ ok: true, credentials, welcome_email: welcomeEmail });
});

apiRouter.post("/admin/aziende/:azienda_id/send-review-request", requireAdminAccess, async (req, res) => {
  const aziendaId = String(req.params.azienda_id || "").trim();
  const b = req.body || {};
  const origin = resolveBaseAppOrigin(getRequestOriginForEmail(req));
  const reviewUrl = `${origin.replace(/\/+$/, "")}/recensione?azienda=${encodeURIComponent(aziendaId)}`;

  if (isNeonConfigured()) {
    try {
      let azRow: any = null;
      const azRes = await neonQuery(`SELECT id, nome, email, pec, suspended, attivo FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
      azRow = azRes.rows[0] || null;
      if (!azRow && aziendaId.startsWith("profilo-")) {
        const profId = aziendaId.slice("profilo-".length).trim();
        const profRes = await neonQuery(`SELECT id, name AS nome, email, suspended FROM profili WHERE id::text = $1 LIMIT 1`, [profId]);
        azRow = profRes.rows[0] || null;
      }
      if (!azRow) {
        res.status(404).json({ detail: "Profilo azienda non trovato." });
        return;
      }
      if (Boolean(azRow.suspended) || azRow.attivo === false) {
        res.status(400).json({ detail: "L'azienda non è attiva e non può ricevere richieste di recensione." });
        return;
      }
      const targetEmail = String(b.email || azRow.email || azRow.pec || "").trim().toLowerCase();
      if (!isValidEmail(targetEmail)) {
        res.status(400).json({ detail: "Nessun indirizzo email o PEC valido disponibile per questa azienda." });
        return;
      }
      const emailRes = await sendReviewRequestEmail({
        to: targetEmail,
        companyName: String(azRow.nome || "Azienda"),
        reviewUrl,
      });
      if (!emailRes.ok) {
        res.status(emailRes.status || 502).json({
          ok: false,
          configured: emailRes.status !== 503,
          detail: emailRes.error || "Invio email richiesta recensione non riuscito.",
          review_url: reviewUrl,
        });
        return;
      }
      res.json({ ok: true, to: emailRes.to, id: emailRes.id || null, review_url: reviewUrl });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'invio della richiesta recensione.") });
      return;
    }
  }

  const az = getPublicAziendeStore(true).find((a) => a.id === aziendaId) || db.aziende.find((a) => a.id === aziendaId);
  if (!az) {
    res.status(404).json({ detail: "Profilo azienda non trovato." });
    return;
  }
  const targetEmail = String(b.email || az.email || az.pec || "").trim().toLowerCase();
  if (!isValidEmail(targetEmail)) {
    res.status(400).json({ detail: "Nessun indirizzo email o PEC valido disponibile per questa azienda." });
    return;
  }
  const emailRes = await sendReviewRequestEmail({
    to: targetEmail,
    companyName: String(az.nome || "Azienda"),
    reviewUrl,
  });
  if (!emailRes.ok) {
    res.status(emailRes.status || 502).json({
      ok: false,
      configured: emailRes.status !== 503,
      detail: emailRes.error || "Invio email richiesta recensione non riuscito.",
      review_url: reviewUrl,
    });
    return;
  }
  res.json({ ok: true, to: emailRes.to, id: emailRes.id || null, review_url: reviewUrl });
});

apiRouter.delete("/admin/aziende/:azienda_id", requireAdminAccess, async (req, res) => {
  const aziendaId = String(req.params.azienda_id || "").trim();
  if (isNeonConfigured()) {
    try {
      const delRes = await neonQuery(`DELETE FROM aziende WHERE id::text = $1 RETURNING id`, [aziendaId]);
      if (!delRes.rows[0]) {
        res.status(404).json({ detail: "Profilo azienda non trovato." });
        return;
      }
      await neonQuery(`DELETE FROM company_reviews WHERE azienda_id::text = $1`, [aziendaId]).catch(() => {});
      const idx = db.aziende.findIndex((a) => a.id === aziendaId);
      if (idx >= 0) db.aziende.splice(idx, 1);
      db.company_reviews = db.company_reviews.filter((r) => r.azienda_id !== aziendaId);
      invalidateHeroStatsCacheExpress();
      res.json({ ok: true, id: aziendaId });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'eliminazione del profilo azienda.") });
      return;
    }
  }
  const idx = db.aziende.findIndex((a) => a.id === aziendaId);
  if (idx < 0) {
    res.status(404).json({ detail: "Profilo azienda non trovato." });
    return;
  }
  db.aziende.splice(idx, 1);
  db.company_reviews = db.company_reviews.filter((r) => r.azienda_id !== aziendaId);
  res.json({ ok: true, id: aziendaId });
});

// ---------- ADMIN PRIVATI (UTENTI PRIVATI) ----------

function buildPrivatoNameParts(input: { nome?: unknown; cognome?: unknown; full_name?: unknown; name?: unknown; email?: string }) {
  const rawNome = String(input.nome ?? "").trim();
  const rawCognome = String(input.cognome ?? "").trim();
  const rawFull = String(input.full_name ?? input.name ?? "").trim();
  const parts = rawFull ? rawFull.split(/\s+/).filter(Boolean) : [];
  const nome = rawNome || parts[0] || "";
  const cognome = rawCognome || (parts.length > 1 ? parts.slice(1).join(" ") : "");
  const fullName = `${nome} ${cognome}`.trim() || rawFull || (input.email ? input.email.split("@")[0] : "");
  const name = rawFull || fullName;
  return { nome, cognome, full_name: fullName, name };
}

apiRouter.get("/admin/privati", requireAdminAccess, async (req, res) => {
  const q = String(req.query.q || "").trim();
  const rawStatus = String(req.query.status || "all").trim().toLowerCase();
  const statusFilter = ["verified", "pending", "suspended"].includes(rawStatus) ? rawStatus : "all";
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const offset = Math.max(0, Number(req.query.offset || 0));

  if (isNeonConfigured()) {
    try {
      const conditions: string[] = [`LOWER(COALESCE(role, 'privato')) = 'privato'`];
      const params: any[] = [];
      let pIdx = 1;

      if (statusFilter === "verified") {
        conditions.push(
          `COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = TRUE`
        );
      } else if (statusFilter === "pending") {
        conditions.push(
          `COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = FALSE`
        );
      } else if (statusFilter === "suspended") {
        conditions.push(
          `(COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE OR COALESCE(active, TRUE) = FALSE)`
        );
      }

      if (q) {
        conditions.push(
          `(id::text ILIKE $${pIdx} OR COALESCE(name, '') ILIKE $${pIdx} OR COALESCE(nome, '') ILIKE $${pIdx} OR COALESCE(cognome, '') ILIKE $${pIdx} OR COALESCE(full_name, '') ILIKE $${pIdx} OR COALESCE(email, '') ILIKE $${pIdx} OR COALESCE(telefono, '') ILIKE $${pIdx} OR COALESCE(citta, '') ILIKE $${pIdx} OR COALESCE(provincia, '') ILIKE $${pIdx} OR COALESCE(cap, '') ILIKE $${pIdx} OR COALESCE(indirizzo, '') ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }

      const whereSql = `WHERE ${conditions.join(" AND ")}`;
      const [listRes, totalRes, countsRes] = await Promise.all([
        neonQuery(
          `SELECT * FROM profili ${whereSql} ORDER BY created_at DESC, name ASC LIMIT $${pIdx++} OFFSET $${pIdx++}`,
          [...params, limit, offset]
        ),
        neonQuery(`SELECT COUNT(*)::int AS total FROM profili ${whereSql}`, params),
        neonQuery(
          `SELECT
             COUNT(*)::int AS all_total,
             COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = TRUE)::int AS verified_total,
             COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = FALSE AND COALESCE(attivo, TRUE) = TRUE AND COALESCE(active, TRUE) = TRUE AND COALESCE(verified, verificato, FALSE) = FALSE)::int AS pending_total,
             COUNT(*) FILTER (WHERE COALESCE(suspended, FALSE) = TRUE OR COALESCE(attivo, TRUE) = FALSE OR COALESCE(active, TRUE) = FALSE)::int AS suspended_total
           FROM profili
           WHERE LOWER(COALESCE(role, 'privato')) = 'privato'`
        ),
      ]);

      const c = countsRes.rows[0] || {};
      res.json({
        items: listRes.rows.map((r) => mapProfiloRow(r)).filter(Boolean),
        total: Number(totalRes.rows[0]?.total ?? 0),
        all_total: Number(c.all_total ?? 0),
        verified_total: Number(c.verified_total ?? 0),
        pending_total: Number(c.pending_total ?? 0),
        suspended_total: Number(c.suspended_total ?? 0),
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento degli utenti privati.") });
      return;
    }
  }

  const qLow = q.toLowerCase();
  const allPrivati = db.users.filter((u) => String(u.role || "privato").toLowerCase() === "privato");
  const isSusp = (u: any) => Boolean(u.suspended) || u.attivo === false || u.active === false;
  const isVer = (u: any) => Boolean(u.verified ?? u.verificato ?? false);

  const filtered = allPrivati
    .filter((u) => {
      if (statusFilter === "verified" && (isSusp(u) || !isVer(u))) return false;
      if (statusFilter === "pending" && (isSusp(u) || isVer(u))) return false;
      if (statusFilter === "suspended" && !isSusp(u)) return false;
      if (qLow) {
        const hay = [u.id, u.name, u.nome, u.cognome, u.full_name, u.email, u.telefono, u.citta, u.provincia, u.cap, u.indirizzo]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(qLow)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));

  res.json({
    items: filtered.slice(offset, offset + limit).map((u) => cleanUser(u)),
    total: filtered.length,
    all_total: allPrivati.length,
    verified_total: allPrivati.filter((u) => !isSusp(u) && isVer(u)).length,
    pending_total: allPrivati.filter((u) => !isSusp(u) && !isVer(u)).length,
    suspended_total: allPrivati.filter((u) => isSusp(u)).length,
  });
});

apiRouter.post("/admin/privati", requireAdminAccess, async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) {
    res.status(400).json({ detail: "Inserisci un indirizzo email valido." });
    return;
  }
  const names = buildPrivatoNameParts({
    nome: b.nome,
    cognome: b.cognome,
    full_name: b.full_name,
    name: b.name,
    email,
  });
  if (!names.nome || names.full_name.length < 2) {
    res.status(400).json({ detail: "Inserisci il nome dell'utente privato (almeno 2 caratteri)." });
    return;
  }

  const telefono = String(b.telefono || "").trim();
  const citta = String(b.citta || "").trim();
  const provincia = String(b.provincia || "").trim().toUpperCase().slice(0, 10);
  const cap = String(b.cap || "").trim();
  const indirizzo = String(b.indirizzo || "").trim();
  const noteAdmin = String(b.note_admin || "").trim();
  const rawPassword = String(b.password || "").trim();
  const pwHash = rawPassword.length >= 6 ? hashPassword(rawPassword) : `!admin-${newUuidOrHex()}`;
  const createdAt = nowIso();

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const dup = await neonQuery(`SELECT id FROM profili WHERE LOWER(email) = $1 LIMIT 1`, [email]);
      if (dup.rows.length > 0) {
        res.status(400).json({ detail: "Esiste già un account con questa email." });
        return;
      }
      const id = adaptIdForColumn(schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
      const inserted = await neonQuery(
        `INSERT INTO profili (
           id, email, password_hash, name, nome, cognome, full_name, role, telefono,
           citta, provincia, cap, indirizzo, verificato, verified, attivo, active, suspended, note_admin, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, 'privato', $8,
           $9, $10, $11, $12, FALSE, FALSE, TRUE, TRUE, FALSE, $13, $14::timestamptz
         ) RETURNING *`,
        [
          id,
          email,
          pwHash,
          names.name,
          names.nome,
          names.cognome,
          names.full_name,
          telefono,
          citta,
          provincia,
          cap,
          indirizzo,
          noteAdmin,
          createdAt,
        ]
      );
      const item = mapProfiloRow(inserted.rows[0])!;
      db.users.push({ ...item, password_hash: pwHash });
      res.status(201).json({ ok: true, item });
      return;
    } catch (err: any) {
      if (String(err?.code || "") === "23505") {
        res.status(400).json({ detail: "Esiste già un account con questa email." });
        return;
      }
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante la creazione dell'utente privato.") });
      return;
    }
  }

  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(400).json({ detail: "Esiste già un account con questa email." });
    return;
  }
  const userDoc = {
    id: newId(),
    email,
    password_hash: pwHash,
    name: names.name,
    nome: names.nome,
    cognome: names.cognome,
    full_name: names.full_name,
    role: "privato" as const,
    telefono,
    citta,
    provincia,
    cap,
    indirizzo,
    verificato: false,
    verified: false,
    attivo: true,
    active: true,
    suspended: false,
    note_admin: noteAdmin,
    created_at: createdAt,
  };
  db.users.push(userDoc);
  res.status(201).json({ ok: true, item: cleanUser(userDoc) });
});

apiRouter.post("/admin/privati/import", requireAdminAccess, async (req, res) => {
  const b = req.body || {};
  const mode = String(b.mode || "upsert").toLowerCase() === "skip" ? "skip" : "upsert";
  const formatRaw = String(b.format || "auto").toLowerCase();
  const format = (["auto", "json", "csv"].includes(formatRaw) ? formatRaw : "auto") as "auto" | "json" | "csv";

  let rawRows: Array<Record<string, any>> = [];
  try {
    if (Array.isArray(b.rows)) {
      rawRows = b.rows;
    } else if (Array.isArray(b.data)) {
      rawRows = b.data;
    } else if (typeof b.data === "string" && b.data.trim()) {
      rawRows = parseImportPayload(b.data, format);
    } else {
      res.status(400).json({ detail: "Fornisci un payload JSON o CSV valido con almeno un utente privato." });
      return;
    }
  } catch (err: any) {
    res.status(400).json({ detail: err?.message || "Formato JSON/CSV non valido." });
    return;
  }

  if (rawRows.length === 0) {
    res.status(400).json({ detail: "Nessuna riga trovata da importare." });
    return;
  }
  if (rawRows.length > 500) {
    res.status(400).json({ detail: "Massimo 500 utenti privati per singola importazione." });
    return;
  }

  const errors: Array<{ row: number; email?: string; error: string }> = [];
  const preparedRows: Array<{
    rowNumber: number;
    email: string;
    nome: string;
    cognome: string;
    full_name: string;
    name: string;
    telefono: string;
    citta: string;
    provincia: string;
    cap: string;
    indirizzo: string;
    note_admin: string;
    password_hash: string;
  }> = [];
  const seenEmails = new Set<string>();

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i] || {};
    const email = String(raw.email || "").trim().toLowerCase();
    if (!isValidEmail(email)) {
      errors.push({ row: i + 1, email: email || undefined, error: "Indirizzo email mancante o non valido." });
      continue;
    }
    if (seenEmails.has(email)) {
      errors.push({ row: i + 1, email, error: "Email duplicata all'interno dello stesso file." });
      continue;
    }
    seenEmails.add(email);

    const names = buildPrivatoNameParts({
      nome: raw.nome ?? raw.first_name,
      cognome: raw.cognome ?? raw.last_name,
      full_name: raw.full_name,
      name: raw.name,
      email,
    });
    if (!names.nome && !names.full_name) {
      errors.push({ row: i + 1, email, error: "Nome mancante." });
      continue;
    }

    const rawPw = String(raw.password || "").trim();
    const pwHash = raw.password_hash
      ? String(raw.password_hash).trim()
      : rawPw
        ? hashPassword(rawPw)
        : `!imported-${newUuidOrHex()}`;

    preparedRows.push({
      rowNumber: i + 1,
      email,
      nome: names.nome,
      cognome: names.cognome,
      full_name: names.full_name,
      name: names.name,
      telefono: String(raw.telefono || raw.phone || "").trim(),
      citta: String(raw.citta || raw.city || raw.comune || "").trim(),
      provincia: String(raw.provincia || raw.prov || "").trim().toUpperCase().slice(0, 10),
      cap: String(raw.cap || raw.postal_code || "").trim(),
      indirizzo: String(raw.indirizzo || raw.address || "").trim(),
      note_admin: String(raw.note_admin || raw.note || "").trim(),
      password_hash: pwHash,
    });
  }

  if (preparedRows.length === 0) {
    res.status(400).json({
      detail: errors[0]?.error || "Nessun utente privato valido trovato nelle righe fornite.",
      errors,
    });
    return;
  }

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  const savedItems: any[] = [];

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      await withNeonTransaction(async (client) => {
        for (const r of preparedRows) {
          const existingRes = await client.query(
            `SELECT id, role FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
            [r.email]
          );
          const existing = existingRes.rows[0];
          if (existing) {
            if (String(existing.role || "privato").toLowerCase() !== "privato") {
              errors.push({
                row: r.rowNumber,
                email: r.email,
                error: "Email già associata ad un account aziendale o amministratore.",
              });
              skipped++;
              continue;
            }
            if (mode === "skip") {
              skipped++;
              continue;
            }
            const upRes = await client.query(
              `UPDATE profili
               SET name = $1,
                   nome = $2,
                   cognome = $3,
                   full_name = $4,
                   telefono = $5,
                   citta = $6,
                   provincia = $7,
                   cap = $8,
                   indirizzo = $9,
                   note_admin = CASE WHEN $10 <> '' THEN $10 ELSE note_admin END
               WHERE id::text = $11
               RETURNING *`,
              [
                r.name,
                r.nome,
                r.cognome,
                r.full_name,
                r.telefono,
                r.citta,
                r.provincia,
                r.cap,
                r.indirizzo,
                r.note_admin,
                String(existing.id),
              ]
            );
            if (upRes.rows[0]) {
              const mapped = mapProfiloRow(upRes.rows[0])!;
              savedItems.push(mapped);
            }
            updated++;
            continue;
          }

          const id = adaptIdForColumn(schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
          const createdAt = nowIso();
          const insRes = await client.query(
            `INSERT INTO profili (
               id, email, password_hash, name, nome, cognome, full_name, role, telefono,
               citta, provincia, cap, indirizzo, verificato, verified, attivo, active, suspended, note_admin, created_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, 'privato', $8,
               $9, $10, $11, $12, FALSE, FALSE, TRUE, TRUE, FALSE, $13, $14::timestamptz
             ) RETURNING *`,
            [
              id,
              r.email,
              r.password_hash,
              r.name,
              r.nome,
              r.cognome,
              r.full_name,
              r.telefono,
              r.citta,
              r.provincia,
              r.cap,
              r.indirizzo,
              r.note_admin,
              createdAt,
            ]
          );
          if (insRes.rows[0]) {
            const mapped = mapProfiloRow(insRes.rows[0])!;
            savedItems.push(mapped);
          }
          imported++;
        }
      });

      res.json({
        ok: true,
        imported,
        updated,
        skipped,
        total_rows: rawRows.length,
        errors,
        items: savedItems,
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'importazione degli utenti privati.") });
      return;
    }
  }

  for (const r of preparedRows) {
    const existing = db.users.find((u) => u.email.toLowerCase() === r.email);
    if (existing) {
      if (String(existing.role || "privato").toLowerCase() !== "privato") {
        errors.push({
          row: r.rowNumber,
          email: r.email,
          error: "Email già associata ad un account aziendale o amministratore.",
        });
        skipped++;
        continue;
      }
      if (mode === "skip") {
        skipped++;
        continue;
      }
      existing.name = r.name;
      existing.nome = r.nome;
      existing.cognome = r.cognome;
      existing.full_name = r.full_name;
      existing.telefono = r.telefono;
      existing.citta = r.citta;
      existing.provincia = r.provincia;
      existing.cap = r.cap;
      existing.indirizzo = r.indirizzo;
      if (r.note_admin) existing.note_admin = r.note_admin;
      savedItems.push(cleanUser(existing));
      updated++;
      continue;
    }
    const created = {
      id: newId(),
      email: r.email,
      password_hash: r.password_hash,
      name: r.name,
      nome: r.nome,
      cognome: r.cognome,
      full_name: r.full_name,
      role: "privato" as const,
      telefono: r.telefono,
      citta: r.citta,
      provincia: r.provincia,
      cap: r.cap,
      indirizzo: r.indirizzo,
      verificato: false,
      verified: false,
      attivo: true,
      active: true,
      suspended: false,
      note_admin: r.note_admin,
      created_at: nowIso(),
    };
    db.users.push(created);
    savedItems.push(cleanUser(created));
    imported++;
  }

  res.json({
    ok: true,
    imported,
    updated,
    skipped,
    total_rows: rawRows.length,
    errors,
    items: savedItems,
  });
});

async function updateAdminPrivatoHandler(req: express.Request, res: express.Response) {
  const privatoId = String(req.params.privato_id || "").trim();
  const b = req.body || {};

  if (isNeonConfigured()) {
    try {
      const existingRes = await neonQuery(`SELECT * FROM profili WHERE id::text = $1 LIMIT 1`, [privatoId]);
      const cur = existingRes.rows[0];
      if (!cur || String(cur.role || "privato").toLowerCase() !== "privato") {
        res.status(404).json({ detail: "Utente privato non trovato." });
        return;
      }

      const nextEmail = b.email !== undefined ? String(b.email || "").trim().toLowerCase() : String(cur.email);
      if (!isValidEmail(nextEmail)) {
        res.status(400).json({ detail: "Indirizzo email non valido." });
        return;
      }
      if (nextEmail !== String(cur.email).toLowerCase()) {
        const dup = await neonQuery(
          `SELECT id FROM profili WHERE LOWER(email) = $1 AND id::text <> $2 LIMIT 1`,
          [nextEmail, privatoId]
        );
        if (dup.rows.length > 0) {
          res.status(400).json({ detail: "Esiste già un altro account con questa email." });
          return;
        }
      }

      const curMapped = mapProfiloRow(cur)!;
      const names = buildPrivatoNameParts({
        nome: b.nome !== undefined ? b.nome : curMapped.nome,
        cognome: b.cognome !== undefined ? b.cognome : curMapped.cognome,
        full_name: b.full_name,
        name: b.name,
        email: nextEmail,
      });

      const nextVerified =
        b.verified !== undefined || b.verificato !== undefined
          ? Boolean(b.verified ?? b.verificato)
          : curMapped.verified;
      const nextSuspended =
        b.suspended !== undefined
          ? Boolean(b.suspended)
          : b.attivo !== undefined || b.active !== undefined
            ? !Boolean(b.attivo ?? b.active)
            : curMapped.suspended;
      const nextAttivo = !nextSuspended;

      const nextTelefono = b.telefono !== undefined ? String(b.telefono || "").trim() : curMapped.telefono;
      const nextCitta = b.citta !== undefined ? String(b.citta || "").trim() : curMapped.citta;
      const nextProvincia =
        b.provincia !== undefined ? String(b.provincia || "").trim().toUpperCase().slice(0, 10) : curMapped.provincia;
      const nextCap = b.cap !== undefined ? String(b.cap || "").trim() : curMapped.cap;
      const nextIndirizzo = b.indirizzo !== undefined ? String(b.indirizzo || "").trim() : curMapped.indirizzo;
      const nextNote = b.note_admin !== undefined ? String(b.note_admin || "").trim() : curMapped.note_admin;

      const updatedRes = await neonQuery(
        `UPDATE profili
         SET email = $1,
             name = $2,
             nome = $3,
             cognome = $4,
             full_name = $5,
             telefono = $6,
             citta = $7,
             provincia = $8,
             cap = $9,
             indirizzo = $10,
             note_admin = $11,
             verificato = $12,
             verified = $13,
             attivo = $14,
             active = $15,
             suspended = $16
         WHERE id::text = $17
         RETURNING *`,
        [
          nextEmail,
          names.full_name || names.name,
          names.nome,
          names.cognome,
          names.full_name,
          nextTelefono,
          nextCitta,
          nextProvincia,
          nextCap,
          nextIndirizzo,
          nextNote,
          nextVerified,
          nextVerified,
          nextAttivo,
          nextAttivo,
          nextSuspended,
          privatoId,
        ]
      );
      const item = mapProfiloRow(updatedRes.rows[0])!;
      const memIdx = db.users.findIndex((u) => u.id === privatoId);
      if (memIdx >= 0) {
        db.users[memIdx] = { ...db.users[memIdx], ...item };
      }
      res.json({ ok: true, item });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento dell'utente privato.") });
      return;
    }
  }

  const u = db.users.find((x) => x.id === privatoId && String(x.role || "privato").toLowerCase() === "privato");
  if (!u) {
    res.status(404).json({ detail: "Utente privato non trovato." });
    return;
  }
  const nextEmail = b.email !== undefined ? String(b.email || "").trim().toLowerCase() : u.email;
  if (!isValidEmail(nextEmail)) {
    res.status(400).json({ detail: "Indirizzo email non valido." });
    return;
  }
  if (nextEmail !== u.email.toLowerCase() && db.users.some((x) => x.id !== u.id && x.email.toLowerCase() === nextEmail)) {
    res.status(400).json({ detail: "Esiste già un altro account con questa email." });
    return;
  }
  const names = buildPrivatoNameParts({
    nome: b.nome !== undefined ? b.nome : u.nome,
    cognome: b.cognome !== undefined ? b.cognome : u.cognome,
    full_name: b.full_name,
    name: b.name,
    email: nextEmail,
  });
  const curVerified = Boolean(u.verified ?? u.verificato ?? false);
  const curSuspended = Boolean(u.suspended) || u.attivo === false || u.active === false;
  const nextVerified = b.verified !== undefined || b.verificato !== undefined ? Boolean(b.verified ?? b.verificato) : curVerified;
  const nextSuspended =
    b.suspended !== undefined
      ? Boolean(b.suspended)
      : b.attivo !== undefined || b.active !== undefined
        ? !Boolean(b.attivo ?? b.active)
        : curSuspended;

  u.email = nextEmail;
  u.nome = names.nome;
  u.cognome = names.cognome;
  u.full_name = names.full_name;
  u.name = names.full_name || names.name;
  if (b.telefono !== undefined) u.telefono = String(b.telefono || "").trim();
  if (b.citta !== undefined) u.citta = String(b.citta || "").trim();
  if (b.provincia !== undefined) u.provincia = String(b.provincia || "").trim().toUpperCase().slice(0, 10);
  if (b.cap !== undefined) u.cap = String(b.cap || "").trim();
  if (b.indirizzo !== undefined) u.indirizzo = String(b.indirizzo || "").trim();
  if (b.note_admin !== undefined) u.note_admin = String(b.note_admin || "").trim();
  u.verified = nextVerified;
  u.verificato = nextVerified;
  u.suspended = nextSuspended;
  u.attivo = !nextSuspended;
  u.active = !nextSuspended;
  res.json({ ok: true, item: cleanUser(u) });
}

apiRouter.put("/admin/privati/:privato_id", requireAdminAccess, updateAdminPrivatoHandler);
apiRouter.patch("/admin/privati/:privato_id", requireAdminAccess, updateAdminPrivatoHandler);

apiRouter.delete("/admin/privati/:privato_id", requireAdminAccess, async (req, res) => {
  const privatoId = String(req.params.privato_id || "").trim();

  if (isNeonConfigured()) {
    try {
      const existing = await neonQuery(`SELECT id, role FROM profili WHERE id::text = $1 LIMIT 1`, [privatoId]);
      if (!existing.rows[0] || String(existing.rows[0].role || "privato").toLowerCase() !== "privato") {
        res.status(404).json({ detail: "Utente privato non trovato." });
        return;
      }
      await neonQuery(`DELETE FROM notifiche WHERE user_id::text = $1`, [privatoId]).catch(() => {});
      await neonQuery(`DELETE FROM preferiti WHERE user_id::text = $1`, [privatoId]).catch(() => {});
      await neonQuery(`DELETE FROM preferiti_annunci WHERE user_id::text = $1`, [privatoId]).catch(() => {});
      await neonQuery(`DELETE FROM profili WHERE id::text = $1 AND LOWER(COALESCE(role, 'privato')) = 'privato'`, [privatoId]);
      const idx = db.users.findIndex((u) => u.id === privatoId);
      if (idx >= 0) db.users.splice(idx, 1);
      res.json({ ok: true, id: privatoId });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'eliminazione dell'utente privato.") });
      return;
    }
  }

  const idx = db.users.findIndex((u) => u.id === privatoId && String(u.role || "privato").toLowerCase() === "privato");
  if (idx < 0) {
    res.status(404).json({ detail: "Utente privato non trovato." });
    return;
  }
  db.users.splice(idx, 1);
  res.json({ ok: true, id: privatoId });
});

apiRouter.post("/admin/privati/:privato_id/platform-review-invite", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const privatoId = String(req.params.privato_id || "").trim();
  const origin = resolveCanonicalPublicOrigin(getRequestOriginForEmail(req));
  const expiresInDays = req.body?.expires_in_days;
  if (isNeonConfigured()) {
    const result = await handleAdminCreatePlatformReviewInvite(neonQuery, privatoId, {
      expiresInDays,
      origin,
    });
    res.status(result.status).json(result.body);
    return;
  }
  const user = db.users.find((u) => u.id === privatoId && String(u.role || "privato").toLowerCase() === "privato");
  if (!user) {
    res.status(404).json({ detail: "Utente privato non trovato." });
    return;
  }
  if (user.suspended || user.attivo === false || user.active === false) {
    res.status(400).json({ detail: "L'utente privato risulta sospeso o non attivo." });
    return;
  }
  const signed = signPlatformReviewInviteToken(user.id, normalizeInviteExpiryDays(expiresInDays));
  res.status(201).json(
    buildPlatformReviewInviteSharePayload({
      prof: user,
      token: signed.token,
      expiresAt: signed.expires_at,
      expiresInDays: signed.expires_in_days,
      origin,
    })
  );
});

apiRouter.post("/admin/privati/:privato_id/platform-review-invite/email", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const privatoId = String(req.params.privato_id || "").trim();
  const origin = resolveCanonicalPublicOrigin(getRequestOriginForEmail(req));
  const body = req.body || {};

  let prof: any = null;
  if (isNeonConfigured()) {
    const profRes = await neonQuery(
      `SELECT id, email, name, full_name, nome, cognome, role, suspended, attivo, active
       FROM profili
       WHERE id::text = $1
       LIMIT 1`,
      [privatoId]
    );
    prof = profRes.rows?.[0] || null;
  } else {
    prof =
      db.users.find(
        (u) => u.id === privatoId && String(u.role || "privato").trim().toLowerCase() === "privato"
      ) || null;
  }

  if (!prof || String(prof.role || "privato").trim().toLowerCase() !== "privato") {
    res.status(404).json({ detail: "Utente privato non trovato." });
    return;
  }
  if (Boolean(prof.suspended) || prof.attivo === false || prof.active === false) {
    res.status(400).json({ detail: "L'utente privato risulta sospeso o non attivo." });
    return;
  }
  const targetEmail = String(prof.email || "").trim().toLowerCase();
  if (!isValidEmail(targetEmail)) {
    res.status(400).json({ detail: "Questo utente non ha un indirizzo email valido." });
    return;
  }

  let reviewUrl = "";
  const providedToken = String(body?.token || "").trim();
  if (providedToken) {
    const verified = verifyPlatformReviewInviteToken(providedToken);
    if (verified.valid && verified.payload?.sub === String(prof.id).trim()) {
      reviewUrl = `${origin}/recensione-piattaforma?token=${encodeURIComponent(providedToken)}`;
    }
  }
  if (!reviewUrl) {
    if (isNeonConfigured()) {
      const created = await handleAdminCreatePlatformReviewInvite(neonQuery, privatoId, {
        expiresInDays: body?.expires_in_days,
        origin,
      });
      if (created.status >= 400 || !created.body?.review_url) {
        res.status(created.status).json(created.body);
        return;
      }
      reviewUrl = String(created.body.review_url);
    } else {
      const signed = signPlatformReviewInviteToken(
        String(prof.id),
        normalizeInviteExpiryDays(body?.expires_in_days)
      );
      reviewUrl = `${origin}/recensione-piattaforma?token=${encodeURIComponent(signed.token)}`;
    }
  }

  const rawFirst = String(prof.nome || prof.full_name || prof.name || "").trim();
  const recipientName = rawFirst && !rawFirst.includes("@") ? rawFirst.split(/\s+/)[0] : "";
  const customMessage = typeof body?.message === "string" ? body.message.trim().slice(0, 2000) : "";
  const customSubject = typeof body?.subject === "string" ? body.subject.trim().slice(0, 180) : "";

  const emailRes = await sendPlatformReviewInviteEmail({
    to: targetEmail,
    recipientName,
    reviewUrl,
    subject: customSubject || undefined,
    customMessage: customMessage || undefined,
  });

  if (!emailRes.ok) {
    res.status(emailRes.status || 502).json({
      ok: false,
      detail: emailRes.error || "Invio email non riuscito.",
      to: emailRes.to,
      from: emailRes.from,
    });
    return;
  }

  res.status(200).json({
    ok: true,
    id: emailRes.id || null,
    to: emailRes.to,
    from: emailRes.from,
    review_url: reviewUrl,
  });
});

// ---------- ADMIN MERCATINO / PRODOTTI MARKETPLACE ----------

apiRouter.get("/admin/mercatino", requireAdminAccess, async (req, res) => {
  const q = String(req.query.q || "").trim();
  const aziendaId = String(req.query.azienda_id || "").trim();
  const tipoRaw = String(req.query.tipo || "all").trim().toLowerCase();
  const tipo = ["noleggio", "usato", "nuovo", "vendita", "marketplace"].includes(tipoRaw) ? tipoRaw : "all";
  const statusRaw = String(req.query.status || "all").trim().toLowerCase();
  const statusFilter = ["active", "suspended", "sold"].includes(statusRaw) ? statusRaw : "all";
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const offset = Math.max(0, Number(req.query.offset || 0));

  if (isNeonConfigured()) {
    try {
      const conditions: string[] = [];
      const params: any[] = [];
      let pIdx = 1;

      if (tipo === "vendita" || tipo === "marketplace") {
        conditions.push(
          `(tipo IN ('vendita', 'usato', 'marketplace', 'nuovo') OR LOWER(COALESCE(condizione, '')) IN ('nuovo', 'usato')) AND LOWER(COALESCE(tipo, '')) <> 'noleggio'`
        );
      } else if (tipo === "nuovo") {
        conditions.push(
          `(tipo = 'nuovo' OR LOWER(COALESCE(condizione, '')) = 'nuovo' OR (tipo IN ('vendita', 'usato', 'marketplace') AND LOWER(COALESCE(stato, '')) = 'nuovo'))`
        );
      } else if (tipo === "usato") {
        conditions.push(
          `(tipo IN ('vendita', 'usato', 'marketplace') AND LOWER(COALESCE(condizione, '')) <> 'nuovo' AND LOWER(COALESCE(stato, '')) <> 'nuovo')`
        );
      } else if (tipo === "noleggio") {
        conditions.push(`(tipo = 'noleggio' OR tipo IS NULL OR tipo = '')`);
      }

      if (statusFilter === "active") {
        conditions.push(`COALESCE(attivo, TRUE) = TRUE AND COALESCE(disponibile, TRUE) = TRUE AND COALESCE(venduto, FALSE) = FALSE`);
      } else if (statusFilter === "suspended") {
        conditions.push(`(COALESCE(attivo, TRUE) = FALSE OR COALESCE(disponibile, TRUE) = FALSE) AND COALESCE(venduto, FALSE) = FALSE`);
      } else if (statusFilter === "sold") {
        conditions.push(`COALESCE(venduto, FALSE) = TRUE`);
      }

      if (aziendaId) {
        conditions.push(`azienda_id::text = $${pIdx++}`);
        params.push(aziendaId);
      }

      if (q) {
        conditions.push(
          `(id::text ILIKE $${pIdx} OR COALESCE(titolo, '') ILIKE $${pIdx} OR COALESCE(descrizione, '') ILIKE $${pIdx} OR COALESCE(categoria, '') ILIKE $${pIdx} OR COALESCE(sottocategoria, '') ILIKE $${pIdx} OR COALESCE(categoria_path, '') ILIKE $${pIdx} OR COALESCE(comune, '') ILIKE $${pIdx} OR COALESCE(zona, '') ILIKE $${pIdx} OR COALESCE(azienda_nome, '') ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.map((c) => `m.${c}`).join(" AND ")}` : "";
      const schemaMeta = await getNeonSchemaMeta().catch(() => null);
      const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
      const [listRes, totalRes, countsRes] = await Promise.all([
        neonQuery(
          `SELECT m.*,
                  COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), az.whatsapp, az.telefono, '')::text AS telefono_whatsapp,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS email_contatto,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), az.email, '')::text AS azienda_email
           FROM mercatino m
           LEFT JOIN aziende az ON m.azienda_id IS NOT NULL AND az.id::text = m.azienda_id::text
           ${whereSql}
           ORDER BY ${mercOrderCreated} DESC, m.titolo ASC
           LIMIT $${pIdx++} OFFSET $${pIdx++}`,
          [...params, limit, offset]
        ),
        neonQuery(`SELECT COUNT(*)::int AS total FROM mercatino m ${whereSql}`, params),
        neonQuery(
          `SELECT
             COUNT(*)::int AS all_total,
             COUNT(*) FILTER (WHERE COALESCE(attivo, TRUE) = TRUE AND COALESCE(disponibile, TRUE) = TRUE AND COALESCE(venduto, FALSE) = FALSE)::int AS active_total,
             COUNT(*) FILTER (WHERE (COALESCE(attivo, TRUE) = FALSE OR COALESCE(disponibile, TRUE) = FALSE) AND COALESCE(venduto, FALSE) = FALSE)::int AS suspended_total,
             COUNT(*) FILTER (WHERE COALESCE(venduto, FALSE) = TRUE)::int AS sold_total
           FROM mercatino`
        ),
      ]);

      const c = countsRes.rows[0] || {};
      res.json({
        items: listRes.rows.map((r) => mapMercatinoRow(r, false)),
        total: Number(totalRes.rows[0]?.total ?? 0),
        all_total: Number(c.all_total ?? 0),
        active_total: Number(c.active_total ?? 0),
        suspended_total: Number(c.suspended_total ?? 0),
        sold_total: Number(c.sold_total ?? 0),
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento dei prodotti marketplace.") });
      return;
    }
  }

  const qLow = q.toLowerCase();
  const filtered = db.annunci.filter((a) => {
    if (aziendaId && String(a.azienda_id || "") !== aziendaId) return false;
    const isSold = Boolean(a.venduto);
    const isActive = a.attivo !== false && !isSold;
    const isNuovo =
      a.tipo === "nuovo" ||
      String(a.condizione || "").toLowerCase() === "nuovo" ||
      (a.tipo !== "noleggio" && String(a.stato || "").toLowerCase() === "nuovo");
    if ((tipo === "vendita" || tipo === "marketplace") && String(a.tipo || "").toLowerCase() === "noleggio") return false;
    if (tipo === "nuovo" && !isNuovo) return false;
    if (tipo === "usato" && (a.tipo === "noleggio" || isNuovo)) return false;
    if (tipo === "noleggio" && a.tipo !== "noleggio") return false;
    if (statusFilter === "active" && !isActive) return false;
    if (statusFilter === "suspended" && (isActive || isSold)) return false;
    if (statusFilter === "sold" && !isSold) return false;
    if (
      qLow &&
      !a.id.toLowerCase().includes(qLow) &&
      !a.titolo.toLowerCase().includes(qLow) &&
      !(a.descrizione || "").toLowerCase().includes(qLow) &&
      !(a.categoria || "").toLowerCase().includes(qLow) &&
      !(a.zona || "").toLowerCase().includes(qLow) &&
      !(a.azienda_nome || "").toLowerCase().includes(qLow)
    ) {
      return false;
    }
    return true;
  });

  const activeTotal = db.annunci.filter((a) => a.attivo !== false && !a.venduto).length;
  const soldTotal = db.annunci.filter((a) => Boolean(a.venduto)).length;
  const suspendedTotal = db.annunci.length - activeTotal - soldTotal;
  res.json({
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    all_total: db.annunci.length,
    active_total: activeTotal,
    suspended_total: suspendedTotal,
    sold_total: soldTotal,
  });
});

apiRouter.post("/admin/mercatino/upload-foto", requireAdminAccess, handleAnyUpload, async (req, res) => {
  const rawFiles = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
  const files = rawFiles.filter((f) => ["files", "file", "foto"].includes(f.fieldname) || rawFiles.length > 0).slice(0, 10);
  if (files.length === 0) {
    res.status(400).json({ detail: "Seleziona almeno una foto da caricare." });
    return;
  }
  const normalizedMimes: string[] = [];
  for (const f of files) {
    const resolvedMime = resolveUploadedImageMime(f.mimetype, f.originalname);
    if (!resolvedMime) {
      res.status(400).json({ detail: `Formato non supportato per ${f.originalname || "il file"}: usa JPG, PNG o WEBP.` });
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      res.status(400).json({ detail: `Il file ${f.originalname || ""} supera i 5 MB consentiti.` });
      return;
    }
    normalizedMimes.push(resolvedMime);
  }

  const rawAz = String(req.query.azienda_id || (req.body as any)?.azienda_id || "general").trim();
  const safeAz = rawAz.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general";
  const prefix = `noleggio/${safeAz}`;

  try {
    const uploaded: Array<{ id: string; path: string; storage_path: string; filename: string; created_at: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const entry = await storeUploadedFilePersistent("admin", prefix, f.buffer, normalizedMimes[i], f.originalname || `noleggio-${i + 1}.jpg`, true);
      uploaded.push({
        id: entry.id,
        path: `/api/files/${entry.path}`,
        storage_path: entry.path,
        filename: entry.filename,
        created_at: entry.created_at,
      });
    }
    res.status(201).json({ ok: true, files: uploaded });
  } catch (err: any) {
    res.status(500).json({ detail: sanitizePgError(err, "Errore durante il caricamento delle foto su file_blobs.") });
  }
});

apiRouter.post("/admin/mercatino", requireAdminAccess, async (req, res) => {
  const b = req.body || {};
  const titolo = String(b.titolo || "").trim();
  if (!titolo) {
    res.status(400).json({ detail: "Il titolo del prodotto è obbligatorio." });
    return;
  }

  const condRaw = String(b.condizione ?? b.stato ?? "").trim().toLowerCase();
  const tipoRaw = String(b.tipo || (condRaw ? (condRaw === "usato" ? "usato" : "nuovo") : "usato")).trim().toLowerCase();
  const tipo =
    tipoRaw === "noleggio"
      ? "noleggio"
      : tipoRaw === "nuovo" || condRaw === "nuovo"
        ? "nuovo"
        : "usato";
  const isNoleggio = tipo === "noleggio";
  const condizione = isNoleggio ? null : tipo === "nuovo" ? "nuovo" : normalizeProductCondizione(b.condizione ?? b.stato, "usato");
  if (b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
    const rawStr = String(b.prezzo).trim().toLowerCase();
    const isTrattativaKeyword = ["chiedi info", "chiedi_info", "trattativa", "trattativa riservata", "su richiesta", "info", "da concordare", "n/d"].includes(rawStr);
    if (!isTrattativaKeyword) {
      const pNum = Number(b.prezzo);
      if (!Number.isFinite(pNum) || pNum < 0) {
        res.status(400).json({ detail: "Inserisci un prezzo valido." });
        return;
      }
    }
  }
  const pricing = normalizeNoleggioPricingCore({
    tipo,
    prezzo: b.prezzo,
    unita: b.unita,
    unita_misura: b.unita_misura,
    modalita_prezzo: b.modalita_prezzo,
    chiedi_info: b.chiedi_info,
    iva_inclusa: b.iva_inclusa,
  });
  const prezzo = pricing.prezzo;
  const defaultCat = isNoleggio ? "Edilizia" : "Vendita & Usato";

  const catFields = buildResolvedAnnuncioCategoryFields(b.categoria || defaultCat, b.sottocategoria, b.categoria_slug);
  const categoria = catFields.categoria || defaultCat;
  const sottocategoria = catFields.sottocategoria;
  const categoriaSlug = catFields.categoria_slug;
  const categoriaPath = catFields.categoria_path;
  let comune = String(b.comune || b.zona || "").trim();
  let zona = String(b.zona || b.comune || "").trim();
  const descrizione = String(b.descrizione || "").trim();
  const unita = pricing.unita;
  const stato = isNoleggio
    ? (b.stato ? String(b.stato).trim() : null)
    : condizione === "nuovo"
      ? "Nuovo"
      : String(b.stato || "Buono").trim();
  const cauzioneRaw = b.cauzione !== undefined && b.cauzione !== null && b.cauzione !== "" ? Number(b.cauzione) : null;
  const cauzione = cauzioneRaw !== null && Number.isFinite(cauzioneRaw) ? cauzioneRaw : null;
  const attivo = b.attivo !== undefined ? Boolean(b.attivo) : true;
  const disponibile = b.disponibile !== undefined ? Boolean(b.disponibile) : attivo;
  const venduto = Boolean(b.venduto);
  const venditorePrivato = Boolean(b.venditore_privato);
  const rawAziendaId = venditorePrivato ? null : normalizeNullableId(b.azienda_id);
  let aziendaNome = String(b.azienda_nome || "").trim();
  let aziendaVerified = Boolean(b.azienda_verified);
  let aziendaTelefono = String(b.azienda_telefono || b.contatto_telefono || "").trim();
  let contattoTelefono = String(b.contatto_telefono || b.azienda_telefono || "").trim();
  let telefonoWhatsapp = String(b.telefono_whatsapp ?? b.whatsapp ?? "").trim();
  let emailContatto = String(b.email_contatto ?? b.azienda_email ?? "").trim().toLowerCase();
  let rawOwnerId = normalizeNullableId(b.owner_id);

  const isDupAdmin = await findDuplicateMercatinoExpress({
    titolo,
    aziendaId: rawAziendaId,
    ownerId: rawOwnerId,
    aziendaNome,
  });
  if (isDupAdmin) {
    res.status(409).json({ detail: `Esiste già una voce "${titolo}" per questa azienda.` });
    return;
  }

  const blobFolder = `noleggio/${String(rawAziendaId || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general"}`;
  const foto = isNeonConfigured()
    ? await externalizeFotoArrayExpress(b.foto, rawOwnerId || "admin", blobFolder)
    : normalizeJsonb(b.foto, [], "foto");
  const immagineUrl = isNeonConfigured()
    ? (await externalizeImageDataUrlExpress(b.immagine_url, rawOwnerId || "admin", blobFolder)) || foto[0]?.path || null
    : b.immagine_url
      ? String(b.immagine_url).trim()
      : foto[0]?.path || null;
  const schemaMeta = isNeonConfigured() ? await getNeonSchemaMeta() : null;
  const id = adaptIdForColumn(schemaMeta, "mercatino", "id", b.id, { allowNull: false, generateIfEmpty: true })!;
  const createdAt = nowIso();

  if (isNeonConfigured()) {
    try {
      const categoriaId = await resolveProductCategoryIdExpress(categoriaSlug);
      if (rawAziendaId && !venditorePrivato) {
        const azRes = await neonQuery(`SELECT * FROM aziende WHERE id::text = $1 LIMIT 1`, [rawAziendaId]);
        if (azRes.rows[0]) {
          const azRow = azRes.rows[0];
          if (!aziendaNome) aziendaNome = String(azRow.nome || "");
          aziendaVerified = Boolean(azRow.is_verified ?? azRow.verificata ?? azRow.verified);
          if (!aziendaTelefono) aziendaTelefono = String(azRow.telefono || "");
          if (!contattoTelefono) contattoTelefono = String(azRow.telefono || "");
          if (!telefonoWhatsapp) telefonoWhatsapp = String(azRow.whatsapp || azRow.telefono || "").trim();
          if (!emailContatto) emailContatto = String(azRow.email || "").trim().toLowerCase();
          if (!comune && Array.isArray(azRow.zone) && azRow.zone[0]) comune = String(azRow.zone[0] || "").trim();
          if (!zona && Array.isArray(azRow.zone) && azRow.zone[0]) zona = String(azRow.zone[0] || "").trim();
          if (!rawOwnerId) rawOwnerId = normalizeNullableId(azRow.owner_id);
        }
      }
      if (!telefonoWhatsapp) telefonoWhatsapp = contattoTelefono || aziendaTelefono;
      const aziendaIdParam = venditorePrivato
        ? null
        : adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", rawAziendaId, { allowNull: true });
      const ownerIdParam = adaptIdForColumn(schemaMeta, "mercatino", "owner_id", rawOwnerId, { allowNull: true });

      const inserted = await neonQuery(
        `INSERT INTO mercatino (
           id, tipo, titolo, descrizione, categoria, sottocategoria,
           categoria_id, categoria_slug, categoria_path, comune, zona,
           prezzo, unita, unita_misura, modalita_prezzo, chiedi_info, iva_inclusa, stato, condizione, cauzione, disponibile, attivo, venduto,
           azienda_id, azienda_nome, azienda_verified, azienda_telefono, contatto_telefono, telefono_whatsapp, email_contatto,
           venditore_privato, owner_id, immagine_url, foto, created_by_admin, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11,
           $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23,
           $24, $25, $26, $27, $28, $29, $30,
           $31, $32, $33, $34::jsonb, TRUE, $35::timestamptz
         )
         RETURNING *`,
        [
          id,
          tipo,
          titolo,
          descrizione,
          categoria,
          sottocategoria,
          categoriaId,
          categoriaSlug,
          categoriaPath,
          comune,
          zona,
          prezzo,
          unita,
          unita,
          pricing.modalita_prezzo,
          pricing.chiedi_info,
          pricing.iva_inclusa,
          stato,
          condizione,
          cauzione,
          disponibile,
          attivo,
          venduto,
          aziendaIdParam,
          aziendaNome,
          venditorePrivato ? false : aziendaVerified,
          aziendaTelefono,
          contattoTelefono,
          telefonoWhatsapp,
          emailContatto,
          venditorePrivato,
          ownerIdParam,
          immagineUrl,
          JSON.stringify(foto),
          createdAt,
        ]
      );
      const mapped = mapMercatinoRow(inserted.rows[0], false);
      db.annunci.unshift({ ...mapped, zona: mapped.zona || mapped.comune });
      res.status(201).json({ ok: true, item: mapped });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'inserimento del prodotto.") });
      return;
    }
  }

  let ownerId = rawOwnerId || "";
  const aziendaId = rawAziendaId || "";
  if (aziendaId && !venditorePrivato) {
    const az = db.aziende.find((a) => a.id === aziendaId);
    if (az) {
      if (!aziendaNome) aziendaNome = az.nome;
      aziendaVerified = Boolean(az.verified);
      if (!aziendaTelefono) aziendaTelefono = az.telefono || "";
      if (!contattoTelefono) contattoTelefono = az.telefono || "";
      if (!telefonoWhatsapp) telefonoWhatsapp = az.whatsapp || az.telefono || "";
      if (!emailContatto) emailContatto = (az.email || "").toLowerCase();
      if (!comune && Array.isArray(az.zone) && az.zone[0]) comune = String(az.zone[0] || "").trim();
      if (!zona && Array.isArray(az.zone) && az.zone[0]) zona = String(az.zone[0] || "").trim();
      if (!ownerId) ownerId = az.owner_id || "";
    }
  }
  if (!telefonoWhatsapp) telefonoWhatsapp = contattoTelefono || aziendaTelefono;

  const doc: any = {
    id,
    tipo,
    titolo,
    descrizione,
    categoria,
    sottocategoria,
    categoria_slug: categoriaSlug,
    categoria_path: categoriaPath,
    comune,
    zona,
    prezzo,
    unita,
    unita_misura: unita,
    modalita_prezzo: pricing.modalita_prezzo,
    chiedi_info: pricing.chiedi_info,
    iva_inclusa: pricing.iva_inclusa,
    stato,
    condizione,
    cauzione,
    disponibile,
    attivo,
    venduto,
    azienda_id: venditorePrivato ? "" : aziendaId,
    azienda_nome: aziendaNome,
    azienda_verified: venditorePrivato ? false : aziendaVerified,
    azienda_telefono: aziendaTelefono,
    contatto_telefono: contattoTelefono,
    telefono_whatsapp: telefonoWhatsapp,
    email_contatto: emailContatto,
    azienda_email: emailContatto,
    venditore_privato: venditorePrivato,
    owner_id: ownerId,
    immagine_url: immagineUrl,
    foto,
    rating: 0,
    recensioni: 0,
    created_by_admin: true,
    created_at: createdAt,
  };
  db.annunci.unshift(doc);
  res.status(201).json({ ok: true, item: doc });
});

apiRouter.put("/admin/mercatino/:annuncio_id", requireAdminAccess, async (req, res) => {
  const annuncioId = String(req.params.annuncio_id || "").trim();
  const b = req.body || {};

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      const existing = await neonQuery(`SELECT * FROM mercatino WHERE id::text = $1 LIMIT 1`, [annuncioId]);
      if (!existing.rows[0]) {
        res.status(404).json({ detail: "Prodotto non trovato." });
        return;
      }
      const cur = existing.rows[0];
      const nextTitolo = b.titolo !== undefined ? String(b.titolo).trim() : cur.titolo;
      if (!nextTitolo) {
        res.status(400).json({ detail: "Il titolo del prodotto è obbligatorio." });
        return;
      }
      const nextTipoRaw = b.tipo !== undefined ? String(b.tipo).trim().toLowerCase() : String(cur.tipo || "noleggio");
      const nextCondRaw = b.condizione !== undefined ? String(b.condizione || "").trim().toLowerCase() : String(cur.condizione || "").trim().toLowerCase();
      const nextTipo =
        nextTipoRaw === "noleggio"
          ? "noleggio"
          : nextTipoRaw === "nuovo" || (["vendita", "usato", "marketplace"].includes(nextTipoRaw) && nextCondRaw === "nuovo")
            ? "nuovo"
            : "usato";
      const nextCondizione =
        nextTipo === "noleggio"
          ? null
          : nextTipo === "nuovo"
            ? "nuovo"
            : normalizeProductCondizione(b.condizione ?? b.stato ?? cur.condizione ?? cur.stato, "usato");
      if (nextTipo !== "noleggio" && b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
        const rawStr = String(b.prezzo).trim().toLowerCase();
        const isTrattativaKeyword = ["chiedi info", "chiedi_info", "trattativa", "trattativa riservata", "su richiesta", "info", "da concordare", "n/d"].includes(rawStr);
        if (!isTrattativaKeyword) {
          const pNum = Number(b.prezzo);
          if (!Number.isFinite(pNum) || pNum < 0) {
            res.status(400).json({ detail: "Prezzo non valido." });
            return;
          }
        }
      }
      const hasExplicitSalePrice =
        b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "";
      const nextIvaInclusa =
        b.iva_inclusa !== undefined
          ? normalizeIvaInclusaCore(b.iva_inclusa, false)
          : normalizeIvaInclusaCore(cur.iva_inclusa, false);
      const pricing =
        nextTipo === "noleggio"
          ? normalizeNoleggioPricingCore({
              tipo: "noleggio",
              prezzo: b.prezzo !== undefined ? b.prezzo : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info" ? null : cur.prezzo,
              unita: b.unita !== undefined ? b.unita : cur.unita,
              unita_misura: b.unita_misura !== undefined ? b.unita_misura : cur.unita_misura,
              modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : cur.modalita_prezzo,
              chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : cur.chiedi_info,
              iva_inclusa: nextIvaInclusa,
            })
          : normalizeNoleggioPricingCore({
              tipo: nextTipo,
              prezzo:
                b.prezzo !== undefined
                  ? b.prezzo
                  : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info"
                    ? null
                    : cur.prezzo,
              modalita_prezzo:
                b.modalita_prezzo !== undefined
                  ? b.modalita_prezzo
                  : hasExplicitSalePrice && b.chiedi_info !== true
                    ? "fisso"
                    : cur.modalita_prezzo,
              chiedi_info:
                b.chiedi_info !== undefined
                  ? b.chiedi_info
                  : hasExplicitSalePrice
                    ? false
                    : cur.chiedi_info,
              iva_inclusa: nextIvaInclusa,
            });
      const nextPrezzo = pricing.prezzo;
      const nextAttivo = b.attivo !== undefined ? Boolean(b.attivo) : Boolean(cur.attivo ?? true);
      const nextDisponibile =
        b.disponibile !== undefined
          ? Boolean(b.disponibile)
          : b.attivo !== undefined
            ? Boolean(b.attivo)
            : Boolean(cur.disponibile ?? true);
      const nextVenduto = b.venduto !== undefined ? Boolean(b.venduto) : Boolean(cur.venduto);
      const nextVenditorePrivato =
        b.venditore_privato !== undefined ? Boolean(b.venditore_privato) : Boolean(cur.venditore_privato);
      let nextAziendaId =
        b.azienda_id !== undefined ? normalizeNullableId(b.azienda_id) : normalizeNullableId(cur.azienda_id);
      let nextAziendaNome = b.azienda_nome !== undefined ? String(b.azienda_nome || "").trim() : String(cur.azienda_nome || "");
      let nextAziendaVerified =
        b.azienda_verified !== undefined ? Boolean(b.azienda_verified) : Boolean(cur.azienda_verified);
      let nextContattoTel =
        b.contatto_telefono !== undefined ? String(b.contatto_telefono || "").trim() : String(cur.contatto_telefono || "");
      let nextAzTel =
        b.azienda_telefono !== undefined ? String(b.azienda_telefono || "").trim() : String(cur.azienda_telefono || "");
      let nextWhatsapp =
        b.telefono_whatsapp !== undefined
          ? String(b.telefono_whatsapp || "").trim()
          : b.whatsapp !== undefined
            ? String(b.whatsapp || "").trim()
            : String(cur.telefono_whatsapp || "");
      let nextEmailContatto =
        b.email_contatto !== undefined
          ? String(b.email_contatto || "").trim().toLowerCase()
          : b.azienda_email !== undefined
            ? String(b.azienda_email || "").trim().toLowerCase()
            : String(cur.email_contatto || "").trim().toLowerCase();

      if (nextAziendaId && !nextVenditorePrivato && (b.azienda_id !== undefined || !nextWhatsapp || !nextEmailContatto)) {
        const azRes = await neonQuery(`SELECT nome, is_verified, verificata, verified, telefono, whatsapp, email FROM aziende WHERE id::text = $1 LIMIT 1`, [
          nextAziendaId,
        ]);
        if (azRes.rows[0]) {
          const azRow = azRes.rows[0];
          if (b.azienda_id !== undefined) {
            if (b.azienda_nome === undefined || !nextAziendaNome) nextAziendaNome = String(azRow.nome || "");
            nextAziendaVerified = Boolean(azRow.is_verified ?? azRow.verificata ?? azRow.verified);
            if (!nextAzTel) nextAzTel = String(azRow.telefono || "");
            if (!nextContattoTel) nextContattoTel = String(azRow.telefono || "");
          }
          if (!nextWhatsapp) nextWhatsapp = String(azRow.whatsapp || azRow.telefono || "").trim();
          if (!nextEmailContatto) nextEmailContatto = String(azRow.email || "").trim().toLowerCase();
        }
      }
      if (!nextWhatsapp) nextWhatsapp = nextContattoTel || nextAzTel;
      if (nextVenditorePrivato) {
        nextAziendaId = null;
        nextAziendaVerified = false;
      }
      if (
        normalizeDuplicateTitleKeyCore(nextTitolo) !== normalizeDuplicateTitleKeyCore(cur.titolo) ||
        String(nextAziendaId || "") !== String(cur.azienda_id || "")
      ) {
        const isDupAdminEdit = await findDuplicateMercatinoExpress({
          titolo: nextTitolo,
          aziendaId: nextAziendaId,
          ownerId: cur.owner_id,
          aziendaNome: nextAziendaNome,
          excludeId: annuncioId,
        });
        if (isDupAdminEdit) {
          res.status(409).json({ detail: `Esiste già una voce "${nextTitolo}" per questa azienda.` });
          return;
        }
      }
      const nextAziendaIdParam = nextVenditorePrivato
        ? null
        : adaptIdForColumn(schemaMeta, "mercatino", "azienda_id", nextAziendaId, { allowNull: true });

      const nextUnita = pricing.unita;
      const editBlobFolder = `noleggio/${String(nextAziendaId || "general").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "general"}`;
      const nextFoto = await externalizeFotoArrayExpress(
        b.foto !== undefined ? b.foto : cur.foto || [],
        cur.owner_id || "admin",
        editBlobFolder
      );
      const rawNextImg =
        b.immagine_url !== undefined ? (b.immagine_url ? String(b.immagine_url).trim() : null) : cur.immagine_url || null;
      const nextImmagineUrl =
        (await externalizeImageDataUrlExpress(rawNextImg, cur.owner_id || "admin", editBlobFolder)) ||
        nextFoto[0]?.path ||
        null;
      const nextComune = b.comune !== undefined ? String(b.comune).trim() : b.zona !== undefined ? String(b.zona).trim() : cur.comune || "";
      const nextZona = b.zona !== undefined ? String(b.zona).trim() : b.comune !== undefined ? String(b.comune).trim() : cur.zona || nextComune;
      const nextCauzione =
        b.cauzione !== undefined
          ? b.cauzione === null || b.cauzione === ""
            ? null
            : Number(b.cauzione)
          : cur.cauzione;

      const defaultCat = nextTipo === "noleggio" ? "Edilizia" : "Vendita & Usato";
      const catInput = b.categoria !== undefined ? String(b.categoria).trim() : cur.categoria || defaultCat;
      const subInput = b.sottocategoria !== undefined ? (b.sottocategoria ? String(b.sottocategoria).trim() : null) : cur.sottocategoria;
      const slugInput =
        b.categoria_slug !== undefined
          ? b.categoria_slug
          : b.categoria === undefined && b.sottocategoria === undefined
            ? cur.categoria_slug
            : "";
      const catFields = buildResolvedAnnuncioCategoryFields(catInput, subInput, slugInput);
      const nextCatId = catFields.categoria_slug
        ? await resolveProductCategoryIdExpress(catFields.categoria_slug)
        : null;
      const nextStato =
        nextTipo === "noleggio"
          ? (b.stato !== undefined ? (b.stato ? String(b.stato).trim() : null) : cur.stato)
          : nextCondizione === "nuovo"
            ? "Nuovo"
            : (b.stato !== undefined ? (b.stato ? String(b.stato).trim() : "Buono") : (cur.stato === "Nuovo" ? "Buono" : cur.stato || "Buono"));

      const updated = await neonQuery(
        `UPDATE mercatino SET
           tipo = $1,
           titolo = $2,
           descrizione = $3,
           categoria = $4,
           sottocategoria = $5,
           categoria_id = $6,
           categoria_slug = $7,
           categoria_path = $8,
           comune = $9,
           zona = $10,
           prezzo = $11,
           unita = $12,
           unita_misura = $12,
           modalita_prezzo = $13,
           chiedi_info = $14,
           iva_inclusa = $15,
           stato = $16,
           condizione = $17,
           cauzione = $18,
           disponibile = $19,
           attivo = $20,
           venduto = $21,
           azienda_id = $22,
           azienda_nome = $23,
           azienda_verified = $24,
           azienda_telefono = $25,
           contatto_telefono = $26,
           telefono_whatsapp = $27,
           email_contatto = $28,
           venditore_privato = $29,
           immagine_url = $30,
           foto = $31::jsonb
         WHERE id::text = $32
         RETURNING *`,
        [
          nextTipo,
          nextTitolo,
          b.descrizione !== undefined ? String(b.descrizione) : cur.descrizione || "",
          catFields.categoria || defaultCat,
          catFields.sottocategoria,
          nextCatId,
          catFields.categoria_slug,
          catFields.categoria_path,
          nextComune,
          nextZona,
          nextPrezzo,
          nextUnita,
          pricing.modalita_prezzo,
          pricing.chiedi_info,
          pricing.iva_inclusa,
          nextStato,
          nextCondizione,
          nextCauzione,
          nextDisponibile,
          nextAttivo,
          nextVenduto,
          nextAziendaIdParam,
          nextAziendaNome,
          nextAziendaVerified,
          nextAzTel,
          nextContattoTel,
          nextWhatsapp,
          nextEmailContatto,
          nextVenditorePrivato,
          nextImmagineUrl,
          JSON.stringify(nextFoto),
          annuncioId,
        ]
      );
      const mapped = mapMercatinoRow(updated.rows[0], false);
      const idx = db.annunci.findIndex((x) => x.id === annuncioId);
      if (idx >= 0) db.annunci[idx] = { ...db.annunci[idx], ...mapped };
      res.json({ ok: true, item: mapped });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento del prodotto.") });
      return;
    }
  }

  const item: any = db.annunci.find((x) => x.id === annuncioId);
  if (!item) {
    res.status(404).json({ detail: "Prodotto non trovato." });
    return;
  }
  if (b.titolo !== undefined) {
    const nextT = String(b.titolo).trim();
    if (!nextT) {
      res.status(400).json({ detail: "Il titolo del prodotto è obbligatorio." });
      return;
    }
    item.titolo = nextT;
  }
  if (b.tipo !== undefined || b.condizione !== undefined) {
    const tRaw = String(b.tipo ?? item.tipo ?? "noleggio").trim().toLowerCase();
    const cRaw = String(b.condizione ?? "").trim().toLowerCase();
    item.tipo = tRaw === "noleggio" ? "noleggio" : tRaw === "nuovo" || cRaw === "nuovo" ? "nuovo" : "usato";
    item.condizione = item.tipo === "noleggio" ? null : item.tipo === "nuovo" ? "nuovo" : normalizeProductCondizione(b.condizione ?? b.stato ?? item.condizione, "usato");
  }
  if (b.descrizione !== undefined) item.descrizione = String(b.descrizione);
  if (b.categoria !== undefined || b.sottocategoria !== undefined || b.categoria_slug !== undefined) {
    const catFields = buildResolvedAnnuncioCategoryFields(
      b.categoria !== undefined ? b.categoria : item.categoria,
      b.sottocategoria !== undefined ? b.sottocategoria : item.sottocategoria,
      b.categoria_slug !== undefined ? b.categoria_slug : item.categoria_slug
    );
    item.categoria = catFields.categoria || item.categoria;
    item.sottocategoria = catFields.sottocategoria;
    item.categoria_slug = catFields.categoria_slug;
    item.categoria_path = catFields.categoria_path;
  }
  if (b.comune !== undefined || b.zona !== undefined) {
    const zVal = String(b.comune ?? b.zona).trim();
    item.comune = zVal;
    item.zona = zVal;
  }
  if (b.iva_inclusa !== undefined) {
    item.iva_inclusa = normalizeIvaInclusaCore(b.iva_inclusa, false);
  }
  if (item.tipo === "noleggio") {
    const pricing = normalizeNoleggioPricingCore({
      tipo: "noleggio",
      prezzo: b.prezzo !== undefined ? b.prezzo : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info" ? null : item.prezzo,
      unita: b.unita !== undefined ? b.unita : item.unita,
      unita_misura: b.unita_misura !== undefined ? b.unita_misura : item.unita_misura,
      modalita_prezzo: b.modalita_prezzo !== undefined ? b.modalita_prezzo : item.modalita_prezzo,
      chiedi_info: b.chiedi_info !== undefined ? b.chiedi_info : item.chiedi_info,
      iva_inclusa: item.iva_inclusa,
    });
    item.prezzo = pricing.prezzo;
    item.unita = pricing.unita;
    item.unita_misura = pricing.unita;
    item.modalita_prezzo = pricing.modalita_prezzo;
    item.chiedi_info = pricing.chiedi_info;
    item.iva_inclusa = pricing.iva_inclusa;
  } else {
    if (b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "") {
      const p = Number(b.prezzo);
      if (!Number.isFinite(p) || p < 0) {
        res.status(400).json({ detail: "Prezzo non valido." });
        return;
      }
    }
    const hasExplicitSalePrice = b.prezzo !== undefined && b.prezzo !== null && String(b.prezzo).trim() !== "";
    const pricing = normalizeNoleggioPricingCore({
      tipo: item.tipo,
      prezzo:
        b.prezzo !== undefined
          ? b.prezzo
          : b.chiedi_info === true || b.modalita_prezzo === "chiedi_info"
            ? null
            : item.prezzo,
      modalita_prezzo:
        b.modalita_prezzo !== undefined
          ? b.modalita_prezzo
          : hasExplicitSalePrice && b.chiedi_info !== true
            ? "fisso"
            : item.modalita_prezzo,
      chiedi_info:
        b.chiedi_info !== undefined
          ? b.chiedi_info
          : hasExplicitSalePrice
            ? false
            : item.chiedi_info,
      iva_inclusa: item.iva_inclusa,
    });
    item.prezzo = pricing.prezzo;
    item.unita = pricing.unita;
    item.unita_misura = pricing.unita;
    item.modalita_prezzo = pricing.modalita_prezzo;
    item.chiedi_info = pricing.chiedi_info;
    item.iva_inclusa = pricing.iva_inclusa;
  }
  if (b.stato !== undefined) item.stato = b.stato ? String(b.stato).trim() : null;
  if (b.cauzione !== undefined) {
    item.cauzione = b.cauzione === null || b.cauzione === "" ? null : Number(b.cauzione);
  }
  if (b.attivo !== undefined) item.attivo = Boolean(b.attivo);
  if (b.disponibile !== undefined) item.disponibile = Boolean(b.disponibile);
  else if (b.attivo !== undefined) item.disponibile = Boolean(b.attivo);
  if (b.venduto !== undefined) item.venduto = Boolean(b.venduto);
  if (b.venditore_privato !== undefined) item.venditore_privato = Boolean(b.venditore_privato);
  if (b.azienda_id !== undefined) item.azienda_id = String(b.azienda_id || "").trim();
  if (b.azienda_nome !== undefined) item.azienda_nome = String(b.azienda_nome || "").trim();
  if (b.contatto_telefono !== undefined) item.contatto_telefono = String(b.contatto_telefono || "").trim();
  if (b.azienda_telefono !== undefined) item.azienda_telefono = String(b.azienda_telefono || "").trim();
  if (b.telefono_whatsapp !== undefined || b.whatsapp !== undefined) {
    item.telefono_whatsapp = String(b.telefono_whatsapp ?? b.whatsapp ?? "").trim();
  }
  if (b.email_contatto !== undefined || b.azienda_email !== undefined) {
    item.email_contatto = String(b.email_contatto ?? b.azienda_email ?? "").trim().toLowerCase();
    item.azienda_email = item.email_contatto;
  }
  if (b.azienda_id !== undefined && item.azienda_id && !item.venditore_privato) {
    const az = db.aziende.find((a) => a.id === item.azienda_id);
    if (az) {
      if (b.azienda_nome === undefined || !item.azienda_nome) item.azienda_nome = az.nome;
      item.azienda_verified = Boolean(az.verified);
      if (!item.azienda_telefono) item.azienda_telefono = az.telefono || "";
      if (!item.contatto_telefono) item.contatto_telefono = az.telefono || "";
      if (!item.telefono_whatsapp) item.telefono_whatsapp = az.whatsapp || az.telefono || "";
      if (!item.email_contatto) item.email_contatto = (az.email || "").toLowerCase();
    }
  }
  if (item.venditore_privato) {
    item.azienda_id = "";
    item.azienda_verified = false;
  }
  if (b.immagine_url !== undefined) item.immagine_url = b.immagine_url ? String(b.immagine_url).trim() : null;
  if (b.foto !== undefined) item.foto = normalizeJsonb(b.foto, [], "foto");
  res.json({ ok: true, item });
});

apiRouter.delete("/admin/mercatino/:annuncio_id", requireAdminAccess, async (req, res) => {
  const annuncioId = String(req.params.annuncio_id || "").trim();
  if (isNeonConfigured()) {
    try {
      const delRes = await neonQuery(`DELETE FROM mercatino WHERE id::text = $1 RETURNING id`, [annuncioId]);
      if (!delRes.rows[0]) {
        res.status(404).json({ detail: "Prodotto non trovato." });
        return;
      }
      const idx = db.annunci.findIndex((x) => x.id === annuncioId);
      if (idx >= 0) db.annunci.splice(idx, 1);
      res.json({ ok: true, id: annuncioId });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'eliminazione del prodotto.") });
      return;
    }
  }
  const idx = db.annunci.findIndex((x) => x.id === annuncioId);
  if (idx < 0) {
    res.status(404).json({ detail: "Prodotto non trovato." });
    return;
  }
  db.annunci.splice(idx, 1);
  res.json({ ok: true, id: annuncioId });
});

// ---------- ADMIN COMPANY REVIEWS (NEON / MEMORY) ----------

apiRouter.get("/admin/company-reviews", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const q = String(req.query.q || "").trim();
  const aziendaId = String(req.query.azienda_id || "").trim();
  const statusRaw = String(req.query.status || "all").trim().toLowerCase();
  const statusFilter = ["active", "inactive"].includes(statusRaw) ? statusRaw : "all";
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const offset = Math.max(0, Number(req.query.offset || 0));

  if (isNeonConfigured()) {
    try {
      const conditions: string[] = [];
      const params: any[] = [];
      let pIdx = 1;

      if (aziendaId) {
        conditions.push(`cr.azienda_id::text = $${pIdx++}`);
        params.push(aziendaId);
      }
      if (statusFilter === "active") {
        conditions.push(`COALESCE(cr.is_active, TRUE) = TRUE`);
      } else if (statusFilter === "inactive") {
        conditions.push(`COALESCE(cr.is_active, TRUE) = FALSE`);
      }
      if (q) {
        conditions.push(
          `(COALESCE(cr.author_name, '') ILIKE $${pIdx} OR COALESCE(cr.comment, '') ILIKE $${pIdx} OR COALESCE(cr.location, '') ILIKE $${pIdx} OR COALESCE(cr.service_category, '') ILIKE $${pIdx} OR COALESCE(cr.azienda_nome, '') ILIKE $${pIdx})`
        );
        params.push(`%${q}%`);
        pIdx++;
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const baseScopeCond = aziendaId ? `WHERE azienda_id::text = $1` : "";
      const baseScopeParams = aziendaId ? [aziendaId] : [];
      const [listRes, totalRes, countsRes] = await Promise.all([
        neonQuery(
          `SELECT cr.id, cr.azienda_id, COALESCE(NULLIF(BTRIM(cr.azienda_nome), ''), a.nome) AS azienda_nome,
                  cr.author_name, cr.author_meta, cr.avatar_url, cr.rating, cr.comment, cr.positiva,
                  cr.location, cr.service_category, cr.period_label, cr.is_active, cr.created_at
           FROM company_reviews cr
           LEFT JOIN aziende a ON a.id::text = cr.azienda_id::text
           ${whereSql}
           ORDER BY cr.created_at DESC
           LIMIT $${pIdx++} OFFSET $${pIdx++}`,
          [...params, limit, offset]
        ),
        neonQuery(`SELECT COUNT(*)::int AS total FROM company_reviews cr ${whereSql}`, params),
        neonQuery(
          `SELECT
             COUNT(*)::int AS all_total,
             COUNT(*) FILTER (WHERE COALESCE(is_active, TRUE) = TRUE)::int AS active_total,
             COUNT(*) FILTER (WHERE COALESCE(is_active, TRUE) = FALSE)::int AS inactive_total,
             COALESCE(ROUND(AVG(rating) FILTER (WHERE COALESCE(is_active, TRUE) = TRUE)::numeric, 1), 0)::float AS average_rating
           FROM company_reviews ${baseScopeCond}`,
          baseScopeParams
        ),
      ]);
      const c = countsRes.rows[0] || {};
      res.json({
        items: listRes.rows.map((r) => mapCompanyReviewRow(r)),
        total: Number(totalRes.rows[0]?.total ?? 0),
        all_total: Number(c.all_total ?? 0),
        active_total: Number(c.active_total ?? 0),
        inactive_total: Number(c.inactive_total ?? 0),
        average_rating: Number(c.average_rating ?? 0),
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento delle recensioni.") });
      return;
    }
  }

  const qLow = q.toLowerCase();
  const scoped = [...db.company_reviews]
    .filter((r) => !aziendaId || r.azienda_id === aziendaId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const filtered = scoped.filter((r) => {
    if (statusFilter === "active" && !r.is_active) return false;
    if (statusFilter === "inactive" && r.is_active) return false;
    if (qLow) {
      const hay = `${r.author_name} ${r.comment} ${r.location || ""} ${r.service_category || ""} ${r.azienda_nome || ""}`.toLowerCase();
      if (!hay.includes(qLow)) return false;
    }
    return true;
  });
  const activeOnly = scoped.filter((r) => r.is_active);
  const avg =
    activeOnly.length > 0
      ? Math.round((activeOnly.reduce((s, r) => s + r.rating, 0) / activeOnly.length) * 10) / 10
      : 0;

  res.json({
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    all_total: scoped.length,
    active_total: activeOnly.length,
    inactive_total: scoped.length - activeOnly.length,
    average_rating: avg,
  });
});

apiRouter.post("/admin/company-reviews", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const check = parseIncomingReviewInput(b);
  if ("error" in check && check.error) {
    res.status(400).json({ detail: check.error });
    return;
  }
  const rev = check.data!;
  const aziendaId = normalizeNullableId(b.azienda_id);
  let aziendaNome = b.azienda_nome ? String(b.azienda_nome).trim() : null;

  if (isNeonConfigured()) {
    try {
      const schemaMeta = await getNeonSchemaMeta();
      if (aziendaId && !aziendaNome) {
        const azRes = await neonQuery(`SELECT nome FROM aziende WHERE id::text = $1 LIMIT 1`, [aziendaId]);
        if (azRes.rows[0]?.nome) aziendaNome = String(azRes.rows[0].nome).trim();
      }
      const safeAvatarUrl =
        rev.source === "google"
          ? null
          : await externalizeImageDataUrlExpress(
              rev.avatar_url,
              "admin",
              `reviews/${aziendaId || "general"}`,
              "avatar.webp"
            );
      const useAutoId = isIntegerColumn(schemaMeta, "company_reviews", "id");
      const hasSourceCol = Boolean(schemaMeta?.company_reviews?.source);
      const cols = [
        ...(useAutoId ? [] : ["id"]),
        "azienda_id",
        "azienda_nome",
        "author_name",
        "author_meta",
        "avatar_url",
        "rating",
        "comment",
        "positiva",
        "location",
        "service_category",
        "period_label",
        ...(hasSourceCol ? ["source"] : []),
        "is_active",
        "created_at",
      ];
      const params: any[] = [
        ...(useAutoId ? [] : [newUuidOrHex()]),
        aziendaId,
        aziendaNome,
        rev.author_name,
        rev.author_meta,
        safeAvatarUrl,
        rev.rating,
        rev.comment,
        rev.positiva,
        rev.location,
        rev.service_category,
        rev.period_label,
        ...(hasSourceCol ? [rev.source || "google"] : []),
        rev.is_active,
        rev.created_at,
      ];
      const vals = params.map((_, i) =>
        i === params.length - 1 ? `$${i + 1}::timestamptz` : `$${i + 1}`
      );
      const inserted = await neonQuery(
        `INSERT INTO company_reviews (${cols.join(", ")})
         VALUES (${vals.join(", ")})
         RETURNING *`,
        params
      );
      if (aziendaId) {
        await recomputeAziendaRatingNeon(aziendaId);
      }
      res.status(201).json({ ok: true, item: mapCompanyReviewRow(inserted.rows[0]) });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante il salvataggio della recensione su Neon.") });
      return;
    }
  }

  if (aziendaId && !aziendaNome) {
    const az = db.aziende.find((a) => a.id === aziendaId);
    if (az) aziendaNome = az.nome;
  }
  const doc = {
    id: newUuidOrHex(),
    azienda_id: aziendaId,
    azienda_nome: aziendaNome,
    ...rev,
  };
  db.company_reviews.unshift(doc);
  if (aziendaId) {
    recomputeAziendaRating(aziendaId);
  }
  res.status(201).json({ ok: true, item: doc });
});

async function updateCompanyReviewHandler(req: express.Request, res: express.Response) {
  res.setHeader("Cache-Control", "no-store");
  const reviewId = String(req.params.review_id || "").trim();
  const b = req.body || {};
  const rawRatingInput = b.rating ?? b.voto ?? b.stelle ?? b.punteggio ?? b.stars;

  if (isNeonConfigured()) {
    try {
      const existing = await neonQuery(`SELECT * FROM company_reviews WHERE id::text = $1 LIMIT 1`, [reviewId]);
      if (!existing.rows[0]) {
        res.status(404).json({ detail: "Recensione non trovata." });
        return;
      }
      const cur = existing.rows[0];
      const nextAuthor = b.author_name !== undefined ? String(b.author_name).trim() : String(cur.author_name || "").trim();
      if (nextAuthor.length < 2) {
        res.status(400).json({ detail: "Il nome dell'autore è obbligatorio." });
        return;
      }
      const nextComment = b.comment !== undefined ? String(b.comment).trim() : String(cur.comment || "").trim();
      if (nextComment.length < 3) {
        res.status(400).json({ detail: "Il testo della recensione è obbligatorio." });
        return;
      }
      const nextRating =
        rawRatingInput !== undefined
          ? parseReviewRatingValue(rawRatingInput)
          : parseReviewRatingValue(cur.rating);
      if (nextRating === null || !Number.isInteger(nextRating) || nextRating < 1 || nextRating > 5) {
        res.status(400).json({ detail: "La valutazione deve essere compresa tra 1 e 5 stelle." });
        return;
      }
      const nextAziendaId = b.azienda_id !== undefined ? normalizeNullableId(b.azienda_id) : normalizeNullableId(cur.azienda_id);
      let nextAziendaNome =
        b.azienda_nome !== undefined
          ? b.azienda_nome
            ? String(b.azienda_nome).trim()
            : null
          : cur.azienda_nome || null;
      if (nextAziendaId && (!nextAziendaNome || b.azienda_id !== undefined)) {
        const azRes = await neonQuery(`SELECT nome FROM aziende WHERE id::text = $1 LIMIT 1`, [nextAziendaId]);
        if (azRes.rows[0]?.nome) nextAziendaNome = String(azRes.rows[0].nome).trim();
      }
      const nextAuthorMeta =
        b.author_meta !== undefined ? (b.author_meta ? String(b.author_meta).trim() : null) : cur.author_meta || null;
      const rawNextAvatarUrl =
        b.avatar_url !== undefined ? (b.avatar_url ? String(b.avatar_url).trim() : null) : cur.avatar_url || null;
      const nextAvatarUrl = await externalizeImageDataUrlExpress(
        rawNextAvatarUrl,
        "admin",
        `reviews/${nextAziendaId || "general"}`,
        "avatar.webp"
      );
      const nextPositiva =
        b.positiva !== undefined ? (b.positiva ? String(b.positiva).trim() : null) : cur.positiva || null;
      const nextLocation =
        b.location !== undefined ? (b.location ? String(b.location).trim() : null) : cur.location || null;
      const nextCategory =
        b.service_category !== undefined
          ? b.service_category
            ? String(b.service_category).trim()
            : null
          : cur.service_category || null;
      const nextPeriodLabel =
        b.period_label !== undefined ? (b.period_label ? String(b.period_label).trim() : null) : cur.period_label || null;
      const nextIsActive = b.is_active !== undefined ? Boolean(b.is_active) : cur.is_active !== false;
      const nextCreatedAt =
        b.created_at !== undefined && String(b.created_at).trim()
          ? normalizeReviewCreatedAt(b.created_at)
          : cur.created_at instanceof Date
            ? cur.created_at.toISOString()
            : String(cur.created_at || nowIso());

      const updated = await neonQuery(
        `UPDATE company_reviews SET
           azienda_id = $1,
           azienda_nome = $2,
           author_name = $3,
           author_meta = $4,
           avatar_url = $5,
           rating = $6,
           comment = $7,
           positiva = $8,
           location = $9,
           service_category = $10,
           period_label = $11,
           is_active = $12,
           created_at = $13::timestamptz
         WHERE id::text = $14
         RETURNING *`,
        [
          nextAziendaId,
          nextAziendaNome,
          nextAuthor,
          nextAuthorMeta,
          nextAvatarUrl,
          nextRating,
          nextComment,
          nextPositiva,
          nextLocation,
          nextCategory,
          nextPeriodLabel,
          nextIsActive,
          nextCreatedAt,
          reviewId,
        ]
      );
      if (cur.azienda_id && cur.azienda_id !== nextAziendaId) {
        await recomputeAziendaRatingNeon(cur.azienda_id);
      }
      if (nextAziendaId) {
        await recomputeAziendaRatingNeon(nextAziendaId);
      }
      res.json({ ok: true, item: mapCompanyReviewRow(updated.rows[0]) });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'aggiornamento della recensione.") });
      return;
    }
  }

  const idx = db.company_reviews.findIndex((r) => r.id === reviewId);
  if (idx < 0) {
    res.status(404).json({ detail: "Recensione non trovata." });
    return;
  }
  const cur = db.company_reviews[idx];
  const nextAuthor = b.author_name !== undefined ? String(b.author_name).trim() : cur.author_name;
  const nextComment = b.comment !== undefined ? String(b.comment).trim() : cur.comment;
  const nextRating =
    rawRatingInput !== undefined
      ? parseReviewRatingValue(rawRatingInput)
      : parseReviewRatingValue(cur.rating);
  if (nextAuthor.length < 2) {
    res.status(400).json({ detail: "Il nome dell'autore è obbligatorio." });
    return;
  }
  if (nextComment.length < 3) {
    res.status(400).json({ detail: "Il testo della recensione è obbligatorio." });
    return;
  }
  if (nextRating === null || !Number.isInteger(nextRating) || nextRating < 1 || nextRating > 5) {
    res.status(400).json({ detail: "La valutazione deve essere compresa tra 1 e 5 stelle." });
    return;
  }
  const nextAziendaId = b.azienda_id !== undefined ? normalizeNullableId(b.azienda_id) : cur.azienda_id;
  let nextAziendaNome =
    b.azienda_nome !== undefined ? (b.azienda_nome ? String(b.azienda_nome).trim() : null) : cur.azienda_nome;
  if (nextAziendaId && (!nextAziendaNome || b.azienda_id !== undefined)) {
    const az = db.aziende.find((a) => a.id === nextAziendaId);
    if (az) nextAziendaNome = az.nome;
  }
  const nextDoc = {
    ...cur,
    azienda_id: nextAziendaId,
    azienda_nome: nextAziendaNome,
    author_name: nextAuthor,
    author_meta: b.author_meta !== undefined ? (b.author_meta ? String(b.author_meta).trim() : null) : cur.author_meta,
    avatar_url: b.avatar_url !== undefined ? (b.avatar_url ? String(b.avatar_url).trim() : null) : cur.avatar_url,
    rating: nextRating,
    comment: nextComment,
    positiva: b.positiva !== undefined ? (b.positiva ? String(b.positiva).trim() : null) : cur.positiva,
    location: b.location !== undefined ? (b.location ? String(b.location).trim() : null) : cur.location,
    service_category:
      b.service_category !== undefined
        ? b.service_category
          ? String(b.service_category).trim()
          : null
        : cur.service_category,
    period_label: b.period_label !== undefined ? (b.period_label ? String(b.period_label).trim() : null) : cur.period_label,
    is_active: b.is_active !== undefined ? Boolean(b.is_active) : cur.is_active,
    created_at:
      b.created_at !== undefined && String(b.created_at).trim()
        ? normalizeReviewCreatedAt(b.created_at)
        : cur.created_at,
  };
  db.company_reviews[idx] = nextDoc;
  if (cur.azienda_id && cur.azienda_id !== nextAziendaId) {
    recomputeAziendaRating(cur.azienda_id);
  }
  if (nextAziendaId) {
    recomputeAziendaRating(nextAziendaId);
  }
  res.json({ ok: true, item: nextDoc });
}

apiRouter.patch("/admin/company-reviews/:review_id", requireAdminAccess, updateCompanyReviewHandler);
apiRouter.put("/admin/company-reviews/:review_id", requireAdminAccess, updateCompanyReviewHandler);

apiRouter.delete("/admin/company-reviews/:review_id", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const reviewId = String(req.params.review_id || "").trim();
  if (isNeonConfigured()) {
    try {
      const delRes = await neonQuery(`DELETE FROM company_reviews WHERE id::text = $1 RETURNING id, azienda_id`, [reviewId]);
      if (!delRes.rows[0]) {
        res.status(404).json({ detail: "Recensione non trovata." });
        return;
      }
      if (delRes.rows[0].azienda_id) {
        await recomputeAziendaRatingNeon(delRes.rows[0].azienda_id);
      }
      res.json({ ok: true, id: reviewId });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'eliminazione della recensione.") });
      return;
    }
  }

  const idx = db.company_reviews.findIndex((r) => r.id === reviewId);
  if (idx < 0) {
    res.status(404).json({ detail: "Recensione non trovata." });
    return;
  }
  const removed = db.company_reviews[idx];
  db.company_reviews.splice(idx, 1);
  if (removed?.azienda_id) {
    recomputeAziendaRating(removed.azienda_id);
  }
  res.json({ ok: true, id: reviewId });
});

apiRouter.post("/admin/init-schema", requireAdminAccess, async (_req, res) => {
  if (!isNeonConfigured()) {
    res.status(400).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  try {
    await ensureNeonSchema();
    res.json({ ok: true, message: "Schema Neon verificato e tabelle pronte." });
  } catch (err: any) {
    res.status(500).json({ detail: sanitizePgError(err, "Impossibile inizializzare le tabelle su Neon.") });
  }
});

// Gestione completa categorie e sottocategorie (servizi & marketplace) sincronizzata con Neon DB
apiRouter.get("/admin/categories", requireAdminAccess, async (req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminGetCategories(neonQuery, String(req.query?.scope || "all"));
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
});

apiRouter.post("/admin/categories/sync", requireAdminAccess, async (_req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminSyncServiceCategories(neonQuery);
  if (result.status >= 200 && result.status < 300) {
    invalidateCategorieCache();
  }
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
});

apiRouter.post("/admin/categories", requireAdminAccess, async (req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminCreateCategory(neonQuery, req.body || {});
  if (result.status >= 200 && result.status < 300) {
    invalidateCategorieCache();
  }
  res.status(result.status).json(result.body);
});

apiRouter.patch("/admin/categories/:domain/:kind/:id(*)", requireAdminAccess, async (req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminUpdateCategory(
    neonQuery,
    String(req.params.domain || ""),
    String(req.params.kind || ""),
    String(req.params.id || ""),
    req.body || {}
  );
  if (result.status >= 200 && result.status < 300) {
    invalidateCategorieCache();
  }
  res.status(result.status).json(result.body);
});

apiRouter.put("/admin/categories/:domain/:kind/:id(*)", requireAdminAccess, async (req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminUpdateCategory(
    neonQuery,
    String(req.params.domain || ""),
    String(req.params.kind || ""),
    String(req.params.id || ""),
    req.body || {}
  );
  if (result.status >= 200 && result.status < 300) {
    invalidateCategorieCache();
  }
  res.status(result.status).json(result.body);
});

apiRouter.delete("/admin/categories/:domain/:kind/:id(*)", requireAdminAccess, async (req, res) => {
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminDeleteCategory(
    neonQuery,
    String(req.params.domain || ""),
    String(req.params.kind || ""),
    String(req.params.id || ""),
    {
      action: String(req.query?.action || req.body?.action || "block"),
      reassign_to: String(req.query?.reassign_to || req.body?.reassign_to || ""),
    }
  );
  if (result.status >= 200 && result.status < 300) {
    invalidateCategorieCache();
  }
  res.status(result.status).json(result.body);
});

// Gestione admin inviti recensione diretta tramite link WhatsApp
apiRouter.get("/admin/aziende/:azienda_id/review-invites", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminListReviewInvites(neonQuery, String(req.params.azienda_id || ""));
  res.status(result.status).json(result.body);
});

apiRouter.post("/admin/aziende/:azienda_id/review-invites", requireAdminAccess, async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const origin = resolveCanonicalPublicOrigin(getRequestOriginForEmail(req));
  const createdBy = req.user?.email || "admin";
  const result = await handleAdminCreateReviewInvite(
    neonQuery,
    String(req.params.azienda_id || ""),
    req.body || {},
    { origin, createdBy }
  );
  res.status(result.status).json(result.body);
});

apiRouter.delete("/admin/review-invites/:invite_id", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!isNeonConfigured()) {
    res.status(503).json({ detail: "Variabile NEON_DATABASE_URL non impostata sul server." });
    return;
  }
  const result = await handleAdminRevokeReviewInvite(neonQuery, String(req.params.invite_id || ""));
  res.status(result.status).json(result.body);
});

apiRouter.post("/admin/preview", requireAdminAccess, (req, res) => {
  const table = String(req.body?.table || "").trim();
  const format = (req.body?.format || "auto") as "auto" | "json" | "csv";
  const rawData = String(req.body?.data || "");

  if (!isAllowedImportTable(table)) {
    res.status(400).json({ detail: "Tabella di destinazione non consentita." });
    return;
  }

  try {
    const parsedRows = parseImportPayload(rawData, format);
    if (parsedRows.length === 0) {
      res.status(400).json({ detail: "Nessuna riga trovata nei dati incollati." });
      return;
    }
    const previewRows = parsedRows.slice(0, 10).map((r, idx) => {
      try {
        return normalizeImportRow(table, r);
      } catch (e: any) {
        throw new Error(`Riga ${idx + 1}: ${e?.message || "dati non validi"}`);
      }
    });
    res.json({
      total_detected: parsedRows.length,
      preview: previewRows,
    });
  } catch (err: any) {
    res.status(400).json({ detail: err?.message || "Impossibile analizzare i dati incollati." });
  }
});

apiRouter.post("/admin/import", requireAdminAccess, async (req, res) => {
  const b = req.body || {};
  const isBulkTableImport = Boolean(b.table && b.data !== undefined);

  if (isBulkTableImport) {
    const table = String(b.table || "").trim();
    const format = (b.format || "auto") as "auto" | "json" | "csv";
    const mode = b.mode === "skip" ? "skip" : "upsert";
    const rawData = String(b.data || "");

    if (!isAllowedImportTable(table)) {
      res.status(400).json({ detail: "Tabella di destinazione non consentita." });
      return;
    }
    if (!isNeonConfigured()) {
      res.status(400).json({ detail: "Database Neon non configurato. Imposta NEON_DATABASE_URL sul server." });
      return;
    }

    try {
      const parsedRows = parseImportPayload(rawData, format);
      const rowOverrides =
        b.row_overrides && typeof b.row_overrides === "object" && !Array.isArray(b.row_overrides)
          ? b.row_overrides
          : undefined;
      const result = await importRowsIntoNeon(table, parsedRows, mode, rowOverrides);
      if (table === "recensioni") {
        const affectedAziendaIds = Array.from(
          new Set(parsedRows.map((r: any) => String(r?.azienda_id || "").trim()).filter(Boolean))
        );
        for (const azId of affectedAziendaIds) {
          await recomputeAziendaRatingNeon(azId).catch(() => {});
        }
      }
      if (table === "aziende") {
        invalidateHeroStatsCacheExpress();
      }
      res.json({
        ok: true,
        table,
        ...result,
      });
    } catch (err: any) {
      const status = err?.code ? 500 : 400;
      res.status(status).json({
        detail: err?.code ? sanitizePgError(err, "Errore durante l'importazione su Neon.") : err?.message || "Errore nei dati da importare.",
      });
    }
    return;
  }

  // Importazione singola artigiano con link di attivazione (48h) e invio tramite Resend
  const nomeDitta = String(b.nome_ditta ?? b.nome ?? "").trim();
  const email = String(b.email || "").trim().toLowerCase();
  const pec = String(b.pec ?? b.email_pec ?? "").trim().toLowerCase();
  const categoria = String(b.categoria || "").trim();
  const citta = String(b.citta || "").trim();
  const recensioniRaw = normalizeJsonb(b.recensioni, [], "array");
  const catsForReviews = categoria
    ? categoria.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
    : ["Altri Servizi"];
  const parsedArtReviews: Array<{
    author_name: string;
    author_meta: string | null;
    avatar_url: string | null;
    rating: number;
    comment: string;
    positiva: string | null;
    location: string | null;
    service_category: string | null;
    period_label: string | null;
    source: string;
    is_active: boolean;
    created_at: string;
  }> = [];
  for (let i = 0; i < recensioniRaw.length; i++) {
    const rawRev = recensioniRaw[i];
    const normalized = parseIncomingReviewInput(
      typeof rawRev === "string"
        ? {
            author_name: "Cliente",
            rating: extractStarRatingFromText(rawRev),
            comment: rawRev,
            source: "google",
          }
        : {
            author_name: rawRev?.author_name || rawRev?.autore || rawRev?.client_name || "",
            author_meta: rawRev?.author_meta,
            avatar_url: rawRev?.avatar_url,
            rating: rawRev?.rating ?? rawRev?.voto ?? rawRev?.stelle ?? rawRev?.punteggio ?? rawRev?.stars,
            comment: rawRev?.comment || rawRev?.commento || rawRev?.testo || "",
            positiva: rawRev?.positiva,
            location: rawRev?.location || citta || null,
            service_category: rawRev?.service_category || catsForReviews[0] || null,
            period_label: rawRev?.period_label,
            source: rawRev?.source,
            is_active: rawRev?.is_active !== undefined ? rawRev.is_active : true,
            created_at: rawRev?.created_at,
          },
      i
    );
    if ("error" in normalized && normalized.error) {
      res.status(400).json({ detail: normalized.error });
      return;
    }
    if (normalized.data) parsedArtReviews.push(normalized.data);
  }

  let rawProdotti: any[] = [];
  if (Array.isArray(b.prodotti)) {
    rawProdotti = b.prodotti;
  } else if (Array.isArray(b.catalogo)) {
    rawProdotti = b.catalogo;
  } else if (typeof b.prodotti === "string" && b.prodotti.trim()) {
    try {
      rawProdotti = parseImportPayload(b.prodotti, "auto");
    } catch (parseErr: any) {
      res.status(400).json({ detail: parseErr?.message || "Formato catalogo prodotti non valido." });
      return;
    }
  }
  const prodottiNormalizzati: NormalizedMarketplaceProduct[] = rawProdotti
    .map((p) => normalizeMarketplaceProductInput(p))
    .filter((p): p is NormalizedMarketplaceProduct => Boolean(p));

  if (prodottiNormalizzati.length > 1000) {
    res.status(400).json({ detail: "Massimo 1000 prodotti per singola importazione." });
    return;
  }

  if (!nomeDitta) {
    res.status(400).json({ detail: "Il nome della ditta è obbligatorio." });
    return;
  }
  if (!isValidOptionalEmailCore(email)) {
    res.status(400).json({ detail: "Indirizzo Email ordinaria non valido." });
    return;
  }
  if (!isValidOptionalEmailCore(pec)) {
    res.status(400).json({ detail: "Indirizzo Email PEC non valido." });
    return;
  }
  const accountEmail = email || pec;
  if (!isValidEmail(accountEmail)) {
    res.status(400).json({ detail: "Inserisci almeno un indirizzo Email ordinaria o PEC valido per l'artigiano." });
    return;
  }
  if (!isNeonConfigured()) {
    res.status(400).json({ detail: "Database Neon non configurato. Imposta NEON_DATABASE_URL sul server." });
    return;
  }

  try {
    await ensureNeonSchema();
    const schemaMeta = await getNeonSchemaMeta();

    const resetToken = crypto.randomUUID();
    const resetTokenScadenza = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    const txResult = await withNeonTransaction(async (client) => {
      const existingProf = await client.query(
        `SELECT id, role FROM profili WHERE LOWER(email) = $1 LIMIT 1`,
        [accountEmail]
      );
      if (existingProf.rows[0] && String(existingProf.rows[0].role || "").toLowerCase() === "admin") {
        throw Object.assign(new Error("Non è possibile associare o sovrascrivere un account amministratore."), {
          statusCode: 400,
        });
      }

      const artigianoRes = await client.query(
        `INSERT INTO artigiani (
           nome_ditta, email, pec, categoria, citta, recensioni,
           deve_cambiare_password, reset_token, reset_token_scadenza
         ) VALUES (
           $1, $2, $3, $4, $5, $6::jsonb,
           TRUE, $7, $8::timestamptz
         )
         ON CONFLICT (email) DO UPDATE SET
           nome_ditta = EXCLUDED.nome_ditta,
           pec = EXCLUDED.pec,
           categoria = EXCLUDED.categoria,
           citta = EXCLUDED.citta,
           recensioni = EXCLUDED.recensioni,
           deve_cambiare_password = TRUE,
           reset_token = EXCLUDED.reset_token,
           reset_token_scadenza = EXCLUDED.reset_token_scadenza
         RETURNING id, nome_ditta, email, pec, categoria, citta, recensioni, deve_cambiare_password, reset_token_scadenza, creato_il`,
        [nomeDitta, accountEmail, pec, categoria || null, citta || null, JSON.stringify(parsedArtReviews), resetToken, resetTokenScadenza]
      );

      const artigianoRow = artigianoRes.rows[0];
      const artigianoId = Number(artigianoRow.id);

      const now = nowIso();
      let profileId = existingProf.rows[0] ? String(existingProf.rows[0].id) : "";
      if (profileId) {
        await client.query(
          `UPDATE profili
           SET deve_cambiare_password = TRUE,
               name = CASE WHEN COALESCE(BTRIM(name), '') = '' THEN $1 ELSE name END,
               role = CASE WHEN role = 'privato' THEN 'azienda' ELSE role END,
               suspended = FALSE
           WHERE id::text = $2`,
          [nomeDitta, profileId]
        );
      } else {
        profileId = adaptIdForColumn(schemaMeta, "profili", "id", null, { allowNull: false, generateIfEmpty: true })!;
        const pendingHash = `!pending-activation-${crypto.randomUUID()}`;
        await client.query(
          `INSERT INTO profili (id, email, password_hash, name, role, suspended, deve_cambiare_password, created_at)
           VALUES ($1, $2, $3, $4, 'azienda', FALSE, TRUE, $5::timestamptz)`,
          [profileId, accountEmail, pendingHash, nomeDitta, now]
        );
      }

      const catsArr = categoria
        ? categoria.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
        : ["Altri Servizi"];
      const zonesArr = citta
        ? citta.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
        : [];
      const catParam = adaptArrayForColumn(schemaMeta, "aziende", "categorie", catsArr);
      const zoneParam = adaptArrayForColumn(schemaMeta, "aziende", "zone", zonesArr);
      const rawIndirizzoOnboard = String(b.indirizzo || "").trim();
      let onboardLocation = normalizeGeoLocationPoint(b.location, b.lat, b.lng);
      if (!onboardLocation && (rawIndirizzoOnboard || zonesArr.length > 0 || citta)) {
        onboardLocation = await geocodeAddressNominatimCore({
          indirizzo: rawIndirizzoOnboard,
          zone: zonesArr,
          citta,
        }).catch(() => null);
      }

      const existingAzRes = await client.query(
        `SELECT id, location FROM aziende WHERE owner_id::text = $1 OR ($2 <> '' AND LOWER(email) = $2) ORDER BY created_at DESC LIMIT 1`,
        [profileId, accountEmail]
      );
      let aziendaId = existingAzRes.rows[0] ? String(existingAzRes.rows[0].id) : "";
      if (aziendaId) {
        const mergedLoc = normalizeGeoLocationPoint(existingAzRes.rows[0]?.location) || onboardLocation;
        await client.query(
          `UPDATE aziende
           SET owner_id = $1,
               nome = $2,
               categorie = $3${catParam.cast},
               zone = $4${zoneParam.cast},
               indirizzo = CASE WHEN COALESCE(BTRIM(indirizzo), '') = '' THEN $5 ELSE indirizzo END,
               email = $6,
               pec = CASE WHEN $7 <> '' THEN $7 ELSE pec END,
               location = COALESCE(location, $8::jsonb),
               is_claimed = TRUE
           WHERE id::text = $9`,
          [
            profileId,
            nomeDitta,
            catParam.value,
            zoneParam.value,
            rawIndirizzoOnboard || citta || "Italia",
            email,
            pec,
            mergedLoc ? JSON.stringify(mergedLoc) : null,
            aziendaId,
          ]
        );
      } else {
        aziendaId = adaptIdForColumn(schemaMeta, "aziende", "id", null, { allowNull: false, generateIfEmpty: true })!;
        await client.query(
          `INSERT INTO aziende (
             id, owner_id, nome, categorie, zone, email, pec, indirizzo, location,
             verified, verificato, verificata, is_claimed, is_verified, is_premium, verification_status, verified_at,
             plan, piano, subscription_status, founder50, attivo, suspended, created_by_admin, created_at
           ) VALUES (
             $1, $2, $3, $4${catParam.cast}, $5${zoneParam.cast}, $6, $7, $8, $9::jsonb,
             FALSE, FALSE, FALSE, TRUE, FALSE, FALSE, 'pending', NULL,
             'free', 'free', 'none', FALSE, TRUE, FALSE, FALSE, $10::timestamptz
           )`,
          [
            aziendaId,
            profileId,
            nomeDitta,
            catParam.value,
            zoneParam.value,
            email,
            pec,
            rawIndirizzoOnboard || citta || "Italia",
            onboardLocation ? JSON.stringify(onboardLocation) : null,
            now,
          ]
        );
      }

      const existingPmKeys = new Set<string>();
      const [exPmRes, exMercRes] = await Promise.all([
        client.query(`SELECT titolo FROM prodotti_marketplace WHERE azienda_id::text = $1`, [aziendaId]).catch(() => ({ rows: [] as any[] })),
        client.query(`SELECT titolo FROM mercatino WHERE azienda_id::text = $1`, [aziendaId]).catch(() => ({ rows: [] as any[] })),
      ]);
      for (const r of [...exPmRes.rows, ...exMercRes.rows]) {
        const k = normalizeDuplicateTitleKeyCore(r.titolo);
        if (k) existingPmKeys.add(k);
      }
      const uniqueProdotti: NormalizedMarketplaceProduct[] = [];
      for (const prod of prodottiNormalizzati) {
        const k = normalizeDuplicateTitleKeyCore(prod.titolo);
        if (!k || existingPmKeys.has(k)) continue;
        existingPmKeys.add(k);
        if (prod.immagine_url) {
          prod.immagine_url =
            (await externalizeImageDataUrlExpress(prod.immagine_url, "admin", `noleggio/${aziendaId || "import"}`)) || null;
        }
        uniqueProdotti.push(prod);
      }

      const catIdBySlug = await resolveProductCategoryIdMapExpress(uniqueProdotti.map((p) => p.categoria_slug));
      let prodottiImportati = 0;
      const BATCH_SIZE = 200;
      for (let i = 0; i < uniqueProdotti.length; i += BATCH_SIZE) {
        const batch = uniqueProdotti.slice(i, i + BATCH_SIZE);
        const placeholders: string[] = [];
        const batchParams: any[] = [];
        let idx = 1;
        for (const prod of batch) {
          const catId = prod.categoria_slug ? (catIdBySlug.get(prod.categoria_slug) ?? null) : null;
          placeholders.push(
            `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`
          );
          batchParams.push(
            artigianoId,
            aziendaId,
            prod.titolo,
            prod.categoria,
            prod.sottocategoria,
            catId,
            prod.categoria_slug,
            prod.categoria_path,
            prod.condizione,
            prod.stato_prodotto,
            prod.descrizione,
            prod.prezzo,
            Boolean(prod.iva_inclusa),
            prod.disponibilita,
            prod.immagine_url
          );
        }
        await client.query(
          `INSERT INTO prodotti_marketplace (
             artigiano_id, azienda_id, titolo, categoria, sottocategoria,
             categoria_id, categoria_slug, categoria_path, condizione, stato_prodotto,
             descrizione, prezzo, iva_inclusa, disponibilita, immagine_url
           ) VALUES ${placeholders.join(", ")}`,
          batchParams
        );
        prodottiImportati += batch.length;
      }

      const useAutoReviewId = isIntegerColumn(schemaMeta, "company_reviews", "id");
      const hasReviewSourceCol = Boolean(schemaMeta?.company_reviews?.source);
      let syncedReviews = 0;
      for (const rev of parsedArtReviews) {
        const safeAvatarUrl =
          rev.source === "google"
            ? null
            : await externalizeImageDataUrlExpress(rev.avatar_url, "admin", `reviews/${aziendaId || "general"}`, "avatar.webp");
        const revCols = [
          ...(useAutoReviewId ? [] : ["id"]),
          "azienda_id",
          "azienda_nome",
          "author_name",
          "author_meta",
          "avatar_url",
          "rating",
          "comment",
          "positiva",
          "location",
          "service_category",
          "period_label",
          ...(hasReviewSourceCol ? ["source"] : []),
          "is_active",
          "created_at",
        ];
        const revParams: any[] = [
          ...(useAutoReviewId ? [] : [newUuidOrHex()]),
          aziendaId,
          nomeDitta,
          rev.author_name,
          rev.author_meta,
          safeAvatarUrl,
          rev.rating,
          rev.comment,
          rev.positiva,
          rev.location,
          rev.service_category,
          rev.period_label,
          ...(hasReviewSourceCol ? [rev.source || "google"] : []),
          rev.is_active,
          rev.created_at,
        ];
        const revVals = revParams.map((_, i) =>
          i === revParams.length - 1 ? `$${i + 1}::timestamptz` : `$${i + 1}`
        );
        await client.query(
          `INSERT INTO company_reviews (${revCols.join(", ")})
           VALUES (${revVals.join(", ")})`,
          revParams
        );
        syncedReviews++;
      }

      return { artigianoRow, aziendaId, profileId, prodottiImportati, syncedReviews, zonesArr, rawIndirizzoOnboard };
    });

    if (txResult.syncedReviews > 0) {
      await recomputeAziendaRatingNeon(txResult.aziendaId).catch(() => {});
    }

    const activationUrl = resolveImpostaPasswordUrl(resetToken, getRequestOriginForEmail(req));
    const emailRes = await sendActivationLinkEmail({
      to: accountEmail,
      companyName: nomeDitta,
      activationUrl,
      expiresInHours: 48,
    });

    await notifyAdminNewCompanyWhatsApp({
      id: String(txResult.aziendaId || ""),
      nome: nomeDitta,
      citta,
      zone: txResult.zonesArr,
      indirizzo: txResult.rawIndirizzoOnboard,
      categorie: categoria ? categoria.split(/[,|]/).map((s) => s.trim()).filter(Boolean) : [],
      source: "admin_import",
    }).catch(() => {});

    res.status(201).json({
      ok: true,
      artigiano: txResult.artigianoRow,
      azienda_id: txResult.aziendaId,
      profile_id: txResult.profileId,
      prodotti_importati: txResult.prodottiImportati,
      activation_url: activationUrl,
      reset_token_scadenza: resetTokenScadenza,
      email_sent: emailRes.ok,
      email_error: emailRes.ok ? null : emailRes.error || "Invio email tramite Resend non riuscito.",
      welcome_email: {
        requested: true,
        sent: emailRes.ok,
        id: emailRes.id || null,
        from: emailRes.from,
        to: emailRes.to,
        error: emailRes.ok ? null : emailRes.error || "Invio email non riuscito.",
      },
    });
  } catch (err: any) {
    if (err?.statusCode === 400) {
      res.status(400).json({ detail: err.message });
      return;
    }
    res.status(500).json({ detail: sanitizePgError(err, "Errore durante l'importazione dell'artigiano su Neon.") });
  }
});

// ============================================================
// Mini-negozi (privati & artigiani)
// ============================================================

apiRouter.get("/negozio/me", requireRoles("privato", "azienda", "admin"), async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (isNeonConfigured()) {
    try {
      const { rows } = await neonQuery(
        `SELECT * FROM negozi WHERE owner_id::text = $1 LIMIT 1`,
        [req.user!.id]
      );
      res.json({ negozio: rows[0] ? mapNegozioRow(rows[0], false) : null });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento del negozio.") });
      return;
    }
  }
  const existing = db.negozi.find((n) => n.owner_id === req.user!.id) || null;
  res.json({ negozio: existing ? mapNegozioRow(existing, false) : null });
});

apiRouter.put("/negozio/me", requireRoles("privato", "azienda", "admin"), async (req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "no-store");
  const b = req.body || {};
  const nome = String(b.nome || "").trim().slice(0, 80);
  if (nome.length < 2) {
    res.status(400).json({ detail: "Inserisci un nome negozio valido (almeno 2 caratteri)." });
    return;
  }
  const bio = String(b.bio || "").trim().slice(0, 1000);
  const citta = String(b.citta || "").trim().slice(0, 80);
  const provincia = String(b.provincia || "").trim().toUpperCase().slice(0, 10);
  const tipoVenditore = normalizeTipoVenditoreCore(b.tipo_venditore);
  const telefono = String(b.telefono || "").trim().slice(0, 40);
  const emailContatto = String(b.email_contatto || "").trim().toLowerCase().slice(0, 120);
  if (emailContatto && !isValidOptionalEmailCore(emailContatto)) {
    res.status(400).json({ detail: "Indirizzo email non valido." });
    return;
  }
  const attivo = b.attivo !== undefined ? Boolean(b.attivo) : true;
  const hasRitiroMano = b.ritiro_mano !== undefined;
  const hasSpedizione = b.spedizione !== undefined;
  const hasRagioneSociale = b.ragione_sociale !== undefined;
  const hasAziendaId = b.azienda_id !== undefined;
  const ritiroManoInput = Boolean(b.ritiro_mano);
  const spedizioneInput = Boolean(b.spedizione);
  const ragioneSocialeInput = String(b.ragione_sociale || "").trim().slice(0, 120);
  const aziendaIdCheck = normalizeOptionalAziendaIdCore(b.azienda_id);
  if (hasAziendaId && !aziendaIdCheck.ok) {
    res.status(400).json({ detail: "ID o link scheda aziendale non valido." });
    return;
  }

  let nextLogoUrl: string | null = null;
  const rawLogo = b.logo_url;
  if (rawLogo !== undefined && rawLogo !== null && String(rawLogo).trim() !== "") {
    const rawStr = String(rawLogo).trim();
    if (rawStr.startsWith("data:")) {
      const parsed = parseImageDataUrlCore(rawStr);
      if (!parsed) {
        res.status(400).json({ detail: "Formato logo non valido (usa JPG, PNG o WebP)." });
        return;
      }
      nextLogoUrl = await externalizeImageDataUrlExpress(
        rawStr,
        req.user!.id,
        `negozi/${req.user!.id}`,
        "logo.webp"
      );
    } else {
      const safeUrl = sanitizeShopLogoUrlCore(rawStr);
      if (!safeUrl) {
        res.status(400).json({ detail: "URL logo non valido." });
        return;
      }
      nextLogoUrl = safeUrl;
    }
  }

  const requestedSlug = b.slug ? slugifyNegozioName(b.slug) : slugifyNegozioName(nome);

  if (isNeonConfigured()) {
    try {
      const existingRes = await neonQuery(
        `SELECT * FROM negozi WHERE owner_id::text = $1 LIMIT 1`,
        [req.user!.id]
      );
      const existing = existingRes.rows[0] || null;

      let finalSlug = requestedSlug;
      if (existing && !b.slug && existing.slug) {
        finalSlug = String(existing.slug);
      } else {
        for (let attempt = 0; attempt < 15; attempt++) {
          const candidate = attempt === 0 ? requestedSlug : `${requestedSlug}-${attempt + 1}`;
          const clash = await neonQuery(
            `SELECT owner_id FROM negozi WHERE LOWER(slug) = LOWER($1) LIMIT 1`,
            [candidate]
          );
          if (!clash.rows[0] || String(clash.rows[0].owner_id) === String(req.user!.id)) {
            finalSlug = candidate;
            break;
          }
          if (attempt === 14) {
            finalSlug = `${requestedSlug}-${newId().slice(0, 6)}`;
          }
        }
      }

      const finalLogo = b.logo_url === undefined ? (existing?.logo_url ?? null) : nextLogoUrl;
      const finalRitiroMano = hasRitiroMano ? ritiroManoInput : (existing ? existing.ritiro_mano !== false : true);
      const finalSpedizione = hasSpedizione ? spedizioneInput : Boolean(existing?.spedizione);
      const finalRagioneSociale = hasRagioneSociale ? ragioneSocialeInput : String(existing?.ragione_sociale || "");
      const finalAziendaId = hasAziendaId ? aziendaIdCheck.value : String(existing?.azienda_id || "");
      const isMissingColErr = (err: any) => {
        const code = String(err?.code || err?.pgCode || err?.sourceError?.code || "").toUpperCase();
        const msg = String(err?.message || "").toLowerCase();
        return code === "42703" || (msg.includes("column") && msg.includes("does not exist"));
      };
      const now = nowIso();
      const loadNegozioCols = async (): Promise<Set<string>> => {
        try {
          const colRes = await neonQuery(
            `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'negozi'`
          );
          return new Set((colRes.rows || []).map((r: any) => String(r?.column_name || "").toLowerCase()).filter(Boolean));
        } catch {
          return new Set<string>();
        }
      };
      const execNegozioSave = async (cols: Set<string>, isUpdate: boolean) => {
        const has = (col: string) => cols.size === 0 || cols.has(col);
        if (isUpdate) {
          const entries: Array<[string, string, unknown]> = [
            ["slug", "", finalSlug],
            ["nome", "", nome],
            ["bio", "", bio],
            ["logo_url", "", finalLogo],
            ["citta", "", citta],
            ["provincia", "", provincia],
            ["tipo_venditore", "", tipoVenditore],
            ["telefono", "", telefono],
            ["email_contatto", "", emailContatto],
            ["attivo", "", attivo],
          ];
          if (has("ritiro_mano")) entries.push(["ritiro_mano", "", finalRitiroMano]);
          if (has("spedizione")) entries.push(["spedizione", "", finalSpedizione]);
          if (has("ragione_sociale")) entries.push(["ragione_sociale", "", finalRagioneSociale]);
          if (has("azienda_id")) entries.push(["azienda_id", "", finalAziendaId]);
          if (has("updated_at")) entries.push(["updated_at", "::timestamptz", now]);
          const setSql = entries.map(([col, cast], i) => `${col} = $${i + 1}${cast}`).join(", ");
          const params = [...entries.map(([, , val]) => val), req.user!.id];
          const { rows } = await neonQuery(
            `UPDATE negozi SET ${setSql} WHERE owner_id::text = $${entries.length + 1} RETURNING *`,
            params
          );
          return rows[0];
        }
        const entries: Array<[string, string, unknown]> = [
          ["id", "", newUuidOrHex()],
          ["owner_id", "", req.user!.id],
          ["slug", "", finalSlug],
          ["nome", "", nome],
          ["bio", "", bio],
          ["logo_url", "", finalLogo],
          ["citta", "", citta],
          ["provincia", "", provincia],
          ["tipo_venditore", "", tipoVenditore],
          ["telefono", "", telefono],
          ["email_contatto", "", emailContatto],
          ["attivo", "", attivo],
        ];
        if (has("ritiro_mano")) entries.push(["ritiro_mano", "", finalRitiroMano]);
        if (has("spedizione")) entries.push(["spedizione", "", finalSpedizione]);
        if (has("ragione_sociale")) entries.push(["ragione_sociale", "", finalRagioneSociale]);
        if (has("azienda_id")) entries.push(["azienda_id", "", finalAziendaId]);
        if (has("created_at")) entries.push(["created_at", "::timestamptz", now]);
        if (has("updated_at")) entries.push(["updated_at", "::timestamptz", now]);
        const colSql = entries.map(([col]) => col).join(", ");
        const valSql = entries.map(([, cast], i) => `$${i + 1}${cast}`).join(", ");
        const { rows } = await neonQuery(
          `INSERT INTO negozi (${colSql}) VALUES (${valSql}) RETURNING *`,
          entries.map(([, , val]) => val)
        );
        return rows[0];
      };

      const isUpdate = Boolean(existing);
      let negozioCols = await loadNegozioCols();
      let savedRow: any = null;
      try {
        savedRow = await execNegozioSave(negozioCols, isUpdate);
      } catch (saveErr: any) {
        if (!isMissingColErr(saveErr)) throw saveErr;
        await ensureNeonSchema().catch(() => {});
        negozioCols = await loadNegozioCols();
        if (negozioCols.size === 0) {
          negozioCols = new Set([
            "id", "owner_id", "slug", "nome", "bio", "logo_url", "citta",
            "provincia", "tipo_venditore", "telefono", "email_contatto", "attivo",
          ]);
        }
        savedRow = await execNegozioSave(negozioCols, isUpdate);
      }
      res.status(isUpdate ? 200 : 201).json({ negozio: mapNegozioRow(savedRow, false) });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Impossibile salvare il negozio.") });
      return;
    }
  }

  const existingIdx = db.negozi.findIndex((n) => n.owner_id === req.user!.id);
  const existingMem = existingIdx >= 0 ? db.negozi[existingIdx] : null;
  let finalSlug = existingMem && !b.slug ? existingMem.slug : requestedSlug;
  let attempt = 1;
  while (db.negozi.some((n) => n.slug.toLowerCase() === finalSlug.toLowerCase() && n.owner_id !== req.user!.id)) {
    attempt += 1;
    finalSlug = `${requestedSlug}-${attempt}`;
  }
  const now = nowIso();
  const saved = {
    id: existingMem?.id || newUuidOrHex(),
    owner_id: req.user!.id,
    slug: finalSlug,
    nome,
    bio,
    logo_url: b.logo_url === undefined ? (existingMem?.logo_url ?? null) : nextLogoUrl,
    citta,
    provincia,
    tipo_venditore: tipoVenditore,
    telefono,
    email_contatto: emailContatto,
    attivo,
    ritiro_mano: hasRitiroMano ? ritiroManoInput : (existingMem ? existingMem.ritiro_mano !== false : true),
    spedizione: hasSpedizione ? spedizioneInput : Boolean(existingMem?.spedizione),
    ragione_sociale: hasRagioneSociale ? ragioneSocialeInput : String(existingMem?.ragione_sociale || ""),
    azienda_id: hasAziendaId ? aziendaIdCheck.value : String(existingMem?.azienda_id || ""),
    created_at: existingMem?.created_at || now,
    updated_at: now,
  };
  if (existingIdx >= 0) db.negozi[existingIdx] = saved;
  else db.negozi.push(saved);
  res.status(existingIdx >= 0 ? 200 : 201).json({ negozio: mapNegozioRow(saved, false) });
});

apiRouter.get("/negozi/:slug", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const slug = String(req.params.slug || "").trim().toLowerCase();
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    res.status(404).json({ detail: "Negozio non trovato." });
    return;
  }

  if (isNeonConfigured()) {
    try {
      const shopRes = await neonQuery(
        `SELECT * FROM negozi WHERE LOWER(slug) = $1 AND COALESCE(attivo, TRUE) = TRUE LIMIT 1`,
        [slug]
      );
      const shop = shopRes.rows[0];
      if (!shop) {
        res.status(404).json({ detail: "Negozio non trovato." });
        return;
      }
      const schemaMeta = await getNeonSchemaMeta().catch(() => null);
      const mercOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "mercatino", "m");
      const azOrderCreated = resolveOrderCreatedAtExpr(schemaMeta, "aziende");
      const shopOwnerId = String(shop.owner_id || "");
      const shopMeta = {
        slug: String(shop.slug || ""),
        nome: String(shop.nome || ""),
        logoUrl: sanitizeShopLogoUrlCore(shop.logo_url),
        tipoVenditore: normalizeTipoVenditoreCore(shop.tipo_venditore),
        citta: String(shop.citta || ""),
        provincia: String(shop.provincia || ""),
      };

      let ownerAziendaIds: string[] = [];
      let ownerAziendaEmails: string[] = [];
      if (shopOwnerId) {
        try {
          const azRes = await neonQuery(
            `SELECT id::text AS id, LOWER(BTRIM(COALESCE(email, ''))) AS email
             FROM aziende
             WHERE owner_id::text = $1
               AND COALESCE(suspended, FALSE) = FALSE
               AND COALESCE(attivo, TRUE) = TRUE`,
            [shopOwnerId]
          );
          ownerAziendaIds = Array.from(
            new Set(azRes.rows.map((r: any) => String(r?.id || "").trim()).filter(Boolean))
          );
          ownerAziendaEmails = Array.from(
            new Set(azRes.rows.map((r: any) => String(r?.email || "").trim().toLowerCase()).filter(Boolean))
          );
        } catch {
          ownerAziendaIds = [];
          ownerAziendaEmails = [];
        }
      }

      const runShopMercQuery = (orderExpr: string) =>
        neonQuery(
          `SELECT m.*,
                  COALESCE(NULLIF(BTRIM(m.telefono_whatsapp), ''), NULLIF(BTRIM(m.contatto_telefono), ''), $2, '')::text AS telefono_whatsapp,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), $3, '')::text AS email_contatto,
                  COALESCE(NULLIF(BTRIM(m.email_contatto), ''), $3, '')::text AS azienda_email,
                  $4::text AS negozio_slug,
                  $5::text AS negozio_nome,
                  $6::text AS negozio_logo_url,
                  $7::text AS negozio_tipo_venditore,
                  $8::text AS negozio_citta,
                  $9::text AS negozio_provincia
           FROM mercatino m
           WHERE (
             m.owner_id::text = $1
             OR (cardinality($10::text[]) > 0 AND m.azienda_id::text = ANY($10::text[]))
           )
             AND COALESCE(m.attivo, TRUE) = TRUE
             AND COALESCE(m.disponibile, TRUE) = TRUE
             AND COALESCE(m.venduto, FALSE) = FALSE
           ORDER BY ${orderExpr} DESC
           LIMIT 200`,
          [
            shopOwnerId,
            String(shop.telefono || ""),
            String(shop.email_contatto || ""),
            shopMeta.slug,
            shopMeta.nome,
            shopMeta.logoUrl,
            shopMeta.tipoVenditore,
            shopMeta.citta,
            shopMeta.provincia,
            ownerAziendaIds,
          ]
        );
      let prodRows: any[] = [];
      try {
        const shopMercRes = await runShopMercQuery(mercOrderCreated);
        prodRows = shopMercRes.rows;
      } catch (shopMercErr: any) {
        const code = String(shopMercErr?.code || shopMercErr?.pgCode || shopMercErr?.sourceError?.code || "").toUpperCase();
        const msg = String(shopMercErr?.message || "").toLowerCase();
        if (code === "42703" || (msg.includes("column") && msg.includes("does not exist"))) {
          const fallbackRes = await runShopMercQuery("m.id");
          prodRows = fallbackRes.rows;
        } else {
          throw shopMercErr;
        }
      }
      const mercItems = prodRows.map((r) => mapMercatinoRow(r, true));

      let pmItems: any[] = [];
      if (ownerAziendaIds.length > 0 || ownerAziendaEmails.length > 0) {
        try {
          const { rows: pmRows } = await neonQuery(
            `SELECT
               pm.id, pm.titolo, pm.descrizione, pm.categoria, pm.sottocategoria,
               pm.categoria_id, pm.categoria_slug, pm.categoria_path,
               pm.condizione, pm.stato_prodotto, pm.prezzo, COALESCE(pm.iva_inclusa, FALSE) AS iva_inclusa,
               pm.disponibilita, pm.immagine_url, pm.creato_il,
               a.nome_ditta, COALESCE(a.email, az.email, '') AS azienda_email, a.citta,
               COALESCE(NULLIF(BTRIM(pm.azienda_id), ''), az.id::text) AS azienda_id,
               COALESCE(NULLIF(BTRIM(az.nome), ''), a.nome_ditta, '') AS azienda_nome,
               az.telefono AS azienda_telefono,
               az.whatsapp AS azienda_whatsapp,
               az.zone AS azienda_zone,
               COALESCE(az.verified, az.verificata, az.is_verified, TRUE) AS azienda_verified,
               COALESCE(az.rating, 0) AS rating,
               COALESCE(az.recensioni_count, 0) AS recensioni
             FROM prodotti_marketplace pm
             LEFT JOIN artigiani a ON a.id = pm.artigiano_id
             LEFT JOIN LATERAL (
               SELECT id, nome, email, telefono, whatsapp, zone, verified, verificata, is_verified, rating, recensioni_count, suspended
               FROM aziende
               WHERE (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text)
                  OR (a.email IS NOT NULL AND LOWER(email) = LOWER(a.email))
               ORDER BY (pm.azienda_id IS NOT NULL AND id::text = pm.azienda_id::text) DESC, ${azOrderCreated} DESC
               LIMIT 1
             ) az ON TRUE
             WHERE COALESCE(pm.disponibilita, TRUE) = TRUE
               AND COALESCE(az.suspended, FALSE) = FALSE
               AND (
                 (cardinality($1::text[]) > 0 AND pm.azienda_id::text = ANY($1::text[]))
                 OR (cardinality($1::text[]) > 0 AND az.id::text = ANY($1::text[]))
                 OR (cardinality($2::text[]) > 0 AND a.email IS NOT NULL AND LOWER(BTRIM(a.email)) = ANY($2::text[]))
               )
             ORDER BY pm.creato_il DESC
             LIMIT 200`,
            [ownerAziendaIds, ownerAziendaEmails]
          );
          pmItems = pmRows
            .map((r: any) => {
              const mapped = mapProdottoMarketplaceRow({
                ...r,
                citta: r.citta || (Array.isArray(r.azienda_zone) ? r.azienda_zone[0] : ""),
              });
              if (!mapped) return null;
              return {
                ...mapped,
                negozio_slug: shopMeta.slug || null,
                negozio_nome: shopMeta.nome || null,
                negozio_logo_url: shopMeta.logoUrl || null,
                negozio_tipo_venditore: shopMeta.tipoVenditore,
                negozio_citta: shopMeta.citta || null,
                negozio_provincia: shopMeta.provincia || null,
              };
            })
            .filter(Boolean);
        } catch {
          pmItems = [];
        }
      }

      const seenIds = new Set<string>();
      const prodotti = [...mercItems, ...pmItems]
        .filter((item) => {
          const k = String(item?.id || "");
          if (!k || seenIds.has(k)) return false;
          seenIds.add(k);
          return true;
        })
        .sort((a, b) => String(b?.created_at || "").localeCompare(String(a?.created_at || "")));

      const reqLangShop = resolveRequestTranslationLang({
        queryLang: req.query.lang ?? req.query.locale,
        headerLang: req.headers["x-lang"],
        cookieHeader: req.headers.cookie,
      });
      const localizedProdotti = await localizeListingItemsForRead(prodotti as any[], reqLangShop, neonQuery);

      res.json({
        negozio: mapNegozioRow(shop, false),
        prodotti: localizedProdotti,
      });
      return;
    } catch (err: any) {
      res.status(500).json({ detail: sanitizePgError(err, "Errore nel caricamento del negozio.") });
      return;
    }
  }

  const shop = db.negozi.find((n) => n.slug.toLowerCase() === slug && n.attivo !== false);
  if (!shop) {
    res.status(404).json({ detail: "Negozio non trovato." });
    return;
  }
  const memOwnerAziendaIds = new Set(
    (Array.isArray(db.aziende) ? db.aziende : [])
      .filter((az: any) => az && az.owner_id === shop.owner_id && !az.suspended && az.attivo !== false)
      .map((az: any) => String(az.id || ""))
      .filter(Boolean)
  );
  const prodotti = db.annunci
    .filter(
      (a) =>
        (a.owner_id === shop.owner_id || (a.azienda_id && memOwnerAziendaIds.has(String(a.azienda_id)))) &&
        a.attivo !== false &&
        !a.venduto
    )
    .map(({ owner_id, ...rest }) => ({
      ...rest,
      negozio_slug: shop.slug,
      negozio_nome: shop.nome,
      negozio_logo_url: shop.logo_url,
      negozio_tipo_venditore: shop.tipo_venditore,
      negozio_citta: shop.citta,
      negozio_provincia: shop.provincia,
    }));
  const reqLangShopMem = resolveRequestTranslationLang({
    queryLang: req.query.lang ?? req.query.locale,
    headerLang: req.headers["x-lang"],
    cookieHeader: req.headers.cookie,
  });
  const localizedProdottiMem = await localizeListingItemsForRead(prodotti as any[], reqLangShopMem, null);
  res.json({ negozio: mapNegozioRow(shop, false), prodotti: localizedProdottiMem });
});

// ============================================================
// IndexNow (solo admin — non espone mai la chiave segreta)
// ============================================================

apiRouter.get("/admin/indexnow/status", requireAdminAccess, (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const origin = serverEnv.publicAppUrl;
  let host = "casalavoropro.com";
  try {
    host = new URL(origin).host;
  } catch {
    host = "casalavoropro.com";
  }
  res.json({
    configured: isValidIndexNowKey(serverEnv.indexNowKey),
    host,
    endpoint: INDEXNOW_ENDPOINT,
  });
});

apiRouter.post("/admin/indexnow/ping", requireAdminAccess, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const result = await submitIndexNowUrls({
    key: serverEnv.indexNowKey,
    origin: serverEnv.publicAppUrl,
    urls: req.body?.urls,
  });
  res.status(result.configured ? (result.ok ? 200 : 502) : 200).json(result);
});

apiRouter.use((_req, res) => {
  res.status(404).json({ detail: "Endpoint API non trovato" });
});
