import Alert from "@cloudscape-design/components/alert";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Health } from "../App";
import {
  type CatalogService,
  groupByCategory,
  iconUrl,
  matches,
  useCatalog,
  useInventory,
} from "../catalog";
import { runOp } from "../api";
import { useConsole } from "../consoleContext";
import { href } from "../router";
import { curatedForCatalogId, CORE_SERVICES, SERVICES } from "../services";

function serviceHref(s: CatalogService): string {
  const curated = curatedForCatalogId(s.id);
  return curated ? href([curated.id]) : href(["svc", s.id]);
}

function formatAcct(acct: string | null | undefined): string {
  if (!acct) return "0000-0000-0000";
  const d = acct.replace(/\D/g, "");
  return d.length === 12 ? `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8)}` : acct;
}

interface ResourceCheck {
  group: string;
  service: string;
  name: string;
  route: string;
  found: boolean;
}

const EXPECTED_RESOURCES: { group: string; service: string; name: string; route: string; kind: "s3" | "sqs" | "sns" | "sm" | "ddb" | "lambda" }[] = [
  { group: "Lab (infra/bootstrap.sh)", service: "S3", name: "app-uploads-local", route: "s3", kind: "s3" },
  { group: "Lab (infra/bootstrap.sh)", service: "SQS", name: "faturamento-queue", route: "sqs", kind: "sqs" },
  { group: "Lab (infra/bootstrap.sh)", service: "SQS", name: "faturamento-dlq", route: "sqs", kind: "sqs" },
  { group: "Lab (infra/bootstrap.sh)", service: "SQS", name: "notificacoes-queue", route: "sqs", kind: "sqs" },
  { group: "Lab (infra/bootstrap.sh)", service: "SNS", name: "pedidos-events", route: "sns", kind: "sns" },
  { group: "Lab (infra/bootstrap.sh)", service: "Secrets Manager", name: "/prod/backend/database", route: "secretsmanager", kind: "sm" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "S3", name: "nao-seguidores-local", route: "s3", kind: "s3" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "SQS", name: "ns-jobs-queue", route: "sqs", kind: "sqs" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "SQS", name: "ns-jobs-dlq", route: "sqs", kind: "sqs" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "SQS", name: "ns-notificacoes-queue", route: "sqs", kind: "sqs" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "SNS", name: "ns-eventos", route: "sns", kind: "sns" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "Secrets Manager", name: "/nao-seguidores/app/config", route: "secretsmanager", kind: "sm" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "DynamoDB", name: "ns-processed-events", route: "dynamodb", kind: "ddb" },
  { group: "Sistema (Veloce / nao-seguidores)", service: "Lambda", name: "ns-process-event", route: "lambda", kind: "lambda" },
];

export function Dashboard({
  health,
  overview,
  reloadOverview,
  initialQuery = "",
}: {
  health: Health | null;
  overview: Record<string, number | string> | null;
  reloadOverview: () => void;
  initialQuery?: string;
}) {
  const catalog = useCatalog();
  const inventory = useInventory();
  const { setBreadcrumbs, openHelp, copyToClipboard } = useConsole();
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("all");
  const [viewMode, setViewMode] = useState<"all" | "dedicated">("dedicated");
  const [checks, setChecks] = useState<ResourceCheck[] | null>(null);
  const [checking, setChecking] = useState(false);
  const scanning = Boolean(inventory.data?.scanning);

  const runResourceChecks = useCallback(async () => {
    setChecking(true);
    try {
      const [s3r, sqsr, snsr, smr, ddbr, lmr] = await Promise.all([
        runOp<{ Buckets?: { Name: string }[] }>("s3", "ListBuckets", {}).catch(() => null),
        runOp<{ QueueUrls?: string[] }>("sqs", "ListQueues", {}).catch(() => null),
        runOp<{ Topics?: { TopicArn: string }[] }>("sns", "ListTopics", {}).catch(() => null),
        runOp<{ SecretList?: { Name: string }[] }>("secretsmanager", "ListSecrets", {}).catch(() => null),
        runOp<{ TableNames?: string[] }>("dynamodb", "ListTables", {}).catch(() => null),
        runOp<{ Functions?: { FunctionName: string }[] }>("lambda", "ListFunctions", {}).catch(() => null),
      ]);
      const sets = {
        s3: new Set((s3r?.result.Buckets ?? []).map((b) => b.Name)),
        sqs: new Set((sqsr?.result.QueueUrls ?? []).map((u) => u.split("/").pop() ?? "")),
        sns: new Set((snsr?.result.Topics ?? []).map((t) => t.TopicArn.split(":").pop() ?? "")),
        sm: new Set((smr?.result.SecretList ?? []).map((s) => s.Name)),
        ddb: new Set(ddbr?.result.TableNames ?? []),
        lambda: new Set((lmr?.result.Functions ?? []).map((f) => f.FunctionName)),
      };
      setChecks(
        EXPECTED_RESOURCES.map((item) => ({
          group: item.group,
          service: item.service,
          name: item.name,
          route: item.route,
          found: sets[item.kind].has(item.name),
        })),
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    setBreadcrumbs([{ text: "Console Home", href: "#/" }]);
  }, [setBreadcrumbs]);

  useEffect(() => {
    runResourceChecks();
  }, [health?.region, runResourceChecks]);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const filtered = useMemo(
    () =>
      (catalog ?? []).filter(
        (s) =>
          matches(s, query) &&
          (category === "all" || s.category === category) &&
          (viewMode === "all" || Boolean(curatedForCatalogId(s.id))),
      ),
    [catalog, query, category, viewMode],
  );
  const categories = useMemo(
    () => groupByCategory(catalog ?? []).map(([c, list]) => [c, list.length] as const),
    [catalog],
  );
  const totalCoreResources = useMemo(() => {
    if (!overview) return 0;
    return Object.values(overview).reduce<number>((sum, v) => sum + (typeof v === "number" ? v : 0), 0);
  }, [overview]);
  const foundCount = checks ? checks.filter((c) => c.found).length : 0;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={`AWS Management Console connected to your local emulator (${health?.region ?? "us-east-1"})`}
        info={
          <Link
            variant="info"
            onFollow={() =>
              openHelp(
                "Console Home",
                <SpaceBetween size="s">
                  <Box variant="p">
                    <strong>{SERVICES.length} serviços</strong> possuem consoles dedicados em Cloudscape (S3, SQS, SNS, Secrets Manager, DynamoDB, Lambda, IAM, API Gateway, EventBridge, Step Functions, AppSync, OpenSearch e Elasticsearch).
                  </Box>
                  <Box variant="p">
                    Os demais {Math.max(0, (catalog?.length ?? 436) - SERVICES.length)} serviços abrem o <strong>API Explorer genérico</strong>. A execução real depende do que o binário <code>aws-emulator</code> implementa; operações apenas mapeadas no schema retornam <code>501 NotImplemented</code>.
                  </Box>
                </SpaceBetween>,
              )
            }
          >
            Info
          </Link>
        }
        actions={
          <Button
            iconName="refresh"
            loading={scanning || checking}
            onClick={() => {
              reloadOverview();
              inventory.rescan();
              runResourceChecks();
            }}
          >
            Refresh status
          </Button>
        }
      >
        Console Home
      </Header>

      {inventory.error && <Alert type="error">{inventory.error}</Alert>}

      <Grid gridDefinition={[{ colspan: { default: 12, l: 8 } }, { colspan: { default: 12, l: 4 } }]}>
        <Container
          header={
            <Header
              variant="h2"
              counter={`(${SERVICES.length} dedicated consoles)`}
              description="Serviços com interface completa no padrão AWS Console"
            >
              Core & Lab Services
            </Header>
          }
        >
          <ColumnLayout columns={3} variant="text-grid">
            {CORE_SERVICES.map((s) => {
              const rawCount = overview?.[s.id];
              const count = typeof rawCount === "number" ? rawCount : null;
              return (
                <div key={s.id} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <img className="svc-icon lg" src={s.icon} alt="" />
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <Link href={href([s.id])} fontSize="body-m">
                        <strong>{s.label}</strong>
                      </Link>
                      {count !== null && (
                        <Badge color={count > 0 ? "blue" : "grey"}>{count}</Badge>
                      )}
                    </div>
                    <Box color="text-body-secondary" fontSize="body-s">
                      {s.description}
                    </Box>
                  </div>
                </div>
              );
            })}
          </ColumnLayout>
        </Container>

        <Container
          header={
            <Header
              variant="h2"
              actions={
                <StatusIndicator type={health?.healthy ? "success" : "error"}>
                  {health?.healthy ? "AVAILABLE" : "FAILED"}
                </StatusIndicator>
              }
            >
              Emulator Health
            </Header>
          }
        >
          <KeyValuePairs
            columns={1}
            items={[
              { label: "Endpoint", value: <span className="mono">{health?.endpoint ?? "https://127.0.0.1:9297"}</span> },
              { label: "Account ID", value: <span className="mono">{formatAcct(health?.account)}</span> },
              { label: "Active region", value: <strong>{health?.region ?? "us-east-1"}</strong> },
              { label: "Core resources", value: <strong>{totalCoreResources}</strong> },
              { label: "Regions enabled", value: "us-east-1, sa-east-1 (2)" },
              { label: "Dedicated consoles", value: `${SERVICES.length} services` },
              { label: "All catalog services", value: `${catalog?.length ?? 436} (via API Explorer)` },
            ]}
          />
        </Container>
      </Grid>

      <Container
        header={
          <Header
            variant="h2"
            counter={checks ? `(${foundCount}/${checks.length} ativos)` : undefined}
            description={`Verificação em tempo real na região ${health?.region ?? "us-east-1"} (se estiver em outra região, troque no topo direito)`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="copy" onClick={() => copyToClipboard("Lab bootstrap", "./infra/bootstrap.sh")}>
                  Copy infra/bootstrap.sh
                </Button>
                <Button iconName="refresh" loading={checking} onClick={runResourceChecks}>
                  Re-check
                </Button>
              </SpaceBetween>
            }
          >
            Recursos do Sistema & Laboratório
          </Header>
        }
      >
        {checks && foundCount === 0 && (health?.region ?? "us-east-1") !== "us-east-1" && (
          <Box margin={{ bottom: "s" }}>
            <Alert type="warning">
              Você está na região <strong>{health?.region}</strong>. Todos os recursos criados pelos scripts de seed ficam em <strong>us-east-1</strong>.
            </Alert>
          </Box>
        )}
        <Table
          variant="embedded"
          loading={checking && !checks}
          items={checks ?? []}
          trackBy="name"
          columnDefinitions={[
            {
              id: "status",
              header: "Status",
              width: 120,
              cell: (c) => (
                <StatusIndicator type={c.found ? "success" : "warning"}>
                  {c.found ? "Criado" : "Ausente"}
                </StatusIndicator>
              ),
            },
            { id: "group", header: "Origem", cell: (c) => c.group },
            { id: "service", header: "Serviço", cell: (c) => c.service, width: 140 },
            {
              id: "name",
              header: "Recurso",
              cell: (c) => <Link href={href([c.route])}><span className="mono">{c.name}</span></Link>,
            },
          ]}
        />
      </Container>

      <Container header={<Header variant="h2">Quick Lab Actions</Header>}>
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="primary" href={href(["lab"])}>Abrir Manual Interativo</Button>
          <Button href={href(["sqs"])}>Open SQS DLQ Lab</Button>
          <Button href={href(["sns"])}>Open SNS Topics</Button>
          <Button href={href(["secretsmanager"])}>Open Secrets Manager</Button>
          <Button href={href(["iam", "simulator"])}>IAM Policy Simulator</Button>
          <Button href={href(["opensearch"])}>OpenSearch / ES</Button>
          <Button href={href(["architecture"])}>Architecture Map</Button>
        </SpaceBetween>
      </Container>

      <Container
        header={
          <Header
            variant="h2"
            counter={`(${filtered.length})`}
            description="Serviços marcados como 'Console' têm tela dedicada; os demais usam o API Explorer genérico (sujeitos ao suporte do aws-emulator)."
            actions={
              <SegmentedControl
                selectedId={viewMode}
                onChange={({ detail }) => setViewMode(detail.selectedId as "all" | "dedicated")}
                options={[
                  { id: "all", text: `All (${catalog?.length ?? 0})` },
                  { id: "dedicated", text: `Dedicated consoles (${SERVICES.length})` },
                ]}
              />
            }
          >
            All services
          </Header>
        }
      >
        <SpaceBetween size="m">
          <TextFilter
            filteringText={query}
            filteringPlaceholder={`Find services by name, id or category (${catalog?.length ?? 436} total)`}
            onChange={({ detail }) => setQuery(detail.filteringText)}
            countText={`${filtered.length} matches`}
          />

          <SpaceBetween direction="horizontal" size="xxs">
            <Button
              variant={category === "all" ? "primary" : "normal"}
              onClick={() => setCategory("all")}
            >
              All ({catalog?.length ?? 0})
            </Button>
            {categories.map(([cat, count]) => (
              <Button
                key={cat}
                variant={category === cat ? "primary" : "normal"}
                onClick={() => setCategory(category === cat ? "all" : cat)}
              >
                {cat} ({count})
              </Button>
            ))}
          </SpaceBetween>

          {filtered.length === 0 ? (
            <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
              <Box variant="strong">No matching services</Box>
              <Box variant="p">No services match "{query}".</Box>
            </Box>
          ) : (
            <SpaceBetween size="l">
              {groupByCategory(filtered).map(([cat, list]) => (
                <div key={cat}>
                  <Header variant="h3">{cat}</Header>
                  <ColumnLayout columns={4}>
                    {list.map((s) => {
                      const curated = curatedForCatalogId(s.id);
                      return (
                        <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 0" }}>
                          <img className="svc-icon" src={iconUrl(s.icon)} alt="" loading="lazy" />
                          <Link href={serviceHref(s)}>{s.fullName}</Link>
                          {curated && <Badge color="green">Console</Badge>}
                        </div>
                      );
                    })}
                  </ColumnLayout>
                </div>
              ))}
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
