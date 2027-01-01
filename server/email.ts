import crypto from "node:crypto";
import { serverEnv } from "./env.ts";

export const DEFAULT_FROM_EMAIL = "CasaLavoroPRO <info@mail.casalavoropro.com>";
export const DEFAULT_FROM_ADDRESS = "info@mail.casalavoropro.com";
export const CANONICAL_APP_ORIGIN = "https://casalavoropro.com";

const TEMP_PASSWORD_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(input || ""));
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const hashBuffer = await subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return crypto.createHash("sha256").update(String(input || ""), "utf8").digest("hex");
}

export function isValidEmail(raw: unknown): boolean {
  const email = String(raw || "").trim();
  if (!email || email.length > 254) return false;
  if (/[\r\n]/.test(email)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function generateTemporaryPassword(length = 12): string {
  const targetLen = Math.max(10, length);
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";

  const pick = (pool: string): string => {
    const byte = crypto.randomBytes(1)[0];
    return pool[byte % pool.length];
  };

  const chars: string[] = [pick(upper), pick(lower), pick(digits)];
  while (chars.length < targetLen) {
    chars.push(pick(TEMP_PASSWORD_CHARSET));
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomBytes(1)[0] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isPagesDevHost(hostname: string): boolean {
  const host = String(hostname || "").trim().toLowerCase();
  return host === "casalavoropro.pages.dev" || host.endsWith(".pages.dev");
}

export function enforceCanonicalAppUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (isPagesDevHost(parsed.hostname)) {
      return `${CANONICAL_APP_ORIGIN}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

export function resolveBaseAppOrigin(reqOriginOrUrl?: string): string {
  const candidates = [serverEnv.publicAppUrl, reqOriginOrUrl, CANONICAL_APP_ORIGIN];
  for (const candidate of candidates) {
    const raw = String(candidate || "").trim();
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      if (isPagesDevHost(parsed.hostname)) {
        return CANONICAL_APP_ORIGIN;
      }
      return parsed.origin;
    } catch {
      // ignora URL non validi
    }
  }
  return CANONICAL_APP_ORIGIN;
}

export function resolveLoginUrl(reqOriginOrUrl?: string): string {
  return `${resolveBaseAppOrigin(reqOriginOrUrl)}/login`;
}

export function resolveImpostaPasswordUrl(resetToken: string, reqOriginOrUrl?: string): string {
  const origin = resolveBaseAppOrigin(reqOriginOrUrl);
  return `${origin}/imposta-password?token=${encodeURIComponent(String(resetToken || "").trim())}`;
}

export interface EmailSendResult {
  ok: boolean;
  id?: string;
  from: string;
  to: string;
  status?: number;
  error?: string;
}

export async function sendResendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  const to = String(params.to || "").trim().toLowerCase();
  const from = serverEnv.resendFromEmail || DEFAULT_FROM_EMAIL;

  if (!isValidEmail(to)) {
    return {
      ok: false,
      from,
      to,
      status: 400,
      error: "Indirizzo email destinatario non valido.",
    };
  }

  const apiKey = serverEnv.resendApiKey;
  if (!apiKey) {
    return {
      ok: false,
      from,
      to,
      status: 503,
      error: "Chiave Resend (RESEND_API_KEY) non configurata nelle variabili d'ambiente del server.",
    };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg =
        String(data?.message || data?.error?.message || data?.error || "").trim() ||
        `Errore Resend HTTP ${response.status}`;
      return {
        ok: false,
        from,
        to,
        status: response.status >= 400 && response.status < 600 ? response.status : 502,
        error: msg,
      };
    }

    return {
      ok: true,
      id: data?.id ? String(data.id) : undefined,
      from,
      to,
      status: 200,
    };
  } catch (err: any) {
    return {
      ok: false,
      from,
      to,
      status: 502,
      error: String(err?.message || "Impossibile contattare il servizio email Resend."),
    };
  }
}

export async function sendTestEmail(params: {
  to: string;
  companyName?: string;
}): Promise<EmailSendResult> {
  const companyLabel = String(params.companyName || "").trim();
  const timestamp = new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" });
  const subject = "CasaLavoroPRO - Email di prova";

  const textLines = [
    "Questa è un'email di prova inviata dall'amministrazione di CasaLavoroPRO.",
    companyLabel ? `Scheda di riferimento: ${companyLabel}` : null,
    `Mittente configurato: ${DEFAULT_FROM_ADDRESS}`,
    `Data e ora invio: ${timestamp}`,
    "",
    "Se hai ricevuto questo messaggio, la configurazione di invio email tramite Resend è attiva e funzionante.",
  ].filter((x): x is string => x !== null);

  const html = `<!DOCTYPE html>
<html lang="it">
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
    <h2 style="margin:0 0 12px 0;font-size:18px;color:#0f172a;">CasaLavoroPRO - Email di prova</h2>
    <p style="margin:0 0 12px 0;font-size:14px;line-height:1.5;color:#334155;">
      Questa è un'email di prova inviata dal pannello di amministrazione di CasaLavoroPRO per verificare il funzionamento del servizio Resend.
    </p>
    ${
      companyLabel
        ? `<p style="margin:0 0 8px 0;font-size:14px;color:#334155;"><strong>Scheda di riferimento:</strong> ${escapeHtml(companyLabel)}</p>`
        : ""
    }
    <p style="margin:0 0 8px 0;font-size:14px;color:#334155;"><strong>Mittente:</strong> ${escapeHtml(DEFAULT_FROM_ADDRESS)}</p>
    <p style="margin:0 0 16px 0;font-size:14px;color:#334155;"><strong>Data invio:</strong> ${escapeHtml(timestamp)}</p>
    <p style="margin:0;font-size:13px;line-height:1.5;color:#475569;">
      La ricezione di questo messaggio conferma che l'invio delle email da ${escapeHtml(DEFAULT_FROM_ADDRESS)} è operativo.
    </p>
  </div>
</body>
</html>`;

  return sendResendEmail({
    to: params.to,
    subject,
    html,
    text: textLines.join("\n"),
  });
}

export async function sendWelcomeCredentialsEmail(params: {
  to: string;
  companyName: string;
  loginUrl: string;
  temporaryPassword: string;
}): Promise<EmailSendResult> {
  const to = String(params.to || "").trim().toLowerCase();
  const companyName = String(params.companyName || "la tua azienda").trim();
  const loginUrl =
    enforceCanonicalAppUrl(String(params.loginUrl || "")) || `${CANONICAL_APP_ORIGIN}/login`;
  const temporaryPassword = String(params.temporaryPassword || "").trim();

  const subject = `CasaLavoroPRO - Credenziali di accesso per ${companyName}`;

  const text = [
    `Gentile titolare di ${companyName},`,
    "",
    "La scheda della tua attività è stata inserita su CasaLavoroPRO.",
    "Di seguito trovi i dati per accedere alla tua area riservata:",
    "",
    `Link di accesso: ${loginUrl}`,
    `Email: ${to}`,
    `Password temporanea: ${temporaryPassword}`,
    "",
    "Al primo accesso il sistema ti chiederà obbligatoriamente di sostituire la password temporanea con una password personale.",
    "",
    `Per assistenza puoi rispondere a questa email o scrivere a ${DEFAULT_FROM_ADDRESS}.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="it">
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
    <h2 style="margin:0 0 12px 0;font-size:18px;color:#0f172a;">Accesso alla scheda su CasaLavoroPRO</h2>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.55;color:#334155;">
      La scheda per <strong>${escapeHtml(companyName)}</strong> è stata salvata su CasaLavoroPRO.
      Puoi accedere alla tua area riservata utilizzando le credenziali riportate qui sotto.
    </p>
    <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:14px 16px;margin:0 0 16px 0;">
      <p style="margin:0 0 8px 0;font-size:13px;color:#334155;">
        <strong>Link di accesso:</strong><br/>
        <a href="${escapeHtml(loginUrl)}" style="color:#ea580c;word-break:break-all;">${escapeHtml(loginUrl)}</a>
      </p>
      <p style="margin:0 0 8px 0;font-size:13px;color:#334155;">
        <strong>Email:</strong> ${escapeHtml(to)}
      </p>
      <p style="margin:0;font-size:13px;color:#334155;">
        <strong>Password temporanea:</strong>
        <code style="display:inline-block;background:#ffffff;border:1px solid #cbd5e1;border-radius:4px;padding:2px 6px;font-family:monospace;font-size:14px;color:#0f172a;">${escapeHtml(temporaryPassword)}</code>
      </p>
    </div>
    <p style="margin:0 0 14px 0;font-size:13px;line-height:1.5;color:#334155;">
      Al primo accesso verrà richiesto il cambio obbligatorio della password temporanea con una password personale di almeno 8 caratteri.
    </p>
    <p style="margin:0;font-size:12px;color:#64748b;">
      Mittente: ${escapeHtml(DEFAULT_FROM_ADDRESS)}
    </p>
  </div>
</body>
</html>`;

  return sendResendEmail({
    to,
    subject,
    html,
    text,
  });
}

export async function sendReviewRequestEmail(params: {
  to: string;
  companyName: string;
  reviewUrl: string;
}): Promise<EmailSendResult> {
  const to = String(params.to || "").trim().toLowerCase();
  const companyName = String(params.companyName || "la tua attività").trim();
  const safeUrl =
    enforceCanonicalAppUrl(String(params.reviewUrl || "")) ||
    `${CANONICAL_APP_ORIGIN}/?recensione-piattaforma=1#recensione-piattaforma`;

  const subject = `CasaLavoroPRO - Richiesta recensione per ${companyName}`;
  const text = [
    `Ciao ${companyName},`,
    "",
    "siamo lo staff di CasaLavoroPRO.",
    "Se hai avuto una buona esperienza sulla nostra piattaforma, puoi lasciare una breve recensione cliccando sul link qui sotto:",
    "",
    safeUrl,
    "",
    "Grazie per la collaborazione!",
    `Staff CasaLavoroPRO - ${DEFAULT_FROM_ADDRESS}`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="it">
<body style="margin:0;padding:24px;background-color:#0b132b;font-family:Arial,Helvetica,sans-serif;color:#f8fafc;">
  <div style="max-width:560px;margin:0 auto;background:#111c3a;border:1px solid #1e293b;border-radius:14px;padding:28px;">
    <h2 style="margin:0 0 12px 0;font-size:19px;color:#ffffff;">Lascia una recensione su CasaLavoroPRO</h2>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.55;color:#cbd5e1;">
      Ciao <strong>${escapeHtml(companyName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.55;color:#cbd5e1;">
      Se hai avuto una buona esperienza con la tua scheda su CasaLavoroPRO, puoi lasciare una breve recensione cliccando sul pulsante qui sotto:
    </p>
    <div style="margin:24px 0;text-align:center;">
      <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background-color:#FF5500;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:10px;">
        Lascia una recensione
      </a>
    </div>
    <p style="margin:0 0 12px 0;font-size:12px;line-height:1.5;color:#94a3b8;">
      Se il pulsante non si apre, copia questo link nel browser:
      <br/>
      <a href="${escapeHtml(safeUrl)}" style="color:#FF5500;word-break:break-all;">${escapeHtml(safeUrl)}</a>
    </p>
    <p style="margin:0;font-size:12px;color:#64748b;">
      Staff CasaLavoroPRO · ${escapeHtml(DEFAULT_FROM_ADDRESS)}
    </p>
  </div>
</body>
</html>`;

  return sendResendEmail({
    to,
    subject,
    html,
    text,
  });
}

export async function sendPlatformReviewInviteEmail(params: {
  to: string;
  recipientName?: string;
  reviewUrl: string;
  subject?: string;
  customMessage?: string;
}): Promise<EmailSendResult> {
  const to = String(params.to || "").trim().toLowerCase();
  const recipientName = String(params.recipientName || "").trim();
  const safeUrl =
    enforceCanonicalAppUrl(String(params.reviewUrl || "")) || `${CANONICAL_APP_ORIGIN}/recensione-piattaforma`;
  const rawSubject = String(params.subject || "Lascia una recensione su CasaLavoroPRO")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 180);
  const subject = rawSubject || "Lascia una recensione su CasaLavoroPRO";

  const greeting = recipientName ? `Ciao ${recipientName},` : "Ciao,";
  const defaultBody = [
    greeting,
    "",
    "grazie per esserti registrato su CasaLavoroPRO.",
    "Per aiutarci a far crescere la nostra piattaforma gratuita, puoi lasciare una breve recensione cliccando sul link diretto qui sotto (non serve effettuare il login):",
    "",
    safeUrl,
    "",
    "Grazie per il tuo tempo,",
    `Staff CasaLavoroPRO - ${DEFAULT_FROM_ADDRESS}`,
  ].join("\n");

  const customRaw = String(params.customMessage || "").trim();
  const textBody = customRaw
    ? `${customRaw.includes(safeUrl) ? customRaw : `${customRaw}\n\n${safeUrl}`}\n\nStaff CasaLavoroPRO - ${DEFAULT_FROM_ADDRESS}`
    : defaultBody;

  const htmlMessageBlock = customRaw
    ? customRaw
        .split(/\r?\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map(
          (line) =>
            `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.55;color:#cbd5e1;word-break:break-word;">${escapeHtml(line)}</p>`
        )
        .join("\n    ")
    : `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.55;color:#cbd5e1;">
      ${escapeHtml(greeting)}
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.55;color:#cbd5e1;">
      Grazie per esserti registrato su CasaLavoroPRO. Per aiutarci a far crescere la nostra piattaforma gratuita, puoi lasciare una breve recensione cliccando sul pulsante qui sotto (non serve effettuare il login):
    </p>`;

  const html = `<!DOCTYPE html>
<html lang="it">
<body style="margin:0;padding:24px;background-color:#0b132b;font-family:Arial,Helvetica,sans-serif;color:#f8fafc;">
  <div style="max-width:560px;margin:0 auto;background:#111c3a;border:1px solid #1e293b;border-radius:14px;padding:28px;">
    <h2 style="margin:0 0 14px 0;font-size:19px;color:#ffffff;">Lascia una recensione su CasaLavoroPRO</h2>
    ${htmlMessageBlock}
    <div style="margin:24px 0;text-align:center;">
      <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background-color:#FF5500;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:10px;">
        Lascia una recensione
      </a>
    </div>
    <p style="margin:0 0 12px 0;font-size:12px;line-height:1.5;color:#94a3b8;">
      Se il pulsante non si apre, copia questo link nel browser:
      <br/>
      <a href="${escapeHtml(safeUrl)}" style="color:#FF5500;word-break:break-all;">${escapeHtml(safeUrl)}</a>
    </p>
    <p style="margin:0;font-size:12px;color:#64748b;">
      Staff CasaLavoroPRO - ${escapeHtml(DEFAULT_FROM_ADDRESS)}
    </p>
  </div>
</body>
</html>`;

  return sendResendEmail({
    to,
    subject,
    html,
    text: textBody,
  });
}

export async function sendActivationLinkEmail(params: {
  to: string;
  companyName: string;
  activationUrl: string;
  expiresInHours?: number;
}): Promise<EmailSendResult> {
  const to = String(params.to || "").trim().toLowerCase();
  const companyName = String(params.companyName || "la tua azienda").trim();
  const rawUrl = String(params.activationUrl || "").trim();
  const expiresHours = Math.max(1, Math.round(Number(params.expiresInHours || 48)));

  const safeUrl = enforceCanonicalAppUrl(rawUrl);
  if (!safeUrl) {
    return {
      ok: false,
      from: serverEnv.resendFromEmail || DEFAULT_FROM_EMAIL,
      to,
      status: 400,
      error: "URL di attivazione non valido.",
    };
  }

  const subject = `CasaLavoroPRO - Attiva il profilo e imposta la password per ${companyName}`;

  const text = [
    `Gentile titolare di ${companyName},`,
    "",
    "La scheda della tua attività è stata inserita su CasaLavoroPRO.",
    `Per attivare l'accesso e scegliere la tua password personale, apri il seguente link entro ${expiresHours} ore:`,
    "",
    safeUrl,
    "",
    `Email di riferimento: ${to}`,
    "",
    `Per assistenza puoi rispondere a questa email o scrivere a ${DEFAULT_FROM_ADDRESS}.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="it">
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
    <h2 style="margin:0 0 12px 0;font-size:19px;color:#0f172a;">Attiva la tua scheda su CasaLavoroPRO</h2>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.55;color:#334155;">
      La scheda per <strong>${escapeHtml(companyName)}</strong> è pronta su CasaLavoroPRO.
      Clicca sul pulsante qui sotto per impostare la tua password personale e accedere al profilo.
    </p>
    <div style="margin:24px 0;text-align:center;">
      <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background-color:#ea580c;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:8px;">
        Imposta la tua password
      </a>
    </div>
    <p style="margin:0 0 10px 0;font-size:12px;line-height:1.5;color:#475569;">
      Il link è personale e resterà valido per ${expiresHours} ore. Se il pulsante non si apre, copia questo indirizzo nel browser:
    </p>
    <p style="margin:0 0 16px 0;font-size:12px;word-break:break-all;">
      <a href="${escapeHtml(safeUrl)}" style="color:#ea580c;">${escapeHtml(safeUrl)}</a>
    </p>
    <p style="margin:0;font-size:12px;color:#64748b;">
      Mittente: ${escapeHtml(DEFAULT_FROM_ADDRESS)}
    </p>
  </div>
</body>
</html>`;

  return sendResendEmail({
    to,
    subject,
    html,
    text,
  });
}
