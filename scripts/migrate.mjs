import { migrate } from "../backend/migrate.js";
import { database } from "../backend/runtime.js";
const pool = database();
try {
  const result = await migrate(pool);
  if (result === "updated") console.log("RentKeep schema ready.");
  else {
    console.error(
      "RentKeep schema not changed: this database login may not alter it. Apply backend/schema.sql as the owner.",
    );
    process.exitCode = 1;
  }
} catch (e) {
  console.error("RentKeep schema not updated:", e.code || e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
