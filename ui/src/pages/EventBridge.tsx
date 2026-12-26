import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import Table from "@cloudscape-design/components/table";
import { useEffect, useState } from "react";
import { api, ApiError, q, runOp, useApi } from "../api";
import { Badge, Json, JsonEditor } from "../components";
import { useConsole } from "../consoleContext";
import { arnName, parseJson } from "../lib/format";
import { href } from "../router";

interface Bus { Name: string; Arn: string }
interface Rule { Name: string; State: string; EventPattern?: unknown; ScheduleExpression?: string; Targets: { Id: string; Arn: string }[] }

export function EventBridge({ segments }: { segments: string[] }) {
  const buses = useApi<Bus[]>("/eventbridge/buses");
  const queues = useApi<{ name: string; QueueArn: string }[]>("/sqs/queues");
  const bus = segments[0] ?? "default";
  const rules = useApi<Rule[]>(`/eventbridge/rules${q({ bus })}`);
  const { notify, setBreadcrumbs } = useConsole();
  const [source, setSource] = useState("pedidos.app");
  const [detailType, setDetailType] = useState("PedidoCriado");
  const [detail, setDetail] = useState('{\n  "pedido_id": 101\n}');
  const [result, setResult] = useState<unknown>(null);
  const [sending, setSending] = useState(false);
  const [showCreateBus, setShowCreateBus] = useState(false);
  const [newBusName, setNewBusName] = useState("");
  const [showCreateRule, setShowCreateRule] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [rulePattern, setRulePattern] = useState('{"source":["pedidos.app"],"detail-type":["PedidoCriado"]}');
  const [ruleTargetArn, setRuleTargetArn] = useState("");
  const parsed = parseJson(detail);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon EventBridge", href: href(["eventbridge"]) },
      { text: bus, href: href(["eventbridge", bus]) },
    ]);
  }, [bus, setBreadcrumbs]);

  const sendEvent = async () => {
    if (!parsed.ok) return;
    setSending(true);
    try {
      const r = await api.post("/eventbridge/events", { bus, source, detailType, detail: parsed.value });
      setResult(r);
      notify({ type: "success", header: `Event sent to ${bus}` });
    } catch (e) {
      notify({ type: "error", header: "Failed to put event", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" onClick={() => { buses.reload(); rules.reload(); }} />
            <Button onClick={() => setShowCreateBus(true)}>Create event bus</Button>
            <Button variant="primary" onClick={() => setShowCreateRule(true)}>Create rule</Button>
          </SpaceBetween>
        }
      >
        Amazon EventBridge
      </Header>

      {(buses.error || rules.error) && <Alert type="error">{buses.error ?? rules.error}</Alert>}

      <Table
        header={<Header variant="h2" counter={`(${buses.data?.length ?? 0})`}>Event buses</Header>}
        items={buses.data ?? []}
        trackBy="Name"
        columnDefinitions={[
          { id: "name", header: "Name", cell: (b) => <Link href={href(["eventbridge", b.Name])}>{b.Name === bus ? <strong>{b.Name}</strong> : b.Name}</Link> },
          { id: "arn", header: "ARN", cell: (b) => <span className="mono">{b.Arn}</span> },
        ]}
      />

      <Table
        header={<Header variant="h2" counter={`(${rules.data?.length ?? 0})`}>Rules on {bus}</Header>}
        items={rules.data ?? []}
        trackBy="Name"
        columnDefinitions={[
          { id: "name", header: "Name", cell: (r) => r.Name },
          { id: "state", header: "Status", cell: (r) => <Badge value={r.State} /> },
          { id: "pattern", header: "Event pattern / schedule", cell: (r) => <span className="mono">{r.ScheduleExpression ?? JSON.stringify(r.EventPattern)}</span> },
          { id: "targets", header: "Targets", cell: (r) => r.Targets.map((t) => arnName(t.Arn)).join(", ") || "-" },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No rules on {bus}.</Box>}
      />

      <Grid gridDefinition={[{ colspan: { default: 12, l: 6 } }, { colspan: { default: 12, l: 6 } }]}>
        <Container header={<Header variant="h2">Send event to {bus}</Header>}>
          <SpaceBetween size="m">
            <ColumnLayout columns={2}>
              <FormField label="Source">
                <Input value={source} onChange={({ detail }) => setSource(detail.value)} />
              </FormField>
              <FormField label="Detail type">
                <Input value={detailType} onChange={({ detail }) => setDetailType(detail.value)} />
              </FormField>
            </ColumnLayout>
            <JsonEditor value={detail} onChange={setDetail} label="Detail (JSON)" rows={8} />
            <Button variant="primary" loading={sending} disabled={!parsed.ok || !source || !detailType} onClick={sendEvent}>
              Put event
            </Button>
          </SpaceBetween>
        </Container>
        <Container header={<Header variant="h2">Result</Header>}>
          {result ? <Json value={result} /> : <Box color="text-body-secondary">Matching rules deliver to their targets. Check SQS or Lambda to see it arrive.</Box>}
        </Container>
      </Grid>

      <Modal
        visible={showCreateBus}
        onDismiss={() => setShowCreateBus(false)}
        header="Create event bus"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreateBus(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!newBusName.trim()}
                onClick={async () => {
                  try {
                    await runOp("events", "CreateEventBus", { Name: newBusName.trim() });
                    notify({ type: "success", header: `Event bus "${newBusName.trim()}" created` });
                    setNewBusName("");
                    setShowCreateBus(false);
                    buses.reload();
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
        <FormField label="Event bus name">
          <Input value={newBusName} onChange={({ detail }) => setNewBusName(detail.value)} placeholder="orders-bus" />
        </FormField>
      </Modal>

      <Modal
        visible={showCreateRule}
        onDismiss={() => setShowCreateRule(false)}
        header={`Create rule on ${bus}`}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreateRule(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!ruleName.trim()}
                onClick={async () => {
                  try {
                    await runOp("events", "PutRule", {
                      Name: ruleName.trim(),
                      EventBusName: bus,
                      State: "ENABLED",
                      EventPattern: rulePattern,
                    });
                    if (ruleTargetArn) {
                      await runOp("events", "PutTargets", {
                        Rule: ruleName.trim(),
                        EventBusName: bus,
                        Targets: [{ Id: "target-1", Arn: ruleTargetArn }],
                      });
                    }
                    notify({ type: "success", header: `Rule "${ruleName.trim()}" created` });
                    setRuleName("");
                    setRuleTargetArn("");
                    setShowCreateRule(false);
                    rules.reload();
                  } catch (e) {
                    notify({ type: "error", header: "Failed", content: e instanceof ApiError ? e.message : (e as Error).message });
                  }
                }}
              >
                Create rule
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Rule name">
            <Input value={ruleName} onChange={({ detail }) => setRuleName(detail.value)} placeholder="pedidos-rule" />
          </FormField>
          <JsonEditor value={rulePattern} onChange={setRulePattern} label="Event pattern (JSON)" rows={4} />
          <FormField label="Target SQS queue (optional)">
            <Select
              selectedOption={ruleTargetArn ? { value: ruleTargetArn, label: arnName(ruleTargetArn) } : null}
              onChange={({ detail }) => setRuleTargetArn(detail.selectedOption.value ?? "")}
              placeholder="Choose a queue target"
              options={(queues.data ?? []).map((q) => ({ value: q.QueueArn, label: q.name }))}
            />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}
