import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const NOT_PERMITTED = "42501";

/**
 * Applies schema.sql, which only adds what is missing. Retries because a
 * sleeping database needs a moment to wake up.
 * @returns {Promise<"updated" | "not permitted">} "not permitted" when the
 *   login may not change the schema, so the owner has to apply it instead
 */
export async function migrate(pool, { attempts = 10, delay = 3000 } = {}) {
  const schema = await readFile(
    new URL("./schema.sql", import.meta.url),
    "utf8",
  );
  for (let attempt = 1; ; attempt++) {
    try {
      // Without a limit, waiting for a busy table would also block saves.
      await pool.query("SET lock_timeout='5s';\n" + schema);
      return "updated";
    } catch (e) {
      if (e.code === NOT_PERMITTED) return "not permitted";
      if (attempt >= attempts) throw e;
      console.error("Database not ready, trying again:", e.code || e.message);
      await wait(delay);
    }
  }
}
