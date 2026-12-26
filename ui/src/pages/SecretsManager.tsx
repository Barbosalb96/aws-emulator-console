import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import Tiles from "@cloudscape-design/components/tiles";
import Wizard from "@cloudscape-design/components/wizard";
import { useEffect, useMemo, useState } from "react";
import { ApiError, runOp } from "../api";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { formatDate } from "../lib/format";
import { href, navigate } from "../router";

interface SecretSummary {
  Name: string;
  ARN: string;
  Description?: string;
  LastChangedDate?: string;
  LastAccessedDate?: string;
}

export function SecretsManager({ segments, query }: { segments: string[]; query: URLSearchParams }) {
  if (query.get("action") === "create") {
    return <StoreSecretWizard onCreated={(name) => navigate(["secretsmanager", name])} />;
  }
  if (segments[0]) {
    return <SecretDetail name={segments[0]} />;
  }
  return <SecretsList />;
}

function SecretsList() {
  const { notify, setBreadcrumbs, openHelp } = useConsole();
  const [secrets, setSecrets] = useState<SecretSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<SecretSummary[]>([]);
  const [pageIndex, setPageIndex] = useState(1);
  const pageSize = 20;

  const load = async () => {
    setLoading(true);
    try {
      const r = await runOp<{ SecretList?: SecretSummary[] }>("secretsmanager", "ListSecrets", {}, true);
      setSecrets(r.result.SecretList ?? []);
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
      { text: "Secrets Manager", href: href(["secretsmanager"]) },
      { text: "Secrets", href: href(["secretsmanager"]) },
    ]);
    load();
  }, [setBreadcrumbs]);

  const filtered = useMemo(
    () => (secrets ?? []).filter((s) => s.Name.toLowerCase().includes(filter.trim().toLowerCase())),
    [secrets, filter],
  );
  const paged = filtered.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);
  const single = selected.length === 1 ? selected[0] : null;

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} secret(s)?`, message: "Secrets will be deleted immediately (ForceDeleteWithoutRecovery).", confirmLabel: "Delete", danger: true }))) {
      return;
    }
    try {
      for (const s of selected) {
        await runOp("secretsmanager", "DeleteSecret", { SecretId: s.Name, ForceDeleteWithoutRecovery: true });
      }
      notify({ type: "success", header: `Deleted ${selected.length} secret(s)` });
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
            description="Store, retrieve, and manage database credentials, API keys, and other secrets."
            info={
              <Link
                variant="info"
                onFollow={() => openHelp("AWS Secrets Manager", <Box variant="p">Secrets are stored locally in the AWS Emulator memory. Use the Store a new secret wizard to create key/value or plaintext secrets.</Box>)}
              >
                Info
              </Link>
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={load} />
                <Button disabled={!single} onClick={() => single && navigate(["secretsmanager", single.Name])}>
                  Retrieve secret
                </Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(["secretsmanager"], { action: "create" })}>
                  Store a new secret
                </Button>
              </SpaceBetween>
            }
          >
            Secrets
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="Name"
        loading={loading && !secrets}
        items={paged}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find secrets by name"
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
          { id: "name", header: "Secret name", cell: (s) => <Link href={href(["secretsmanager", s.Name])}>{s.Name}</Link> },
          { id: "desc", header: "Description", cell: (s) => s.Description || "-" },
          { id: "changed", header: "Last changed", cell: (s) => formatDate(s.LastChangedDate) },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No secrets</Box>
              <Box variant="p" color="inherit">You don't have any secrets stored in this region.</Box>
              <Button onClick={() => navigate(["secretsmanager"], { action: "create" })}>Store a new secret</Button>
            </SpaceBetween>
          </Box>
        }
      />
    </SpaceBetween>
  );
}

function StoreSecretWizard({ onCreated }: { onCreated: (name: string) => void }) {
  const { notify, setBreadcrumbs } = useConsole();
  const [step, setStep] = useState(0);
  const [secretType, setSecretType] = useState<"other" | "rds">("other");
  const [valueMode, setValueMode] = useState<"kv" | "plaintext">("kv");
  const [kvPairs, setKvPairs] = useState<{ key: string; value: string }[]>([{ key: "DB_PASSWORD", value: "" }]);
  const [plaintext, setPlaintext] = useState('{\n  "api_key": "replace-me"\n}');
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [tagKey, setTagKey] = useState("");
  const [tagValue, setTagValue] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Secrets Manager", href: href(["secretsmanager"]) },
      { text: "Store a new secret", href: href(["secretsmanager"], { action: "create" }) },
    ]);
  }, [setBreadcrumbs]);

  const secretString = useMemo(() => {
    if (valueMode === "plaintext") return plaintext;
    const obj: Record<string, string> = {};
    for (const row of kvPairs) if (row.key.trim()) obj[row.key.trim()] = row.value;
    return JSON.stringify(obj, null, 2);
  }, [valueMode, kvPairs, plaintext]);

  const submit = async () => {
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const params: Record<string, unknown> = {
        Name: name.trim(),
        Description: description || undefined,
        SecretString: secretString,
      };
      if (tagKey.trim()) params.Tags = [{ Key: tagKey.trim(), Value: tagValue }];
      await runOp("secretsmanager", "CreateSecret", params);
      notify({ type: "success", header: `Secret "${name.trim()}" stored` });
      onCreated(name.trim());
    } catch (e) {
      notify({ type: "error", header: "Failed to store secret", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Wizard
      activeStepIndex={step}
      onNavigate={({ detail }) => setStep(detail.requestedStepIndex)}
      onCancel={() => navigate(["secretsmanager"])}
      onSubmit={submit}
      isLoadingNextStep={submitting}
      i18nStrings={{
        stepNumberLabel: (n) => `Step ${n}`,
        collapsedStepsLabel: (n, t) => `Step ${n} of ${t}`,
        cancelButton: "Cancel",
        previousButton: "Previous",
        nextButton: "Next",
        submitButton: "Store",
        optional: "optional",
      }}
      steps={[
        {
          title: "Choose secret type",
          content: (
            <Container header={<Header variant="h2">Secret type</Header>}>
              <Tiles
                value={secretType}
                onChange={({ detail }) => setSecretType(detail.value as "other" | "rds")}
                items={[
                  { value: "other", label: "Other type of secret", description: "API keys, tokens, app configuration, or custom JSON." },
                  { value: "rds", label: "Credentials for Amazon RDS database", description: "Username, password, host, and port for a database." },
                ]}
              />
            </Container>
          ),
        },
        {
          title: "Key/value pairs or plaintext",
          content: (
            <Container header={<Header variant="h2">Secret value</Header>}>
              <SpaceBetween size="m">
                <Tabs
                  activeTabId={valueMode}
                  onChange={({ detail }) => setValueMode(detail.activeTabId as "kv" | "plaintext")}
                  tabs={[
                    {
                      id: "kv",
                      label: "Key/value",
                      content: (
                        <SpaceBetween size="s">
                          {kvPairs.map((pair, idx) => (
                            <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 8 }}>
                              <Input
                                value={pair.key}
                                placeholder="Key"
                                onChange={({ detail }) => {
                                  const next = [...kvPairs];
                                  next[idx] = { ...next[idx], key: detail.value };
                                  setKvPairs(next);
                                }}
                              />
                              <Input
                                value={pair.value}
                                placeholder="Value"
                                onChange={({ detail }) => {
                                  const next = [...kvPairs];
                                  next[idx] = { ...next[idx], value: detail.value };
                                  setKvPairs(next);
                                }}
                              />
                              <Button
                                iconName="remove"
                                onClick={() => setKvPairs(kvPairs.filter((_, i) => i !== idx))}
                              />
                            </div>
                          ))}
                          <Button onClick={() => setKvPairs([...kvPairs, { key: "", value: "" }])}>
                            Add row
                          </Button>
                        </SpaceBetween>
                      ),
                    },
                    {
                      id: "plaintext",
                      label: "Plaintext",
                      content: (
                        <FormField label="Plaintext / JSON value">
                          <Textarea rows={10} value={plaintext} onChange={({ detail }) => setPlaintext(detail.value)} spellcheck={false} />
                        </FormField>
                      ),
                    },
                  ]}
                />
              </SpaceBetween>
            </Container>
          ),
        },
        {
          title: "Configure secret",
          content: (
            <Container header={<Header variant="h2">Secret name and description</Header>}>
              <SpaceBetween size="m">
                <FormField label="Secret name" description="Example: prod/app/database">
                  <Input value={name} onChange={({ detail }) => setName(detail.value)} placeholder="my-app/config" />
                </FormField>
                <FormField label="Description (optional)">
                  <Input value={description} onChange={({ detail }) => setDescription(detail.value)} />
                </FormField>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <FormField label="Tag key (optional)">
                    <Input value={tagKey} onChange={({ detail }) => setTagKey(detail.value)} placeholder="env" />
                  </FormField>
                  <FormField label="Tag value (optional)">
                    <Input value={tagValue} onChange={({ detail }) => setTagValue(detail.value)} placeholder="local" />
                  </FormField>
                </div>
              </SpaceBetween>
            </Container>
          ),
        },
        {
          title: "Review",
          content: (
            <Container header={<Header variant="h2">Review and store</Header>}>
              <SpaceBetween size="m">
                <KeyValuePairs
                  columns={2}
                  items={[
                    { label: "Secret name", value: name || "-" },
                    { label: "Type", value: secretType === "rds" ? "RDS credentials" : "Other secret" },
                    { label: "Description", value: description || "-" },
                    { label: "Tag", value: tagKey ? `${tagKey}=${tagValue}` : "-" },
                  ]}
                />
                <FormField label="Secret value preview">
                  <pre className="aws-code-block">{secretString}</pre>
                </FormField>
              </SpaceBetween>
            </Container>
          ),
        },
      ]}
    />
  );
}

function SecretDetail({ name }: { name: string }) {
  const { notify, copyToClipboard, setBreadcrumbs, region, endpoint } = useConsole();
  const [meta, setMeta] = useState<SecretSummary | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [secretValue, setSecretValue] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const loadMeta = async () => {
    try {
      const r = await runOp<SecretSummary>("secretsmanager", "DescribeSecret", { SecretId: name });
      setMeta(r.result);
    } catch (e) {
      notify({ type: "error", header: "Failed to describe secret", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Secrets Manager", href: href(["secretsmanager"]) },
      { text: name, href: href(["secretsmanager", name]) },
    ]);
    loadMeta();
  }, [name, setBreadcrumbs]);

  const toggleReveal = async () => {
    if (revealed) {
      setRevealed(false);
      return;
    }
    try {
      const r = await runOp<{ SecretString?: string }>("secretsmanager", "GetSecretValue", { SecretId: name });
      const val = r.result.SecretString ?? "";
      setSecretValue(val);
      setDraft(val);
      setRevealed(true);
    } catch (e) {
      notify({ type: "error", header: "Failed to retrieve secret value", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      await runOp("secretsmanager", "PutSecretValue", { SecretId: name, SecretString: draft });
      setSecretValue(draft);
      setEditing(false);
      notify({ type: "success", header: `Secret "${name}" updated` });
      loadMeta();
    } catch (e) {
      notify({ type: "error", header: "Failed to update secret", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const deleteSecret = async () => {
    if (!(await confirmDialog({ title: `Delete secret "${name}"?`, message: "This removes the secret immediately from the emulator.", confirmLabel: "Delete", danger: true }))) return;
    await runOp("secretsmanager", "DeleteSecret", { SecretId: name, ForceDeleteWithoutRecovery: true });
    notify({ type: "success", header: `Secret "${name}" deleted` });
    navigate(["secretsmanager"]);
  };

  const phpSnippet = `use Aws\\SecretsManager\\SecretsManagerClient;

$client = new SecretsManagerClient([
    'version'  => 'latest',
    'region'   => '${region}',
    'endpoint' => '${endpoint}',
]);

$result = $client->getSecretValue(['SecretId' => '${name}']);
$secret = json_decode($result['SecretString'], true);`;

  const nodeSnippet = `import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";

const client = new SecretsManagerClient({
  region: "${region}",
  endpoint: "${endpoint}",
});

const res = await client.send(new GetSecretValueCommand({ SecretId: "${name}" }));
console.log(res.SecretString);`;

  const pythonSnippet = `import boto3

client = boto3.client(
    "secretsmanager",
    region_name="${region}",
    endpoint_url="${endpoint}",
)

resp = client.get_secret_value(SecretId="${name}")
print(resp["SecretString"])`;

  const cliSnippet = `aws secretsmanager get-secret-value \\
  --secret-id "${name}" \\
  --region "${region}" \\
  --endpoint-url "${endpoint}"`;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            {meta?.ARN && (
              <Button iconName="copy" onClick={() => copyToClipboard("Secret ARN", meta.ARN)}>Copy ARN</Button>
            )}
            <Button onClick={deleteSecret}>Delete</Button>
          </SpaceBetween>
        }
      >
        {name}
      </Header>

      <Container header={<Header variant="h2">Secret details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: "Secret name", value: name },
            { label: "Secret ARN", value: <span className="mono">{meta?.ARN ?? "-"}</span> },
            { label: "Description", value: meta?.Description || "-" },
            { label: "Last changed", value: formatDate(meta?.LastChangedDate) },
            { label: "Region", value: region },
          ]}
        />
      </Container>

      <Container
        header={
          <Header
            variant="h2"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {revealed && !editing && (
                  <Button onClick={() => setEditing(true)}>Edit</Button>
                )}
                <Button variant="primary" onClick={toggleReveal}>
                  {revealed ? "Hide secret value" : "Retrieve secret value"}
                </Button>
              </SpaceBetween>
            }
          >
            Secret value
          </Header>
        }
      >
        {!revealed ? (
          <Box color="text-body-secondary">
            Click <strong>Retrieve secret value</strong> to decrypt and inspect the secret.
          </Box>
        ) : editing ? (
          <SpaceBetween size="s">
            <Textarea rows={8} value={draft} onChange={({ detail }) => setDraft(detail.value)} spellcheck={false} />
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="primary" loading={saving} onClick={saveEdit}>Save</Button>
              <Button variant="link" onClick={() => setEditing(false)}>Cancel</Button>
            </SpaceBetween>
          </SpaceBetween>
        ) : (
          <pre className="aws-code-block">{secretValue}</pre>
        )}
      </Container>

      <Container header={<Header variant="h2">Sample code</Header>}>
        <Tabs
          tabs={[
            { id: "php", label: "PHP / Laravel", content: <SnippetBox label="PHP snippet" code={phpSnippet} onCopy={copyToClipboard} /> },
            { id: "node", label: "Node.js", content: <SnippetBox label="Node.js snippet" code={nodeSnippet} onCopy={copyToClipboard} /> },
            { id: "python", label: "Python", content: <SnippetBox label="Python snippet" code={pythonSnippet} onCopy={copyToClipboard} /> },
            { id: "cli", label: "AWS CLI", content: <SnippetBox label="AWS CLI command" code={cliSnippet} onCopy={copyToClipboard} /> },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

function SnippetBox({ label, code, onCopy }: { label: string; code: string; onCopy: (l: string, t: string) => void }) {
  return (
    <SpaceBetween size="xs">
      <Box float="right">
        <Button iconName="copy" onClick={() => onCopy(label, code)}>Copy</Button>
      </Box>
      <pre className="aws-code-block">{code}</pre>
    </SpaceBetween>
  );
}
