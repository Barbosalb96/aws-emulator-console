import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import CollectionPreferences from "@cloudscape-design/components/collection-preferences";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, q, runOp, useApi } from "../api";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { formatBytes, formatDate } from "../lib/format";
import { href, navigate } from "../router";

interface Bucket { Name: string; CreationDate: string }
interface S3Object { Key: string; Size: number; LastModified: string; ETag: string }
interface Listing { prefixes: string[]; objects: S3Object[]; next: string | null }
type Row = { kind: "folder"; key: string } | { kind: "object"; key: string; obj: S3Object };

export function S3({ segments, query }: { segments: string[]; query: URLSearchParams }) {
  return segments[0] ? <Browser bucket={segments[0]} prefix={query.get("prefix") ?? ""} /> : <Buckets />;
}

function Buckets() {
  const buckets = useApi<Bucket[]>("/s3/buckets");
  const { notify, copyToClipboard, setBreadcrumbs, openHelp } = useConsole();
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Bucket[]>([]);
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon S3", href: href(["s3"]) },
      { text: "Buckets", href: href(["s3"]) },
    ]);
  }, [setBreadcrumbs]);

  const filtered = useMemo(
    () => (buckets.data ?? []).filter((b) => b.Name.toLowerCase().includes(filter.trim().toLowerCase())),
    [buckets.data, filter],
  );
  const paged = filtered.slice((pageIndex - 1) * pageSize, pageIndex * pageSize);
  const single = selected.length === 1 ? selected[0] : null;

  const createBucket = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await api.post("/s3/buckets", { name: newName.trim() });
      notify({ type: "success", header: `Bucket "${newName.trim()}" created` });
      setNewName("");
      setShowCreate(false);
      buckets.reload();
    } catch (e) {
      notify({ type: "error", header: "Failed to create bucket", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    const names = selected.map((b) => b.Name).join(", ");
    if (!(await confirmDialog({ title: `Delete ${selected.length} bucket(s)?`, message: `This will permanently delete ${names} and ALL objects inside.`, confirmLabel: "Delete", danger: true }))) {
      return;
    }
    try {
      for (const b of selected) {
        await api.del(`/s3/buckets/${encodeURIComponent(b.Name)}?force=true`);
      }
      notify({ type: "success", header: `Deleted ${selected.length} bucket(s)` });
      setSelected([]);
      buckets.reload();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="l">
      {buckets.error && <Alert type="error">{buckets.error}</Alert>}

      <Table
        header={
          <Header
            variant="h1"
            counter={`(${filtered.length})`}
            description="Containers for objects stored in Amazon S3."
            info={
              <Link
                variant="info"
                onFollow={() =>
                  openHelp(
                    "Amazon S3 Buckets",
                    <Box variant="p">Buckets store objects locally inside the AWS Emulator. Select a bucket to browse, upload, and manage objects.</Box>,
                  )
                }
              >
                Info
              </Link>
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={buckets.reload} />
                <Button
                  iconName="copy"
                  disabled={!single}
                  onClick={() => single && copyToClipboard("Bucket ARN", `arn:aws:s3:::${single.Name}`)}
                >
                  Copy ARN
                </Button>
                <Button disabled={!selected.length} onClick={deleteSelected}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => setShowCreate(true)}>
                  Create bucket
                </Button>
              </SpaceBetween>
            }
          >
            General purpose buckets
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="Name"
        loading={buckets.loading && !buckets.data}
        loadingText="Loading buckets…"
        items={paged}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder="Find buckets by name"
            onChange={({ detail }) => {
              setFilter(detail.filteringText);
              setPageIndex(1);
            }}
            countText={`${filtered.length} matches`}
          />
        }
        pagination={
          <Pagination
            currentPageIndex={pageIndex}
            pagesCount={Math.max(1, Math.ceil(filtered.length / pageSize))}
            onChange={({ detail }) => setPageIndex(detail.currentPageIndex)}
          />
        }
        preferences={
          <CollectionPreferences
            title="Preferences"
            confirmLabel="Confirm"
            cancelLabel="Cancel"
            preferences={{ pageSize }}
            pageSizePreference={{
              title: "Page size",
              options: [
                { value: 10, label: "10 buckets" },
                { value: 20, label: "20 buckets" },
                { value: 50, label: "50 buckets" },
              ],
            }}
            onConfirm={({ detail }) => {
              if (detail.pageSize) setPageSize(detail.pageSize);
            }}
          />
        }
        columnDefinitions={[
          {
            id: "name",
            header: "Name",
            sortingField: "Name",
            cell: (b) => <Link href={href(["s3", b.Name])}>{b.Name}</Link>,
          },
          {
            id: "created",
            header: "Creation date",
            sortingField: "CreationDate",
            cell: (b) => formatDate(b.CreationDate),
          },
        ]}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
            <SpaceBetween size="xs">
              <Box variant="strong">No buckets</Box>
              <Box variant="p" color="inherit">You don't have any buckets in this region.</Box>
              <Button onClick={() => setShowCreate(true)}>Create bucket</Button>
            </SpaceBetween>
          </Box>
        }
      />

      <Modal
        visible={showCreate}
        onDismiss={() => setShowCreate(false)}
        header="Create bucket"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button variant="primary" loading={creating} disabled={!newName.trim()} onClick={createBucket}>
                Create bucket
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <FormField label="Bucket name" description="Must be DNS-compliant and unique in this emulator region.">
          <Input value={newName} onChange={({ detail }) => setNewName(detail.value)} placeholder="my-bucket" />
        </FormField>
      </Modal>
    </SpaceBetween>
  );
}

function Browser({ bucket, prefix }: { bucket: string; prefix: string }) {
  const { notify, copyToClipboard, setBreadcrumbs, openHelp, region } = useConsole();
  const [activeTab, setActiveTab] = useState("objects");
  const [tokens, setTokens] = useState<(string | null)[]>([null]);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Row[]>([]);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [meta, setMeta] = useState<unknown>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const listing = useApi<Listing>(`/s3/buckets/${encodeURIComponent(bucket)}/objects${q({ prefix, token: tokens[tokens.length - 1] })}`);
  const objUrl = (key: string, download = false) =>
    `/api/s3/buckets/${encodeURIComponent(bucket)}/object${q({ key, download })}`;
  const parts = prefix.split("/").filter(Boolean);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Amazon S3", href: href(["s3"]) },
      { text: "Buckets", href: href(["s3"]) },
      { text: bucket, href: href(["s3", bucket]) },
      ...parts.map((p, i) => ({
        text: p,
        href: href(["s3", bucket], { prefix: `${parts.slice(0, i + 1).join("/")}/` }),
      })),
    ]);
  }, [bucket, prefix, setBreadcrumbs]);

  const rows: Row[] = useMemo(() => {
    const folders: Row[] = (listing.data?.prefixes ?? []).map((p) => ({ kind: "folder", key: p }));
    const objs: Row[] = (listing.data?.objects ?? [])
      .filter((o) => o.Key !== prefix)
      .map((o) => ({ kind: "object", key: o.Key, obj: o }));
    return [...folders, ...objs].filter((r) =>
      r.key.slice(prefix.length).toLowerCase().includes(filter.trim().toLowerCase()),
    );
  }, [listing.data, prefix, filter]);

  const single = selected.length === 1 ? selected[0] : null;
  const isSingleObject = single?.kind === "object";

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("prefix", prefix);
        await api.post(`/s3/buckets/${encodeURIComponent(bucket)}/upload`, fd);
      }
      notify({ type: "success", header: `Uploaded ${files.length} file(s) to ${bucket}` });
      listing.reload();
    } catch (e) {
      notify({ type: "error", header: "Upload failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const createFolder = async () => {
    const clean = folderName.trim().replace(/^\/+|\/+$/g, "");
    if (!clean) return;
    try {
      await runOp("s3", "PutObject", { Bucket: bucket, Key: `${prefix}${clean}/`, Body: "" });
      notify({ type: "success", header: `Folder "${clean}/" created` });
      setFolderName("");
      setShowFolderModal(false);
      listing.reload();
    } catch (e) {
      notify({ type: "error", header: "Failed to create folder", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const deleteSelected = async () => {
    if (!selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} item(s)?`, message: "Selected objects will be permanently removed.", confirmLabel: "Delete", danger: true }))) {
      return;
    }
    try {
      for (const r of selected) {
        await api.del(`/s3/buckets/${encodeURIComponent(bucket)}/object${q({ key: r.key })}`);
      }
      notify({ type: "success", header: `Deleted ${selected.length} item(s)` });
      setSelected([]);
      listing.reload();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const openMetadata = async () => {
    if (!isSingleObject || !single) return;
    try {
      setMeta(await api.get(`/s3/buckets/${encodeURIComponent(bucket)}/object/meta${q({ key: single.key })}`));
      setActiveTab("metadata");
    } catch (e) {
      notify({ type: "error", header: "Failed to load metadata", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  const deleteBucket = async () => {
    if (!(await confirmDialog({ title: `Delete bucket "${bucket}"?`, message: "All objects inside this bucket will be permanently deleted.", confirmLabel: "Delete bucket", danger: true }))) {
      return;
    }
    await api.del(`/s3/buckets/${encodeURIComponent(bucket)}?force=true`);
    notify({ type: "success", header: `Bucket "${bucket}" deleted` });
    navigate(["s3"]);
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={
          <Link
            variant="info"
            onFollow={() =>
              openHelp(
                bucket,
                <SpaceBetween size="s">
                  <Box variant="p">Amazon S3 general purpose bucket in region <strong>{region}</strong>.</Box>
                  <Box variant="p">ARN: <span className="mono">{`arn:aws:s3:::${bucket}`}</span></Box>
                </SpaceBetween>,
              )
            }
          >
            Info
          </Link>
        }
      >
        {bucket}
      </Header>

      <input ref={fileRef} type="file" multiple style={{ display: "none" }} onChange={(e) => handleUpload(e.target.files)} />

      {listing.error && <Alert type="error">{listing.error}</Alert>}

      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => setActiveTab(detail.activeTabId)}
        tabs={[
          {
            id: "objects",
            label: "Objects",
            content: (
              <Table
                header={
                  <Header
                    variant="h2"
                    counter={`(${rows.length})`}
                    description="Objects are the fundamental entities stored in Amazon S3."
                    actions={
                      <SpaceBetween direction="horizontal" size="xs">
                        <Button iconName="refresh" onClick={listing.reload} />
                        <Button
                          iconName="copy"
                          disabled={!single}
                          onClick={() => single && copyToClipboard("S3 URI", `s3://${bucket}/${single.key}`)}
                        >
                          Copy S3 URI
                        </Button>
                        <Button
                          iconName="copy"
                          disabled={!isSingleObject}
                          onClick={() => single && copyToClipboard("URL", `${window.location.origin}${objUrl(single.key)}`)}
                        >
                          Copy URL
                        </Button>
                        <Button
                          iconName="download"
                          disabled={!isSingleObject}
                          onClick={() => single && (window.location.href = objUrl(single.key, true))}
                        >
                          Download
                        </Button>
                        <Button
                          iconName="external"
                          disabled={!isSingleObject}
                          onClick={() => single && window.open(objUrl(single.key), "_blank", "noreferrer")}
                        >
                          Open
                        </Button>
                        <Button disabled={!selected.length} onClick={deleteSelected}>
                          Delete
                        </Button>
                        <ButtonDropdown
                          items={[
                            { id: "meta", text: "View object metadata", disabled: !isSingleObject },
                            { id: "props", text: "Bucket properties" },
                            { id: "delete-bucket", text: "Delete bucket" },
                          ]}
                          onItemClick={({ detail }) => {
                            if (detail.id === "meta") openMetadata();
                            if (detail.id === "props") setActiveTab("properties");
                            if (detail.id === "delete-bucket") deleteBucket();
                          }}
                        >
                          Actions
                        </ButtonDropdown>
                        <Button onClick={() => setShowFolderModal(true)}>Create folder</Button>
                        <Button variant="primary" iconName="upload" loading={uploading} onClick={() => fileRef.current?.click()}>
                          Upload
                        </Button>
                      </SpaceBetween>
                    }
                  >
                    Objects
                  </Header>
                }
                selectionType="multi"
                selectedItems={selected}
                onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
                trackBy="key"
                loading={listing.loading && !listing.data}
                loadingText="Loading objects…"
                items={rows}
                filter={
                  <TextFilter
                    filteringText={filter}
                    filteringPlaceholder="Find objects by prefix"
                    onChange={({ detail }) => setFilter(detail.filteringText)}
                    countText={`${rows.length} matches`}
                  />
                }
                pagination={
                  <Pagination
                    currentPageIndex={tokens.length}
                    pagesCount={listing.data?.next ? tokens.length + 1 : tokens.length}
                    onChange={({ detail }) => {
                      if (detail.currentPageIndex < tokens.length) {
                        setTokens(tokens.slice(0, detail.currentPageIndex));
                      } else if (listing.data?.next) {
                        setTokens([...tokens, listing.data.next]);
                      }
                    }}
                  />
                }
                columnDefinitions={[
                  {
                    id: "name",
                    header: "Name",
                    cell: (r) =>
                      r.kind === "folder" ? (
                        <Link href={href(["s3", bucket], { prefix: r.key })}>📁 {r.key.slice(prefix.length)}</Link>
                      ) : (
                        <Link external href={objUrl(r.key)}>{r.key.slice(prefix.length)}</Link>
                      ),
                  },
                  {
                    id: "type",
                    header: "Type",
                    cell: (r) => (r.kind === "folder" ? "Folder" : r.key.includes(".") ? r.key.split(".").pop() : "-"),
                  },
                  {
                    id: "modified",
                    header: "Last modified",
                    cell: (r) => (r.kind === "object" ? formatDate(r.obj.LastModified) : "-"),
                  },
                  {
                    id: "size",
                    header: "Size",
                    cell: (r) => (r.kind === "object" ? formatBytes(r.obj.Size) : "-"),
                  },
                  {
                    id: "class",
                    header: "Storage class",
                    cell: (r) => (r.kind === "object" ? "Standard" : "-"),
                  },
                ]}
                empty={
                  <Box textAlign="center" padding={{ vertical: "l" }} color="inherit">
                    <SpaceBetween size="xs">
                      <Box variant="strong">No objects</Box>
                      <Box variant="p" color="inherit">You don't have any objects in this bucket.</Box>
                      <Button iconName="upload" onClick={() => fileRef.current?.click()}>Upload</Button>
                    </SpaceBetween>
                  </Box>
                }
              />
            ),
          },
          {
            id: "metadata",
            label: "Metadata",
            content: (
              <Container header={<Header variant="h2">Object metadata</Header>}>
                {meta !== null ? (
                  <Json value={meta} />
                ) : (
                  <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
                    Select an object in the Objects tab and choose Actions → View object metadata.
                  </Box>
                )}
              </Container>
            ),
          },
          {
            id: "properties",
            label: "Properties",
            content: (
              <Container header={<Header variant="h2">Bucket overview</Header>}>
                <KeyValuePairs
                  columns={2}
                  items={[
                    { label: "Bucket name", value: <span className="mono">{bucket}</span> },
                    { label: "Amazon Resource Name (ARN)", value: <span className="mono">{`arn:aws:s3:::${bucket}`}</span> },
                    { label: "AWS Region", value: region },
                    { label: "Bucket type", value: "General purpose" },
                    { label: "Current prefix", value: <span className="mono">{prefix || "/"}</span> },
                  ]}
                />
              </Container>
            ),
          },
          { id: "permissions", label: "Permissions", content: <PlaceholderTab title="Permissions" /> },
          { id: "metrics", label: "Metrics", content: <PlaceholderTab title="Metrics" /> },
          { id: "management", label: "Management", content: <PlaceholderTab title="Management" /> },
          { id: "accesspoints", label: "Access Points", content: <PlaceholderTab title="Access Points" /> },
        ]}
      />

      <Modal
        visible={showFolderModal}
        onDismiss={() => setShowFolderModal(false)}
        header="Create folder"
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setShowFolderModal(false)}>Cancel</Button>
              <Button variant="primary" disabled={!folderName.trim()} onClick={createFolder}>Create folder</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <FormField label={`Folder name (inside ${prefix || "/"})`}>
          <Input value={folderName} onChange={({ detail }) => setFolderName(detail.value)} placeholder="my-folder" />
        </FormField>
      </Modal>
    </SpaceBetween>
  );
}

function PlaceholderTab({ title }: { title: string }) {
  return (
    <Container header={<Header variant="h2">{title}</Header>}>
      <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
        <SpaceBetween size="xs">
          <Box variant="strong">{title}</Box>
          <Box variant="p">Use the S3 API operations explorer to configure advanced bucket settings on the emulator.</Box>
          <Button href={href(["svc", "s3"], { tab: "operations" })}>Open S3 API operations</Button>
        </SpaceBetween>
      </Box>
    </Container>
  );
}
