/** An error whose message is safe to show to a visitor. */
export class UserError extends Error {}

export function publicMessage(error: unknown, fallback: string): string {
  return error instanceof UserError ? error.message : fallback;
}
