import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useEffect, useState } from "react";
import { useConsole } from "./consoleContext";
import { navigate } from "./router";
import { EXTRA_PAGE_GUIDES } from "./extraGuides";

export interface PageGuide {
  title: string;
  category: string;
  summary: string;
  howToUse: string[];
  configTitle: string;
  configCode: string;
  tip?: string;
  checklist: string[];
  route: string[];
}

const GUIDE_STORAGE_KEY = "aws_page_guide_checks_v1";

function loadChecks(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(GUIDE_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

export function useGuideChecks() {
  const [checks, setChecks] = useState<Record<string, boolean>>(loadChecks);
  const toggle = (key: string, checked: boolean) => {
    setChecks((prev) => {
      const next = { ...prev, [key]: checked };
      try {
        localStorage.setItem(GUIDE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };
  return { checks, toggle };
}

export const PAGE_GUIDES: Record<string, PageGuide> = {
  home: {
    title: "Console Home",
    category: "Core",
    summary: "Painel central com status do emulador, contagem real dos recursos nas 2 regiões habilitadas (us-east-1 e sa-east-1) e acesso aos 38 consoles Cloudscape.",
    howToUse: [
      "Verifique o card 'Emulator Health' para confirmar AVAILABLE e a região ativa (us-east-1).",
      "Confira a tabela 'Recursos do Sistema & Laboratório' (14/14 recursos criados pelos scripts de bootstrap).",
      "Use o filtro 'All services' (padrão: Dedicated consoles) ou o menu Services no topo.",
    ],
    configTitle: "Healthcheck e bootstrap rápido",
    configCode: `curl -sS http://127.0.0.1:8080/api/health
cd ~/aws-emulator/emulator-ui && ./infra/bootstrap.sh`,
    tip: "Se os recursos aparecerem como 'Ausente', confira se a região selecionada no topo direito é us-east-1.",
    checklist: [
      "Confirmar Emulator Health = AVAILABLE",
      "Confirmar 14/14 recursos ativos em us-east-1",
      "Abrir o menu Services ou alternar entre Light/Dark",
    ],
    route: [],
  },
  s3: {
    title: "Amazon S3",
    category: "Core / Armazenamento",
    summary: "Armazenamento de objetos (arquivos, imagens, notas fiscais, backups e e-mails arquivados) organizados em buckets.",
    howToUse: [
      "Clique em um bucket (ex.: app-uploads-local ou nao-seguidores-local).",
      "Use 'Create folder' para criar prefixos (ex.: invoices/, avatars/) e 'Upload' para enviar arquivos.",
      "Selecione um objeto para 'Copy S3 URI', 'Copy URL', 'Download', 'Open' ou 'Delete'.",
    ],
    configTitle: "Laravel (.env) & AWS CLI",
    configCode: `AWS_ENDPOINT_URL=https://127.0.0.1:9297
AWS_USE_PATH_STYLE_ENDPOINT=true
AWS_BUCKET=app-uploads-local

aws s3 ls s3://app-uploads-local/ --endpoint-url https://127.0.0.1:9297`,
    tip: "Fora de us-east-1 (ex.: sa-east-1), o S3 exige LocationConstraint — o emulator-ui já envia automaticamente. Em apps locais, sempre ative use_path_style_endpoint=true.",
    checklist: [
      "Abrir app-uploads-local e inspecionar invoices/",
      "Fazer upload de um arquivo de teste",
      "Copiar o comando CLI equivalente no API History",
    ],
    route: ["s3"],
  },
  sqs: {
    title: "Amazon SQS",
    category: "Core / Mensageria",
    summary: "Filas de mensagens assíncronas para desacoplar tarefas pesadas (faturamento, e-mails, processamento) com suporte a Dead-Letter Queue (DLQ).",
    howToUse: [
      "Use 'Create queue' (Wizard) para escolher Standard ou FIFO, VisibilityTimeout e associar uma DLQ.",
      "Selecione uma fila e clique em 'Send and receive messages' para publicar JSON e fazer 'Poll for messages'.",
      "Use 'Simulate Poison Messages (Test DLQ)' e depois 'Redrive' na DLQ para praticar recuperação de falhas.",
    ],
    configTitle: "Variáveis & CLI SQS",
    configCode: `SQS_PREFIX=https://127.0.0.1:9297/000000000000
aws sqs list-queues --endpoint-url https://127.0.0.1:9297`,
    tip: "Na loja Veloce, o worker automático 'php artisan shop:work --interval=3' consome ns-jobs-queue e ns-notificacoes-queue a cada 3 segundos.",
    checklist: [
      "Inspecionar faturamento-queue e faturamento-dlq",
      "Testar envio + polling em 'Send and receive messages'",
      "Simular poison message e fazer Redrive da DLQ",
    ],
    route: ["sqs"],
  },
  sns: {
    title: "Amazon SNS",
    category: "Core / Mensageria",
    summary: "Tópicos Pub/Sub para fan-out: um único evento publicado (ex.: order.created) é copiado automaticamente para várias filas SQS ou webhooks.",
    howToUse: [
      "Abra um tópico (ex.: pedidos-events ou ns-eventos).",
      "Em 'Create subscription', escolha SQS e ative 'Raw message delivery' para entregar JSON limpo.",
      "Clique em 'Publish message' para disparar o evento para todas as filas inscritas ao mesmo tempo.",
    ],
    configTitle: "Publicar evento via AWS CLI",
    configCode: `aws sns publish \\
  --topic-arn arn:aws:sns:us-east-1:000000000000:pedidos-events \\
  --message '{"event_id":"evt-1","event_type":"order.created"}' \\
  --endpoint-url https://127.0.0.1:9297`,
    tip: "No aws-emulator (assim como na AWS real), a fila SQS precisa de Queue Policy permitindo sns.amazonaws.com executar sqs:SendMessage. Esta UI já anexa a policy automaticamente ao criar a assinatura.",
    checklist: [
      "Abrir pedidos-events e conferir as filas inscritas",
      "Publicar uma mensagem JSON de teste",
      "Confirmar entrega nas filas no console do SQS",
    ],
    route: ["sns"],
  },
  secretsmanager: {
    title: "AWS Secrets Manager",
    category: "Segurança & Config",
    summary: "Cofre seguro para credenciais de banco, tokens de API e chaves sensíveis fora do código-fonte e do .env.",
    howToUse: [
      "Clique em 'Store a new secret' para percorrer o Wizard de 4 passos (tipo → chave/valor ou JSON → nome/tags → revisão).",
      "Abra /prod/backend/database e clique em 'Retrieve secret value' para ver o JSON real.",
      "Copie os snippets prontos de PHP/Laravel, Node.js, Python ou AWS CLI na aba SDK Snippets.",
    ],
    configTitle: "Ler segredo pela CLI",
    configCode: `aws secretsmanager get-secret-value \\
  --secret-id /prod/backend/database \\
  --endpoint-url https://127.0.0.1:9297`,
    tip: "Em produção, substitua credenciais estáticas por IAM Role e faça cache do segredo para evitar chamadas repetidas a cada request.",
    checklist: [
      "Recuperar o valor de /prod/backend/database",
      "Criar um segredo de teste pelo Wizard",
      "Copiar o snippet PHP/Laravel ou Node.js",
    ],
    route: ["secretsmanager"],
  },
  dynamodb: {
    title: "Amazon DynamoDB",
    category: "Dados & Busca",
    summary: "Banco NoSQL chave-valor ultra rápido. Aqui é usado para garantir idempotência atômica (evitar cobrar o mesmo pedido duas vezes).",
    howToUse: [
      "Abra a tabela ns-processed-events para visualizar itens gravados pelo worker de faturamento.",
      "Use 'Create table' para definir Partition Key (e Sort Key opcional) e testar consultas.",
      "Use 'Put item' / 'Query' / 'Scan' para inspecionar documentos JSON.",
    ],
    configTitle: "Listar e inspecionar tabela via CLI",
    configCode: `aws dynamodb scan \\
  --table-name ns-processed-events \\
  --endpoint-url https://127.0.0.1:9297`,
    tip: "O worker da loja grava event_id com ConditionExpression='attribute_not_exists(event_id)' — se o evento já foi processado, o DynamoDB rejeita e evita duplicidade.",
    checklist: [
      "Abrir ns-processed-events e conferir os itens",
      "Criar uma tabela de teste ou adicionar um item",
      "Executar scan no CloudShell",
    ],
    route: ["dynamodb"],
  },
  lambda: {
    title: "AWS Lambda",
    category: "Compute & Containers",
    summary: "Funções serverless executadas sob demanda sem gerenciar servidores (ex.: processar eventos, gerar miniaturas, webhooks).",
    howToUse: [
      "Abra ns-process-event para ver runtime, handler, memória e timeout.",
      "Use 'Create function' para criar uma nova função ou edite o código inline.",
      "Dispare uma invocação de teste passando payload JSON e inspecione a resposta.",
    ],
    configTitle: "Invocar Lambda via CLI",
    configCode: `aws lambda invoke \\
  --function-name ns-process-event \\
  --payload '{"ping":true}' /tmp/lambda-out.json \\
  --endpoint-url https://127.0.0.1:9297 && cat /tmp/lambda-out.json`,
    tip: "Lembre que o handler (ex.: index.handler) precisa bater com o nome do arquivo dentro do pacote ZIP.",
    checklist: [
      "Inspecionar a função ns-process-event",
      "Criar ou editar uma função de teste",
      "Executar uma invocação de teste",
    ],
    route: ["lambda"],
  },
  iam: {
    title: "AWS IAM",
    category: "Segurança & Config",
    summary: "Controle de identidade e permissões: Users, Groups, Roles e Policies (quem pode fazer qual ação em qual recurso).",
    howToUse: [
      "Use o menu interno para navegar entre Users, User groups, Roles, Policies e Policy Simulator.",
      "Abra backend-app-role para inspecionar 'Permissions' e 'Trust relationships' (JSON).",
      "No Policy Simulator, escolha Role + Action + Resource para receber Allowed ou Denied.",
    ],
    configTitle: "Listar Roles via CLI",
    configCode: `aws iam list-roles --endpoint-url https://127.0.0.1:9297
aws iam get-role --role-name backend-app-role --endpoint-url https://127.0.0.1:9297`,
    tip: "Firehose exige uma role própria que confie em firehose.amazonaws.com (já criada como firehose-delivery-role pelo bootstrap.sh).",
    checklist: [
      "Abrir backend-app-role e revisar Permissions",
      "Testar s3:GetObject (Allowed) no Policy Simulator",
      "Testar sqs:DeleteQueue (Denied) no Policy Simulator",
    ],
    route: ["iam", "roles"],
  },
  apigateway: {
    title: "Amazon API Gateway",
    category: "Core / APIs",
    summary: "Gateway gerenciado para expor APIs REST e HTTP na frente de Lambdas ou backends.",
    howToUse: [
      "Clique em 'Create API' para criar uma API REST ou HTTP.",
      "Abra a API para inspecionar rotas, recursos, estágios e JSON de configuração.",
    ],
    configTitle: "Listar APIs REST via CLI",
    configCode: `aws apigateway get-rest-apis --endpoint-url https://127.0.0.1:9297
aws apigatewayv2 get-apis --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar uma API REST ou HTTP de teste", "Inspecionar os endpoints gerados"],
    route: ["apigateway"],
  },
  eventbridge: {
    title: "Amazon EventBridge",
    category: "Core / Mensageria",
    summary: "Barramento de eventos (event bus) com regras que roteiam eventos JSON por padrões de conteúdo.",
    howToUse: [
      "Visualize o barramento default e crie um bus customizado se quiser.",
      "Clique em 'Create rule' para definir um padrão JSON (EventPattern) e destinos.",
    ],
    configTitle: "Listar buses e regras",
    configCode: `aws events list-event-buses --endpoint-url https://127.0.0.1:9297
aws events list-rules --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar uma regra com EventPattern JSON", "Confirmar regra ativa no barramento"],
    route: ["eventbridge"],
  },
  stepfunctions: {
    title: "AWS Step Functions",
    category: "Compute & Containers",
    summary: "Orquestração visual de fluxos de trabalho (máquinas de estado em Amazon States Language JSON).",
    howToUse: [
      "Clique em 'Create state machine' e defina o JSON ASL (ex.: Pass → Succeed).",
      "Inicie execuções passando um JSON de entrada e acompanhe o status.",
    ],
    configTitle: "Listar State Machines",
    configCode: `aws stepfunctions list-state-machines --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar uma state machine simples", "Disparar uma execução de teste"],
    route: ["stepfunctions"],
  },
  appsync: {
    title: "AWS AppSync",
    category: "Core / APIs",
    summary: "APIs GraphQL gerenciadas para web e mobile com integração a DynamoDB e Lambda.",
    howToUse: ["Clique em 'Create API' para provisionar uma API GraphQL e inspecionar seu ARN/endpoint."],
    configTitle: "Listar APIs GraphQL",
    configCode: `aws appsync list-graphql-apis --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar uma API GraphQL de teste", "Inspecionar os detalhes no modal"],
    route: ["appsync"],
  },
  opensearch: {
    title: "Amazon OpenSearch Service",
    category: "Dados & Busca",
    summary: "Domínios gerenciados de busca textual e analytics (control-plane emulado localmente).",
    howToUse: [
      "Clique em 'Create domain', informe um nome minúsculo (ex.: catalog-search) e versão opcional.",
      "Abra o domínio para copiar ARN/Endpoint e inspecionar o JSON completo.",
      "Use 'Delete' quando terminar o teste.",
    ],
    configTitle: "Criar/listar domínio via CLI",
    configCode: `aws opensearch list-domain-names --endpoint-url https://127.0.0.1:9297`,
    tip: "O aws-emulator emula criação/metadados (control-plane), mas não sobe um motor de indexação Lucene/OpenSearch real.",
    checklist: ["Criar um domínio OpenSearch de teste", "Abrir detalhes e copiar o ARN", "Deletar o domínio ao concluir"],
    route: ["opensearch"],
  },
  es: {
    title: "Amazon Elasticsearch Service",
    category: "Dados & Busca",
    summary: "API legada de domínios Elasticsearch (antecessora do OpenSearch). Control-plane emulado localmente.",
    howToUse: [
      "Clique em 'Create domain' para criar um domínio ES (ex.: logs-es).",
      "Abra o domínio para ver Endpoint, ARN e status.",
    ],
    configTitle: "Listar domínios ES via CLI",
    configCode: `aws es list-domain-names --endpoint-url https://127.0.0.1:9297`,
    tip: "Projetos novos devem preferir OpenSearch Service. Ambos aqui simulam apenas metadados/control-plane.",
    checklist: ["Criar um domínio ES de teste", "Inspecionar JSON e excluir"],
    route: ["es"],
  },
  route53: {
    title: "Amazon Route 53",
    category: "Rede & Domínios",
    summary: "Serviço DNS gerenciado: Hosted Zones e registros A, AAAA, CNAME, TXT e MX.",
    howToUse: [
      "Clique em 'Create hosted zone' (ex.: app.local).",
      "Abra a zona e clique em 'Create record' para adicionar registros (ex.: api.app.local → 127.0.0.1).",
      "Exclua registros customizados antes de remover a zona.",
    ],
    configTitle: "Listar Hosted Zones via CLI",
    configCode: `aws route53 list-hosted-zones --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar hosted zone app.local", "Adicionar registro A api.app.local", "Excluir o registro e a zona"],
    route: ["route53"],
  },
  route53domains: {
    title: "Route 53 Domains",
    category: "Rede & Domínios",
    summary: "Registro de domínios, consulta de disponibilidade, tabela de preços por TLD e histórico de operações.",
    howToUse: [
      "Na aba 'Check & Register domain', pesquise um domínio e clique em 'Check availability'.",
      "Clique em 'Register domain' para registrar na conta local.",
      "Confira o resultado em 'Registered domains' e 'Operations'; use 'Delete' para limpar.",
    ],
    configTitle: "Consultar disponibilidade via CLI",
    configCode: `aws route53domains check-domain-availability \\
  --domain-name minha-empresa-teste.com \\
  --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Checar disponibilidade de um domínio", "Consultar a aba TLD Pricing", "Registrar e depois deletar o domínio de teste"],
    route: ["route53domains"],
  },
  ses: {
    title: "Amazon SES",
    category: "Core / Mensageria",
    summary: "Envio transacional de e-mails com verificação de identidades (endereços e domínios) e templates.",
    howToUse: [
      "Em 'Identities', clique em 'Verify email identity' para liberar um remetente de teste.",
      "Use a aba 'Email templates' para gerenciar templates registrados.",
    ],
    configTitle: "Verificar remetente via CLI",
    configCode: `aws ses verify-email-identity --email-address noreply@exemplo.com --endpoint-url https://127.0.0.1:9297
aws ses list-identities --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Verificar um e-mail remetente", "Confirmar identidade listada"],
    route: ["ses"],
  },
  ssm: {
    title: "AWS Systems Manager (Parameter Store)",
    category: "Segurança & Config",
    summary: "Armazena parâmetros de configuração não-binários (String, StringList, SecureString) por caminho hierárquico.",
    howToUse: [
      "Clique em 'Create parameter' (ex.: /app/dev/api-url).",
      "Selecione um parâmetro e clique em 'Reveal value' para ler o valor descriptografado.",
    ],
    configTitle: "Criar e ler parâmetro via CLI",
    configCode: `aws ssm put-parameter --name /app/dev/url --value https://api.local --type String --endpoint-url https://127.0.0.1:9297
aws ssm get-parameter --name /app/dev/url --with-decryption --endpoint-url https://127.0.0.1:9297`,
    tip: "Use Parameter Store para configs simples/baratas e Secrets Manager quando precisar de rotação automática.",
    checklist: ["Criar parâmetro /app/dev/url", "Usar 'Reveal value' na tabela"],
    route: ["ssm"],
  },
  kms: {
    title: "AWS KMS",
    category: "Segurança & Config",
    summary: "Gerenciamento de chaves criptográficas simétricas/assimétricas e aliases (usadas por S3, Secrets, EBS, etc.).",
    howToUse: [
      "Em 'Customer keys', clique em 'Create key' e inspecione o KeyId retornado.",
      "Em 'Aliases', crie um alias amigável (ex.: alias/minha-app) apontando para o KeyId.",
    ],
    configTitle: "Listar chaves via CLI",
    configCode: `aws kms list-keys --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar uma chave KMS de teste", "Criar um alias apontando para a chave"],
    route: ["kms"],
  },
  logs: {
    title: "Amazon CloudWatch Logs",
    category: "Observabilidade",
    summary: "Grupos e streams de logs de aplicações, containers e funções Lambda.",
    howToUse: [
      "Clique em 'Create log group' (ex.: /app/backend).",
      "Selecione um grupo e clique em 'View streams' para inspecionar streams.",
    ],
    configTitle: "Criar log group via CLI",
    configCode: `aws logs create-log-group --log-group-name /app/backend --endpoint-url https://127.0.0.1:9297
aws logs describe-log-groups --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um log group", "Visualizar streams do grupo"],
    route: ["logs"],
  },
  ec2: {
    title: "Amazon EC2 / VPC",
    category: "Rede & Domínios",
    summary: "Consulta e criação de VPCs, Subnets, Security Groups, Key Pairs e instâncias EC2.",
    howToUse: [
      "Use as abas VPCs, Subnets, Security groups, Key pairs e Instances.",
      "Use os IDs reais de VPC (vpc-00000000000000001) e Subnets ao criar clusters EKS ou Load Balancers.",
    ],
    configTitle: "Inspecionar VPCs e Subnets",
    configCode: `aws ec2 describe-vpcs --endpoint-url https://127.0.0.1:9297
aws ec2 describe-subnets --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Anotar o VPC ID padrão", "Anotar 2 Subnet IDs para EKS/ALB", "Criar e remover um Key Pair"],
    route: ["ec2"],
  },
  rds: {
    title: "Amazon RDS",
    category: "Dados & Busca",
    summary: "Instâncias e clusters de bancos relacionais gerenciados (PostgreSQL, MySQL, MariaDB).",
    howToUse: [
      "Clique em 'Create database', escolha Engine e identificador.",
      "Use 'View JSON' para ver metadados e 'Delete' para limpar.",
    ],
    configTitle: "Listar instâncias RDS",
    configCode: `aws rds describe-db-instances --endpoint-url https://127.0.0.1:9297`,
    tip: "Assim como no OpenSearch, é emulação de API (não sobe um PostgreSQL/MySQL real).",
    checklist: ["Criar uma instância Postgres de teste", "Inspecionar JSON e excluir"],
    route: ["rds"],
  },
  ecr: {
    title: "Amazon ECR",
    category: "Compute & Containers",
    summary: "Registro privado de imagens Docker para ECS, EKS e Lambda.",
    howToUse: ["Clique em 'Create repository', informe o nome e copie o repositoryUri retornado."],
    configTitle: "Listar repositórios ECR",
    configCode: `aws ecr describe-repositories --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um repositório ECR", "Visualizar URI no JSON"],
    route: ["ecr"],
  },
  ecs: {
    title: "Amazon ECS",
    category: "Compute & Containers",
    summary: "Orquestrador de containers nativo da AWS (clusters, serviços e tasks).",
    howToUse: ["Clique em 'Create cluster' para criar um cluster e acompanhe o ARN listado."],
    configTitle: "Listar clusters ECS",
    configCode: `aws ecs list-clusters --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um cluster ECS de teste"],
    route: ["ecs"],
  },
  eks: {
    title: "Amazon EKS",
    category: "Compute & Containers",
    summary: "Clusters Kubernetes gerenciados na AWS.",
    howToUse: [
      "Clique em 'Create cluster' — Role ARN (backend-app-role) e 2 Subnet IDs já vêm pré-preenchidos.",
      "Selecione o cluster e clique em 'Describe' para inspecionar o JSON.",
    ],
    configTitle: "Listar clusters EKS",
    configCode: `aws eks list-clusters --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar cluster EKS com as subnets padrão", "Inspecionar com Describe e excluir"],
    route: ["eks"],
  },
  elbv2: {
    title: "Elastic Load Balancing (ALB / NLB)",
    category: "Rede & Domínios",
    summary: "Balanceadores de carga Application/Network e Target Groups.",
    howToUse: [
      "Na aba 'Load balancers', clique em 'Create load balancer' (subnets padrão já preenchidas).",
      "Na aba 'Target groups', crie um Target Group vinculado ao VPC ID padrão.",
    ],
    configTitle: "Listar Load Balancers",
    configCode: `aws elbv2 describe-load-balancers --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um ALB de teste", "Criar um Target Group HTTP:80"],
    route: ["elbv2"],
  },
  acm: {
    title: "AWS Certificate Manager (ACM)",
    category: "Segurança & Config",
    summary: "Certificados TLS/SSL gerenciados para CloudFront, ALB e API Gateway.",
    howToUse: ["Clique em 'Request certificate', informe o domínio (ex.: *.exemplo.com) e use 'Describe'."],
    configTitle: "Listar certificados ACM",
    configCode: `aws acm list-certificates --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Solicitar um certificado de teste", "Visualizar detalhes"],
    route: ["acm"],
  },
  cloudformation: {
    title: "AWS CloudFormation",
    category: "Compute & Containers",
    summary: "Infraestrutura como código (IaC) usando templates JSON/YAML para criar stacks inteiras.",
    howToUse: [
      "Clique em 'Create stack' — já vem com um template exemplo criando uma fila SQS.",
      "Use 'Events' para acompanhar o histórico de criação.",
    ],
    configTitle: "Listar stacks",
    configCode: `aws cloudformation list-stacks --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar uma stack com o template exemplo", "Abrir eventos e depois excluir"],
    route: ["cloudformation"],
  },
  kinesis: {
    title: "Amazon Kinesis Data Streams",
    category: "Dados & Busca",
    summary: "Streaming de dados em tempo real com shards para alto volume de eventos.",
    howToUse: ["Clique em 'Create data stream', defina o número de shards e use 'Describe' para inspecionar."],
    configTitle: "Listar streams Kinesis",
    configCode: `aws kinesis list-streams --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um data stream de 1 shard", "Inspecionar status"],
    route: ["kinesis"],
  },
  firehose: {
    title: "Amazon Data Firehose",
    category: "Dados & Busca",
    summary: "Entrega contínua de streams para destinos como S3 sem gerenciar consumidores.",
    howToUse: [
      "Clique em 'Create delivery stream' — já vem preenchido com o bucket app-uploads-local e a role firehose-delivery-role.",
      "Ao deletar, o console já envia AllowForceDelete=true.",
    ],
    configTitle: "Listar delivery streams",
    configCode: `aws firehose list-delivery-streams --endpoint-url https://127.0.0.1:9297`,
    tip: "Se usar outra IAM Role, ela precisa confiar em firehose.amazonaws.com (trust policy).",
    checklist: ["Criar um delivery stream apontando para app-uploads-local", "Excluir o stream de teste"],
    route: ["firehose"],
  },
  elasticache: {
    title: "Amazon ElastiCache",
    category: "Dados & Busca",
    summary: "Clusters gerenciados de Redis e Memcached para cache e sessões.",
    howToUse: ["Clique em 'Create cluster', escolha Redis ou Memcached e o tipo de nó (cache.t3.micro)."],
    configTitle: "Listar clusters de cache",
    configCode: `aws elasticache describe-cache-clusters --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um cluster Redis de teste", "Conferir JSON e excluir"],
    route: ["elasticache"],
  },
  cloudwatch: {
    title: "Amazon CloudWatch",
    category: "Observabilidade",
    summary: "Alarmes de métricas e dashboards operacionais da infraestrutura.",
    howToUse: [
      "Em 'Metric alarms', clique em 'Create alarm' (CPU > 80 já pré-preenchido).",
      "Em 'Dashboards', crie um dashboard JSON (ex.: {\"widgets\":[]}).",
    ],
    configTitle: "Listar alarmes e dashboards",
    configCode: `aws cloudwatch describe-alarms --endpoint-url https://127.0.0.1:9297
aws cloudwatch list-dashboards --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um alarme de teste", "Criar um dashboard JSON"],
    route: ["cloudwatch"],
  },
  "cognito-idp": {
    title: "Amazon Cognito User Pools",
    category: "Segurança & Config",
    summary: "Diretório de usuários, cadastro, login e emissão de tokens JWT.",
    howToUse: ["Clique em 'Create user pool' para criar um pool e copiar o Pool ID."],
    configTitle: "Listar User Pools",
    configCode: `aws cognito-idp list-user-pools --max-results 20 --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um User Pool de teste", "Inspecionar ID e excluir"],
    route: ["cognito-idp"],
  },
  cloudfront: {
    title: "Amazon CloudFront",
    category: "Rede & Domínios",
    summary: "CDN global na frente de buckets S3, ALBs ou servidores HTTP.",
    howToUse: [
      "Clique em 'Create distribution' informando o domínio de origem (ex.: app-uploads-local.s3.amazonaws.com).",
      "Os campos obrigatórios (MinTTL e ForwardedValues) já são enviados automaticamente.",
    ],
    configTitle: "Listar distribuições CloudFront",
    configCode: `aws cloudfront list-distributions --endpoint-url https://127.0.0.1:9297`,
    tip: "Na AWS (e no emulador), para deletar uma distribuição é preciso antes desabilitá-la via UpdateDistribution (Enabled=false) usando o ETag atual.",
    checklist: ["Criar uma distribuição apontando para o S3", "Visualizar domínio CloudFront no JSON"],
    route: ["cloudfront"],
  },
  scheduler: {
    title: "EventBridge Scheduler",
    category: "Core / Mensageria",
    summary: "Agendamentos cron/rate gerenciados agrupados em Schedule Groups.",
    howToUse: ["Crie um Schedule Group na primeira aba e inspecione agendamentos na segunda."],
    configTitle: "Listar Schedule Groups",
    configCode: `aws scheduler list-schedule-groups --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um Schedule Group de teste"],
    route: ["scheduler"],
  },
  backup: {
    title: "AWS Backup",
    category: "Segurança & Config",
    summary: "Cofres (vaults) e políticas centralizadas de backup.",
    howToUse: ["Clique em 'Create backup vault' para criar um cofre e inspecionar seu ARN."],
    configTitle: "Listar vaults",
    configCode: `aws backup list-backup-vaults --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um backup vault de teste"],
    route: ["backup"],
  },
  glue: {
    title: "AWS Glue",
    category: "Dados & Busca",
    summary: "Catálogo de dados (databases e tabelas) usado por Athena e pipelines ETL.",
    howToUse: ["Clique em 'Create database' (ex.: analytics_db) e inspecione a lista."],
    configTitle: "Listar databases Glue",
    configCode: `aws glue get-databases --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um database Glue de teste"],
    route: ["glue"],
  },
  athena: {
    title: "Amazon Athena",
    category: "Dados & Busca",
    summary: "Workgroups para consultas SQL interativas sobre dados armazenados no S3.",
    howToUse: ["Inspecione o workgroup 'primary' ou clique em 'Create workgroup' para criar um novo."],
    configTitle: "Listar workgroups Athena",
    configCode: `aws athena list-work-groups --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um workgroup de teste"],
    route: ["athena"],
  },
  mq: {
    title: "Amazon MQ",
    category: "Core / Mensageria",
    summary: "Brokers gerenciados ActiveMQ e RabbitMQ para migração de sistemas legados.",
    howToUse: ["Clique em 'Create broker', escolha ActiveMQ ou RabbitMQ e acompanhe o status."],
    configTitle: "Listar brokers MQ",
    configCode: `aws mq list-brokers --endpoint-url https://127.0.0.1:9297`,
    checklist: ["Criar um broker ActiveMQ/RabbitMQ de teste"],
    route: ["mq"],
  },
  architecture: {
    title: "Architecture Map",
    category: "Core",
    summary: "Mapa visual em grafo conectando SNS, SQS, DLQ, S3, DynamoDB, Lambda, Secrets Manager e IAM ativos na região.",
    howToUse: [
      "Observe as setas mostrando o fan-out SNS → SQS e o redirecionamento para a DLQ.",
      "Use o botão 'Refresh' após criar novos recursos ou rodar o bootstrap.",
    ],
    configTitle: "Recriar arquitetura do laboratório",
    configCode: `cd ~/aws-emulator/emulator-ui && ./infra/bootstrap.sh`,
    checklist: ["Identificar SNS pedidos-events conectado às filas", "Confirmar S3, Secrets Manager e IAM ativos"],
    route: ["architecture"],
  },
  lab: {
    title: "Manual Interativo",
    category: "Core",
    summary: "Guia completo com tarefas práticas, snippets prontos, comparação Local → Produção e diretório interativo de todos os 38 consoles.",
    howToUse: [
      "Percorra as 8 abas na ordem para aprender do zero até cenários de DLQ e integração real.",
      "Marque os checkboxes conforme concluir — o progresso fica salvo no navegador.",
      "Em qualquer página do emulador, clique em 'Manual' no topo direito para abrir o guia contextual dela.",
    ],
    configTitle: "Worker automático da Loja Veloce",
    configCode: `cd /Users/lucasbarbosa/Desktop/Pessoal/projetos/nao-seguidores-admin
php artisan shop:work --interval=3`,
    checklist: ["Concluir Tarefas 1 a 5 na aba '1. Início & Prática'", "Explorar a aba '8. Todos os Consoles'"],
    route: ["lab"],
  },
  ...EXTRA_PAGE_GUIDES,
};

export function guideForRoute(service: string | undefined, rest: string[]): PageGuide {
  if (!service || service === "services") return PAGE_GUIDES.home;
  if (service in PAGE_GUIDES) return PAGE_GUIDES[service];
  if (service === "svc" && rest[0]) {
    if (rest[0] in PAGE_GUIDES) return PAGE_GUIDES[rest[0]];
    return {
      title: `API Explorer — ${rest[0]}`,
      category: "API Explorer genérico",
      summary: `Interface automática baseada no schema botocore do serviço "${rest[0]}".`,
      howToUse: [
        "Na aba 'Resources', veja as listagens que o aws-emulator realmente implementa (501 ficam recolhidas).",
        "Na aba 'API operations', escolha uma operação com badges GET/NEW/UPD/DEL, edite o JSON e clique 'Run operation'.",
        "Use 'Copy CLI' para copiar o comando aws equivalente.",
      ],
      configTitle: "Testar via CloudShell / CLI",
      configCode: `aws ${rest[0]} help
# ou use o botão CloudShell (>_) na barra superior`,
      tip: "Nem todos os 436 serviços do botocore estão implementados no binário aws-emulator; se aparecer '501 NotImplemented', é uma limitação do próprio emulador.",
      checklist: [
        "Conferir quais operações de listagem respondem sem 501",
        "Testar uma operação na aba API operations",
      ],
      route: ["svc", rest[0]],
    };
  }
  return PAGE_GUIDES.home;
}

export function PageGuidePanel({ pageKey, guide }: { pageKey: string; guide: PageGuide }) {
  const { copyToClipboard } = useConsole();
  const { checks, toggle } = useGuideChecks();
  const doneCount = guide.checklist.filter((_, idx) => checks[`${pageKey}:${idx}`]).length;
  const pct = guide.checklist.length ? Math.round((doneCount / guide.checklist.length) * 100) : 0;

  // Keep help drawer synced cleanly when switching pages
  useEffect(() => {}, [pageKey]);

  return (
    <SpaceBetween size="m">
      <Box color="text-body-secondary" fontSize="body-s">
        {guide.category}
      </Box>
      <Box variant="p">{guide.summary}</Box>

      <div>
        <HeaderMini text="Como usar nesta tela" />
        <ol style={{ margin: "6px 0 0", paddingLeft: 18, lineHeight: 1.55, fontSize: 13 }}>
          {guide.howToUse.map((step, i) => (
            <li key={i} style={{ marginBottom: 4 }}>{step}</li>
          ))}
        </ol>
      </div>

      <div>
        <HeaderMini text={guide.configTitle} />
        <div style={{ marginTop: 6 }}>
          <pre className="aws-code-block" style={{ fontSize: 11.5 }}>{guide.configCode}</pre>
          <div style={{ marginTop: 6 }}>
            <Button iconName="copy" onClick={() => copyToClipboard(guide.configTitle, guide.configCode)}>
              Copiar
            </Button>
          </div>
        </div>
      </div>

      {guide.tip && <Alert type="info">{guide.tip}</Alert>}

      <ExpandableSection defaultExpanded headerText={`Checklist prático (${doneCount}/${guide.checklist.length})`}>
        <SpaceBetween size="xs">
          <ProgressBar value={pct} label="Progresso desta página" />
          {guide.checklist.map((item, idx) => {
            const key = `${pageKey}:${idx}`;
            return (
              <Checkbox key={key} checked={Boolean(checks[key])} onChange={({ detail }) => toggle(key, detail.checked)}>
                {item}
              </Checkbox>
            );
          })}
        </SpaceBetween>
      </ExpandableSection>

      <Button variant="primary" fullWidth onClick={() => navigate(["lab"])}>
        Abrir Manual Completo (8 abas)
      </Button>
    </SpaceBetween>
  );
}

function HeaderMini({ text }: { text: string }) {
  return <Box fontWeight="bold" fontSize="body-s">{text}</Box>;
}
