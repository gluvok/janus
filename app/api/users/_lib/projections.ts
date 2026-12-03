export const ALLOWED_SORT_COLUMNS = [
  "id",
  "username",
  "name",
  "role",
  "created_at",
  "updated_at",
] as const;

export const USER_SELECT_PROJECTION =
  "id, username, name, role, factory_id, created_at, updated_at" as const;

/** What the users table reads from users_view: the user plus whether it can be deleted. */
export const USER_ROW_SELECT_PROJECTION = `${USER_SELECT_PROJECTION}, is_linked` as const;
