import AppLayout from "@cloudscape-design/components/app-layout";
import Box from "@cloudscape-design/components/box";
import BreadcrumbGroup, { BreadcrumbGroupProps } from "@cloudscape-design/components/breadcrumb-group";
import Button from "@cloudscape-design/components/button";
import Flashbar, { FlashbarProps } from "@cloudscape-design/components/flashbar";
import HelpPanel from "@cloudscape-design/components/help-panel";
import Input from "@cloudscape-design/components/input";
import SideNavigation, { SideNavigationProps } from "@cloudscape-design/components/side-navigation";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TopNavigation from "@cloudscape-design/components/top-navigation";
import { applyMode, Mode } from "@cloudscape-design/global-styles";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApi } from "./api";
import { activeServices, groupByCategory, iconUrl, matches, shortName, useCatalog, useInventory } from "./catalog";
import { LabSplitPanel } from "./LabSplitPanel";
import { ConfirmHost } from "./confirm";
import { ConsoleContext, NoticeInput } from "./consoleContext";
import { setRegion, useRegion } from "./region";
import { href, navigate, useRoute } from "./router";
import { curatedForCatalogId, SERVICES } from "./services";
import { Dashboard } from "./pages/Dashboard";
import { S3 } from "./pages/S3";
import { Sqs } from "./pages/Sqs";
import { Sns } from "./pages/Sns";
import { SecretsManager } from "./pages/SecretsManager";
import { DynamoDB } from "./pages/DynamoDB";
import { Lambda } from "./pages/Lambda";
import { ApiGateway } from "./pages/ApiGateway";
import { StepFunctions } from "./pages/StepFunctions";
import { EventBridge } from "./pages/EventBridge";
import { AppSync } from "./pages/AppSync";
import { Iam } from "./pages/Iam";
import { Architecture } from "./pages/Architecture";
import { LabGuide } from "./pages/LabGuide";
import { OpenSearch } from "./pages/OpenSearch";
import { ALL_RESOURCE_CONSOLES, ResourceConsole } from "./pages/ResourceConsole";
import { Route53, Route53Domains } from "./pages/Route53";
import { ServiceExplorer } from "./pages/ServiceExplorer";
import { guideForRoute, PageGuidePanel } from "./pageGuides";

export interface Health {
  endpoint: string;
  healthy: boolean;
  region: string | null;
  dedicated: boolean;
  account: string | null;
}

interface Regions {
  default: string;
  regions: string[];
  dedicated: Record<string, string>;
}

const RESOURCE_PAGES: Record<string, (p: { segments: string[]; query: URLSearchParams }) => JSX.Element> = Object.fromEntries(
  Object.entries(ALL_RESOURCE_CONSOLES).map(([id, spec]) => [id, () => <ResourceConsole spec={spec} />]),
);

const PAGES: Record<string, (p: { segments: string[]; query: URLSearchParams }) => JSX.Element> = {
  s3: S3,
  sqs: Sqs,
  sns: Sns,
  secretsmanager: SecretsManager,
  dynamodb: DynamoDB,
  lambda: Lambda,
  apigateway: ApiGateway,
  stepfunctions: StepFunctions,
  eventbridge: EventBridge,
  appsync: AppSync,
  iam: Iam,
  opensearch: (p) => <OpenSearch service="opensearch" segments={p.segments} />,
  es: (p) => <OpenSearch service="es" segments={p.segments} />,
  route53: Route53,
  route53domains: Route53Domains,
  ...RESOURCE_PAGES,
  architecture: Architecture,
  lab: LabGuide,
};

function formatAccount(acct: string | null | undefined): string {
  if (!acct) return "0000-0000-0000";
  const digits = acct.replace(/\D/g, "");
  return digits.length === 12 ? `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}` : acct;
}

function useTheme(): ["light" | "dark", () => void] {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  useEffect(() => {
    applyMode(theme === "dark" ? Mode.Dark : Mode.Light);
    try {
      localStorage.setItem("theme", theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}

function buildContextualNav(
  service: string | undefined,
  rest: string[],
  activeRegion: string,
  catalogActive: { id: string; fullName: string; icon: string; count: number }[],
): { header: SideNavigationProps.Header; items: SideNavigationProps.Item[] } {
  if (service === "s3") {
    return {
      header: { text: "Amazon S3", href: href(["s3"]) },
      items: [
        {
          type: "section",
          text: "Buckets",
          items: [
            { type: "link", text: "General purpose buckets", href: href(["s3"]) },
            { type: "link", text: "Directory buckets", href: href(["svc", "s3"], { tab: "operations" }) },
          ],
        },
        { type: "divider" },
        { type: "link", text: "All S3 API operations", href: href(["svc", "s3"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "sqs") {
    return {
      header: { text: "Amazon SQS", href: href(["sqs"]) },
      items: [
        { type: "link", text: "Queues", href: href(["sqs"]) },
        { type: "link", text: "Create queue", href: href(["sqs"], { action: "create" }) },
        { type: "divider" },
        { type: "link", text: "All SQS API operations", href: href(["svc", "sqs"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "secretsmanager") {
    return {
      header: { text: "Secrets Manager", href: href(["secretsmanager"]) },
      items: [
        { type: "link", text: "Secrets", href: href(["secretsmanager"]) },
        { type: "link", text: "Store a new secret", href: href(["secretsmanager"], { action: "create" }) },
        { type: "divider" },
        { type: "link", text: "All API operations", href: href(["svc", "secretsmanager"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "iam") {
    return {
      header: { text: "IAM", href: href(["iam"]) },
      items: [
        {
          type: "section",
          text: "Access management",
          items: [
            { type: "link", text: "Users", href: href(["iam", "users"]) },
            { type: "link", text: "User groups", href: href(["iam", "groups"]) },
            { type: "link", text: "Roles", href: href(["iam", "roles"]) },
            { type: "link", text: "Policies", href: href(["iam", "policies"]) },
            { type: "link", text: "Policy Simulator", href: href(["iam", "simulator"]) },
          ],
        },
        { type: "divider" },
        { type: "link", text: "All IAM API operations", href: href(["svc", "iam"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "dynamodb") {
    return {
      header: { text: "DynamoDB", href: href(["dynamodb"]) },
      items: [
        { type: "link", text: "Tables", href: href(["dynamodb"]) },
        { type: "divider" },
        { type: "link", text: "All DynamoDB operations", href: href(["svc", "dynamodb"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "sns") {
    return {
      header: { text: "Amazon SNS", href: href(["sns"]) },
      items: [
        { type: "link", text: "Topics", href: href(["sns"]) },
        { type: "divider" },
        { type: "link", text: "All SNS API operations", href: href(["svc", "sns"], { tab: "operations" }) },
        { type: "link", text: "Manual de Estudos", href: href(["lab"]) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "eventbridge") {
    return {
      header: { text: "EventBridge", href: href(["eventbridge"]) },
      items: [
        { type: "link", text: "Event buses & rules", href: href(["eventbridge"]) },
        { type: "divider" },
        { type: "link", text: "All EventBridge operations", href: href(["svc", "events"], { tab: "operations" }) },
        { type: "link", text: "Manual de Estudos", href: href(["lab"]) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "apigateway") {
    return {
      header: { text: "API Gateway", href: href(["apigateway"]) },
      items: [
        { type: "link", text: "APIs (REST / HTTP)", href: href(["apigateway"]) },
        { type: "divider" },
        { type: "link", text: "All API Gateway operations", href: href(["svc", "apigateway"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "stepfunctions") {
    return {
      header: { text: "Step Functions", href: href(["stepfunctions"]) },
      items: [
        { type: "link", text: "State machines", href: href(["stepfunctions"]) },
        { type: "divider" },
        { type: "link", text: "All Step Functions operations", href: href(["svc", "stepfunctions"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "appsync") {
    return {
      header: { text: "AWS AppSync", href: href(["appsync"]) },
      items: [
        { type: "link", text: "GraphQL APIs", href: href(["appsync"]) },
        { type: "divider" },
        { type: "link", text: "All AppSync operations", href: href(["svc", "appsync"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "lambda") {
    return {
      header: { text: "AWS Lambda", href: href(["lambda"]) },
      items: [
        { type: "link", text: "Functions", href: href(["lambda"]) },
        { type: "divider" },
        { type: "link", text: "All Lambda operations", href: href(["svc", "lambda"], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "opensearch" || service === "es") {
    const label = service === "es" ? "Elasticsearch Service" : "OpenSearch Service";
    return {
      header: { text: label, href: href([service]) },
      items: [
        { type: "link", text: "Domains", href: href([service]) },
        { type: "divider" },
        { type: "link", text: `All ${service.toUpperCase()} operations`, href: href(["svc", service], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "route53" || service === "route53domains") {
    return {
      header: { text: "Amazon Route 53", href: href(["route53"]) },
      items: [
        { type: "link", text: "Hosted zones", href: href(["route53"]) },
        { type: "link", text: "Registered domains", href: href(["route53domains"]) },
        { type: "divider" },
        { type: "link", text: "All Route 53 operations", href: href(["svc", service], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service && service in ALL_RESOURCE_CONSOLES) {
    const spec = ALL_RESOURCE_CONSOLES[service];
    return {
      header: { text: spec.fullName, href: href([service]) },
      items: [
        { type: "link", text: spec.tabs[0].label, href: href([service]) },
        { type: "divider" },
        { type: "link", text: "All API operations", href: href(["svc", spec.service], { tab: "operations" }) },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }
  if (service === "svc" && rest[0]) {
    const id = rest[0];
    return {
      header: { text: id, href: href(["svc", id]) },
      items: [
        { type: "link", text: "Resources", href: href(["svc", id]) },
        { type: "link", text: "API operations", href: href(["svc", id], { tab: "operations" }) },
        { type: "link", text: "Service info", href: href(["svc", id], { tab: "overview" }) },
        { type: "divider" },
        { type: "link", text: "Console Home", href: "#/" },
      ],
    };
  }

  return {
    header: { text: "AWS Console", href: "#/" },
    items: [
      { type: "link", text: "Console Home", href: "#/" },
      { type: "link", text: "Manual Interativo", href: href(["lab"]) },
      { type: "link", text: "Architecture Map", href: href(["architecture"]) },
      {
        type: "section",
        text: "Core services",
        items: SERVICES.filter((s) => s.core).map((s) => ({ type: "link", text: s.label, href: href([s.id]) })),
      },
      {
        type: "section",
        text: "More consoles",
        defaultExpanded: false,
        items: SERVICES.filter((s) => !s.core).map((s) => ({ type: "link", text: s.label, href: href([s.id]) })),
      },
      {
        type: "section",
        text: `Active in ${activeRegion}`,
        items: catalogActive.length
          ? catalogActive.map((a) => {
              const c = curatedForCatalogId(a.id);
              return {
                type: "link",
                text: `${c?.label ?? shortName(a.fullName)} (${a.count})`,
                href: c ? href([c.id]) : href(["svc", a.id]),
              };
            })
          : [{ type: "link", text: "No active resources yet", href: "#/" }],
      },
    ],
  };
}

export function App() {
  const route = useRoute();
  const [service, ...rest] = route.segments;
  const region = useRegion();
  const regions = useApi<Regions>("/regions");
  const health = useApi<Health>("/health");
  const catalog = useCatalog();
  const inventory = useInventory();
  const overview = useApi<Record<string, number | string>>("/overview");
  const [theme, toggleTheme] = useTheme();
  const [globalSearch, setGlobalSearch] = useState("");
  const [servicesOpen, setServicesOpen] = useState(false);
  const [servicesFilter, setServicesFilter] = useState("");
  const [navOpen, setNavOpen] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitTab, setSplitTab] = useState<"cloudshell" | "history">("cloudshell");
  const [helpState, setHelpState] = useState<{ title: string; body: ReactNode }>({
    title: "AWS Emulator Console",
    body: <Box variant="p">Connected to your local AWS Emulator. Click any Info link to open contextual help.</Box>,
  });
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbGroupProps.Item[]>([{ text: "Console Home", href: "#/" }]);
  const [notifications, setNotifications] = useState<FlashbarProps.MessageDefinition[]>([]);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const activeGuideKey = service === "svc" && rest[0] ? `svc:${rest[0]}` : service || "home";
  const activeGuide = useMemo(() => guideForRoute(service, rest), [service, rest.join("/")]);

  useEffect(() => {
    setHelpState({
      title: `Manual — ${activeGuide.title}`,
      body: <PageGuidePanel pageKey={activeGuideKey} guide={activeGuide} />,
    });
  }, [activeGuideKey, activeGuide]);

  const activeRegion = region ?? regions.data?.default ?? "us-east-1";
  const endpoint = health.data?.endpoint ?? "https://127.0.0.1:9297";
  const account = health.data?.account ?? "000000000000";
  const inv = inventory.data?.services ?? {};
  const active = useMemo(() => {
    if (overview.data) {
      return SERVICES.map((s) => {
        const raw = overview.data?.[s.id];
        const count = typeof raw === "number" ? raw : 0;
        return { id: s.catalogId, routeId: s.id, fullName: s.label, icon: s.icon, count };
      }).filter((item) => item.count > 0);
    }
    return activeServices(catalog ?? [], inv).map((s) => ({
      id: s.id,
      routeId: curatedForCatalogId(s.id)?.id,
      fullName: shortName(s.fullName),
      icon: s.icon,
      count: inv[s.id]?.count ?? 0,
    }));
  }, [overview.data, catalog, inv]);
  const reloadInventory = inventory.reload;

  const dismissNotice = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const notify = useCallback(
    (notice: NoticeInput) => {
      const id = notice.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: FlashbarProps.MessageDefinition = {
        id,
        type: notice.type,
        header: notice.header,
        content: notice.content,
        dismissible: true,
        onDismiss: () => dismissNotice(id),
      };
      setNotifications((prev) => [item, ...prev.slice(0, 4)]);
      if (notice.type === "success" || notice.type === "info") {
        window.setTimeout(() => dismissNotice(id), 4000);
      }
    },
    [dismissNotice],
  );

  const copyToClipboard = useCallback(
    (label: string, text: string) => {
      navigator.clipboard?.writeText(text);
      notify({ type: "success", header: `Copied ${label}`, content: text });
    },
    [notify],
  );

  const openHelp = useCallback((title: string, body: ReactNode) => {
    setHelpState({ title, body });
    setToolsOpen(true);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(reloadInventory, 15000);
    return () => window.clearInterval(timer);
  }, [reloadInventory]);

  useEffect(() => {
    if (region && regions.data && !regions.data.regions.includes(region)) setRegion(null);
  }, [region, regions.data]);

  // Alt+S focuses global search input inside TopNavigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        const input = searchContainerRef.current?.querySelector("input");
        input?.focus();
      }
      if (e.key === "Escape") setServicesOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ctxValue = useMemo(
    () => ({ notify, copyToClipboard, openHelp, setBreadcrumbs, region: activeRegion, endpoint, account }),
    [notify, copyToClipboard, openHelp, setBreadcrumbs, activeRegion, endpoint, account],
  );

  const navConfig = useMemo(
    () => buildContextualNav(service, rest, activeRegion, active),
    [service, rest.join("/"), activeRegion, active],
  );

  const activeHref = useMemo(() => {
    if (!service || service === "services") return "#/";
    if (service === "iam") return href(["iam", rest[0] ?? "roles"]);
    if (service === "svc" && rest[0]) return href(["svc", rest[0]], route.query.get("tab") ? { tab: route.query.get("tab")! } : undefined);
    return href([service]);
  }, [service, rest.join("/"), route.query.toString()]);

  const menuServices = useMemo(() => {
    const list = (catalog ?? []).filter((s) => matches(s, servicesFilter));
    return groupByCategory(list);
  }, [catalog, servicesFilter]);

  const regionItems = useMemo(() => {
    if (!regions.data) return [{ id: activeRegion, text: activeRegion }];
    return regions.data.regions.map((r) => ({ id: r, text: r }));
  }, [regions.data, activeRegion]);

  const PageComponent = service ? PAGES[service] : undefined;
  let page: JSX.Element;
  if (PageComponent) {
    page = <PageComponent key={`${service}:${activeRegion}`} segments={rest} query={route.query} />;
  } else if (service === "svc" && rest[0]) {
    page = <ServiceExplorer key={`${rest[0]}:${activeRegion}`} service={rest[0]} query={route.query} />;
  } else {
    page = <Dashboard key={`${activeRegion}:${globalSearch}`} health={health.data} overview={overview.data} reloadOverview={overview.reload} initialQuery={globalSearch} />;
  }

  return (
    <ConsoleContext.Provider value={ctxValue}>
      <div id="aws-topnav-header" ref={searchContainerRef}>
        <TopNavigation
          identity={{
            href: "#/",
            title: "AWS",
            logo: { src: "/logo.svg", alt: "AWS Emulator" },
            onFollow: (e) => {
              e.preventDefault();
              setServicesOpen(false);
              navigate([]);
            },
          }}
          search={
            <Input
              type="search"
              placeholder="Search services [Alt+S]"
              value={globalSearch}
              onChange={({ detail }) => {
                setGlobalSearch(detail.value);
                if (service && service !== "services") navigate([]);
              }}
            />
          }
          utilities={[
            {
              type: "button",
              text: "Services",
              iconName: "grid-view",
              onClick: () => setServicesOpen((o) => !o),
            },
            {
              type: "button",
              text: "Manual da página",
              iconName: "status-info",
              title: "Abrir guia interativo desta página",
              onClick: () => {
                setHelpState({
                  title: `Manual — ${activeGuide.title}`,
                  body: <PageGuidePanel pageKey={activeGuideKey} guide={activeGuide} />,
                });
                setToolsOpen((o) => !o);
              },
            },
            {
              type: "button",
              text: "CloudShell",
              iconName: "script",
              onClick: () => {
                setSplitTab("cloudshell");
                setSplitOpen((o) => (splitTab === "cloudshell" ? !o : true));
              },
            },
            {
              type: "button",
              text: "API History",
              iconName: "view-vertical",
              onClick: () => {
                setSplitTab("history");
                setSplitOpen((o) => (splitTab === "history" ? !o : true));
              },
            },
            {
              type: "button",
              text: health.data?.healthy ? "AVAILABLE" : "FAILED",
              iconName: health.data?.healthy ? "status-positive" : "status-negative",
              title: endpoint,
              onClick: () => {
                health.reload();
                inventory.rescan();
                notify({ type: "info", header: "Refreshing emulator health and resources…" });
              },
            },
            {
              type: "button",
              iconName: theme === "dark" ? "status-info" : "settings",
              text: theme === "dark" ? "Light" : "Dark",
              ariaLabel: "Toggle light/dark mode",
              onClick: toggleTheme,
            },
            {
              type: "menu-dropdown",
              text: activeRegion,
              title: "AWS Region",
              items: regionItems,
              onItemClick: ({ detail }) => {
                const next = detail.id === regions.data?.default ? null : detail.id;
                setRegion(next);
                notify({ type: "info", header: `Region switched to ${detail.id}` });
              },
            },
            {
              type: "menu-dropdown",
              text: `emulator @ ${formatAccount(account)}`,
              iconName: "user-profile",
              items: [
                { id: "acct", text: `Account ID: ${formatAccount(account)}`, disabled: true },
                { id: "ep", text: `Endpoint: ${endpoint}`, disabled: true },
                { id: "copy-acct", text: "Copy Account ID" },
                { id: "copy-ep", text: "Copy Emulator Endpoint" },
                { id: "docs", text: "Open API Docs", href: "/api/docs", external: true },
              ],
              onItemClick: ({ detail }) => {
                if (detail.id === "copy-acct") copyToClipboard("Account ID", account);
                if (detail.id === "copy-ep") copyToClipboard("Endpoint", endpoint);
              },
            },
          ]}
        />
      </div>

      {servicesOpen && (
        <div className="aws-services-overlay" onClick={(e) => e.target === e.currentTarget && setServicesOpen(false)}>
          <div className="aws-services-panel">
            <SpaceBetween size="m">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <strong style={{ fontSize: 18 }}>All AWS services ({catalog?.length ?? 436})</strong>
                <Button variant="icon" iconName="close" onClick={() => setServicesOpen(false)} />
              </div>
              <Input
                type="search"
                autoFocus
                placeholder="Search services (e.g. S3, SQS, Secrets Manager, DynamoDB, Lambda)"
                value={servicesFilter}
                onChange={({ detail }) => setServicesFilter(detail.value)}
              />
              {!servicesFilter && (
                <div>
                  <div className="aws-services-cat">Featured consoles</div>
                  <div className="aws-services-grid">
                    {SERVICES.map((s) => (
                      <a
                        key={s.id}
                        className="aws-services-link"
                        href={href([s.id])}
                        onClick={() => setServicesOpen(false)}
                      >
                        <img className="svc-icon" src={s.icon} alt="" />
                        <span>{s.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {menuServices.map(([cat, list]) => (
                <div key={cat}>
                  <div className="aws-services-cat">{cat}</div>
                  <div className="aws-services-grid">
                    {list.map((s) => {
                      const c = curatedForCatalogId(s.id);
                      return (
                        <a
                          key={s.id}
                          className="aws-services-link"
                          href={c ? href([c.id]) : href(["svc", s.id])}
                          onClick={() => setServicesOpen(false)}
                        >
                          <img className="svc-icon" src={iconUrl(s.icon)} alt="" loading="lazy" />
                          <span>{s.fullName}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
            </SpaceBetween>
          </div>
        </div>
      )}

      <AppLayout
        headerSelector="#aws-topnav-header"
        navigationOpen={navOpen}
        onNavigationChange={({ detail }) => setNavOpen(detail.open)}
        navigation={
          <SideNavigation
            header={navConfig.header}
            activeHref={activeHref}
            items={navConfig.items}
            onFollow={(e) => {
              if (!e.detail.external) {
                e.preventDefault();
                window.location.hash = e.detail.href;
              }
            }}
          />
        }
        breadcrumbs={
          <BreadcrumbGroup
            items={breadcrumbs}
            onFollow={(e) => {
              e.preventDefault();
              window.location.hash = e.detail.href;
            }}
          />
        }
        notifications={<Flashbar items={notifications} stackItems />}
        toolsOpen={toolsOpen}
        onToolsChange={({ detail }) => setToolsOpen(detail.open)}
        tools={<HelpPanel header={<h2>{helpState.title}</h2>}>{helpState.body}</HelpPanel>}
        splitPanelOpen={splitOpen}
        onSplitPanelToggle={({ detail }) => setSplitOpen(detail.open)}
        splitPanel={<LabSplitPanel activeTab={splitTab} onTabChange={setSplitTab} />}
        content={
          <SpaceBetween size="l">
            {page}
          </SpaceBetween>
        }
      />

      <footer className="aws-console-footer">
        <span style={{ display: "inline-flex", gap: 16 }}>
          <a href="/api/docs" target="_blank" rel="noreferrer">API Docs</a>
          <a href="https://github.com/D33ptar00p/emulator-ui" target="_blank" rel="noreferrer">emulator-ui</a>
        </span>
        <span>© 2026 Local AWS Emulator Console · Region {activeRegion} · Not affiliated with AWS</span>
      </footer>

      <ConfirmHost />
    </ConsoleContext.Provider>
  );
}
