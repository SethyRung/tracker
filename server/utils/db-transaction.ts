import { Client } from "@neondatabase/serverless";
import { db, schema } from "@nuxthub/db";
import { entityKind } from "drizzle-orm";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import type { PgQueryResultHKT, PgTransaction } from "drizzle-orm/pg-core";

export type Transaction = PgTransaction<
  PgQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

export async function withDbTransaction<T>(callback: (tx: Transaction) => Promise<T>): Promise<T> {
  // NuxtHub proxies the database, so instanceof cannot identify its driver.
  const driver = db.constructor;
  if (!(entityKind in driver) || driver[entityKind] !== "NeonHttpDatabase") {
    return db.transaction(callback);
  }

  const config = useRuntimeConfig().hub.db;
  const connectionString =
    (config && config.connection.url) ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRESQL_URL ||
    process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Database connection URL is required");
  }
  const casing = config && config.casing === "camelCase" ? "camelCase" : "snake_case";

  const client = new Client({ connectionString });
  try {
    await client.connect();
    return await drizzle(client, { schema, casing }).transaction(callback);
  } finally {
    await client.end();
  }
}
