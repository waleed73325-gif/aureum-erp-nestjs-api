const WEAK_JWT_SECRETS = new Set([
  'aureum-erp-fallback-secret-key',
  'aureum-erp-super-secret-change-in-production-2026',
  'change-this-secret-in-production',
  'secret',
  'jwt_secret',
  '123456',
  'password',
]);

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const databaseUrl = String(config['DATABASE_URL'] ?? '').trim();
  if (!databaseUrl || !databaseUrl.startsWith('mysql://')) {
    throw new Error(
      '[STARTUP BLOCKED] DATABASE_URL is missing or invalid. Expected a mysql:// connection string.',
    );
  }

  const jwtSecret = String(config['JWT_SECRET'] ?? '').trim();
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error(
      '[STARTUP BLOCKED] JWT_SECRET is missing or too short. Provide a strong secret with at least 32 characters.',
    );
  }

  if (WEAK_JWT_SECRETS.has(jwtSecret.toLowerCase())) {
    throw new Error(
      '[STARTUP BLOCKED] JWT_SECRET uses a known weak or placeholder value. Generate a unique cryptographic secret.',
    );
  }

  const portRaw = config['PORT'] !== undefined ? Number(config['PORT']) : 3000;
  if (!Number.isInteger(portRaw) || portRaw < 1 || portRaw > 65535) {
    throw new Error('[STARTUP BLOCKED] PORT must be a valid TCP port (1-65535).');
  }

  return {
    ...config,
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    PORT: portRaw,
    JWT_EXPIRES_IN: String(config['JWT_EXPIRES_IN'] || '12h').trim(),
  };
}
