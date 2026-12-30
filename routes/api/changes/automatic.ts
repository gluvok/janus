// GET /api/changes/automatic
// The session factory's automatic changes: one page, or every match with all=true.
import { defineHandler } from "void";
import { db } from "void/db";

import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { wantsAll } from "@/server/list/parse";
import { automaticChangesSource } from "@/server/list/sources/automatic-changes";

export const GET = defineHandler(
  withUser("read_changes_automatic", (c, user) => {
    const params = new URL(c.req.url).searchParams;
    return runList(db, automaticChangesSource, params, user.factoryId, {
      all: wantsAll(params),
    });
  }),
);
