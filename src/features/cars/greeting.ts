export const PICKUP_CITY = "İstanbul";

export function greetingForHour(hour: number): string {
  if (hour < 5) {
    return "İyi geceler";
  }
  if (hour < 12) {
    return "Günaydın";
  }
  if (hour < 18) {
    return "İyi günler";
  }
  return "İyi akşamlar";
}

export function greetingLine(hour: number, name: string | null): string {
  const hello = greetingForHour(hour);
  return name ? `${hello}, ${name}` : hello;
}
