import type { UpdateMeInput } from "@/lib/schemas/users";

/**
 * The account update to send. The schema has already trimmed both passwords; an empty one is
 * left out, and the current password goes only with a username or password change.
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
