// GET /api/changelogs/automatic
// The session factory's automatic changelogs: one page, or every match with all=true.
import { defineHandler } from "void";
import { db } from "void/db";

import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { wantsAll } from "@/server/list/parse";
import { automaticChangelogsSource } from "@/server/list/sources/automatic-changelogs";

export const GET = defineHandler(
  withUser("read_changelogs_automatic", (c, user) => {
    const params = new URL(c.req.url).searchParams;
    return runList(db, automaticChangelogsSource, params, user.factoryId, {
      all: wantsAll(params),
    });
  }),
);
