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
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, q, useApi } from "../api";
import { Badge, Json, JsonEditor } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { cell, columnsFor, formatDate, itemKey, parseJson, pretty } from "../lib/format";
import { href, navigate } from "../router";

interface TableSummary {
  name: string;
  status: string;
  itemCount: number;
  keys: Record<string, string>;
  indexes: string[];
  created: string;
}
type Item = Record<string, unknown>;

export function DynamoDB({ segments }: { segments: string[] }) {
  return segments[0] ? <TableDetail name={segments[0]} /> : <TableList />;
}

function TableList() {
  const tables = useApi<TableSummary[]>("/dynamodb/tables");
  const { notify, setBreadcrumbs } = useConsole();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<TableSummary[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", partitionKey: "id", partitionKeyType: "S", sortKey: "", sortKeyType: "S" });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon DynamoDB", href: href(["dynamodb"]) },
      { text: "Tables", href: href(["dynamodb"]) },
    ]);
  }, [setBreadcrumbs]);

  const filtered = useMemo(
    () => (tables.data ?? []).filter((t) => t.name.toLowerCase().includes(filter.trim().toLowerCase())),
    [tables.data, filter],
  );
  const single = selected.length === 1 ? selected[0] : null;

  const createTable = async () => {
    if (!form.name.trim() || !form.partitionKey.trim()) return;
    setCreating(true);
    try {
      await api.post("/dynamodb/tables", { ...form, name: form.name.trim(), sortKey: form.sortKey || null });
      notify({ type: "success", header: `Table "${form.name.trim()}" created` });
      setForm({ ...form, name: "" });
      setShowCreate(false);
      tables.reload();
    } catch (e) {
      notify({ type: "error", header: "Failed to create table", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} table(s)?`, message: "All items in these tables will be lost.", confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const t of selected) {
        await api.del(`/dynamodb/tables/${encodeURIComponent(t.name)}`);
      }
      notify({ type: "success", header: `Deleted ${selected.length} table(s)` });
      setSelected([]);
      tables.reload();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const typeOptions = [
    { value: "S", label: "String" },
    { value: "N", label: "Number" },
    { value: "B", label: "Binary" },
  ];

  return (
    <SpaceBetween size="l">
      {tables.error && <Alert type="error">{tables.error}</Alert>}
      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            description="NoSQL key-value and document tables."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={tables.reload} />
                <Button disabled={!single} onClick={() => single && navigate(["dynamodb", single.name])}>
                  Explore table items
                </Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>Create table</Button>
              </SpaceBetween>
            }
          >
            Tables
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="name"
        loading={tables.loading && !tables.data}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find tables by name"
            onChange={({ detail }) => setFilter(detail.filteringText)}
            countText={`${filtered.length} matches`}
          />
        }
        columnDefinitions={[
          { id: "name", header: "Name", cell: (t) => <Link href={href(["dynamodb", t.name])}>{t.name}</Link> },
          { id: "status", header: "Status", cell: (t) => <Badge value={t.status} /> },
          { id: "keys", header: "Keys", cell: (t) => Object.entries(t.keys).map(([k, v]) => `${v} (${k})`).join(", ") },
          { id: "gsis", header: "GSIs", cell: (t) => t.indexes.join(", ") || "-" },
          { id: "items", header: "Item count", cell: (t) => t.itemCount },
          { id: "created", header: "Creation date", cell: (t) => formatDate(t.created) },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No tables</Box>
              <Button onClick={() => setShowCreate(true)}>Create table</Button>
            </SpaceBetween>
          </Box>
        }
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create table"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!form.name.trim() || !form.partitionKey.trim()} onClick={createTable}>
                Create table
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <FormField label="Table name">
            <Input value={form.name} onChange={({ detail }) => setForm({ ...form, name: detail.value })} placeholder="my-table" />
          </FormField>
          <ColumnLayout columns={2}>
            <FormField label="Partition key">
              <Input value={form.partitionKey} onChange={({ detail }) => setForm({ ...form, partitionKey: detail.value })} />
            </FormField>
            <FormField label="Type">
              <Select
                selectedOption={typeOptions.find((o) => o.value === form.partitionKeyType) ?? typeOptions[0]}
                onChange={({ detail }) => setForm({ ...form, partitionKeyType: detail.selectedOption.value ?? "S" })}
                options={typeOptions}
              />
            </FormField>
            <FormField label="Sort key (optional)">
              <Input value={form.sortKey} onChange={({ detail }) => setForm({ ...form, sortKey: detail.value })} />
            </FormField>
            <FormField label="Type">
              <Select
                selectedOption={typeOptions.find((o) => o.value === form.sortKeyType) ?? typeOptions[0]}
                onChange={({ detail }) => setForm({ ...form, sortKeyType: detail.selectedOption.value ?? "S" })}
                options={typeOptions}
              />
            </FormField>
          </ColumnLayout>
        </SpaceBetween>
      </Modal>
    </SpaceBetween>
  );
}

function TableDetail({ name }: { name: string }) {
  const { notify, setBreadcrumbs } = useConsole();
  const [tab, setTab] = useState("items");
  const desc = useApi<Record<string, unknown>>(`/dynamodb/tables/${encodeURIComponent(name)}`);
  const keySchema = (desc.data?.KeySchema as { AttributeName: string; KeyType: string }[] | undefined) ?? [];
  const keys = Object.fromEntries(keySchema.map((k) => [k.KeyType, k.AttributeName]));

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon DynamoDB", href: href(["dynamodb"]) },
      { text: "Tables", href: href(["dynamodb"]) },
      { text: name, href: href(["dynamodb", name]) },
    ]);
  }, [name, setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <Button
            onClick={async () => {
              if (!(await confirmDialog({ title: `Delete table "${name}"?`, confirmLabel: "Delete", danger: true }))) return;
              await api.del(`/dynamodb/tables/${encodeURIComponent(name)}`);
              notify({ type: "success", header: `Table "${name}" deleted` });
              navigate(["dynamodb"]);
            }}
          >
            Delete table
          </Button>
        }
      >
        {name}
      </Header>
      {desc.error && <Alert type="error">{desc.error}</Alert>}
      <Tabs
        activeTabId={tab}
        onChange={({ detail }) => setTab(detail.activeTabId)}
        tabs={[
          { id: "items", label: "Items", content: keySchema.length > 0 ? <Items table={name} keys={keys} /> : null },
          { id: "schema", label: "Schema", content: <Container header={<Header variant="h2">Table description</Header>}><Json value={desc.data} /></Container> },
        ]}
      />
    </SpaceBetween>
  );
}

function Items({ table, keys }: { table: string; keys: Record<string, string> }) {
  const { notify } = useConsole();
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const data = useApi<{ items: Item[]; next: string | null }>(`/dynamodb/tables/${encodeURIComponent(table)}/items${q({ limit: 50, start: pages[pages.length - 1] })}`);
  const [editor, setEditor] = useState("");
  const [selected, setSelected] = useState<Item | null>(null);

  useEffect(() => {
    if (!selected) setEditor(pretty(Object.fromEntries(Object.values(keys).map((k) => [k, ""]))));
  }, [keys, selected]);

  const items = data.data?.items ?? [];
  const cols = columnsFor(items, Object.values(keys));
  const parsed = parseJson(editor);

  return (
    <Grid gridDefinition={[{ colspan: { default: 12, l: 7 } }, { colspan: { default: 12, l: 5 } }]}>
      <Table
        header={
          <Header
            variant="h2"
            counter={`(${items.length}${data.data?.next ? "+" : ""})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={pages.length < 2} onClick={() => setPages(pages.slice(0, -1))}>Prev</Button>
                <Button disabled={!data.data?.next} onClick={() => setPages([...pages, data.data!.next])}>Next</Button>
                <Button iconName="refresh" onClick={data.reload} />
              </SpaceBetween>
            }
          >
            Items returned
          </Header>
        }
        items={items}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => {
          const item = detail.selectedItems[0] ?? null;
          setSelected(item);
          if (item) setEditor(pretty(item));
        }}
        columnDefinitions={cols.map((c) => ({ id: c, header: c, cell: (it: Item) => cell(it[c]) }))}
        empty={<Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">No items yet.</Box>}
      />

      <Container
        header={
          <Header
            variant="h2"
            actions={selected ? <Button onClick={() => setSelected(null)}>New item</Button> : undefined}
          >
            {selected ? "Edit item" : "Create item"}
          </Header>
        }
      >
        <SpaceBetween size="m">
          <JsonEditor value={editor} onChange={setEditor} rows={14} />
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              variant="primary"
              disabled={!parsed.ok}
              onClick={async () => {
                await api.put(`/dynamodb/tables/${encodeURIComponent(table)}/items`, { item: parsed.ok ? parsed.value : null });
                notify({ type: "success", header: "Item saved" });
                data.reload();
              }}
            >
              Save item
            </Button>
            {selected && (
              <Button
                onClick={async () => {
                  if (!(await confirmDialog({ title: "Delete this item?", confirmLabel: "Delete", danger: true }))) return;
                  await api.post(`/dynamodb/tables/${encodeURIComponent(table)}/items/delete`, { key: itemKey(selected, keys) });
                  notify({ type: "success", header: "Item deleted" });
                  setSelected(null);
                  data.reload();
                }}
              >
                Delete
              </Button>
            )}
          </SpaceBetween>
        </SpaceBetween>
      </Container>
    </Grid>
  );
}
