"use client";

/**
 * @file components/projects/columns/actions/action-cell-dialogs.tsx
 * @description Dialogs mounted conditionally for row actions (entry approvals and rejections).
 */

import * as React from "react";
import { EntryApproveDialog, EntryRejectDialog } from "./entry-status-dialogs";

interface ActionCellDialogsProps {
  itemId: string;
  vehicleNumber: string;
  canApproveEntry: boolean;
  canRejectEntry: boolean;
  approving: boolean;
  setApproving: (open: boolean) => void;
  rejecting: boolean;
  setRejecting: (open: boolean) => void;
  statusLoading: boolean;
  confirmApprove: () => Promise<void>;
  confirmReject: () => Promise<void>;
}

export function ActionCellDialogs({
  itemId,
  vehicleNumber,
  canApproveEntry,
  canRejectEntry,
  approving,
  setApproving,
  rejecting,
  setRejecting,
  statusLoading,
  confirmApprove,
  confirmReject,
}: ActionCellDialogsProps) {
  return (
    <>
      {/* Approve Confirmation Dialog */}
      {canApproveEntry && (
        <EntryApproveDialog
          open={approving}
          onOpenChange={setApproving}
          itemId={itemId}
          vehicleNumber={vehicleNumber}
          loading={statusLoading}
          onConfirm={confirmApprove}
        />
      )}

      {/* Reject Confirmation Dialog */}
      {canRejectEntry && (
        <EntryRejectDialog
          open={rejecting}
          onOpenChange={setRejecting}
          itemId={itemId}
          vehicleNumber={vehicleNumber}
          loading={statusLoading}
          onConfirm={confirmReject}
        />
      )}
    </>
  );
}
