import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useEffect, useMemo, useState } from "react";
import { ApiError, runOp, useApi } from "../api";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { arnName } from "../lib/format";
import { href, navigate } from "../router";

interface Topic { TopicArn: string }
interface Subscription { SubscriptionArn: string; Protocol: string; Endpoint: string; Owner: string }
interface SqsQueue { url: string; name: string; QueueArn: string }

export function Sns({ segments }: { segments: string[] }) {
  if (segments[0]) {
    return <TopicDetail topicArn={segments[0]} />;
  }
  return <TopicsList />;
}

function TopicsList() {
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Topic[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await runOp<{ Topics?: Topic[] }>("sns", "ListTopics", {});
      setTopics(r.result.Topics ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon SNS", href: href(["sns"]) },
      { text: "Topics", href: href(["sns"]) },
    ]);
    load();
  }, [setBreadcrumbs]);

  const filtered = useMemo(
    () => topics.filter((t) => arnName(t.TopicArn).toLowerCase().includes(filter.trim().toLowerCase())),
    [topics, filter],
  );
  const single = selected.length === 1 ? selected[0] : null;

  const createTopic = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      await runOp("sns", "CreateTopic", { Name: name.trim() });
      notify({ type: "success", header: `Topic "${name.trim()}" created` });
      setName("");
      setShowCreate(false);
      load();
    } catch (e) {
      notify({ type: "error", header: "Create topic failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} topic(s)?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const t of selected) {
        await runOp("sns", "DeleteTopic", { TopicArn: t.TopicArn });
      }
      notify({ type: "success", header: `Deleted ${selected.length} topic(s)` });
      setSelected([]);
      load();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      {error && <Alert type="error">{error}</Alert>}
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            description="Pub/Sub messaging topics with fan-out to SQS queues and HTTP webhooks."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={load} />
                <Button iconName="copy" disabled={!single} onClick={() => single && copyToClipboard("Topic ARN", single.TopicArn)}>Copy ARN</Button>
                <Button disabled={!single} onClick={() => single && navigate(["sns", single.TopicArn])}>Open</Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create topic</Button>
              </SpaceBetween>
            }
          >
            Topics
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="TopicArn"
        loading={loading && !topics.length}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find topics by name"
            onChange={({ detail }) => setFilter(detail.filteringText)}
          />
        }
        columnDefinitions={[
          { id: "name", header: "Name", cell: (t) => <Link href={href(["sns", t.TopicArn])}>{arnName(t.TopicArn)}</Link> },
          { id: "arn", header: "ARN", cell: (t) => <span className="mono">{t.TopicArn}</span> },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No topics</Box>
              <Button onClick={() => setShowCreate(true)}>Create topic</Button>
            </SpaceBetween>
          </Box>
        }
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create topic"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!name.trim()} onClick={createTopic}>Create topic</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <FormField label="Topic name" description="Example: pedidos-events">
          <Input value={name} onChange={({ detail }) => setName(detail.value)} placeholder="my-topic" />
        </FormField>
      </Modal>
    </SpaceBetween>
  );
}

function TopicDetail({ topicArn }: { topicArn: string }) {
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const queues = useApi<SqsQueue[]>("/sqs/queues");
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSub, setShowSub] = useState(false);
  const [protocol, setProtocol] = useState<"sqs" | "http" | "https">("sqs");
  const [endpoint, setEndpoint] = useState("");
  const [rawDelivery, setRawDelivery] = useState(true);
  const [submittingSub, setSubmittingSub] = useState(false);

  const [showPub, setShowPub] = useState(false);
  const [message, setMessage] = useState('{\n  "event_id": "evt-1",\n  "event_type": "order.created",\n  "pedido_id": 101\n}');
  const [subject, setSubject] = useState("");
  const [publishing, setPublishing] = useState(false);

  const loadSubs = async () => {
    setLoading(true);
    try {
      const r = await runOp<{ Subscriptions?: Subscription[] }>("sns", "ListSubscriptionsByTopic", { TopicArn: topicArn });
      setSubs(r.result.Subscriptions ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon SNS", href: href(["sns"]) },
      { text: arnName(topicArn), href: href(["sns", topicArn]) },
    ]);
    loadSubs();
  }, [topicArn, setBreadcrumbs]);

  const createSub = async () => {
    if (!endpoint.trim()) return;
    setSubmittingSub(true);
    try {
      const attrs: Record<string, string> = {};
      if (protocol === "sqs" && rawDelivery) attrs.RawMessageDelivery = "true";
      await runOp("sns", "Subscribe", {
        TopicArn: topicArn,
        Protocol: protocol,
        Endpoint: endpoint.trim(),
        Attributes: attrs,
      });
      if (protocol === "sqs") {
        const targetQueue = (queues.data ?? []).find((q) => q.QueueArn === endpoint.trim());
        if (targetQueue?.url) {
          try {
            const attrRes = await runOp<{ Attributes?: { Policy?: string } }>("sqs", "GetQueueAttributes", {
              QueueUrl: targetQueue.url,
              AttributeNames: ["Policy"],
            });
            let policy: { Version: string; Statement: Array<Record<string, unknown>> } = {
              Version: "2012-10-17",
              Statement: [],
            };
            if (attrRes.result.Attributes?.Policy) {
              try {
                const parsed = JSON.parse(attrRes.result.Attributes.Policy);
                if (parsed && Array.isArray(parsed.Statement)) policy = parsed;
              } catch {
                /* replace invalid JSON */
              }
            }
            const sid = `AllowSns-${arnName(topicArn)}`;
            if (!policy.Statement.some((s) => s.Sid === sid)) {
              policy.Statement.push({
                Sid: sid,
                Effect: "Allow",
                Principal: { Service: "sns.amazonaws.com" },
                Action: "sqs:SendMessage",
                Resource: targetQueue.QueueArn,
                Condition: { ArnEquals: { "aws:SourceArn": topicArn } },
              });
              await runOp("sqs", "SetQueueAttributes", {
                QueueUrl: targetQueue.url,
                Attributes: { Policy: JSON.stringify(policy) },
              });
            }
          } catch (policyErr) {
            notify({
              type: "warning",
              header: "Subscription created, but SQS policy update failed",
              content: policyErr instanceof ApiError ? policyErr.message : (policyErr as Error).message,
            });
          }
        }
      }
      notify({
        type: "success",
        header: protocol === "sqs" ? "Subscription created & SQS policy attached" : "Subscription created",
      });
      setShowSub(false);
      setEndpoint("");
      loadSubs();
    } catch (e) {
      notify({ type: "error", header: "Subscribe failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSubmittingSub(false);
    }
  };

  const publish = async () => {
    setPublishing(true);
    try {
      const params: Record<string, unknown> = { TopicArn: topicArn, Message: message };
      if (subject.trim()) params.Subject = subject.trim();
      const r = await runOp<{ MessageId?: string }>("sns", "Publish", params);
      notify({ type: "success", header: "Message published", content: `MessageId: ${r.result.MessageId ?? "ok"}` });
      setShowPub(false);
    } catch (e) {
      notify({ type: "error", header: "Publish failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="copy" onClick={() => copyToClipboard("Topic ARN", topicArn)}>Copy ARN</Button>
            <Button variant="primary" onClick={() => setShowPub(true)}>Publish message</Button>
          </SpaceBetween>
        }
      >
        {arnName(topicArn)}
      </Header>

      <Container header={<Header variant="h2">Details</Header>}>
        <KeyValuePairs
          columns={2}
          items={[
            { label: "Name", value: arnName(topicArn) },
            { label: "ARN", value: <span className="mono">{topicArn}</span> },
          ]}
        />
      </Container>

      <Table
        header={
          <Header
            variant="h2"
            counter={`(${subs.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={loadSubs} />
                <Button variant="primary" onClick={() => setShowSub(true)}>Create subscription</Button>
              </SpaceBetween>
            }
          >
            Subscriptions
          </Header>
        }
        loading={loading}
        items={subs}
        trackBy="SubscriptionArn"
        columnDefinitions={[
          { id: "proto", header: "Protocol", cell: (s) => s.Protocol.toUpperCase() },
          { id: "ep", header: "Endpoint", cell: (s) => <span className="mono">{s.Endpoint}</span> },
          {
            id: "del",
            header: "Actions",
            cell: (s) => (
              <Button
                onClick={async () => {
                  await runOp("sns", "Unsubscribe", { SubscriptionArn: s.SubscriptionArn });
                  notify({ type: "success", header: "Subscription removed" });
                  loadSubs();
                }}
              >
                Delete
              </Button>
            ),
          },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No subscriptions yet.</Box>}
      />

      <Modal
        visible={showSub}
        onDismiss={() => setShowSub(false)}
        header="Create subscription"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowSub(false)}>Cancel</Button>
              <Button variant="primary" loading={submittingSub} disabled={!endpoint.trim()} onClick={createSub}>Create subscription</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Protocol">
            <Select
              selectedOption={{ value: protocol, label: protocol.toUpperCase() }}
              onChange={({ detail }) => {
                setProtocol((detail.selectedOption.value as "sqs" | "http" | "https") ?? "sqs");
                setEndpoint("");
              }}
              options={[
                { value: "sqs", label: "Amazon SQS" },
                { value: "http", label: "HTTP Webhook" },
                { value: "https", label: "HTTPS Webhook" },
              ]}
            />
          </FormField>
          {protocol === "sqs" ? (
            <FormField label="SQS Queue">
              <Select
                selectedOption={endpoint ? { value: endpoint, label: arnName(endpoint) } : null}
                onChange={({ detail }) => setEndpoint(detail.selectedOption.value ?? "")}
                placeholder="Select an SQS queue"
                options={(queues.data ?? []).map((q) => ({ value: q.QueueArn, label: q.name }))}
              />
            </FormField>
          ) : (
            <FormField label="Endpoint URL">
              <Input value={endpoint} onChange={({ detail }) => setEndpoint(detail.value)} placeholder="http://host.docker.internal:8000/webhook" />
            </FormField>
          )}
          {protocol === "sqs" && (
            <Checkbox checked={rawDelivery} onChange={({ detail }) => setRawDelivery(detail.checked)}>
              Enable raw message delivery (deliver pure JSON without SNS envelope)
            </Checkbox>
          )}
        </SpaceBetween>
      </Modal>

      <Modal
        visible={showPub}
        onDismiss={() => setShowPub(false)}
        header="Publish message"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowPub(false)}>Cancel</Button>
              <Button variant="primary" loading={publishing} disabled={!message} onClick={publish}>Publish message</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Subject (optional)">
            <Input value={subject} onChange={({ detail }) => setSubject(detail.value)} placeholder="order.created" />
          </FormField>
          <FormField label="Message body">
            <Textarea rows={8} value={message} onChange={({ detail }) => setMessage(detail.value)} spellcheck={false} />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}
