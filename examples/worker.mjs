/**
 * Worker mínimo em Node.js para consumir mensagens SQS do AWS Emulator local
 * com idempotência e leitura de credenciais no Secrets Manager.
 *
 * Requisitos: npm install @aws-sdk/client-sqs @aws-sdk/client-secrets-manager
 * Uso: NODE_EXTRA_CA_CERTS=~/.aws/emulator/9297/ca.pem node examples/worker.mjs
 */

import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from "@aws-sdk/client-sqs";

const endpoint = process.env.AWS_ENDPOINT_URL ?? "https://127.0.0.1:9297";
const region = process.env.AWS_REGION ?? "us-east-1";
const queueUrl = process.env.AWS_SQS_QUEUE_URL ?? `${endpoint}/000000000000/pedidos-queue`;
const secretId = process.env.AWS_SECRET_ID ?? "/prod/backend/database";

const commonConfig = { region, endpoint };

// 1. Ler segredo no Secrets Manager
const sm = new SecretsManagerClient(commonConfig);
const secretResp = await sm.send(new GetSecretValueCommand({ SecretId: secretId }));
const dbConfig = JSON.parse(secretResp.SecretString ?? "{}");
console.log(`[worker] Segredo ${secretId} carregado (host=${dbConfig.host}, db=${dbConfig.database})`);

// 2. Consumir SQS com idempotência em memória (em produção: DynamoDB PutItem com attribute_not_exists)
const sqs = new SQSClient(commonConfig);
const processed = new Set();

console.log(`[worker] Escutando ${queueUrl} (Ctrl+C para sair)...`);
while (true) {
  const { Messages = [] } = await sqs.send(
    new ReceiveMessageCommand({
      QueueUrl: queueUrl,
      MaxNumberOfMessages: 5,
      WaitTimeSeconds: 2,
    }),
  );

  for (const msg of Messages) {
    const body = (() => {
      try { return JSON.parse(msg.Body ?? "{}"); } catch { return msg.Body; }
    })();
    const idempotencyKey = body?.idempotencyKey ?? msg.MessageId;

    if (processed.has(idempotencyKey)) {
      console.log(`[worker] Ignorando duplicada: ${idempotencyKey}`);
    } else {
      processed.add(idempotencyKey);
      console.log(`[worker] Processando ${idempotencyKey}:`, body);
    }

    await sqs.send(
      new DeleteMessageCommand({
        QueueUrl: queueUrl,
        ReceiptHandle: msg.ReceiptHandle,
      }),
    );
  }
}
