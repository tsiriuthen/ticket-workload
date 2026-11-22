function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export interface AppConfig {
  port: number;
  jwtSecret: string;
  jwtTtlSeconds: number;
  outboxPollMs: number;
  logLevel: string;
}

export function loadConfig(): AppConfig {
  const jwtSecret = required('JWT_SECRET');
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
  return {
    port: Number(process.env.PORT ?? 3100),
    jwtSecret,
    jwtTtlSeconds: Number(process.env.JWT_TTL_SECONDS ?? 3600),
    outboxPollMs: Number(process.env.OUTBOX_POLL_MS ?? 1000),
    logLevel: process.env.LOG_LEVEL ?? 'info',
  };
}
