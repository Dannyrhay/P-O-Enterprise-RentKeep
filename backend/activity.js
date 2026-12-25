// Recent changes for the activity list, read from the stored change history.
export const ACTIVITY_LIMIT = 30;

/**
 * Sends which records changed, never their contents or an administrator's email.
 * Changes made before details were stored have no records.
 * @returns {Promise<{ id: number, at: string, who: string, action: string,
 *   records: { record: string, id: string | null, created: boolean }[] }[]>}
 */
export async function listActivity(db, admins, limit = ACTIVITY_LIMIT) {
  const { rows } = await db.query(
    "SELECT revision,actor,action,recorded_at,detail FROM rentkeep.operations ORDER BY revision DESC LIMIT $1",
    [limit],
  );
  return rows.map(({ revision, actor, action, recorded_at, detail }) => ({
    id: revision,
    at: new Date(recorded_at).toISOString(),
    who: admins.find((a) => a.id === actor)?.name ?? "A former administrator",
    action,
    records: (detail ?? []).map(({ record, id, before }) => ({
      record,
      id,
      created: !before,
    })),
  }));
}
