'use server';

import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { adminAccounts } from '../db/schema.ts';
import {
  authenticateAdmin,
  hashPassword,
  requireAuthenticatedUser,
  revokeAdminSession,
  revokeAllSessionsForAccount,
} from '../lib/auth-server.ts';
import { allow } from '../lib/rate-limit.ts';
import { limitByIp } from '../lib/request.ts';
import type { ActionResult, TeamMemberDTO, UserRole } from '../lib/types.ts';

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

const createAccountSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(150),
  displayName: z.string().trim().min(2).max(100),
  password: z.string().min(10, 'Initial password must be at least 10 characters.').max(128),
  role: z.enum(['admin', 'manager']),
});

const updateAccountSchema = z.object({
  accountId: z.number().int().positive(),
  role: z.enum(['admin', 'manager']).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(10, 'Password must be at least 10 characters.').max(128).optional(),
});

export async function adminSignInAction(
  input: z.input<typeof signInSchema>,
): Promise<
  ActionResult<{
    sessionToken: string;
    user: { id: number; email: string; displayName: string; role: UserRole };
  }>
> {
  try {
    const parsed = signInSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || 'Enter valid credentials.' };
    }

    await limitByIp('login', 10, 15 * 60_000);
    if (!allow(`login-account:${parsed.data.email.toLowerCase()}`, 20, 15 * 60_000)) {
      return { ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' };
    }

    const result = await authenticateAdmin(parsed.data.email, parsed.data.password);
    return {
      ok: true,
      data: {
        sessionToken: result.sessionToken,
        user: {
          id: result.user.id,
          email: result.user.email,
          displayName: result.user.displayName,
          role: result.user.role,
        },
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid email or password.',
    };
  }
}

export async function adminSignOutAction(
  sessionToken: string,
): Promise<ActionResult<{ signedOut: boolean }>> {
  await revokeAdminSession(sessionToken);
  return { ok: true, data: { signedOut: true } };
}

export async function verifyAdminSessionAction(
  sessionToken: string,
): Promise<
  ActionResult<{
    id: number;
    email: string;
    displayName: string;
    role: UserRole;
  }>
> {
  try {
    const user = await requireAuthenticatedUser(sessionToken);
    return {
      ok: true,
      data: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Session expired.',
    };
  }
}

/**
 * Strictly limited to the deployment-seeded 'system' account.
 * Can list and manually provision 'admin' and 'manager' accounts only (never 'system').
 */
export async function listTeamMembersAction(
  sessionToken: string,
): Promise<ActionResult<TeamMemberDTO[]>> {
  try {
    await requireAuthenticatedUser(sessionToken, ['system']);
    const rows = await db
      .select({
        id: adminAccounts.id,
        email: adminAccounts.email,
        displayName: adminAccounts.displayName,
        role: adminAccounts.role,
        isActive: adminAccounts.isActive,
        createdAt: adminAccounts.createdAt,
      })
      .from(adminAccounts)
      .orderBy(asc(adminAccounts.createdAt));

    return {
      ok: true,
      data: rows.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role as UserRole,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to load admin accounts.',
    };
  }
}

export async function createAdminAccountAction(
  sessionToken: string,
  input: z.input<typeof createAccountSchema>,
): Promise<ActionResult<TeamMemberDTO>> {
  try {
    const actor = await requireAuthenticatedUser(sessionToken, ['system']);
    const parsed = createAccountSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Check the new account details.',
      };
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await db
      .select({ id: adminAccounts.id })
      .from(adminAccounts)
      .where(eq(adminAccounts.email, email))
      .limit(1);
    if (existing.length > 0) {
      return { ok: false, error: 'An account with that email address already exists.' };
    }

    const inserted = await db
      .insert(adminAccounts)
      .values({
        email,
        displayName: parsed.data.displayName,
        passwordHash: hashPassword(parsed.data.password),
        role: parsed.data.role,
        isActive: true,
        createdById: actor.id,
      })
      .returning({
        id: adminAccounts.id,
        email: adminAccounts.email,
        displayName: adminAccounts.displayName,
        role: adminAccounts.role,
        isActive: adminAccounts.isActive,
        createdAt: adminAccounts.createdAt,
      });

    const u = inserted[0];
    return {
      ok: true,
      data: {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role as UserRole,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
      },
    };
  } catch (error) {
    console.error('Failed to create admin account:', error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to create admin account.',
    };
  }
}

export async function updateAdminAccountAction(
  sessionToken: string,
  input: z.input<typeof updateAccountSchema>,
): Promise<ActionResult<TeamMemberDTO>> {
  try {
    const actor = await requireAuthenticatedUser(sessionToken, ['system']);
    const parsed = updateAccountSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid account update request.',
      };
    }

    const targetRows = await db
      .select()
      .from(adminAccounts)
      .where(eq(adminAccounts.id, parsed.data.accountId))
      .limit(1);
    if (targetRows.length === 0) {
      return { ok: false, error: 'Account not found.' };
    }

    const target = targetRows[0];
    if (target.role === 'system' || target.id === actor.id) {
      return {
        ok: false,
        error: 'The deployment system account can only be modified by the deployment seeder.',
      };
    }

    const updates: Partial<typeof adminAccounts.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (parsed.data.role !== undefined) updates.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.newPassword) updates.passwordHash = hashPassword(parsed.data.newPassword);

    const updated = await db
      .update(adminAccounts)
      .set(updates)
      .where(eq(adminAccounts.id, target.id))
      .returning({
        id: adminAccounts.id,
        email: adminAccounts.email,
        displayName: adminAccounts.displayName,
        role: adminAccounts.role,
        isActive: adminAccounts.isActive,
        createdAt: adminAccounts.createdAt,
      });

    if (parsed.data.isActive === false || parsed.data.newPassword) {
      await revokeAllSessionsForAccount(target.id);
    }

    const u = updated[0];
    return {
      ok: true,
      data: {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role as UserRole,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
      },
    };
  } catch (error) {
    console.error('Failed to update admin account:', error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to update admin account.',
    };
  }
}
