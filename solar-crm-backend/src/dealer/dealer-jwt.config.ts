export function getDealerJwtSecret(): string {
  const secret = process.env.DEALER_JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'DEALER_JWT_SECRET is missing or invalid',
    );
  }

  return secret;
}
