import crypto from "node:crypto";

let generatedJwtSecret: string | null = null;
function getGeneratedJwtSecret(): string {
  if (!generatedJwtSecret) {
    generatedJwtSecret = crypto.randomBytes(32).toString("hex");
  }
  return generatedJwtSecret;
}

const runtimeEnv: Record<string, string> = {};

/**
 * Sincronizza le variabili d'ambiente dal runtime Cloudflare Pages (`context.env`)
 * in modo che tutta la configurazione resti centralizzata in `server/env.ts`.
 */
export function bindRuntimeEnv(env?: Record<string, unknown> | null): void {
  if (!env || typeof env !== "object") return;
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string") {
      runtimeEnv[key] = value;
      if (typeof process !== "undefined" && process.env) {
        process.env[key] = value;
      }
    }
  }
}

function readEnv(key: string): string {
  const fromProcess = typeof process !== "undefined" ? process.env?.[key] : undefined;
  if (typeof fromProcess === "string") return fromProcess.trim();
  const fromRuntime = runtimeEnv[key];
  return typeof fromRuntime === "string" ? fromRuntime.trim() : "";
}

export function getNeonConnectionString(): string {
  return (
    (typeof process !== "undefined"
      ? process.env.NEON_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim()
      : "") ||
    runtimeEnv.NEON_DATABASE_URL?.trim() ||
    runtimeEnv.DATABASE_URL?.trim() ||
    ""
  );
}

export function getAdminImportKey(): string {
  return (
    (typeof process !== "undefined" ? process.env.ADMIN_IMPORT_KEY?.trim() : "") ||
    runtimeEnv.ADMIN_IMPORT_KEY?.trim() ||
    ""
  );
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
    return readEnv("JWT_SECRET") || getGeneratedJwtSecret();
  },
  get geminiApiKey(): string {
    return readEnv("GEMINI_API_KEY");
  },
  get backendOrigin(): string {
    return readEnv("BACKEND_ORIGIN");
  },
  get supabaseUrl(): string {
    return readEnv("VITE_SUPABASE_URL") || readEnv("SUPABASE_URL");
  },
  get supabaseAnonKey(): string {
    return readEnv("VITE_SUPABASE_ANON_KEY") || readEnv("SUPABASE_ANON_KEY");
  },
};
