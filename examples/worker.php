<?php
/**
 * Worker mínimo em PHP para consumir mensagens SQS do AWS Emulator local
 * com idempotência e leitura de credenciais no Secrets Manager.
 *
 * Requisitos: composer require aws/aws-sdk-php
 * Uso: php examples/worker.php
 */

declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

use Aws\SecretsManager\SecretsManagerClient;
use Aws\Sqs\SqsClient;

$endpoint = getenv('AWS_ENDPOINT_URL') ?: 'https://127.0.0.1:9297';
$region   = getenv('AWS_REGION') ?: 'us-east-1';
$caBundle = getenv('AWS_CA_BUNDLE') ?: (getenv('HOME') . '/.aws/emulator/9297/ca.pem');
$queueUrl = getenv('AWS_SQS_QUEUE_URL') ?: "{$endpoint}/000000000000/pedidos-queue";
$secretId = getenv('AWS_SECRET_ID') ?: '/prod/backend/database';

$commonConfig = [
    'version'  => 'latest',
    'region'   => $region,
    'endpoint' => $endpoint,
    'http'     => ['verify' => file_exists($caBundle) ? $caBundle : true],
];

// 1. Ler segredo do banco no Secrets Manager
$secrets = new SecretsManagerClient($commonConfig);
$secretResp = $secrets->getSecretValue(['SecretId' => $secretId]);
$dbConfig = json_decode($secretResp['SecretString'], true);
echo "[worker] Segredo {$secretId} carregado (host={$dbConfig['host']}, db={$dbConfig['database']})\n";

// 2. Consumir fila SQS com controle de idempotência simples (em memória)
$sqs = new SqsClient($commonConfig);
$processedIds = [];

echo "[worker] Escutando {$queueUrl} (Ctrl+C para sair)...\n";
while (true) {
    $result = $sqs->receiveMessage([
        'QueueUrl'            => $queueUrl,
        'MaxNumberOfMessages' => 5,
        'WaitTimeSeconds'     => 2,
    ]);

    foreach ($result->get('Messages') ?? [] as $msg) {
        $id = $msg['MessageId'];
        if (isset($processedIds[$id])) {
            echo "[worker] Ignorando duplicada: {$id}\n";
        } else {
            $processedIds[$id] = true;
            echo "[worker] Processando {$id}: {$msg['Body']}\n";
            // Em produção: gravar chave única no DynamoDB com ConditionExpression: attribute_not_exists(id)
        }

        $sqs->deleteMessage([
            'QueueUrl'      => $queueUrl,
            'ReceiptHandle' => $msg['ReceiptHandle'],
        ]);
    }
}
