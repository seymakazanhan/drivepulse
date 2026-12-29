import { manipulateAsync, SaveFormat } from "expo-image-manipulator";

import { VISION_IMAGE } from "./errors";
import { compressionPlan, parseCaptureDraft, parseJpegPayload, type CaptureDraft, type JpegPayload } from "./image";

export async function compressCapture(draft: CaptureDraft): Promise<JpegPayload> {
  const accepted = parseCaptureDraft(draft);
  if (!accepted) {
    throw new Error(VISION_IMAGE);
  }
  const plan = compressionPlan(accepted.width);
  const result = await manipulateAsync(
    accepted.uri,
    plan.resizeWidth ? [{ resize: { width: plan.resizeWidth } }] : [],
    { compress: plan.quality, format: SaveFormat.JPEG, base64: true },
  );
  const payload = parseJpegPayload({ base64: result.base64, width: result.width, height: result.height });
  if (!payload) {
    throw new Error(VISION_IMAGE);
  }
  return payload;
}
