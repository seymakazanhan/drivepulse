export type CarCategory = "economic" | "suv" | "luxury" | "electric";
export type FuelType = "gasoline" | "diesel" | "hybrid" | "electric";
export type Transmission = "automatic" | "manual";
export type BookingStatus = "active" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "paid" | "failed";
export type LicenseStatus = "missing" | "pending" | "valid" | "expired";
export type KpsVerificationStatus = "PENDING" | "VERIFIED" | "REJECTED" | "ERROR";
export type ProfileRole = "user" | "staff" | "admin" | "super_admin";
export type ListingStatus = "pending" | "approved" | "rejected" | "paused";
export type SupportStatus = "open" | "in_progress" | "resolved";
export type FaqTopicId = "rental" | "insurance" | "translator";
export type FaqQuestionSource = "ai" | "rental" | "support";
export type FaqQuestionStatus = "open" | "answered" | "added_to_faq" | "dismissed";
export type LegalDocumentId = "kvkk_notice" | "explicit_consent" | "membership" | "rental_terms";
export type ConsentContext = "register" | "checkout";
export type DiagnosticUrgency = "low" | "medium" | "critical";
export type DiagnosticMediaKind = "image" | "audio";
export type ServiceType = "gas_station" | "tire_shop" | "mechanic" | "tow_truck";

export type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
  license_status: LicenseStatus;
  license_serial: string | null;
  license_expires_on: string | null;
  license_document_updated_at: string | null;
  tc_kimlik_no: string | null;
  kps_verification_status: KpsVerificationStatus;
  kps_verified_at: string | null;
  kps_reference_id: string | null;
  kps_raw_response: Record<string, unknown> | null;
  kps_fail_count: number;
  kps_locked_until: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  role: ProfileRole;
  created_at: string;
  updated_at: string;
};

export type LicenseDocumentRow = {
  user_id: string;
  mime_type: "image/jpeg";
  byte_length: number;
  image_base64: string;
  updated_at: string;
};

export type CarRow = {
  id: string;
  brand: string;
  model: string;
  year: number;
  category: CarCategory;
  daily_price: number;
  currency: "TRY";
  fuel_type: FuelType;
  transmission: Transmission;
  recommended_tire_pressure_psi: number;
  engine_type: string;
  image_urls: string[];
  power_hp: number;
  fuel_consumption_l_per_100km: number | null;
  electric_range_km: number | null;
  seats: number;
  trunk_liters: number;
  owner_id: string | null;
  listing_status: ListingStatus;
  listing_note: string | null;
  home_station: "istanbul-merkez" | "sabiha" | "ist-havalimani" | "esenboga";
  created_at: string;
  updated_at: string;
};

export type BookingRow = {
  id: string;
  user_id: string;
  car_id: string;
  starts_at: string;
  ends_at: string;
  total_amount: number;
  status: BookingStatus;
  payment_status: PaymentStatus;
  iyzico_token: string | null;
  pnr: string | null;
  extra_full_coverage: boolean;
  extra_driver: boolean;
  extra_baby_seat: boolean;
  extra_snow_chains: boolean;
  extra_mini_damage: boolean;
  coupon_code: string | null;
  discount_amount: number;
  fulfillment: "pickup" | "delivery";
  delivery_address: string | null;
  delivery_fee: number;
  created_at: string;
  updated_at: string;
};

export type FavoriteRow = {
  user_id: string;
  car_id: string;
  created_at: string;
};

export type SupportRequestRow = {
  id: string;
  user_id: string;
  diagnostic_id: string | null;
  body: string;
  status: SupportStatus;
  admin_reply: string | null;
  created_at: string;
  updated_at: string;
};

export type FaqItemRow = {
  id: string;
  topic: FaqTopicId;
  question: string;
  answer: string;
  published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type LegalDocumentRow = {
  id: LegalDocumentId;
  slug: string;
  title: string;
  version: string;
  published_at: string;
};

export type HandoverPhotoRow = {
  id: string;
  report_id: string;
  image_base64: string;
  byte_length: number;
  captured_at: string;
  created_at: string;
};

export type HandoverReportRow = {
  id: string;
  booking_id: string;
  user_id: string;
  phase: "pickup" | "return";
  note: string | null;
  created_at: string;
};

export type AssistRequestRow = {
  id: string;
  user_id: string;
  booking_id: string | null;
  kind: "accident" | "breakdown";
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};

export type AuditLogRow = {
  id: string;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  created_at: string;
};

export type ConsentLogRow = {
  id: string;
  user_id: string;
  document_id: LegalDocumentId;
  document_version: string;
  accepted: boolean;
  context: ConsentContext;
  booking_id: string | null;
  accepted_at: string;
};

export type FaqQuestionRow = {
  id: string;
  user_id: string;
  source: FaqQuestionSource;
  car_id: string | null;
  body: string;
  status: FaqQuestionStatus;
  faq_item_id: string | null;
  created_at: string;
};

export type AiDiagnosticRow = {
  id: string;
  user_id: string;
  car_id: string | null;
  booking_id: string | null;
  media_kind: DiagnosticMediaKind;
  media_url: string;
  light_name: string | null;
  urgency: DiagnosticUrgency;
  explanation: string;
  immediate_action: string | null;
  needed_service_type: ServiceType | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow>;
      license_documents: Table<LicenseDocumentRow>;
      cars: Table<CarRow>;
      bookings: Table<BookingRow>;
      favorites: Table<FavoriteRow>;
      ai_diagnostics: Table<AiDiagnosticRow>;
      support_requests: Table<SupportRequestRow>;
      faq_items: Table<FaqItemRow>;
      faq_questions: Table<FaqQuestionRow>;
      legal_documents: Table<LegalDocumentRow>;
      consent_logs: Table<ConsentLogRow>;
      audit_logs: Table<AuditLogRow>;
      handover_reports: Table<HandoverReportRow>;
      handover_photos: Table<HandoverPhotoRow>;
      assist_requests: Table<AssistRequestRow>;
    };
    Views: Record<string, never>;
    Functions: {
      car_busy_windows: {
        Args: { target_car: string };
        Returns: { starts_at: string; ends_at: string }[];
      };
      create_booking: {
        Args: {
          p_car_id: string;
          p_starts_at: string;
          p_ends_at: string;
          p_full_coverage?: boolean;
          p_extra_driver?: boolean;
          p_baby_seat?: boolean;
          p_fulfillment?: string;
          p_delivery_address?: string | null;
          p_rental_terms_accepted?: boolean;
          p_otp_ticket?: string | null;
          p_snow_chains?: boolean;
          p_mini_damage?: boolean;
          p_coupon_code?: string | null;
        };
        Returns: { id: string; pnr: string; total_amount: number }[];
      };
      list_own_sessions: {
        Args: Record<string, never>;
        Returns: { id: string; device_label: string; created_at: string; last_seen_at: string; current: boolean }[];
      };
      revoke_own_session: {
        Args: { target_session: string };
        Returns: boolean;
      };
      delete_own_account: {
        Args: { target_ticket: string };
        Returns: boolean;
      };
      read_identity_document: {
        Args: { target_user: string; target_kind: string };
        Returns: { kind: string; mime_type: string; image_base64: string }[];
      };
      sync_own_booking_status: {
        Args: Record<string, never>;
        Returns: number;
      };
      busy_car_ids: {
        Args: { p_starts: string; p_ends: string };
        Returns: { car_id: string }[];
      };
      preview_coupon: {
        Args: { target_code: string; rental_amount: number };
        Returns: { discount: number; label: string }[];
      };
      save_handover: {
        Args: { target_booking: string; target_phase: string; target_note: string | null; photos: { image_base64: string; captured_at: string }[] };
        Returns: string;
      };
      save_assist_request: {
        Args: { target_booking: string | null; target_kind: string; target_note: string | null; target_lat: number | null; target_lng: number | null };
        Returns: string;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_staff: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_super_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      apply_kps_verification: {
        Args: {
          target_user: string;
          next_status: KpsVerificationStatus;
          reference_id: string | null;
          raw_response: Record<string, unknown> | null;
          failed: boolean;
        };
        Returns: undefined;
      };
      read_own_identity_fields: {
        Args: Record<string, never>;
        Returns: { tc_kimlik_no: string | null }[];
      };
      read_handover_photos: {
        Args: { target_booking: string };
        Returns: { id: string; report_id: string; captured_at: string; created_at: string; image_base64: string }[];
      };
      admin_profile_directory: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          full_name: string | null;
          phone: string | null;
          license_status: LicenseStatus;
          license_serial: string | null;
          license_expires_on: string | null;
          masked_tc: string | null;
          kps_verification_status: KpsVerificationStatus;
          role: ProfileRole;
          updated_at: string;
        }[];
      };
      save_own_diagnostic: {
        Args: {
          p_car_id: string;
          p_booking_id: string;
          p_media_kind: string;
          p_media_url: string;
          p_light_name: string;
          p_urgency: string;
          p_explanation: string;
          p_immediate_action: string;
          p_needed_service_type: string;
        };
        Returns: string;
      };
      read_kps_profile: {
        Args: { target_user: string };
        Returns: {
          id: string;
          role: string;
          tc_kimlik_no: string | null;
          license_serial: string | null;
          kps_fail_count: number;
          kps_locked_until: string | null;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
