import { defineHandler } from "void";
import { getUser } from "void/auth";

// GET /api/session: who is signed in, or null. Only the fields the UI shows.
export const GET = defineHandler(() => {
  const user = getUser();
  if (!user) return { user: null };
  return {
    user: {
      name: user.name,
      role: user.role,
      factoryId: user.factoryId,
    },
  };
});
