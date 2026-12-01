import { getDb } from "../../../lib/db";
import { requireAuth } from "../../../lib/auth";

export default async function handler(req, res) {
  const user = await requireAuth(req, res, { allowGuestReadOnly: true });
  if (!user) return;
  if (req.method !== "GET") return res.status(405).end();
  if (user.role !== "guest")
    return res.status(403).json({ error: "Rapport réservé aux comptes invités" });

  const db = getDb();
  const result = await db.execute(`
    SELECT a.assigned_user_name as user_name,
           s.name as department_name,
           d.name as service_name,
           a.name as asset_name
    FROM assets a
    LEFT JOIN sites s ON a.site_id = s.id
    LEFT JOIN departments d ON a.department_id = d.id
    ORDER BY a.name
  `);
  return res.json(result.rows);
}
