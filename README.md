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
  <a href="#inicio-rapido">Início rápido</a> ◆
  <a href="#recursos">Recursos</a> ◆
  <a href="#consoles-dedicados-86">86 Consoles</a> ◆
  <a href="#estrutura">Estrutura</a> ◆
  <a href="#licenca-e-creditos">Créditos</a>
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

## Início rápido

### 1. Subir emulador + console com Docker Compose

```bash
git clone https://github.com/Barbosalb96/aws-emulator-console.git
cd aws-emulator-console

# (Opcional) se ainda não tiver a imagem base aws-emulator:
docker build -t aws-emulator -f docker/aws-emulator.Dockerfile .

# Subir aws-emulator (:9297) + emulator-ui (:8080)
UID=$(id -u) GID=$(id -g) docker compose up -d --build
```

Acesse **http://127.0.0.1:8080** (`http://127.0.0.1:8080/api/health`).

### 2. Popular ambiente de laboratório (idempotente)

```bash
./infra/bootstrap.sh
```

Cria automaticamente em **`us-east-1`**:
- Bucket S3 `app-uploads-local` (`invoices/`, `avatars/`)
- Filas SQS `faturamento-dlq`, `faturamento-queue` (`RedrivePolicy` com `maxReceiveCount: 3`), `notificacoes-queue`, `pedidos-dlq`, `pedidos-queue`
- Tópico SNS `pedidos-events` inscrito nas filas com `RawMessageDelivery=true` **e** *Queue Policy* `sns.amazonaws.com` → `sqs:SendMessage`
- Segredo Secrets Manager `/prod/backend/database`
- IAM Roles `backend-app-role` e `firehose-delivery-role`

Para resetar: `./infra/teardown.sh`.

---

## Recursos

- **Design System oficial AWS Cloudscape** (`@cloudscape-design/components`, `global-styles`, `design-tokens`) com toggle **Light / Dark**.
- **2 regiões enxutas**: `us-east-1` (padrão) e `sa-east-1` (configurável via `EMULATOR_ALLOWED_REGIONS`).
- **86 consoles dedicados + 86 manuais interativos** (e os demais serviços do catálogo de 436 acessíveis pelo **API Explorer** genérico).
- **Manual da página (`HelpPanel` lateral)** sincronizado automaticamente em todas as telas: resumo, passo a passo, snippets `.env`/CLI copiáveis, dicas e checklist salvo no `localStorage`.
- **Manual Completo (`#/lab`)** com 8 abas, tarefas práticas e diretório filtrável de todos os consoles.
- **CloudShell (`>_`)** e **API History** acoplados no `SplitPanel` inferior, gerando o comando `aws` CLI equivalente para cada clique.
- **Architecture Map (`#/architecture`)** com topologia ao vivo dos recursos ativos.
- **IAM Policy Simulator (`#/iam/simulator`)** avaliando `Allowed`/`Denied` contra a policy JSON da Role.
- **SQS DLQ Lab**: botões **Simulate Poison Messages (Test DLQ)** e **Redrive DLQ**.
- **SNS → SQS automático**: ao assinar uma fila SQS pela UI, a *Queue Policy* necessária é anexada automaticamente.
- **Segurança local**: bind em `127.0.0.1`, proteção CSRF/DNS-rebinding, confirmações em ações destrutivas (ver [SECURITY.md](SECURITY.md)).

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

> **Nota sobre limitações do `aws-emulator`:** alguns serviços simulam apenas *control-plane* (ex.: `opensearch`, `es`, `rds`), `ce.GetCostAndUsage` retorna `501 NotImplemented` no binário atual e `s3control` pode falhar localmente devido ao *host prefix* automático do botocore.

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
  INTEGRATION.md                # Snippets PHP/Laravel e Node.js/NestJS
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

Baseado no projeto open-source [D33ptar00p/emulator-ui](https://github.com/D33ptar00p/emulator-ui) (Copyright 2026 Deeptaroop Mojumdar), licenciado sob [Apache License 2.0](LICENSE). Veja [NOTICE](NOTICE).
