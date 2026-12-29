const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const PNR_PATTERN = /^DP-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

function cryptoBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let index = 0; index < size; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function createPnr(random: (size: number) => Uint8Array = cryptoBytes): string {
  const bytes = random(6);
  if (bytes.length < 6) {
    throw new Error("PNR için yeterli rastgelelik yok.");
  }
  let body = "";
  for (let index = 0; index < 6; index += 1) {
    body += ALPHABET[bytes[index]! % ALPHABET.length];
  }
  return `DP-${body}`;
}
