import pg, { type Pool, type PoolClient, type QueryConfig, type QueryResult, type QueryResultRow } from "pg";

let defaultPool: Pool | null = null;
let testPoolOverride: Pool | null = null;

function shouldUseSsl(connectionString: string): boolean {
  return (
    !connectionString.includes("localhost") &&
    !connectionString.includes("127.0.0.1")
  );
}

export function createPool(connectionString: string, schema?: string): Pool {
  const pool = new pg.Pool({
    connectionString,
    ssl: shouldUseSsl(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  });

  if (!schema) {
    return pool;
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) {
    throw new Error(`Invalid PostgreSQL schema name: ${schema}`);
  }

  const origConnect = pool.connect.bind(pool);
  const patchedConnect = async (): Promise<PoolClient> => {
    const client = await origConnect();
    try {
      await client.query(`SET search_path TO "${schema}", extensions, public`);
      return client;
    } catch (err) {
      client.release();
      throw err;
    }
  };

  (pool as unknown as { connect: typeof patchedConnect }).connect =
    patchedConnect;

  const patchedQuery = async <R extends QueryResultRow = QueryResultRow>(
    textOrConfig: string | QueryConfig,
    values?: unknown[],
  ): Promise<QueryResult<R>> => {
    const client = await patchedConnect();
    try {
      if (typeof textOrConfig === "string") {
        return await client.query<R>(textOrConfig, values);
      }
      return await client.query<R>(textOrConfig);
    } finally {
      client.release();
    }
  };

  (pool as unknown as { query: typeof patchedQuery }).query = patchedQuery;

  return pool;
}

export function setPoolForTesting(pool: Pool | null): void {
  testPoolOverride = pool;
}

export function getPool(): Pool {
  if (testPoolOverride) return testPoolOverride;
  if (!defaultPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is required");
    }
    defaultPool = createPool(connectionString);
  }
  return defaultPool;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  pool: Pool = getPool(),
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
