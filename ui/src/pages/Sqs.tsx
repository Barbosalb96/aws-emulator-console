import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import Tiles from "@cloudscape-design/components/tiles";
import Toggle from "@cloudscape-design/components/toggle";
import Wizard from "@cloudscape-design/components/wizard";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, runOp, useApi } from "../api";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { href, navigate } from "../router";

interface Queue {
  url: string;
  name: string;
  QueueArn: string;
  ApproximateNumberOfMessages: string;
  ApproximateNumberOfMessagesNotVisible: string;
}
interface Message {
  MessageId: string;
  ReceiptHandle?: string;
  Body: string;
  Attributes?: Record<string, string>;
  MessageAttributes?: Record<string, { DataType: string; StringValue?: string }>;
}

export function Sqs({ segments, query }: { segments: string[]; query: URLSearchParams }) {
  const queues = useApi<Queue[]>("/sqs/queues");
  if (query.get("action") === "create") {
    return <CreateQueueWizard queues={queues.data ?? []} onCreated={() => { queues.reload(); navigate(["sqs"]); }} />;
  }
  const selected = queues.data?.find((q) => q.name === segments[0]);
  if (selected && segments[1] === "send-receive") {
    return <SendReceiveView queue={selected} onChange={queues.reload} />;
  }
  if (selected) {
    return <QueueDetail queue={selected} onChange={queues.reload} />;
  }
  return <QueueList queues={queues} />;
}

function QueueList({ queues }: { queues: ReturnType<typeof useApi<Queue[]>> }) {
  const { notify, copyToClipboard, setBreadcrumbs, openHelp } = useConsole();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Queue[]>([]);
  const [pageIndex, setPageIndex] = useState(1);
  const pageSize = 20;

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon SQS", href: href(["sqs"]) },
      { text: "Queues", href: href(["sqs"]) },
    ]);
  }, [setBreadcrumbs]);

  const filtered = useMemo(
    () => (queues.data ?? []).filter((q) => q.name.toLowerCase().includes(filter.trim().toLowerCase())),
    [queues.data, filter],
  );
  const paged = filtered.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);
  const single = selected.length === 1 ? selected[0] : null;

  const purgeSelected = async () => {
    if (!single) return;
    if (!(await confirmDialog({ title: `Purge queue "${single.name}"?`, message: "All messages in this queue will be deleted.", confirmLabel: "Purge", danger: true }))) return;
    try {
      await api.post("/sqs/purge", { url: single.url });
      notify({ type: "success", header: `Queue "${single.name}" purged` });
      queues.reload();
    } catch (e) {
      notify({ type: "error", header: "Purge failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} queue(s)?`, message: "Selected queues will be permanently removed.", confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const q of selected) {
        await runOp("sqs", "DeleteQueue", { QueueUrl: q.url });
      }
      notify({ type: "success", header: `Deleted ${selected.length} queue(s)` });
      setSelected([]);
      queues.reload();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const simulatePoisonMessages = async (targetQueue?: Queue) => {
    const qList = queues.data ?? [];
    const mainQ = targetQueue ?? qList.find((q) => q.name === "faturamento-queue") ?? qList.find((q) => q.name === "pedidos-queue");
    if (!mainQ) {
      notify({ type: "warning", header: "Queue faturamento-queue not found", content: "Run ./infra/bootstrap.sh first to seed faturamento-queue and faturamento-dlq." });
      return;
    }
    try {
      const payload = JSON.stringify({ poison: true, reason: "simulated-failure", ts: new Date().toISOString() });
      await runOp("sqs", "SendMessage", { QueueUrl: mainQ.url, MessageBody: payload });
      for (let i = 0; i < 4; i++) {
        await runOp("sqs", "ReceiveMessage", {
          QueueUrl: mainQ.url,
          MaxNumberOfMessages: 1,
          VisibilityTimeout: 0,
        });
      }
      notify({
        type: "success",
        header: "Poison message simulation complete",
        content: `Sent to "${mainQ.name}" and exceeded maxReceiveCount (received 4x). Check faturamento-dlq!`,
      });
      queues.reload();
    } catch (e) {
      notify({ type: "error", header: "Simulation failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const redriveDlq = async () => {
    const qList = queues.data ?? [];
    const dlq = qList.find((q) => q.name === "faturamento-dlq") ?? qList.find((q) => q.name === "pedidos-dlq");
    const mainQ = qList.find((q) => q.name === "faturamento-queue") ?? qList.find((q) => q.name === "pedidos-queue");
    if (!dlq || !mainQ) {
      notify({ type: "warning", header: "DLQ or main queue not found", content: "Ensure faturamento-dlq and faturamento-queue exist." });
      return;
    }
    try {
      const recv = await runOp<{ Messages?: Message[] }>("sqs", "ReceiveMessage", {
        QueueUrl: dlq.url,
        MaxNumberOfMessages: 10,
      });
      const msgs = recv.result.Messages ?? [];
      for (const m of msgs) {
        await runOp("sqs", "SendMessage", { QueueUrl: mainQ.url, MessageBody: m.Body });
        if (m.ReceiptHandle) {
          await runOp("sqs", "DeleteMessage", { QueueUrl: dlq.url, ReceiptHandle: m.ReceiptHandle });
        }
      }
      notify({ type: "success", header: `Redrove ${msgs.length} message(s)`, content: `Moved from ${dlq.name} → ${mainQ.name}.` });
      queues.reload();
    } catch (e) {
      notify({ type: "error", header: "Redrive failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      {queues.error && <Alert type="error">{queues.error}</Alert>}
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            description="Fully managed message queues for microservices and distributed systems."
            info={
              <Link
                variant="info"
                onFollow={() => openHelp("Amazon SQS", <Box variant="p">Create Standard or FIFO queues, configure dead-letter queues (DLQ), and send or poll messages locally.</Box>)}
              >
                Info
              </Link>
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={queues.reload} />
                <Button onClick={() => simulatePoisonMessages(single ?? undefined)}>
                  Simulate Poison Messages (Test DLQ)
                </Button>
                <Button onClick={redriveDlq}>
                  Redrive DLQ
                </Button>
                <Button iconName="copy" disabled={!single} onClick={() => single && copyToClipboard("Queue URL", single.url)}>
                  Copy URL
                </Button>
                <Button disabled={!single} onClick={() => single && navigate(["sqs", single.name, "send-receive"])}>
                  Send and receive messages
                </Button>
                <Button disabled={!single} onClick={purgeSelected}>
                  Purge
                </Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(["sqs"], { action: "create" })}>
                  Create queue
                </Button>
              </SpaceBetween>
            }
          >
            Queues
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="url"
        loading={queues.loading && !queues.data}
        items={paged}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find queues by name"
            onChange={({ detail }) => {
              setFilter(detail.filteringText);
              setPageIndex(1);
            }}
            countText={`${filtered.length} matches`}
          />
        }
        pagination={
          <Pagination
            currentPageIndex={pageIndex}
            pagesCount={Math.max(1, Math.ceil(filtered.length / pageSize))}
            onChange={({ detail }) => setPageIndex(detail.currentPageIndex)}
          />
        }
        columnDefinitions={[
          { id: "name", header: "Name", cell: (q) => <Link href={href(["sqs", q.name])}>{q.name}</Link> },
          { id: "type", header: "Type", cell: (q) => (q.name.endsWith(".fifo") ? "FIFO" : "Standard") },
          { id: "avail", header: "Messages available", cell: (q) => q.ApproximateNumberOfMessages },
          { id: "inflight", header: "Messages in flight", cell: (q) => q.ApproximateNumberOfMessagesNotVisible },
          { id: "url", header: "URL", cell: (q) => <span className="mono">{q.url}</span> },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No queues</Box>
              <Box variant="p" color="inherit">You don't have any SQS queues in this region.</Box>
              <Button onClick={() => navigate(["sqs"], { action: "create" })}>Create queue</Button>
            </SpaceBetween>
          </Box>
        }
      />
    </SpaceBetween>
  );
}

function CreateQueueWizard({ queues, onCreated }: { queues: Queue[]; onCreated: () => void }) {
  const { notify, setBreadcrumbs } = useConsole();
  const [step, setStep] = useState(0);
  const [type, setType] = useState<"standard" | "fifo">("standard");
  const [name, setName] = useState("");
  const [visibilityTimeout, setVisibilityTimeout] = useState("30");
  const [retentionPeriod, setRetentionPeriod] = useState("345600");
  const [delaySeconds, setDelaySeconds] = useState("0");
  const [maxMessageSize, setMaxMessageSize] = useState("262144");
  const [dlqEnabled, setDlqEnabled] = useState(false);
  const [dlqArn, setDlqArn] = useState<string | null>(null);
  const [maxReceiveCount, setMaxReceiveCount] = useState("5");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon SQS", href: href(["sqs"]) },
      { text: "Create queue", href: href(["sqs"], { action: "create" }) },
    ]);
  }, [setBreadcrumbs]);

  const effectiveName = type === "fifo" && name && !name.endsWith(".fifo") ? `${name}.fifo` : name;

  const submit = async () => {
    if (!effectiveName.trim()) return;
    setSubmitting(true);
    try {
      const attributes: Record<string, string> = {
        VisibilityTimeout: visibilityTimeout,
        MessageRetentionPeriod: retentionPeriod,
        DelaySeconds: delaySeconds,
        MaximumMessageSize: maxMessageSize,
      };
      if (type === "fifo") {
        attributes.FifoQueue = "true";
      }
      if (dlqEnabled && dlqArn) {
        attributes.RedrivePolicy = JSON.stringify({
          deadLetterTargetArn: dlqArn,
          maxReceiveCount: Number(maxReceiveCount) || 5,
        });
      }
      await runOp("sqs", "CreateQueue", { QueueName: effectiveName.trim(), Attributes: attributes });
      notify({ type: "success", header: `Queue "${effectiveName.trim()}" created` });
      onCreated();
    } catch (e) {
      notify({ type: "error", header: "Failed to create queue", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Wizard
      activeStepIndex={step}
      onNavigate={({ detail }) => setStep(detail.requestedStepIndex)}
      onCancel={() => navigate(["sqs"])}
      onSubmit={submit}
      isLoadingNextStep={submitting}
      i18nStrings={{
        stepNumberLabel: (n) => `Step ${n}`,
        collapsedStepsLabel: (n, t) => `Step ${n} of ${t}`,
        cancelButton: "Cancel",
        previousButton: "Previous",
        nextButton: "Next",
        submitButton: "Create queue",
        optional: "optional",
      }}
      steps={[
        {
          title: "Details & type",
          content: (
            <Container header={<Header variant="h2">Queue details</Header>}>
              <SpaceBetween size="l">
                <FormField label="Type">
                  <Tiles
                    value={type}
                    onChange={({ detail }) => setType(detail.value as "standard" | "fifo")}
                    items={[
                      { value: "standard", label: "Standard", description: "At-least-once delivery, best-effort ordering, high throughput." },
                      { value: "fifo", label: "FIFO", description: "First-in-first-out delivery, exactly-once processing. Name must end with .fifo." },
                    ]}
                  />
                </FormField>
                <FormField label="Name" description={type === "fifo" ? "Suffix .fifo is added automatically if omitted." : undefined}>
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} placeholder={type === "fifo" ? "orders.fifo" : "orders-queue"} />
                </FormField>
              </SpaceBetween>
            </Container>
          ),
        },
        {
          title: "Configuration",
          content: (
            <Container header={<Header variant="h2">Queue configuration</Header>}>
              <ColumnLayout columns={2}>
                <FormField label="Visibility timeout (seconds)">
                  <Input type="number" value={visibilityTimeout} onChange={({ detail }) => setVisibilityTimeout(detail.value)} />
                </FormField>
                <FormField label="Message retention period (seconds)">
                  <Input type="number" value={retentionPeriod} onChange={({ detail }) => setRetentionPeriod(detail.value)} />
                </FormField>
                <FormField label="Delivery delay (seconds)">
                  <Input type="number" value={delaySeconds} onChange={({ detail }) => setDelaySeconds(detail.value)} />
                </FormField>
                <FormField label="Maximum message size (bytes)">
                  <Input type="number" value={maxMessageSize} onChange={({ detail }) => setMaxMessageSize(detail.value)} />
                </FormField>
              </ColumnLayout>
            </Container>
          ),
        },
        {
          title: "Dead-letter queue",
          isOptional: true,
          content: (
            <Container header={<Header variant="h2">Dead-letter queue (DLQ)</Header>}>
              <SpaceBetween size="m">
                <Toggle checked={dlqEnabled} onChange={({ detail }) => setDlqEnabled(detail.checked)}>
                  Enabled
                </Toggle>
                {dlqEnabled && (
                  <ColumnLayout columns={2}>
                    <FormField label="Choose target queue">
                      <Select
                        selectedOption={dlqArn ? { value: dlqArn, label: queues.find((q) => q.QueueArn === dlqArn)?.name ?? dlqArn } : null}
                        onChange={({ detail }) => setDlqArn(detail.selectedOption.value ?? null)}
                        placeholder="Select a DLQ queue"
                        options={queues.map((q) => ({ value: q.QueueArn, label: q.name }))}
                      />
                    </FormField>
                    <FormField label="Maximum receives">
                      <Input type="number" value={maxReceiveCount} onChange={({ detail }) => setMaxReceiveCount(detail.value)} />
                    </FormField>
                  </ColumnLayout>
                )}
              </SpaceBetween>
            </Container>
          ),
        },
        {
          title: "Review and create",
          content: (
            <Container header={<Header variant="h2">Review</Header>}>
              <KeyValuePairs
                columns={2}
                items={[
                  { label: "Queue name", value: effectiveName || "-" },
                  { label: "Type", value: type.toUpperCase() },
                  { label: "Visibility timeout", value: `${visibilityTimeout} s` },
                  { label: "Message retention", value: `${retentionPeriod} s` },
                  { label: "Delivery delay", value: `${delaySeconds} s` },
                  { label: "Dead-letter queue", value: dlqEnabled && dlqArn ? dlqArn : "Disabled" },
                ]}
              />
            </Container>
          ),
        },
      ]}
    />
  );
}

function QueueDetail({ queue, onChange }: { queue: Queue; onChange: () => void }) {
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const [activeTab, setActiveTab] = useState("details");
  const [attrs, setAttrs] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon SQS", href: href(["sqs"]) },
      { text: "Queues", href: href(["sqs"]) },
      { text: queue.name, href: href(["sqs", queue.name]) },
    ]);
  }, [queue.name, setBreadcrumbs]);

  useEffect(() => {
    runOp<{ Attributes?: Record<string, string> }>("sqs", "GetQueueAttributes", {
      QueueUrl: queue.url,
      AttributeNames: ["All"],
    })
      .then((r) => setAttrs(r.result.Attributes ?? {}))
      .catch(() => setAttrs({}));
  }, [queue.url]);

  const deleteQueue = async () => {
    if (!(await confirmDialog({ title: `Delete queue "${queue.name}"?`, message: "This action cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    await runOp("sqs", "DeleteQueue", { QueueUrl: queue.url });
    notify({ type: "success", header: `Queue "${queue.name}" deleted` });
    onChange();
    navigate(["sqs"]);
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="copy" onClick={() => copyToClipboard("Queue URL", queue.url)}>Copy URL</Button>
            <Button variant="primary" onClick={() => navigate(["sqs", queue.name, "send-receive"])}>
              Send and receive messages
            </Button>
            <Button onClick={deleteQueue}>Delete</Button>
          </SpaceBetween>
        }
      >
        {queue.name}
      </Header>

      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => setActiveTab(detail.activeTabId)}
        tabs={[
          {
            id: "details",
            label: "Details",
            content: (
              <Container header={<Header variant="h2">Details</Header>}>
                <KeyValuePairs
                  columns={3}
                  items={[
                    { label: "Name", value: queue.name },
                    { label: "Type", value: queue.name.endsWith(".fifo") ? "FIFO" : "Standard" },
                    { label: "ARN", value: <span className="mono">{queue.QueueArn}</span> },
                    { label: "URL", value: <span className="mono">{queue.url}</span> },
                    { label: "Messages available", value: queue.ApproximateNumberOfMessages },
                    { label: "Messages in flight", value: queue.ApproximateNumberOfMessagesNotVisible },
                    { label: "Visibility timeout", value: `${attrs?.VisibilityTimeout ?? "30"} s` },
                    { label: "Retention period", value: `${attrs?.MessageRetentionPeriod ?? "345600"} s` },
                    { label: "Delivery delay", value: `${attrs?.DelaySeconds ?? "0"} s` },
                  ]}
                />
              </Container>
            ),
          },
          {
            id: "dlq",
            label: "Dead-letter queue",
            content: (
              <Container header={<Header variant="h2">Dead-letter queue</Header>}>
                {attrs?.RedrivePolicy ? (
                  <Json value={JSON.parse(attrs.RedrivePolicy)} />
                ) : (
                  <Box color="text-body-secondary">No dead-letter queue configured.</Box>
                )}
              </Container>
            ),
          },
          {
            id: "lambda",
            label: "Lambda triggers",
            content: (
              <Container header={<Header variant="h2">Lambda triggers</Header>}>
                <Box color="text-body-secondary">Configure event source mappings in Lambda or via the API operations explorer.</Box>
              </Container>
            ),
          },
          {
            id: "policy",
            label: "Access policy",
            content: (
              <Container header={<Header variant="h2">Access policy (JSON)</Header>}>
                <Json value={attrs?.Policy ? JSON.parse(attrs.Policy) : { Version: "2012-10-17", Statement: [] }} />
              </Container>
            ),
          },
          {
            id: "encryption",
            label: "Encryption",
            content: (
              <Container header={<Header variant="h2">Encryption</Header>}>
                <KeyValuePairs
                  columns={2}
                  items={[
                    { label: "Server-side encryption", value: attrs?.SqsManagedSseEnabled === "true" ? "SSE-SQS enabled" : "Managed by emulator" },
                    { label: "KMS Key ID", value: attrs?.KmsMasterKeyId ?? "-" },
                  ]}
                />
              </Container>
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

function SendReceiveView({ queue, onChange }: { queue: Queue; onChange: () => void }) {
  const { notify, setBreadcrumbs } = useConsole();
  const [body, setBody] = useState('{\n  "event": "order.created",\n  "id": "123"\n}');
  const [delay, setDelay] = useState("0");
  const [groupId, setGroupId] = useState("");
  const [attrKey, setAttrKey] = useState("");
  const [attrVal, setAttrVal] = useState("");
  const [sending, setSending] = useState(false);
  const [polling, setPolling] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedMsg, setSelectedMsg] = useState<Message | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon SQS", href: href(["sqs"]) },
      { text: queue.name, href: href(["sqs", queue.name]) },
      { text: "Send and receive messages", href: href(["sqs", queue.name, "send-receive"]) },
    ]);
  }, [queue.name, setBreadcrumbs]);

  const sendMessage = async () => {
    setSending(true);
    try {
      const params: Record<string, unknown> = {
        QueueUrl: queue.url,
        MessageBody: body,
        DelaySeconds: Number(delay) || 0,
      };
      if (groupId.trim()) params.MessageGroupId = groupId.trim();
      if (attrKey.trim()) {
        params.MessageAttributes = {
          [attrKey.trim()]: { DataType: "String", StringValue: attrVal },
        };
      }
      await runOp("sqs", "SendMessage", params);
      notify({ type: "success", header: "Message sent", content: `Delivered to ${queue.name}` });
      onChange();
    } catch (e) {
      notify({ type: "error", header: "Failed to send message", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSending(false);
    }
  };

  const poll = async () => {
    setPolling(true);
    try {
      const r = await api.post<Message[]>("/sqs/peek", { url: queue.url, max: 10 });
      setMessages(r);
      notify({ type: "info", header: `Polled ${r.length} message(s)` });
    } catch (e) {
      notify({ type: "error", header: "Polling failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setPolling(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header variant="h1" description={`Queue: ${queue.name}`}>
        Send and receive messages
      </Header>

      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button variant="primary" loading={sending} disabled={!body} onClick={sendMessage}>
                Send message
              </Button>
            }
          >
            Send message
          </Header>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Message body">
            <Textarea rows={6} value={body} onChange={({ detail }) => setBody(detail.value)} spellcheck={false} />
          </FormField>
          <ColumnLayout columns={4}>
            <FormField label="Delivery delay (s)">
              <Input type="number" value={delay} onChange={({ detail }) => setDelay(detail.value)} />
            </FormField>
            <FormField label="Message group ID (FIFO)">
              <Input value={groupId} onChange={({ detail }) => setGroupId(detail.value)} placeholder="optional" />
            </FormField>
            <FormField label="Attribute name">
              <Input value={attrKey} onChange={({ detail }) => setAttrKey(detail.value)} placeholder="optional" />
            </FormField>
            <FormField label="Attribute value">
              <Input value={attrVal} onChange={({ detail }) => setAttrVal(detail.value)} placeholder="optional" />
            </FormField>
          </ColumnLayout>
        </SpaceBetween>
      </Container>

      <Table
        header={
          <Header
            variant="h2"
            counter={`(${messages.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedMsg}
                  onClick={async () => {
                    if (!selectedMsg?.ReceiptHandle) return;
                    await runOp("sqs", "DeleteMessage", { QueueUrl: queue.url, ReceiptHandle: selectedMsg.ReceiptHandle });
                    setMessages(messages.filter((m) => m.MessageId !== selectedMsg.MessageId));
                    setSelectedMsg(null);
                    onChange();
                    notify({ type: "success", header: "Message deleted" });
                  }}
                >
                  Delete
                </Button>
                <Button variant="primary" loading={polling} onClick={poll}>
                  Poll for messages
                </Button>
              </SpaceBetween>
            }
          >
            Receive messages
          </Header>
        }
        selectionType="single"
        selectedItems={selectedMsg ? [selectedMsg] : []}
        onSelectionChange={({ detail }) => setSelectedMsg(detail.selectedItems[0] ?? null)}
        trackBy="MessageId"
        items={messages}
        columnDefinitions={[
          { id: "id", header: "ID", cell: (m) => <Link onFollow={() => setSelectedMsg(m)}><span className="mono">{m.MessageId}</span></Link> },
          { id: "body", header: "Body", cell: (m) => <span className="mono">{m.Body.slice(0, 120)}</span> },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
            Click "Poll for messages" to inspect messages currently in the queue.
          </Box>
        }
      />

      {selectedMsg && (
        <Container header={<Header variant="h2">Message details: {selectedMsg.MessageId}</Header>}>
          <Json
            value={(() => {
              try {
                return JSON.parse(selectedMsg.Body);
              } catch {
                return selectedMsg.Body;
              }
            })()}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}
