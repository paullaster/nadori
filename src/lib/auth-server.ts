import crypto from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminAccounts, adminSessions } from '../db/schema.ts';
import type { UserRole } from './types.ts';

export interface AdminUser {
  id: number;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SCRYPT_KEY_LENGTH = 64;

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function toAdminUser(row: typeof adminAccounts.$inferSelect): AdminUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role as UserRole,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function createAdminSession(accountId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(adminSessions).values({
    accountId,
    tokenHash: sha256(token),
    expiresAt,
  });

  return token;
}

/**
 * Authenticates an existing staff account (system, admin, or manager) strictly
 * via email + scrypt-verified password. The system account can ONLY be created
 * by the deployment seeder (scripts/bootstrap-system-admin.ts) reading from .env.
 */
export async function authenticateAdmin(
  emailInput: string,
  passwordInput: string,
): Promise<{ sessionToken: string; user: AdminUser }> {
  const email = emailInput.trim().toLowerCase();
  if (!email || !passwordInput) {
    throw new Error('Please enter both your email address and password.');
  }

  try {
    const rows = await db
      .select()
      .from(adminAccounts)
      .where(eq(adminAccounts.email, email))
      .limit(1);

    if (rows.length === 0) {
      throw new Error('Invalid email or password.');
    }

    const account = rows[0];
    if (!verifyPassword(passwordInput, account.passwordHash)) {
      throw new Error('Invalid email or password.');
    }

    if (!account.isActive) {
      throw new Error('This account has been deactivated by the system administrator.');
    }

    const sessionToken = await createAdminSession(account.id);
    return { sessionToken, user: toAdminUser(account) };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'Invalid email or password.' ||
        error.message.includes('deactivated'))
    ) {
      throw error;
    }
    console.error('Admin sign-in failed:', error);
    throw new Error('Unable to sign in right now. Please try again.', { cause: error });
  }
}

export async function revokeAdminSession(sessionToken: string): Promise<void> {
  const token = sessionToken.trim();
  if (!token) return;
  try {
    await db.delete(adminSessions).where(eq(adminSessions.tokenHash, sha256(token)));
  } catch (error) {
    console.error('Failed to revoke admin session:', error);
  }
}

export async function revokeAllSessionsForAccount(accountId: number): Promise<void> {
  try {
    await db.delete(adminSessions).where(eq(adminSessions.accountId, accountId));
  } catch (error) {
    console.error('Failed to revoke account sessions:', error);
  }
}

export async function requireAuthenticatedUser(
  sessionToken: string,
  allowedRoles?: UserRole[],
): Promise<AdminUser> {
  const token = (sessionToken ?? '').trim();
  if (!token) {
    throw new Error('Authentication required. Please sign in.');
  }

  let row: { account: typeof adminAccounts.$inferSelect } | undefined;
  try {
    const found = await db
      .select({ account: adminAccounts })
      .from(adminSessions)
      .innerJoin(adminAccounts, eq(adminSessions.accountId, adminAccounts.id))
      .where(
        and(
          eq(adminSessions.tokenHash, sha256(token)),
          gt(adminSessions.expiresAt, new Date()),
        ),
      )
      .limit(1);
    row = found[0];
  } catch (error) {
    console.error('Session verification failed:', error);
    throw new Error('Unable to verify session right now.', { cause: error });
  }

  if (!row || !row.account.isActive) {
    throw new Error('Your session has expired or been revoked. Please sign in again.');
  }

  const user = toAdminUser(row.account);

  // 'system' role holds full authority across all admin/manager operations
  if (allowedRoles && allowedRoles.length > 0) {
    const hasAccess = user.role === 'system' || allowedRoles.includes(user.role);
    if (!hasAccess) {
      throw new Error(`Access denied: requires ${allowedRoles.join(' or ')} role.`);
    }
  }

  return user;
}
