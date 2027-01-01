"use client";

import { useId, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Key01Icon, LockPasswordIcon, UserMinus01Icon } from "@hugeicons/core-free-icons";
import { RetryError } from "@/components/data-table/retry-error";
import { Callout } from "@/components/dialogs/callout";
import { ConfirmActionDialog } from "@/components/dialogs/confirm-action-dialog";
import { OneTimeSecretDialog } from "@/components/dialogs/one-time-secret-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { getErrorMessage, isConflict, isNotFound, isReplyLost } from "@/lib/http";
import type { AppIcon } from "@/lib/icons";
import { queryKeys } from "@/lib/query-keys";
import {
  factorySlug,
  type AdminFactory,
  type FactoryAdmin,
  type FactoryAdminInput,
  type IssuedFactoryKey,
  type IssueFactoryKeyInput,
  type NewAdminPassword,
} from "@/lib/schemas/onboarding";
import { useReportUnsaved } from "../shared/unsaved-forms";
import { FactoryCombobox } from "./factory-combobox";
import { useAdminCreate } from "./use-admin-create";
import { useAdminFactories } from "./use-admin-factories";
import { removeAdminFromCache, useFactoryAdmins } from "./use-factory-admins";

/** A change to a factory's access, asked about before it is made. */
interface AccessChange {
  title: string;
  description: string;
  warning: string;
  label: string;
  icon: AppIcon;
  /** Shown when no reply comes back, for a change that can’t be seen afterwards. */
  noReply?: string;
  run: () => Promise<void>;
}

/** A new password or key, for the dialog that shows it once. */
interface NewSecret {
  title: string;
  description: ReactNode;
  noun: string;
  label: string;
  secret: string;
  fileName: string;
}

/** Fills the admin list's box while there is no list to show. */
function ListMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted-foreground">
      {children}
    </div>
  );
}

function AdminList({
  admins,
  onSetPassword,
  onDemote,
}: {
  admins: FactoryAdmin[];
  onSetPassword: (admin: FactoryAdmin) => void;
  onDemote: (admin: FactoryAdmin) => void;
}) {
  if (admins.length === 0) return <ListMessage>This factory has no admins.</ListMessage>;
  return (
    <ul className="divide-y divide-border/80">
      {admins.map((admin) => (
        <li
          key={admin.id}
          className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-col text-xs">
            <span className="truncate font-medium text-foreground">{admin.name}</span>
            <span translate="no" className="truncate font-mono text-muted-foreground">
              @{admin.username}
            </span>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Set a new password for ${admin.name}`}
              onClick={() => onSetPassword(admin)}
              className="h-8 text-xs"
            >
              New Password
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Demote ${admin.name} to operator`}
              disabled={admins.length === 1}
              onClick={() => onDemote(admin)}
              className="h-8 text-xs"
            >
              Demote
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Lets an existing factory's admin back in, or shuts one out: admins can't act on each other in
 * the app. It also replaces a factory key that was never received.
 */
export function FactoryAccessStep({ password }: { password: string }) {
  const factoryFieldId = useId();
  const queryClient = useQueryClient();
  const setAdminPassword = useAdminCreate<FactoryAdminInput, NewAdminPassword>(
    "/factories/admins/password",
    password,
  );
  const demoteAdmin = useAdminCreate<FactoryAdminInput, { id: number }>(
    "/factories/admins/demote",
    password,
  );
  const issueKey = useAdminCreate<IssueFactoryKeyInput, IssuedFactoryKey>(
    "/factories/api-key",
    password,
  );

  const [factoryId, setFactoryId] = useState(0);
  const factories = useAdminFactories(password);
  const factory = factories.data?.find(({ id }) => id === factoryId);
  const admins = useFactoryAdmins(factoryId, password);

  const change = useRetainedDialog<AccessChange>();
  const newSecret = useRetainedDialog<NewSecret>();
  // Closing the tab would lose the secret too.
  useReportUnsaved(newSecret.open);

  const reloadAdmins = () =>
    void queryClient.invalidateQueries({ queryKey: queryKeys.factoryAdmins(factoryId) });

  const askToSetPassword = (admin: FactoryAdmin) =>
    change.show({
      title: "Set New Password?",
      description: `“${admin.name}” (@${admin.username}) gets a random password, which appears only once.`,
      warning: "The current password stops working, and they are signed out everywhere.",
      label: "Set New Password",
      icon: LockPasswordIcon,
      noReply:
        "No reply came back, so the password may already have been changed. Set a new one again to be sure.",
      run: async () => {
        const { data } = await setAdminPassword({
          factory_id: factoryId,
          user_id: admin.id,
        }).catch((err: unknown) => {
          if (isNotFound(err)) reloadAdmins();
          throw err;
        });
        newSecret.show({
          title: "New Admin Password",
          description: (
            <>
              Give it to {admin.name}, who signs in as{" "}
              <span translate="no" className="font-mono">
                {data.username}
              </span>
              .
            </>
          ),
          noun: "password",
          label: data.username,
          secret: data.password,
          fileName: `${data.username}_password.txt`,
        });
      },
    });

  const askToDemote = (admin: FactoryAdmin) =>
    change.show({
      title: "Demote Admin?",
      description: `“${admin.name}” (@${admin.username}) becomes an operator.`,
      warning:
        "They are signed out everywhere, but can sign in again as an operator. To shut them out, have another admin delete the account or change its password.",
      label: "Demote to Operator",
      icon: UserMinus01Icon,
      run: async () => {
        const { message } = await demoteAdmin({
          factory_id: factoryId,
          user_id: admin.id,
        }).catch((err: unknown) => {
          // The demotion may have been made and only its reply lost, or the list was out of date.
          if (isReplyLost(err) || isNotFound(err) || isConflict(err)) reloadAdmins();
          throw err;
        });
        removeAdminFromCache(queryClient, factoryId, admin.id);
        toast.add({ type: "success", title: "Admin Demoted", description: message });
      },
    });

  const askToIssueKey = ({ id, name }: AdminFactory) =>
    change.show({
      title: "Issue New API Key?",
      description: `A new key for “${name}” replaces the current one, and appears only once.`,
      warning:
        "The current key stops working right away. The factory’s systems can’t read its records until they have the new key.",
      label: "Issue New Key",
      icon: Key01Icon,
      noReply:
        "No reply came back, so the key may already have been replaced. Issue a new one again to be sure.",
      run: async () => {
        const { data } = await issueKey({ factory_id: id });
        newSecret.show({
          title: "New API Key",
          description: (
            <>
              For systems reading {name}’s records from <code translate="no">/api/v1</code>.
            </>
          ),
          noun: "API key",
          label: "x-api-key",
          secret: data.api_key,
          fileName: `${factorySlug(name)}_api_key.txt`,
        });
      },
    });

  return (
    <div className="flex w-full flex-col gap-4 rounded-xl border border-border/80 bg-card p-4">
      <Field className="gap-1.5">
        <FieldLabel htmlFor={factoryFieldId}>Factory</FieldLabel>
        <FactoryCombobox
          id={factoryFieldId}
          value={factoryId}
          onChange={setFactoryId}
          password={password}
        />
      </Field>

      <section className="flex flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-heading text-xs font-semibold tracking-tight text-foreground">
            Admins
          </h2>
          <p className="text-xs text-muted-foreground">
            A factory keeps at least one, so its last admin can’t be demoted.
          </p>
        </div>
        {/* A fixed height, so nothing below moves as the list arrives. */}
        <div
          aria-busy={admins.isFetching}
          className="h-44 overflow-y-auto overscroll-contain rounded-lg border border-border/80"
        >
          {factoryId === 0 ? (
            <ListMessage>Select a factory to see its admins.</ListMessage>
          ) : admins.data ? (
            <AdminList
              admins={admins.data}
              onSetPassword={askToSetPassword}
              onDemote={askToDemote}
            />
          ) : admins.isError ? (
            <RetryError
              message={getErrorMessage(admins.error, "Couldn’t load this factory’s admins.")}
              onRetry={() => void admins.refetch()}
              isRetrying={admins.isFetching}
              className="h-full p-3"
            />
          ) : (
            <ListMessage>
              <Spinner className="size-5 text-primary" aria-label="Loading admins…" />
            </ListMessage>
          )}
        </div>
      </section>

      <section className="flex items-center justify-between gap-3 border-t border-border/80 pt-3.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-heading text-xs font-semibold tracking-tight text-foreground">
            Factory API Key
          </h2>
          <p className="text-xs text-pretty text-muted-foreground">
            Replaces a key that was lost or never arrived.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!factory}
          onClick={() => factory && askToIssueKey(factory)}
          className="h-8 shrink-0 text-xs"
        >
          Issue New Key
        </Button>
      </section>

      {change.value ? (
        <ConfirmActionDialog
          open={change.open}
          onOpenChange={change.setOpen}
          title={change.value.title}
          description={change.value.description}
          icon={change.value.icon}
          confirmLabel={change.value.label}
          errorNoReply={change.value.noReply}
          onConfirm={change.value.run}
        >
          <Callout tone="warning">{change.value.warning}</Callout>
        </ConfirmActionDialog>
      ) : null}

      {newSecret.value ? (
        <OneTimeSecretDialog
          open={newSecret.open}
          onOpenChange={newSecret.setOpen}
          {...newSecret.value}
        />
      ) : null}
    </div>
  );
}
