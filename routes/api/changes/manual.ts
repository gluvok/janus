// GET /api/changes/manual
// The session factory's manual changes: one page, or every match with all=true.
import { defineHandler } from "void";
import { db } from "void/db";

import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { wantsAll } from "@/server/list/parse";
import { manualChangesSource } from "@/server/list/sources/manual-changes";

export const GET = defineHandler(
  withUser("read_changes_manual", (c, user) => {
    const params = new URL(c.req.url).searchParams;
    return runList(db, manualChangesSource, params, user.factoryId, { all: wantsAll(params) });
  }),
);
