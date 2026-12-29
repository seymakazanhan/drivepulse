import type { ServiceType } from "../../services/database.types";

import { formatDistance } from "./match";

export const FIND_NEARBY_LABEL = "En Yakın Çözüm Noktasını Bul";
export const START_ROUTE_LABEL = "Yol Tarifi Başlat";

export function guidanceCopy(input: {
  serviceType: ServiceType;
  placeName: string;
  distanceMeters: number;
  psi: number | null;
  brand: string | null;
  model: string | null;
}): string {
  const distance = formatDistance(input.distanceMeters);
  const name = input.placeName.replace(/\s+/g, " ").trim();
  const psi = input.psi == null ? null : Number.isInteger(input.psi) ? String(input.psi) : input.psi.toFixed(1);
  switch (input.serviceType) {
    case "gas_station":
      return psi
        ? `${distance} ilerideki ${stationName(name)} gidip ön lastiklere ${psi} PSI hava basmalısınız.`
        : `${distance} ilerideki ${stationName(name)} git. Yakıt veya hava kontrolü orada yapılır.`;
    case "tire_shop":
      return psi
        ? `${distance} ilerideki ${shopName(name)} git. Lastikler ${psi} PSI olmalı.`
        : `${distance} ilerideki ${shopName(name)} git.`;
    case "mechanic": {
      const car = [input.brand, input.model].filter((part): part is string => Boolean(part)).join(" ");
      const place = serviceName(name);
      return car ? `${distance} ilerideki ${place} git. ${car} için yetkili kontrol uygun.` : `${distance} ilerideki ${place} git.`;
    }
    case "tow_truck":
      return `${distance} ilerideki ${name} noktasına çekici çağır. Aracı yerinden oynatma.`;
  }
}

function stationName(name: string): string {
  if (/istasyonuna$/i.test(name)) {
    return name;
  }
  if (/istasyonu$/i.test(name)) {
    return name.replace(/istasyonu$/i, "istasyonuna");
  }
  if (/istasyon$/i.test(name)) {
    return `${name}una`;
  }
  return `${name} istasyonuna`;
}

function shopName(name: string): string {
  if (/lastikçi(si|sine)?$/i.test(name)) {
    return /lastikçisine$/i.test(name) ? name : name.replace(/lastikçisi$/i, "lastikçisine").replace(/lastikçi$/i, "lastikçisine");
  }
  return `${name} lastikçisine`;
}

function serviceName(name: string): string {
  if (/servisine$/i.test(name)) {
    return name;
  }
  if (/servisi$/i.test(name)) {
    return name.replace(/servisi$/i, "servisine");
  }
  if (/servis$/i.test(name)) {
    return `${name}ine`;
  }
  return `${name} servisine`;
}
