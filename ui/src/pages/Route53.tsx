import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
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
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, runOp } from "../api";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { href, navigate } from "../router";

interface HostedZone {
  Id: string;
  Name: string;
  ResourceRecordSetCount?: number;
  Config?: { Comment?: string; PrivateZone?: boolean };
}

interface RecordSet {
  Name: string;
  Type: string;
  TTL?: number;
  ResourceRecords?: { Value: string }[];
  AliasTarget?: { DNSName: string };
}

export function Route53({ segments }: { segments: string[] }) {
  if (segments[0]) {
    return <HostedZoneDetail zoneId={decodeURIComponent(segments[0])} />;
  }
  return <HostedZonesList />;
}

function HostedZonesList() {
  const { notify, copyToClipboard, setBreadcrumbs } = useConsole();
  const [zones, setZones] = useState<HostedZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<HostedZone[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [zoneName, setZoneName] = useState("");
  const [comment, setComment] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await runOp<{ HostedZones?: HostedZone[] }>("route53", "ListHostedZones", {});
      setZones(r.result.HostedZones ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon Route 53", href: href(["route53"]) },
      { text: "Hosted zones", href: href(["route53"]) },
    ]);
    load();
  }, [setBreadcrumbs, load]);

  const filtered = useMemo(
    () => zones.filter((z) => z.Name.toLowerCase().includes(filter.trim().toLowerCase()) || z.Id.toLowerCase().includes(filter.trim().toLowerCase())),
    [zones, filter],
  );
  const single = selected.length === 1 ? selected[0] : null;
  const cleanId = (id: string) => id.replace(/^\/hostedzone\//, "");

  const createZone = async () => {
    if (!zoneName.trim()) return;
    setCreating(true);
    try {
      await runOp("route53", "CreateHostedZone", {
        Name: zoneName.trim(),
        CallerReference: `ui-${Date.now()}`,
        HostedZoneConfig: comment.trim() ? { Comment: comment.trim() } : undefined,
      });
      notify({ type: "success", header: `Hosted zone "${zoneName.trim()}" created` });
      setZoneName("");
      setComment("");
      setShowCreate(false);
      await load();
    } catch (e) {
      notify({ type: "error", header: "Create failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} hosted zone(s)?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const z of selected) {
        await runOp("route53", "DeleteHostedZone", { Id: z.Id });
      }
      notify({ type: "success", header: `Deleted ${selected.length} hosted zone(s)` });
      setSelected([]);
      await load();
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
            description="DNS hosted zones and resource record sets."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={load} />
                <Button iconName="copy" disabled={!single} onClick={() => single && copyToClipboard("Zone ID", cleanId(single.Id))}>
                  Copy ID
                </Button>
                <Button disabled={!single} onClick={() => single && navigate(["route53", cleanId(single.Id)])}>Open</Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
                <Button href={href(["route53domains"])}>Registered domains</Button>
                <Button href={href(["svc", "route53"], { tab: "operations" })}>All operations</Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create hosted zone</Button>
              </SpaceBetween>
            }
          >
            Hosted zones
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="Id"
        loading={loading && !zones.length}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find hosted zones"
            onChange={({ detail }) => setFilter(detail.filteringText)}
          />
        }
        columnDefinitions={[
          { id: "name", header: "Domain name", cell: (z) => <Link href={href(["route53", cleanId(z.Id)])}>{z.Name}</Link> },
          { id: "type", header: "Type", cell: (z) => (z.Config?.PrivateZone ? "Private" : "Public") },
          { id: "count", header: "Record count", cell: (z) => z.ResourceRecordSetCount ?? "-" },
          { id: "id", header: "Hosted zone ID", cell: (z) => <span className="mono">{cleanId(z.Id)}</span> },
          { id: "comment", header: "Description", cell: (z) => z.Config?.Comment || "-" },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }}>
            <SpaceBetween size="xs">
              <Box variant="strong">No hosted zones</Box>
              <Button variant="primary" onClick={() => setShowCreate(true)}>Create hosted zone</Button>
            </SpaceBetween>
          </Box>
        }
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create hosted zone"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!zoneName.trim()} onClick={createZone}>Create hosted zone</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Domain name" description="Example: app.local or minhaempresa.com">
            <Input value={zoneName} onChange={({ detail }) => setZoneName(detail.value)} placeholder="example.com" />
          </FormField>
          <FormField label="Description (optional)">
            <Input value={comment} onChange={({ detail }) => setComment(detail.value)} placeholder="Local development DNS zone" />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function HostedZoneDetail({ zoneId }: { zoneId: string }) {
  const { notify, setBreadcrumbs } = useConsole();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [records, setRecords] = useState<RecordSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [recName, setRecName] = useState("");
  const [recType, setRecType] = useState("A");
  const [recTtl, setRecTtl] = useState("300");
  const [recValue, setRecValue] = useState("127.0.0.1");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [zRes, rRes] = await Promise.all([
        runOp<{ HostedZone?: HostedZone }>("route53", "GetHostedZone", { Id: zoneId }),
        runOp<{ ResourceRecordSets?: RecordSet[] }>("route53", "ListResourceRecordSets", { HostedZoneId: zoneId }),
      ]);
      setZone(zRes.result.HostedZone ?? null);
      setRecords(rRes.result.ResourceRecordSets ?? []);
    } finally {
      setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon Route 53", href: href(["route53"]) },
      { text: zone?.Name ?? zoneId, href: href(["route53", zoneId]) },
    ]);
    load();
  }, [zoneId, zone?.Name, setBreadcrumbs, load]);

  const upsertRecord = async () => {
    const baseName = zone?.Name ?? "";
    const fqdn = recName.trim() ? (recName.includes(".") ? recName.trim() : `${recName.trim()}.${baseName}`) : baseName;
    setSaving(true);
    try {
      await runOp("route53", "ChangeResourceRecordSets", {
        HostedZoneId: zoneId,
        ChangeBatch: {
          Changes: [
            {
              Action: "UPSERT",
              ResourceRecordSet: {
                Name: fqdn,
                Type: recType,
                TTL: Number(recTtl) || 300,
                ResourceRecords: [{ Value: recType === "TXT" && !recValue.startsWith('"') ? `"${recValue}"` : recValue }],
              },
            },
          ],
        },
      });
      notify({ type: "success", header: `Record ${fqdn} (${recType}) saved` });
      setShowCreate(false);
      setRecName("");
      await load();
    } catch (e) {
      notify({ type: "error", header: "Failed to save record", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const deleteRecord = async (rec: RecordSet) => {
    if (!(await confirmDialog({ title: `Delete ${rec.Type} record ${rec.Name}?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      await runOp("route53", "ChangeResourceRecordSets", {
        HostedZoneId: zoneId,
        ChangeBatch: { Changes: [{ Action: "DELETE", ResourceRecordSet: rec }] },
      });
      notify({ type: "success", header: `Deleted ${rec.Name}` });
      await load();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      <Header variant="h1" actions={<Button iconName="refresh" onClick={load} />}>
        {zone?.Name ?? zoneId}
      </Header>

      {zone && (
        <Container header={<Header variant="h2">Hosted zone details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: "Domain", value: zone.Name },
              { label: "Hosted zone ID", value: <span className="mono">{zoneId}</span> },
              { label: "Records", value: String(records.length) },
            ]}
          />
        </Container>
      )}

      <Table
        header={
          <Header
            variant="h2"
            counter={`(${records.length})`}
            actions={<Button variant="primary" onClick={() => setShowCreate(true)}>Create record</Button>}
          >
            Records
          </Header>
        }
        loading={loading}
        items={records}
        trackBy={(r) => `${r.Name}:${r.Type}`}
        columnDefinitions={[
          { id: "name", header: "Record name", cell: (r) => <span className="mono">{r.Name}</span> },
          { id: "type", header: "Type", cell: (r) => <Badge color="blue">{r.Type}</Badge> },
          { id: "ttl", header: "TTL", cell: (r) => r.TTL ?? "-" },
          {
            id: "val",
            header: "Value / Routing target",
            cell: (r) =>
              r.AliasTarget ? (
                <span className="mono">ALIAS → {r.AliasTarget.DNSName}</span>
              ) : (
                <span className="mono">{(r.ResourceRecords ?? []).map((v) => v.Value).join(", ") || "-"}</span>
              ),
          },
          {
            id: "act",
            header: "Actions",
            cell: (r) =>
              r.Type !== "SOA" && r.Type !== "NS" ? (
                <Button onClick={() => deleteRecord(r)}>Delete</Button>
              ) : null,
          },
        ]}
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create DNS record"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={saving} onClick={upsertRecord}>Create record</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Subdomain (empty for apex)" description={`Will be created under ${zone?.Name ?? ""}`}>
            <Input value={recName} onChange={({ detail }) => setRecName(detail.value)} placeholder="api" />
          </FormField>
          <FormField label="Record type">
            <Select
              selectedOption={{ value: recType, label: recType }}
              onChange={({ detail }) => setRecType(detail.selectedOption.value ?? "A")}
              options={["A", "AAAA", "CNAME", "TXT", "MX"].map((t) => ({ value: t, label: t }))}
            />
          </FormField>
          <FormField label="TTL (seconds)">
            <Input value={recTtl} onChange={({ detail }) => setRecTtl(detail.value)} />
          </FormField>
          <FormField label="Value">
            <Input value={recValue} onChange={({ detail }) => setRecValue(detail.value)} placeholder="127.0.0.1" />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

interface RegisteredDomain {
  DomainName: string;
  AutoRenew?: boolean;
  TransferLock?: boolean;
  Expiry?: string;
}

interface DomainOperation {
  OperationId: string;
  Status: string;
  Type: string;
  DomainName?: string;
  SubmittedDate?: string;
}

interface TldPrice {
  Name: string;
  RegistrationPrice?: { Price: number; Currency: string };
  RenewalPrice?: { Price: number; Currency: string };
  TransferPrice?: { Price: number; Currency: string };
}

export function Route53Domains() {
  const { notify, setBreadcrumbs } = useConsole();
  const [domains, setDomains] = useState<RegisteredDomain[]>([]);
  const [ops, setOps] = useState<DomainOperation[]>([]);
  const [prices, setPrices] = useState<TldPrice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkName, setCheckName] = useState("minhaloja-local.com");
  const [availResult, setAvailResult] = useState<{ Availability: string; Price?: { Price: number; Currency: string } } | null>(null);
  const [checking, setChecking] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [priceFilter, setPriceFilter] = useState("");
  const [email, setEmail] = useState("admin@example.com");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, oRes, pRes] = await Promise.all([
        runOp<{ Domains?: RegisteredDomain[] }>("route53domains", "ListDomains", {}),
        runOp<{ Operations?: DomainOperation[] }>("route53domains", "ListOperations", {}),
        runOp<{ Prices?: TldPrice[] }>("route53domains", "ListPrices", {}),
      ]);
      setDomains(dRes.result.Domains ?? []);
      setOps(oRes.result.Operations ?? []);
      setPrices(pRes.result.Prices ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Route 53 Domains", href: href(["route53domains"]) },
    ]);
    load();
  }, [setBreadcrumbs, load]);

  const checkAvailability = async () => {
    if (!checkName.trim()) return;
    setChecking(true);
    try {
      const r = await runOp<{ Availability: string; Price?: { Price: number; Currency: string } }>(
        "route53domains",
        "CheckDomainAvailability",
        { DomainName: checkName.trim() },
      );
      setAvailResult(r.result);
    } catch (e) {
      notify({ type: "error", header: "Check failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setChecking(false);
    }
  };

  const registerDomain = async () => {
    const clean = checkName.trim();
    if (!clean) return;
    setRegistering(true);
    const contact = {
      FirstName: "Local",
      LastName: "Developer",
      ContactType: "PERSON",
      AddressLine1: "Av. Paulista 1000",
      City: "Sao Paulo",
      CountryCode: "BR",
      ZipCode: "01310-100",
      PhoneNumber: "+55.11999999999",
      Email: email.trim() || "admin@example.com",
    };
    try {
      const r = await runOp<{ OperationId?: string }>("route53domains", "RegisterDomain", {
        DomainName: clean,
        DurationInYears: 1,
        AutoRenew: true,
        AdminContact: contact,
        RegistrantContact: contact,
        TechContact: contact,
      });
      notify({ type: "success", header: `Domain "${clean}" registered`, content: `Operation ID: ${r.result.OperationId ?? "ok"}` });
      setAvailResult(null);
      await load();
    } catch (e) {
      notify({ type: "error", header: "Registration failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setRegistering(false);
    }
  };

  const filteredPrices = useMemo(
    () => prices.filter((p) => p.Name.toLowerCase().includes(priceFilter.trim().toLowerCase())),
    [prices, priceFilter],
  );

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="Register, check availability, inspect pricing, and track domain operations."
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" onClick={load} />
            <Button href={href(["route53"])}>Hosted zones (DNS)</Button>
            <Button href={href(["svc", "route53domains"], { tab: "operations" })}>All operations</Button>
          </SpaceBetween>
        }
      >
        Amazon Route 53 Domains
      </Header>

      {error && <Alert type="error">{error}</Alert>}

      <Tabs
        tabs={[
          {
            id: "domains",
            label: `Registered domains (${domains.length})`,
            content: (
              <Table
                loading={loading}
                items={domains}
                trackBy="DomainName"
                columnDefinitions={[
                  { id: "name", header: "Domain name", cell: (d) => <strong>{d.DomainName}</strong> },
                  { id: "renew", header: "Auto-renew", cell: (d) => (d.AutoRenew ? "Enabled" : "Disabled") },
                  { id: "lock", header: "Transfer lock", cell: (d) => (d.TransferLock ? "Locked" : "Unlocked") },
                  { id: "expiry", header: "Expires", cell: (d) => d.Expiry ?? "-" },
                  {
                    id: "actions",
                    header: "Actions",
                    cell: (d) => (
                      <SpaceBetween direction="horizontal" size="xs">
                        <Button
                          onClick={async () => {
                            try {
                              const r = await runOp("route53domains", "GetDomainDetail", { DomainName: d.DomainName });
                              setDetail(r.result);
                            } catch (e) {
                              notify({ type: "error", header: "Failed to load details", content: e instanceof ApiError ? e.message : (e as Error).message });
                            }
                          }}
                        >
                          View details
                        </Button>
                        <Button
                          onClick={async () => {
                            if (!(await confirmDialog({ title: `Delete domain "${d.DomainName}"?`, confirmLabel: "Delete", danger: true }))) return;
                            try {
                              await runOp("route53domains", "DeleteDomain", { DomainName: d.DomainName });
                              notify({ type: "success", header: `Domain "${d.DomainName}" deleted` });
                              await load();
                            } catch (e) {
                              notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </SpaceBetween>
                    ),
                  },
                ]}
                empty={
                  <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
                    No registered domains yet. Use the <strong>Register domain</strong> tab to check and register one.
                  </Box>
                }
              />
            ),
          },
          {
            id: "register",
            label: "Check & Register domain",
            content: (
              <Container header={<Header variant="h2">Register a new domain</Header>}>
                <SpaceBetween size="m">
                  <ColumnLayout columns={2}>
                    <FormField label="Domain name" description="Example: minhalaunch.com or dev-lab.org">
                      <Input value={checkName} onChange={({ detail }) => setCheckName(detail.value)} />
                    </FormField>
                    <FormField label="Contact email">
                      <Input value={email} onChange={({ detail }) => setEmail(detail.value)} />
                    </FormField>
                  </ColumnLayout>
                  <SpaceBetween direction="horizontal" size="xs">
                    <Button loading={checking} onClick={checkAvailability}>Check availability</Button>
                    <Button variant="primary" loading={registering} disabled={!checkName.trim()} onClick={registerDomain}>
                      Register domain
                    </Button>
                  </SpaceBetween>
                  {availResult && (
                    <Alert type={availResult.Availability === "AVAILABLE" ? "success" : "warning"}>
                      <strong>{checkName}</strong>: {availResult.Availability}
                      {availResult.Price ? ` — ${availResult.Price.Price} ${availResult.Price.Currency}/yr` : ""}
                    </Alert>
                  )}
                </SpaceBetween>
              </Container>
            ),
          },
          {
            id: "operations",
            label: `Operations (${ops.length})`,
            content: (
              <Table
                loading={loading}
                items={ops}
                trackBy="OperationId"
                columnDefinitions={[
                  {
                    id: "status",
                    header: "Status",
                    cell: (o) => (
                      <StatusIndicator type={o.Status === "SUCCESSFUL" ? "success" : o.Status === "FAILED" ? "error" : "in-progress"}>
                        {o.Status}
                      </StatusIndicator>
                    ),
                  },
                  { id: "type", header: "Type", cell: (o) => o.Type },
                  { id: "domain", header: "Domain", cell: (o) => o.DomainName ?? "-" },
                  { id: "submitted", header: "Submitted", cell: (o) => o.SubmittedDate ?? "-" },
                  { id: "id", header: "Operation ID", cell: (o) => <span className="mono">{o.OperationId}</span> },
                ]}
                empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No domain operations recorded yet.</Box>}
              />
            ),
          },
          {
            id: "prices",
            label: `TLD Pricing (${prices.length})`,
            content: (
              <Table
                items={filteredPrices}
                trackBy="Name"
                filter={
                  <TextFilter
                    filteringText={priceFilter}
                    filteringPlaceholder="Filter TLD (e.g. com, org, ai)"
                    onChange={({ detail }) => setPriceFilter(detail.filteringText)}
                  />
                }
                columnDefinitions={[
                  { id: "tld", header: "TLD", cell: (p) => <strong>.{p.Name}</strong> },
                  { id: "reg", header: "Registration", cell: (p) => (p.RegistrationPrice ? `${p.RegistrationPrice.Price} ${p.RegistrationPrice.Currency}` : "-") },
                  { id: "ren", header: "Renewal", cell: (p) => (p.RenewalPrice ? `${p.RenewalPrice.Price} ${p.RenewalPrice.Currency}` : "-") },
                  { id: "tr", header: "Transfer", cell: (p) => (p.TransferPrice ? `${p.TransferPrice.Price} ${p.TransferPrice.Currency}` : "-") },
                ]}
              />
            ),
          },
        ]}
      />

      <Modal
        visible={Boolean(detail)}
        onDismiss={() => setDetail(null)}
        header="Domain details"
        size="large"
        footer={<Box float="right"><Button onClick={() => setDetail(null)}>Close</Button></Box>}
      >
        {detail && <Json value={detail} maxHeight={460} />}
      </Modal>
    </SpaceBetween>
  );
}
