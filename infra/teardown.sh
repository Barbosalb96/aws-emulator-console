#!/usr/bin/env bash
# Teardown script to remove resources created by infra/bootstrap.sh.
# Usage: ./infra/teardown.sh
set -euo pipefail

export AWS_ENDPOINT_URL="${AWS_ENDPOINT_URL:-https://127.0.0.1:9297}"
export AWS_SHARED_CREDENTIALS_FILE="${AWS_SHARED_CREDENTIALS_FILE:-${HOME}/.aws/emulator/9297/emulator_credentials}"
export AWS_CONFIG_FILE="${AWS_CONFIG_FILE:-${HOME}/.aws/emulator/9297/config}"
export AWS_CA_BUNDLE="${AWS_CA_BUNDLE:-${HOME}/.aws/emulator/9297/ca.pem}"
export AWS_REGION="${AWS_REGION:-us-east-1}"
export AWS_DEFAULT_REGION="${AWS_REGION}"
export AWS_EC2_METADATA_DISABLED=true

echo "==> Removing SNS topic pedidos-events"
TOPIC_ARN="$(aws sns list-topics --query "Topics[?ends_with(TopicArn, ':pedidos-events')].TopicArn | [0]" --output text 2>/dev/null || true)"
if [[ -n "${TOPIC_ARN}" && "${TOPIC_ARN}" != "None" ]]; then
  aws sns delete-topic --topic-arn "${TOPIC_ARN}" >/dev/null 2>&1 || true
fi

echo "==> Removing seeded SQS queues"
for q in faturamento-queue faturamento-dlq notificacoes-queue; do
  URL="$(aws sqs get-queue-url --queue-name "${q}" --query 'QueueUrl' --output text 2>/dev/null || true)"
  if [[ -n "${URL}" ]]; then
    aws sqs delete-queue --queue-url "${URL}" >/dev/null 2>&1 || true
  fi
done

echo "==> Removing seeded S3 bucket"
aws s3 rb "s3://app-uploads-local" --force >/dev/null 2>&1 || true

echo "==> Removing seeded Secrets Manager secret"
aws secretsmanager delete-secret --secret-id "/prod/backend/database" --force-delete-without-recovery >/dev/null 2>&1 || true

echo "==> Removing seeded IAM role"
aws iam delete-role-policy --role-name "backend-app-role" --policy-name "backend-app-access" >/dev/null 2>&1 || true
aws iam delete-role --role-name "backend-app-role" >/dev/null 2>&1 || true

echo "==> Teardown complete!"
