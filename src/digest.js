// Digest quotidien des consultations de ressources (espace membre).
// Sélection par marqueur digested_at (idempotent : un crash du cron laisse les
// lignes re-sélectionnables le lendemain), jamais par fenêtre temporelle.

export async function selectUndigestedAccesses(db) {
  const rows = await db
    .prepare(
      `SELECT rr.id, rr.resource_id, rr.first_accessed_at, rr.access_count,
              r.title AS resource_title,
              m.first_name, m.last_name,
              (SELECT COUNT(*) FROM resource_recipients x WHERE x.resource_id = rr.resource_id) AS recipient_count,
              (SELECT COUNT(*) FROM resource_recipients x WHERE x.resource_id = rr.resource_id AND x.first_accessed_at IS NOT NULL) AS consulted_count
       FROM resource_recipients rr
       JOIN resources r ON r.id = rr.resource_id
       JOIN members m ON m.id = rr.member_id
       WHERE rr.first_accessed_at IS NOT NULL AND rr.digested_at IS NULL
       ORDER BY r.title, m.last_name`,
    )
    .all();
  return rows.results;
}

// Pure : groupe par ressource et formate le récapitulatif français.
export function formatDigestHtml(rows) {
  const byResource = new Map();
  for (const row of rows) {
    if (!byResource.has(row.resource_id)) {
      byResource.set(row.resource_id, {
        title: row.resource_title,
        consulted: row.consulted_count,
        total: row.recipient_count,
        readers: [],
      });
    }
    const name = `${row.first_name} ${row.last_name}`.trim();
    byResource.get(row.resource_id).readers.push(
      row.access_count > 1 ? `${name} (${row.access_count}×)` : name,
    );
  }
  const sections = [];
  for (const res of byResource.values()) {
    sections.push(
      `<li><strong>« ${res.title} »</strong> — consulté par ${res.consulted}/${res.total} : ${res.readers.join(", ")}</li>`,
    );
  }
  return `<p>Bonjour,</p>
    <p>Voici les nouvelles consultations de ressources :</p>
    <ul>${sections.join("\n")}</ul>
    <p>— Église App</p>`;
}

export async function markDigested(db, ids) {
  if (!ids.length) return;
  const placeholders = ids.map(() => "?").join(",");
  await db
    .prepare(
      `UPDATE resource_recipients SET digested_at = datetime('now') WHERE id IN (${placeholders})`,
    )
    .bind(...ids)
    .run();
}
