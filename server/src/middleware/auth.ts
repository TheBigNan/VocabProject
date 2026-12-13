import type { Request, Response, NextFunction } from "express";
import admin, { db } from "../firebase.js";
import type { UserRole } from "../types.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) {
    return res.status(401).json({ error: "Please log in to view this." });
  }

  try {
    req.user = await admin.auth().verifyIdToken(token);
    next();
  } catch {
    res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }
}

// Like requireAuth, but for routes that are open to the public — lists and
// flashcard sets no longer require a login to view. If a token is present
// and valid, req.user is set (so the route can still show an admin their
// drafts); otherwise the request just proceeds as an anonymous visitor
// rather than being rejected. An expired/invalid token is treated the same
// as no token at all, since the route isn't gated on being logged in.
export async function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) {
    return next();
  }

  try {
    req.user = await admin.auth().verifyIdToken(token);
  } catch {
    // Ignored — fall through as anonymous.
  }
  next();
}

// Looks up a user's role in Firestore (users/{uid}.role) rather than
// trusting anything from the client, since admin status is set by hand in
// the database, not chosen by the user. Defaults to "member" if no profile
// exists yet.
export async function getUserRole(uid: string): Promise<UserRole> {
  const doc = await db.collection("users").doc(uid).get();
  const role = doc.exists ? doc.data()?.role : "member";
  return role === "admin" ? "admin" : "member";
}

// Same as getUserRole, but for a request that may be anonymous (went
// through optionalAuth rather than requireAuth) — an anonymous visitor is
// always treated as a non-admin "member".
export async function getRequestRole(req: Request): Promise<UserRole> {
  if (!req.user) return "member";
  return getUserRole(req.user.uid);
}

// Must run after requireAuth.
export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const role = await getUserRole(req.user!.uid);
    if (role !== "admin") {
      return res.status(403).json({ error: "Admins only." });
    }
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to verify admin access." });
  }
}
