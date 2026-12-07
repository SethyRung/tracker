import type { Mock } from "vitest";
import type { withDbTransaction as WithDbTransactionHandler } from "../../server/utils/db-transaction";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as httpDrizzle } from "drizzle-orm/neon-http";
import { drizzle as localDrizzle } from "drizzle-orm/pglite";
import { pgTable, text } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface TransactionMocks {
  db: unknown;
  schema: unknown;
  runtimeDb?: { connection: { url: string }; casing: "snake_case" };
  query: Mock<
    (
      query: { text: string; rowMode?: "object" | "array" },
      params: Array<unknown>,
    ) => Promise<Awaited<ReturnType<PGlite["query"]>> & { rowCount: number }>
  >;
  createClient: Mock<(config: unknown) => void>;
  connect: Mock<() => void>;
  end: Mock<() => void>;
}

const context = vi.hoisted<TransactionMocks>(() => ({
  db: null,
  schema: null,
  runtimeDb: undefined,
  query: vi.fn(),
  createClient: vi.fn(),
  connect: vi.fn(),
  end: vi.fn(),
}));

vi.mock("@nuxthub/db", () => ({
  get db() {
    return context.db;
  },
  get schema() {
    return context.schema;
  },
}));

vi.mock("@neondatabase/serverless", async (importOriginal) => {
  const original = await importOriginal<object>();
  return {
    ...original,
    Client: class {
      constructor(config: unknown) {
        context.createClient(config);
      }

      async connect() {
        context.connect();
      }

      query = context.query;

      async end() {
        context.end();
      }
    },
  };
});

const members = pgTable("transaction_members", {
  id: text().primaryKey(),
  displayName: text().notNull(),
});
const schema = { members };
let client: PGlite;
let withDbTransaction: typeof WithDbTransactionHandler;

beforeAll(async () => {
  client = new PGlite();
  await client.exec(
    "CREATE TABLE transaction_members (id text PRIMARY KEY, display_name text NOT NULL)",
  );
  context.schema = schema;
  context.query.mockImplementation(async (query, params) => {
    const result = await client.query(query.text, params, { rowMode: query.rowMode ?? "object" });
    return { ...result, rowCount: result.affectedRows ?? result.rows.length };
  });
  ({ withDbTransaction } = await import("../../server/utils/db-transaction"));
});

beforeEach(async () => {
  await client.exec("DELETE FROM transaction_members");
  vi.clearAllMocks();
  context.runtimeDb = undefined;
  vi.stubGlobal("useRuntimeConfig", () => ({ hub: { db: context.runtimeDb ?? false } }));
  vi.stubEnv("POSTGRES_URL", "");
  vi.stubEnv("POSTGRESQL_URL", "");
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@example.neon.tech/test");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await client.close();
});

describe("database transactions", () => {
  it("uses the configured transaction driver for local Postgres", async () => {
    context.db = localDrizzle(client, { schema, casing: "snake_case" });
    const result = await withDbTransaction(async (tx) => {
      await tx.insert(members).values({ id: "member-a", displayName: "Sokha" });
      return tx.select().from(members);
    });
    expect(result).toEqual([{ id: "member-a", displayName: "Sokha" }]);
    expect(context.createClient).not.toHaveBeenCalled();
  });

  it("commits over WebSockets when NuxtHub proxies a Neon HTTP database", async () => {
    const httpDb = httpDrizzle.mock({ schema, casing: "snake_case" });
    const httpTransaction = vi.spyOn(httpDb, "transaction");
    context.db = new Proxy(
      {},
      {
        get: (_target, key) => {
          if (key === "constructor") {
            return httpDb.constructor;
          }
          if (key === "transaction") {
            return httpDb.transaction;
          }
        },
      },
    );

    const result = await withDbTransaction(async (tx) => {
      await tx.insert(members).values({ id: "member-a", displayName: "Sokha" });
      return tx.select().from(members).for("update");
    });

    expect(result).toEqual([{ id: "member-a", displayName: "Sokha" }]);
    expect(httpTransaction).not.toHaveBeenCalled();
    expect(context.createClient).toHaveBeenCalledWith({
      connectionString: "postgresql://test:test@example.neon.tech/test",
    });
    expect(context.query.mock.calls.at(-1)?.[0].text).toBe("commit");
    expect(context.connect).toHaveBeenCalledOnce();
    expect(context.end).toHaveBeenCalledOnce();
  });

  it("rolls back failed writes and closes the Neon connection", async () => {
    context.db = httpDrizzle.mock({ schema, casing: "snake_case" });
    await expect(
      withDbTransaction(async (tx) => {
        await tx.insert(members).values({ id: "member-a", displayName: "Sokha" });
        throw new Error("Failed after writing");
      }),
    ).rejects.toThrow("Failed after writing");

    expect((await client.query("SELECT * FROM transaction_members")).rows).toEqual([]);
    expect(context.query.mock.calls.at(-1)?.[0].text).toBe("rollback");
    expect(context.connect).toHaveBeenCalledOnce();
    expect(context.end).toHaveBeenCalledOnce();
  });

  it("closes the Neon client when connecting fails", async () => {
    context.db = httpDrizzle.mock({ schema, casing: "snake_case" });
    context.connect.mockImplementationOnce(() => {
      throw new Error("Connection failed");
    });
    const callback = vi.fn();
    await expect(withDbTransaction(callback)).rejects.toThrow("Connection failed");
    expect(callback).not.toHaveBeenCalled();
    expect(context.end).toHaveBeenCalledOnce();
  });

  it("uses the same connection URL priority as NuxtHub", async () => {
    context.db = httpDrizzle.mock({ schema, casing: "snake_case" });
    vi.stubEnv("POSTGRES_URL", "postgresql://test:test@primary.neon.tech/test");
    await withDbTransaction(async () => "done");
    expect(context.createClient).toHaveBeenCalledWith({
      connectionString: "postgresql://test:test@primary.neon.tech/test",
    });
  });

  it("uses NuxtHub's resolved URL when runtime environment variables are absent", async () => {
    context.db = httpDrizzle.mock({ schema, casing: "snake_case" });
    vi.stubEnv("DATABASE_URL", "");
    context.runtimeDb = {
      connection: { url: "postgresql://test:test@configured.neon.tech/test" },
      casing: "snake_case",
    };
    await withDbTransaction(async () => "done");
    expect(context.createClient).toHaveBeenCalledWith({
      connectionString: context.runtimeDb.connection.url,
    });
  });
});
