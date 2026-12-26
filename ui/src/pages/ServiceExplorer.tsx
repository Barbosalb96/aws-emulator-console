import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, runOp, type OpResult } from "../api";
import { useInventory } from "../catalog";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { cell } from "../lib/format";
import { firstList, OperationRunner, useOperations, type OperationSummary } from "../OperationRunner";
import { href, navigate } from "../router";
import { curatedForCatalogId } from "../services";

function friendlyOpTitle(op: string): string {
  return op.replace(/^(List|Describe|Get)/, "").replace(/([a-z])([A-Z])/g, "$1 $2").trim() || op;
}

/** Generic Cloudscape console page for services without a dedicated console. */
export function ServiceExplorer({ service, query }: { service: string; query: URLSearchParams }) {
  const svc = useOperations(service);
  const inventory = useInventory();
  const { setBreadcrumbs, openHelp } = useConsole();
  const tab = query.get("tab") ?? "resources";
  const [runFor, setRunFor] = useState<{ op: string; params: Record<string, unknown> } | null>(null);
  const curated = curatedForCatalogId(service);
  const d = svc.data;
  const inv = inventory.data?.services[service];
  const setTab = (t: string) => navigate(["svc", service], { tab: t === "resources" ? undefined : t });

  const defaultOp = useMemo(() => {
    if (!d) return undefined;
    return d.listOps[0] ?? d.operationsDetail.find((o) => o.group === "create")?.name ?? d.operationsDetail[0]?.name;
  }, [d]);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "All services", href: "#/" },
      { text: d?.fullName ?? service, href: href(["svc", service]) },
    ]);
  }, [d?.fullName, service, setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={d ? `${d.category} · Service ID: ${service} · API ${d.apiVersion}` : undefined}
        info={
          <Link
            variant="info"
            onFollow={() =>
              openHelp(
                d?.fullName ?? service,
                <SpaceBetween size="s">
                  <Box variant="p">
                    Generic API Explorer for <strong>{d?.fullName ?? service}</strong> ({d?.operationsDetail.length ?? 0} operations from botocore).
                  </Box>
                  <Box variant="p">
                    Only core services have custom AWS-style consoles. Other services depend on what the local <code>aws-emulator</code> binary implements; scaffolded operations return <code>501 NotImplemented</code>.
                  </Box>
                </SpaceBetween>,
              )
            }
          >
            Info
          </Link>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            {curated && <Button href={href([curated.id])}>Open {curated.label} console</Button>}
            <Button variant="primary" onClick={() => setTab("operations")}>Run API operation</Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween direction="horizontal" size="xs" alignItems="center">
          <span>{d?.fullName ?? service}</span>
          {!curated && <Badge color="grey">API Explorer</Badge>}
        </SpaceBetween>
      </Header>

      {!curated && d && (
        <Alert type="info">
          Este serviço usa o <strong>API Explorer genérico</strong> (baseado no schema botocore). A disponibilidade real de cada operação depende do suporte interno do <code>aws-emulator</code>; operações ainda não implementadas retornam <code>501 NotImplemented</code>.
        </Alert>
      )}

      {svc.error && <Alert type="error">{svc.error}</Alert>}
      {svc.loading && !d && (
        <Box padding="s"><Spinner /> Loading service schema…</Box>
      )}

      {d && (
        <Tabs
          activeTabId={tab}
          onChange={({ detail }) => setTab(detail.activeTabId)}
          tabs={[
            {
              id: "resources",
              label: "Resources",
              content: (
                <Resources
                  service={service}
                  listOps={d.listOps}
                  operations={d.operationsDetail}
                  onAction={(op, params) => {
                    setRunFor({ op, params });
                    setTab("operations");
                  }}
                />
              ),
            },
            {
              id: "operations",
              label: `API operations (${d.operationsDetail.length})`,
              content: (
                <OperationRunner
                  service={service}
                  operations={d.operationsDetail}
                  initialOp={runFor?.op || defaultOp}
                  initialParams={runFor?.params}
                />
              ),
            },
            {
              id: "overview",
              label: "Service info",
              content: (
                <Container header={<Header variant="h2">Service overview</Header>}>
                  <KeyValuePairs
                    columns={3}
                    items={[
                      { label: "Service ID", value: <span className="mono">{service}</span> },
                      { label: "Category", value: d.category },
                      { label: "API version", value: d.apiVersion },
                      { label: "Operations", value: String(d.operationsDetail.length) },
                      { label: "Browse ops", value: String(d.listOps.length) },
                      { label: "Resources in region", value: inv ? String(inv.count) : "0" },
                    ]}
                  />
                </Container>
              ),
            },
          ]}
        />
      )}
    </SpaceBetween>
  );
}

function Resources({ service, listOps, operations, onAction }: {
  service: string;
  listOps: string[];
  operations: OperationSummary[];
  onAction: (op: string, params: Record<string, unknown>) => void;
}) {
  const [notImplOps, setNotImplOps] = useState<string[]>([]);

  useEffect(() => {
    setNotImplOps([]);
  }, [service]);

  const markNotImpl = useCallback((op: string) => {
    setNotImplOps((prev) => (prev.includes(op) ? prev : [...prev, op]));
  }, []);

  if (!listOps.length) {
    return (
      <Container header={<Header variant="h2">Resources</Header>}>
        <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
          <SpaceBetween size="xs">
            <Box variant="strong">No parameterless list operation available</Box>
            <Box variant="p">This service is usually a runtime or data API. Use the API operations tab to invoke it.</Box>
            <Button variant="primary" onClick={() => onAction("", {})}>Open API operations</Button>
          </SpaceBetween>
        </Box>
      </Container>
    );
  }

  const allNotImpl = notImplOps.length > 0 && notImplOps.length === listOps.length;

  return (
    <SpaceBetween size="l">
      {allNotImpl && (
        <Alert type="warning" header="Not implemented in aws-emulator">
          Todas as operações de listagem ({listOps.join(", ")}) deste serviço retornaram <code>501 NotImplemented</code> no emulador atual. Você ainda pode testar outras operações na aba <strong>API operations</strong>.
        </Alert>
      )}
      {listOps.map((op) => (
        <ResourceList
          key={op}
          service={service}
          op={op}
          operations={operations}
          onAction={onAction}
          onNotImplemented={markNotImpl}
        />
      ))}
      {notImplOps.length > 0 && !allNotImpl && (
        <ExpandableSection headerText={`Operations not implemented in emulator (${notImplOps.length})`}>
          <Box color="text-body-secondary" fontSize="body-s">
            Skipped because <code>aws-emulator</code> returned <code>501 NotImplemented</code>:{" "}
            <span className="mono">{notImplOps.join(", ")}</span>
          </Box>
        </ExpandableSection>
      )}
    </SpaceBetween>
  );
}

/** Exported for unit tests. */
export function actionsForRow(row: Record<string, unknown>, listOp: string, operations: OperationSummary[]) {
  const noun = listOp
    .replace(/^(List|Describe|Get)/, "")
    .replace(/Names$/, "")
    .replace(/Ids$/, "")
    .replace(/Arns$/, "")
    .replace(/Urls$/, "")
    .replace(/(ies)$/, "y")
    .replace(/s$/, "");
  const candidates = operations.filter(
    (o) =>
      o.required.length > 0 &&
      o.name !== listOp &&
      noun.length > 0 &&
      o.name.includes(noun) &&
      /^(Describe|Get|Delete|Update)/.test(o.name),
  );
  const out: { op: OperationSummary; params: Record<string, unknown> }[] = [];
  for (const o of candidates) {
    const params: Record<string, unknown> = {};
    for (const req of o.required) {
      const value = valueFor(row, req);
      if (value === undefined) break;
      params[req] = value;
    }
    if (Object.keys(params).length === o.required.length) out.push({ op: o, params });
  }
  return out.slice(0, 4);
}

function valueFor(row: Record<string, unknown>, member: string): unknown {
  if (member in row && typeof row[member] !== "object") return row[member];
  const lower = member.toLowerCase();
  const exact = Object.keys(row).find((k) => k.toLowerCase() === lower);
  if (exact && typeof row[exact] !== "object") return row[exact];
  for (const suffix of ["arn", "name", "id", "url"]) {
    if (lower.endsWith(suffix)) {
      const key = Object.keys(row).find((k) => k.toLowerCase().endsWith(suffix) && typeof row[k] === "string");
      if (key) return row[key];
    }
  }
  if (typeof row.value === "string") return row.value;
  return undefined;
}

function ResourceList({ service, op, operations, onAction, onNotImplemented }: {
  service: string;
  op: string;
  operations: OperationSummary[];
  onAction: (op: string, params: Record<string, unknown>) => void;
  onNotImplemented: (op: string) => void;
}) {
  const { notify } = useConsole();
  const [result, setResult] = useState<OpResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Record<string, unknown>[]>([]);
  const [pageIndex, setPageIndex] = useState(1);
  const pageSize = 20;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSelected([]);
    runOp(service, op, {}, true)
      .then((r) => !cancelled && (setResult(r), setError(null)))
      .catch((e) => {
        if (cancelled) return;
        const msg = e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message;
        setError(msg);
        if (msg.includes("NotImplemented")) onNotImplemented(op);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [service, op, tick, onNotImplemented]);

  const list = useMemo(() => firstList(result?.result), [result]);
  const filteredRows = useMemo(() => {
    if (!list) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return list.rows;
    return list.rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [list, filter]);
  const paged = filteredRows.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);
  const cols = list ? [...new Set(list.rows.slice(0, 50).flatMap((r) => Object.keys(r)))].slice(0, 6) : [];
  const title = friendlyOpTitle(op);
  const singleRow = selected.length === 1 ? selected[0] : undefined;
  const rowActions = singleRow ? actionsForRow(singleRow, op, operations) : [];
  const createOp = operations.find((o) => o.group === "create")?.name;

  // Hide 501 NotImplemented browse operations; parent renders one compact expandable summary.
  if (error && error.includes("NotImplemented")) {
    return null;
  }

  if (error) {
    return (
      <Container header={<Header variant="h2" actions={<Button iconName="refresh" onClick={() => setTick((t) => t + 1)} />}>{title}</Header>}>
        <Alert type="error">{error}</Alert>
      </Container>
    );
  }

  if (!loading && result && !list && !firstListIsEmpty(result.result)) {
    return (
      <Container header={<Header variant="h2" actions={<Button iconName="refresh" onClick={() => setTick((t) => t + 1)} />}>{title}</Header>}>
        <Json value={result.result} maxHeight={320} />
      </Container>
    );
  }

  return (
    <Table
      header={
        <Header
          variant="h2"
          counter={`(${filteredRows.length})`}
          description={`Loaded via ${service}.${op}${result ? ` (${result.durationMs} ms)` : ""}`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" onClick={() => setTick((t) => t + 1)} />
              {rowActions.map(({ op: action, params }) => (
                <Button
                  key={action.name}
                  onClick={async () => {
                    if (action.destructive) {
                      if (!(await confirmDialog({ title: `Run ${action.name}?`, confirmLabel: "Run", danger: true }))) return;
                      await runOp(service, action.name, params);
                      notify({ type: "success", header: `Ran ${action.name}` });
                      setTick((t) => t + 1);
                    } else {
                      onAction(action.name, params);
                    }
                  }}
                >
                  {action.name}
                </Button>
              ))}
              {createOp && (
                <Button variant="primary" onClick={() => onAction(createOp, {})}>
                  {createOp.replace(/([a-z])([A-Z])/g, "$1 $2")}
                </Button>
              )}
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
      selectionType="multi"
      selectedItems={selected}
      onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
      loading={loading && !result}
      items={paged}
      filter={
        <TextFilter
          filteringText={filter}
          filteringPlaceholder={`Find ${title.toLowerCase()}`}
          onChange={({ detail }) => {
            setFilter(detail.filteringText);
            setPageIndex(1);
          }}
          countText={`${filteredRows.length} matches`}
        />
      }
      pagination={
        <Pagination
          currentPageIndex={pageIndex}
          pagesCount={Math.max(1, Math.ceil(filteredRows.length / pageSize))}
          onChange={({ detail }) => setPageIndex(detail.currentPageIndex)}
        />
      }
      columnDefinitions={
        cols.length > 0
          ? cols.map((c) => ({ id: c, header: c, cell: (r: Record<string, unknown>) => cell(r[c]) }))
          : [{ id: "resource", header: "Resource", cell: () => "-" }]
      }
      empty={
        <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
          <SpaceBetween size="xs">
            <Box variant="strong">No {title.toLowerCase()}</Box>
            <Box variant="p" color="inherit">No resources in this region yet.</Box>
            {createOp && <Button onClick={() => onAction(createOp, {})}>{createOp.replace(/([a-z])([A-Z])/g, "$1 $2")}</Button>}
          </SpaceBetween>
        </Box>
      }
    />
  );
}

function firstListIsEmpty(result: unknown): boolean {
  if (!result || typeof result !== "object") return true;
  return Object.values(result as Record<string, unknown>).some((v) => Array.isArray(v) && v.length === 0);
}
