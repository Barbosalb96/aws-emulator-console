import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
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
import { useEffect, useState } from "react";
import { api, ApiError, q, runOp, useApi } from "../api";
import { Badge, Json, JsonEditor } from "../components";
import { useConsole } from "../consoleContext";
import { arnName, formatDate, parseJson } from "../lib/format";
import { href, navigate } from "../router";

interface Machine { stateMachineArn: string; name: string; type: string; creationDate: string }
interface Execution { executionArn: string; name: string; status: string; startDate: string; stopDate?: string }
interface HistoryEvent { id: number; type: string; timestamp: string; [k: string]: unknown }

export function StepFunctions({ segments, query }: { segments: string[]; query: URLSearchParams }) {
  if (segments[0] === "execution" && query.get("arn")) return <ExecutionDetail arn={query.get("arn")!} />;
  if (segments[0] === "machine" && query.get("arn")) return <MachineDetail arn={query.get("arn")!} />;
  return <MachineList />;
}

function MachineList() {
  const machines = useApi<Machine[]>("/stepfunctions/machines");
  const roles = useApi<{ RoleName: string; Arn: string }[]>("/iam/roles");
  const { notify, setBreadcrumbs } = useConsole();
  const [showCreate, setShowCreate] = useState(false);
  const [smName, setSmName] = useState("");
  const [smType, setSmType] = useState<"STANDARD" | "EXPRESS">("STANDARD");
  const [smRole, setSmRole] = useState("");
  const [smDef, setSmDef] = useState(
    JSON.stringify(
      {
        Comment: "Workflow de exemplo",
        StartAt: "Hello",
        States: {
          Hello: { Type: "Pass", Result: "Olá do Step Functions!", End: true },
        },
      },
      null,
      2,
    ),
  );

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS Step Functions", href: href(["stepfunctions"]) },
      { text: "State machines", href: href(["stepfunctions"]) },
    ]);
  }, [setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      {machines.error && <Alert type="error">{machines.error}</Alert>}
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${machines.data?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={machines.reload} />
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create state machine</Button>
              </SpaceBetween>
            }
          >
            State machines
          </Header>
        }
        loading={machines.loading && !machines.data}
        items={machines.data ?? []}
        trackBy="stateMachineArn"
        columnDefinitions={[
          { id: "name", header: "Name", cell: (m) => <Link href={href(["stepfunctions", "machine"], { arn: m.stateMachineArn })}>{m.name}</Link> },
          { id: "type", header: "Type", cell: (m) => <Badge value={m.type} /> },
          { id: "created", header: "Creation date", cell: (m) => formatDate(m.creationDate) },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No Step Functions state machines yet.</Box>}
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        size="large"
        header="Create state machine"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!smName.trim()}
                onClick={async () => {
                  try {
                    const roleArn = smRole || roles.data?.[0]?.Arn || "arn:aws:iam::000000000000:role/backend-app-role";
                    await runOp("stepfunctions", "CreateStateMachine", {
                      name: smName.trim(),
                      type: smType,
                      roleArn,
                      definition: smDef,
                    });
                    notify({ type: "success", header: `State machine "${smName.trim()}" created` });
                    setSmName("");
                    setShowCreate(false);
                    machines.reload();
                  } catch (e) {
                    notify({ type: "error", header: "Failed", content: e instanceof ApiError ? e.message : (e as Error).message });
                  }
                }}
              >
                Create
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Name">
            <Input value={smName} onChange={({ detail }) => setSmName(detail.value)} placeholder="meu-workflow" />
          </FormField>
          <FormField label="Type">
            <Select
              selectedOption={{ value: smType, label: smType }}
              onChange={({ detail }) => setSmType((detail.selectedOption.value as "STANDARD" | "EXPRESS") ?? "STANDARD")}
              options={[
                { value: "STANDARD", label: "STANDARD" },
                { value: "EXPRESS", label: "EXPRESS" },
              ]}
            />
          </FormField>
          <FormField label="IAM Role">
            <Select
              selectedOption={smRole ? { value: smRole, label: arnName(smRole) } : roles.data?.[0] ? { value: roles.data[0].Arn, label: roles.data[0].RoleName } : null}
              onChange={({ detail }) => setSmRole(detail.selectedOption.value ?? "")}
              options={(roles.data ?? []).map((r) => ({ value: r.Arn, label: r.RoleName }))}
            />
          </FormField>
          <JsonEditor value={smDef} onChange={setSmDef} label="ASL Definition (JSON)" rows={10} />
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function MachineDetail({ arn }: { arn: string }) {
  const d = useApi<{ machine: Record<string, any>; executions: Execution[] }>(`/stepfunctions/machine${q({ arn })}`);
  const { notify, setBreadcrumbs } = useConsole();
  const [tab, setTab] = useState("executions");
  const [input, setInput] = useState('{\n  "key": "value"\n}');
  const [starting, setStarting] = useState(false);
  const [syncResult, setSyncResult] = useState<unknown>(null);
  const parsed = parseJson(input);
  const def = d.data?.machine.definition as { StartAt?: string; States?: Record<string, any> } | undefined;
  const states = Object.entries(def?.States ?? {}).map(([name, s]) => ({
    name,
    type: s.Type,
    next: s.End ? "(end)" : s.Next ?? (s.Choices ? s.Choices.map((c: any) => c.Next).concat(s.Default ?? []).join(", ") : ""),
    resource: s.Resource ?? "",
  }));

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS Step Functions", href: href(["stepfunctions"]) },
      { text: arnName(arn), href: href(["stepfunctions", "machine"], { arn }) },
    ]);
  }, [arn, setBreadcrumbs]);

  const start = async () => {
    if (!parsed.ok) return;
    setStarting(true);
    try {
      const r = await api.post<{ executionArn: string; sync?: unknown }>("/stepfunctions/machine/start", { arn, input: parsed.value });
      if (r.sync) {
        setSyncResult(r.sync);
        d.reload();
      } else {
        navigate(["stepfunctions", "execution"], { arn: r.executionArn });
      }
      notify({ type: "success", header: "Execution started" });
    } catch (e) {
      notify({ type: "error", header: "Failed to start execution", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setStarting(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header variant="h1">{arnName(arn)}</Header>
      {d.error && <Alert type="error">{d.error}</Alert>}
      <Grid gridDefinition={[{ colspan: 6 }, { colspan: 6 }]}>
        <Container header={<Header variant="h2">Start execution</Header>}>
          <SpaceBetween size="m">
            <JsonEditor value={input} onChange={setInput} rows={8} label="Input (JSON)" />
            <Button variant="primary" loading={starting} disabled={!parsed.ok} onClick={start}>Start execution</Button>
          </SpaceBetween>
        </Container>
        <Container header={<Header variant="h2">Details</Header>}>
          <SpaceBetween size="m">
            <KeyValuePairs
              columns={2}
              items={[
                { label: "Type", value: <Badge value={d.data?.machine.type} /> },
                { label: "Status", value: <Badge value={d.data?.machine.status} /> },
                { label: "Start state", value: def?.StartAt },
                { label: "Role", value: <span className="mono">{d.data?.machine.roleArn}</span> },
              ]}
            />
            {syncResult !== null && <Json value={syncResult} />}
          </SpaceBetween>
        </Container>
      </Grid>
      <Tabs
        activeTabId={tab}
        onChange={({ detail }) => setTab(detail.activeTabId)}
        tabs={[
          {
            id: "executions",
            label: "Executions",
            content: (
              <Table
                header={<Header variant="h2" counter={`(${d.data?.executions.length ?? 0})`} actions={<Button iconName="refresh" onClick={d.reload} />}>Executions</Header>}
                items={d.data?.executions ?? []}
                trackBy="executionArn"
                columnDefinitions={[
                  { id: "name", header: "Name", cell: (e) => <Link href={href(["stepfunctions", "execution"], { arn: e.executionArn })}><span className="mono">{e.name}</span></Link> },
                  { id: "status", header: "Status", cell: (e) => <Badge value={e.status} /> },
                  { id: "start", header: "Started", cell: (e) => formatDate(e.startDate) },
                  { id: "stop", header: "Stopped", cell: (e) => formatDate(e.stopDate) },
                ]}
              />
            ),
          },
          {
            id: "states",
            label: "States",
            content: (
              <Table
                header={<Header variant="h2">States</Header>}
                items={states}
                trackBy="name"
                columnDefinitions={[
                  { id: "name", header: "State", cell: (s) => s.name },
                  { id: "type", header: "Type", cell: (s) => s.type },
                  { id: "next", header: "Next", cell: (s) => s.next },
                  { id: "res", header: "Resource", cell: (s) => <span className="mono">{s.resource}</span> },
                ]}
              />
            ),
          },
          {
            id: "definition",
            label: "Definition",
            content: <Container header={<Header variant="h2">Definition</Header>}><Json value={d.data?.machine.definition} /></Container>,
          },
        ]}
      />
    </SpaceBetween>
  );
}

function ExecutionDetail({ arn }: { arn: string }) {
  const d = useApi<{ execution: Record<string, any>; history: HistoryEvent[] }>(`/stepfunctions/execution${q({ arn })}`);
  const { setBreadcrumbs } = useConsole();
  const ex = d.data?.execution;
  const machineArn = ex?.stateMachineArn as string | undefined;
  const running = ex?.status === "RUNNING";
  const reload = d.reload;

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS Step Functions", href: href(["stepfunctions"]) },
      ...(machineArn ? [{ text: arnName(machineArn), href: href(["stepfunctions", "machine"], { arn: machineArn }) }] : []),
      { text: arnName(arn), href: href(["stepfunctions", "execution"], { arn }) },
    ]);
  }, [arn, machineArn, setBreadcrumbs]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(reload, 1500);
    return () => window.clearInterval(timer);
  }, [running, reload]);

  return (
    <SpaceBetween size="l">
      <Header variant="h1" actions={<Button iconName="refresh" onClick={d.reload} />}>{arnName(arn)}</Header>
      {d.error && <Alert type="error">{d.error}</Alert>}
      {ex && (
        <Container header={<Header variant="h2">Execution summary</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: "Status", value: <Badge value={ex.status} /> },
              { label: "Started", value: formatDate(ex.startDate) },
              { label: "Stopped", value: formatDate(ex.stopDate) },
              { label: "Error", value: ex.error },
              { label: "Cause", value: ex.cause },
            ]}
          />
        </Container>
      )}
      <Grid gridDefinition={[{ colspan: 6 }, { colspan: 6 }]}>
        <Container header={<Header variant="h2">Input</Header>}><Json value={ex?.input} /></Container>
        <Container header={<Header variant="h2">Output</Header>}><Json value={ex?.output ?? null} /></Container>
      </Grid>
      <Table
        header={<Header variant="h2">Event history</Header>}
        items={d.data?.history ?? []}
        trackBy={(e) => String(e.id)}
        columnDefinitions={[
          { id: "id", header: "#", cell: (e) => e.id },
          { id: "type", header: "Type", cell: (e) => e.type },
          { id: "state", header: "State", cell: (e) => ((e.stateEnteredEventDetails ?? e.stateExitedEventDetails) as { name?: string } | undefined)?.name ?? "" },
          { id: "time", header: "Time", cell: (e) => formatDate(e.timestamp) },
          {
            id: "detail",
            header: "Detail",
            cell: (e) => {
              const detail = Object.entries(e).find(([k]) => k.endsWith("EventDetails"))?.[1];
              return detail ? <span className="mono">{JSON.stringify(detail).slice(0, 240)}</span> : "";
            },
          },
        ]}
      />
    </SpaceBetween>
  );
}
