// GET /api/changelogs/manual
// The session factory's manual changelogs: one page, or every match with all=true.
import { defineHandler } from "void";
import { db } from "void/db";

import { withUser } from "@/server/http/with-user";
import { runList } from "@/server/list/engine";
import { wantsAll } from "@/server/list/parse";
import { manualChangelogsSource } from "@/server/list/sources/manual-changelogs";

export const GET = defineHandler(
  withUser("read_changelogs_manual", (c, user) => {
    const params = new URL(c.req.url).searchParams;
    return runList(db, manualChangelogsSource, params, user.factoryId, { all: wantsAll(params) });
  }),
);
