// A8: hourly cleanup of expired Better Auth sessions, at most 10000 a run, as the migration's
// delete_expired_sessions (MIG/schema/07_functions.sql:395-401). expiresAt is ms.
import { defineScheduled } from "void";

export const cron = "0 * * * *";

const BATCH_SIZE = 10_000;

export default defineScheduled(async (controller, env) => {
  await env.DB.batch([
    env.DB.prepare(
      `DELETE FROM session WHERE id IN (SELECT id FROM session WHERE expiresAt < ?1 LIMIT ${BATCH_SIZE})`,
    ).bind(controller.scheduledTime),
  ]);
});
