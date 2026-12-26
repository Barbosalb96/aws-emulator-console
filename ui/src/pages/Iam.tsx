import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Select from "@cloudscape-design/components/select";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useEffect, useMemo, useState } from "react";
import { ApiError, runOp, useApi } from "../api";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { formatDate, parseJson, pretty } from "../lib/format";
import { href, navigate } from "../router";

interface Role {
  RoleName: string;
  Arn: string;
  CreateDate: string;
  AssumeRolePolicyDocument: unknown;
  InlinePolicies: Record<string, unknown>;
}

export function Iam({ segments }: { segments: string[] }) {
  const section = segments[0] ?? "roles";
  const roles = useApi<Role[]>("/iam/roles");

  if (section === "users") return <GenericIamSection title="Users" op="ListUsers" />;
  if (section === "groups") return <GenericIamSection title="User groups" op="ListGroups" />;
  if (section === "policies") return <GenericIamSection title="Policies" op="ListPolicies" />;
  if (section === "simulator") return <PolicySimulator roles={roles.data ?? []} />;
  if (section === "roles" && segments[1]) {
    const found = roles.data?.find((r) => r.RoleName === segments[1]);
    return <RoleDetail roleName={segments[1]} role={found ?? null} onReload={roles.reload} />;
  }
  return <RolesList roles={roles} />;
}

function GenericIamSection({ title, op }: { title: string; op: string }) {
  const { setBreadcrumbs } = useConsole();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "IAM", href: href(["iam"]) },
      { text: title, href: href(["iam", title.toLowerCase().replace("user ", "")]) },
    ]);
    setLoading(true);
    runOp("iam", op, {}, true)
      .then((r) => {
        const list = Object.values(r.result).find((v) => Array.isArray(v)) as Record<string, unknown>[] | undefined;
        setRows(list ?? []);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message))
      .finally(() => setLoading(false));
  }, [op, title, setBreadcrumbs]);

  const cols = rows.length ? Object.keys(rows[0]).slice(0, 5) : [];

  return (
    <SpaceBetween size="l">
      {error && <Alert type="error">{error}</Alert>}
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${rows.length})`}
            actions={<Button href={href(["svc", "iam"], { tab: "operations" })}>All IAM operations</Button>}
          >
            {title}
          </Header>
        }
        loading={loading}
        items={rows}
        columnDefinitions={cols.map((c) => ({
          id: c,
          header: c,
          cell: (row: Record<string, unknown>) => String(row[c] ?? "-"),
        }))}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No {title.toLowerCase()} yet.</Box>}
      />
    </SpaceBetween>
  );
}

function RolesList({ roles }: { roles: ReturnType<typeof useApi<Role[]>> }) {
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Role[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [trustDoc, setTrustDoc] = useState(
    JSON.stringify(
      {
        Version: "2012-10-17",
        Statement: [{ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" }],
      },
      null,
      2,
    ),
  );
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "IAM", href: href(["iam"]) },
      { text: "Roles", href: href(["iam", "roles"]) },
    ]);
  }, [setBreadcrumbs]);

  const filtered = useMemo(
    () => (roles.data ?? []).filter((r) => r.RoleName.toLowerCase().includes(filter.trim().toLowerCase())),
    [roles.data, filter],
  );
  const single = selected.length === 1 ? selected[0] : null;

  const createRole = async () => {
    const parsed = parseJson(trustDoc);
    if (!parsed.ok || !roleName.trim()) return;
    setCreating(true);
    try {
      await runOp("iam", "CreateRole", { RoleName: roleName.trim(), AssumeRolePolicyDocument: trustDoc });
      notify({ type: "success", header: `Role "${roleName.trim()}" created` });
      setRoleName("");
      setShowCreate(false);
      roles.reload();
    } catch (e) {
      notify({ type: "error", header: "Failed to create role", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} role(s)?`, message: "This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const r of selected) {
        await runOp("iam", "DeleteRole", { RoleName: r.RoleName });
      }
      notify({ type: "success", header: `Deleted ${selected.length} role(s)` });
      setSelected([]);
      roles.reload();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      {roles.error && <Alert type="error">{roles.error}</Alert>}
      <Alert type="info">
        The emulator enforces execution-role policies for supported service-to-service calls such as Lambda and Step Functions.
      </Alert>
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={roles.reload} />
                <Button iconName="copy" disabled={!single} onClick={() => single && copyToClipboard("Role ARN", single.Arn)}>
                  Copy ARN
                </Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create role</Button>
              </SpaceBetween>
            }
          >
            Roles
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="Arn"
        loading={roles.loading && !roles.data}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Search roles"
            onChange={({ detail }) => setFilter(detail.filteringText)}
            countText={`${filtered.length} matches`}
          />
        }
        columnDefinitions={[
          { id: "name", header: "Role name", cell: (r) => <Link href={href(["iam", "roles", r.RoleName])}>{r.RoleName}</Link> },
          { id: "trust", header: "Trusted entities", cell: (r) => trusted(r.AssumeRolePolicyDocument) || "-" },
          { id: "policies", header: "Inline policies", cell: (r) => Object.keys(r.InlinePolicies).join(", ") || "-" },
          { id: "created", header: "Creation time", cell: (r) => formatDate(r.CreateDate) },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No IAM roles yet.</Box>}
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create role"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!roleName.trim()} onClick={createRole}>Create role</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Role name">
            <Input value={roleName} onChange={({ detail }) => setRoleName(detail.value)} placeholder="my-execution-role" />
          </FormField>
          <FormField label="Trust policy (JSON)">
            <Textarea rows={10} value={trustDoc} onChange={({ detail }) => setTrustDoc(detail.value)} spellcheck={false} />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function RoleDetail({ roleName, role, onReload }: { roleName: string; role: Role | null; onReload: () => void }) {
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const [tab, setTab] = useState("permissions");
  const [trustDraft, setTrustDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "IAM", href: href(["iam"]) },
      { text: "Roles", href: href(["iam", "roles"]) },
      { text: roleName, href: href(["iam", "roles", roleName]) },
    ]);
  }, [roleName, setBreadcrumbs]);

  useEffect(() => {
    if (role?.AssumeRolePolicyDocument) {
      setTrustDraft(pretty(role.AssumeRolePolicyDocument));
    }
  }, [role?.AssumeRolePolicyDocument]);

  const saveTrust = async () => {
    const parsed = parseJson(trustDraft);
    if (!parsed.ok) return;
    setSaving(true);
    try {
      await runOp("iam", "UpdateAssumeRolePolicy", { RoleName: roleName, PolicyDocument: trustDraft });
      notify({ type: "success", header: "Trust policy updated" });
      onReload();
    } catch (e) {
      notify({ type: "error", header: "Update failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            {role && <Button iconName="copy" onClick={() => copyToClipboard("Role ARN", role.Arn)}>Copy ARN</Button>}
            <Button
              onClick={async () => {
                if (!(await confirmDialog({ title: `Delete role "${roleName}"?`, confirmLabel: "Delete", danger: true }))) return;
                await runOp("iam", "DeleteRole", { RoleName: roleName });
                notify({ type: "success", header: `Role "${roleName}" deleted` });
                onReload();
                navigate(["iam", "roles"]);
              }}
            >
              Delete
            </Button>
          </SpaceBetween>
        }
      >
        {roleName}
      </Header>

      <Container header={<Header variant="h2">Summary</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: "Role name", value: roleName },
            { label: "ARN", value: <span className="mono">{role?.Arn ?? "-"}</span> },
            { label: "Creation time", value: formatDate(role?.CreateDate) },
          ]}
        />
      </Container>

      <Tabs
        activeTabId={tab}
        onChange={({ detail }) => setTab(detail.activeTabId)}
        tabs={[
          {
            id: "permissions",
            label: "Permissions",
            content: (
              <Container header={<Header variant="h2">Inline policies</Header>}>
                <Json value={role?.InlinePolicies ?? {}} />
              </Container>
            ),
          },
          {
            id: "trust",
            label: "Trust relationships",
            content: (
              <Container
                header={
                  <Header
                    variant="h2"
                    actions={<Button variant="primary" loading={saving} onClick={saveTrust}>Update trust policy</Button>}
                  >
                    Trusted entities (AssumeRolePolicyDocument)
                  </Header>
                }
              >
                <Textarea rows={12} value={trustDraft} onChange={({ detail }) => setTrustDraft(detail.value)} spellcheck={false} />
              </Container>
            ),
          },
          {
            id: "tags",
            label: "Tags",
            content: (
              <Container header={<Header variant="h2">Tags</Header>}>
                <Box color="text-body-secondary">Manage tags via IAM API operations (ListRoleTags / TagRole).</Box>
              </Container>
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}

function wildcardMatch(pattern: string, value: string): boolean {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i").test(value);
}

interface SimResult {
  allowed: boolean;
  reason: string;
  policyName?: string;
  statement?: Record<string, unknown>;
}

function evaluateInlinePolicies(role: Role | undefined, action: string, resource: string): SimResult {
  if (!role) return { allowed: false, reason: "Select a role to simulate." };
  let matchedAllow: SimResult | null = null;

  for (const [policyName, rawDoc] of Object.entries(role.InlinePolicies ?? {})) {
    let doc: { Statement?: Record<string, unknown>[] } = {};
    try {
      doc = typeof rawDoc === "string" ? JSON.parse(decodeURIComponent(rawDoc)) : (rawDoc as any);
    } catch {
      continue;
    }
    for (const stmt of doc.Statement ?? []) {
      const actions = ([] as string[]).concat((stmt.Action as any) ?? []);
      const resources = ([] as string[]).concat((stmt.Resource as any) ?? ["*"]);
      const actionHit = actions.some((p) => wildcardMatch(String(p), action));
      const resHit = resources.some((p) => wildcardMatch(String(p), resource));
      if (!actionHit || !resHit) continue;
      if (String(stmt.Effect).toLowerCase() === "deny") {
        return {
          allowed: false,
          reason: `Explicitly denied by inline policy "${policyName}".`,
          policyName,
          statement: stmt,
        };
      }
      if (String(stmt.Effect).toLowerCase() === "allow" && !matchedAllow) {
        matchedAllow = {
          allowed: true,
          reason: `Allowed by inline policy "${policyName}".`,
          policyName,
          statement: stmt,
        };
      }
    }
  }

  return matchedAllow ?? {
    allowed: false,
    reason: "Implicit deny: no Allow statement in this role's inline policies matched the action and resource.",
  };
}

const COMMON_ACTIONS = [
  "s3:GetObject",
  "s3:PutObject",
  "s3:DeleteObject",
  "sqs:SendMessage",
  "sqs:ReceiveMessage",
  "sqs:DeleteQueue",
  "secretsmanager:GetSecretValue",
  "dynamodb:PutItem",
  "lambda:InvokeFunction",
];

function PolicySimulator({ roles }: { roles: Role[] }) {
  const { setBreadcrumbs } = useConsole();
  const [roleName, setRoleName] = useState<string>(roles[0]?.RoleName ?? "");
  const [action, setAction] = useState("s3:GetObject");
  const [resource, setResource] = useState("*");
  const [result, setResult] = useState<SimResult | null>(null);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "IAM", href: href(["iam"]) },
      { text: "Policy Simulator", href: href(["iam", "simulator"]) },
    ]);
  }, [setBreadcrumbs]);

  useEffect(() => {
    if (!roleName && roles.length) setRoleName(roles[0].RoleName);
  }, [roles, roleName]);

  const role = roles.find((r) => r.RoleName === roleName);

  const runSim = () => {
    setResult(evaluateInlinePolicies(role, action.trim(), resource.trim() || "*"));
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="Test whether a role's inline IAM policies allow or deny an action on a resource ARN."
      >
        IAM Policy Simulator
      </Header>

      <Container
        header={
          <Header
            variant="h2"
            actions={<Button variant="primary" disabled={!role} onClick={runSim}>Run simulation</Button>}
          >
            Simulation parameters
          </Header>
        }
      >
        <SpaceBetween size="m">
          <FormField label="IAM Role">
            <Select
              selectedOption={role ? { value: role.RoleName, label: role.RoleName } : null}
              onChange={({ detail }) => setRoleName(detail.selectedOption.value ?? "")}
              placeholder="Select a role"
              options={roles.map((r) => ({ value: r.RoleName, label: r.RoleName }))}
            />
          </FormField>
          <FormField label="Action">
            <SpaceBetween size="xs">
              <Input value={action} onChange={({ detail }) => setAction(detail.value)} placeholder="s3:GetObject" />
              <SpaceBetween direction="horizontal" size="xxs">
                {COMMON_ACTIONS.map((a) => (
                  <Button key={a} onClick={() => setAction(a)}>{a}</Button>
                ))}
              </SpaceBetween>
            </SpaceBetween>
          </FormField>
          <FormField label="Resource ARN">
            <Input value={resource} onChange={({ detail }) => setResource(detail.value)} placeholder="*" />
          </FormField>
        </SpaceBetween>
      </Container>

      {result && (
        <Container
          header={
            <Header
              variant="h2"
              actions={
                <StatusIndicator type={result.allowed ? "success" : "error"}>
                  {result.allowed ? "Allowed" : "Denied"}
                </StatusIndicator>
              }
            >
              Simulation result
            </Header>
          }
        >
          <SpaceBetween size="m">
            <Alert type={result.allowed ? "success" : "error"}>{result.reason}</Alert>
            {result.statement && (
              <FormField label={`Matched statement (${result.policyName})`}>
                <Json value={result.statement} />
              </FormField>
            )}
          </SpaceBetween>
        </Container>
      )}
    </SpaceBetween>
  );
}

function trusted(doc: unknown): string {
  try {
    const parsed = typeof doc === "string" ? JSON.parse(decodeURIComponent(doc)) : doc;
    const statements = (parsed as { Statement?: { Principal?: { Service?: string | string[] } }[] })?.Statement ?? [];
    return statements.flatMap((s) => [s.Principal?.Service ?? []].flat()).map((s) => s.replace(".amazonaws.com", "")).join(", ");
  } catch {
    return "";
  }
}
