export function getInterventionAssetIds(body) {
  const rawIds = Array.isArray(body.asset_ids)
    ? body.asset_ids
    : body.asset_id ? [body.asset_id] : [];
  const ids = [...new Set(rawIds.map(Number))];
  if (ids.some(id => !Number.isInteger(id) || id < 1)) {
    const error = new Error("Un ou plusieurs équipements sélectionnés sont invalides");
    error.status = 400;
    throw error;
  }
  return ids;
}

export async function validateInterventionAssetIds(db, assetIds) {
  if (!assetIds.length) return;
  const placeholders = assetIds.map(() => "?").join(", ");
  const result = await db.execute({
    sql: `SELECT id FROM assets WHERE id IN (${placeholders})`,
    args: assetIds
  });
  if (result.rows.length !== assetIds.length) {
    const error = new Error("Un ou plusieurs équipements sélectionnés n'existent pas");
    error.status = 400;
    throw error;
  }
}

export async function saveInterventionAssets(db, interventionId, assetIds) {
  await db.execute({
    sql: "DELETE FROM intervention_assets WHERE intervention_id = ?",
    args: [interventionId]
  });
  for (const assetId of assetIds) {
    await db.execute({
      sql: "INSERT INTO intervention_assets (intervention_id, asset_id) VALUES (?, ?)",
      args: [interventionId, assetId]
    });
  }
}
