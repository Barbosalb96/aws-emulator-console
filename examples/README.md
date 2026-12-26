# Workers de Exemplo (SQS + Secrets Manager + Idempotência)

Estes exemplos consomem a fila `pedidos-queue` criada por `./infra/bootstrap.sh` e leem o segredo `/prod/backend/database` diretamente do emulador local (`https://127.0.0.1:9297`).

## Node.js

```bash
npm install @aws-sdk/client-sqs @aws-sdk/client-secrets-manager
NODE_EXTRA_CA_CERTS=~/.aws/emulator/9297/ca.pem \
  AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/emulator_credentials \
  node examples/worker.mjs
```

## PHP

```bash
composer require aws/aws-sdk-php
AWS_SHARED_CREDENTIALS_FILE=~/.aws/emulator/9297/emulator_credentials \
  AWS_CA_BUNDLE=~/.aws/emulator/9297/ca.pem \
  php examples/worker.php
```
