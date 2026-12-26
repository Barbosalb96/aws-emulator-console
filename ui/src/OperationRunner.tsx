import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Table from "@cloudscape-design/components/table";
import { useEffect, useMemo, useState } from "react";
import { ApiError, runOp, useApi, type OpResult } from "./api";
import { isDestructive } from "./catalog";
import { Badge, Json, JsonEditor } from "./components";
import { confirmDialog } from "./confirm";
import { useConsole } from "./consoleContext";
import { cell, parseJson, pretty } from "./lib/format";

export interface OperationSummary {
  name: string;
  group: "read" | "create" | "update" | "delete" | "other";
  destructive: boolean;
  required: string[];
  eventStream: boolean;
  deprecated: boolean;
}

interface OperationDetail {
  name: string;
  docs: string;
  required: string[];
  members: { name: string; type: string; required: boolean; enum: string[]; doc: string }[];
  skeleton: Record<string, unknown>;
  fullSkeleton: Record<string, unknown>;
  paginated: boolean;
  eventStream: boolean;
}

const GROUP_LABELS: Record<string, string> = {
  read: "Read",
  create: "Create",
  update: "Update",
  delete: "Delete",
  other: "Other",
};

const GROUP_SHORT: Record<string, { label: string; color: string; bg: string }> = {
  read: { label: "GET", color: "#0972d3", bg: "rgba(9,114,211,0.12)" },
  create: { label: "NEW", color: "#037f0c", bg: "rgba(3,127,12,0.12)" },
  update: { label: "UPD", color: "#8d6605", bg: "rgba(255,153,0,0.15)" },
  delete: { label: "DEL", color: "#d91515", bg: "rgba(217,21,21,0.12)" },
  other: { label: "API", color: "#5f6b7a", bg: "rgba(95,107,122,0.12)" },
};

function toKebab(op: string): string {
  return op.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase();
}

/** Exported for unit tests. */
export function firstList(result: unknown): { key: string; rows: Record<string, unknown>[] } | null {
  if (!result || typeof result !== "object") return null;
  for (const [key, value] of Object.entries(result as Record<string, unknown>)) {
    if (Array.isArray(value) && value.length) {
      const rows = value.map((v) => (v && typeof v === "object" ? (v as Record<string, unknown>) : { value: v }));
      return { key, rows };
    }
  }
  return null;
}

export function ResultView({ result }: { result: OpResult | null }) {
  const list = useMemo(() => firstList(result?.result), [result]);
  if (!result) return null;
  const cols = list ? [...new Set(list.rows.slice(0, 50).flatMap((r) => Object.keys(r)))].slice(0, 8) : [];
  return (
    <SpaceBetween size="m">
      <Box color="text-body-secondary" fontSize="body-s">
        {result.service}.{result.operation} in {result.region} — {result.durationMs} ms
      </Box>
      {list && (
        <Table
          variant="embedded"
          header={<Header variant="h3" counter={`(${list.rows.length})`}>{list.key}</Header>}
          items={list.rows}
          columnDefinitions={cols.map((c) => ({ id: c, header: c, cell: (r: Record<string, unknown>) => cell(r[c]) }))}
        />
      )}
      <Json value={result.result} />
    </SpaceBetween>
  );
}

export function OperationRunner({
  service,
  operations,
  initialOp,
  initialParams,
}: {
  service: string;
  operations: OperationSummary[];
  initialOp?: string;
  initialParams?: Record<string, unknown>;
}) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [selected, setSelected] = useState<string | null>(initialOp ?? operations[0]?.name ?? null);

  useEffect(() => {
    if (initialOp) setSelected(initialOp);
  }, [initialOp]);

  const visible = operations.filter(
    (o) => (group === "all" || o.group === group) && o.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const counts = operations.reduce<Record<string, number>>((acc, o) => ({ ...acc, [o.group]: (acc[o.group] ?? 0) + 1 }), {});

  return (
    <Grid gridDefinition={[{ colspan: { default: 12, l: 4 } }, { colspan: { default: 12, l: 8 } }]}>
      <Container header={<Header variant="h2" counter={`(${visible.length})`}>Operations</Header>}>
        <SpaceBetween size="s">
          <Input type="search" placeholder="Filter operations…" value={search} onChange={({ detail }) => setSearch(detail.value)} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {["all", "read", "create", "update", "delete", "other"].map((g) => (
              <Button key={g} variant={group === g ? "primary" : "normal"} onClick={() => setGroup(g)}>
                {g === "all" ? "All" : GROUP_LABELS[g]} ({g === "all" ? operations.length : counts[g] ?? 0})
              </Button>
            ))}
          </div>
          <div style={{ maxHeight: 520, overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
            {visible.map((o) => {
              const badge = GROUP_SHORT[o.group] ?? GROUP_SHORT.other;
              const isSelected = selected === o.name;
              return (
                <button
                  key={o.name}
                  type="button"
                  onClick={() => setSelected(o.name)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    textAlign: "left",
                    padding: "6px 8px",
                    borderRadius: 6,
                    border: isSelected ? "1px solid #0972d3" : "1px solid transparent",
                    background: isSelected ? "rgba(9,114,211,0.12)" : "transparent",
                    color: "inherit",
                    cursor: "pointer",
                    fontSize: 12.5,
                  }}
                >
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: "1px 5px",
                      borderRadius: 4,
                      minWidth: 34,
                      textAlign: "center",
                      color: badge.color,
                      background: badge.bg,
                      flexShrink: 0,
                    }}
                  >
                    {badge.label}
                  </span>
                  <span className="mono" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {o.name}
                  </span>
                </button>
              );
            })}
            {!visible.length && <Box color="text-body-secondary">No matching operations.</Box>}
          </div>
        </SpaceBetween>
      </Container>

      {selected ? (
        <OperationForm
          key={`${service}.${selected}`}
          service={service}
          op={selected}
          initialParams={selected === initialOp ? initialParams : undefined}
        />
      ) : (
        <Container header={<Header variant="h2">Run an operation</Header>}>
          <Box color="text-body-secondary">
            Pick an operation on the left. Its JSON input is pre-filled from the AWS API model.
          </Box>
        </Container>
      )}
    </Grid>
  );
}

function OperationForm({ service, op, initialParams }: { service: string; op: string; initialParams?: Record<string, unknown> }) {
  const detail = useApi<OperationDetail>(`/services/${encodeURIComponent(service)}/operations/${encodeURIComponent(op)}`);
  const { notify, copyToClipboard } = useConsole();
  const [input, setInput] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [paginate, setPaginate] = useState(false);
  const [result, setResult] = useState<OpResult | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!detail.data) return;
    const base = showAll ? detail.data.fullSkeleton : detail.data.skeleton;
    setInput(pretty({ ...base, ...(initialParams ?? {}) }));
  }, [detail.data, showAll, initialParams]);

  const parsed = parseJson(input ?? "{}");
  const d = detail.data;

  const cliCommand = useMemo(() => {
    const body = parsed.ok ? JSON.stringify(parsed.value ?? {}) : "{}";
    const base = `aws ${service} ${toKebab(op)}`;
    return body === "{}" ? base : `${base} --cli-input-json '${body.replace(/'/g, "'\\''")}'`;
  }, [service, op, parsed]);

  const run = async () => {
    if (!parsed.ok) return;
    if (
      isDestructive(op) &&
      !(await confirmDialog({
        title: `Run ${op}?`,
        message: `Calls ${service}.${op} on the emulator and may remove resources.`,
        details: pretty(parsed.value ?? {}),
        confirmLabel: `Run ${op}`,
        danger: true,
      }))
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await runOp(service, op, (parsed.value ?? {}) as Record<string, unknown>, paginate);
      setResult(r);
      notify({ type: "success", header: `${service}.${op} succeeded (${r.durationMs} ms)` });
    } catch (e) {
      setResult(null);
      if (e instanceof ApiError) {
        setError({ code: e.code, message: e.message });
      } else {
        setError({ code: "Error", message: (e as Error).message });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="copy" onClick={() => copyToClipboard("AWS CLI", cliCommand)}>
                  Copy CLI
                </Button>
                <Button
                  external
                  href={`https://docs.aws.amazon.com/search/doc-search.html?searchQuery=${encodeURIComponent(`${service} ${op}`)}`}
                >
                  AWS docs
                </Button>
              </SpaceBetween>
            }
          >
            <SpaceBetween direction="horizontal" size="xs">
              <span>{op}</span>
              {isDestructive(op) && <Badge value="destructive" />}
            </SpaceBetween>
          </Header>
        }
      >
        {detail.loading && !d && <Spinner />}
        {detail.error && <Alert type="error">{detail.error}</Alert>}
        {d && (
          <SpaceBetween size="m">
            {d.docs && <Box color="text-body-secondary">{d.docs}</Box>}
            {d.eventStream ? (
              <Alert type="warning">This operation uses an event stream, which the console cannot run.</Alert>
            ) : (
              <>
                <JsonEditor
                  value={input ?? ""}
                  onChange={setInput}
                  rows={10}
                  label={`Input JSON${d.required.length ? ` (required: ${d.required.join(", ")})` : ""}`}
                />
                <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                  <Checkbox checked={showAll} onChange={({ detail }) => setShowAll(detail.checked)}>Show all fields</Checkbox>
                  {d.paginated && (
                    <Checkbox checked={paginate} onChange={({ detail }) => setPaginate(detail.checked)}>Fetch all pages</Checkbox>
                  )}
                  <div style={{ marginLeft: "auto" }}>
                    <Button variant="primary" loading={busy} disabled={!parsed.ok} onClick={run}>Run operation</Button>
                  </div>
                </div>
                {d.members.length > 0 && (
                  <ExpandableSection headerText={`Parameters (${d.members.length})`}>
                    <Table
                      variant="embedded"
                      items={d.members}
                      trackBy="name"
                      columnDefinitions={[
                        { id: "name", header: "Name", cell: (m) => <span className="mono">{m.name}{m.required ? " *" : ""}</span> },
                        { id: "type", header: "Type", cell: (m) => (m.enum.length ? `enum (${m.enum.slice(0, 4).join(", ")}${m.enum.length > 4 ? ", …" : ""})` : m.type) },
                        { id: "doc", header: "Description", cell: (m) => m.doc },
                      ]}
                    />
                  </ExpandableSection>
                )}
              </>
            )}
          </SpaceBetween>
        )}
      </Container>
      {error && (
        error.code === "NotImplemented" || error.message.includes("not implemented") ? (
          <Alert type="warning" header={`501 NotImplemented — ${service}.${op}`}>
            Esta operação existe no schema oficial da AWS, mas <strong>ainda não foi implementada pelo <code>aws-emulator</code></strong>. Detalhe: {error.message}
          </Alert>
        ) : (
          <Alert type="error" header={error.code}>{error.message}</Alert>
        )
      )}
      {result && <Container header={<Header variant="h2">Response</Header>}><ResultView result={result} /></Container>}
    </SpaceBetween>
  );
}

export function useOperations(service: string) {
  return useApi<{ operationsDetail: OperationSummary[]; listOps: string[]; fullName: string; icon: string; category: string; apiVersion: string }>(
    `/services/${encodeURIComponent(service)}`,
  );
}
