import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const env = {};
for (const line of fs.readFileSync(path.join(root, ".env"), "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) {
    env[match[1].trim()] = match[2].trim();
  }
}
const runtime = JSON.parse(fs.readFileSync(path.join(root, ".local", "runtime.json"), "utf8"));
const url = env.EXPO_PUBLIC_SUPABASE_URL;
const anon = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

async function rpc(token, name) {
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: anon,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  return response.status;
}

const anonFleet = await rpc(anon, "refresh_fleet_compliance");
const userFleet = await rpc(runtime.tokens.userA, "refresh_fleet_compliance");
const anonNotice = await rpc(anon, "queue_due_notices");
const userNotice = await rpc(runtime.tokens.userA, "queue_due_notices");
const anonLog = await fetch(`${url}/rest/v1/app_error_logs`, {
  method: "POST",
  headers: {
    apikey: anon,
    Authorization: `Bearer ${anon}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  },
  body: JSON.stringify({ message: "probe" }),
});

const checks = [
  ["anon filo yenileme kapalı", anonFleet === 401 || anonFleet === 403 || anonFleet === 404],
  ["normal kullanıcı filo yenileyemez", userFleet === 401 || userFleet === 403],
  ["anon bildirim kuyruğu kapalı", anonNotice === 401 || anonNotice === 403 || anonNotice === 404],
  ["normal kullanıcı bildirim kuyruğu açamaz", userNotice === 401 || userNotice === 403],
  ["anon hata günlüğü yazamaz", anonLog.status === 401 || anonLog.status === 403],
];

for (const [name, ok] of checks) {
  if (!ok) {
    throw new Error(`${name} başarısız: filo ${anonFleet}/${userFleet} bildirim ${anonNotice}/${userNotice} log ${anonLog.status}`);
  }
  console.log(`PASS ${name}`);
}
console.log("OK hardening probe");
