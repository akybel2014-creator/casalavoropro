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

// Ridimensiona e comprime un'immagine locale in Data URL (WebP/JPEG) per salvataggio sicuro su Neon/Cloudflare.
export function compressImageToDataUrl(file, { maxWidth = 960, maxHeight = 960, quality = 0.82 } = {}) {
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
                let { width, height } = img;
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
                    resolve(String(reader.result));
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                let out = canvas.toDataURL("image/webp", quality);
                if (!out.startsWith("data:image/webp")) {
                    out = canvas.toDataURL("image/jpeg", quality);
                }
                resolve(out);
            };
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

