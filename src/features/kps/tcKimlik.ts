export function normalizeTcKimlik(input: string): string {
  return input.replace(/\D/g, "").slice(0, 11);
}

export function isValidTcKimlik(input: string): boolean {
  const value = normalizeTcKimlik(input);
  if (!/^[1-9]\d{10}$/.test(value)) {
    return false;
  }
  const digits = value.split("").map((item) => Number(item));
  const odd = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const even = digits[1] + digits[3] + digits[5] + digits[7];
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  const eleventh = digits.slice(0, 10).reduce((sum, item) => sum + item, 0) % 10;
  return digits[9] === tenth && digits[10] === eleventh;
}

export function maskTcKimlik(input: string | null | undefined): string | null {
  const value = input ? normalizeTcKimlik(input) : "";
  if (value.length !== 11) {
    return null;
  }
  return `${value.slice(0, 3)}******${value.slice(9)}`;
}

export function maskBelgeNo(input: string | null | undefined): string | null {
  const value = (input ?? "").trim().toLocaleUpperCase("tr-TR");
  if (value.length < 4) {
    return value || null;
  }
  return `${value.slice(0, 2)}****${value.slice(-2)}`;
}
