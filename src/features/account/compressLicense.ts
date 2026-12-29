import { manipulateAsync, SaveFormat } from "expo-image-manipulator";

import { normalizeBase64, type JpegPayload } from "../vision/image";

import { LICENSE_PHOTO_INVALID } from "./errors";
import { licenseCompressionPlan, parseLicenseJpeg, parseLicensePhotoDraft, type LicenseCaptureDraft } from "./licensePhoto";

async function jpegFromBrowser(uri: string, maxWidth: number): Promise<JpegPayload | null> {
  if (typeof document === "undefined") {
    return null;
  }
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const node = new window.Image();
    node.onload = () => resolve(node);
    node.onerror = () => reject(new Error(LICENSE_PHOTO_INVALID));
    node.src = uri;
  });
  const scale = image.naturalWidth > maxWidth ? maxWidth / image.naturalWidth : 1;
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  if (!blob) {
    return null;
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(LICENSE_PHOTO_INVALID));
    reader.readAsDataURL(blob);
  });
  return parseLicenseJpeg({
    base64: normalizeBase64(dataUrl),
    width,
    height,
  });
}

export async function compressLicensePhoto(draft: LicenseCaptureDraft): Promise<JpegPayload> {
  const accepted = parseLicensePhotoDraft(draft);
  if (!accepted) {
    throw new Error(LICENSE_PHOTO_INVALID);
  }
  const plan = licenseCompressionPlan(accepted.width);
  try {
    const result = await manipulateAsync(
      accepted.uri,
      plan.resizeWidth ? [{ resize: { width: plan.resizeWidth } }] : [],
      { compress: plan.quality, format: SaveFormat.JPEG, base64: true },
    );
    const payload = parseLicenseJpeg({ base64: result.base64, width: result.width, height: result.height });
    if (payload) {
      return payload;
    }
    const converted = await jpegFromBrowser(result.uri || accepted.uri, 1024);
    if (converted) {
      return converted;
    }
  } catch {
    const converted = await jpegFromBrowser(accepted.uri, 1024);
    if (converted) {
      return converted;
    }
  }
  throw new Error(LICENSE_PHOTO_INVALID);
}
