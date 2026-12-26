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
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, runOp } from "../api";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { href, navigate } from "../router";

type SearchService = "es" | "opensearch";

interface DomainSummary {
  DomainName: string;
  EngineType?: string;
}

interface DomainStatus {
  DomainId?: string;
  DomainName: string;
  ARN?: string;
  Endpoint?: string;
  EngineVersion?: string;
  Created?: boolean;
  Deleted?: boolean;
  Processing?: boolean;
  DomainProcessingStatus?: string;
  ClusterConfig?: Record<string, unknown>;
  ElasticsearchClusterConfig?: Record<string, unknown>;
  [k: string]: unknown;
}

const META = {
  es: {
    route: "es",
    label: "Elasticsearch Service",
    fullName: "Amazon Elasticsearch Service",
    createOp: "CreateElasticsearchDomain",
    describeOp: "DescribeElasticsearchDomain",
    deleteOp: "DeleteElasticsearchDomain",
    engineVersions: [
      { value: "", label: "Emulator default" },
      { value: "Elasticsearch_7.10", label: "Elasticsearch 7.10" },
      { value: "Elasticsearch_7.9", label: "Elasticsearch 7.9" },
      { value: "OpenSearch_1.3", label: "OpenSearch 1.3" },
    ],
  },
  opensearch: {
    route: "opensearch",
    label: "OpenSearch Service",
    fullName: "Amazon OpenSearch Service",
    createOp: "CreateDomain",
    describeOp: "DescribeDomain",
    deleteOp: "DeleteDomain",
    engineVersions: [
      { value: "", label: "Emulator default (OpenSearch 3.9)" },
      { value: "OpenSearch_2.17", label: "OpenSearch 2.17" },
      { value: "OpenSearch_2.11", label: "OpenSearch 2.11" },
      { value: "Elasticsearch_7.10", label: "Elasticsearch 7.10" },
    ],
  },
} as const;

export function OpenSearch({ service, segments }: { service: SearchService; segments: string[] }) {
  if (segments[0]) {
    return <DomainDetail service={service} domainName={decodeURIComponent(segments[0])} />;
  }
  return <DomainsList service={service} />;
}

function DomainsList({ service }: { service: SearchService }) {
  const meta = META[service];
  const { notify, copyToClipboard, setBreadcrumbs, openHelp } = useConsole();
  const [domains, setDomains] = useState<DomainStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<DomainStatus[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [domainName, setDomainName] = useState("");
  const [engineVersion, setEngineVersion] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await runOp<{ DomainNames?: DomainSummary[] }>(service, "ListDomainNames", {});
      const list = r.result.DomainNames ?? [];
      const detailed = await Promise.all(
        list.map(async (item) => {
          try {
            const d = await runOp<{ DomainStatus?: DomainStatus }>(service, meta.describeOp, { DomainName: item.DomainName });
            return d.result.DomainStatus ?? { DomainName: item.DomainName };
          } catch {
            return { DomainName: item.DomainName, EngineVersion: item.EngineType };
          }
        }),
      );
      setDomains(detailed);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [service, meta.describeOp]);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: meta.fullName, href: href([meta.route]) },
      { text: "Domains", href: href([meta.route]) },
    ]);
    load();
  }, [meta.fullName, meta.route, setBreadcrumbs, load]);

  const filtered = useMemo(
    () => domains.filter((d) => d.DomainName.toLowerCase().includes(filter.trim().toLowerCase())),
    [domains, filter],
  );
  const single = selected.length === 1 ? selected[0] : null;

  const createDomain = async () => {
    const clean = domainName.trim();
    if (!clean) return;
    setCreating(true);
    try {
      const params: Record<string, unknown> = { DomainName: clean };
      if (engineVersion) params.EngineVersion = engineVersion;
      await runOp(service, meta.createOp, params);
      notify({ type: "success", header: `Domain "${clean}" created` });
      setDomainName("");
      setEngineVersion("");
      setShowCreate(false);
      await load();
    } catch (e) {
      notify({ type: "error", header: "Create domain failed", content: e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} domain(s)?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const d of selected) {
        await runOp(service, meta.deleteOp, { DomainName: d.DomainName });
      }
      notify({ type: "success", header: `Deleted ${selected.length} domain(s)` });
      setSelected([]);
      await load();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      <Alert type="info" header="Control-plane emulation">
        O <strong>aws-emulator</strong> emula o ciclo de vida dos domínios (<code>{meta.createOp}</code>, <code>{meta.describeOp}</code>, <code>ListDomainNames</code>, <code>{meta.deleteOp}</code>), ARNs e metadados — mas <strong>não sobe um motor de busca Lucene/OpenSearch real</strong> para indexação HTTP em memória.
      </Alert>

      {error && <Alert type="error">{error}</Alert>}

      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            description={`Manage ${meta.fullName} domains in this region.`}
            info={
              <Link
                variant="info"
                onFollow={() =>
                  openHelp(
                    meta.fullName,
                    <SpaceBetween size="s">
                      <Box variant="p">
                        This console manages domain records directly via <code>{service}</code> APIs on the local emulator.
                      </Box>
                      <Box variant="p">
                        Some legacy sub-APIs (like cross-cluster search or reserved instances) return <code>501 NotImplemented</code> in the emulator.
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
                <Button iconName="refresh" onClick={load} />
                <Button iconName="copy" disabled={!single?.ARN} onClick={() => single?.ARN && copyToClipboard("Domain ARN", single.ARN)}>
                  Copy ARN
                </Button>
                <Button disabled={!single} onClick={() => single && navigate([meta.route, single.DomainName])}>
                  Open
                </Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>
                  Delete
                </Button>
                <Button href={href(["svc", service], { tab: "operations" })}>
                  All operations
                </Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>
                  Create domain
                </Button>
              </SpaceBetween>
            }
          >
            Domains
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="DomainName"
        loading={loading && !domains.length}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find domains by name"
            onChange={({ detail }) => setFilter(detail.filteringText)}
          />
        }
        columnDefinitions={[
          {
            id: "name",
            header: "Domain name",
            cell: (d) => <Link href={href([meta.route, d.DomainName])}>{d.DomainName}</Link>,
          },
          {
            id: "status",
            header: "Status",
            cell: (d) => {
              const st = d.DomainProcessingStatus ?? (d.Processing ? "Creating" : "Active");
              return (
                <StatusIndicator type={st.toLowerCase() === "active" ? "success" : d.Deleted ? "stopped" : "in-progress"}>
                  {st}
                </StatusIndicator>
              );
            },
          },
          {
            id: "engine",
            header: "Engine version",
            cell: (d) => d.EngineVersion ?? "-",
          },
          {
            id: "endpoint",
            header: "Endpoint",
            cell: (d) => (d.Endpoint ? <span className="mono">{d.Endpoint}</span> : "-"),
          },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No domains</Box>
              <Box variant="p" color="text-body-secondary">
                No {meta.label} domains exist in this region yet.
              </Box>
              <Button variant="primary" onClick={() => setShowCreate(true)}>Create domain</Button>
            </SpaceBetween>
          </Box>
        }
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header={`Create ${meta.label} domain`}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!domainName.trim()} onClick={createDomain}>
                Create domain
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Domain name" description="Lowercase letters, numbers, and hyphens (3–28 chars). Example: catalog-search">
            <Input value={domainName} onChange={({ detail }) => setDomainName(detail.value)} placeholder="my-search-domain" />
          </FormField>
          <FormField label="Engine version (optional)">
            <Select
              selectedOption={meta.engineVersions.find((o) => o.value === engineVersion) ?? meta.engineVersions[0]}
              onChange={({ detail }) => setEngineVersion(detail.selectedOption.value ?? "")}
              options={[...meta.engineVersions]}
            />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function DomainDetail({ service, domainName }: { service: SearchService; domainName: string }) {
  const meta = META[service];
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const [domain, setDomain] = useState<DomainStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await runOp<{ DomainStatus?: DomainStatus }>(service, meta.describeOp, { DomainName: domainName });
      setDomain(r.result.DomainStatus ?? null);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [service, meta.describeOp, domainName]);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: meta.fullName, href: href([meta.route]) },
      { text: domainName, href: href([meta.route, domainName]) },
    ]);
    load();
  }, [meta.fullName, meta.route, domainName, setBreadcrumbs, load]);

  const remove = async () => {
    if (!(await confirmDialog({ title: `Delete domain "${domainName}"?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      await runOp(service, meta.deleteOp, { DomainName: domainName });
      notify({ type: "success", header: `Domain "${domainName}" deleted` });
      navigate([meta.route]);
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" onClick={load} />
            {domain?.ARN && <Button iconName="copy" onClick={() => copyToClipboard("Domain ARN", domain.ARN!)}>Copy ARN</Button>}
            {domain?.Endpoint && <Button iconName="copy" onClick={() => copyToClipboard("Endpoint", domain.Endpoint!)}>Copy endpoint</Button>}
            <Button onClick={remove}>Delete</Button>
          </SpaceBetween>
        }
      >
        {domainName}
      </Header>

      {error && <Alert type="error">{error}</Alert>}

      {domain && (
        <>
          <Container header={<Header variant="h2">General information</Header>}>
            <KeyValuePairs
              columns={3}
              items={[
                { label: "Domain name", value: domain.DomainName },
                {
                  label: "Processing status",
                  value: (
                    <StatusIndicator type={domain.DomainProcessingStatus === "Active" ? "success" : "in-progress"}>
                      {domain.DomainProcessingStatus ?? (domain.Processing ? "Creating" : "Active")}
                    </StatusIndicator>
                  ),
                },
                { label: "Engine version", value: domain.EngineVersion ?? "-" },
                { label: "Domain ID", value: <span className="mono">{domain.DomainId ?? "-"}</span> },
                { label: "ARN", value: <span className="mono">{domain.ARN ?? "-"}</span> },
                { label: "Endpoint", value: <span className="mono">{domain.Endpoint ?? "(pending / not exposed)"}</span> },
              ]}
            />
          </Container>

          <Container header={<Header variant="h2">Raw configuration JSON</Header>}>
            <Json value={domain} maxHeight={420} />
          </Container>
        </>
      )}

      {!loading && !domain && !error && (
        <Alert type="warning">Domain not found.</Alert>
      )}
    </SpaceBetween>
  );
}
