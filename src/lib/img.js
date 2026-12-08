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

// Ridimensiona proporzionalmente (lato più lungo <= maxWidth/maxHeight) e comprime preservando l'eventuale trasparenza.
export function compressImageWithMeta(file, { maxWidth = 960, maxHeight = 960, quality = 0.8 } = {}) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type?.startsWith("image/")) {
            reject(new Error("Seleziona un file immagine valido (JPG, PNG, WebP)."));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Impossibile leggere il file immagine."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Formato immagine non supportato."));
            img.onload = () => {
                const originalWidth = img.naturalWidth || img.width;
                const originalHeight = img.naturalHeight || img.height;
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
                    const fallback = String(reader.result);
                    resolve({
                        dataUrl: fallback,
                        width,
                        height,
                        originalWidth,
                        originalHeight,
                        sizeBytes: estimateDataUrlBytes(fallback),
                        originalSizeBytes: file.size || 0,
                        hasTransparency: false,
                    });
                    return;
                }
                ctx.clearRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);

                const isOpaqueInput = file.type === "image/jpeg" || file.type === "image/jpg";
                const hasTransparency = isOpaqueInput ? false : canvasHasAlpha(ctx, width, height);

                let out = "";
                if (hasTransparency) {
                    const webpOut = canvas.toDataURL("image/webp", quality);
                    out = webpOut.startsWith("data:image/webp") ? webpOut : canvas.toDataURL("image/png");
                } else {
                    const webpOut = canvas.toDataURL("image/webp", quality);
                    const jpegOut = canvas.toDataURL("image/jpeg", quality);
                    if (webpOut.startsWith("data:image/webp") && webpOut.length <= jpegOut.length) {
                        out = webpOut;
                    } else {
                        out = jpegOut;
                    }
                }

                resolve({
                    dataUrl: out,
                    width,
                    height,
                    originalWidth,
                    originalHeight,
                    sizeBytes: estimateDataUrlBytes(out),
                    originalSizeBytes: file.size || 0,
                    hasTransparency,
                });
            };
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

// Ridimensiona e comprime un'immagine locale in Data URL (WebP/JPEG o PNG trasparente) per salvataggio sicuro su Neon/Cloudflare.
export async function compressImageToDataUrl(file, { maxWidth = 960, maxHeight = 960, quality = 0.8 } = {}) {
    const res = await compressImageWithMeta(file, { maxWidth, maxHeight, quality });
    return res.dataUrl;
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
    if (file.size <= 1.5 * 1024 * 1024) {
        const normalizedFile = file.type === mime ? file : new File([file], file.name || "foto.jpg", { type: mime });
        return {
            file: normalizedFile,
            name: normalizedFile.name || "foto.jpg",
            size: normalizedFile.size,
            mime,
        };
    }
    try {
        const compressed = await compressImageWithMeta(
            file.type?.startsWith("image/") ? file : new File([file], file.name || "foto.jpg", { type: mime }),
            { maxWidth: 1600, maxHeight: 1600, quality: 0.84 }
        );
        const blob = dataUrlToBlobClient(compressed.dataUrl);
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

