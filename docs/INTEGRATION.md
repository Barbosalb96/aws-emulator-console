# Integração com Aplicações Reais (AWS Emulator Local)

Guia prático para conectar aplicações **PHP / Laravel** e **Node.js / NestJS** ao emulador AWS local (`https://127.0.0.1:9297`).

---

## Variáveis de ambiente do emulador (shell)

```bash
export AWS_ENDPOINT_URL=https://127.0.0.1:9297
export AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/emulator_credentials
export AWS_CONFIG_FILE=~/.aws/emulator/9297/config
export AWS_CA_BUNDLE=~/.aws/emulator/9297/ca.pem
export NODE_EXTRA_CA_CERTS=~/.aws/emulator/9297/ca.pem
export AWS_REGION=us-east-1
export AWS_EC2_METADATA_DISABLED=true
```

---

## PHP / Laravel

### `.env`

```dotenv
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_DEFAULT_REGION=us-east-1
AWS_BUCKET=app-uploads-local
AWS_ENDPOINT=https://127.0.0.1:9297
AWS_USE_PATH_STYLE_ENDPOINT=true

FILESYSTEM_DISK=s3
QUEUE_CONNECTION=sqs
SQS_PREFIX=https://127.0.0.1:9297/000000000000
SQS_QUEUE=faturamento-queue
SNS_PEDIDOS_TOPIC_ARN=arn:aws:sns:us-east-1:000000000000:pedidos-events
```

### Publicar evento no SNS (`SnsClient` — Fan-out)

```php
use Aws\Sns\SnsClient;

$sns = new SnsClient([
    'version'  => 'latest',
    'region'   => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'endpoint' => env('AWS_ENDPOINT', 'https://127.0.0.1:9297'),
    'http'     => ['verify' => env('AWS_CA_BUNDLE', true)],
]);

$sns->publish([
    'TopicArn' => env('SNS_PEDIDOS_TOPIC_ARN'),
    'Message'  => json_encode([
        'event_id'  => 'evt-' . uniqid(),
        'pedido_id' => 101,
        'valor'     => 199.90,
    ]),
]);
```

### Consumir SQS com idempotência (`SqsClient` + tabela `processed_events`)

```sql
CREATE TABLE processed_events (
    event_id VARCHAR(120) PRIMARY KEY,
    processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

```php
use Aws\Sqs\SqsClient;
use Illuminate\Support\Facades\DB;

$sqs = new SqsClient([
    'version'  => 'latest',
    'region'   => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'endpoint' => env('AWS_ENDPOINT', 'https://127.0.0.1:9297'),
    'http'     => ['verify' => env('AWS_CA_BUNDLE', true)],
]);

$queueUrl = env('SQS_PREFIX') . '/' . env('SQS_QUEUE');
$res = $sqs->receiveMessage(['QueueUrl' => $queueUrl, 'MaxNumberOfMessages' => 5]);

foreach ($res->get('Messages') ?? [] as $msg) {
    $payload = json_decode($msg['Body'], true);
    $eventId = $payload['event_id'] ?? $msg['MessageId'];

    $inserted = DB::table('processed_events')->insertOrIgnore([
        'event_id' => $eventId,
        'processed_at' => now(),
    ]);

    if ($inserted) {
        // Processar faturamento apenas uma vez
    }

    $sqs->deleteMessage([
        'QueueUrl'      => $queueUrl,
        'ReceiptHandle' => $msg['ReceiptHandle'],
    ]);
}
```

### Upload / leitura no S3 (`Storage::disk('s3')`)

```php
use Illuminate\Support\Facades\Storage;

Storage::disk('s3')->put('invoices/pedido-101.txt', 'conteudo de teste');
$content = Storage::disk('s3')->get('invoices/pedido-101.txt');
```

### Leitura de Secrets Manager

```php
use Aws\SecretsManager\SecretsManagerClient;

$sm = new SecretsManagerClient([
    'version'  => 'latest',
    'region'   => env('AWS_DEFAULT_REGION', 'us-east-1'),
    'endpoint' => env('AWS_ENDPOINT', 'https://127.0.0.1:9297'),
    'http'     => ['verify' => env('AWS_CA_BUNDLE', true)],
]);

$result = $sm->getSecretValue(['SecretId' => '/prod/backend/database']);
$dbConfig = json_decode($result['SecretString'], true);
```

---

## Node.js / NestJS

### `.env`

```dotenv
AWS_REGION=us-east-1
AWS_ENDPOINT_URL=https://127.0.0.1:9297
AWS_S3_BUCKET=app-uploads-local
AWS_SQS_QUEUE_URL=https://127.0.0.1:9297/000000000000/faturamento-queue
AWS_SNS_TOPIC_ARN=arn:aws:sns:us-east-1:000000000000:pedidos-events
AWS_SECRET_DB=/prod/backend/database
NODE_EXTRA_CA_CERTS=/Users/lucasbarbosa/.aws/emulator/9297/ca.pem
```

### Exemplo com AWS SDK v3 (`@aws-sdk/*`)

```ts
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

const common = {
  region: process.env.AWS_REGION ?? 'us-east-1',
  endpoint: process.env.AWS_ENDPOINT_URL ?? 'https://127.0.0.1:9297',
};

const sns = new SNSClient(common);
await sns.send(new PublishCommand({
  TopicArn: process.env.AWS_SNS_TOPIC_ARN,
  Message: JSON.stringify({ event_id: 'evt-1', pedido_id: 101 }),
}));

const s3 = new S3Client({ ...common, forcePathStyle: true });
await s3.send(new PutObjectCommand({
  Bucket: process.env.AWS_S3_BUCKET ?? 'app-uploads-local',
  Key: 'avatars/user-1.txt',
  Body: 'hello',
}));

const sm = new SecretsManagerClient(common);
const secret = await sm.send(new GetSecretValueCommand({
  SecretId: process.env.AWS_SECRET_DB ?? '/prod/backend/database',
}));
console.log(JSON.parse(secret.SecretString ?? '{}'));
```

---

## Comandos rápidos do laboratório

```bash
# Subir emulador + console UI
UID=$(id -u) GID=$(id -g) docker compose up -d --build

# Rodar seed idempotente
./infra/bootstrap.sh

# Resetar recursos do seed
./infra/teardown.sh

# Desligar tudo
docker compose down
```
