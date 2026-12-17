import {
    LOGO_MAX_PX,
    MEDIA_WEBP_QUALITY,
    PHOTO_MAX_PX,
    compressLogoToWebpDataUrl,
    compressPhotoToWebpDataUrl,
    compressPhotoToWebpFile,
    compressToWebpWithMeta,
    convertImageUrlToWebpFileOrPath,
    optimizeRemoteImg,
    resolveImageMimeClient,
} from "@/lib/media";

export { optimizeRemoteImg, resolveImageMimeClient, PHOTO_MAX_PX, LOGO_MAX_PX, MEDIA_WEBP_QUALITY };

export function compressImageWithMeta(
    file,
    { maxWidth = PHOTO_MAX_PX, maxHeight = PHOTO_MAX_PX, quality = MEDIA_WEBP_QUALITY, kind = "photo" } = {}
) {
    return compressToWebpWithMeta(file, { maxWidth, maxHeight, quality, kind });
}

export async function compressImageToDataUrl(
    file,
    { maxWidth = PHOTO_MAX_PX, maxHeight = PHOTO_MAX_PX, quality = MEDIA_WEBP_QUALITY, kind = "photo" } = {}
) {
    if (kind === "logo") {
        return compressLogoToWebpDataUrl(file, { maxWidth: LOGO_MAX_PX, maxHeight: LOGO_MAX_PX, quality });
    }
    return compressPhotoToWebpDataUrl(file, { maxWidth, maxHeight, quality });
}

export async function convertImageUrlToWebP(
    url,
    { maxWidth = PHOTO_MAX_PX, maxHeight = PHOTO_MAX_PX, quality = MEDIA_WEBP_QUALITY, kind = "photo", apiClient, uploadEndpoint, headers } = {}
) {
    return convertImageUrlToWebpFileOrPath(url, {
        kind: maxWidth <= LOGO_MAX_PX && maxHeight <= LOGO_MAX_PX ? "logo" : kind,
        apiClient,
        uploadEndpoint,
        headers,
    });
}

export async function prepareWorkPhotoFile(
    file,
    { kind = "photo", maxWidth = PHOTO_MAX_PX, maxHeight = PHOTO_MAX_PX, quality = MEDIA_WEBP_QUALITY } = {}
) {
    return compressPhotoToWebpFile(file, { kind, maxWidth, maxHeight, quality });
}
