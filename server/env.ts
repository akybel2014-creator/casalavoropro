import crypto from "node:crypto";

let generatedJwtSecret: string | null = null;
const runtimeEnv: Record<string, string> = {};

function cleanEnvValue(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let val = raw.trim();
  if (/^psql\s+/i.test(val)) {
    val = val.replace(/^psql\s+/i, "").trim();
  }
  if (
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2) ||
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2)
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

/**
 * Sincronizza le variabili d'ambiente dal runtime Cloudflare Pages (`context.env`)
 * in modo che tutta la configurazione resti centralizzata in `server/env.ts`.
 */
export function bindRuntimeEnv(env?: Record<string, unknown> | null): void {
  if (!env || typeof env !== "object") return;
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string") {
      const cleaned = cleanEnvValue(value);
      runtimeEnv[key] = cleaned;
      if (typeof process !== "undefined" && process.env) {
        process.env[key] = cleaned;
      }
    }
  }
}

function readEnv(key: string): string {
  const fromRuntime = runtimeEnv[key];
  if (typeof fromRuntime === "string" && fromRuntime.trim()) return cleanEnvValue(fromRuntime);
  const fromProcess = typeof process !== "undefined" ? process.env?.[key] : undefined;
  return cleanEnvValue(fromProcess);
}

function getFallbackJwtSecret(): string {
  // Su Cloudflare Workers/Pages gli isolate possono essere riciclati ad ogni richiesta:
  // se JWT_SECRET non è configurata, deriviamo una chiave stabile dai secret già presenti
  // (ADMIN_IMPORT_KEY / NEON_DATABASE_URL / DATABASE_URL) invece di rigenerarla casualmente.
  const seed = [getAdminImportKey(), getNeonConnectionString()].filter(Boolean).join("|");
  if (seed) {
    return crypto
      .createHmac("sha256", "casalavoropro-edge-jwt-fallback-v1")
      .update(seed)
      .digest("hex");
  }
  if (!generatedJwtSecret) {
    generatedJwtSecret = crypto.randomBytes(32).toString("hex");
  }
  return generatedJwtSecret;
}

export function getNeonConnectionString(): string {
  return readEnv("NEON_DATABASE_URL") || readEnv("DATABASE_URL") || "";
}

export function getAdminImportKey(): string {
  return readEnv("ADMIN_IMPORT_KEY") || "";
}

export const serverEnv = {
  get nodeEnv(): string {
    return readEnv("NODE_ENV") || "development";
  },
  get isProd(): boolean {
    return this.nodeEnv === "production";
  },
  get port(): number {
    const raw = readEnv("PORT");
    const parsed = raw ? parseInt(raw, 10) : 3000;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 3000;
  },
  get databaseUrl(): string {
    return getNeonConnectionString();
  },
  get adminImportKey(): string {
    return getAdminImportKey();
  },
  get jwtSecret(): string {
    return readEnv("JWT_SECRET") || getFallbackJwtSecret();
  },
  get geminiApiKey(): string {
    return readEnv("GEMINI_API_KEY");
  },
  get backendOrigin(): string {
    return readEnv("BACKEND_ORIGIN");
  },
  get resendApiKey(): string {
    return readEnv("RESEND_API_KEY");
  },
  get resendFromEmail(): string {
    return readEnv("RESEND_FROM_EMAIL") || "CasaLavoroPRO <info@mail.casalavoropro.com>";
  },
  get adminWhatsappPhone(): string {
    return readEnv("ADMIN_WHATSAPP_PHONE");
  },
  get whatsappApiUrl(): string {
    return readEnv("WHATSAPP_API_URL");
  },
  get whatsappApiToken(): string {
    return readEnv("WHATSAPP_API_TOKEN");
  },
  get whatsappPhoneNumberId(): string {
    return readEnv("WHATSAPP_PHONE_NUMBER_ID");
  },
  get indexNowKey(): string {
    return readEnv("INDEXNOW_KEY");
  },
  get translateWebhookUrl(): string {
    return readEnv("TRANSLATE_WEBHOOK_URL");
  },
  get publicAppUrl(): string {
    const raw = readEnv("PUBLIC_APP_URL");
    if (!raw) return "https://casalavoropro.com";
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      if (host === "casalavoropro.pages.dev" || host.endsWith(".pages.dev")) {
        return "https://casalavoropro.com";
      }
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // ignora URL non valido
    }
    return "https://casalavoropro.com";
  },
};
