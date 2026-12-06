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
