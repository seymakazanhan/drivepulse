import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import pg from "pg";
import { createClient } from "@supabase/supabase-js";

import { readOtpCode } from "./otp-inbox.mjs";

const { Client } = pg;
const root = process.cwd();

function readEnvFile(filePath) {
  const values = {};
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      values[match[1].trim()] = match[2].trim();
    }
  }
  return values;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function memoryStorage(seed = new Map()) {
  return {
    map: seed,
    getItem: async (key) => seed.get(key) ?? null,
    setItem: async (key, value) => {
      seed.set(key, value);
    },
    removeItem: async (key) => {
      seed.delete(key);
    },
  };
}

function clientWith(url, anonKey, storage) {
  return createClient(url, anonKey, {
    auth: {
      storage,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function rest(url, anonKey, token, resource, options = {}) {
  const response = await fetch(`${url}/rest/v1/${resource}`, {
    method: options.method ?? "GET",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
}

export async function verifyPhase3() {
  const env = readEnvFile(path.join(root, ".env"));
  const runtime = JSON.parse(fs.readFileSync(path.join(root, ".local", "runtime.json"), "utf8"));
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  assert(url?.startsWith("http://127.0.0.1:54321"), "Doğrulama yalnızca yerel API adresine bakar.");
  assert(anonKey, "Anon anahtarı .env içinde yok.");

  const email = `faz3-${Date.now()}@drivepulse.test`;
  const password = "Surus2026";
  const fullName = "Deniz Aksoy";
  const phone = "5321112233";
  const results = [];
  const pass = (name) => {
    results.push(name);
    console.log(`PASS ${name}`);
  };

  const storage = memoryStorage();
  const auth = clientWith(url, anonKey, storage);

  const weak = await fetch(`${url}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password: "kisa",
      data: { full_name: fullName, phone },
    }),
  });
  const weakBody = await weak.json();
  assert(weak.status === 422 && weakBody.error_code === "weak_password", "Zayıf şifre sunucuda kabul edildi.");
  pass("zayıf şifre reddedildi");

  const created = await auth.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, phone } },
  });
  assert(!created.error, created.error?.message ?? "Kayıt başarısız.");
  assert(!created.data.session?.access_token, "Kayıt oturumu doğrulamasız açtı.");
  assert(created.data.user?.id, "Kayıt kullanıcı kimliği döndürmedi.");
  const userId = created.data.user.id;
  pass("yeni kullanıcı kayıt oldu, oturum açılmadı");

  const duplicate = await auth.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, phone } },
  });
  assert(duplicate.error && !duplicate.data.user?.id, "Aynı e-posta ikinci kez kabul edildi.");
  pass("aynı e-posta yeniden kaydedilemedi");

  const passwordStep = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const passwordBody = await passwordStep.json();
  assert(passwordStep.status === 200 && passwordBody.challenge_id && !passwordBody.mock_code, "Giriş OTP adımı kodu yanıta yazdı.");
  assert(!passwordBody.access_token, "Şifre adımı oturumu erken açtı.");
  const loginCode = readOtpCode(passwordBody.challenge_id);
  assert(loginCode, "Giriş kodu yerel kutuya yazılmadı.");
  const signedInResponse = await fetch(`${url}/auth/v1/mfa/verify`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_id: passwordBody.challenge_id, code: loginCode }),
  });
  const signedInBody = await signedInResponse.json();
  assert(signedInResponse.status === 200 && signedInBody.access_token, "Giriş doğrulaması oturum açmadı.");
  const firstRefresh = signedInBody.refresh_token;
  const signedIn = await auth.auth.setSession({
    access_token: signedInBody.access_token,
    refresh_token: signedInBody.refresh_token,
  });
  assert(!signedIn.error, signedIn.error?.message ?? "Giriş oturumu yazılamadı.");
  pass("kayıtlı kullanıcı doğrulama ile giriş yaptı");

  const profile = await rest(url, anonKey, signedInBody.access_token, `profiles?select=id,full_name,phone&id=eq.${userId}`);
  assert(profile.status === 200 && Array.isArray(profile.body) && profile.body.length === 1, "Profil satırı oluşmadı.");
  assert(profile.body[0].full_name === fullName, "Profil adı tetikleyiciden gelmedi.");
  assert(profile.body[0].phone === phone, "Profil telefonu tetikleyiciden gelmedi.");
  pass("profil tetikleyicisi kayıt açtı");

  const anonProfile = await rest(url, anonKey, anonKey, `profiles?select=id&id=eq.${userId}`);
  assert(
    (anonProfile.status === 200 && Array.isArray(anonProfile.body) && anonProfile.body.length === 0) ||
      anonProfile.status === 401 ||
      anonProfile.status === 403,
    "Profil anonime açıldı.",
  );
  pass("profil anonime kapalı");

  const signedOut = await auth.auth.signOut();
  assert(!signedOut.error, signedOut.error?.message ?? "Çıkış başarısız.");
  const afterOut = await auth.auth.getSession();
  assert(!afterOut.data.session, "Çıkıştan sonra oturum duruyor.");
  pass("çıkış oturumu kapattı");

  const staleRefresh = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: firstRefresh }),
  });
  assert(staleRefresh.status === 400, "Çıkıştan sonra yenileme jetonu çalıştı.");
  pass("çıkış yenileme jetonunu iptal etti");

  const staleAccess = await rest(url, anonKey, signedInBody.access_token, `profiles?select=id&id=eq.${userId}`);
  assert(staleAccess.status === 401 || staleAccess.status === 403, "Çıkıştan sonra erişim jetonu çalıştı.");
  pass("çıkış erişim jetonunu kesti");

  const wrong = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "Yanlis2026" }),
  });
  const wrongBody = await wrong.json();
  assert(wrong.status === 400 && wrongBody.error_code === "invalid_credentials", "Yanlış şifre kabul edildi.");
  assert(String(wrongBody.msg ?? "").includes("eşleşmedi"), "Hata metni kullanıcıya uygun değil.");
  pass("yanlış şifre anlaşılır hata verdi");

  const againStep = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const againBody = await againStep.json();
  const againCode = readOtpCode(againBody.challenge_id);
  const againVerify = await fetch(`${url}/auth/v1/mfa/verify`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_id: againBody.challenge_id, code: againCode }),
  });
  const againSession = await againVerify.json();
  assert(againVerify.status === 200 && againSession.access_token, "Kalıcılık için yeniden giriş yapılamadı.");
  const againSigned = await auth.auth.setSession({
    access_token: againSession.access_token,
    refresh_token: againSession.refresh_token,
  });
  assert(!againSigned.error, againSigned.error?.message ?? "Yeniden giriş oturumu yazılamadı.");

  const restarted = clientWith(url, anonKey, memoryStorage(new Map(storage.map)));
  const restored = await restarted.auth.getSession();
  assert(restored.data.session?.user?.email === email, "Uygulama yeniden açılınca oturum gelmedi.");
  const stillThere = await rest(
    url,
    anonKey,
    restored.data.session.access_token,
    `profiles?select=full_name&id=eq.${userId}`,
  );
  assert(stillThere.status === 200 && stillThere.body?.[0]?.full_name === fullName, "Geri yüklenen oturum profili okuyamadı.");
  pass("oturum kapanıp açılınca durdu");

  const refreshed = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: restored.data.session.refresh_token }),
  });
  const refreshedBody = await refreshed.json();
  assert(refreshed.status === 200 && refreshedBody.access_token, "Oturum yenilenemedi.");
  pass("oturum jetonu yenilendi");

  const db = new Client(runtime.db);
  await db.connect();
  try {
    const hashed = await db.query("select encrypted_password from auth.users where email = $1", [email]);
    assert(String(hashed.rows[0]?.encrypted_password ?? "").startsWith("$2"), "Şifre bcrypt ile saklanmadı.");
    await db.query("delete from auth.users where email = $1", [email]);
  } finally {
    await db.end();
  }
  pass("şifre bcrypt ile saklandı");

  console.log(`OK ${results.length} kontrol geçti.`);
  return results;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  verifyPhase3().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
