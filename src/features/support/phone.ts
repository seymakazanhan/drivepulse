export const ROAD_ASSIST_E164 = "+908504551212";
export const ROAD_ASSIST_LABEL = "0850 455 12 12";

const E164 = /^\+[1-9]\d{8,14}$/;

export function telUrl(phone: string): string | null {
  if (!E164.test(phone)) {
    return null;
  }
  return `tel:${phone}`;
}

const roadsideTel = telUrl(ROAD_ASSIST_E164);
if (!roadsideTel) {
  throw new Error("Yol yardım numarası geçersiz.");
}

export const ROAD_ASSIST_TEL = roadsideTel;

export async function openRoadsideCall(openUrl: (url: string) => Promise<unknown>): Promise<boolean> {
  try {
    await openUrl(ROAD_ASSIST_TEL);
    return true;
  } catch {
    return false;
  }
}
