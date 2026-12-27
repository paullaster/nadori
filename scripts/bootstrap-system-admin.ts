import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { adminAccounts } from '../src/db/schema.ts';
import { hashPassword, verifyPassword } from '../src/lib/auth-server.ts';

/**
 * Deployment-only seeder that creates/updates the sole 'system' account
 * strictly from secure environment variables (.env).
 *
 * Usage during deployment:
 *   npm run db:bootstrap-system
 */
async function main() {
  const email = process.env['SYSTEM_ADMIN_EMAIL']?.trim().toLowerCase() ?? '';
  const password = process.env['SYSTEM_ADMIN_PASSWORD'] ?? '';
  const displayName = process.env['SYSTEM_ADMIN_NAME']?.trim() || 'System Administrator';

  if (!email || !email.includes('@')) {
    console.error('SYSTEM_ADMIN_EMAIL must be set to a valid email address in .env.');
    process.exit(1);
  }
  if (password.length < 12) {
    console.error('SYSTEM_ADMIN_PASSWORD must be set and at least 12 characters long in .env.');
    process.exit(1);
  }

  const existing = await db
    .select()
    .from(adminAccounts)
    .where(eq(adminAccounts.email, email))
    .limit(1);

  if (existing.length > 0) {
    const current = existing[0];
    const passwordMatches = verifyPassword(password, current.passwordHash);
    if (
      passwordMatches &&
      current.role === 'system' &&
      current.isActive &&
      current.displayName === displayName
    ) {
      console.log(`System account already up to date: ${email}`);
      process.exit(0);
    }

    await db
      .update(adminAccounts)
      .set({
        displayName,
        passwordHash: passwordMatches ? current.passwordHash : hashPassword(password),
        role: 'system',
        isActive: true,
        updatedAt: new Date(),
      })
      .where(eq(adminAccounts.id, current.id));

    console.log(`System account synchronized from .env: ${email}`);
    process.exit(0);
  }

  await db.insert(adminAccounts).values({
    email,
    displayName,
    passwordHash: hashPassword(password),
    role: 'system',
    isActive: true,
    createdById: null,
  });

  console.log(`System account created from .env: ${email}`);
  process.exit(0);
}

main().catch((error) => {
  console.error('System account seeder failed:', error);
  process.exit(1);
});
