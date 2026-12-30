import { Pool } from "pg";
import { getNeonConnectionString } from "../env.ts";
import { handleAdminSyncServiceCategories } from "../admin-categories.ts";

async function main() {
  const connectionString = getNeonConnectionString();
  if (!connectionString) {
    console.error("Errore: imposta NEON_DATABASE_URL (o DATABASE_URL) prima di eseguire lo script.");
    process.exit(1);
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 1,
  });

  try {
    const queryFn = (text: string, params?: any[]) => pool.query(text, params);
    const result = await handleAdminSyncServiceCategories(queryFn);
    if (result.status >= 400) {
      console.error("Sincronizzazione fallita:", result.body?.detail || result.body);
      process.exitCode = 1;
      return;
    }
    console.log(JSON.stringify(result.body, null, 2));
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error("Errore imprevisto:", err?.message || err);
  process.exit(1);
});
