<p align="center">
  <img src="assets/brand/logo.svg" alt="AWS Emulator Console logo" width="110">
</p>

<h1 align="center">AWS Emulator Console</h1>

<h3 align="center">Console web local com Cloudscape Design System, 86 consoles dedicados e manuais interativos para AWS Emulator.</h3>

<p align="center">
  <img src="assets/brand/badges/services.svg" alt="services: 436">
  <img src="assets/brand/badges/python.svg" alt="Python: 3.11+">
  <img src="assets/brand/badges/react.svg" alt="React: 18.3">
  <img src="assets/brand/badges/fastapi.svg" alt="FastAPI: 0.115+">
  <img src="assets/brand/badges/license.svg" alt="license: Apache 2.0">
</p>

<p align="center">
  <a href="#capturas-da-nova-interface">Screenshots</a> ◆
  <a href="#projetos-oficiais-e-referencias">Links oficiais</a> ◆
  <a href="#como-rodar-do-zero">Como rodar</a> ◆
  <a href="#como-usar-da-forma-correta">Como usar</a> ◆
  <a href="#integracao-com-php--laravel">Laravel</a> ◆
  <a href="#integracao-com-nodejs--nestjs">Node.js</a> ◆
  <a href="#local-vs-producao-aws">Produção</a>
</p>

---

## Capturas da nova interface

### Console Home + Manual contextual
<p align="center">
  <img src="docs/images/home.png" alt="Console Home com Cloudscape Design System, Core & Lab Services e Manual contextual lateral" width="100%">
</p>

### Amazon S3 (bucket com abas reais + Manual da página)
<p align="center">
  <img src="docs/images/s3-manual.png" alt="Amazon S3 bucket app-uploads-local com abas Objects, Metadata, Properties, Permissions, Metrics e Manual lateral" width="100%">
</p>

### Amazon SQS (filas, Simulate Poison Messages & Redrive DLQ)
<p align="center">
  <img src="docs/images/sqs.png" alt="Amazon SQS listagem de filas com Simulate Poison Messages, Redrive DLQ e Manual da página" width="100%">
</p>

### Architecture Map (topologia ao vivo)
<p align="center">
  <img src="docs/images/architecture.png" alt="Architecture Map mostrando topologia ao vivo SNS, SQS, DLQ, Lambda, DynamoDB, S3, Secrets Manager e IAM" width="100%">
</p>

### Manual Completo Interativo (`#/lab`)
<p align="center">
  <img src="docs/images/lab-guide.png" alt="Manual Completo de Estudos AWS com tarefas práticas, checklist e comandos CLI" width="100%">
</p>

---

## Projetos oficiais e referências

Este repositório é um fork/evolução para estudo e laboratório local baseado nos projetos oficiais abaixo:

- **AWS Emulator (oficial da AWS):** https://github.com/aws/aws-emulator
- **Documentação Docker do AWS Emulator:** https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html
- **Emulator UI (projeto open-source original):** https://github.com/D33ptar00p/emulator-ui
- **AWS Cloudscape Design System:** https://cloudscape.design/ · https://github.com/cloudscape-design/components
- **Este repositório:** https://github.com/Barbosalb96/aws-emulator-console

---

## Como rodar do zero

### Pré-requisitos
- Docker + Docker Compose rodando
- (Opcional) AWS CLI v2 instalada para executar os scripts de seed e testes por linha de comando (`brew install awscli` no macOS)

### 1. Clonar o repositório

```bash
git clone https://github.com/Barbosalb96/aws-emulator-console.git
cd aws-emulator-console
```

### 2. Construir a imagem base do AWS Emulator oficial (primeira vez)

```bash
docker build -t aws-emulator -f docker/aws-emulator.Dockerfile .
```

> *Dica:* o `docker/aws-emulator.Dockerfile` baixa o pacote oficial `aarch64` (Apple Silicon / ARM64). Se estiver em `amd64`/x86_64, siga o [guia oficial Docker da AWS](https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html) para usar a arquitetura correta.

### 3. Subir emulador (`:9297`) + console web (`:8080`)

```bash
UID=$(id -u) GID=$(id -g) docker compose up -d --build
```

Verifique se tudo subiu saudável:

```bash
curl -sS http://127.0.0.1:8080/api/health
# Esperado: {"endpoint":"https://127.0.0.1:9297","healthy":true,"region":"us-east-1",...}
```

Abra **http://127.0.0.1:8080**.

### 4. Popular o ambiente de laboratório (idempotente)

```bash
./infra/bootstrap.sh
```

Esse script cria em **`us-east-1`**:
- Bucket S3 `app-uploads-local` (`invoices/`, `avatars/`)
- Filas SQS `faturamento-dlq`, `faturamento-queue` (`RedrivePolicy` com `maxReceiveCount: 3`, `VisibilityTimeout: 5`), `notificacoes-queue`, `pedidos-dlq` e `pedidos-queue`
- Tópico SNS `pedidos-events` inscrito nas filas com `RawMessageDelivery=true` **e** *Queue Policy* autorizando `sns.amazonaws.com` → `sqs:SendMessage`
- Segredo no Secrets Manager `/prod/backend/database`
- IAM Roles `backend-app-role` e `firehose-delivery-role`

### 5. Desligar e resetar

```bash
# Limpar recursos criados pelo seed
./infra/teardown.sh

# Parar os containers (o estado em memória do emulador é zerado ao parar)
docker compose down
```

> **Importante:** o `aws-emulator` mantém tudo **em memória**. Sempre que reiniciar o container `aws-emulator-9297`, rode `./infra/bootstrap.sh` novamente.

---

## Como usar da forma correta

1. **Atenção à região:** o seletor no topo direito expõe **2 regiões** (`us-east-1` e `sa-east-1`). Todos os recursos criados pelo `./infra/bootstrap.sh` ficam em **`us-east-1`**.
2. **Manual em cada página:** clique em **Manual da página** na barra superior para abrir o painel lateral contextual com o que é o serviço, passo a passo da tela, snippet CLI/config e checklist salvo no navegador.
3. **Manual completo de estudos:** acesse `#/lab` (8 abas com glossário, S3 + URL assinada, SQS + DLQ, SNS fan-out, Lambda, Secrets/DynamoDB/IAM, tarefas guiadas e diretório interativo dos 86 consoles).
4. **CloudShell (`>_`) & API History:** use o painel inferior para executar comandos `aws` seguros direto da UI e inspecionar cada requisição HTTP/JSON feita pela tela — com botão **Copy CLI** equivalente.
5. **Testar DLQ na prática:** abra `#/sqs`, clique em **Simulate Poison Messages (Test DLQ)**, confira a mensagem em `faturamento-dlq` e clique em **Redrive DLQ**.
6. **Validar conexões e permissões:** abra `#/architecture` para ver o grafo ao vivo e `#/iam/simulator` para testar ações (`Allowed` / `Denied`) contra a policy JSON da role.
7. **SNS → SQS funciona igual à AWS real:** no `aws-emulator`, a fila SQS precisa de *Queue Policy* permitindo `sns.amazonaws.com` executar `sqs:SendMessage`. Ao criar assinaturas pela tela `#/sns`, o console já anexa essa policy automaticamente.

### Usar o AWS CLI no seu terminal apontando para o emulador

```bash
export AWS_ENDPOINT_URL=https://127.0.0.1:9297
export AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/emulator_credentials
export AWS_CONFIG_FILE=~/.aws/emulator/9297/config
export AWS_CA_BUNDLE=~/.aws/emulator/9297/ca.pem
export AWS_REGION=us-east-1
export AWS_EC2_METADATA_DISABLED=true

aws sts get-caller-identity
aws s3 ls
aws sqs list-queues
aws sns list-topics
aws secretsmanager list-secrets
```

---

## Integração com PHP / Laravel

### 1. Instalar o SDK oficial

```bash
composer require aws/aws-sdk-php
# Opcional, se quiser usar Storage::disk('s3') do Flysystem:
composer require league/flysystem-aws-s3-v3
```

### 2. Configurar o `.env`

```dotenv
AWS_DEFAULT_REGION=us-east-1
AWS_ENDPOINT_URL=https://127.0.0.1:9297
AWS_ENDPOINT=https://127.0.0.1:9297
AWS_CA_BUNDLE=/Users/SEU_USUARIO/.aws/emulator/9297/ca.pem
AWS_SHARED_CREDENTIALS_FILE=/Users/SEU_USUARIO/.aws/emulator/9297/emulator_credentials
AWS_BUCKET=app-uploads-local
AWS_USE_PATH_STYLE_ENDPOINT=true

SQS_PREFIX=https://127.0.0.1:9297/000000000000
SQS_QUEUE=faturamento-queue
```

> **Dica de ouro:** não fixe `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` se você reinicia o emulador com frequência — as chaves do arquivo `~/.aws/emulator/9297/emulator_credentials` rotacionam a cada restart. Leia o arquivo INI dinamicamente no seu Service local (como no exemplo abaixo e em [`examples/worker.php`](examples/worker.php)).

### 3. Criar um client reutilizável (PHP)

```php
use Aws\S3\S3Client;
use Aws\SecretsManager\SecretsManagerClient;
use Aws\Sns\SnsClient;
use Aws\Sqs\SqsClient;

$creds = parse_ini_file(getenv('HOME') . '/.aws/emulator/9297/emulator_credentials', true)['default'];

$base = [
    'version' => 'latest',
    'region' => 'us-east-1',
    'endpoint' => 'https://127.0.0.1:9297',
    'credentials' => [
        'key' => $creds['aws_access_key_id'],
        'secret' => $creds['aws_secret_access_key'],
        'token' => $creds['aws_session_token'] ?? null,
    ],
    'http' => ['verify' => getenv('HOME') . '/.aws/emulator/9297/ca.pem'],
];

$s3 = new S3Client([...$base, 'use_path_style_endpoint' => true]);
$sns = new SnsClient($base);
$sqs = new SqsClient($base);
$secrets = new SecretsManagerClient($base);

// 1) Ler segredo
$secret = json_decode($secrets->getSecretValue([
    'SecretId' => '/prod/backend/database',
])['SecretString'], true);

// 2) Enviar arquivo para o S3
$s3->putObject([
    'Bucket' => 'app-uploads-local',
    'Key' => 'invoices/pedido-101.txt',
    'Body' => 'Nota fiscal de teste',
    'ContentType' => 'text/plain',
]);

// 3) Publicar evento no SNS (fan-out automático para faturamento-queue e notificacoes-queue)
$sns->publish([
    'TopicArn' => 'arn:aws:sns:us-east-1:000000000000:pedidos-events',
    'Message' => json_encode([
        'event_id' => 'evt-101',
        'event_type' => 'order.created',
        'order_id' => 101,
    ]),
]);
```

Veja também:
- [`docs/INTEGRATION.md`](docs/INTEGRATION.md) — configuração completa de `config/filesystems.php`, `config/queue.php`, URLs assinadas e tabela `processed_events` para idempotência
- [`docs/PLAYBOOK.md`](docs/PLAYBOOK.md) — playbook diário e exercícios guiados
- [`examples/worker.php`](examples/worker.php) — worker SQS mínimo com idempotência e leitura de segredo

---

## Integração com Node.js / NestJS

### 1. Instalar os SDKs v3

```bash
npm install @aws-sdk/client-s3 @aws-sdk/client-sqs @aws-sdk/client-sns @aws-sdk/client-secrets-manager
```

### 2. Configurar o `.env`

```dotenv
AWS_REGION=us-east-1
AWS_ENDPOINT_URL=https://127.0.0.1:9297
AWS_SHARED_CREDENTIALS_FILE=/Users/SEU_USUARIO/.aws/emulator/9297/emulator_credentials
NODE_EXTRA_CA_CERTS=/Users/SEU_USUARIO/.aws/emulator/9297/ca.pem
AWS_BUCKET=app-uploads-local
```

> No Node.js, **`NODE_EXTRA_CA_CERTS`** é obrigatório para confiar no certificado TLS local (`ca.pem`) do `aws-emulator`.

### 3. Exemplo enxuto (ESM / TypeScript)

```js
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";

const cfg = {
  region: process.env.AWS_REGION ?? "us-east-1",
  endpoint: process.env.AWS_ENDPOINT_URL ?? "https://127.0.0.1:9297",
};

const s3 = new S3Client({ ...cfg, forcePathStyle: true });
const sns = new SNSClient(cfg);
const secrets = new SecretsManagerClient(cfg);

// 1) Ler segredo
const secretRes = await secrets.send(new GetSecretValueCommand({ SecretId: "/prod/backend/database" }));
const db = JSON.parse(secretRes.SecretString);

// 2) Upload S3
await s3.send(new PutObjectCommand({
  Bucket: "app-uploads-local",
  Key: "avatars/user-1.txt",
  Body: "hello from node",
  ContentType: "text/plain",
}));

// 3) Publicar evento SNS (fan-out para SQS)
await sns.send(new PublishCommand({
  TopicArn: "arn:aws:sns:us-east-1:000000000000:pedidos-events",
  Message: JSON.stringify({ event_id: "evt-node-1", event_type: "order.created", order_id: 202 }),
}));
```

Veja também o worker pronto em [`examples/worker.mjs`](examples/worker.mjs).

---

## Local vs Produção AWS

| Item | Local (`aws-emulator`) | Produção (AWS real) |
|---|---|---|
| `AWS_ENDPOINT_URL` / `AWS_ENDPOINT` | `https://127.0.0.1:9297` | **Remover** (SDK usa endpoint AWS oficial) |
| `AWS_CA_BUNDLE` / `NODE_EXTRA_CA_CERTS` | `~/.aws/emulator/9297/ca.pem` | **Remover** (TLS público confiável) |
| `AWS_USE_PATH_STYLE_ENDPOINT` / `forcePathStyle` | `true` | `false` |
| Credenciais | `emulator_credentials` | **IAM Role** (ECS, EKS, EC2 ou Lambda) |
| `VisibilityTimeout` | `5s`–`10s` (teste rápido DLQ) | `6x` o tempo máximo do worker |
| Segurança S3 / KMS | Local em memória | Block Public Access + SSE-KMS + menor privilégio IAM |

---

## Consoles dedicados (86)

| Categoria | Serviços |
|---|---|
| **Core & Mensageria** | `s3`, `sqs`, `sns`, `secretsmanager`, `eventbridge`, `scheduler`, `ses`, `sesv2`, `mq`, `pipes`, `schemas`, `iot` |
| **Compute & Containers** | `lambda`, `ec2`, `ecs`, `eks`, `ecr`, `ecr-public`, `autoscaling`, `batch`, `apprunner`, `elasticbeanstalk`, `lightsail`, `cloudformation`, `stepfunctions` |
| **Dados, Busca & Cache** | `dynamodb`, `rds`, `elasticache`, `memorydb`, `docdb`, `neptune`, `keyspaces`, `redshift`, `timestream-write`, `opensearch`, `es`, `glue`, `athena`, `emr`, `dms`, `kinesis`, `firehose` |
| **APIs, Rede & Domínios** | `apigateway`, `appsync`, `cloudfront`, `route53`, `route53domains`, `route53resolver`, `elbv2`, `elb`, `servicediscovery`, `network-firewall` |
| **Armazenamento & Backup** | `efs`, `fsx`, `transfer`, `backup`, `s3control` |
| **Segurança, Config & Auditoria** | `iam`, `kms`, `ssm`, `acm`, `cognito-idp`, `wafv2`, `guardduty`, `cloudtrail`, `config`, `appconfig`, `ds`, `cloudhsmv2`, `ram` |
| **Observabilidade & Custos** | `cloudwatch`, `logs`, `xray`, `fis`, `budgets`, `ce` |
| **CI/CD & Web** | `codecommit`, `codebuild`, `codepipeline`, `codedeploy`, `amplify`, `amplifybackend` |
| **IA & ML** | `bedrock`, `sagemaker`, `rekognition`, `polly` |

> **Nota sobre limitações do `aws-emulator`:** alguns serviços emulam apenas *control-plane* (ex.: `opensearch`, `es`, `rds`), `ce.GetCostAndUsage` retorna `501 NotImplemented` no binário atual e `s3control` pode falhar localmente devido ao *host prefix* automático do botocore. Os demais ~350 serviços do catálogo de 436 seguem acessíveis pelo **API Explorer** genérico.

---

## Estrutura

```text
docker-compose.yml              # Sobe aws-emulator (:9297) + emulator-ui (:8080)
docker/
  aws-emulator.Dockerfile       # Dockerfile base do aws-emulator
  console.Dockerfile            # Build multi-stage (React/Vite + FastAPI)
infra/
  bootstrap.sh                  # Seed idempotente (S3, SQS+DLQ, SNS+policy, Secrets, IAM)
  teardown.sh                   # Reset dos recursos criados pelo bootstrap
docs/
  INTEGRATION.md                # Integração detalhada PHP/Laravel e Node.js/NestJS
  PLAYBOOK.md                   # Guia prático ponta a ponta e checklist de produção
  images/                       # Capturas da interface Cloudscape
examples/                       # Workers de exemplo (worker.php, worker.mjs)
src/emulator_ui/                # Backend FastAPI + catálogo botocore
ui/                             # Frontend React + TypeScript + Cloudscape
```

---

## Desenvolvimento

```bash
make dev        # API (:8081) + Vite (:5173)
make test       # Testes backend
make ui-test    # Typecheck + testes frontend
npm --prefix ui run build
```

Documentação interativa da API: http://127.0.0.1:8080/api/docs

---

## Licença e créditos

Baseado no projeto open-source [D33ptar00p/emulator-ui](https://github.com/D33ptar00p/emulator-ui) (Copyright 2026 Deeptaroop Mojumdar), construído sobre o [aws/aws-emulator](https://github.com/aws/aws-emulator), licenciado sob [Apache License 2.0](LICENSE). Veja [NOTICE](NOTICE).
