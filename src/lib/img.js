// Ottimizza le immagini remote (Unsplash/Pexels) richiedendo WebP, qualità e larghezza
// adeguate. Le immagini del nostro dominio (già ottimizzate in WebP lato backend) restano invariate.
export function optimizeRemoteImg(url, width = 800) {
    if (!url || typeof url !== "string") return url;
    try {
        const u = new URL(url);
        if (u.hostname.includes("unsplash.com")) {
            u.searchParams.set("fm", "webp");
            u.searchParams.set("q", "70");
            u.searchParams.set("w", String(width));
            u.searchParams.set("auto", "format,compress");
            u.searchParams.set("fit", "crop");
            return u.toString();
        }
        if (u.hostname.includes("pexels.com")) {
            u.searchParams.delete("dpr");
            u.searchParams.delete("h");
            u.searchParams.set("auto", "compress");
            u.searchParams.set("cs", "tinysrgb");
            u.searchParams.set("w", String(width));
            return u.toString();
        }
        return url;
    } catch {
        return url;
    }
}

function canvasHasAlpha(ctx, width, height) {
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

function estimateDataUrlBytes(dataUrl) {
    const idx = String(dataUrl || "").indexOf(",");
    if (idx < 0) return 0;
    const payload = dataUrl.slice(idx + 1);
    return Math.round((payload.length * 3) / 4);
}

function canvasToWebpBlob(canvas, quality = 0.82) {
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

function blobToDataUrlClient(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Impossibile convertire l'immagine ottimizzata."));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(blob);
    });
}

function encodeCanvasToWebpSync(canvas, quality = 0.82, hasTransparency = false) {
    const webpOut = canvas.toDataURL("image/webp", quality);
    if (webpOut.startsWith("data:image/webp")) return webpOut;
    return hasTransparency ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", quality);
}

async function renderImageSourceToWebp(img, { maxWidth = 1280, maxHeight = 960, quality = 0.82, originalSizeBytes = 0, isOpaqueInput = false } = {}) {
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
    let blob = await canvasToWebpBlob(canvas, quality);
    let dataUrl = "";
    if (blob) {
        dataUrl = await blobToDataUrlClient(blob);
    } else {
        dataUrl = encodeCanvasToWebpSync(canvas, quality, hasTransparency);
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

// Ridimensiona proporzionalmente (lato più lungo <= maxWidth/maxHeight) e converte automaticamente in WebP preservando l'eventuale trasparenza.
export function compressImageWithMeta(file, { maxWidth = 1280, maxHeight = 960, quality = 0.82 } = {}) {
    return new Promise((resolve, reject) => {
        if (!file || (!file.type?.startsWith("image/") && !/\.(?:jpg|jpeg|png|webp|gif|bmp|avif)$/i.test(file.name || ""))) {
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
                    const isOpaqueInput = file.type === "image/jpeg" || file.type === "image/jpg";
                    const res = await renderImageSourceToWebp(img, {
                        maxWidth,
                        maxHeight,
                        quality,
                        originalSizeBytes: file.size || 0,
                        isOpaqueInput,
                    });
                    resolve(res);
                } catch {
                    const fallback = String(reader.result);
                    resolve({
                        dataUrl: fallback,
                        blob: null,
                        mime: file.type || "image/jpeg",
                        width: img.naturalWidth || img.width,
                        height: img.naturalHeight || img.height,
                        originalWidth: img.naturalWidth || img.width,
                        originalHeight: img.naturalHeight || img.height,
                        sizeBytes: estimateDataUrlBytes(fallback),
                        originalSizeBytes: file.size || 0,
                        hasTransparency: false,
                    });
                }
            };
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

// Ridimensiona e converte un'immagine locale in WebP Data URL (bilanciato per desktop, tablet e mobile).
export async function compressImageToDataUrl(file, { maxWidth = 1280, maxHeight = 960, quality = 0.82 } = {}) {
    const res = await compressImageWithMeta(file, { maxWidth, maxHeight, quality });
    return res.dataUrl;
}

// Tenta la conversione in WebP di un URL immagine esterno (se CORS lo consente); altrimenti restituisce l'URL ottimizzato senza errori.
export async function convertImageUrlToWebP(url, { maxWidth = 1280, maxHeight = 960, quality = 0.82 } = {}) {
    const clean = String(url || "").trim();
    if (!clean) return { path: "", converted: false, filename: "immagine.webp" };
    if (clean.startsWith("data:image/webp")) {
        return { path: clean, converted: true, filename: "immagine.webp" };
    }
    if (typeof window === "undefined") {
        return { path: optimizeRemoteImg(clean, maxWidth), converted: false, filename: "immagine.jpg" };
    }

    try {
        const resp = await fetch(clean, { mode: "cors" });
        if (resp.ok) {
            const fetchedBlob = await resp.blob();
            if (fetchedBlob && fetchedBlob.type?.startsWith("image/")) {
                const file = new File([fetchedBlob], "remote-image", { type: fetchedBlob.type });
                const compressed = await compressImageWithMeta(file, { maxWidth, maxHeight, quality });
                if (compressed?.dataUrl?.startsWith("data:image/webp") && compressed.sizeBytes <= 2.5 * 1024 * 1024) {
                    const baseName = clean.split("/").pop()?.split("?")[0]?.replace(/\.[^.]+$/, "") || "immagine";
                    return {
                        path: compressed.dataUrl,
                        converted: true,
                        filename: `${baseName}.webp`,
                    };
                }
            }
        }
    } catch {
        // Fallback silenzioso a URL remoto ottimizzato se il server esterno blocca CORS
    }

    const fallbackName = clean.split("/").pop()?.split("?")[0] || "immagine.jpg";
    return {
        path: optimizeRemoteImg(clean, maxWidth),
        converted: false,
        filename: fallbackName,
    };
}

const ALLOWED_WORK_IMG_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXT_TO_WORK_MIME = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
};

export function resolveImageMimeClient(file) {
    if (!file) return "";
    const rawType = String(file.type || "").split(";")[0].trim().toLowerCase();
    if (rawType === "image/jpg") return "image/jpeg";
    if (ALLOWED_WORK_IMG_MIMES.has(rawType)) return rawType;
    const ext = String(file.name || "").split(".").pop()?.trim().toLowerCase() || "";
    return EXT_TO_WORK_MIME[ext] || "";
}

function dataUrlToBlobClient(dataUrl) {
    const parts = String(dataUrl || "").split(",");
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const binStr = atob(parts[1]);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
}

export async function prepareWorkPhotoFile(file, { maxBytes = 5 * 1024 * 1024, maxPreCompressBytes = 15 * 1024 * 1024 } = {}) {
    if (!file) throw new Error("File immagine non valido.");
    const mime = resolveImageMimeClient(file);
    if (!mime) {
        throw new Error(`Formato non supportato per "${file.name || "immagine"}". Usa JPG, PNG o WEBP.`);
    }
    if (file.size > maxPreCompressBytes) {
        throw new Error(`La foto "${file.name}" supera il limite massimo di 15 MB.`);
    }

    // Converte e ottimizza sempre in WebP (anche immagini <= 1.5 MB) per garantire formato WebP uniforme su desktop, tablet e mobile
    try {
        const sourceFile = file.type?.startsWith("image/") ? file : new File([file], file.name || "foto.jpg", { type: mime });
        const compressed = await compressImageWithMeta(sourceFile, {
            maxWidth: 1280,
            maxHeight: 960,
            quality: 0.82,
        });
        const blob = compressed.blob || dataUrlToBlobClient(compressed.dataUrl);
        if (blob && blob.size > 0 && blob.size <= maxBytes) {
            const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
            const baseName = String(file.name || "foto").replace(/\.[^.]+$/, "");
            const outFile = new File([blob], `${baseName}.${ext}`, { type: blob.type });
            return {
                file: outFile,
                name: outFile.name,
                size: outFile.size,
                mime: blob.type,
            };
        }
    } catch {
        // fallback al check diretto sotto
    }

    if (file.size > maxBytes) {
        throw new Error(`La foto "${file.name}" supera il limite di 5 MB anche dopo l'ottimizzazione.`);
    }
    const normalizedFile = file.type === mime ? file : new File([file], file.name || "foto.jpg", { type: mime });
    return {
        file: normalizedFile,
        name: normalizedFile.name || "foto.jpg",
        size: normalizedFile.size,
        mime,
    };
}

