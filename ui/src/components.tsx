import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import CloudscapeTable from "@cloudscape-design/components/table";
import CloudscapeTabs from "@cloudscape-design/components/tabs";
import Textarea from "@cloudscape-design/components/textarea";
import { ReactNode, useEffect, useState } from "react";
import { ApiError } from "./api";
import { confirmDialog } from "./confirm";
import { useConsole } from "./consoleContext";
import { parseJson, pretty } from "./lib/format";
import { href, useRoute } from "./router";
import { serviceById } from "./services";

export function Page({ title, subtitle, crumbs, actions, children, help }: {
  title: string;
  subtitle?: string;
  icon?: string;
  crumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
  children: ReactNode;
  help?: ReactNode;
}) {
  const route = useRoute();
  const svc = serviceById(route.segments[0]);
  const { openHelp, setBreadcrumbs } = useConsole();

  useEffect(() => {
    const items = crumbs
      ? [{ text: "Console Home", href: "#/" }, ...crumbs.map((c) => ({ text: c.label, href: c.href ?? "#" }))]
      : svc
        ? [{ text: "Console Home", href: "#/" }, { text: svc.label, href: href([svc.id]) }]
        : [{ text: "Console Home", href: "#/" }];
    setBreadcrumbs(items);
  }, [JSON.stringify(crumbs), svc?.id, setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={subtitle}
        info={
          <Link
            variant="info"
            onFollow={() =>
              openHelp(
                title,
                help ?? (
                  <SpaceBetween size="s">
                    <Box variant="p">
                      {subtitle ?? `Manage ${title} resources on your local AWS Emulator.`}
                    </Box>
                    {svc && (
                      <Box variant="p">
                        Need an API action not shown here? Open{" "}
                        <Link href={href(["svc", svc.catalogId], { tab: "operations" })}>All operations</Link>.
                      </Box>
                    )}
                  </SpaceBetween>
                ),
              )
            }
          >
            Info
          </Link>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            {actions}
            {svc && (
              <Button href={href(["svc", svc.catalogId], { tab: "operations" })}>
                All operations
              </Button>
            )}
          </SpaceBetween>
        }
      >
        {title}
      </Header>
      {children}
    </SpaceBetween>
  );
}

export function Card({ title, count, actions, children }: {
  title?: ReactNode;
  count?: number;
  actions?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <Container
      header={
        title || actions ? (
          <Header
            variant="h2"
            counter={typeof count === "number" ? `(${count})` : undefined}
            actions={actions ? <SpaceBetween direction="horizontal" size="xs">{actions}</SpaceBetween> : undefined}
          >
            {title}
          </Header>
        ) : undefined
      }
    >
      {children}
    </Container>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  className?: string;
}

export function Table<T>({ columns, rows, onRowClick, empty = "No items.", rowKey }: {
  columns: Column<T>[];
  rows: T[] | null;
  onRowClick?: (row: T) => void;
  empty?: string;
  rowKey?: (row: T, i: number) => string;
}) {
  if (!rows) return null;
  return (
    <CloudscapeTable
      variant="embedded"
      items={rows}
      trackBy={(item) => {
        const idx = rows.indexOf(item);
        return rowKey ? rowKey(item, idx) : String(idx);
      }}
      onRowClick={onRowClick ? ({ detail }) => onRowClick(detail.item) : undefined}
      columnDefinitions={columns.map((c) => ({
        id: c.key,
        header: c.label,
        cell: (row: T) => c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? ""),
      }))}
      empty={
        <Box textAlign="center" color="inherit" padding={{ vertical: "l" }}>
          <Box variant="p" color="inherit">{empty}</Box>
        </Box>
      }
    />
  );
}

export function Json({ value, maxHeight }: { value: unknown; maxHeight?: number }) {
  return (
    <pre className="aws-code-block" style={maxHeight ? { maxHeight } : undefined}>
      {pretty(value)}
    </pre>
  );
}

export function JsonEditor({ value, onChange, rows = 8, label }: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  label?: string;
}) {
  const parsed = parseJson(value);
  return (
    <FormField
      label={label}
      errorText={!parsed.ok ? `Invalid JSON: ${parsed.error}` : undefined}
    >
      <Textarea
        rows={rows}
        value={value}
        spellcheck={false}
        onChange={({ detail }) => onChange(detail.value)}
        placeholder="{ }"
      />
    </FormField>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <FormField label={label}>{children}</FormField>;
}

export function ErrorBox({ error }: { error: string | null | undefined }) {
  return error ? <Alert type="error">{error}</Alert> : null;
}

export function Loading({ show }: { show: boolean }) {
  return show ? (
    <Box padding="s">
      <Spinner /> Loading…
    </Box>
  ) : null;
}

export function Badge({ value }: { value: string | null | undefined }) {
  const v = (value ?? "").toUpperCase();
  const type = ["ACTIVE", "SUCCEEDED", "ENABLED", "AVAILABLE", "SUCCESS", "200", "HEALTHY"].includes(v)
    ? "success"
    : ["FAILED", "TIMED_OUT", "ABORTED", "DISABLED", "UNHANDLED", "ERROR", "DESTRUCTIVE"].includes(v)
      ? "error"
      : ["RUNNING", "CREATING", "PENDING", "UPDATING", "PROCESSING"].includes(v)
        ? "in-progress"
        : "info";
  return <StatusIndicator type={type}>{value ?? "-"}</StatusIndicator>;
}

export function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (t: string) => void }) {
  return (
    <CloudscapeTabs
      activeTabId={active}
      onChange={({ detail }) => onChange(detail.activeTabId)}
      tabs={tabs.map((t) => ({ id: t, label: t, content: null }))}
    />
  );
}

/** Async button backed by Cloudscape Button with optional confirmation modal & Flashbar errors. */
export function ActionButton({ onClick, children, variant = "primary", confirm, disabled }: {
  onClick: () => Promise<unknown>;
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger";
  confirm?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const { notify } = useConsole();

  const btnVariant = variant === "primary" ? "primary" : "normal";

  return (
    <Button
      variant={btnVariant}
      loading={busy}
      disabled={disabled}
      onClick={async () => {
        if (
          confirm &&
          !(await confirmDialog({
            title: confirm,
            message: variant === "danger" ? "This action cannot be undone." : undefined,
            confirmLabel: typeof children === "string" ? children : "Confirm",
            danger: variant === "danger",
          }))
        ) {
          return;
        }
        setBusy(true);
        try {
          await onClick();
        } catch (ex) {
          notify({
            type: "error",
            header: ex instanceof ApiError ? ex.code : "Operation failed",
            content: ex instanceof ApiError ? ex.message : (ex as Error).message,
          });
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
    </Button>
  );
}

export function Kv({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <KeyValuePairs
      columns={Math.min(Math.max(rows.length, 1), 3)}
      items={rows.map(([label, value]) => ({ label, value: value ?? "-" }))}
    />
  );
}
