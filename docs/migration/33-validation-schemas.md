# Validation schemas

Scope: every zod schema, validation helper, input and row type, and the helpers in the same files. Code is copied verbatim from the source with only `import` statements removed; each section says where it is used and what it really accepts.

## 1. How validation is wired

- Library: zod 4 (`import * as z from "zod"`), using v4 APIs: `z.strictObject`, `z.int32()`, `z.email()`, `z.url()`, `z.iso.date()`, `z.uuidv7()`, `z.file()`, `.overwrite()`, and the `error` option for messages.
- Schema files import each other with explicit `.ts` extensions and relative paths, because Node scripts also load them directly.
- **Same schema on both sides.** Forms use `zodResolver(schema)` with react-hook-form; the API route parses the same schema again. The server never trusts the client's check.
- **Server error format.** `parseInput(schema, input)` returns only the **first issue's message**, as 400 `{ "error": "<message>" }`; the field path is not sent. So on the server, messages must make sense alone.
- `parseJson` reads only `application/json`; anything else, or malformed JSON, becomes `null` and fails with `Invalid input: expected object, received null`.
- Multipart routes build the object by hand: numbers with `Number(formData.get(...))`, files with `getFormFiles` (which drops empty files). A body that is not form data is 400 `Expected multipart form data.` (`parseFormData`, `lib/api/request.ts`).
- Object schemas are strict unless noted: an unknown key fails with `Unrecognized key: "<key>"`.
- Where a schema sets no message, zod's English default is what the user sees, e.g. `Invalid input: expected string, received undefined`.
- Wire format is `snake_case` everywhere, except `currentPassword` in the account update.

### Who uses what

| Schema | Server | Client form |
| --- | --- | --- |
| `loginSchema` | `POST /api/auth/login` | login form |
| `createUserSchema` | `POST /api/users` | create user dialog |
| `updateUserSchema` | `PATCH /api/users` | edit user dialog |
| `deleteUserSchema` | `DELETE /api/users` | none |
| `createUpdateMeSchema(username)` | `PATCH /api/users/me` | account dialog |
| `updateCenterSchema` | `PATCH /api/centers` | center edit dialog |
| `updateFactorySchema` | `PATCH /api/factories` | none (the form uses `factoryFormSchema`) |
| `factoryFormSchema` | none | settings dialog |
| `createSupportRequestSchema` | `POST /api/support` | support dialog |
| `createManualEntrySchema` | `POST /api/entries/manual` | add manual entry dialog |
| `createManualWeighmentSchema` | `POST /api/weighments/manual` | add manual weighment dialog |
| `postAutomaticEntrySchema`, `idempotencyKeySchema` | `POST /api/entries/automatic` | none (device) |
| `plateCorrectionSchema` | extended with `id` in `lib/api/plate-correction.ts` | correct plate dialog |
| `voidRecordSchema` | `lib/api/void-service.ts` | void dialog (picks `reason`) |
| `createFactorySchema`, `addCentersSchema` | `/api/admin/factories`, `/api/admin/factories/centers` | admin panel |
| `adminPasswordSchema` | none | admin panel password step |
| `apiKeySchema` | `lib/auth/api-key-auth.ts` | none |
| `quoteSchema` and the letter schemas | none (PDFs are made in the browser) | admin panel |
| `letterheadSchema` | none | letterhead form; also validates the saved copy in `stores/use-letterhead-store.ts` |
| Row schemas (entry, weighment) | their keys become the `SELECT` list | parsed by `components/weighment-receipt/pdf/download-receipt.tsx` |
| `userSchema`, `centerSchema`, `factorySchema`, `changeSchema` | types and projections only; never `.parse`d | none |

## 2. Shared helpers: `lib/validation/helpers.ts`

```ts
const STATE_CODES = new Set([
  "AN",
  "AP",
  "AR",
  "AS",
  "BR",
  "CH",
  "CG",
  "DD",
  "DL",
  "DN",
  "GA",
  "GJ",
  "HR",
  "HP",
  "JK",
  "JH",
  "KA",
  "KL",
  "LA",
  "LD",
  "MP",
  "MH",
  "MN",
  "ML",
  "MZ",
  "NL",
  "OD",
  "OR",
  "PB",
  "PY",
  "RJ",
  "SK",
  "TN",
  "TG",
  "TS",
  "TR",
  "UP",
  "UA",
  "UK",
  "WB",
]);

export const apiKeySchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{64}$/, { error: "API key must be 64 lowercase hexadecimal characters." });

export const emailSchema = (max = 254) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .pipe(
      z
        .email({ error: "Enter a valid email address (for example, name@company.com)." })
        .max(max, { error: `Shorten the email address to ${max} characters or fewer.` }),
    );

/** A device upload's Idempotency-Key header: a retried upload resends it and is recorded once. */
export const idempotencyKeySchema = z.uuidv7({ error: "Idempotency-Key header must be a UUIDv7." });

const INDIAN_PLATE_REGEX = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/;

export function normalizeVehicleNumber(val: string): string {
  return val.replace(/[\s-]+/g, "").toUpperCase();
}

export function isValidIndianPlate(plate: string): boolean {
  const normalized = normalizeVehicleNumber(plate);
  const match = normalized.match(INDIAN_PLATE_REGEX);
  if (!match) return false;

  const state = match[1];
  return STATE_CODES.has(state);
}

export const vehicleNumberSchema = z
  .string()
  .overwrite(normalizeVehicleNumber)
  .refine(isValidIndianPlate, {
    error: "Enter a valid Indian plate number (for example, OD02AB1234).",
  });

export const correctPlateSchema = vehicleNumberSchema.refine(
  (v) => v.length >= 8 && v.length <= 11,
  { error: "Vehicle number must be between 8 and 11 characters (for example, OD02AB1234)." },
);

export const CHANGE_REASON_MIN_LENGTH = 5;
export const CHANGE_REASON_MAX_LENGTH = 500;

/** Mandatory reason for voiding a record or correcting a plate; recorded in Changes. */
export const changeReasonSchema = z
  .string({ error: "Reason is required." })
  .trim()
  // Counts characters the way the database CHECK does, not UTF-16 units.
  .superRefine((reason, ctx) => {
    const length = Array.from(reason).length;
    if (length < CHANGE_REASON_MIN_LENGTH) {
      ctx.addIssue({
        code: "custom",
        message: `Reason must be at least ${CHANGE_REASON_MIN_LENGTH} characters.`,
      });
    } else if (length > CHANGE_REASON_MAX_LENGTH) {
      ctx.addIssue({
        code: "custom",
        message: `Reason must be at most ${CHANGE_REASON_MAX_LENGTH} characters.`,
      });
    }
  });

/** A plate correction as submitted by the dialog; the API adds the record id. */
export const plateCorrectionSchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  reason: changeReasonSchema,
});

/** A trimmed display name of 3 to `max` characters, its errors naming the field as `label`. */
export const boundedNameSchema = (label: string, max = 50) =>
  z
    .string()
    .trim()
    .min(3, { error: `${label} must be at least 3 characters.` })
    .max(max, { error: `${label} must not exceed ${max} characters.` });
```

Notes:

- **Vehicle numbers.** Normalising removes all whitespace and hyphens and uppercases. The format is 2 letters, 1-2 digits, 0-3 letters, 1-4 digits, and the first two letters must be one of the 40 listed codes. `.overwrite` keeps the type a string, so the normalised plate is the output. Every input path uses `correctPlateSchema` (8 to 11 characters after normalising); `vehicleNumberSchema` alone has no length rule and no direct caller.
- A malformed plate raises **both** issues (format, then length); the server returns the first.

| Input | Result |
| --- | --- |
| ` mh-12 ab 1028 ` | `MH12AB1028` |
| `XX`, `""` | `Enter a valid Indian plate number (for example, OD02AB1234).` |
| `DL1A123` (7 characters) | `Vehicle number must be between 8 and 11 characters (for example, OD02AB1234).` |
| `null` | `Invalid input: expected string, received null` |

- **Reasons** count Unicode code points, to match Postgres `char_length` in the database check; a missing reason is `Reason is required.`
- **Names** use `boundedNameSchema(label, max = 50)`: trimmed, 3 to `max` UTF-16 units.
- **E-mail** is trimmed and lowercased before checking.
- **Idempotency key** must be UUID version 7; a missing header gives the same message.

PORT: code-point counting mirrors a Postgres `CHECK` using `char_length`.

## 3. Photos: `lib/validation/images.ts`

```ts
export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_IMAGES_PER_READING = 3;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/webp", "image/png"] as const;

const imageFileSchema = z
  .file({ error: "Select a valid image file." })
  .max(MAX_IMAGE_BYTES, { error: "Use a photo that’s 1\u00A0MB or smaller." })
  .mime([...ALLOWED_IMAGE_TYPES], { error: "Use a JPEG, WebP, or PNG photo." });

export const imageFilesSchema = z
  .array(imageFileSchema)
  .max(MAX_IMAGES_PER_READING, {
    error: `Attach up to ${MAX_IMAGES_PER_READING} photos per reading.`,
  });

type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const IMAGE_EXTENSIONS: Record<AllowedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Bytes needed by detectImageType (WebP’s “WEBP” tag ends at offset 12). */
export const IMAGE_SIGNATURE_BYTES = 12;

const JPEG_MAGIC = new Uint8Array([0xff, 0xd8, 0xff]);
const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RIFF_MAGIC = new Uint8Array([0x52, 0x49, 0x46, 0x46]);
const WEBP_MAGIC = new Uint8Array([0x57, 0x45, 0x42, 0x50]);

function matchesAt(bytes: Uint8Array, signature: Uint8Array, offset = 0): boolean {
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

/** Identifies an allowed image type from the file’s leading magic bytes, or null. */
export function detectImageType(bytes: Uint8Array): AllowedImageType | null {
  if (matchesAt(bytes, JPEG_MAGIC)) return "image/jpeg";
  if (matchesAt(bytes, PNG_MAGIC)) return "image/png";
  if (matchesAt(bytes, RIFF_MAGIC) && matchesAt(bytes, WEBP_MAGIC, 8)) return "image/webp";
  return null;
}
```

- At most 3 photos per reading, each at most 1,000,000 bytes, JPEG, WebP or PNG by declared type. The size message contains a non-breaking space between `1` and `MB`.
- The server then reads each file's first 12 bytes with `detectImageType`; if that does not equal the declared type: 400 `Photo content does not match its file type.` (`lib/api/entry-images.ts`). All photos are checked before any upload. The stored extension comes from `IMAGE_EXTENSIONS`.
- The browser compresses first (`lib/compress-image.ts`): centre crop to 16:9, longest side at most 1600 px, JPEG at quality 0.85, 0.75, 0.65, 0.55, 0.45, then scaled by 0.75 and retried until under the limit.

PORT: uses the global `File` class through `z.file()`.

## 4. Weights: `lib/validation/weights.ts`

```ts
export const MAX_WEIGHT = 99_999_999.99;

/** A weight typed into a manual form; `requiredError` is shown when the field is left empty. */
export function manualWeightSchema(requiredError: string) {
  // The database keeps two decimals; more would be rounded after the checks here ran.
  return z
    .number({ error: requiredError })
    .positive({ error: "Weight must be greater than 0." })
    .max(MAX_WEIGHT, { error: "Weight must not exceed 99,999,999.99." })
    .refine((weight) => Number(weight.toFixed(2)) === weight, {
      error: "Weight can have at most 2 decimal places.",
    });
}
```

Kilograms. The maximum matches the database's `DECIMAL(10,2)`.

PORT: `DECIMAL(10,2)` rounding is why more than two decimals are refused here.

## 5. Voiding: `lib/validation/void.ts`

```ts
export const voidRecordSchema = z.strictObject({
  id: z.int32().positive({ error: "Record ID must be a positive integer" }),
  reason: changeReasonSchema,
});
```

## 6. Users: `lib/schemas/users.ts`

```ts
export const USER_ROLES = ["admin", "manager", "operator"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const ADMIN_ROLE = "admin" satisfies UserRole;

export const userRoleEnum = z.enum(USER_ROLES);

export const usernameSchema = boundedNameSchema("Username")
  .toLowerCase()
  .regex(/^[a-z0-9_.-]+$/, {
    error: "Username must contain only lowercase letters, numbers, dots, hyphens, or underscores",
  });

export const nameSchema = boundedNameSchema("Name");

export const passwordSchema = z
  .string()
  .min(6, { error: "Enter at least 6 characters for your password." })
  .max(128, { error: "Shorten your password to 128 characters or fewer." });

const newPasswordSchema = passwordSchema.refine((p) => p.trim().length > 0, {
  error: "Password cannot be only spaces. Include at least one visible character.",
});

const loginPasswordSchema = z
  .string()
  .min(1, { error: "Enter your password." })
  .max(128, { error: "Shorten your password to 128 characters or fewer." });

const optionalPasswordSchema = newPasswordSchema.optional().or(z.literal(""));

const currentPasswordSchema = z
  .string()
  .max(128, { error: "Shorten your current password to 128 characters or fewer." })
  .optional()
  .or(z.literal(""));

export const loginSchema = z.strictObject({
  username: usernameSchema,
  password: loginPasswordSchema,
});
export type LoginInput = z.infer<typeof loginSchema>;

export const userSchema = z.strictObject({
  id: z.int32().positive({ error: "User ID must be a positive integer" }),
  username: usernameSchema,
  name: nameSchema,
  role: userRoleEnum,
  factory_id: z.int32().positive({ error: "Factory ID must be a positive integer" }),
  created_at: z.string(),
  updated_at: z.string(),
});

export type User = z.infer<typeof userSchema>;

/** A user as another record names them, e.g. the creator of a manual entry. */
export type UserReference = Pick<User, "id" | "name" | "username" | "role">;

/** The user a row names through its `{prefix}_id`, `_name`, `_username` and `_role` fields. */
export function userReference<P extends string>(
  row: Record<`${P}_id`, number> &
    Record<`${P}_name` | `${P}_username`, string> &
    Record<`${P}_role`, UserRole>,
  prefix: P,
): UserReference {
  // TypeScript can't index the intersection by a generic key, so each part is read on its own.
  const id: Record<`${P}_id`, number> = row;
  const text: Record<`${P}_name` | `${P}_username`, string> = row;
  const role: Record<`${P}_role`, UserRole> = row;
  return {
    id: id[`${prefix}_id`],
    name: text[`${prefix}_name`],
    username: text[`${prefix}_username`],
    role: role[`${prefix}_role`],
  };
}

// Literal string so Supabase's PostgREST parser infers the selected row shape.
export const USER_SELECT_PROJECTION =
  "id, username, name, role, factory_id, created_at, updated_at";

/** A row of the users table: true `is_linked` means other records reference the account. */
export type UserRow = User & { is_linked: boolean };

export const createUserSchema = z.strictObject({
  name: nameSchema,
  role: userRoleEnum,
  username: usernameSchema,
  password: newPasswordSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.strictObject({
  id: z.int32().positive({ error: "Invalid user ID" }),
  name: nameSchema,
  role: userRoleEnum,
  username: usernameSchema,
  password: optionalPasswordSchema,
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const updateMeSchema = z.strictObject({
  name: nameSchema,
  username: usernameSchema,
  currentPassword: currentPasswordSchema,
  password: optionalPasswordSchema,
});
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

/**
 * Account self-update rules, which depend on the user's current username:
 * - a new password, or a changed username, needs the current password;
 * - a current password on its own (nothing to confirm) is rejected.
 */
export function createUpdateMeSchema(currentUsername: string) {
  return updateMeSchema.superRefine((value, ctx) => {
    const hasNewPassword = Boolean(value.password);
    const hasCurrentInput = Boolean(value.currentPassword);
    const hasCurrentPassword = Boolean(
      value.currentPassword && value.currentPassword.trim().length > 0,
    );
    const usernameChanged = value.username !== currentUsername;

    if ((hasNewPassword || usernameChanged) && !hasCurrentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["currentPassword"],
        message: hasNewPassword
          ? "Enter your current password to set a new one."
          : "Enter your current password to change your username.",
      });
    }

    if (hasCurrentInput && !hasCurrentPassword && !hasNewPassword && !usernameChanged) {
      ctx.addIssue({
        code: "custom",
        path: ["currentPassword"],
        message: "Enter your current password, or clear the field.",
      });
    }

    if (hasCurrentPassword && !hasNewPassword && !usernameChanged) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Enter a new password, or clear the current password.",
      });
    }
  });
}

export const deleteUserSchema = z.strictObject({
  ids: z.array(z.int32().positive()).min(1, { error: "At least one user ID is required" }),
});
```

Field rules at a glance:

| Field | Rule |
| --- | --- |
| `username` | trimmed, 3-50, lowercased, `/^[a-z0-9_.-]+$/` |
| `name` | trimmed, 3-50 |
| new password | 6-128, not only spaces, never trimmed |
| login password | 1-128 (so older or shorter passwords can still sign in) |
| optional password | a new password, `""`, or absent; `""` means "keep the current one" |
| `currentPassword` | up to 128, `""` or absent |
| `role` | `admin`, `manager`, `operator` |

`PATCH /api/users/me` also has its own check after the schema; its messages are in `30-auth-sessions.md`.

`userReference(row, prefix)` turns flattened columns such as `creator_id`, `creator_name`, `creator_username`, `creator_role` into one object.

PORT: the comment on `USER_SELECT_PROJECTION` refers to supabase-js type inference from literal select strings.

## 7. Centers: `lib/schemas/centers.ts`

```ts
export const centerNameSchema = boundedNameSchema("Center name");

const centerIdSchema = z.int32().positive({ error: "Center ID must be a positive integer" });

export const centerSchema = z.strictObject({
  id: centerIdSchema,
  name: centerNameSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

export const updateCenterSchema = z.strictObject({
  id: centerIdSchema,
  name: centerNameSchema,
});

export type Center = z.infer<typeof centerSchema>;
export type UpdateCenterInput = z.infer<typeof updateCenterSchema>;
```

`centerSchema` omits `factory_id` and `api_key_hash`: neither is ever sent to the browser.

## 8. Factory: `lib/schemas/factory.ts`

```ts
const factoryNameSchema = boundedNameSchema("Factory name");

export const factoryEmailSchema = emailSchema(254);

const receiptImagesPerRowSchema = z
  .int({ error: "Enter a whole number." })
  .min(1, { error: "Choose 1 or 2 photos per row." })
  .max(2, { error: "Choose 1 or 2 photos per row." });

export const factorySchema = z.strictObject({
  id: z.int32().positive({ error: "Factory ID must be a positive integer." }),
  name: factoryNameSchema,
  email: factoryEmailSchema.nullable(),
  receipt_images_per_row: receiptImagesPerRowSchema,
  created_at: z.string(),
  updated_at: z.string(),
});

// Literal string so Supabase's PostgREST parser infers the selected row shape.
export const FACTORY_SELECT_PROJECTION =
  "id, name, email, receipt_images_per_row, created_at, updated_at";

export const updateFactorySchema = z
  .strictObject({
    name: factoryNameSchema.optional(),
    email: factoryEmailSchema.optional(),
    receipt_images_per_row: receiptImagesPerRowSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.email !== undefined ||
      data.receipt_images_per_row !== undefined,
    {
      error: "At least one field must be provided to update",
    },
  );

export const factoryFormSchema = factorySchema
  .pick({ name: true, receipt_images_per_row: true })
  .extend({ email: factoryEmailSchema });

export type Factory = z.infer<typeof factorySchema>;
export type FactoryFormInput = z.infer<typeof factoryFormSchema>;

/** A freshly regenerated /api/v1 key, shown once, with the factory as it now stands. */
export interface RegeneratedApiKey {
  api_key: string;
  factory: Factory;
}
```

- `updateFactorySchema` accepts any subset but not `{}`: `At least one field must be provided to update`.
- `email` may be `null` in a stored factory, but can be neither `null` nor `""` in an update, so an e-mail cannot be removed once set.
- The factory e-mail receives notification mails.

## 9. Onboarding panel: `lib/schemas/onboarding.ts`

```ts
export const MAX_CENTERS_PER_FACTORY = 50;

export const adminPasswordSchema = z.strictObject({
  password: z
    .string()
    .min(1, { error: "Enter the admin password." })
    .max(128, { error: "Shorten the password to 128 characters or fewer." }),
});

const centerCountSchema = (minMessage: string, maxMessage: string) =>
  z
    .int({ error: "Enter a whole number of centers." })
    .min(1, { error: minMessage })
    .max(MAX_CENTERS_PER_FACTORY, { error: maxMessage });

/**
 * The name is capped at 37 characters so that "Center 50 of <name>" and "Admin <name>" both
 * fit the 50-character limit on center and user names.
 */
export const createFactorySchema = z.strictObject({
  name: boundedNameSchema("Factory name", 37).regex(/[a-z0-9]/i, {
    error: "Include at least one letter or number in the factory name.",
  }),
  email: z.union([factoryEmailSchema, z.literal("")]).optional(),
  centers: centerCountSchema(
    "A factory needs at least 1 center.",
    `A factory can start with at most ${MAX_CENTERS_PER_FACTORY} centers.`,
  ),
});
export type CreateFactoryInput = z.infer<typeof createFactorySchema>;

export const addCentersSchema = z.strictObject({
  factory_id: z.int32().positive({ error: "Select a factory." }),
  centers: centerCountSchema(
    "Add at least 1 center.",
    `Add at most ${MAX_CENTERS_PER_FACTORY} centers at a time.`,
  ),
});
export type AddCentersInput = z.infer<typeof addCentersSchema>;

export interface CreatedFactory {
  factory: { id: number; name: string };
  /** The factory's own key for /api/v1, shown once. */
  api_key: string;
  admin: { username: string; password: string };
  centers: { name: string; api_key: string }[];
}

/** A factory as the onboarding panel lists it, to pick one to add centers to. */
export interface AdminFactory {
  id: number;
  name: string;
  center_count: number;
}

export interface AddedCenters {
  factory: { id: number; name: string };
  centers: { name: string; api_key: string }[];
}

/** "Acme Sugar" → acme_sugar. */
export function factorySlug(factoryName: string): string {
  return factoryName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** "Acme Sugar" → acme_sugar_admin. The password is random and made by the server. */
export function adminUsername(factoryName: string): string {
  return `${factorySlug(factoryName)}_admin`;
}

/** The database limit on center names (chk_centers_name). */
const MAX_CENTER_NAME_LENGTH = 50;
const CENTER_PREFIX = "Center ";
/** Larger numbers come from hand-renamed centers, not from this panel. */
const CENTER_NUMBER = /^\d{1,6}$/;

/**
 * "Center 3 of Acme". A factory renamed past 37 characters would make that too long for the
 * database, so its centers are "Center 3": names only need to be unique within the factory.
 */
function centerName(factoryName: string, n: number): string {
  const full = `${CENTER_PREFIX}${n} of ${factoryName}`;
  return full.length <= MAX_CENTER_NAME_LENGTH ? full : `${CENTER_PREFIX}${n}`;
}

export function centerNames(factoryName: string, count: number, start = 1): string[] {
  return Array.from({ length: count }, (_, i) => centerName(factoryName, start + i));
}

/**
 * The number after the highest "Center N of <factory>" or "Center N" among a factory's
 * centers, so new names continue the sequence and can't clash with existing ones.
 * The factory name is compared as plain text: it may contain characters such as "(" or "+".
 */
export function nextCenterNumber(factoryName: string, existingNames: string[]): number {
  const suffix = ` of ${factoryName}`;
  let highest = 0;
  for (const name of existingNames) {
    if (!name.startsWith(CENTER_PREFIX)) continue;
    const rest = name.slice(CENTER_PREFIX.length);
    const number = rest.endsWith(suffix) ? rest.slice(0, -suffix.length) : rest;
    if (CENTER_NUMBER.test(number)) highest = Math.max(highest, Number(number));
  }
  return highest + 1;
}
```

- An `email` of `""` or absent is allowed on creation.
- Slug examples: `Acme Sugar` gives `acme_sugar`; `Ñandú 1` gives `and_1`.
- Center numbers continue after the highest existing one, so numbers are never reused while that center exists.

## 10. Dashboard types: `lib/schemas/dashboard.ts`

No zod here, only the response types. `GET /api/dashboard` returns `{ data: DashboardStats }`.

```ts
/** Activity totals for one capture mode over the selected days. Void records are excluded. */
export interface ModeStats {
  inEntries: number;
  outEntries: number;
  /** Weighments where the vehicle arrived heavier (material came in). */
  inbound: number;
  /** Weighments where the vehicle left heavier (material went out). */
  outbound: number;
  /** Net weight in kg carried by the inbound weighments. */
  inboundNet: number;
  /** Net weight in kg carried by the outbound weighments. */
  outboundNet: number;
}

export interface DashboardStats {
  automatic: ModeStats;
  manual: ModeStats;
}
```

## 11. Support: `lib/schemas/support.ts`

```ts
export const SUPPORT_MESSAGE_MAX_LENGTH = 2000;

export const createSupportRequestSchema = z.strictObject({
  message: z
    .string()
    .trim()
    .min(1, { error: "Please describe your issue." })
    .max(SUPPORT_MESSAGE_MAX_LENGTH, {
      error: `Message must not exceed ${SUPPORT_MESSAGE_MAX_LENGTH} characters.`,
    }),
});

export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;
```

## 12. Column lists: `lib/schemas/select-columns.ts`

```ts
/** The SELECT list for a row schema, so the query and the parser can't drift apart. */
export function selectColumns(schema: z.ZodObject): string {
  return Object.keys(schema.shape).join(", ");
}
```

The row schemas' keys, in order, are the `SELECT` list, so a schema and its database view must have the same columns.

PORT: the comma-separated string is passed to PostgREST `.select()`.

## 13. Entries

### 13.1 Rows: `lib/schemas/entries/schemas.ts`

```ts
export const NO_PLATE_DETECTED = "NO_PLATE_DETECTED" as const;

export const ENTRY_TYPES = ["in", "out", "void"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];
export const entryTypeSchema = z.enum(ENTRY_TYPES);

const baseEntryFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  vehicle_number: z.string().min(1),
  weight: z.number().positive().max(MAX_WEIGHT),
  type: entryTypeSchema,
  weighment_id: z.int32().positive().nullable(),
  weighment_type: weighmentTypeSchema.nullable(),
  linked_entry_id: z.int32().positive().nullable(),
  linked_entry_vehicle_number: z.string().nullable(),
  images: z.array(z.string()),
  changes: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticEntrySchema = z.strictObject({
  ...baseEntryFields,
  weighment: automaticWeighmentSchema.nullable(),
});

export type AutomaticEntry = z.infer<typeof automaticEntrySchema>;

export const manualEntrySchema = z.strictObject({
  ...baseEntryFields,
  creator_id: z.int32().positive(),
  creator_name: z.string().min(1),
  creator_username: z.string().min(1),
  creator_role: userRoleEnum,
  weighment: manualWeighmentSchema.nullable(),
});

export type ManualEntry = z.infer<typeof manualEntrySchema>;

export type Entry = AutomaticEntry | ManualEntry;

export function isManualEntry(entry: Entry): entry is ManualEntry {
  return "creator_id" in entry;
}

/** Who typed a manual entry in; null for an automatic one. */
export function entryCreator(entry: Entry): UserReference | null {
  return isManualEntry(entry) ? userReference(entry, "creator") : null;
}
```

- An entry's `type` is `in`, `out` or `void`; `NO_PLATE_DETECTED` is stored as the vehicle number when a device read no plate.
- `weighment` is the full embedded weighment row; `changes` the embedded change list; `images` public photo URLs.

### 13.2 Inputs: `lib/schemas/entries/inputs.ts`

```ts
export const createManualEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema,
  center_id: z.int32().positive({ error: "Select a center." }),
  weight: manualWeightSchema("Enter the weight."),
  images: imageFilesSchema,
});

export type CreateManualEntryInput = z.infer<typeof createManualEntrySchema>;

export const postAutomaticEntrySchema = z.strictObject({
  vehicle_number: correctPlateSchema
    .nullable()
    .optional()
    .transform((value) => value ?? NO_PLATE_DETECTED),
  weight: z.number().positive().max(MAX_WEIGHT),
  images: imageFilesSchema.default([]),
});
```

- Manual: multipart fields `vehicle_number`, `center_id`, `weight`, repeated `images`.
- Device: multipart `vehicle_number` (optional; blank, absent or `null` becomes `NO_PLATE_DETECTED`), `weight`, repeated `images`, plus the `Idempotency-Key` header. A non-blank but invalid plate is refused with 400, not stored as undetected. Device weight messages are zod defaults: `Too small: expected number to be >0`, `Too big: expected number to be <=99999999.99`, `Invalid input: expected number, received NaN`.

### 13.3 Projections: `lib/schemas/entries/projections.ts`

Each constant is `selectColumns(<row schema>)`: `automaticEntrySchema` and `manualEntrySchema`. The results are:

`AUTOMATIC_ENTRY_SELECT_PROJECTION`:

```
id, factory_id, center_id, center_name, vehicle_number, weight, type, weighment_id, weighment_type, linked_entry_id, linked_entry_vehicle_number, images, changes, created_at, updated_at, weighment
```

`MANUAL_ENTRY_SELECT_PROJECTION`:

```
id, factory_id, center_id, center_name, vehicle_number, weight, type, weighment_id, weighment_type, linked_entry_id, linked_entry_vehicle_number, images, changes, created_at, updated_at, creator_id, creator_name, creator_username, creator_role, weighment
```

`lib/schemas/entries/index.ts` re-exports the three files.

## 14. Weighments

### 14.1 Rows: `lib/schemas/weighments/schemas.ts`

```ts
/** A split weighment was broken up by a plate correction on one of its entries; it is kept, not deleted. */
export const WEIGHMENT_TYPES = ["inbound", "outbound", "void", "split"] as const;
export type WeighmentType = (typeof WEIGHMENT_TYPES)[number];
export const weighmentTypeSchema = z.enum(WEIGHMENT_TYPES);

/**
 * Void entries and void or split weighments are retired: they can't be voided, corrected or
 * downloaded again, and the database refuses both actions on them. Takes an entry or weighment
 * type; only weighments can be split.
 */
export function isRetiredRecordType(type: string): boolean {
  return type === "void" || type === "split";
}

const baseWeighmentFields = {
  id: z.int32().positive(),
  factory_id: z.int32().positive(),
  in_entry_id: z.int32().positive(),
  out_entry_id: z.int32().positive(),
  vehicle_number: z.string().min(1),
  gross: z.number().positive().max(MAX_WEIGHT),
  tare: z.number().nonnegative().max(MAX_WEIGHT),
  net: z.number().max(MAX_WEIGHT),
  /** Each entry's own reading; gross and tare alone don't say which came first once void. */
  in_weight: z.number().positive().max(MAX_WEIGHT),
  out_weight: z.number().positive().max(MAX_WEIGHT),
  type: weighmentTypeSchema,
  in_time: z.string(),
  out_time: z.string(),
  in_center_id: z.int32().positive(),
  in_center_name: z.string().min(1),
  out_center_id: z.int32().positive(),
  out_center_name: z.string().min(1),
  in_images: z.array(z.string()),
  out_images: z.array(z.string()),
  changes: z.array(recordChangeSchema),
  created_at: z.string(),
  updated_at: z.string(),
};

export const automaticWeighmentSchema = z.strictObject({
  ...baseWeighmentFields,
  in_entry_created_at: z.string(),
  in_entry_updated_at: z.string(),
  out_entry_created_at: z.string(),
  out_entry_updated_at: z.string(),
});

export type AutomaticWeighment = z.infer<typeof automaticWeighmentSchema>;

export const manualWeighmentSchema = z.strictObject({
  ...baseWeighmentFields,
  in_creator_id: z.int32().positive(),
  in_creator_name: z.string().min(1),
  in_creator_username: z.string().min(1),
  in_creator_role: userRoleEnum,
  out_creator_id: z.int32().positive(),
  out_creator_name: z.string().min(1),
  out_creator_username: z.string().min(1),
  out_creator_role: userRoleEnum,
  in_entry_updated_at: z.string(),
  out_entry_updated_at: z.string(),
});

export type ManualWeighment = z.infer<typeof manualWeighmentSchema>;

export type Weighment = AutomaticWeighment | ManualWeighment;

export function isManualWeighment(weighment: Weighment): weighment is ManualWeighment {
  return "in_creator_id" in weighment;
}
```

- `inbound`: arrived heavier. `outbound`: left heavier. `void`: marked void, or both weights equal. `split`: broken up by a plate correction on one entry.
- Automatic rows carry all four entry timestamps; manual rows carry creators and only the two `*_entry_updated_at` fields.

### 14.2 Inputs: `lib/schemas/weighments/inputs.ts`

```ts
export const createManualWeighmentSchema = z
  .strictObject({
    vehicle_number: correctPlateSchema,
    in_center_id: z.int32().positive({ error: "Select the in center." }),
    out_center_id: z.int32().positive({ error: "Select the out center." }),
    in_weight: manualWeightSchema("Enter the in weight."),
    out_weight: manualWeightSchema("Enter the out weight."),
    in_images: imageFilesSchema,
    out_images: imageFilesSchema,
  })
  .refine((v) => v.in_weight !== v.out_weight, {
    error: "In and out weights must differ.",
    path: ["out_weight"],
  });

export type CreateManualWeighmentInput = z.infer<typeof createManualWeighmentSchema>;
```

The two centers may be the same. Equal weights are refused here because the database would mark such a weighment void.

### 14.3 One side of a weighment: `lib/schemas/weighments/sides.ts`

```ts
/** A weighment's in reading (the vehicle arriving) or out reading (leaving). */
export type Direction = "in" | "out";

/** One of a weighment's two readings, read from its `in_*` or `out_*` columns. */
export function weighmentSide(weighment: Weighment, direction: Direction) {
  return {
    entryId: weighment[`${direction}_entry_id`],
    weight: weighment[`${direction}_weight`],
    time: weighment[`${direction}_time`],
    center: {
      id: weighment[`${direction}_center_id`],
      name: weighment[`${direction}_center_name`],
    },
    images: weighment[`${direction}_images`],
    entryUpdatedAt: weighment[`${direction}_entry_updated_at`],
  };
}

export type WeighmentSide = ReturnType<typeof weighmentSide>;

/** Who typed one of a manual weighment's readings in; null for an automatic weighment. */
export function weighmentCreator(weighment: Weighment, direction: Direction): UserReference | null {
  return isManualWeighment(weighment) ? userReference(weighment, `${direction}_creator`) : null;
}

/** The side of the weighment that holds the other entry of the pair. */
export function partnerDirection(
  weighment: Pick<Weighment, "in_entry_id">,
  entryId: number,
): Direction {
  return weighment.in_entry_id === entryId ? "out" : "in";
}
```

### 14.4 Projections: `lib/schemas/weighments/projections.ts`

Each constant is `selectColumns(<row schema>)`: `automaticWeighmentSchema` and `manualWeighmentSchema`. The results are:

`AUTOMATIC_WEIGHMENT_SELECT_PROJECTION`:

```
id, factory_id, in_entry_id, out_entry_id, vehicle_number, gross, tare, net, in_weight, out_weight, type, in_time, out_time, in_center_id, in_center_name, out_center_id, out_center_name, in_images, out_images, changes, created_at, updated_at, in_entry_created_at, in_entry_updated_at, out_entry_created_at, out_entry_updated_at
```

`MANUAL_WEIGHMENT_SELECT_PROJECTION`:

```
id, factory_id, in_entry_id, out_entry_id, vehicle_number, gross, tare, net, in_weight, out_weight, type, in_time, out_time, in_center_id, in_center_name, out_center_id, out_center_name, in_images, out_images, changes, created_at, updated_at, in_creator_id, in_creator_name, in_creator_username, in_creator_role, out_creator_id, out_creator_name, out_creator_username, out_creator_role, in_entry_updated_at, out_entry_updated_at
```

`lib/schemas/weighments/index.ts` re-exports `schemas`, `projections` and `inputs`, but not `sides`, which is imported directly.

## 15. Changes (audit log)

### 15.1 Embedded change: `lib/schemas/changes/record-change.ts`

```ts
// Kept apart from ./changes.ts, whose change row embeds an entry: the entry and weighment
// schemas embed these changes, so they can't import that file back.

/**
 * split: the entry's partner had its plate corrected, so the weighment they formed was marked
 * split. Split rows carry no plates, only the weighment that was split.
 */
export const CHANGE_ACTIONS = ["void", "plate_correction", "split"] as const;
export type ChangeAction = (typeof CHANGE_ACTIONS)[number];
const changeActionSchema = z.enum(CHANGE_ACTIONS);

/** An entry's type before the change; a void entry can't be changed again. */
export const CHANGE_ENTRY_TYPES = ["in", "out"] as const;
const changeEntryTypeSchema = z.enum(CHANGE_ENTRY_TYPES);

/** One change as embedded in an entry or weighment row (its `changes` column). */
export const recordChangeSchema = z.strictObject({
  id: z.int32().positive(),
  entry_id: z.int32().positive(),
  /** The weighment the entry was in before the change (null when it was unpaired). */
  weighment_id: z.int32().positive().nullable(),
  /** The weighment the entry is in after the change (null when it is unpaired). */
  new_weighment_id: z.int32().positive().nullable(),
  action: changeActionSchema,
  entry_type: changeEntryTypeSchema,
  old_vehicle_number: z.string().nullable(),
  new_vehicle_number: z.string().nullable(),
  reason: z.string().min(1),
  actor_id: z.int32().positive(),
  actor_name: z.string().min(1),
  actor_username: z.string().min(1),
  actor_role: userRoleEnum,
  created_at: z.string(),
});

export type RecordChange = z.infer<typeof recordChangeSchema>;
```

### 15.2 Changes table row: `lib/schemas/changes/changes.ts`

```ts
const weighmentSchema = z.union([automaticWeighmentSchema, manualWeighmentSchema]);

export const changeSchema = recordChangeSchema.extend({
  factory_id: z.int32().positive(),
  center_id: z.int32().positive(),
  center_name: z.string().min(1),
  /** The entry's plate. Voids and splits store no old or new plate, so the table shows this instead. */
  vehicle_number: z.string().min(1),
  /** The changed entry as its entries view returns it, with its current weighment embedded. */
  entry: z.union([automaticEntrySchema, manualEntrySchema]),
  /** The weighment the entry was in before the change, as its weighments view returns it. */
  weighment: weighmentSchema.nullable(),
  /** The weighment the entry is in after the change, as its weighments view returns it. */
  new_weighment: weighmentSchema.nullable(),
});

export type Changes = z.infer<typeof changeSchema>;

export const CHANGE_SELECT_PROJECTION = selectColumns(changeSchema);
```

`CHANGE_SELECT_PROJECTION`:

```
id, entry_id, weighment_id, new_weighment_id, action, entry_type, old_vehicle_number, new_vehicle_number, reason, actor_id, actor_name, actor_username, actor_role, created_at, factory_id, center_id, center_name, vehicle_number, entry, weighment, new_weighment
```

`lib/schemas/changes/index.ts` re-exports both files. The import order matters: entries import weighments, both import `record-change.ts`, and `changes.ts` imports all of them, so `record-change.ts` must not import back.

## 16. Quotes and letters (admin panel, browser only)

### 16.1 Multi-line text: `lib/schemas/multiline.ts`

```ts
/** Free text that wraps in a PDF, with a line limit so that it always fits on one page. */
export const multilineSchema = (label: string, maxLength: number, maxLines: number) =>
  z
    .string()
    .trim()
    .max(maxLength, { error: `${label} must not exceed ${maxLength} characters` })
    .refine((text) => text.split("\n").length <= maxLines, {
      error: `${label} must not exceed ${maxLines} lines`,
    });
```

These two messages have no full stop, unlike most others.

### 16.2 Quote: `lib/schemas/quote.ts`

```ts
export const MAX_QUOTE_ITEMS = 40;
const MAX_QUANTITY = 10_000;
/** One crore: with MAX_QUANTITY, it keeps every amount in paise an exact integer. */
const MAX_UNIT_PRICE = 10_000_000;

const quoteItemSchema = z.strictObject({
  description: z
    .string()
    .trim()
    .min(1, { error: "Enter a description" })
    .max(200, { error: "Description must not exceed 200 characters" }),
  quantity: z
    .number({ error: "Enter a quantity" })
    .positive({ error: "Must be more than 0" })
    .max(MAX_QUANTITY, { error: "At most 10,000" })
    .multipleOf(0.01, { error: "At most 2 decimals" }),
  unit_price: z
    .number({ error: "Enter a price" })
    .min(0, { error: "Can't be negative" })
    .max(MAX_UNIT_PRICE, { error: "At most ₹1 crore" })
    .multipleOf(0.01, { error: "At most 2 decimals" }),
});
export type QuoteItem = z.infer<typeof quoteItemSchema>;

export const quoteSchema = z.strictObject({
  customer_name: z
    .string()
    .trim()
    .min(1, { error: "Enter the customer's name" })
    .max(100, { error: "Customer name must not exceed 100 characters" }),
  customer_details: multilineSchema("Customer details", 300, 5),
  items: z
    .array(quoteItemSchema)
    .min(1, { error: "Add at least 1 line item." })
    .max(MAX_QUOTE_ITEMS, { error: `Keep the quote to ${MAX_QUOTE_ITEMS} line items or fewer.` }),
  gst_rate: z
    .number({ error: "Enter a GST rate" })
    .min(0, { error: "Can't be negative" })
    .max(100, { error: "At most 100%" })
    .multipleOf(0.01, { error: "At most 2 decimals" }),
  valid_days: z
    .int({ error: "Enter a whole number of days" })
    .min(1, { error: "At least 1 day" })
    .max(365, { error: "At most 365 days" }),
  notes: multilineSchema("Notes", 1000, 12),
});
export type Quote = z.infer<typeof quoteSchema>;
```

### 16.3 Letters: `lib/schemas/letters.ts`

```ts
const requiredText = (label: string, maxLength = 100) =>
  z
    .string()
    .trim()
    .min(1, { error: `Enter the ${label}.` })
    .max(maxLength, { error: `Shorten this to ${maxLength} characters or fewer.` });

const optionalText = (maxLength = 100) =>
  z
    .string()
    .trim()
    .max(maxLength, { error: `Shorten this to ${maxLength} characters or fewer.` });

/** A calendar day as "yyyy-MM-dd", which is what a date input holds. */
const daySchema = z.iso
  .date({ error: "Enter a date." })
  // Typing "26" into a date input gives the year 0026.
  .refine((day) => day >= "1950-01-01", { error: "Enter the year in full." });

const today = () => format(new Date(), "yyyy-MM-dd");

/** Whole rupees; `limit` is how the maximum reads in the error. */
const rupees = (
  max: number,
  limit: string,
  { min = 0, minError = "Enter 0 or a positive amount." } = {},
) =>
  z
    .int({ error: "Enter whole rupees." })
    .min(min, { error: minError })
    .max(max, { error: `Enter ${limit} or less.` });

const ctcSchema = rupees(10_00_00_000, "₹10 crore", {
  min: 1,
  minError: "Enter a CTC greater than 0.",
});

const percent = z
  .number({ error: "Enter a percentage." })
  .min(0, { error: "Enter 0 or a positive percentage." })
  .max(100, { error: "Enter 100% or less." });

/** The issuer's details, printed on every letter. */
export const letterheadSchema = z.strictObject({
  company_name: requiredText("company’s registered name"),
  office_address: requiredText("registered office address", 200),
  /** Blank for a business that isn't a registered company. */
  cin: optionalText(21),
  phone: requiredText("phone number", 30),
  email: emailSchema(100),
  website: optionalText(),
  signatory_name: requiredText("signatory’s name"),
  signatory_title: requiredText("signatory’s job title"),
});
export type Letterhead = z.infer<typeof letterheadSchema>;

// z.object (not strictObject): the form holds both regimes’ fields, and z.object strips the
// inactive regime’s keys on parse so a hidden field can’t block submission.
const newRegimeSalarySchema = z.object({
  regime: z.literal("new"),
  ctc: ctcSchema,
  basic_percent: percent.min(1, { error: "Enter at least 1%." }),
});

const oldRegimeSalarySchema = z
  .object({
    regime: z.literal("old"),
    ctc: ctcSchema,
    basic_percent: percent.min(1, { error: "Enter at least 1%." }),
    /** Both are percentages of basic pay. */
    hra_percent: percent,
    leave_travel_percent: percent,
    monthly_rent: rupees(1_00_00_000, "₹1 crore"),
    /** The rented home is in a city where half of basic pay counts, not 40%. */
    is_metro_rent: z.boolean(),
    // The yearly limits of sections 123 (old 80C), 126 (old 80D) and 22.
    savings: rupees(1_50_000, "₹1,50,000"),
    health_insurance: rupees(1_00_000, "₹1,00,000"),
    home_loan_interest: rupees(2_00_000, "₹2,00,000"),
  })
  .refine(
    (salary) =>
      salary.basic_percent * (100 + salary.hra_percent + salary.leave_travel_percent) <= 10_000,
    {
      path: ["basic_percent"],
      error: "Reduce basic pay, HRA, or leave travel so their total stays within 100% of CTC.",
    },
  );

/** The new regime drops the old one's fields, so a hidden one can't block a letter. */
export const salarySchema = z.discriminatedUnion("regime", [
  newRegimeSalarySchema,
  oldRegimeSalarySchema,
]);
export type Salary = z.infer<typeof salarySchema>;

/** The salary fields as the form holds them: all of them, whichever regime is picked. */
export type SalaryFormValues = Omit<z.infer<typeof oldRegimeSalarySchema>, "regime"> & {
  regime: Salary["regime"];
};

// The multi-line limits below are the longest that fit their page with every other field full.

export const offerLetterSchema = z
  .strictObject({
    candidate_name: requiredText("candidate’s name"),
    candidate_address: multilineSchema("Address", 300, 5),
    designation: requiredText("job title"),
    department: optionalText(),
    work_location: requiredText("work location"),
    joining_date: daySchema,
    accept_by: daySchema,
    /** 0 for no probation. */
    probation_months: z
      .int({ error: "Enter whole months." })
      .min(0, { error: "Enter 0 or a positive number of months." })
      .max(24, { error: "Enter 24 months or fewer." }),
    notice_days: z
      .int({ error: "Enter whole days." })
      .min(1, { error: "Enter at least 1 day." })
      .max(180, { error: "Enter 180 days or fewer." }),
    other_terms: multilineSchema("Other terms", 500, 6),
    salary: salarySchema,
  })
  .refine((letter) => letter.accept_by <= letter.joining_date, {
    path: ["accept_by"],
    error: "Pick a date on or before the joining date.",
  })
  .refine((letter) => letter.accept_by >= today(), {
    path: ["accept_by"],
    error: "Pick today or a future date, since the offer lapses after it.",
  });
export type OfferLetter = z.infer<typeof offerLetterSchema>;

const employeeFields = {
  employee_name: requiredText("employee’s name"),
  employee_id: optionalText(50),
  designation: requiredText("job title"),
  department: optionalText(),
};

export const hikeLetterSchema = z
  .strictObject({
    ...employeeFields,
    /** Blank when the job title stays the same. */
    new_designation: optionalText(),
    effective_date: daySchema,
    current_ctc: ctcSchema,
    note: multilineSchema("Note", 400, 5),
    salary: salarySchema,
  })
  .refine((letter) => letter.salary.ctc > letter.current_ctc, {
    path: ["salary", "ctc"],
    error: "Enter a new CTC higher than the current CTC.",
  });
export type HikeLetter = z.infer<typeof hikeLetterSchema>;

export const experienceLetterSchema = z
  .strictObject({
    ...employeeFields,
    joining_date: daySchema,
    last_working_day: daySchema,
    duties: multilineSchema("Duties", 700, 8),
    includes_conduct: z.boolean(),
  })
  .refine((letter) => letter.joining_date <= letter.last_working_day, {
    path: ["last_working_day"],
    error: "Pick a date on or after the joining date.",
  })
  .refine((letter) => letter.last_working_day <= today(), {
    path: ["last_working_day"],
    error: "Pick today or an earlier date, since the letter confirms the job has ended.",
  });
export type ExperienceLetter = z.infer<typeof experienceLetterSchema>;

export const relievingLetterSchema = z
  .strictObject({
    ...employeeFields,
    resignation_date: daySchema,
    last_working_day: daySchema,
    is_handover_complete: z.boolean(),
  })
  .refine((letter) => letter.resignation_date <= letter.last_working_day, {
    path: ["last_working_day"],
    error: "Pick a date on or after the resignation date.",
  })
  .refine((letter) => letter.resignation_date <= today(), {
    path: ["resignation_date"],
    error: "Pick today or an earlier date, since the letter confirms it was accepted.",
  });
export type RelievingLetter = z.infer<typeof relievingLetterSchema>;
```

- Money is whole rupees; numeric separators follow Indian grouping (`10_00_00_000` is ₹10 crore).
- `requiredText` messages follow `Enter the <label>.`, e.g. `Enter the candidate’s name.` (curly apostrophe).
- `today()` is the browser's local date, worked out when validating. Dates compare as strings.
- Saved letterhead: localStorage key `mesto_letterhead`, version 1; if it no longer fits the schema it is dropped and asked for again.

## 17. Form data: `lib/form-data.ts`

```ts
/** Puts a validated form's values into FormData; a list of files repeats its key. */
export function toFormData(values: Record<string, string | number | File[]>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) {
      for (const file of value) formData.append(key, file);
    } else {
      formData.set(key, String(value));
    }
  }
  return formData;
}
```

Used by both manual creation dialogs. An empty file list adds no key, which the server reads as `[]`.

## 18. Schemas defined outside `lib/schemas` and `lib/validation`

| Where | What | Rules and messages |
| --- | --- | --- |
| `app/api/dashboard/route.ts` | `statsQuerySchema` | `from`, `to`: ISO date-times with offset (`Invalid start of range.`, `Invalid end of range.`); `Start of range must be before the end.` if from > to; `Date range cannot exceed 366 days.` A repeated parameter is 400 (`<name> was sent more than once: ...`, as for `/api/v1`); unknown parameters are ignored |
| `lib/api/plate-correction.ts` | `correctPlateBodySchema` | `plateCorrectionSchema` plus `id` int32 > 0: `Record ID must be a positive 32-bit integer.` |
| `components/records/plate/correct-plate-dialog.tsx` | client form | adds `Enter a vehicle number different from the current plate.` |
| `lib/api/factory-api/params.ts` | `/api/v1` query string | strict; see below |
| `lib/api/query/pagination.ts` | `paginationQuerySchema` | `page` int >= 1, else 1; `page_size` 1-100, else 15; bad values fall back silently |
| `lib/api/query/filters.ts` | comma-separated ids | blank or `all` means no filter; no usable id means no rows |
| `lib/api/query/filters.ts` | comma-separated enum values | blank or `all` means no filter; unknown values are dropped; none left means no rows |
| `lib/api/query/date-range.ts` | `from`, `to` on table reads | unparsable values ignored; a date-only `to` covers that whole UTC day (`<date>T23:59:59.999999Z`); impossible dates such as `2026-02-31` are ignored |
| `stores/use-dashboard-range-store.ts` | saved range | nullable ISO dates, `from <= to`; dropped unless picked today. sessionStorage key `mesto_dashboard_range`, version 1, `{ from, to, pickedOn }` |
| `stores/use-mode-store.ts` | saved mode per page | `automatic` or `manual`; each falls back to `automatic`. localStorage key `mesto_entity_mode`, version 1 |
| `stores/data-table/merge-persisted.ts` | saved table settings | sorting, date range, page size, filters, columns, each validated separately |
| `scripts/seed-cli.ts` | seeding options | uses `passwordSchema` for `--admin-password` |
| `scripts/supabase.ts`, `scripts/r2.ts` | script environment | see `32-rate-limits-and-proxy.md` |

`/api/v1` parameters:

| Parameter | Rule | Default | Error |
| --- | --- | --- | --- |
| `sort` | `asc` or `desc` | `desc` | `sort must be asc or desc.` |
| `from`, `to` | ISO date, or date-time with offset | none | `<name> must be an ISO 8601 date or date-time, such as 2026-12-14 or 2026-12-14T05:30:00Z.` |
| `page` | whole number from 1 | 1 | `page must be a whole number from 1.` |
| `page_size` | 1-100 | 50 | `page_size must be a whole number from 1 to 100.` |
| `vehicle_number` | at most 20 characters, at least one letter or digit | none | `vehicle_number must be at most 20 characters.` / `vehicle_number must hold at least one letter or digit.` |
| `type` | comma list of the record's types; repeats removed | none | `type must be a comma-separated list of: <types>.` |
| id filters | comma list, 1-100 ids, `/^[1-9]\d{0,9}$/`, int32 | none | `<name> must be a comma-separated list of up to 100 ids.` |
| anything else | refused | | `Unknown parameter: <names>.` |
| any repeated name | refused | | `<name> was sent more than once: send it once, as a comma-separated list where it takes several values.` |

## Quirks and suspected bugs

- **Missing numbers in multipart forms become 0.** `Number(null)` and `Number("")` are 0, so an absent weight reports `Weight must be greater than 0.` and an absent center `Select a center.` `Enter the weight.` only appears for non-numbers such as `NaN`.
- **Default zod messages can reach users**, e.g. a cleared plate sent as `null` or a missing username.
- **Device weights may have more than two decimals.** `postAutomaticEntrySchema` has no such check, so the database rounds. A weight under 0.005 would round to 0 and fail the database check with a 500.
- **Some real plates are refused**: Bharat-series numbers (`22 BH 1234 AA`), vintage (`VA`) plates, military and diplomatic plates, and anything under 8 characters such as `DL1A123`.
- **`OR` and `OD`, `UA` and `UK`, `TS` and `TG` are all accepted** as separate plates; they are not mapped to each other.
- **The row schema for tare allows 0 for automatic weighments**, while the database requires it to be above 0.
- **`net` has no lower bound** in the row schema.
- **A factory e-mail cannot be cleared**, and the settings form demands one even for a factory created without it, so such an admin cannot change the name or photos per row without adding an e-mail.
- **A whitespace-only `email` fails on creation**: it is trimmed inside the e-mail branch and is not equal to `""` in the other.
- **Factory names are limited to 37 at creation but 50 in settings**; the longer name makes new centers `Center <N>` without the factory name.
- **Slugs drop non-Latin letters**, so different factories can produce the same admin username, and the second creation fails with a 409.
- **`adminPasswordSchema` limits the password to 128 on the client only.** A longer `ADMIN_PANEL_PASSWORD` would pass `env.ts` but could never be typed in.
- **`passwordSchema` alone accepts only-spaces passwords**; the seeding script uses it, so it can create one the app's own forms would refuse. The comment beside `admin_password` in `scripts/seed-cli.ts` also says the password is trimmed, which it is not.
- **Punctuation differs between messages**: some end with a full stop, others do not.
- **`salarySchema` uses non-strict objects on purpose**, so fields of the hidden tax regime are dropped instead of blocking the form.

## Source files

| Path | What it does |
| --- | --- |
| `lib/validation/helpers.ts` | Plates, reasons, names, e-mail, API key, idempotency key |
| `lib/validation/images.ts` | Photo limits and magic-byte detection |
| `lib/validation/void.ts` | Void request |
| `lib/validation/weights.ts` | Manual weight rules |
| `lib/form-data.ts` | Builds `FormData` from form values |
| `lib/schemas/centers.ts` | Center row and update |
| `lib/schemas/changes/index.ts` | Barrel |
| `lib/schemas/changes/changes.ts` | Changes table row and projection |
| `lib/schemas/changes/record-change.ts` | Change embedded in records |
| `lib/schemas/dashboard.ts` | Dashboard response types |
| `lib/schemas/entries/index.ts` | Barrel |
| `lib/schemas/entries/inputs.ts` | Manual and device entry input |
| `lib/schemas/entries/projections.ts` | Entry select lists |
| `lib/schemas/entries/schemas.ts` | Entry rows and helpers |
| `lib/schemas/factory.ts` | Factory row, update and form |
| `lib/schemas/letters.ts` | Letterhead, salary and four letters |
| `lib/schemas/multiline.ts` | Multi-line text with a line limit |
| `lib/schemas/onboarding.ts` | Panel inputs, slugs, center naming |
| `lib/schemas/quote.ts` | Quote |
| `lib/schemas/select-columns.ts` | Select list from a schema |
| `lib/schemas/support.ts` | Support message |
| `lib/schemas/users.ts` | Roles, users, login, account |
| `lib/schemas/weighments/index.ts` | Barrel |
| `lib/schemas/weighments/inputs.ts` | Manual weighment input |
| `lib/schemas/weighments/projections.ts` | Weighment select lists |
| `lib/schemas/weighments/schemas.ts` | Weighment rows and types |
| `lib/schemas/weighments/sides.ts` | In and out sides of a weighment |
