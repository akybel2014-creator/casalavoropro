export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const INDEXNOW_KEY_RE = /^[A-Za-z0-9-]{8,128}$/;

export const DEFAULT_INDEXNOW_PATHS = [
  "/",
  "/aziende",
  "/categorie",
  "/noleggio",
  "/marketplace",
  "/ristrutturazioni",
  "/prezzi",
  "/blog",
];

export function isValidIndexNowKey(rawKey: string | null | undefined): boolean {
  const key = String(rawKey || "").trim();
  return INDEXNOW_KEY_RE.test(key);
}

export function matchIndexNowKeyFile(
  pathname: string,
  rawKey: string | null | undefined
): string | null {
  const key = String(rawKey || "").trim();
  if (!isValidIndexNowKey(key)) return null;
  const cleanPath = String(pathname || "").split("?")[0];
  return cleanPath === `/${key}.txt` ? key : null;
}

export function normalizeIndexNowUrlList(
  rawUrls: unknown,
  origin = "https://casalavoropro.com"
): string[] {
  let baseOrigin = "https://casalavoropro.com";
  try {
    baseOrigin = new URL(origin).origin;
  } catch {
    baseOrigin = "https://casalavoropro.com";
  }

  const candidates =
    Array.isArray(rawUrls) && rawUrls.length > 0
      ? rawUrls
      : DEFAULT_INDEXNOW_PATHS.map((p) => `${baseOrigin}${p}`);

  const unique = new Set<string>();
  for (const item of candidates) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      const parsed = trimmed.startsWith("/")
        ? new URL(trimmed, baseOrigin)
        : new URL(trimmed);
      if (parsed.origin !== baseOrigin) continue;
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      // Esclude query e hash per inviare solo URL canonici puliti
      unique.add(`${parsed.origin}${parsed.pathname}`);
    } catch {
      continue;
    }
    if (unique.size >= 100) break;
  }

  return Array.from(unique);
}

export interface IndexNowSubmitResult {
  ok: boolean;
  configured: boolean;
  endpoint: string;
  host: string;
  submittedCount: number;
  status: number | null;
  error?: string;
}

export async function submitIndexNowUrls(opts: {
  key: string;
  origin?: string;
  urls?: unknown;
  fetchImpl?: typeof fetch;
}): Promise<IndexNowSubmitResult> {
  const origin = opts.origin || "https://casalavoropro.com";
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    parsedOrigin = new URL("https://casalavoropro.com");
  }
  const host = parsedOrigin.host;
  const key = String(opts.key || "").trim();

  if (!isValidIndexNowKey(key)) {
    return {
      ok: false,
      configured: false,
      endpoint: INDEXNOW_ENDPOINT,
      host,
      submittedCount: 0,
      status: null,
      error: "INDEXNOW_KEY non configurata o formato non valido (8-128 caratteri alfanumerici o trattini).",
    };
  }

  const urlList = normalizeIndexNowUrlList(opts.urls, parsedOrigin.origin);
  if (urlList.length === 0) {
    return {
      ok: false,
      configured: true,
      endpoint: INDEXNOW_ENDPOINT,
      host,
      submittedCount: 0,
      status: 400,
      error: "Nessun URL canonico valido per lo stesso dominio.",
    };
  }

  const fetchFn = opts.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetchFn(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host,
        key,
        keyLocation: `${parsedOrigin.origin}/${key}.txt`,
        urlList,
      }),
      signal: controller.signal,
    });
    const ok = response.status >= 200 && response.status < 300;
    console.log("[IndexNow] submit", {
      host,
      submittedCount: urlList.length,
      status: response.status,
      ok,
    });
    return {
      ok,
      configured: true,
      endpoint: INDEXNOW_ENDPOINT,
      host,
      submittedCount: urlList.length,
      status: response.status,
      error: ok ? undefined : `IndexNow ha risposto con HTTP ${response.status}.`,
    };
  } catch (err: any) {
    const message = err?.name === "AbortError" ? "Timeout richiesta IndexNow." : String(err?.message || "Errore rete IndexNow.");
    console.warn("[IndexNow] submit error", { host, submittedCount: urlList.length, message });
    return {
      ok: false,
      configured: true,
      endpoint: INDEXNOW_ENDPOINT,
      host,
      submittedCount: urlList.length,
      status: null,
      error: message,
    };
  } finally {
    clearTimeout(timeout);
  }
}
