# Configurazione Cloudflare Pages e R2 Media per CasaLavoroPRO

Questa guida descrive la configurazione di Cloudflare R2 e Cloudflare Pages per servire immagini e allegati pubblici tramite dominio dedicato (`MEDIA_PUBLIC_URL`) con fallback automatico sul proxy Edge `/media/*` (`functions/media/[[path]].ts`).

---

## 1. Bucket R2 e dominio pubblico

1. Nella dashboard Cloudflare accedere alla sezione **R2 Object Storage**.
2. Creare il bucket R2:
   - Nome bucket: `casalavoropro-media`
3. Collegare il dominio pubblico personalizzato al bucket:
   - Dominio pubblico consigliato: `https://media.casalavoropro.com`
   - Assicurarsi che il record DNS per `media.casalavoropro.com` punti al bucket R2 nella stessa zona Cloudflare.

---

## 2. Binding Cloudflare Pages (`MEDIA_BUCKET`)

Nel progetto Cloudflare Pages (`casalavoropro`):

1. Aprire **Settings -> Functions -> R2 bucket bindings**.
2. Aggiungere il binding sia per **Production** sia per **Preview**:
   - **Variable name**: `MEDIA_BUCKET`
   - **R2 bucket**: `casalavoropro-media`
3. La funzione Edge `functions/media/[[path]].ts` intercetta automaticamente tutte le richieste verso `/media/*`:
   - Legge prima dal binding `env.MEDIA_BUCKET`.
   - Se l'oggetto non e ancora presente su R2, esegue il fallback su Neon PostgreSQL (`file_blobs`).
   - I file con `is_public = FALSE` non vengono esposti pubblicamente su `/media/*` (restituiscono stato `403`) e restano accessibili solo tramite endpoint autenticati `/api/files/*`.

---

## 3. Variabili d'ambiente

Configurare in **Cloudflare Pages -> Settings -> Environment variables** (Production e Preview) e localmente in `.env` / `.dev.vars` per lo script di migrazione:

- `NEON_DATABASE_URL`: stringa di connessione PostgreSQL Neon.
- `MEDIA_PUBLIC_URL`: URL pubblico base del bucket R2 senza slash finale (es. `https://media.casalavoropro.com`). Se omessa, il sistema utilizza il percorso proxy `/media/...`.
- `R2_ACCOUNT_ID`: ID account Cloudflare.
- `R2_ACCESS_KEY_ID`: Access Key ID del token API S3 R2 (permessi lettura e scrittura sul bucket `casalavoropro-media`).
- `R2_SECRET_ACCESS_KEY`: Secret Access Key del token API S3 R2.
- `R2_BUCKET`: `casalavoropro-media`.
- `R2_ENDPOINT` (opzionale): override esplicito endpoint S3 (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`).

---

## 4. Cache HTTP, WebP e gestione ETag / 304

- **Compressione lato client (`src/lib/media.ts`)**: foto e gallerie vengono convertite in WebP fino a `800px` (qualita `0.7`), i loghi fino a `400px`.
- **Header di cache immutabile**: sia `functions/media/[[path]].ts` sia `server/media.ts` inviano:
  - `Cache-Control: public, max-age=31536000, immutable`
  - `X-Content-Type-Options: nosniff`
  - `Accept-Ranges: bytes`
- **Validazione condizionale (`ETag` / `304`)**:
  - Ogni risposta espone un header `ETag` forte (dall'oggetto R2 oppure SHA-256 del blob).
  - Quando il client invia `If-None-Match` corrispondente all'`ETag`, la risposta restituisce `304 Not Modified` senza ritrasferire il payload binario.
- **Asset statici PWA (`public/_headers`)**: mantiene `max-age=0, must-revalidate` su `/sw.js` e `public, max-age=3600` su `/manifest.webmanifest`.

---

## 5. Migrazione Neon -> R2 (senza eliminazione dati)

1. Applicare la migrazione SQL non distruttiva su Neon (`db/migrations/0002_media_r2.sql`) per aggiungere le colonne di tracciamento (`r2_key`, `r2_etag`, `r2_url`, `sha256`, `storage_provider`, `migrated_to_r2_at`) su `file_blobs` senza eseguire alcun `DROP` o `DELETE` e mantenendo `data_base64` come fallback:

```bash
psql "$NEON_DATABASE_URL" -f db/migrations/0002_media_r2.sql
```

2. Eseguire una simulazione a vuoto sui primi 10 record:

```bash
npm run migrate:dry
```

3. Eseguire la migrazione effettiva su R2 mantenendo i blob originali su Neon:

```bash
node scripts/migrate-blobs-to-r2.mjs --batch 25
```

4. Opzionalmente, dopo aver verificato la disponibilita su R2, aggiornare i percorsi salvati nelle tabelle applicative da `/api/files/*` verso `MEDIA_PUBLIC_URL` o `/media/*`:

```bash
node scripts/migrate-blobs-to-r2.mjs --rewrite-urls
```
