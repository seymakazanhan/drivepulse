import "react-native-url-polyfill/auto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { Database } from "./database.types";

export class SupabaseConfigError extends Error {
  constructor() {
    super("Veritabanı bağlantısı henüz yok. .env dosyasına Supabase adresini ve anon anahtarını ekle.");
    this.name = "SupabaseConfigError";
  }
}

let client: SupabaseClient<Database> | null = null;

const nativeStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

const webStorage = {
  getItem: (key: string) => Promise.resolve(typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(key)),
  setItem: (key: string, value: string) => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(key, value);
    }
    return Promise.resolve();
  },
  removeItem: (key: string) => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(key);
    }
    return Promise.resolve();
  },
};

function readConfig(): { url: string; anonKey: string } {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || url.includes("YOUR_PROJECT") || anonKey.includes("your-anon-key")) {
    throw new SupabaseConfigError();
  }
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  try {
    readConfig();
    return true;
  } catch {
    return false;
  }
}

export function getSupabaseConfig(): { url: string; anonKey: string } {
  return readConfig();
}

export function getSupabase(): SupabaseClient<Database> {
  if (client) {
    return client;
  }

  const { url, anonKey } = readConfig();
  client = createClient<Database>(url, anonKey, {
    auth: {
      storage: Platform.OS === "web" ? webStorage : nativeStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}
