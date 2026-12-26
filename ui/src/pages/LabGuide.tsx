import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, runOp } from "../api";
import { useConsole } from "../consoleContext";
import { PAGE_GUIDES, useGuideChecks } from "../pageGuides";
import { href, navigate } from "../router";

const STORAGE_KEY = "aws_lab_completed_steps_v1";

function CodeSnippet({
  title,
  code,
  onCopy,
}: {
  title?: string;
  code: string;
  onCopy: (label: string, text: string) => void;
}) {
  return (
    <SpaceBetween size="xs">
      {title && <Box fontWeight="bold" fontSize="body-s">{title}</Box>}
      <pre className="aws-code-block">{code}</pre>
      <Button iconName="copy" onClick={() => onCopy(title ?? "Código", code)}>
        Copiar
      </Button>
    </SpaceBetween>
  );
}

interface LabTask {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  command?: string;
  route?: string[];
  routeLabel?: string;
  actionLabel?: string;
}

const TASKS: LabTask[] = [
  {
    id: "t1",
    title: "Tarefa 1 — Saúde do Laboratório e Architecture Map",
    summary: "Confirme que o emulador está saudável, rode o seed e confira o grafo de recursos ativos.",
    steps: [
      "Execute o healthcheck abaixo (deve retornar healthy: true).",
      "Execute ./infra/bootstrap.sh para garantir filas, tópico SNS, bucket S3, segredo e role IAM.",
      "Abra o Architecture Map e confirme os nós ativos com contagem > 0.",
    ],
    command: "curl -sS http://127.0.0.1:8080/api/health && cd ~/aws-emulator/emulator-ui && ./infra/bootstrap.sh",
    route: ["architecture"],
    routeLabel: "Abrir Architecture Map",
    actionLabel: "Verificar saúde e seed agora",
  },
  {
    id: "t2",
    title: "Tarefa 2 — Upload no S3 e Inspeção no API History",
    summary: "Faça um upload no bucket app-uploads-local e inspecione o comando CLI equivalente.",
    steps: [
      "Abra o bucket app-uploads-local e entre na pasta invoices/.",
      "Clique em Upload e envie qualquer arquivo pequeno de teste.",
      "Clique em API History na barra superior, expanda a chamada e clique em Copy CLI.",
    ],
    command: "aws s3 ls s3://app-uploads-local/invoices/ --endpoint-url https://127.0.0.1:9297",
    route: ["s3", "app-uploads-local"],
    routeLabel: "Abrir app-uploads-local",
  },
  {
    id: "t3",
    title: "Tarefa 3 — Fan-out SNS → SQS (pedidos-events)",
    summary: "Publique um evento order.created no SNS e confirme a entrega nas duas filas SQS.",
    steps: [
      "Abra o CloudShell (>_ ) na barra superior ou use o terminal.",
      "Publique o evento order.created no tópico pedidos-events.",
      "Abra faturamento-queue e notificacoes-queue e clique em Poll for messages.",
    ],
    command:
      'aws sns publish --topic-arn arn:aws:sns:us-east-1:000000000000:pedidos-events --message \'{"event_id":"evt-1","event_type":"order.created","pedido_id":101}\' --endpoint-url https://127.0.0.1:9297',
    route: ["sqs"],
    routeLabel: "Abrir Amazon SQS",
    actionLabel: "Publicar evento order.created agora",
  },
  {
    id: "t4",
    title: "Tarefa 4 — IAM Policy Simulator",
    summary: "Valide o princípio de menor privilégio na role backend-app-role.",
    steps: [
      "Abra o IAM Policy Simulator.",
      "Selecione a role backend-app-role e teste s3:GetObject (esperado: Allowed).",
      "Agora teste sqs:DeleteQueue (esperado: Denied por implicit deny).",
    ],
    route: ["iam", "simulator"],
    routeLabel: "Abrir IAM Policy Simulator",
  },
  {
    id: "t5",
    title: "Tarefa 5 — Simulação de Poison Message (DLQ) e Redrive",
    summary: "Provoque uma falha 4x (excedendo maxReceiveCount=3) e faça o redrive de volta.",
    steps: [
      "Na tela Amazon SQS, clique em Simulate Poison Messages (Test DLQ).",
      "Atualize a lista e confirme a mensagem dentro de faturamento-dlq.",
      "Clique em Redrive DLQ para reenviar a mensagem para faturamento-queue.",
    ],
    route: ["sqs"],
    routeLabel: "Abrir SQS DLQ Lab",
  },
  {
    id: "t6",
    title: "Tarefa 6 — Loja Veloce & Worker Automático",
    summary: "Teste o fluxo real de compra ponta a ponta com SNS, SQS, DynamoDB, S3 e worker contínuo em PHP.",
    steps: [
      "Abra http://127.0.0.1:8090/loja, adicione um produto ao carrinho e finalize um pedido.",
      "Mantenha o worker automático rodando (php artisan shop:work --interval=3) ou clique em Processar no admin.",
      "Abra http://127.0.0.1:8090/loja/admin?secao=pedidos para conferir nota fiscal e e-mails enviados.",
    ],
    command: "cd /Users/lucasbarbosa/Desktop/Pessoal/projetos/nao-seguidores-admin && php artisan shop:work --interval=3",
    route: ["dynamodb"],
    routeLabel: "Ver idempotência (DynamoDB)",
  },
  {
    id: "t7",
    title: "Tarefa 7 — Route 53, OpenSearch e Parameter Store",
    summary: "Explore os novos consoles dedicados (agora 38 serviços reais no emulador).",
    steps: [
      "No Route 53, crie uma hosted zone app.local e adicione um registro A api.app.local → 127.0.0.1.",
      "No OpenSearch, crie um domínio catalog-search (control-plane emulado) e inspecione ARN/JSON.",
      "No Parameter Store (SSM), crie /app/dev/url e use 'Reveal value'.",
    ],
    command: "aws route53 list-hosted-zones --endpoint-url https://127.0.0.1:9297",
    route: ["route53"],
    routeLabel: "Abrir Route 53",
  },
];

const GLOSSARY = [
  { term: "AWS (Amazon Web Services)", desc: "Plataforma de nuvem da Amazon com centenas de serviços prontos (armazenamento, filas, banco, funções, segurança)." },
  { term: "Region (Região)", desc: "Local físico onde seus recursos ficam (ex.: us-east-1 = Virgínia/EUA, sa-east-1 = São Paulo). Recursos são isolados por região." },
  { term: "Account ID", desc: "Identificador numérico de 12 dígitos da conta AWS. No emulador local é sempre 000000000000." },
  { term: "ARN (Amazon Resource Name)", desc: "Endereço único de qualquer recurso na AWS. Ex.: arn:aws:sqs:us-east-1:000000000000:faturamento-queue." },
  { term: "Endpoint", desc: "URL da API do serviço AWS. Localmente usamos https://127.0.0.1:9297; em produção o SDK usa o endereço oficial automaticamente." },
  { term: "Bucket", desc: "Container raiz onde você guarda arquivos no S3 (como um \"disco\" ou pasta raiz com nome único global)." },
  { term: "Key & Prefix (S3)", desc: "Key é o caminho completo do arquivo (ex.: invoices/fatura-1.pdf). Prefix é o \"nome da pasta\" (invoices/)." },
  { term: "Presigned URL (URL assinada)", desc: "Link temporário com assinatura criptográfica que permite upload (PUT) ou download (GET) direto no S3 sem expor credenciais." },
  { term: "Pull vs Push", desc: "Pull (SQS): o worker pergunta se tem mensagem. Push (SNS): o tópico envia a mensagem imediatamente para quem está inscrito." },
  { term: "VisibilityTimeout", desc: "Tempo (em segundos) que uma mensagem fica invisível para outros workers após ser recebida. Se não for deletada, ela volta para a fila." },
  { term: "DLQ (Dead-Letter Queue)", desc: "Fila \"cemitério\" onde caem mensagens que falharam várias vezes (maxReceiveCount), evitando travar o processamento principal." },
  { term: "Fan-out", desc: "Padrão SNS → várias filas SQS: 1 evento publicado é entregue em cópias independentes para vários serviços." },
  { term: "RawMessageDelivery", desc: "Opção da assinatura SNS→SQS para entregar só o JSON puro da mensagem, sem o envelope extra do SNS." },
  { term: "Idempotência", desc: "Garantir que processar a mesma mensagem 2x produz o mesmo resultado (sem cobrar ou criar pedido duplicado)." },
  { term: "Least Privilege (Menor Privilégio)", desc: "Regra de ouro de segurança IAM: conceder apenas as permissões mínimas necessárias e apenas nos recursos exatos." },
  { term: "Trust Policy vs Permission Policy", desc: "Trust Policy diz QUEM pode assumir a Role (ex.: lambda.amazonaws.com). Permission Policy diz O QUE essa Role pode fazer." },
];

const PROD_CHECKLIST = [
  { item: "AWS_ENDPOINT_URL / AWS_ENDPOINT", local: "https://127.0.0.1:9297", prod: "Remover (SDK usa endpoint AWS oficial)" },
  { item: "AWS_CA_BUNDLE / NODE_EXTRA_CA_CERTS", local: "~/.aws/emulator/9297/ca.pem", prod: "Remover (TLS público confiável)" },
  { item: "AWS_USE_PATH_STYLE_ENDPOINT", local: "true", prod: "false (virtual-hosted style)" },
  { item: "Credenciais", local: "emulator_credentials / test", prod: "IAM Role (ECS/EKS/EC2/Lambda)" },
  { item: "VisibilityTimeout", local: "5s (teste rápido DLQ)", prod: "6x tempo máximo do worker (60s-300s)" },
  { item: "Criptografia", local: "Em memória", prod: "SSE-KMS em SQS, SNS, S3 e Secrets Manager" },
  { item: "S3 Segurança", local: "Aberto local", prod: "Block Public Access + bucket policy" },
  { item: "IAM Resource", local: "*", prod: "ARNs exatos (menor privilégio)" },
];

export function LabGuide() {
  const { setBreadcrumbs, notify, copyToClipboard } = useConsole();
  const { checks: guideChecks, toggle: toggleGuideCheck } = useGuideChecks();
  const [guideSearch, setGuideSearch] = useState("");
  const [guideCat, setGuideCat] = useState("all");
  const allGuideEntries = useMemo(
    () => Object.entries(PAGE_GUIDES).filter(([k]) => k !== "lab"),
    [],
  );
  const guideCategories = useMemo(
    () => [...new Set(allGuideEntries.map(([, g]) => g.category))].sort(),
    [allGuideEntries],
  );
  const filteredGuides = useMemo(
    () =>
      allGuideEntries.filter(([key, g]) => {
        const matchCat = guideCat === "all" || g.category === guideCat;
        const q = guideSearch.trim().toLowerCase();
        const matchQ = !q || `${key} ${g.title} ${g.summary} ${g.category}`.toLowerCase().includes(q);
        return matchCat && matchQ;
      }),
    [allGuideEntries, guideCat, guideSearch],
  );
  const [done, setDone] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState("start");

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: "Manual Completo de Estudos AWS", href: href(["lab"]) },
    ]);
  }, [setBreadcrumbs]);

  const toggleDone = (id: string, checked: boolean) => {
    const next = checked ? [...new Set([...done, id])] : done.filter((x) => x !== id);
    setDone(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const runTaskAction = async (id: string) => {
    setBusyId(id);
    try {
      if (id === "t1") {
        const health = await api.get<{ healthy: boolean }>("/health");
        const queues = await runOp<{ QueueUrls?: string[] }>("sqs", "ListQueues", {});
        const urls = queues.result.QueueUrls ?? [];
        const ok =
          health.healthy &&
          urls.some((u) => u.endsWith("/faturamento-queue")) &&
          urls.some((u) => u.endsWith("/faturamento-dlq")) &&
          urls.some((u) => u.endsWith("/notificacoes-queue"));
        if (ok) {
          toggleDone("t1", true);
          notify({ type: "success", header: "Tarefa 1 validada!", content: "Emulador saudável e todas as filas do seed estão ativas." });
        } else {
          notify({ type: "warning", header: "Seed incompleto", content: "Rode ./infra/bootstrap.sh no terminal e tente novamente." });
        }
      } else if (id === "t3") {
        await runOp("sns", "Publish", {
          TopicArn: "arn:aws:sns:us-east-1:000000000000:pedidos-events",
          Message: JSON.stringify({ event_id: `evt-${Date.now()}`, event_type: "order.created", pedido_id: 101 }),
        });
        toggleDone("t3", true);
        notify({ type: "success", header: "Evento order.created publicado!", content: "Verifique faturamento-queue e notificacoes-queue no SQS." });
      }
    } catch (e) {
      notify({ type: "error", header: "Falha ao executar", content: e instanceof ApiError ? e.message : (e as Error).message });
    } finally {
      setBusyId(null);
    }
  };

  const pct = Math.round((done.length / TASKS.length) * 100);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description="Guia completo para quem está começando em AWS: conceitos explicados do zero, analogias, comandos CLI, código PHP/Laravel & Node.js e exercícios práticos."
        actions={
          <Button
            onClick={() => {
              setDone([]);
              localStorage.removeItem(STORAGE_KEY);
            }}
          >
            Reiniciar progresso
          </Button>
        }
      >
        Manual Completo de Estudos AWS
      </Header>

      <Tabs
        activeTabId={tab}
        onChange={({ detail }) => setTab(detail.activeTabId)}
        tabs={[
          /* ==================== ABA 1: INÍCIO & PRÁTICA ==================== */
          {
            id: "start",
            label: "1. Início & Prática",
            content: (
              <SpaceBetween size="l">
                <Alert type="info" header="Nunca mexeu com AWS? Comece aqui!">
                  Pense na AWS como um grande conjunto de "blocos de montar" de infraestrutura. Em vez de instalar um servidor de arquivos, uma fila RabbitMQ e um cofre de senhas na mão, você chama APIs prontas:
                  <strong> S3</strong> (arquivos), <strong>SQS</strong> (filas), <strong>SNS</strong> (notificações/eventos), <strong>Lambda</strong> (funções sem servidor), <strong>Secrets Manager</strong> (senhas) e <strong>IAM</strong> (permissões).
                </Alert>

                <Container header={<Header variant="h2">Como o emulador local funciona</Header>}>
                  <KeyValuePairs
                    columns={3}
                    items={[
                      { label: "Endpoint do emulador", value: <span className="mono">https://127.0.0.1:9297</span> },
                      { label: "Account ID local", value: <span className="mono">000000000000</span> },
                      { label: "Região padrão", value: <span className="mono">us-east-1</span> },
                      { label: "Certificado TLS local", value: <span className="mono">~/.aws/emulator/9297/ca.pem</span> },
                      { label: "Credenciais locais", value: <span className="mono">~/.aws/emulator/9297/emulator_credentials</span> },
                      { label: "Persistência", value: "Em memória (zera ao parar o container)" },
                    ]}
                  />
                </Container>

                <Container>
                  <ProgressBar
                    value={pct}
                    label="Progresso do exercício prático"
                    description={`${done.length} de ${TASKS.length} tarefas concluídas`}
                    status={pct === 100 ? "success" : "in-progress"}
                  />
                </Container>

                {TASKS.map((t, i) => {
                  const isDone = done.includes(t.id);
                  return (
                    <Container
                      key={t.id}
                      header={
                        <Header
                          variant="h2"
                          actions={
                            <StatusIndicator type={isDone ? "success" : "pending"}>
                              {isDone ? "Concluída" : "Pendente"}
                            </StatusIndicator>
                          }
                        >
                          {t.title}
                        </Header>
                      }
                    >
                      <ExpandableSection defaultExpanded={i === 0} headerText={t.summary}>
                        <SpaceBetween size="m">
                          <ol style={{ margin: 0, paddingLeft: 20 }}>
                            {t.steps.map((s, idx) => (
                              <li key={idx} style={{ marginBottom: 4 }}>{s}</li>
                            ))}
                          </ol>
                          {t.command && <CodeSnippet code={t.command} onCopy={copyToClipboard} />}
                          <SpaceBetween direction="horizontal" size="xs">
                            {t.actionLabel && (
                              <Button variant="primary" loading={busyId === t.id} onClick={() => runTaskAction(t.id)}>
                                {t.actionLabel}
                              </Button>
                            )}
                            {t.route && <Button onClick={() => navigate(t.route!)}>{t.routeLabel}</Button>}
                            <Checkbox checked={isDone} onChange={({ detail }) => toggleDone(t.id, detail.checked)}>
                              Marcar como concluída
                            </Checkbox>
                          </SpaceBetween>
                        </SpaceBetween>
                      </ExpandableSection>
                    </Container>
                  );
                })}
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 2: S3 & URL ASSINADA ==================== */
          {
            id: "s3",
            label: "2. S3 & URL Assinada",
            content: (
              <SpaceBetween size="l">
                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["s3"])}>Abrir Amazon S3</Button>}>
                      O que é Amazon S3 (Simple Storage Service)?
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      <strong>Analogia:</strong> é um Google Drive gigante acessado por API para guardar qualquer tipo de arquivo (PDFs, fotos, vídeos, backups, notas fiscais).
                    </Box>
                    <ColumnLayout columns={2}>
                      <div>
                        <Box variant="h3">Conceitos essenciais</Box>
                        <ul>
                          <li><strong>Bucket:</strong> a pasta-raiz (ex.: <span className="mono">app-uploads-local</span>). O nome precisa ser único.</li>
                          <li><strong>Object (Objeto):</strong> o arquivo salvo lá dentro + metadados (tamanho, tipo, data).</li>
                          <li><strong>Key:</strong> o caminho completo do arquivo (ex.: <span className="mono">invoices/fatura-101.pdf</span>).</li>
                          <li><strong>Prefix:</strong> parece uma pasta, mas na prática é apenas o texto antes da barra (<span className="mono">invoices/</span>).</li>
                        </ul>
                      </div>
                      <div>
                        <Box variant="h3">Quando usar na prática</Box>
                        <ul>
                          <li>Upload de foto de perfil (<code>avatars/</code>).</li>
                          <li>Guardar PDFs de nota fiscal e relatórios (<code>invoices/</code>).</li>
                          <li>Hospedar arquivos estáticos e backups de banco.</li>
                          <li>Nunca salve arquivos de usuário direto no disco do servidor web!</li>
                        </ul>
                      </div>
                    </ColumnLayout>
                    <Alert type="warning">
                      <strong>Detalhe importante de região:</strong> fora de <code>us-east-1</code> (ex.: <code>sa-east-1</code>), o S3 exige informar <code>LocationConstraint</code> ao criar um bucket. Nosso emulador já trata isso automaticamente na UI.
                    </Alert>
                  </SpaceBetween>
                </Container>

                <Container header={<Header variant="h2">URL Pré-Assinada (Presigned URL) — Upload e Download direto</Header>}>
                  <SpaceBetween size="m">
                    <Box variant="p">
                      Em vez do arquivo pesado passar pelo seu servidor Laravel/Node (gastando CPU e memória), o fluxo profissional é:
                    </Box>
                    <ol>
                      <li><strong>Frontend → Backend:</strong> "Quero enviar o arquivo <code>fatura.pdf</code> (<code>application/pdf</code>)."</li>
                      <li><strong>Backend → AWS S3 SDK:</strong> Gera uma <strong>URL assinada</strong> temporária (ex.: válida por 15 minutos) só para aquele arquivo e método <code>PUT</code>.</li>
                      <li><strong>Frontend → S3 direto:</strong> Faz <code>fetch(uploadUrl, &#123; method: "PUT", headers: &#123; "Content-Type": file.type &#125;, body: file &#125;)</code>.</li>
                      <li><strong>Frontend → Backend:</strong> Avisa que terminou enviando a <code>key</code> para salvar no banco.</li>
                    </ol>
                    <Alert type="error">
                      <strong>Erro clássico (SignatureDoesNotMatch):</strong> se você gerar a URL assinada com <code>ContentType: application/pdf</code>, o frontend/curl precisa enviar <strong>exatamente</strong> esse mesmo header <code>Content-Type: application/pdf</code> no PUT.
                    </Alert>
                    <CodeSnippet
                      title="PHP / Laravel — Gerar URL assinada para Upload (PutObject)"
                      onCopy={copyToClipboard}
                      code={`$s3 = new \\Aws\\S3\\S3Client([
    'version'                 => 'latest',
    'region'                  => 'us-east-1',
    'endpoint'                => 'https://127.0.0.1:9297',
    'use_path_style_endpoint' => true,
    'credentials'             => ['key' => 'test', 'secret' => 'test'],
    'http'                    => ['verify' => env('AWS_CA_BUNDLE', true)],
]);

$cmd = $s3->getCommand('PutObject', [
    'Bucket'      => 'app-uploads-local',
    'Key'         => 'invoices/fatura-101.pdf',
    'ContentType' => 'application/pdf',
]);

$uploadUrl = (string) $s3->createPresignedRequest($cmd, '+15 minutes')->getUri();`}
                    />
                    <CodeSnippet
                      title="Frontend — Enviar arquivo direto para o S3 com a URL assinada"
                      onCopy={copyToClipboard}
                      code={`await fetch(uploadUrl, {
  method: "PUT",
  headers: { "Content-Type": file.type }, // PRECISA ser igual ao assinado!
  body: file,
});`}
                    />
                    <CodeSnippet
                      title="Testar upload via cURL no terminal"
                      onCopy={copyToClipboard}
                      code={`curl -X PUT "$UPLOAD_URL" \\
  --cacert ~/.aws/emulator/9297/ca.pem \\
  -H "Content-Type: application/pdf" \\
  --data-binary @fatura-101.pdf`}
                    />
                  </SpaceBetween>
                </Container>
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 3: SQS & DLQ ==================== */
          {
            id: "sqs",
            label: "3. SQS & DLQ",
            content: (
              <SpaceBetween size="l">
                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["sqs"])}>Abrir Amazon SQS</Button>}>
                      O que é Amazon SQS (Simple Queue Service)?
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      <strong>Analogia:</strong> é uma fila de atendimento de banco. Um cliente coloca um pedido na fila (<code>SendMessage</code>) e vai embora rápido. Um ou mais atendentes (<strong>workers</strong>) pegam o próximo pedido da fila (<code>ReceiveMessage</code>), atendem com calma e marcam como finalizado (<code>DeleteMessage</code>).
                    </Box>
                    <Alert type="info">
                      <strong>Ponto mais importante:</strong> a fila SQS é <strong>PULL</strong>! Ela <strong>não</strong> dispara uma URL HTTP sozinha. É o seu worker (ex.: <code>php artisan queue:work sqs</code> ou <code>node examples/worker.mjs</code>) que fica em loop perguntando se chegou mensagem.
                    </Alert>
                    <ColumnLayout columns={2}>
                      <div>
                        <Box variant="h3">Ciclo de vida da mensagem</Box>
                        <ol>
                          <li><strong>SendMessage:</strong> mensagem entra na fila <code>faturamento-queue</code>.</li>
                          <li><strong>ReceiveMessage:</strong> worker pega a mensagem e ganha um <code>ReceiptHandle</code>.</li>
                          <li><strong>VisibilityTimeout (5s no lab):</strong> mensagem fica escondida para outros workers enquanto é processada.</li>
                          <li><strong>DeleteMessage:</strong> se deu certo, o worker deleta.</li>
                          <li><strong>Se deu erro:</strong> após 5s ela reaparece para nova tentativa.</li>
                          <li><strong>maxReceiveCount (3 no lab):</strong> após 3 falhas, o SQS move automaticamente para a <strong>DLQ</strong> (<code>faturamento-dlq</code>).</li>
                        </ol>
                      </div>
                      <div>
                        <Box variant="h3">Standard vs FIFO</Box>
                        <ul>
                          <li><strong>Standard:</strong> altíssima velocidade, entrega "pelo menos uma vez" (pode duplicar → use <strong>idempotência</strong>!).</li>
                          <li><strong>FIFO (<code>.fifo</code>):</strong> ordem exata e processamento exatamente uma vez, usando <code>MessageGroupId</code>.</li>
                        </ul>
                        <Box variant="h3">Idempotência</Box>
                        <Box variant="p">
                          Salve <code>event_id</code> + <code>consumer</code> em uma tabela com chave <code>UNIQUE</code> (<code>processed_events</code>) dentro de transação. Se a mesma mensagem chegar 2 vezes, o banco ignora a duplicada.
                        </Box>
                      </div>
                    </ColumnLayout>
                    <CodeSnippet
                      title="Comandos AWS CLI úteis para SQS"
                      onCopy={copyToClipboard}
                      code={`# Listar filas
aws sqs list-queues --endpoint-url https://127.0.0.1:9297

# Enviar mensagem de teste
aws sqs send-message \\
  --queue-url https://127.0.0.1:9297/000000000000/faturamento-queue \\
  --message-body '{"event_id":"evt-1","pedido_id":101}' \\
  --endpoint-url https://127.0.0.1:9297

# Ler mensagens da DLQ
aws sqs receive-message \\
  --queue-url https://127.0.0.1:9297/000000000000/faturamento-dlq \\
  --max-number-of-messages 5 \\
  --endpoint-url https://127.0.0.1:9297`}
                    />
                  </SpaceBetween>
                </Container>
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 4: SNS (FAN-OUT) ==================== */
          {
            id: "sns",
            label: "4. SNS (Fan-out)",
            content: (
              <SpaceBetween size="l">
                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["sns"])}>Abrir Amazon SNS</Button>}>
                      O que é Amazon SNS (Simple Notification Service)?
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      <strong>Analogia:</strong> é um megafone / grupo de aviso. Quando algo acontece ("Pedido criado!"), o serviço publica <strong>1 única vez</strong> no tópico <code>pedidos-events</code>, e o SNS entrega uma cópia <strong>imediatamente (PUSH)</strong> para todos os inscritos:
                    </Box>
                    <ul>
                      <li><strong>SQS <code>faturamento-queue</code>:</strong> vai cobrar o cartão e emitir nota.</li>
                      <li><strong>SQS <code>notificacoes-queue</code>:</strong> vai enviar e-mail / WhatsApp.</li>
                      <li><strong>Webhook HTTP/HTTPS:</strong> faz POST direto para uma URL se você inscrever <code>--protocol http</code>.</li>
                    </ul>
                    <Box variant="h3">Como criar e conectar no emulador pela UI</Box>
                    <ol>
                      <li>Abra <strong>Amazon SNS</strong> (<code>#/sns</code>) e clique em <strong>Create topic</strong>.</li>
                      <li>Clique no nome do tópico criado → <strong>Create subscription</strong>.</li>
                      <li>Escolha <strong>Amazon SQS</strong>, selecione a fila desejada e mantenha <strong>Raw message delivery</strong> marcado.</li>
                      <li>Clique em <strong>Publish message</strong> para disparar o JSON para todas as filas inscritas ao mesmo tempo.</li>
                    </ol>
                    <Box variant="h3">Fluxo completo de comunicação</Box>
                    <pre className="aws-code-block">{`[API Laravel / Node]
       │  (sns.publish)
       ▼
[SNS: pedidos-events] ──(fan-out, RawMessageDelivery=true)──┐
       │                                                    │
       ▼                                                    ▼
[SQS: faturamento-queue]                        [SQS: notificacoes-queue]
  (VisibilityTimeout=5s,                                    │
   maxReceiveCount=3)                                       ▼
   │             │                                 [Worker Notificações]
 (3 falhas)  (sucesso)
   ▼             ▼
[SQS: faturamento-dlq]   [Worker / Lambda] ──▶ [DynamoDB / S3 / Secrets]`}</pre>
                    <Table
                      variant="embedded"
                      items={[
                        { aspect: "Modelo", sqs: "PULL (worker busca)", sns: "PUSH (envia na hora)" },
                        { aspect: "Quantos leem a mesma mensagem", sqs: "1 consumidor", sns: "Vários inscritos (Fan-out)" },
                        { aspect: "Retenção / retry se cair", sqs: "Sim (guarda até 14 dias)", sns: "Curto (por isso usa SNS → SQS!)" },
                      ]}
                      columnDefinitions={[
                        { id: "a", header: "Característica", cell: (r) => <strong>{r.aspect}</strong> },
                        { id: "sqs", header: "SQS (Fila)", cell: (r) => r.sqs },
                        { id: "sns", header: "SNS (Tópico)", cell: (r) => r.sns },
                      ]}
                    />
                    <CodeSnippet
                      title="Publicar 1 evento que cai nas DUAS filas (RawMessageDelivery=true)"
                      onCopy={copyToClipboard}
                      code={`aws sns publish \\
  --topic-arn arn:aws:sns:us-east-1:000000000000:pedidos-events \\
  --message '{"event_id":"evt-100","event_type":"order.created","pedido_id":100}' \\
  --endpoint-url https://127.0.0.1:9297`}
                    />
                    <CodeSnippet
                      title="Inscrever uma URL HTTP (webhook) no tópico SNS"
                      onCopy={copyToClipboard}
                      code={`aws sns subscribe \\
  --topic-arn arn:aws:sns:us-east-1:000000000000:pedidos-events \\
  --protocol http \\
  --notification-endpoint http://host.docker.internal:8000/api/webhooks/pedidos \\
  --endpoint-url https://127.0.0.1:9297`}
                    />
                  </SpaceBetween>
                </Container>
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 5: LAMBDA ==================== */
          {
            id: "lambda",
            label: "5. Lambda",
            content: (
              <SpaceBetween size="l">
                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["lambda"])}>Abrir AWS Lambda</Button>}>
                      O que é AWS Lambda (Serverless / FaaS)?
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      <strong>Analogia:</strong> é uma única função solta na nuvem que fica desligada (custo zero!) e só acorda por alguns milissegundos quando um evento acontece (uma requisição HTTP, um upload no S3 ou uma mensagem chegando no SQS).
                    </Box>
                    <ul>
                      <li><strong>Handler:</strong> o ponto de entrada (ex.: <code>index.handler</code>). Recebe <code>event</code> (dados que dispararam) e <code>context</code> (tempo restante, request id).</li>
                      <li><strong>Execution Role (IAM):</strong> define quais serviços a Lambda pode acessar (ex.: ler segredo, gravar no S3).</li>
                      <li><strong>Event Source Mapping:</strong> cola automática entre <strong>SQS → Lambda</strong> (aqui sim a Lambda é disparada automaticamente!).</li>
                    </ul>
                    <CodeSnippet
                      title="Exemplo mínimo de função Lambda (Python)"
                      onCopy={copyToClipboard}
                      code={`import json

def handler(event, context):
    print("Evento recebido:", json.dumps(event))
    return {
        "statusCode": 200,
        "body": json.dumps({"ok": True, "mensagem": "Processado com sucesso!"})
    }`}
                    />
                    <CodeSnippet
                      title="Conectar fila SQS para disparar uma Lambda automaticamente"
                      onCopy={copyToClipboard}
                      code={`aws lambda create-event-source-mapping \\
  --function-name minha-funcao \\
  --event-source-arn arn:aws:sqs:us-east-1:000000000000:faturamento-queue \\
  --batch-size 1 \\
  --endpoint-url https://127.0.0.1:9297`}
                    />
                  </SpaceBetween>
                </Container>
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 6: SECRETS, DYNAMODB & IAM ==================== */
          {
            id: "security",
            label: "6. Secrets, DynamoDB & IAM",
            content: (
              <SpaceBetween size="l">
                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["secretsmanager"])}>Abrir Secrets Manager</Button>}>
                      AWS Secrets Manager
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      <strong>Para que serve:</strong> cofre criptografado para guardar senhas de banco, tokens de API e chaves privadas — para você <strong>nunca</strong> commitar senhas no Git nem espalhar em vários arquivos <code>.env</code>.
                    </Box>
                    <CodeSnippet
                      title="Ler o segredo /prod/backend/database via CLI"
                      onCopy={copyToClipboard}
                      code={`aws secretsmanager get-secret-value \\
  --secret-id /prod/backend/database \\
  --endpoint-url https://127.0.0.1:9297`}
                    />
                  </SpaceBetween>
                </Container>

                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["dynamodb"])}>Abrir DynamoDB</Button>}>
                      Amazon DynamoDB (Banco NoSQL)
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      <strong>Analogia:</strong> é uma tabela chave-valor ultrarrápida (milissegundos) que escala sem gerenciar servidor. Diferente do MySQL, cada linha (<strong>Item</strong>) pode ter colunas diferentes — só a <strong>Partition Key</strong> (e opcionalmente <strong>Sort Key</strong>) é obrigatória.
                    </Box>
                    <ul>
                      <li><strong>Uso clássico:</strong> carrinhos de compra, sessões, logs de auditoria e <strong>controle de idempotência</strong> (<code>PutItem</code> com condição <code>attribute_not_exists(event_id)</code>).</li>
                    </ul>
                  </SpaceBetween>
                </Container>

                <Container
                  header={
                    <Header variant="h2" actions={<Button onClick={() => navigate(["iam", "simulator"])}>Abrir IAM Simulator</Button>}>
                      AWS IAM (Identidade e Permissões)
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <Box variant="p">
                      O IAM controla <strong>quem</strong> pode fazer <strong>o quê</strong> em <strong>qual recurso</strong>. Na AWS, tudo começa <strong>NEGADO por padrão</strong> (<em>implicit deny</em>).
                    </Box>
                    <ul>
                      <li><strong>Role:</strong> identidade temporária assumida por uma aplicação (EC2, ECS, Lambda). <em>Em produção, use sempre Role — nunca chaves fixas!</em></li>
                      <li><strong>Trust Policy:</strong> diz <em>quem</em> pode assumir a Role (ex.: <code>lambda.amazonaws.com</code>).</li>
                      <li><strong>Permission Policy:</strong> JSON com <code>Effect</code> (<code>Allow</code>/<code>Deny</code>), <code>Action</code> (ex.: <code>s3:GetObject</code>) e <code>Resource</code> (ARN). Um <code>Deny</code> sempre vence qualquer <code>Allow</code>.</li>
                    </ul>
                  </SpaceBetween>
                </Container>

                <Table
                  header={<Header variant="h2">Como criar e configurar os demais serviços na UI</Header>}
                  items={[
                    { svc: "EventBridge", route: ["eventbridge"], how: "Create event bus / Create rule (event pattern JSON + fila SQS target) → Send event." },
                    { svc: "API Gateway", route: ["apigateway"], how: "Create REST API (v1) ou HTTP API (v2) → abra para testar rotas e Invoke URL." },
                    { svc: "Step Functions", route: ["stepfunctions"], how: "Create state machine (STANDARD/EXPRESS, IAM Role, ASL JSON) → Start execution." },
                    { svc: "AppSync", route: ["appsync"], how: "Create GraphQL API (API_KEY ou AWS_IAM) → inspecione Data sources e Resolvers." },
                  ]}
                  trackBy="svc"
                  columnDefinitions={[
                    { id: "svc", header: "Serviço", cell: (r) => <Button variant="link" onClick={() => navigate(r.route)}>{r.svc}</Button> },
                    { id: "how", header: "Passo a passo na UI", cell: (r) => r.how },
                  ]}
                />
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 7: GLOSSÁRIO & PRODUÇÃO ==================== */
          {
            id: "glossary",
            label: "7. Glossário & Produção",
            content: (
              <SpaceBetween size="l">
                <Table
                  header={<Header variant="h2" counter={`(${GLOSSARY.length})`}>Glossário AWS para iniciantes</Header>}
                  items={GLOSSARY}
                  trackBy="term"
                  columnDefinitions={[
                    { id: "t", header: "Termo", cell: (r) => <strong>{r.term}</strong> },
                    { id: "d", header: "Explicação simples", cell: (r) => r.desc },
                  ]}
                />

                <Table
                  header={<Header variant="h2">Checklist: Local (Emulador) → AWS Oficial (Produção)</Header>}
                  items={PROD_CHECKLIST}
                  trackBy="item"
                  columnDefinitions={[
                    { id: "item", header: "Item", cell: (r) => <strong>{r.item}</strong> },
                    { id: "local", header: "Local (aws-emulator)", cell: (r) => <span className="mono">{r.local}</span> },
                    { id: "prod", header: "Produção (AWS real)", cell: (r) => r.prod },
                  ]}
                />
              </SpaceBetween>
            ),
          },

          /* ==================== ABA 8: TODOS OS 38 CONSOLES ==================== */
          {
            id: "consoles",
            label: `8. Todos os Consoles (${allGuideEntries.length})`,
            content: (
              <SpaceBetween size="l">
                <Alert type="info">
                  Em qualquer página do emulador você também pode clicar em <strong>Manual da página</strong> na barra superior para abrir este guia interativo na lateral sem sair da tela. As regiões habilitadas são apenas <strong>us-east-1</strong> (padrão com os 14 recursos) e <strong>sa-east-1</strong>.
                </Alert>

                <Container
                  header={
                    <Header variant="h2" counter={`(${filteredGuides.length})`}>
                      Diretório interativo — Como usar e configurar cada página
                    </Header>
                  }
                >
                  <SpaceBetween size="m">
                    <TextFilter
                      filteringText={guideSearch}
                      filteringPlaceholder="Buscar serviço (ex.: route53, s3, opensearch, eks, firehose, ssm...)"
                      onChange={({ detail }) => setGuideSearch(detail.filteringText)}
                    />
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      <Button variant={guideCat === "all" ? "primary" : "normal"} onClick={() => setGuideCat("all")}>
                        Todas ({allGuideEntries.length})
                      </Button>
                      {guideCategories.map((cat) => (
                        <Button key={cat} variant={guideCat === cat ? "primary" : "normal"} onClick={() => setGuideCat(guideCat === cat ? "all" : cat)}>
                          {cat}
                        </Button>
                      ))}
                    </div>

                    <SpaceBetween size="m">
                      {filteredGuides.map(([key, g]) => {
                        const completed = g.checklist.filter((_, idx) => guideChecks[`${key}:${idx}`]).length;
                        const pct = g.checklist.length ? Math.round((completed / g.checklist.length) * 100) : 0;
                        return (
                          <Container
                            key={key}
                            header={
                              <Header
                                variant="h3"
                                description={`${g.category} · ${g.summary}`}
                                actions={
                                  <SpaceBetween direction="horizontal" size="xs">
                                    <Button iconName="copy" onClick={() => copyToClipboard(g.configTitle, g.configCode)}>
                                      Copiar CLI
                                    </Button>
                                    <Button variant="primary" onClick={() => navigate(g.route)}>
                                      Abrir página
                                    </Button>
                                  </SpaceBetween>
                                }
                              >
                                {g.title}
                              </Header>
                            }
                          >
                            <SpaceBetween size="s">
                              <ColumnLayout columns={2}>
                                <div>
                                  <Box fontWeight="bold" fontSize="body-s">Como usar na tela</Box>
                                  <ol style={{ margin: "6px 0 0", paddingLeft: 18, lineHeight: 1.5, fontSize: 13 }}>
                                    {g.howToUse.map((s, i) => <li key={i}>{s}</li>)}
                                  </ol>
                                </div>
                                <div>
                                  <Box fontWeight="bold" fontSize="body-s">{g.configTitle}</Box>
                                  <pre className="aws-code-block" style={{ marginTop: 6, fontSize: 11.5 }}>{g.configCode}</pre>
                                </div>
                              </ColumnLayout>
                              {g.tip && <Alert type="info">{g.tip}</Alert>}
                              <ExpandableSection headerText={`Checklist prático (${completed}/${g.checklist.length})`}>
                                <SpaceBetween size="xs">
                                  <ProgressBar value={pct} label="Progresso" />
                                  {g.checklist.map((item, idx) => {
                                    const ck = `${key}:${idx}`;
                                    return (
                                      <Checkbox
                                        key={ck}
                                        checked={Boolean(guideChecks[ck])}
                                        onChange={({ detail }) => toggleGuideCheck(ck, detail.checked)}
                                      >
                                        {item}
                                      </Checkbox>
                                    );
                                  })}
                                </SpaceBetween>
                              </ExpandableSection>
                            </SpaceBetween>
                          </Container>
                        );
                      })}
                    </SpaceBetween>
                  </SpaceBetween>
                </Container>
              </SpaceBetween>
            ),
          },
        ]}
      />
    </SpaceBetween>
  );
}
