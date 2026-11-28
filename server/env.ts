import crypto from "crypto";

const GENERATED_JWT_SECRET = crypto.randomBytes(32).toString("hex");

export function getNeonConnectionString(): string {
  return process.env.NEON_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
}

export function getAdminImportKey(): string {
  return process.env.ADMIN_IMPORT_KEY?.trim() || "";
}

export const serverEnv = {
  get nodeEnv(): string {
    return process.env.NODE_ENV?.trim() || "development";
  },
  get isProd(): boolean {
    return this.nodeEnv === "production";
  },
  get port(): number {
    const raw = process.env.PORT?.trim();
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
    return process.env.JWT_SECRET?.trim() || GENERATED_JWT_SECRET;
  },
  get geminiApiKey(): string {
    return process.env.GEMINI_API_KEY?.trim() || "";
  },
  get supabaseUrl(): string {
    return process.env.VITE_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim() || "";
  },
  get supabaseAnonKey(): string {
    return process.env.VITE_SUPABASE_ANON_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim() || "";
  },
};
