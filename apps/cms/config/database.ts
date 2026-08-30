import path from 'path';
import type { Core } from '@strapi/strapi';
import { isDatabaseClientKind } from '@strapi/database';

/**
 * Split a Postgres connection string into the discrete fields knex expects.
 *
 * Passing `connectionString` alongside host/port/user lets `pg` silently prefer
 * the discrete values, so a stray default would connect to the wrong database.
 * Parsing up front keeps a single source of truth.
 */
function parsePostgresUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      'DATABASE_URL is not a valid connection string. Expected something like ' +
        'postgresql://user:password@host:5432/postgres — copy it from the Supabase ' +
        'dashboard (Project Settings -> Database) and percent-encode any special ' +
        'characters in the password.'
    );
  }

  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 5432,
    database: decodeURIComponent(parsed.pathname.replace(/^\//, '')) || 'postgres',
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
  };
}

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Database => {
  const client = env('DATABASE_CLIENT', 'postgres');

  if (!isDatabaseClientKind(client)) {
    throw new Error(
      `Unsupported DATABASE_CLIENT: ${client}. Use "postgres", "mysql", or "sqlite".`
    );
  }

  const ssl = env.bool('DATABASE_SSL', false) && {
    key: env('DATABASE_SSL_KEY', undefined),
    cert: env('DATABASE_SSL_CERT', undefined),
    ca: env('DATABASE_SSL_CA', undefined),
    capath: env('DATABASE_SSL_CAPATH', undefined),
    cipher: env('DATABASE_SSL_CIPHER', undefined),
    // Supabase's pooler presents a certificate that is not in the default CA
    // bundle, so DATABASE_SSL_REJECT_UNAUTHORIZED=false is expected there.
    rejectUnauthorized: env.bool('DATABASE_SSL_REJECT_UNAUTHORIZED', true),
  };

  const databaseUrl = env('DATABASE_URL', '');
  const url = databaseUrl ? parsePostgresUrl(databaseUrl) : null;

  const connections: Record<Core.Config.Database.ClientKind, Core.Config.Database['connection']> = {
    mysql: {
      client: 'mysql',
      connection: {
        host: env('DATABASE_HOST', 'localhost'),
        port: env.int('DATABASE_PORT', 3306),
        database: env('DATABASE_NAME', 'strapi'),
        user: env('DATABASE_USERNAME', 'strapi'),
        password: env('DATABASE_PASSWORD', 'strapi'),
        ssl,
      },
      pool: { min: env.int('DATABASE_POOL_MIN', 0), max: env.int('DATABASE_POOL_MAX', 4) },
    },
    postgres: {
      client: 'postgres',
      connection: {
        host: url?.host ?? env('DATABASE_HOST', 'localhost'),
        port: url?.port ?? env.int('DATABASE_PORT', 5432),
        database: url?.database ?? env('DATABASE_NAME', 'strapi'),
        user: url?.user ?? env('DATABASE_USERNAME', 'strapi'),
        password: url?.password ?? env('DATABASE_PASSWORD', 'strapi'),
        ssl,
        schema: env('DATABASE_SCHEMA', 'public'),
      },
      /*
       * Small on purpose, and `min: 0` on purpose.
       *
       * Supabase's SESSION pooler allows a fixed number of client connections
       * for the WHOLE project — 15 on the default plan — and in session mode
       * each client pins a server connection for as long as it is attached.
       * The budget is therefore shared with everything else that talks to this
       * database: the Next.js app's two pools, `psql`, the seed script, a
       * second checkout. Strapi's usual max of 10 claims two thirds of it on
       * its own, and the app that loses the race does not degrade — it fails to
       * boot with `EMAXCONNSESSION` and no clue as to who took the slots.
       *
       * `min: 0` matters as much as the max: a floor of 2 holds two slots for
       * the process's whole life even while it serves nothing.
       */
      pool: { min: env.int('DATABASE_POOL_MIN', 0), max: env.int('DATABASE_POOL_MAX', 4) },
    },
    sqlite: {
      client: 'sqlite',
      connection: {
        filename: path.join(__dirname, '..', '..', env('DATABASE_FILENAME', '.tmp/data.db')),
      },
      useNullAsDefault: true,
    },
  };

  return {
    connection: {
      ...connections[client],
      acquireConnectionTimeout: env.int('DATABASE_CONNECTION_TIMEOUT', 60000),
    },
  };
};

export default config;
