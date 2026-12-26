import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { ReactNode, useSyncExternalStore } from "react";

/** Promise-based confirmation modal backed by Cloudscape Modal. */
export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  details?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

let pending: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...options, resolve };
    emit();
  });
}

function settle(ok: boolean): void {
  const current = pending;
  pending = null;
  emit();
  current?.resolve(ok);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ConfirmHost() {
  const dialog = useSyncExternalStore(subscribe, () => pending, () => null);
  if (!dialog) return null;

  return (
    <Modal
      visible={true}
      onDismiss={() => settle(false)}
      header={dialog.title}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={() => settle(false)}>
              {dialog.cancelLabel ?? "Cancel"}
            </Button>
            <Button variant="primary" onClick={() => settle(true)}>
              {dialog.confirmLabel ?? "Confirm"}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        {dialog.message && <Box variant="p">{dialog.message}</Box>}
        {dialog.details && <pre className="aws-code-block" style={{ maxHeight: 240 }}>{dialog.details}</pre>}
      </SpaceBetween>
    </Modal>
  );
}
