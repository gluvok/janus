import type { UpdateMeInput } from "@/schemas/users";

/**
 * The account update to send. Name and username always go: the server's strict schema requires
 * both. Passwords go exactly as typed, never trimmed (F20): an empty one is left out, and the
 * current password goes only with a username or password change.
 */
export function buildUpdateMePayload(
  values: UpdateMeInput,
  currentUsername: string,
): UpdateMeInput {
  const isCredentialChange = values.username !== currentUsername || Boolean(values.password);
  return {
    name: values.name,
    username: values.username,
    ...(isCredentialChange && values.currentPassword
      ? { currentPassword: values.currentPassword }
      : {}),
    ...(values.password ? { password: values.password } : {}),
  };
}
