import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import SplitPanel from "@cloudscape-design/components/split-panel";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import { useState } from "react";
import { ApiError, runOp } from "./api";
import { clearApiHistory, useApiHistory } from "./apiHistory";
import { useConsole } from "./consoleContext";
import { pretty } from "./lib/format";

interface ShellEntry {
  id: string;
  command: string;
  output: string;
  ok: boolean;
  time: string;
}

const QUICK_COMMANDS = [
  "aws sts get-caller-identity",
  "aws s3 ls",
  "aws sqs list-queues",
  "aws secretsmanager list-secrets",
  "aws iam list-roles",
  "aws dynamodb list-tables",
  "aws lambda list-functions",
];

function toPascal(kebab: string): string {
  return kebab
    .split("-")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ""))
    .join("");
}

async function executeAwsCommand(raw: string): Promise<unknown> {
  const parts = raw.trim().split(/\s+/);
  if (parts[0] !== "aws" || parts.length < 3) {
    throw new Error("Only `aws <service> <operation> [--flag value]` commands are permitted in CloudShell.");
  }
  const svc = parts[1].toLowerCase();
  const opRaw = parts[2].toLowerCase();

  // Friendly aliases matching AWS CLI shorthand
  let service = svc;
  let operation = toPascal(opRaw);
  const params: Record<string, unknown> = {};

  if (svc === "s3" && opRaw === "ls") {
    service = "s3";
    operation = "ListBuckets";
  } else if (svc === "s3api") {
    service = "s3";
  }

  for (let i = 3; i < parts.length; i++) {
    const token = parts[i];
    if (token.startsWith("--")) {
      const key = toPascal(token.slice(2));
      const val = parts[i + 1];
      if (val && !val.startsWith("--")) {
        params[key] = val;
        i++;
      } else {
        params[key] = true;
      }
    }
  }

  const r = await runOp(service, operation, params);
  return r.result;
}

export function LabSplitPanel({
  activeTab,
  onTabChange,
}: {
  activeTab: "cloudshell" | "history";
  onTabChange: (tab: "cloudshell" | "history") => void;
}) {
  const history = useApiHistory();
  const { copyToClipboard, region, endpoint } = useConsole();
  const [cmd, setCmd] = useState("aws sts get-caller-identity");
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<ShellEntry[]>([]);

  const runCommand = async (commandToRun?: string) => {
    const target = (commandToRun ?? cmd).trim();
    if (!target) return;
    setRunning(true);
    try {
      const result = await executeAwsCommand(target);
      setLogs((prev) => [
        {
          id: `${Date.now()}`,
          command: target,
          output: pretty(result),
          ok: true,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 19),
      ]);
    } catch (e) {
      setLogs((prev) => [
        {
          id: `${Date.now()}`,
          command: target,
          output: e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message,
          ok: false,
          time: new Date().toLocaleTimeString(),
        },
        ...prev.slice(0, 19),
      ]);
    } finally {
      setRunning(false);
    }
  };

  return (
    <SplitPanel
      header={activeTab === "cloudshell" ? "CloudShell (AWS CLI Runner)" : `API History (${history.length})`}
      hidePreferencesButton
    >
      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => onTabChange(detail.activeTabId as "cloudshell" | "history")}
        tabs={[
          {
            id: "cloudshell",
            label: "CloudShell (>_)",
            content: (
              <SpaceBetween size="m">
                <Box color="text-body-secondary" fontSize="body-s">
                  Pre-configured for <strong>{region}</strong> at <span className="mono">{endpoint}</span>. Restricted to safe <span className="mono">aws</span> commands.
                </Box>
                <SpaceBetween direction="horizontal" size="xxs">
                  {QUICK_COMMANDS.map((qc) => (
                    <Button key={qc} onClick={() => { setCmd(qc); runCommand(qc); }}>
                      {qc}
                    </Button>
                  ))}
                </SpaceBetween>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8 }}>
                  <Input
                    value={cmd}
                    placeholder="aws sqs list-queues"
                    onChange={({ detail }) => setCmd(detail.value)}
                    onKeyDown={({ detail }) => {
                      if (detail.key === "Enter") runCommand();
                    }}
                  />
                  <Button variant="primary" loading={running} onClick={() => runCommand()}>Run</Button>
                  <Button onClick={() => setLogs([])}>Clear</Button>
                </div>
                <SpaceBetween size="s">
                  {logs.map((entry) => (
                    <div key={entry.id}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                        <StatusIndicator type={entry.ok ? "success" : "error"}>
                          <span className="mono">{entry.command}</span>
                        </StatusIndicator>
                        <Box color="text-body-secondary" fontSize="body-s">{entry.time}</Box>
                      </div>
                      <pre className="aws-code-block" style={{ maxHeight: 200 }}>{entry.output}</pre>
                    </div>
                  ))}
                  {logs.length === 0 && (
                    <Box color="text-body-secondary">Click any quick command above or type an <span className="mono">aws</span> command and press Run.</Box>
                  )}
                </SpaceBetween>
              </SpaceBetween>
            ),
          },
          {
            id: "history",
            label: `API History (${history.length})`,
            content: (
              <SpaceBetween size="s">
                <Box float="right">
                  <Button onClick={clearApiHistory} disabled={!history.length}>Clear history</Button>
                </Box>
                <Table
                  variant="embedded"
                  items={history}
                  trackBy="id"
                  columnDefinitions={[
                    { id: "time", header: "Time", cell: (e) => e.timestamp, width: 95 },
                    { id: "op", header: "Service / Operation", cell: (e) => <span className="mono">{e.label}</span> },
                    { id: "method", header: "Method", cell: (e) => e.method, width: 80 },
                    {
                      id: "status",
                      header: "Status",
                      width: 90,
                      cell: (e) => (
                        <StatusIndicator type={e.status < 400 ? "success" : "error"}>
                          {e.status}
                        </StatusIndicator>
                      ),
                    },
                    { id: "ms", header: "Duration", cell: (e) => `${e.durationMs} ms`, width: 90 },
                    {
                      id: "cli",
                      header: "Payload & CLI",
                      cell: (e) => (
                        <SpaceBetween size="xxs">
                          <Button iconName="copy" onClick={() => copyToClipboard("AWS CLI command", e.cli)}>
                            Copy CLI
                          </Button>
                          <ExpandableSection headerText="Inspect JSON">
                            <SpaceBetween size="xs">
                              {e.request !== null && (
                                <pre className="aws-code-block" style={{ maxHeight: 120 }}>
                                  {`Request:\n${pretty(e.request)}`}
                                </pre>
                              )}
                              <pre className="aws-code-block" style={{ maxHeight: 160 }}>
                                {`Response:\n${pretty(e.response)}`}
                              </pre>
                            </SpaceBetween>
                          </ExpandableSection>
                        </SpaceBetween>
                      ),
                    },
                  ]}
                  empty={<Box color="text-body-secondary">API calls made by the console will appear here in real time.</Box>}
                />
              </SpaceBetween>
            ),
          },
        ]}
      />
    </SplitPanel>
  );
}
