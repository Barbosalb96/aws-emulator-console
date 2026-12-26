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
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import { useEffect, useState } from "react";
import { api, ApiError, runOp, useApi } from "../api";
import { Badge, Json } from "../components";
import { useConsole } from "../consoleContext";
import { formatDate } from "../lib/format";
import { href } from "../router";

interface RestApi { id: string; name: string; createdDate: string; description?: string }
interface HttpApi { ApiId: string; Name: string; ProtocolType: string; CreatedDate: string; ApiEndpoint: string }
interface Route { path?: string; method?: string; routeKey?: string; auth: string; integration: string; uri: string }
interface Detail { api: Record<string, any>; routes: Route[]; stages: Record<string, any>[]; invokeBase: string }

export function ApiGateway({ segments }: { segments: string[] }) {
  const [kind, id] = segments;
  return kind && id ? <ApiDetail kind={kind as "rest" | "http"} id={id} /> : <ApiList />;
}

function ApiList() {
  const rest = useApi<RestApi[]>("/apigateway/rest");
  const http = useApi<HttpApi[]>("/apigateway/http");
  const { notify, setBreadcrumbs } = useConsole();
  const [showCreate, setShowCreate] = useState<"rest" | "http" | null>(null);
  const [apiName, setApiName] = useState("");

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon API Gateway", href: href(["apigateway"]) },
    ]);
  }, [setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" onClick={() => { rest.reload(); http.reload(); }} />
            <Button onClick={() => setShowCreate("http")}>Create HTTP API</Button>
            <Button variant="primary" onClick={() => setShowCreate("rest")}>Create REST API</Button>
          </SpaceBetween>
        }
      >
        APIs
      </Header>

      {(rest.error || http.error) && <Alert type="error">{rest.error ?? http.error}</Alert>}

      <Table
        header={<Header variant="h2" counter={`(${rest.data?.length ?? 0})`}>REST APIs (v1)</Header>}
        loading={rest.loading && !rest.data}
        items={rest.data ?? []}
        trackBy="id"
        columnDefinitions={[
          { id: "name", header: "Name", cell: (a) => <Link href={href(["apigateway", "rest", a.id])}>{a.name}</Link> },
          { id: "id", header: "API ID", cell: (a) => <span className="mono">{a.id}</span> },
          { id: "created", header: "Created", cell: (a) => formatDate(a.createdDate) },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No REST APIs yet.</Box>}
      />

      <Table
        header={<Header variant="h2" counter={`(${http.data?.length ?? 0})`}>HTTP / WebSocket APIs (v2)</Header>}
        items={http.data ?? []}
        trackBy="ApiId"
        columnDefinitions={[
          { id: "name", header: "Name", cell: (a) => <Link href={href(["apigateway", "http", a.ApiId])}>{a.Name}</Link> },
          { id: "id", header: "API ID", cell: (a) => <span className="mono">{a.ApiId}</span> },
          { id: "proto", header: "Protocol", cell: (a) => a.ProtocolType },
          { id: "created", header: "Created", cell: (a) => formatDate(a.CreatedDate) },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No HTTP / WebSocket APIs yet.</Box>}
      />

      <Modal
        visible={showCreate !== null}
        onDismiss={() => setShowCreate(null)}
        header={showCreate === "http" ? "Create HTTP API (v2)" : "Create REST API (v1)"}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(null)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!apiName.trim()}
                onClick={async () => {
                  try {
                    if (showCreate === "http") {
                      await runOp("apigatewayv2", "CreateApi", { Name: apiName.trim(), ProtocolType: "HTTP" });
                      http.reload();
                    } else {
                      await runOp("apigateway", "CreateRestApi", { name: apiName.trim() });
                      rest.reload();
                    }
                    notify({ type: "success", header: `API "${apiName.trim()}" created` });
                    setApiName("");
                    setShowCreate(null);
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
        <FormField label="API name">
          <Input value={apiName} onChange={({ detail }) => setApiName(detail.value)} placeholder="my-api" />
        </FormField>
      </Modal>
    </SpaceBetween>
  );
}

function ApiDetail({ kind, id }: { kind: "rest" | "http"; id: string }) {
  const d = useApi<Detail>(`/apigateway/${kind}/${encodeURIComponent(id)}`);
  const { notify, setBreadcrumbs } = useConsole();
  const stages = d.data?.stages ?? [];
  const firstStage = stages[0]?.stageName ?? stages[0]?.StageName ?? "";
  const defaultPath = kind === "rest" ? `${firstStage}/` : "";
  const [method, setMethod] = useState("GET");
  const [path, setPath] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ status: number; body: unknown; url: string } | null>(null);
  const name = d.data?.api.name ?? d.data?.api.Name ?? id;

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon API Gateway", href: href(["apigateway"]) },
      { text: name, href: href(["apigateway", kind, id]) },
    ]);
  }, [name, kind, id, setBreadcrumbs]);

  const send = async () => {
    setSending(true);
    try {
      const r = await api.post<{ status: number; body: unknown; url: string }>("/apigateway/invoke", {
        apiId: id,
        path: path ?? defaultPath,
        method,
        body: body || null,
        headers: body ? { "content-type": "application/json" } : {},
      });
      setResult(r);
    } catch (e) {
      notify({ type: "error", header: "Request failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setSending(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Header variant="h1">{name}</Header>
      {d.error && <Alert type="error">{d.error}</Alert>}
      {d.data && (
        <Container header={<Header variant="h2">Invoke URL</Header>}>
          <span className="mono">{d.data.invokeBase}{kind === "rest" ? "{stage}/" : ""}{"{path}"}</span>
        </Container>
      )}
      <Table
        header={<Header variant="h2">Routes</Header>}
        items={d.data?.routes ?? []}
        onRowClick={({ detail }) => {
          const r = detail.item;
          if (r.path) {
            setMethod(r.method === "ANY" ? "GET" : r.method!);
            setPath(`${firstStage}${r.path.replace(/\{[^}]+\}/g, "example")}`);
          } else if (r.routeKey) {
            const [m, p] = r.routeKey.split(" ");
            if (p) {
              setMethod(m === "ANY" ? "GET" : m);
              setPath(p.replace(/^\//, "").replace(/\{[^}]+\}/g, "example"));
            }
          }
        }}
        columnDefinitions={
          kind === "rest"
            ? [
                { id: "method", header: "Method", cell: (r) => <Badge value={r.method} /> },
                { id: "path", header: "Path", cell: (r) => <span className="mono">{r.path}</span> },
                { id: "int", header: "Integration", cell: (r) => r.integration },
                { id: "auth", header: "Auth", cell: (r) => r.auth },
                { id: "uri", header: "Target", cell: (r) => <span className="mono">{r.uri}</span> },
              ]
            : [
                { id: "key", header: "Route", cell: (r) => <span className="mono">{r.routeKey}</span> },
                { id: "int", header: "Integration", cell: (r) => r.integration },
                { id: "auth", header: "Auth", cell: (r) => r.auth },
                { id: "uri", header: "Target", cell: (r) => <span className="mono">{r.uri}</span> },
              ]
        }
      />
      <Grid gridDefinition={[{ colspan: 6 }, { colspan: 6 }]}>
        <Container header={<Header variant="h2">Send request</Header>}>
          <SpaceBetween size="m">
            <ColumnLayout columns={2}>
              <FormField label="Method">
                <Select
                  selectedOption={{ value: method, label: method }}
                  onChange={({ detail }) => setMethod(detail.selectedOption.value ?? "GET")}
                  options={["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => ({ value: m, label: m }))}
                />
              </FormField>
              <FormField label="Path">
                <Input value={path ?? defaultPath} onChange={({ detail }) => setPath(detail.value)} />
              </FormField>
            </ColumnLayout>
            <FormField label="Body">
              <Textarea rows={6} value={body} onChange={({ detail }) => setBody(detail.value)} spellcheck={false} />
            </FormField>
            <Button variant="primary" loading={sending} onClick={send}>Send</Button>
          </SpaceBetween>
        </Container>
        <Container header={<Header variant="h2" actions={result ? <Badge value={String(result.status)} /> : undefined}>Response</Header>}>
          {result ? (
            <SpaceBetween size="s">
              <span className="mono">{result.url}</span>
              <Json value={result.body} />
            </SpaceBetween>
          ) : (
            <Box color="text-body-secondary">Click a route or send a request.</Box>
          )}
        </Container>
      </Grid>
      <Container header={<Header variant="h2">Stages</Header>}><Json value={stages} maxHeight={260} /></Container>
    </SpaceBetween>
  );
}
