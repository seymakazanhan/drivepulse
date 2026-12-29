import * as ImagePicker from "expo-image-picker";

import { parseLicensePhotoDraft, type LicenseCaptureDraft } from "../account/licensePhoto";

import { LISTING_PHOTO_DENIED, LISTING_PHOTO_INVALID, LISTING_PHOTO_LIMIT } from "./errors";
import { compressListingPhoto, LISTING_PHOTO_MAX } from "./photos";

export async function pickListingPhotos(fromCamera: boolean, remaining: number): Promise<string[]> {
  if (remaining < 1) {
    throw new Error(LISTING_PHOTO_LIMIT);
  }
  const permission = fromCamera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(LISTING_PHOTO_DENIED);
  }
  const result = fromCamera
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 1, exif: false })
    : await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 1,
        exif: false,
        allowsMultipleSelection: true,
        selectionLimit: remaining,
      });
  if (result.canceled) {
    return [];
  }
  const assets = result.assets.slice(0, Math.min(remaining, LISTING_PHOTO_MAX));
  const uris: string[] = [];
  for (const asset of assets) {
    const parsed: LicenseCaptureDraft | null = parseLicensePhotoDraft({
      uri: asset?.uri,
      width: asset?.width,
      height: asset?.height,
      mimeType: asset?.mimeType ?? "image/jpeg",
      fileSize: asset?.fileSize,
    });
    if (!parsed) {
      throw new Error(LISTING_PHOTO_INVALID);
    }
    uris.push(await compressListingPhoto(parsed));
  }
  return uris;
}
