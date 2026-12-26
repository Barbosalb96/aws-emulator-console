import Badge from "@cloudscape-design/components/badge";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Link from "@cloudscape-design/components/link";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { useEffect, useState } from "react";
import { runOp } from "../api";
import { useConsole } from "../consoleContext";
import { href, navigate } from "../router";

interface ArchNode {
  id: string;
  service: string;
  title: string;
  count: number;
  icon: string;
  x: number;
  y: number;
  route: string[];
  color: string;
}

interface ArchEdge {
  from: string;
  to: string;
  label: string;
}

const EDGES: ArchEdge[] = [
  { from: "events", to: "sqs", label: "rule target" },
  { from: "sns", to: "sqs", label: "fan-out" },
  { from: "sqs", to: "lambda", label: "trigger" },
  { from: "sqs", to: "dlq", label: "redrive (3x)" },
  { from: "lambda", to: "dynamodb", label: "read/write" },
  { from: "lambda", to: "s3", label: "upload" },
  { from: "lambda", to: "secretsmanager", label: "get secret" },
  { from: "iam", to: "lambda", label: "exec role" },
];

export function Architecture() {
  const { setBreadcrumbs, region } = useConsole();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const next: Record<string, number> = {};
    const probes: [string, string, (r: any) => number][] = [
      ["s3", "ListBuckets", (r) => (r.Buckets ?? []).length],
      ["sqs", "ListQueues", (r) => (r.QueueUrls ?? []).length],
      ["sns", "ListTopics", (r) => (r.Topics ?? []).length],
      ["events", "ListRules", (r) => (r.Rules ?? []).length],
      ["lambda", "ListFunctions", (r) => (r.Functions ?? []).length],
      ["dynamodb", "ListTables", (r) => (r.TableNames ?? []).length],
      ["secretsmanager", "ListSecrets", (r) => (r.SecretList ?? []).length],
      ["iam", "ListRoles", (r) => (r.Roles ?? []).length],
    ];
    await Promise.all(
      probes.map(async ([svc, op, fn]) => {
        try {
          const r = await runOp(svc, op, {});
          next[svc] = fn(r.result);
        } catch {
          next[svc] = 0;
        }
      }),
    );
    setCounts(next);
    setLoading(false);
  };

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Architecture Map", href: href(["architecture"]) },
    ]);
    load();
  }, [setBreadcrumbs, region]);

  const nodes: ArchNode[] = [
    { id: "events", service: "events", title: "EventBridge", count: counts.events ?? 0, icon: "/icons/events.svg", x: 90, y: 70, route: ["eventbridge"], color: "#e7157b" },
    { id: "sns", service: "sns", title: "SNS Topics", count: counts.sns ?? 0, icon: "/icons/sns.svg", x: 90, y: 210, route: ["svc", "sns"], color: "#e7157b" },
    { id: "iam", service: "iam", title: "IAM Roles", count: counts.iam ?? 0, icon: "/icons/iam.svg", x: 350, y: 290, route: ["iam", "roles"], color: "#dd344c" },
    { id: "sqs", service: "sqs", title: "SQS Queues", count: counts.sqs ?? 0, icon: "/icons/sqs.svg", x: 350, y: 140, route: ["sqs"], color: "#e7157b" },
    { id: "dlq", service: "sqs", title: "Dead-Letter Queue", count: counts.sqs ? Math.min(1, counts.sqs) : 0, icon: "/icons/sqs.svg", x: 350, y: 20, route: ["sqs"], color: "#8d6605" },
    { id: "lambda", service: "lambda", title: "Lambda / Workers", count: counts.lambda ?? 0, icon: "/icons/lambda.svg", x: 610, y: 140, route: ["lambda"], color: "#ed7100" },
    { id: "s3", service: "s3", title: "Amazon S3", count: counts.s3 ?? 0, icon: "/icons/s3.svg", x: 860, y: 40, route: ["s3"], color: "#3f8624" },
    { id: "dynamodb", service: "dynamodb", title: "DynamoDB", count: counts.dynamodb ?? 0, icon: "/icons/dynamodb.svg", x: 860, y: 155, route: ["dynamodb"], color: "#4053d6" },
    { id: "secretsmanager", service: "secretsmanager", title: "Secrets Manager", count: counts.secretsmanager ?? 0, icon: "/icons/secretsmanager.svg", x: 860, y: 270, route: ["secretsmanager"], color: "#dd344c" },
  ];

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const nodeW = 180;
  const nodeH = 62;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={`Live topology of active resources in ${region}. Click any node to open its console.`}
        actions={<Button iconName="refresh" loading={loading} onClick={load}>Refresh</Button>}
      >
        Architecture Map
      </Header>

      <Container header={<Header variant="h2">Service topology</Header>}>
        <div style={{ overflowX: "auto" }}>
          <svg viewBox="0 0 1100 370" width="100%" style={{ minWidth: 780, display: "block" }}>
            <defs>
              <marker id="arch-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#5f6b7a" />
              </marker>
            </defs>

            {EDGES.map((e) => {
              const a = byId[e.from];
              const b = byId[e.to];
              const x1 = a.x + nodeW / 2;
              const y1 = a.y + nodeH / 2;
              const x2 = b.x + nodeW / 2;
              const y2 = b.y + nodeH / 2;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              return (
                <g key={`${e.from}-${e.to}`}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#8d99a6" strokeWidth="2" markerEnd="url(#arch-arrow)" />
                  <rect x={mx - 38} y={my - 9} width="76" height="18" rx="4" fill="#ffffff" stroke="#d5dbdb" />
                  <text x={mx} y={my + 4} textAnchor="middle" fontSize="10" fill="#5f6b7a" fontFamily="sans-serif">
                    {e.label}
                  </text>
                </g>
              );
            })}

            {nodes.map((n) => (
              <g
                key={n.id}
                style={{ cursor: "pointer" }}
                onClick={() => navigate(n.route)}
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={nodeW}
                  height={nodeH}
                  rx="10"
                  fill="#ffffff"
                  stroke={n.count > 0 ? n.color : "#d5dbdb"}
                  strokeWidth={n.count > 0 ? "2.5" : "1.5"}
                />
                <image href={n.icon} x={n.x + 12} y={n.y + 15} width="32" height="32" />
                <text x={n.x + 54} y={n.y + 28} fontSize="13" fontWeight="700" fill="#16191f" fontFamily="sans-serif">
                  {n.title}
                </text>
                <text x={n.x + 54} y={n.y + 46} fontSize="11.5" fill={n.count > 0 ? "#0972d3" : "#5f6b7a"} fontFamily="sans-serif">
                  {n.count} resource{n.count === 1 ? "" : "s"}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </Container>

      <Table
        header={<Header variant="h2">Inventory summary</Header>}
        items={nodes.filter((n) => n.id !== "dlq")}
        trackBy="id"
        columnDefinitions={[
          { id: "svc", header: "Service", cell: (n) => <Link href={href(n.route)}>{n.title}</Link> },
          { id: "count", header: "Resources", cell: (n) => <Badge color={n.count > 0 ? "blue" : "grey"}>{n.count}</Badge> },
          { id: "action", header: "Console", cell: (n) => <Link href={href(n.route)}>Open console</Link> },
        ]}
      />
    </SpaceBetween>
  );
}
