import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { JpegPayload } from "../vision/image";

import {
  isFriendlyProfileError,
  LICENSE_PHOTO_REQUIRED,
  PROFILE_AUTH,
  PROFILE_LOAD_ERROR,
  PROFILE_SAVE_ERROR,
  profileFailure,
} from "./errors";
import { readIdentityDocument, saveIdentityDocument } from "./identityApi";
import { type LicensePhoto } from "./licensePhoto";
import { createProfileSchema, parseProfile, profilePatch, type ProfileDetails } from "./profile";

const PROFILE_COLUMNS =
  "full_name, phone, license_status, license_serial, license_expires_on, kps_verification_status, emergency_contact_name, emergency_contact_phone, role";

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && isFriendlyProfileError(error.message)) {
    throw error;
  }
  throw new Error(fallback);
}

async function userId(): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (error || !id) {
    throw new Error(PROFILE_AUTH);
  }
  return id;
}

async function fetchOwnLicensePhoto(id: string, signal?: AbortSignal): Promise<LicensePhoto | null> {
  const photo = await readIdentityDocument("license_front", id, signal);
  if (!photo) {
    const supabase = getSupabase();
    let query = supabase.from("license_documents").select("user_id, mime_type, byte_length").eq("user_id", id);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("license photo select failed", error.code);
      throw new Error(profileFailure(error, PROFILE_LOAD_ERROR));
    }
    if (!data) {
      return null;
    }
    return { userId: id, base64: "", byteLength: data.byte_length, previewUri: "" };
  }
  return {
    userId: id,
    base64: "",
    byteLength: 0,
    previewUri: photo.previewUri,
  };
}

function withPhoto(profile: ProfileDetails, photo: LicensePhoto | null): ProfileDetails {
  return { ...profile, licensePhotoPresent: photo != null };
}

async function withOwnTc(profile: ProfileDetails, signal?: AbortSignal): Promise<ProfileDetails> {
  const supabase = getSupabase();
  let query = supabase.rpc("read_own_identity_fields");
  if (signal) {
    query = query.abortSignal(signal);
  }
  const { data, error } = await query;
  if (error) {
    throw new Error(PROFILE_LOAD_ERROR);
  }
  const row = Array.isArray(data) ? data[0] : data;
  const tc = row && typeof row === "object" && "tc_kimlik_no" in row && typeof row.tc_kimlik_no === "string" ? row.tc_kimlik_no : null;
  return { ...profile, tcKimlikNo: tc?.trim() || null };
}

export async function fetchProfile(signal?: AbortSignal): Promise<ProfileDetails & { licensePhotoUri: string | null }> {
  try {
    const supabase = getSupabase();
    const id = await userId();
    let query = supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("profile select failed", error.code);
      throw new Error(profileFailure(error, PROFILE_LOAD_ERROR));
    }
    const photo = await fetchOwnLicensePhoto(id, signal);
    if (!data) {
      return {
        fullName: null,
        phone: null,
        licenseStatus: "missing",
        licenseSerial: null,
        licenseExpiresOn: null,
        tcKimlikNo: null,
        kpsVerificationStatus: "PENDING",
        licensePhotoPresent: photo != null,
        licensePhotoUri: photo?.previewUri ? photo.previewUri : null,
        emergencyName: null,
        emergencyPhone: null,
      };
    }
    const profile = parseProfile(data);
    if (!profile) {
      throw new Error(PROFILE_LOAD_ERROR);
    }
    return { ...withPhoto(await withOwnTc(profile, signal), photo), licensePhotoUri: photo?.previewUri ?? null };
  } catch (error) {
    rethrow(error, PROFILE_LOAD_ERROR);
  }
}

export async function saveProfile(
  input: unknown,
  todayIso: string,
  photo?: JpegPayload | null,
  signal?: AbortSignal,
): Promise<ProfileDetails & { licensePhotoUri: string | null }> {
  try {
    const parsed = createProfileSchema(todayIso).safeParse(input);
    if (!parsed.success) {
      throw new Error(PROFILE_SAVE_ERROR);
    }
    const id = await userId();
    const patch = profilePatch(parsed.data, todayIso);
    const supabase = getSupabase();
    let query = supabase.from("profiles").upsert({ id, ...patch }, { onConflict: "id" }).select(PROFILE_COLUMNS);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.single();
    if (error) {
      console.warn("profile save failed", error.code);
      throw new Error(profileFailure(error, PROFILE_SAVE_ERROR));
    }
    if (photo) {
      await saveIdentityDocument("license_front", photo, signal);
    }
    const stored = await fetchOwnLicensePhoto(id, signal);
    if (!stored) {
      throw new Error(LICENSE_PHOTO_REQUIRED);
    }
    let refresh = supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id);
    if (signal) {
      refresh = refresh.abortSignal(signal);
    }
    const latest = await refresh.maybeSingle();
    const profile = parseProfile(latest.data ?? data);
    if (!profile) {
      throw new Error(PROFILE_SAVE_ERROR);
    }
    const { error: metaError } = await supabase.auth.updateUser({
      data: { full_name: profile.fullName, phone: profile.phone },
    });
    if (metaError) {
      console.warn("profile metadata sync failed");
    }
    return { ...withPhoto(await withOwnTc(profile, signal), stored), licensePhotoUri: stored.previewUri };
  } catch (error) {
    rethrow(error, PROFILE_SAVE_ERROR);
  }
}
