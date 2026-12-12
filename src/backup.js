// Sauvegarde complète de la base dans Workers KV (espace « eglise-backups »).
// Chaque dimanche, et à la demande depuis l'écran admin. Les 12 dernières sont
// gardées. Clés : « 2026-12-13/index » (résumé), puis « 2026-12-13/<table>/<n> »
// (lignes en JSON compressé, par paquets de quelques Mo : une valeur KV est
// limitée à 25 Mio).

export const KEEP = 12;
const PAGE = 500;
const PART_BYTES = 8_000_000;
// Journaux techniques, pas des données de l'église.
const SKIPPED = ["d1_migrations", "api_logs", "api_rate_limits"];

const gzip = (text) =>
  new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
const gunzip = (buffer) =>
  new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"))).text();

async function listKeys(kv, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    keys.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
}

async function removeBackup(kv, date) {
  for (const key of await listKeys(kv, `${date}/`)) await kv.delete(key);
}

export async function listBackups(kv) {
  const dates = (await listKeys(kv, ""))
    .map((k) => k.match(/^(\d{4}-\d{2}-\d{2})\/index$/)?.[1])
    .filter(Boolean)
    .sort()
    .reverse();
  const out = [];
  for (const date of dates) {
    const index = await kv.get(`${date}/index`, "json");
    if (index) out.push(index);
  }
  return out;
}

export async function runBackup(env, now = new Date()) {
  const kv = env.BACKUPS;
  if (!kv) throw new Error("Espace KV BACKUPS non configuré");
  const date = now.toISOString().slice(0, 10);
  await removeBackup(kv, date); // une seconde sauvegarde le même jour remplace la première

  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
  ).all();
  const tables = {};
  let bytes = 0;
  for (const { name } of results) {
    if (SKIPPED.includes(name)) continue;
    let part = [];
    let size = 0;
    let parts = 0;
    let rows = 0;
    const flush = async () => {
      const packed = await gzip(JSON.stringify(part));
      await kv.put(`${date}/${name}/${parts}`, packed);
      bytes += packed.byteLength;
      parts += 1;
      part = [];
      size = 0;
    };
    for (let offset = 0; ; offset += PAGE) {
      const page = (await env.DB.prepare(`SELECT * FROM "${name.replaceAll('"', '""')}" ORDER BY rowid LIMIT ? OFFSET ?`).bind(PAGE, offset).all()).results;
      for (const row of page) {
        part.push(row);
        size += JSON.stringify(row).length;
        if (size >= PART_BYTES) await flush();
      }
      rows += page.length;
      if (page.length < PAGE) break;
    }
    if (part.length || parts === 0) await flush();
    tables[name] = { rows, parts };
  }

  // Le résumé est écrit en dernier : une sauvegarde interrompue n'apparaît pas.
  const index = { date, created_at: now.toISOString(), bytes, tables };
  await kv.put(`${date}/index`, JSON.stringify(index));

  const old = (await listBackups(kv)).slice(KEEP);
  for (const b of old) await removeBackup(kv, b.date);
  return index;
}

// Toute la sauvegarde d'un jour, table par table, prête à télécharger.
export async function readBackup(kv, date) {
  const index = await kv.get(`${date}/index`, "json");
  if (!index) return null;
  const tables = {};
  for (const [name, { parts }] of Object.entries(index.tables)) {
    tables[name] = [];
    for (let n = 0; n < parts; n++) {
      const packed = await kv.get(`${date}/${name}/${n}`, "arrayBuffer");
      if (!packed) throw new Error(`Sauvegarde ${date} incomplète : ${name}/${n}`);
      tables[name].push(...JSON.parse(await gunzip(packed)));
    }
  }
  return { date: index.date, created_at: index.created_at, tables };
}
