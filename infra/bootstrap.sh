#!/usr/bin/env bash
# Idempotent seed script for the local AWS Emulator lab.
# Usage: ./infra/bootstrap.sh
set -euo pipefail

export AWS_ENDPOINT_URL="${AWS_ENDPOINT_URL:-https://127.0.0.1:9297}"
export AWS_SHARED_CREDENTIALS_FILE="${AWS_SHARED_CREDENTIALS_FILE:-${HOME}/.aws/emulator/9297/emulator_credentials}"
export AWS_CONFIG_FILE="${AWS_CONFIG_FILE:-${HOME}/.aws/emulator/9297/config}"
export AWS_CA_BUNDLE="${AWS_CA_BUNDLE:-${HOME}/.aws/emulator/9297/ca.pem}"
export AWS_REGION="${AWS_REGION:-us-east-1}"
export AWS_DEFAULT_REGION="${AWS_REGION}"
export AWS_EC2_METADATA_DISABLED=true

echo "==> Checking emulator identity (${AWS_ENDPOINT_URL}, region ${AWS_REGION})"
aws sts get-caller-identity >/dev/null

# 1. SQS Dead Letter Queue (faturamento-dlq) + Main Queue (faturamento-queue) + notificacoes-queue
echo "==> Seeding SQS queues: faturamento-dlq, faturamento-queue & notificacoes-queue"
DLQ_URL="$(aws sqs create-queue --queue-name faturamento-dlq --query 'QueueUrl' --output text)"
DLQ_ARN="$(aws sqs get-queue-attributes --queue-url "${DLQ_URL}" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)"

MAIN_URL="$(aws sqs create-queue --queue-name faturamento-queue --query 'QueueUrl' --output text)"
MAIN_ARN="$(aws sqs get-queue-attributes --queue-url "${MAIN_URL}" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)"

REDRIVE_POLICY=$(printf '{"deadLetterTargetArn":"%s","maxReceiveCount":"3"}' "${DLQ_ARN}")
aws sqs set-queue-attributes \
  --queue-url "${MAIN_URL}" \
  --attributes "{\"VisibilityTimeout\":\"5\",\"RedrivePolicy\":\"$(printf '%s' "${REDRIVE_POLICY}" | sed 's/"/\\"/g')\"}" >/dev/null

NOTIF_URL="$(aws sqs create-queue --queue-name notificacoes-queue --query 'QueueUrl' --output text)"
NOTIF_ARN="$(aws sqs get-queue-attributes --queue-url "${NOTIF_URL}" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)"

echo "    DLQ:   ${DLQ_URL} (${DLQ_ARN})"
echo "    Main:  ${MAIN_URL} (VisibilityTimeout=5, maxReceiveCount=3)"
echo "    Notif: ${NOTIF_URL}"

# 2. SNS topic pedidos-events (fan-out with RawMessageDelivery=true + SQS Queue Policy)
echo "==> Seeding SNS topic pedidos-events (fan-out with RawMessageDelivery=true)"
TOPIC_ARN="$(aws sns create-topic --name pedidos-events --query 'TopicArn' --output text)"
attach_sns_policy() {
  local queue_url="$1"
  local queue_arn="$2"
  local policy
  policy=$(printf '{"Version":"2012-10-17","Statement":[{"Sid":"AllowSnsPublish","Effect":"Allow","Principal":{"Service":"sns.amazonaws.com"},"Action":"sqs:SendMessage","Resource":"%s","Condition":{"ArnEquals":{"aws:SourceArn":"%s"}}}]}' "${queue_arn}" "${TOPIC_ARN}")
  local escaped
  escaped=$(printf '%s' "${policy}" | sed 's/"/\\"/g')
  aws sqs set-queue-attributes --queue-url "${queue_url}" --attributes "{\"Policy\":\"${escaped}\"}" >/dev/null
}
attach_sns_policy "${MAIN_URL}" "${MAIN_ARN}"
attach_sns_policy "${NOTIF_URL}" "${NOTIF_ARN}"

subscribe_raw() {
  local endpoint_arn="$1"
  local existing_arn
  existing_arn="$(aws sns list-subscriptions-by-topic --topic-arn "${TOPIC_ARN}" --query "Subscriptions[?Endpoint=='${endpoint_arn}'].SubscriptionArn | [0]" --output text 2>/dev/null || true)"
  if [[ -n "${existing_arn}" && "${existing_arn}" != "None" ]]; then
    aws sns set-subscription-attributes --subscription-arn "${existing_arn}" --attribute-name RawMessageDelivery --attribute-value true >/dev/null
    echo "${existing_arn}"
  else
    aws sns subscribe --topic-arn "${TOPIC_ARN}" --protocol sqs --notification-endpoint "${endpoint_arn}" --attributes RawMessageDelivery=true --query 'SubscriptionArn' --output text
  fi
}
SUB1_ARN="$(subscribe_raw "${MAIN_ARN}")"
SUB2_ARN="$(subscribe_raw "${NOTIF_ARN}")"
echo "    Topic: ${TOPIC_ARN}"
echo "    Sub 1: ${SUB1_ARN} -> faturamento-queue"
echo "    Sub 2: ${SUB2_ARN} -> notificacoes-queue"

# 3. S3 bucket (app-uploads-local) with initial prefixes invoices/ and avatars/
BUCKET="app-uploads-local"
echo "==> Seeding S3 bucket: ${BUCKET}"
if ! aws s3api head-bucket --bucket "${BUCKET}" >/dev/null 2>&1; then
  if [[ "${AWS_REGION}" == "us-east-1" ]]; then
    aws s3api create-bucket --bucket "${BUCKET}" >/dev/null
  else
    aws s3api create-bucket --bucket "${BUCKET}" --create-bucket-configuration "LocationConstraint=${AWS_REGION}" >/dev/null
  fi
fi
aws s3api put-object --bucket "${BUCKET}" --key "invoices/" >/dev/null
aws s3api put-object --bucket "${BUCKET}" --key "avatars/" >/dev/null
echo "    Bucket ready with invoices/ and avatars/"

# 4. Secrets Manager secret (/prod/backend/database)
SECRET_NAME="/prod/backend/database"
SECRET_VALUE='{"host":"127.0.0.1","port":3306,"database":"app_local","username":"app_user","password":"local-dev-password"}'
echo "==> Seeding Secrets Manager: ${SECRET_NAME}"
if aws secretsmanager describe-secret --secret-id "${SECRET_NAME}" >/dev/null 2>&1; then
  aws secretsmanager put-secret-value --secret-id "${SECRET_NAME}" --secret-string "${SECRET_VALUE}" >/dev/null
else
  aws secretsmanager create-secret \
    --name "${SECRET_NAME}" \
    --description "Local database credentials for backend applications" \
    --secret-string "${SECRET_VALUE}" >/dev/null
fi

# 5. IAM Role (backend-app-role) with trust policy and inline policy
ROLE_NAME="backend-app-role"
TRUST_POLICY='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
INLINE_POLICY='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:GetObject","s3:PutObject","sns:Publish","sqs:SendMessage","sqs:ReceiveMessage","secretsmanager:GetSecretValue"],"Resource":"*"}]}'
echo "==> Seeding IAM Role: ${ROLE_NAME}"
if ! aws iam get-role --role-name "${ROLE_NAME}" >/dev/null 2>&1; then
  aws iam create-role --role-name "${ROLE_NAME}" --assume-role-policy-document "${TRUST_POLICY}" >/dev/null
fi
aws iam put-role-policy \
  --role-name "${ROLE_NAME}" \
  --policy-name "backend-app-access" \
  --policy-document "${INLINE_POLICY}" >/dev/null

# 6. IAM Role for Kinesis Data Firehose delivery streams
FH_ROLE="firehose-delivery-role"
FH_TRUST='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"firehose.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
echo "==> Seeding IAM Role: ${FH_ROLE}"
if ! aws iam get-role --role-name "${FH_ROLE}" >/dev/null 2>&1; then
  aws iam create-role --role-name "${FH_ROLE}" --assume-role-policy-document "${FH_TRUST}" >/dev/null
fi

echo "==> Bootstrap complete!"
