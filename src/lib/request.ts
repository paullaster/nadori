import { headers } from 'next/headers';
import { UserError } from './errors.ts';
import { allow } from './rate-limit.ts';

/** Nginx overwrites X-Real-IP, so visitors cannot spoof it. */
export async function limitByIp(scope: string, limit: number, windowMs: number): Promise<void> {
  const ip = (await headers()).get('x-real-ip') ?? 'unknown';
  if (!allow(`${scope}:${ip}`, limit, windowMs)) {
    throw new UserError('Too many attempts. Please wait a few minutes and try again.');
  }
}
