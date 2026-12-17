export const PHOTO_MAX_PX = 800;
export const LOGO_MAX_PX = 400;
export const MEDIA_WEBP_QUALITY = 0.68;
export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_PRE_COMPRESS_BYTES = 15 * 1024 * 1024;

export interface WebpCompressionResult {
    dataUrl: string;
    blob: Blob | null;
    mime: string;
    width: number;
    height: number;
    originalWidth: number;
    originalHeight: number;
    sizeBytes: number;
    originalSizeBytes: number;
    hasTransparency: boolean;
}

export interface PreparedMediaFile {
    file: File;
    name: string;
    size: number;
    mime: string;
    width?: number;
    height?: number;
}

export interface MediaCompressOptions {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    kind?: "photo" | "logo";
    targetMaxBytes?: number;
}

const ALLOWED_IMG_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/avif"]);
const EXT_TO_MIME: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp",
    avif: "image/avif",
};

export function optimizeRemoteImg(url: string, width = PHOTO_MAX_PX): string {
    if (!url || typeof url !== "string") return url;
    try {
        const u = new URL(url);
        if (u.hostname.includes("unsplash.com")) {
            u.searchParams.set("fm", "webp");
            u.searchParams.set("q", "70");
            u.searchParams.set("w", String(Math.min(width, PHOTO_MAX_PX)));
            u.searchParams.set("auto", "format,compress");
            u.searchParams.set("fit", "crop");
            return u.toString();
        }
        if (u.hostname.includes("pexels.com")) {
            u.searchParams.delete("dpr");
            u.searchParams.delete("h");
            u.searchParams.set("auto", "compress");
            u.searchParams.set("cs", "tinysrgb");
            u.searchParams.set("w", String(Math.min(width, PHOTO_MAX_PX)));
            return u.toString();
        }
        return url;
    } catch {
        return url;
    }
}

export function resolveImageMimeClient(file: File | null | undefined): string {
    if (!file) return "";
    const rawType = String(file.type || "").split(";")[0].trim().toLowerCase();
    if (rawType === "image/jpg") return "image/jpeg";
    if (ALLOWED_IMG_MIMES.has(rawType)) return rawType;
    const ext = String(file.name || "").split(".").pop()?.trim().toLowerCase() || "";
    return EXT_TO_MIME[ext] || "";
}

function estimateDataUrlBytes(dataUrl: string): number {
    const idx = String(dataUrl || "").indexOf(",");
    if (idx < 0) return 0;
    const payload = dataUrl.slice(idx + 1);
    return Math.round((payload.length * 3) / 4);
}

export function dataUrlToBlobClient(dataUrl: string): Blob | null {
    try {
        const parts = String(dataUrl || "").split(",");
        if (parts.length < 2) return null;
        const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
        const mime = mimeMatch ? mimeMatch[1] : "image/webp";
        const binStr = atob(parts[1]);
        const len = binStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binStr.charCodeAt(i);
        }
        return new Blob([bytes], { type: mime });
    } catch {
        return null;
    }
}

function blobToDataUrlClient(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Impossibile convertire l'immagine ottimizzata."));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(blob);
    });
}

function canvasHasAlpha(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
    try {
        const { data } = ctx.getImageData(0, 0, width, height);
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 252) return true;
        }
    } catch {
        return false;
    }
    return false;
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality = MEDIA_WEBP_QUALITY): Promise<Blob | null> {
    return new Promise((resolve) => {
        if (typeof canvas.toBlob !== "function") {
            resolve(null);
            return;
        }
        canvas.toBlob(
            (blob) => {
                if (blob && blob.type === "image/webp" && blob.size > 0) {
                    resolve(blob);
                } else {
                    resolve(null);
                }
            },
            "image/webp",
            quality
        );
    });
}

function encodeCanvasToWebpSync(canvas: HTMLCanvasElement, quality = MEDIA_WEBP_QUALITY): string {
    const webpOut = canvas.toDataURL("image/webp", quality);
    if (webpOut.startsWith("data:image/webp")) return webpOut;
    return canvas.toDataURL("image/jpeg", quality);
}

function resolveBounds(opts: MediaCompressOptions = {}): { maxWidth: number; maxHeight: number; quality: number; targetMaxBytes: number } {
    const defaultMax = opts.kind === "logo" ? LOGO_MAX_PX : PHOTO_MAX_PX;
    const cap = opts.kind === "logo" ? LOGO_MAX_PX : PHOTO_MAX_PX;
    const requestedW = typeof opts.maxWidth === "number" && opts.maxWidth > 0 ? opts.maxWidth : defaultMax;
    const requestedH = typeof opts.maxHeight === "number" && opts.maxHeight > 0 ? opts.maxHeight : defaultMax;
    const maxWidth = Math.min(requestedW, cap);
    const maxHeight = Math.min(requestedH, cap);
    const quality =
        typeof opts.quality === "number" && opts.quality > 0.1 && opts.quality <= 1
            ? Math.min(opts.quality, 0.78)
            : MEDIA_WEBP_QUALITY;
    const targetMaxBytes =
        typeof opts.targetMaxBytes === "number" && opts.targetMaxBytes > 0
            ? opts.targetMaxBytes
            : opts.kind === "logo"
              ? 90 * 1024
              : 180 * 1024;
    return { maxWidth, maxHeight, quality, targetMaxBytes };
}

async function renderImageSourceToWebp(
    img: HTMLImageElement,
    {
        maxWidth,
        maxHeight,
        quality,
        targetMaxBytes,
        originalSizeBytes = 0,
        isOpaqueInput = false,
    }: {
        maxWidth: number;
        maxHeight: number;
        quality: number;
        targetMaxBytes: number;
        originalSizeBytes?: number;
        isOpaqueInput?: boolean;
    }
): Promise<WebpCompressionResult> {
    const originalWidth = img.naturalWidth || img.width || 1;
    const originalHeight = img.naturalHeight || img.height || 1;
    let width = originalWidth;
    let height = originalHeight;
    if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        throw new Error("Contesto grafico non disponibile per la conversione WebP.");
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const hasTransparency = isOpaqueInput ? false : canvasHasAlpha(ctx, width, height);
    let currentQuality = quality;
    let blob = await canvasToWebpBlob(canvas, currentQuality);

    // Riduce progressivamente la qualità se il WebP risultante è ancora pesante
    if (blob && blob.size > targetMaxBytes) {
        for (const nextQ of [0.6, 0.52, 0.44]) {
            if (nextQ >= currentQuality) continue;
            const retryBlob = await canvasToWebpBlob(canvas, nextQ);
            if (retryBlob && retryBlob.size < blob.size) {
                blob = retryBlob;
                currentQuality = nextQ;
            }
            if (blob.size <= targetMaxBytes) break;
        }
    }

    let dataUrl = "";
    if (blob) {
        dataUrl = await blobToDataUrlClient(blob);
    } else {
        dataUrl = encodeCanvasToWebpSync(canvas, currentQuality);
        blob = dataUrlToBlobClient(dataUrl);
    }

    return {
        dataUrl,
        blob,
        mime: blob?.type || "image/webp",
        width,
        height,
        originalWidth,
        originalHeight,
        sizeBytes: blob?.size || estimateDataUrlBytes(dataUrl),
        originalSizeBytes,
        hasTransparency,
    };
}

export function compressToWebpWithMeta(file: File, options: MediaCompressOptions = {}): Promise<WebpCompressionResult> {
    const bounds = resolveBounds(options);
    return new Promise((resolve, reject) => {
        const mime = resolveImageMimeClient(file);
        if (!file || !mime) {
            reject(new Error("Seleziona un file immagine valido (JPG, PNG, WebP)."));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Impossibile leggere il file immagine."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Formato immagine non supportato."));
            img.onload = async () => {
                try {
                    const isOpaqueInput = mime === "image/jpeg";
                    const res = await renderImageSourceToWebp(img, {
                        ...bounds,
                        originalSizeBytes: file.size || 0,
                        isOpaqueInput,
                    });
                    resolve(res);
                } catch (err) {
                    reject(err instanceof Error ? err : new Error("Impossibile convertire l'immagine in WebP."));
                }
            };
            img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
    });
}

export async function compressPhotoToWebpDataUrl(file: File, options: MediaCompressOptions = {}): Promise<string> {
    const res = await compressToWebpWithMeta(file, { ...options, kind: "photo" });
    return res.dataUrl;
}

export async function compressLogoToWebpDataUrl(file: File, options: MediaCompressOptions = {}): Promise<string> {
    const res = await compressToWebpWithMeta(file, { ...options, kind: "logo" });
    return res.dataUrl;
}

export async function compressPhotoToWebpFile(file: File, options: MediaCompressOptions = {}): Promise<PreparedMediaFile> {
    if (!file) throw new Error("File immagine non valido.");
    if (file.size > MAX_PRE_COMPRESS_BYTES) {
        throw new Error(`La foto "${file.name}" supera il limite massimo di 15 MB.`);
    }
    const res = await compressToWebpWithMeta(file, { ...options, kind: options.kind || "photo" });
    const blob = res.blob || dataUrlToBlobClient(res.dataUrl);
    if (!blob || blob.size === 0) {
        throw new Error(`Impossibile convertire "${file.name || "immagine"}" in WebP.`);
    }
    if (blob.size > MAX_MEDIA_UPLOAD_BYTES) {
        throw new Error(`La foto "${file.name}" supera il limite di 5 MB anche dopo la conversione WebP.`);
    }
    const baseName = String(file.name || "immagine").replace(/\.[^.]+$/, "");
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const outFile = new File([blob], `${baseName}.${ext}`, { type: blob.type || "image/webp" });
    return {
        file: outFile,
        name: outFile.name,
        size: outFile.size,
        mime: outFile.type,
        width: res.width,
        height: res.height,
    };
}

export async function compressLogoToWebpFile(file: File, options: MediaCompressOptions = {}): Promise<PreparedMediaFile> {
    return compressPhotoToWebpFile(file, {
        ...options,
        kind: "logo",
        maxWidth: LOGO_MAX_PX,
        maxHeight: LOGO_MAX_PX,
        quality: MEDIA_WEBP_QUALITY,
    });
}

export async function uploadMediaFileToApi(
    apiClient: { post: (url: string, data: FormData, config?: any) => Promise<any> },
    file: File,
    {
        endpoint = "/admin/mercatino/upload-foto",
        fieldName = "files",
        kind = "photo",
        headers,
    }: {
        endpoint?: string;
        fieldName?: string;
        kind?: "photo" | "logo";
        headers?: Record<string, string>;
    } = {}
): Promise<{ id: string; path: string; filename: string; width?: number; height?: number; sizeBytes: number }> {
    const prepared =
        kind === "logo"
            ? await compressLogoToWebpFile(file)
            : await compressPhotoToWebpFile(file);

    const fd = new FormData();
    fd.append(fieldName, prepared.file, prepared.name);
    const { data } = await apiClient.post(endpoint, fd, headers ? { headers } : undefined);
    const uploadedFirst = Array.isArray(data?.files) ? data.files[0] : data?.logo ? { path: data.logo, filename: prepared.name } : null;
    const resolvedPath = String(uploadedFirst?.path || uploadedFirst?.logo || "").trim();
    if (!resolvedPath) {
        throw new Error("Risposta upload immagine non valida.");
    }
    return {
        id: String(uploadedFirst?.id || `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
        path: resolvedPath,
        filename: String(uploadedFirst?.filename || prepared.name),
        width: prepared.width,
        height: prepared.height,
        sizeBytes: prepared.size,
    };
}

export async function convertImageUrlToWebpFileOrPath(
    url: string,
    {
        kind = "photo",
        apiClient,
        uploadEndpoint = "/admin/mercatino/upload-foto",
        headers,
    }: {
        kind?: "photo" | "logo";
        apiClient?: { post: (url: string, data: FormData, config?: any) => Promise<any> };
        uploadEndpoint?: string;
        headers?: Record<string, string>;
    } = {}
): Promise<{ path: string; converted: boolean; filename: string; uploadedToBlob?: boolean }> {
    const clean = String(url || "").trim();
    if (!clean) return { path: "", converted: false, filename: "immagine.webp" };

    const targetWidth = kind === "logo" ? LOGO_MAX_PX : PHOTO_MAX_PX;

    if (clean.startsWith("data:image/")) {
        const blob = dataUrlToBlobClient(clean);
        if (blob && typeof window !== "undefined") {
            try {
                const file = new File([blob], "immagine", { type: blob.type || "image/png" });
                if (apiClient) {
                    const up = await uploadMediaFileToApi(apiClient, file, {
                        endpoint: uploadEndpoint,
                        kind,
                        headers,
                    });
                    return { path: up.path, converted: true, filename: up.filename, uploadedToBlob: true };
                }
                const compressed = await compressToWebpWithMeta(file, { kind });
                return { path: compressed.dataUrl, converted: true, filename: "immagine.webp", uploadedToBlob: false };
            } catch {
                return { path: clean, converted: clean.startsWith("data:image/webp"), filename: "immagine.webp" };
            }
        }
        return { path: clean, converted: clean.startsWith("data:image/webp"), filename: "immagine.webp" };
    }

    if (typeof window === "undefined") {
        return { path: optimizeRemoteImg(clean, targetWidth), converted: false, filename: "immagine.webp" };
    }

    try {
        const resp = await fetch(clean, { mode: "cors" });
        if (resp.ok) {
            const fetchedBlob = await resp.blob();
            if (fetchedBlob && fetchedBlob.type?.startsWith("image/")) {
                const baseName = clean.split("/").pop()?.split("?")[0]?.replace(/\.[^.]+$/, "") || "immagine";
                const file = new File([fetchedBlob], baseName, { type: fetchedBlob.type });
                if (apiClient) {
                    const up = await uploadMediaFileToApi(apiClient, file, {
                        endpoint: uploadEndpoint,
                        kind,
                        headers,
                    });
                    return {
                        path: up.path,
                        converted: true,
                        filename: up.filename || `${baseName}.webp`,
                        uploadedToBlob: true,
                    };
                }
                const compressed = await compressToWebpWithMeta(file, { kind });
                if (compressed?.dataUrl?.startsWith("data:image/webp")) {
                    return {
                        path: compressed.dataUrl,
                        converted: true,
                        filename: `${baseName}.webp`,
                        uploadedToBlob: false,
                    };
                }
            }
        }
    } catch {
        // Fallback silenzioso a URL remoto ottimizzato se CORS blocca il fetch client-side
    }

    const fallbackName = clean.split("/").pop()?.split("?")[0] || "immagine.jpg";
    return {
        path: optimizeRemoteImg(clean, targetWidth),
        converted: false,
        filename: fallbackName,
        uploadedToBlob: false,
    };
}
