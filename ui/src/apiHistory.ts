import { useSyncExternalStore } from "react";

export interface ApiHistoryEntry {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  label: string;
  status: number;
  durationMs: number;
  request: unknown;
  response: unknown;
  cli: string;
}

const MAX_ENTRIES = 100;
let entries: ApiHistoryEntry[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function recordApiCall(entry: ApiHistoryEntry): void {
  entries = [entry, ...entries.slice(0, MAX_ENTRIES - 1)];
  emit();
}

export function clearApiHistory(): void {
  entries = [];
  emit();
}

export function useApiHistory(): ApiHistoryEntry[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => entries,
    () => [],
  );
}

function toKebab(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

export function inferLabelAndCli(method: string, path: string, body: unknown, region: string): { label: string; cli: string } {
  const endpoint = "https://127.0.0.1:9297";
  const opMatch = path.match(/^\/services\/([^/]+)\/operations\/([^/?]+)/);
  if (opMatch) {
    const svc = decodeURIComponent(opMatch[1]);
    const op = decodeURIComponent(opMatch[2]);
    const params = (body as { params?: Record<string, unknown> } | undefined)?.params;
    const jsonArg = params && Object.keys(params).length ? ` --cli-input-json '${JSON.stringify(params)}'` : "";
    return {
      label: `${svc}:${op}`,
      cli: `aws ${svc} ${toKebab(op)}${jsonArg} --region ${region} --endpoint-url ${endpoint}`,
    };
  }
  if (path.startsWith("/s3/buckets")) {
    if (method === "POST" && path === "/s3/buckets") {
      const name = (body as { name?: string })?.name ?? "<bucket>";
      return {
        label: "s3:CreateBucket",
        cli: `aws s3api create-bucket --bucket ${name} --region ${region} --endpoint-url ${endpoint}`,
      };
    }
    return { label: `s3:${method}`, cli: `aws s3 ls --region ${region} --endpoint-url ${endpoint}` };
  }
  if (path.startsWith("/sqs/")) {
    return { label: `sqs:${path.split("/")[2] ?? method}`, cli: `aws sqs list-queues --region ${region} --endpoint-url ${endpoint}` };
  }
  if (path.startsWith("/dynamodb/")) {
    return { label: `dynamodb:${method}`, cli: `aws dynamodb list-tables --region ${region} --endpoint-url ${endpoint}` };
  }
  if (path.startsWith("/lambda/")) {
    return { label: `lambda:${method}`, cli: `aws lambda list-functions --region ${region} --endpoint-url ${endpoint}` };
  }
  if (path.startsWith("/iam/")) {
    return { label: `iam:${method}`, cli: `aws iam list-roles --region ${region} --endpoint-url ${endpoint}` };
  }
  return {
    label: `${method} ${path.split("?")[0]}`,
    cli: `curl -sS http://127.0.0.1:8080/api${path}`,
  };
}
