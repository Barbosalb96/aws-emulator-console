# Playbook Prático — Laboratório AWS Emulator & Emulator UI

Guia de uso diário, integração real com **PHP / Laravel** e **Node.js / NestJS**, checklist de transição para **AWS oficial (produção)** e exercício prático guiado ponta a ponta.

> **Baseado exatamente na topologia deste repositório (`~/aws-emulator/emulator-ui`):**
> - **AWS Emulator (TLS):** `https://127.0.0.1:9297` (Account `000000000000`, região padrão `us-east-1`)
> - **Console UI (Cloudscape):** `http://127.0.0.1:8080`
> - **Health Check:** `http://127.0.0.1:8080/api/health`
> - **Recursos do seed (`infra/bootstrap.sh`):**
>   - **SQS:** `faturamento-dlq`, `faturamento-queue` (`VisibilityTimeout=5`, `maxReceiveCount=3`) e `notificacoes-queue`
>   - **SNS:** `pedidos-events` (`arn:aws:sns:us-east-1:000000000000:pedidos-events`), fan-out com `RawMessageDelivery=true` para `faturamento-queue` e `notificacoes-queue`
>   - **S3:** `app-uploads-local` com prefixos `invoices/` e `avatars/`
>   - **Secrets Manager:** `/prod/backend/database` (`host`, `port`, `database`, `username`, `password`)
>   - **IAM:** Role `backend-app-role` (trust policy `lambda.amazonaws.com` + inline policy `backend-app-access`)

---

## 1. Fluxo Diário de Uso do Laboratório

### 1.1 Subir, verificar, popular e resetar

```bash
cd ~/aws-emulator/emulator-ui

# 1) Subir emulador + console UI com um comando
UID=$(id -u) GID=$(id -g) docker compose up -d --build

# 2) Verificar saúde do ambiente
curl -sS http://127.0.0.1:8080/api/health | jq .
# Esperado: {"endpoint":"https://127.0.0.1:9297","healthy":true,"region":"us-east-1",...}

# 3) Popular recursos iniciais (idempotente — pode rodar quantas vezes quiser)
./infra/bootstrap.sh

# 4) Remover apenas os recursos criados pelo seed
./infra/teardown.sh

# 5) Encerrar todos os containers (estado do emulador é em memória e zera ao parar)
docker compose down
```

Para usar a **AWS CLI** no seu terminal apontando para o emulador:

```bash
export AWS_ENDPOINT_URL=https://127.0.0.1:9297
export AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/emulator_credentials
export AWS_CONFIG_FILE=~/.aws/emulator/9297/config
export AWS_CA_BUNDLE=~/.aws/emulator/9297/ca.pem
export NODE_EXTRA_CA_CERTS=~/.aws/emulator/9297/ca.pem
export AWS_REGION=us-east-1
export AWS_EC2_METADATA_DISABLED=true
```

### 1.2 CloudShell embutido e API History (`SplitPanel` inferior)

- **API History** (botão na barra superior):
  - Intercepta em tempo real todas as chamadas que a UI faz para `/api/*`.
  - Mostra **hora, serviço/operação** (ex.: `sqs:SendMessage`, `s3:CreateBucket`), **método HTTP, status code, duração (ms)** e **Inspect JSON** com request e response.
  - Clique em **Copy CLI** para copiar o comando `aws` equivalente pronto para colar no terminal ou em scripts de automação/CI.
- **CloudShell (`>_`)** (botão na barra superior):
  - Já vem apontado para o endpoint e região ativos na UI.
  - Oferece atalhos rápidos (`aws sts get-caller-identity`, `aws s3 ls`, `aws sqs list-queues`, `aws secretsmanager list-secrets`, `aws iam list-roles`, `aws dynamodb list-tables`, `aws lambda list-functions`).
  - Por segurança, aceita apenas comandos iniciados com `aws <serviço> <operação>`.

### 1.3 Architecture Map e IAM Policy Simulator

- **Architecture Map (`#/architecture`):**
  - Exibe em tempo real o grafo dos recursos ativos (`EventBridge`, `SNS`, `SQS + DLQ`, `IAM Roles`, `Lambda / Workers`, `S3`, `DynamoDB`, `Secrets Manager`) com as arestas rotuladas (`fan-out`, `redrive (3x)`, `exec role`, `get secret`, etc.).
  - Clique em qualquer nó para abrir diretamente a console daquele serviço.
- **IAM Policy Simulator (`#/iam/simulator`):**
  - Escolha a **Role** (ex.: `backend-app-role`), uma **Action** (ex.: `s3:GetObject` ou `sqs:DeleteQueue`) e um **Resource ARN** (`*` ou ARN específico).
  - Avalia as `InlinePolicies` reais da role seguindo a semântica da AWS (wildcards + `Deny` sempre vence + *implicit deny*) e destaca exatamente o statement JSON que permitiu ou negou a ação.

---

## 2. Integração Real em PHP / Laravel

### 2.1 `.env`

```dotenv
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_DEFAULT_REGION=us-east-1
AWS_BUCKET=app-uploads-local
AWS_ENDPOINT=https://127.0.0.1:9297
AWS_ENDPOINT_URL=https://127.0.0.1:9297
AWS_CA_BUNDLE=/Users/lucasbarbosa/.aws/emulator/9297/ca.pem
AWS_USE_PATH_STYLE_ENDPOINT=true

FILESYSTEM_DISK=s3
QUEUE_CONNECTION=sqs
SQS_PREFIX=https://127.0.0.1:9297/000000000000
SQS_QUEUE=faturamento-queue
SNS_PEDIDOS_TOPIC_ARN=arn:aws:sns:us-east-1:000000000000:pedidos-events
AWS_SECRET_DB_ID=/prod/backend/database
```

### 2.2 `config/services.php`, `config/filesystems.php` e `config/queue.php`

```php
// config/services.php
'aws_local' => [
    'endpoint'  => env('AWS_ENDPOINT'),
    'region'    => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'ca_bundle' => env('AWS_CA_BUNDLE'),
    'sns_pedidos_topic_arn' => env('SNS_PEDIDOS_TOPIC_ARN'),
    'secret_db_id' => env('AWS_SECRET_DB_ID', '/prod/backend/database'),
],

// config/filesystems.php
's3' => [
    'driver' => 's3',
    'key' => env('AWS_ACCESS_KEY_ID'),
    'secret' => env('AWS_SECRET_ACCESS_KEY'),
    'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'bucket' => env('AWS_BUCKET', 'app-uploads-local'),
    'endpoint' => env('AWS_ENDPOINT'),
    'use_path_style_endpoint' => env('AWS_USE_PATH_STYLE_ENDPOINT', true),
    'http' => ['verify' => env('AWS_CA_BUNDLE') ?: true],
    'throw' => true,
],

// config/queue.php
'sqs' => [
    'driver' => 'sqs',
    'key' => env('AWS_ACCESS_KEY_ID'),
    'secret' => env('AWS_SECRET_ACCESS_KEY'),
    'prefix' => env('SQS_PREFIX', 'https://127.0.0.1:9297/000000000000'),
    'queue' => env('SQS_QUEUE', 'faturamento-queue'),
    'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'http' => ['verify' => env('AWS_CA_BUNDLE') ?: true],
],
```

### 2.3 Secrets Manager no boot / Service Provider (com cache e fallback)

```php
namespace App\Providers;

use Aws\SecretsManager\SecretsManagerClient;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\ServiceProvider;
use Throwable;

class AwsSecretsServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $secretId = config('services.aws_local.secret_db_id');
        if (!$secretId) {
            return;
        }

        try {
            $db = Cache::remember("aws:secret:{$secretId}", 300, function () use ($secretId) {
                $opts = [
                    'version' => 'latest',
                    'region'  => config('services.aws_local.region'),
                ];
                if ($endpoint = config('services.aws_local.endpoint')) {
                    $opts['endpoint'] = $endpoint;
                }
                if ($ca = config('services.aws_local.ca_bundle')) {
                    $opts['http'] = ['verify' => $ca];
                }

                $client = new SecretsManagerClient($opts);
                $res = $client->getSecretValue(['SecretId' => $secretId]);
                return json_decode($res['SecretString'], true, 512, JSON_THROW_ON_ERROR);
            });

            config([
                'database.connections.mysql.host'     => $db['host'] ?? config('database.connections.mysql.host'),
                'database.connections.mysql.port'     => $db['port'] ?? config('database.connections.mysql.port'),
                'database.connections.mysql.database' => $db['database'] ?? config('database.connections.mysql.database'),
                'database.connections.mysql.username' => $db['username'] ?? config('database.connections.mysql.username'),
                'database.connections.mysql.password' => $db['password'] ?? config('database.connections.mysql.password'),
            ]);
        } catch (Throwable $e) {
            // Fallback: mantém valores do .env local se o emulador não estiver rodando
            report($e);
        }
    }
}
```

### 2.4 S3: upload, leitura e URL temporária

```php
use Illuminate\Support\Facades\Storage;

// Upload para prefixo invoices/
Storage::disk('s3')->put('invoices/pedido-101.txt', 'fatura #101');

// Leitura
$content = Storage::disk('s3')->get('invoices/pedido-101.txt');

// URL temporária (presigned URL válida por 10 min)
$tempUrl = Storage::disk('s3')->temporaryUrl('invoices/pedido-101.txt', now()->addMinutes(10));
```

### 2.5 SNS → SQS (Fan-out): publicar `order.created` e consumir independente

```php
use Aws\Sns\SnsClient;

$sns = new SnsClient([
    'version'  => 'latest',
    'region'   => config('services.aws_local.region'),
    'endpoint' => config('services.aws_local.endpoint'),
    'http'     => ['verify' => config('services.aws_local.ca_bundle') ?: true],
]);

$event = [
    'event_id'   => (string) \Illuminate\Support\Str::uuid(),
    'event_type' => 'order.created',
    'pedido_id'  => 101,
    'valor'      => 199.90,
];

$sns->publish([
    'TopicArn' => config('services.aws_local.sns_pedidos_topic_arn'),
    'Message'  => json_encode($event, JSON_THROW_ON_ERROR),
]);
```

Com `RawMessageDelivery=true`, **tanto** `faturamento-queue` quanto `notificacoes-queue` recebem exatamente o JSON limpo acima (sem envelope extra do SNS) e cada consumidor processa no seu próprio ritmo.

### 2.6 Idempotência atômica com `processed_events`

```php
// Migration
Schema::create('processed_events', function (Blueprint $table) {
    $table->id();
    $table->string('event_id', 120);
    $table->string('consumer', 60);
    $table->timestamp('processed_at')->useCurrent();
    $table->unique(['event_id', 'consumer']);
});
```

```php
use Illuminate\Support\Facades\DB;

$consumer = 'faturamento';
$eventId  = $payload['event_id'];

DB::transaction(function () use ($eventId, $consumer, $payload) {
    $inserted = DB::table('processed_events')->insertOrIgnore([
        'event_id'     => $eventId,
        'consumer'     => $consumer,
        'processed_at' => now(),
    ]);

    if ($inserted === 0) {
        // Evento já processado por este consumer — ignora com segurança
        return;
    }

    // Regra de negócio (faturamento, emissão de NF, baixa de estoque...)
});
```

### 2.7 DLQ e Troubleshooting

- **Pela UI (`#/sqs`):**
  1. Clique em **Simulate Poison Messages (Test DLQ)** — envia uma mensagem para `faturamento-queue` e recebe 4 vezes sem deletar (excedendo `maxReceiveCount=3`).
  2. Dê refresh e veja a contagem subir em **`faturamento-dlq`**.
  3. Inspecione a mensagem em `faturamento-dlq → Send and receive messages → Poll for messages`.
  4. Após corrigir o bug, clique em **Redrive DLQ** para mover a mensagem de volta para `faturamento-queue`.
- **Pela CLI:**
  ```bash
  aws sqs receive-message \
    --queue-url https://127.0.0.1:9297/000000000000/faturamento-dlq \
    --max-number-of-messages 5
  ```

---

## 3. Integração Real em Node.js / NestJS

### 3.1 `.env`

```dotenv
AWS_REGION=us-east-1
AWS_ENDPOINT_URL=https://127.0.0.1:9297
NODE_EXTRA_CA_CERTS=/Users/lucasbarbosa/.aws/emulator/9297/ca.pem
AWS_S3_BUCKET=app-uploads-local
AWS_SNS_TOPIC_ARN=arn:aws:sns:us-east-1:000000000000:pedidos-events
AWS_SQS_FATURAMENTO_URL=https://127.0.0.1:9297/000000000000/faturamento-queue
AWS_SECRET_DB=/prod/backend/database
```

### 3.2 Exemplo enxuto com AWS SDK v3

```ts
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

const common = {
  region: process.env.AWS_REGION ?? 'us-east-1',
  endpoint: process.env.AWS_ENDPOINT_URL, // undefined em produção!
};

const s3 = new S3Client({ ...common, forcePathStyle: Boolean(common.endpoint) });
const sns = new SNSClient(common);
const sqs = new SQSClient(common);
const sm = new SecretsManagerClient(common);

// 1. Secrets Manager
const secret = await sm.send(new GetSecretValueCommand({ SecretId: process.env.AWS_SECRET_DB }));
const dbConfig = JSON.parse(secret.SecretString ?? '{}');

// 2. S3
await s3.send(new PutObjectCommand({
  Bucket: process.env.AWS_S3_BUCKET ?? 'app-uploads-local',
  Key: 'avatars/user-1.txt',
  Body: 'hello',
}));

// 3. SNS fan-out
await sns.send(new PublishCommand({
  TopicArn: process.env.AWS_SNS_TOPIC_ARN,
  Message: JSON.stringify({ event_id: 'evt-1', event_type: 'order.created', pedido_id: 101 }),
}));

// 4. SQS pull
const { Messages = [] } = await sqs.send(new ReceiveMessageCommand({
  QueueUrl: process.env.AWS_SQS_FATURAMENTO_URL,
  MaxNumberOfMessages: 5,
}));
for (const msg of Messages) {
  console.log('Processando:', msg.Body);
  await sqs.send(new DeleteMessageCommand({
    QueueUrl: process.env.AWS_SQS_FATURAMENTO_URL,
    ReceiptHandle: msg.ReceiptHandle,
  }));
}
```

> Veja também os workers prontos em [`examples/worker.php`](../examples/worker.php) e [`examples/worker.mjs`](../examples/worker.mjs).

---

## 4. Checklist de Transição: Local → AWS Oficial (Produção)

| Item | Local (`aws-emulator`) | Produção (AWS Real) |
|---|---|---|
| `AWS_ENDPOINT_URL` / `AWS_ENDPOINT` | `https://127.0.0.1:9297` | **Remover** (SDK resolve endpoint oficial automaticamente) |
| `AWS_CA_BUNDLE` / `NODE_EXTRA_CA_CERTS` | `~/.aws/emulator/9297/ca.pem` | **Remover** (TLS público confiável) |
| `AWS_USE_PATH_STYLE_ENDPOINT` | `true` | **`false`** (virtual-hosted style) |
| Credenciais | `emulator_credentials` / `test` | **IAM Role** da instância/task (ECS Task Role, EKS IRSA, EC2, Lambda) — nunca chaves estáticas |
| `SQS_PREFIX` | `https://127.0.0.1:9297/000000000000` | `https://sqs.<region>.amazonaws.com/<ACCOUNT_ID>` |
| `VisibilityTimeout` | `5s` (para teste rápido de DLQ) | `6 ×` tempo máximo do worker (ex.: `60s`–`300s`) |
| Criptografia | Em memória / padrão do emulador | **KMS** (SSE-KMS em SQS, SNS, S3 e Secrets Manager) |
| S3 Segurança | Aberto localmente | **Block Public Access** ativado + bucket policy + versionamento |
| IAM Policies | `Resource: "*"` no seed | **Menor privilégio**: ARNs exatos de bucket/fila/tópico/segredo |

---

## 5. Como Criar e Configurar Cada Serviço pela UI & Como Eles se Comunicam

### 5.1 Mapa completo de comunicação (Event-Driven)

```text
  [Frontend] ──PUT (URL assinada)──▶ [S3: app-uploads-local]
       │
       ▼
  [API Laravel / Node] ──Publish──▶ [SNS: pedidos-events]
       │                                │ (fan-out, RawMessageDelivery=true)
       │                   ┌────────────┴────────────┐
       │                   ▼                         ▼
       │         [SQS: faturamento-queue]   [SQS: notificacoes-queue]
       │          (VisibilityTimeout=5s,             │
       │           maxReceiveCount=3)                ▼
       │            │              │           [Worker Notif]
       │     (3 falhas)        (sucesso)
       │            ▼              ▼
       │  [SQS: faturamento-dlq]  [Worker / Lambda] ──▶ [DynamoDB / S3]
       │                                │
       ▼                                ▼
  [Secrets Manager: /prod/backend/database]   [IAM Role: backend-app-role]
```

### 5.2 Como criar e configurar cada serviço direto na UI (`http://127.0.0.1:8080`)

| Serviço | Rota | Como criar e configurar na UI |
|---|---|---|
| **S3** | `#/s3` | Clique **Create bucket** → entre no bucket → **Create folder** / **Upload** → abas `Objects`, `Metadata`, `Properties`. |
| **SQS** | `#/sqs` | Clique **Create queue** (Wizard: `Standard`/`FIFO`, timeouts e **DLQ**) → **Send and receive messages** para enviar/fazer polling → **Simulate Poison Messages** e **Redrive DLQ**. |
| **SNS** | `#/sns` | Clique **Create topic** → abra o tópico → **Create subscription** (escolha fila SQS com `RawMessageDelivery` ou webhook HTTP) → **Publish message**. |
| **Lambda** | `#/lambda` | Clique **Create function** (nome, runtime Python/Node, IAM Role, memória, timeout e código inline zipado automaticamente) → abas **Test** (Invoke) e **Code** (editar e Deploy). |
| **Secrets Manager** | `#/secretsmanager` | Clique **Store a new secret** (Wizard 4 passos: tipo, key/value ou JSON, nome/tags, revisão) → abra o segredo → **Retrieve secret value**, editar ou copiar snippet SDK. |
| **DynamoDB** | `#/dynamodb` | Clique **Create table** (Partition Key e Sort Key opcional) → entre na tabela → aba **Items** para criar/editar/excluir registros JSON. |
| **IAM** | `#/iam/roles` | Clique **Create role** (nome + Trust Policy JSON) → abra a role → abas `Permissions`, `Trust relationships` e **`#/iam/simulator`** para testar `Allow`/`Deny`. |
| **EventBridge** | `#/eventbridge` | Clique **Create event bus** ou **Create rule** (event pattern JSON + fila SQS target) → **Send event** para testar disparo. |
| **API Gateway** | `#/apigateway` | Clique **Create REST API** (v1) ou **Create HTTP API** (v2) → abra a API para ver rotas e enviar requisições de teste. |
| **Step Functions** | `#/stepfunctions` | Clique **Create state machine** (`STANDARD`/`EXPRESS`, IAM Role e definição ASL JSON) → **Start execution** e acompanhe o histórico. |
| **AppSync** | `#/appsync` | Clique **Create API** (`API_KEY` ou `AWS_IAM`) → abra a API para inspecionar Data sources, Resolvers e Schema. |

---

## 6. Exercício Prático Guiado (5 Tarefas)

1. **Saúde e Seed:** verificar `:8080/api/health`, rodar `./infra/bootstrap.sh` e confirmar os recursos no **Architecture Map** (`#/architecture`).
2. **S3 + API History:** criar um objeto em `app-uploads-local/invoices/` pela UI, abrir o **API History** e copiar o comando CLI equivalente.
3. **SNS → SQS Fan-out:** publicar um evento `order.created` no tópico `pedidos-events` via **CloudShell** e verificar a mesma mensagem chegando em `faturamento-queue` e `notificacoes-queue`.
4. **IAM Policy Simulator:** abrir `#/iam/simulator`, testar `s3:GetObject` (esperado: `Allowed`) e `sqs:DeleteQueue` (esperado: `Denied`) na role `backend-app-role`.
5. **DLQ e Redrive:** na tela **SQS**, clicar em **Simulate Poison Messages (Test DLQ)**, confirmar a mensagem em `faturamento-dlq` e executar **Redrive DLQ**.
