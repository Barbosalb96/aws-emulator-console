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
import { useEffect, useState } from "react";
import { ApiError, runOp, useApi } from "../api";
import { Badge, Json } from "../components";
import { useConsole } from "../consoleContext";
import { arnName } from "../lib/format";
import { href } from "../router";

interface GraphqlApi { apiId: string; name: string; authenticationType: string; uris: Record<string, string> }
interface Detail {
  api: GraphqlApi & Record<string, unknown>;
  rootTypes: Record<string, string>;
  dataSources: { name: string; type: string; dynamodbConfig?: { tableName: string }; lambdaConfig?: { lambdaFunctionArn: string } }[];
  resolvers: { typeName: string; fieldName: string; dataSourceName?: string; kind: string; runtime?: { name: string } }[];
  apiKeys: { id: string; expires: number; description?: string }[];
}

export function AppSync({ segments }: { segments: string[] }) {
  return segments[0] ? <ApiDetail id={segments[0]} /> : <ApiList />;
}

function ApiList() {
  const apis = useApi<GraphqlApi[]>("/appsync/apis");
  const { notify, setBreadcrumbs } = useConsole();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [authType, setAuthType] = useState("API_KEY");

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS AppSync", href: href(["appsync"]) },
    ]);
  }, [setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      {apis.error && <Alert type="error">{apis.error}</Alert>}
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${apis.data?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={apis.reload} />
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create API</Button>
              </SpaceBetween>
            }
          >
            GraphQL APIs
          </Header>
        }
        loading={apis.loading && !apis.data}
        items={apis.data ?? []}
        trackBy="apiId"
        columnDefinitions={[
          { id: "name", header: "Name", cell: (a) => <Link href={href(["appsync", a.apiId])}>{a.name}</Link> },
          { id: "id", header: "API ID", cell: (a) => <span className="mono">{a.apiId}</span> },
          { id: "auth", header: "Authentication type", cell: (a) => a.authenticationType },
        ]}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No AppSync GraphQL APIs yet.</Box>}
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create GraphQL API"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!name.trim()}
                onClick={async () => {
                  try {
                    await runOp("appsync", "CreateGraphqlApi", { name: name.trim(), authenticationType: authType });
                    notify({ type: "success", header: `GraphQL API "${name.trim()}" created` });
                    setName("");
                    setShowCreate(false);
                    apis.reload();
                  } catch (e) {
                    notify({ type: "error", header: "Failed", content: e instanceof ApiError ? e.message : (e as Error).message });
                  }
                }}
              >
                Create API
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="API name">
            <Input value={name} onChange={({ detail }) => setName(detail.value)} placeholder="my-graphql-api" />
          </FormField>
          <FormField label="Authentication type">
            <Select
              selectedOption={{ value: authType, label: authType }}
              onChange={({ detail }) => setAuthType(detail.selectedOption.value ?? "API_KEY")}
              options={[
                { value: "API_KEY", label: "API_KEY" },
                { value: "AWS_IAM", label: "AWS_IAM" },
              ]}
            />
          </FormField>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function ApiDetail({ id }: { id: string }) {
  const d = useApi<Detail>(`/appsync/apis/${encodeURIComponent(id)}`);
  const { setBreadcrumbs } = useConsole();
  const name = d.data?.api.name ?? id;

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "AWS AppSync", href: href(["appsync"]) },
      { text: name, href: href(["appsync", id]) },
    ]);
  }, [name, id, setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      <Header variant="h1">{name}</Header>
      {d.error && <Alert type="error">{d.error}</Alert>}
      <Alert type="info">
        The emulator does not serve the AppSync GraphQL endpoint yet. Schema displays root types only.
      </Alert>
      {d.data && (
        <Container header={<Header variant="h2">API overview</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: "Auth", value: d.data.api.authenticationType },
              { label: "GraphQL URI", value: <span className="mono">{d.data.api.uris?.GRAPHQL}</span> },
              { label: "API keys", value: String(d.data.apiKeys.length) },
            ]}
          />
        </Container>
      )}
      <Grid gridDefinition={[{ colspan: 6 }, { colspan: 6 }]}>
        <Table
          header={<Header variant="h2">Data sources</Header>}
          items={d.data?.dataSources ?? []}
          trackBy="name"
          columnDefinitions={[
            { id: "name", header: "Name", cell: (s) => s.name },
            { id: "type", header: "Type", cell: (s) => <Badge value={s.type} /> },
            { id: "target", header: "Target", cell: (s) => s.dynamodbConfig?.tableName ?? arnName(s.lambdaConfig?.lambdaFunctionArn) },
          ]}
        />
        <Table
          header={<Header variant="h2">Resolvers</Header>}
          items={d.data?.resolvers ?? []}
          columnDefinitions={[
            { id: "field", header: "Field", cell: (r) => <span className="mono">{r.typeName}.{r.fieldName}</span> },
            { id: "ds", header: "Data source", cell: (r) => r.dataSourceName ?? "-" },
            { id: "kind", header: "Kind", cell: (r) => r.kind },
            { id: "rt", header: "Runtime", cell: (r) => r.runtime?.name ?? "VTL" },
          ]}
        />
      </Grid>
      <Container header={<Header variant="h2">Schema (root types)</Header>}>
        {d.data && Object.keys(d.data.rootTypes).length ? (
          <Json value={Object.values(d.data.rootTypes).join("\n\n")} />
        ) : (
          <Box color="text-body-secondary">No schema.</Box>
        )}
      </Container>
    </SpaceBetween>
  );
}
