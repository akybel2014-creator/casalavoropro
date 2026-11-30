const metaEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
const rawAppUrl = metaEnv?.VITE_APP_DOWNLOAD_URL ? String(metaEnv.VITE_APP_DOWNLOAD_URL).trim() : "";

export const GESTIONALE_ROUTE = "/gestionale";
export const GESTIONALE_TARGET_URL = rawAppUrl || GESTIONALE_ROUTE;

export function isExternalGestionaleUrl(url: string = GESTIONALE_TARGET_URL): boolean {
  return /^https?:\/\//i.test(url) || url.endsWith(".apk");
}
