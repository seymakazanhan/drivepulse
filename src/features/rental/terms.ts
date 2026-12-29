export const STATIONS = [
  { id: "istanbul-merkez", label: "İstanbul Merkez" },
  { id: "sabiha", label: "Sabiha Gökçen" },
  { id: "ist-havalimani", label: "İstanbul Havalimanı" },
  { id: "esenboga", label: "Ankara Esenboğa" },
] as const;

export type StationId = (typeof STATIONS)[number]["id"];

export const DAILY_KM_LIMIT = 250;
export const EXTRA_KM_FEE = 12;

export const CANCELLATION_TERM =
  "Alıştan 24 saat öncesine kadar ücretsiz iptal. Daha geç iptalde 1 günlük ücret kesilir.";

export const KM_TERM = `Günlük ${DAILY_KM_LIMIT} km dahildir. Üzeri her kilometre ${EXTRA_KM_FEE} TL.`;

export const DEPOSIT_NOTE =
  "Depozito kartında provizyon olarak tutulur. Hasarsız iadede çözülür. Kart numarası kaydedilmez.";

const DEPOSITS: Record<string, number> = {
  luxury: 15000,
  electric: 10000,
  suv: 8000,
  economic: 5000,
};

export function depositFor(category: string): number {
  return DEPOSITS[category] ?? DEPOSITS.economic;
}

export function stationLabel(id: string | null | undefined): string {
  return STATIONS.find((station) => station.id === id)?.label ?? "İstanbul Merkez";
}

export function isStationId(value: string): value is StationId {
  return STATIONS.some((station) => station.id === value);
}
