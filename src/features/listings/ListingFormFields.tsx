import { TextField } from "../../components/ui/TextField";
import type { CarDraft } from "../admin/schema";

import { ChoiceRow } from "./ChoiceRow";

export function ListingFormFields({
  draft,
  onEdit,
}: {
  draft: CarDraft;
  onEdit: <K extends keyof CarDraft>(key: K, value: CarDraft[K]) => void;
}) {
  return (
    <>
      <TextField label="Marka" value={draft.brand} onChangeText={(value) => onEdit("brand", value)} autoCapitalize="words" />
      <TextField label="Model" value={draft.model} onChangeText={(value) => onEdit("model", value)} autoCapitalize="words" />
      <TextField label="Yıl" value={String(draft.year)} onChangeText={(value) => onEdit("year", Number(value) || 0)} keyboardType="number-pad" />
      <ChoiceRow
        label="Kategori"
        value={draft.category}
        options={[
          { id: "economic", label: "Ekonomik" },
          { id: "suv", label: "SUV" },
          { id: "luxury", label: "Lüks" },
          { id: "electric", label: "Elektrikli" },
        ]}
        onChange={(value) => {
          onEdit("category", value);
          if (value === "electric") {
            onEdit("fuelType", "electric");
          } else if (draft.fuelType === "electric") {
            onEdit("fuelType", "gasoline");
          }
        }}
      />
      <TextField
        label="Günlük ücret (TL)"
        value={String(draft.dailyPrice)}
        onChangeText={(value) => onEdit("dailyPrice", Number(value) || 0)}
        keyboardType="number-pad"
      />
      {draft.category === "electric" ? null : (
        <ChoiceRow
          label="Yakıt"
          value={draft.fuelType === "electric" ? "gasoline" : draft.fuelType}
          options={[
            { id: "gasoline", label: "Benzin" },
            { id: "diesel", label: "Dizel" },
            { id: "hybrid", label: "Hibrit" },
          ]}
          onChange={(value) => onEdit("fuelType", value)}
        />
      )}
      <ChoiceRow
        label="Vites"
        value={draft.transmission}
        options={[
          { id: "automatic", label: "Otomatik" },
          { id: "manual", label: "Manuel" },
        ]}
        onChange={(value) => onEdit("transmission", value)}
      />
      <TextField
        label="Lastik basıncı (PSI)"
        value={String(draft.tirePressurePsi)}
        onChangeText={(value) => onEdit("tirePressurePsi", Number(value) || 0)}
        keyboardType="number-pad"
      />
      <TextField label="Motor" value={draft.engineType} onChangeText={(value) => onEdit("engineType", value)} />
      <TextField label="Beygir" value={String(draft.powerHp)} onChangeText={(value) => onEdit("powerHp", Number(value) || 0)} keyboardType="number-pad" />
      {draft.category === "electric" ? (
        <TextField label="Menzil (km)" value={draft.electricRange} onChangeText={(value) => onEdit("electricRange", value)} keyboardType="number-pad" />
      ) : (
        <TextField
          label="Tüketim (L/100 km)"
          value={draft.fuelConsumption}
          onChangeText={(value) => onEdit("fuelConsumption", value)}
          keyboardType="number-pad"
        />
      )}
      <TextField label="Koltuk" value={String(draft.seats)} onChangeText={(value) => onEdit("seats", Number(value) || 0)} keyboardType="number-pad" />
      <TextField
        label="Bagaj (litre)"
        value={String(draft.trunkLiters)}
        onChangeText={(value) => onEdit("trunkLiters", Number(value) || 0)}
        keyboardType="number-pad"
      />
    </>
  );
}

export function nextCarDraft(previous: CarDraft): CarDraft {
  return {
    ...previous,
    brand: "",
    model: "",
    engineType: "",
    imageUrls: "",
  };
}
