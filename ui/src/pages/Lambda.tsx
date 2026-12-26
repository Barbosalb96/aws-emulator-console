import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, useApi } from "../api";
import { Badge, Json, JsonEditor } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { formatDate, parseJson } from "../lib/format";
import { href, navigate } from "../router";

interface Fn { FunctionName: string; Runtime: string; Handler: string; MemorySize: number; Timeout: number; LastModified: string }
interface Role { RoleName: string; Arn: string }
interface InvokeResult { statusCode: number; functionError: string | null; executedVersion: string; payload: unknown; log: string | null }

const STARTER_PY = `import json

def handler(event, context):
    return {
        "statusCode": 200,
        "body": {"ok": True, "received": event}
    }
`;

const STARTER_JS = `exports.handler = async (event) => {
  return {
    statusCode: 200,
    body: { ok: true, received: event },
  };
};
`;

export function Lambda({ segments }: { segments: string[] }) {
  return segments[0] ? <FunctionDetail name={segments[0]} /> : <FunctionList />;
}

function FunctionList() {
  const fns = useApi<Fn[]>("/lambda/functions");
  const roles = useApi<Role[]>("/iam/roles");
  const { notify, setBreadcrumbs } = useConsole();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Fn[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [runtime, setRuntime] = useState("python3.12");
  const [handler, setHandler] = useState("index.handler");
  const [role, setRole] = useState("");
  const [timeout, setTimeoutVal] = useState("15");
  const [memory, setMemory] = useState("128");
  const [code, setCode] = useState(STARTER_PY);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS Lambda", href: href(["lambda"]) },
      { text: "Functions", href: href(["lambda"]) },
    ]);
  }, [setBreadcrumbs]);

  useEffect(() => {
    if (!role && roles.data?.length) {
      setRole(roles.data[0].Arn);
    }
  }, [roles.data, role]);

  const filtered = useMemo(
    () => (fns.data ?? []).filter((f) => f.FunctionName.toLowerCase().includes(filter.trim().toLowerCase())),
    [fns.data, filter],
  );
  const single = selected.length === 1 ? selected[0] : null;

  const createFunction = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const effectiveRole = role || "arn:aws:iam::000000000000:role/backend-app-role";
      await api.post("/lambda/functions", {
        name: name.trim(),
        runtime,
        handler: handler.trim() || "index.handler",
        role: effectiveRole,
        timeout: Number(timeout) || 15,
        memory: Number(memory) || 128,
        code,
        environment: {},
      });
      notify({ type: "success", header: `Function "${name.trim()}" created` });
      setShowCreate(false);
      setName("");
      fns.reload();
    } catch (e) {
      notify({ type: "error", header: "Failed to create function", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} function(s)?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const f of selected) {
        await api.del(`/lambda/functions/${encodeURIComponent(f.FunctionName)}`);
      }
      notify({ type: "success", header: `Deleted ${selected.length} function(s)` });
      setSelected([]);
      fns.reload();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      {fns.error && <Alert type="error">{fns.error}</Alert>}
      <Alert type="info">
        Function code runs in the emulator's embedded interpreter (Python / Node.js) with automatic server-side ZIP packaging.
      </Alert>
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={fns.reload} />
                <Button disabled={!single} onClick={() => single && navigate(["lambda", single.FunctionName])}>Open</Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create function</Button>
              </SpaceBetween>
            }
          >
            Functions
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="FunctionName"
        loading={fns.loading && !fns.data}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find functions by name"
            onChange={({ detail }) => setFilter(detail.filteringText)}
            countText={`${filtered.length} matches`}
          />
        }
        columnDefinitions={[
          { id: "name", header: "Function name", cell: (f) => <Link href={href(["lambda", f.FunctionName])}>{f.FunctionName}</Link> },
          { id: "runtime", header: "Runtime", cell: (f) => f.Runtime },
          { id: "handler", header: "Handler", cell: (f) => f.Handler },
          { id: "mem", header: "Memory (MB)", cell: (f) => f.MemorySize },
          { id: "timeout", header: "Timeout (s)", cell: (f) => f.Timeout },
          { id: "modified", header: "Last modified", cell: (f) => formatDate(f.LastModified) },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No Lambda functions</Box>
              <Button onClick={() => setShowCreate(true)}>Create function</Button>
            </SpaceBetween>
          </Box>
        }
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        size="large"
        header="Create function"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!name.trim() || !code.trim()} onClick={createFunction}>
                Create function
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <ColumnLayout columns={2}>
            <FormField label="Function name">
              <Input value={name} onChange={({ detail }) => setName(detail.value)} placeholder="processar-pedido" />
            </FormField>
            <FormField label="Runtime">
              <Select
                selectedOption={{ value: runtime, label: runtime }}
                onChange={({ detail }) => {
                  const next = detail.selectedOption.value ?? "python3.12";
                  setRuntime(next);
                  setCode(next.startsWith("nodejs") ? STARTER_JS : STARTER_PY);
                }}
                options={[
                  { value: "python3.12", label: "Python 3.12" },
                  { value: "nodejs20.x", label: "Node.js 20.x" },
                ]}
              />
            </FormField>
            <FormField label="Handler">
              <Input value={handler} onChange={({ detail }) => setHandler(detail.value)} />
            </FormField>
            <FormField label="Execution role">
              <Select
                selectedOption={role ? { value: role, label: role.split("/").pop() ?? role } : null}
                onChange={({ detail }) => setRole(detail.selectedOption.value ?? "")}
                placeholder="Choose an IAM role"
                options={(roles.data ?? []).map((r) => ({ value: r.Arn, label: r.RoleName }))}
              />
            </FormField>
            <FormField label="Memory (MB)">
              <Input type="number" value={memory} onChange={({ detail }) => setMemory(detail.value)} />
            </FormField>
            <FormField label="Timeout (seconds)">
              <Input type="number" value={timeout} onChange={({ detail }) => setTimeoutVal(detail.value)} />
            </FormField>
          </ColumnLayout>
          <FormField label={`Inline code (${runtime.startsWith("nodejs") ? "index.js" : "index.py"})`}>
            <Textarea rows={10} value={code} onChange={({ detail }) => setCode(detail.value)} spellcheck={false} />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function FunctionDetail({ name }: { name: string }) {
  const fn = useApi<Record<string, any>>(`/lambda/functions/${encodeURIComponent(name)}`);
  const { notify, setBreadcrumbs } = useConsole();
  const [tab, setTab] = useState("test");
  const [payload, setPayload] = useState('{\n  "key": "value"\n}');
  const [qualifier, setQualifier] = useState("");
  const [result, setResult] = useState<InvokeResult | null>(null);
  const [invoking, setInvoking] = useState(false);
  const [newCode, setNewCode] = useState(STARTER_PY);
  const [deploying, setDeploying] = useState(false);
  const cfg = fn.data?.Configuration ?? {};
  const parsed = parseJson(payload);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS Lambda", href: href(["lambda"]) },
      { text: "Functions", href: href(["lambda"]) },
      { text: name, href: href(["lambda", name]) },
    ]);
  }, [name, setBreadcrumbs]);

  useEffect(() => {
    if (String(cfg.Runtime ?? "").startsWith("nodejs")) setNewCode(STARTER_JS);
  }, [cfg.Runtime]);

  const invoke = async () => {
    if (!parsed.ok) return;
    setInvoking(true);
    try {
      const r = await api.post<InvokeResult>(`/lambda/functions/${encodeURIComponent(name)}/invoke`, {
        payload: parsed.value,
        qualifier: qualifier || null,
      });
      setResult(r);
      notify({ type: r.functionError ? "warning" : "success", header: `Invoked ${name} (${r.statusCode})` });
    } catch (e) {
      notify({ type: "error", header: "Invoke failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setInvoking(false);
    }
  };

  const deployCode = async () => {
    setDeploying(true);
    try {
      await api.put(`/lambda/functions/${encodeURIComponent(name)}/code`, { code: newCode });
      notify({ type: "success", header: `Code updated for "${name}"` });
      fn.reload();
    } catch (e) {
      notify({ type: "error", header: "Deploy failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setDeploying(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <Button
            onClick={async () => {
              if (!(await confirmDialog({ title: `Delete function "${name}"?`, confirmLabel: "Delete", danger: true }))) return;
              await api.del(`/lambda/functions/${encodeURIComponent(name)}`);
              notify({ type: "success", header: `Function "${name}" deleted` });
              navigate(["lambda"]);
            }}
          >
            Delete
          </Button>
        }
      >
        {name}
      </Header>

      {fn.error && <Alert type="error">{fn.error}</Alert>}

      {fn.data && (
        <Container header={<Header variant="h2">Function overview</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: "Runtime", value: cfg.Runtime },
              { label: "Handler", value: cfg.Handler },
              { label: "State", value: <Badge value={cfg.State} /> },
              { label: "Memory / timeout", value: `${cfg.MemorySize} MB / ${cfg.Timeout}s` },
              { label: "Role", value: <span className="mono">{cfg.Role}</span> },
              { label: "ARN", value: <span className="mono">{cfg.FunctionArn}</span> },
            ]}
          />
        </Container>
      )}

      <Tabs
        activeTabId={tab}
        onChange={({ detail }) => setTab(detail.activeTabId)}
        tabs={[
          {
            id: "test",
            label: "Test",
            content: (
              <Grid gridDefinition={[{ colspan: { default: 12, l: 6 } }, { colspan: { default: 12, l: 6 } }]}>
                <Container header={<Header variant="h2">Event payload</Header>}>
                  <SpaceBetween size="m">
                    <JsonEditor value={payload} onChange={setPayload} rows={12} />
                    <FormField label="Qualifier (version/alias, optional)">
                      <Input value={qualifier} onChange={({ detail }) => setQualifier(detail.value)} placeholder="$LATEST" />
                    </FormField>
                    <Button variant="primary" loading={invoking} disabled={!parsed.ok} onClick={invoke}>
                      Test (Invoke)
                    </Button>
                  </SpaceBetween>
                </Container>
                <Container
                  header={
                    <Header
                      variant="h2"
                      actions={result ? <Badge value={result.functionError ?? String(result.statusCode)} /> : undefined}
                    >
                      Execution result
                    </Header>
                  }
                >
                  {result ? (
                    <SpaceBetween size="m">
                      <Json value={result.payload} />
                      {result.log && (
                        <FormField label="Log output">
                          <Json value={result.log} />
                        </FormField>
                      )}
                    </SpaceBetween>
                  ) : (
                    <Box color="text-body-secondary">Invoke the function to see its response.</Box>
                  )}
                </Container>
              </Grid>
            ),
          },
          {
            id: "code",
            label: "Code",
            content: (
              <Container
                header={
                  <Header
                    variant="h2"
                    actions={<Button variant="primary" loading={deploying} onClick={deployCode}>Deploy</Button>}
                  >
                    Update inline code
                  </Header>
                }
              >
                <Textarea rows={14} value={newCode} onChange={({ detail }) => setNewCode(detail.value)} spellcheck={false} />
              </Container>
            ),
          },
          { id: "config", label: "Configuration", content: <Container header={<Header variant="h2">Configuration</Header>}><Json value={cfg} /></Container> },
          { id: "perms", label: "Permissions", content: <Container header={<Header variant="h2">Resource-based policy</Header>}>{fn.data?.Policy ? <Json value={fn.data.Policy} /> : <Box color="text-body-secondary">No resource policy.</Box>}</Container> },
          {
            id: "versions",
            label: "Versions",
            content: (
              <Grid gridDefinition={[{ colspan: 6 }, { colspan: 6 }]}>
                <Container header={<Header variant="h2">Versions</Header>}><Json value={fn.data?.Versions} /></Container>
                <Container header={<Header variant="h2">Aliases</Header>}><Json value={fn.data?.Aliases} /></Container>
              </Grid>
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}
