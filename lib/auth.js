import jwt from "jsonwebtoken";
import { getDb } from "./db";

function getSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET doit être configuré dans l'environnement.");
  }
  return process.env.JWT_SECRET;
}

export function signToken(payload) {
  return jwt.sign(payload, getSecret(), { expiresIn: "24h" });
}

export function verifyToken(token) {
  const secret = getSecret();
  try {
    return jwt.verify(token, secret);
  } catch {
    return null;
  }
}

export function getTokenFromRequest(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

export async function requireAuth(req, res, { allowGuestReadOnly = false } = {}) {
  const token = getTokenFromRequest(req);
  if (!token) {
    res.status(401).json({ error: "Non authentifié" });
    return null;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expirée, veuillez vous reconnecter" });
    return null;
  }
  const db = getDb();
  const result = await db.execute({
    sql: "SELECT role, is_active FROM users WHERE id = ?",
    args: [payload.id]
  });
  const account = result.rows[0];
  if (!account || Number(account.is_active) !== 1) {
    res.status(401).json({ error: "Compte désactivé ou introuvable" });
    return null;
  }
  if (account.role === "guest" && !allowGuestReadOnly) {
    res.status(403).json({ error: "Accès réservé aux comptes autorisés" });
    return null;
  }
  return { ...payload, role: account.role };
}
