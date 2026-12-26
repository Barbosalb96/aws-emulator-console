import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import TextFilter from "@cloudscape-design/components/text-filter";
import Textarea from "@cloudscape-design/components/textarea";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, runOp } from "../api";
import { Json } from "../components";
import { confirmDialog } from "../confirm";
import { useConsole } from "../consoleContext";
import { cell } from "../lib/format";
import { href } from "../router";
import { EXTRA_RESOURCE_CONSOLES } from "../extraConsoles";

interface FieldSpec {
  key: string;
  label: string;
  placeholder?: string;
  defaultValue?: string;
  type?: "text" | "number" | "textarea" | "select";
  options?: { value: string; label: string }[];
  required?: boolean;
}

interface TabSpec {
  id: string;
  label: string;
  listOp: string;
  listParams?: Record<string, unknown>;
  listPath: string[]; // path to array in result JSON
  wrapStringAs?: string; // if API returns string[] wrap into [{ [wrapStringAs]: s }]
  idField: string;
  columns: { header: string; field: string }[];
  create?: {
    buttonLabel: string;
    op: string;
    fields: FieldSpec[];
    buildParams?: (vals: Record<string, string>) => Record<string, unknown>;
  };
  delete?: {
    op: string;
    buildParams: (row: Record<string, unknown>) => Record<string, unknown>;
  };
  inspect?: {
    label: string;
    op: string;
    buildParams: (row: Record<string, unknown>) => Record<string, unknown>;
  };
}

export interface ResourceConsoleSpec {
  id: string;
  service: string;
  fullName: string;
  description: string;
  tabs: TabSpec[];
}

export const RESOURCE_CONSOLES: Record<string, ResourceConsoleSpec> = {
  ses: {
    id: "ses",
    service: "ses",
    fullName: "Amazon Simple Email Service (SES)",
    description: "Verified email identities, domains, and test emails.",
    tabs: [
      {
        id: "identities",
        label: "Identities",
        listOp: "ListIdentities",
        listPath: ["Identities"],
        wrapStringAs: "Identity",
        idField: "Identity",
        columns: [{ header: "Identity", field: "Identity" }],
        create: {
          buttonLabel: "Verify email identity",
          op: "VerifyEmailIdentity",
          fields: [{ key: "EmailAddress", label: "Email address", placeholder: "noreply@empresa.com", required: true }],
        },
        delete: { op: "DeleteIdentity", buildParams: (r) => ({ Identity: r.Identity }) },
      },
      {
        id: "templates",
        label: "Email templates",
        listOp: "ListTemplates",
        listPath: ["TemplatesMetadata"],
        idField: "Name",
        columns: [
          { header: "Template name", field: "Name" },
          { header: "Created", field: "CreatedTimestamp" },
        ],
        delete: { op: "DeleteTemplate", buildParams: (r) => ({ TemplateName: r.Name }) },
      },
    ],
  },
  ssm: {
    id: "ssm",
    service: "ssm",
    fullName: "AWS Systems Manager (Parameter Store)",
    description: "Centralized configuration parameters and secrets.",
    tabs: [
      {
        id: "params",
        label: "Parameters",
        listOp: "DescribeParameters",
        listPath: ["Parameters"],
        idField: "Name",
        columns: [
          { header: "Name", field: "Name" },
          { header: "Type", field: "Type" },
          { header: "Version", field: "Version" },
          { header: "Last modified", field: "LastModifiedDate" },
        ],
        create: {
          buttonLabel: "Create parameter",
          op: "PutParameter",
          fields: [
            { key: "Name", label: "Name", placeholder: "/app/prod/api-url", required: true },
            {
              key: "Type",
              label: "Type",
              type: "select",
              defaultValue: "String",
              options: [
                { value: "String", label: "String" },
                { value: "StringList", label: "StringList" },
                { value: "SecureString", label: "SecureString" },
              ],
            },
            { key: "Value", label: "Value", type: "textarea", placeholder: "https://api.exemplo.com", required: true },
          ],
          buildParams: (v) => ({ Name: v.Name, Type: v.Type || "String", Value: v.Value, Overwrite: true }),
        },
        inspect: {
          label: "Reveal value",
          op: "GetParameter",
          buildParams: (r) => ({ Name: r.Name, WithDecryption: true }),
        },
        delete: { op: "DeleteParameter", buildParams: (r) => ({ Name: r.Name }) },
      },
    ],
  },
  kms: {
    id: "kms",
    service: "kms",
    fullName: "AWS Key Management Service (KMS)",
    description: "Customer-managed encryption keys and aliases.",
    tabs: [
      {
        id: "keys",
        label: "Customer keys",
        listOp: "ListKeys",
        listPath: ["Keys"],
        idField: "KeyId",
        columns: [
          { header: "Key ID", field: "KeyId" },
          { header: "Key ARN", field: "KeyArn" },
        ],
        create: {
          buttonLabel: "Create key",
          op: "CreateKey",
          fields: [{ key: "Description", label: "Description", placeholder: "Application encryption key" }],
        },
        inspect: {
          label: "Describe key",
          op: "DescribeKey",
          buildParams: (r) => ({ KeyId: r.KeyId }),
        },
        delete: {
          op: "ScheduleKeyDeletion",
          buildParams: (r) => ({ KeyId: r.KeyId, PendingWindowInDays: 7 }),
        },
      },
      {
        id: "aliases",
        label: "Aliases",
        listOp: "ListAliases",
        listPath: ["Aliases"],
        idField: "AliasName",
        columns: [
          { header: "Alias", field: "AliasName" },
          { header: "Target key ID", field: "TargetKeyId" },
          { header: "ARN", field: "AliasArn" },
        ],
        create: {
          buttonLabel: "Create alias",
          op: "CreateAlias",
          fields: [
            { key: "AliasName", label: "Alias name", placeholder: "alias/my-app-key", required: true },
            { key: "TargetKeyId", label: "Target Key ID", placeholder: "key-id", required: true },
          ],
        },
        delete: { op: "DeleteAlias", buildParams: (r) => ({ AliasName: r.AliasName }) },
      },
    ],
  },
  logs: {
    id: "logs",
    service: "logs",
    fullName: "Amazon CloudWatch Logs",
    description: "Log groups, streams, and retention settings.",
    tabs: [
      {
        id: "groups",
        label: "Log groups",
        listOp: "DescribeLogGroups",
        listPath: ["logGroups"],
        idField: "logGroupName",
        columns: [
          { header: "Log group", field: "logGroupName" },
          { header: "Stored bytes", field: "storedBytes" },
          { header: "ARN", field: "arn" },
        ],
        create: {
          buttonLabel: "Create log group",
          op: "CreateLogGroup",
          fields: [{ key: "logGroupName", label: "Log group name", placeholder: "/aws/lambda/my-function", required: true }],
        },
        inspect: {
          label: "View streams",
          op: "DescribeLogStreams",
          buildParams: (r) => ({ logGroupName: r.logGroupName }),
        },
        delete: { op: "DeleteLogGroup", buildParams: (r) => ({ logGroupName: r.logGroupName }) },
      },
    ],
  },
  ec2: {
    id: "ec2",
    service: "ec2",
    fullName: "Amazon EC2",
    description: "Instances, VPCs, subnets, security groups, and key pairs.",
    tabs: [
      {
        id: "vpcs",
        label: "VPCs",
        listOp: "DescribeVpcs",
        listPath: ["Vpcs"],
        idField: "VpcId",
        columns: [
          { header: "VPC ID", field: "VpcId" },
          { header: "CIDR", field: "CidrBlock" },
          { header: "State", field: "State" },
          { header: "Default", field: "IsDefault" },
        ],
        create: {
          buttonLabel: "Create VPC",
          op: "CreateVpc",
          fields: [{ key: "CidrBlock", label: "IPv4 CIDR block", defaultValue: "10.0.0.0/16", required: true }],
        },
        delete: { op: "DeleteVpc", buildParams: (r) => ({ VpcId: r.VpcId }) },
      },
      {
        id: "subnets",
        label: "Subnets",
        listOp: "DescribeSubnets",
        listPath: ["Subnets"],
        idField: "SubnetId",
        columns: [
          { header: "Subnet ID", field: "SubnetId" },
          { header: "VPC ID", field: "VpcId" },
          { header: "CIDR", field: "CidrBlock" },
          { header: "AZ", field: "AvailabilityZone" },
        ],
      },
      {
        id: "sgs",
        label: "Security groups",
        listOp: "DescribeSecurityGroups",
        listPath: ["SecurityGroups"],
        idField: "GroupId",
        columns: [
          { header: "Group ID", field: "GroupId" },
          { header: "Name", field: "GroupName" },
          { header: "VPC", field: "VpcId" },
          { header: "Description", field: "Description" },
        ],
        create: {
          buttonLabel: "Create security group",
          op: "CreateSecurityGroup",
          fields: [
            { key: "GroupName", label: "Group name", placeholder: "web-sg", required: true },
            { key: "Description", label: "Description", defaultValue: "Created from console", required: true },
          ],
        },
        delete: { op: "DeleteSecurityGroup", buildParams: (r) => ({ GroupId: r.GroupId }) },
      },
      {
        id: "keys",
        label: "Key pairs",
        listOp: "DescribeKeyPairs",
        listPath: ["KeyPairs"],
        idField: "KeyName",
        columns: [
          { header: "Key name", field: "KeyName" },
          { header: "Key Pair ID", field: "KeyPairId" },
          { header: "Fingerprint", field: "KeyFingerprint" },
        ],
        create: {
          buttonLabel: "Create key pair",
          op: "CreateKeyPair",
          fields: [{ key: "KeyName", label: "Key name", placeholder: "dev-key", required: true }],
        },
        delete: { op: "DeleteKeyPair", buildParams: (r) => ({ KeyName: r.KeyName }) },
      },
      {
        id: "instances",
        label: "Instances",
        listOp: "DescribeInstances",
        listPath: ["Reservations"],
        idField: "ReservationId",
        columns: [
          { header: "Reservation ID", field: "ReservationId" },
          { header: "Owner", field: "OwnerId" },
          { header: "Instances", field: "Instances" },
        ],
      },
    ],
  },
  rds: {
    id: "rds",
    service: "rds",
    fullName: "Amazon RDS",
    description: "Managed relational database instances and clusters.",
    tabs: [
      {
        id: "instances",
        label: "DB instances",
        listOp: "DescribeDBInstances",
        listPath: ["DBInstances"],
        idField: "DBInstanceIdentifier",
        columns: [
          { header: "Identifier", field: "DBInstanceIdentifier" },
          { header: "Engine", field: "Engine" },
          { header: "Class", field: "DBInstanceClass" },
          { header: "Status", field: "DBInstanceStatus" },
        ],
        create: {
          buttonLabel: "Create database",
          op: "CreateDBInstance",
          fields: [
            { key: "DBInstanceIdentifier", label: "DB identifier", placeholder: "app-db-local", required: true },
            {
              key: "Engine",
              label: "Engine",
              type: "select",
              defaultValue: "postgres",
              options: [
                { value: "postgres", label: "PostgreSQL" },
                { value: "mysql", label: "MySQL" },
                { value: "mariadb", label: "MariaDB" },
              ],
            },
            { key: "DBInstanceClass", label: "Instance class", defaultValue: "db.t3.micro", required: true },
            { key: "MasterUsername", label: "Master username", defaultValue: "postgres" },
            { key: "MasterUserPassword", label: "Master password", defaultValue: "LocalPass123!" },
          ],
          buildParams: (v) => ({
            DBInstanceIdentifier: v.DBInstanceIdentifier,
            Engine: v.Engine || "postgres",
            DBInstanceClass: v.DBInstanceClass || "db.t3.micro",
            MasterUsername: v.MasterUsername || "postgres",
            MasterUserPassword: v.MasterUserPassword || "LocalPass123!",
            AllocatedStorage: 20,
          }),
        },
        delete: {
          op: "DeleteDBInstance",
          buildParams: (r) => ({ DBInstanceIdentifier: r.DBInstanceIdentifier, SkipFinalSnapshot: true }),
        },
      },
      {
        id: "clusters",
        label: "DB clusters",
        listOp: "DescribeDBClusters",
        listPath: ["DBClusters"],
        idField: "DBClusterIdentifier",
        columns: [
          { header: "Cluster ID", field: "DBClusterIdentifier" },
          { header: "Engine", field: "Engine" },
          { header: "Status", field: "Status" },
        ],
        delete: {
          op: "DeleteDBCluster",
          buildParams: (r) => ({ DBClusterIdentifier: r.DBClusterIdentifier, SkipFinalSnapshot: true }),
        },
      },
    ],
  },
  ecr: {
    id: "ecr",
    service: "ecr",
    fullName: "Amazon ECR",
    description: "Container image repositories.",
    tabs: [
      {
        id: "repos",
        label: "Repositories",
        listOp: "DescribeRepositories",
        listPath: ["repositories"],
        idField: "repositoryName",
        columns: [
          { header: "Repository", field: "repositoryName" },
          { header: "URI", field: "repositoryUri" },
          { header: "ARN", field: "repositoryArn" },
        ],
        create: {
          buttonLabel: "Create repository",
          op: "CreateRepository",
          fields: [{ key: "repositoryName", label: "Repository name", placeholder: "backend-api", required: true }],
        },
        delete: { op: "DeleteRepository", buildParams: (r) => ({ repositoryName: r.repositoryName, force: true }) },
      },
    ],
  },
  ecs: {
    id: "ecs",
    service: "ecs",
    fullName: "Amazon ECS",
    description: "Container clusters and orchestration.",
    tabs: [
      {
        id: "clusters",
        label: "Clusters",
        listOp: "ListClusters",
        listPath: ["clusterArns"],
        wrapStringAs: "clusterArn",
        idField: "clusterArn",
        columns: [{ header: "Cluster ARN", field: "clusterArn" }],
        create: {
          buttonLabel: "Create cluster",
          op: "CreateCluster",
          fields: [{ key: "clusterName", label: "Cluster name", placeholder: "prod-cluster", required: true }],
        },
        delete: { op: "DeleteCluster", buildParams: (r) => ({ cluster: r.clusterArn }) },
      },
    ],
  },
  eks: {
    id: "eks",
    service: "eks",
    fullName: "Amazon EKS",
    description: "Managed Kubernetes clusters.",
    tabs: [
      {
        id: "clusters",
        label: "Clusters",
        listOp: "ListClusters",
        listPath: ["clusters"],
        wrapStringAs: "name",
        idField: "name",
        columns: [{ header: "Cluster name", field: "name" }],
        inspect: { label: "Describe", op: "DescribeCluster", buildParams: (r) => ({ name: r.name }) },
        create: {
          buttonLabel: "Create cluster",
          op: "CreateCluster",
          fields: [
            { key: "name", label: "Cluster name", placeholder: "my-eks-cluster", required: true },
            { key: "roleArn", label: "IAM Role ARN", defaultValue: "arn:aws:iam::000000000000:role/backend-app-role", required: true },
            { key: "subnetIds", label: "Subnet IDs (comma-separated)", defaultValue: "subnet-00000000000000007,subnet-00000000000000009", required: true },
          ],
          buildParams: (v) => ({
            name: v.name,
            roleArn: v.roleArn,
            resourcesVpcConfig: {
              subnetIds: (v.subnetIds || "").split(",").map((s) => s.trim()).filter(Boolean),
            },
          }),
        },
        delete: { op: "DeleteCluster", buildParams: (r) => ({ name: r.name }) },
      },
    ],
  },
  elbv2: {
    id: "elbv2",
    service: "elbv2",
    fullName: "Elastic Load Balancing (ALB / NLB)",
    description: "Application and network load balancers and target groups.",
    tabs: [
      {
        id: "lbs",
        label: "Load balancers",
        listOp: "DescribeLoadBalancers",
        listPath: ["LoadBalancers"],
        idField: "LoadBalancerName",
        columns: [
          { header: "Name", field: "LoadBalancerName" },
          { header: "DNS", field: "DNSName" },
          { header: "Type", field: "Type" },
          { header: "State", field: "State" },
        ],
        create: {
          buttonLabel: "Create load balancer",
          op: "CreateLoadBalancer",
          fields: [
            { key: "Name", label: "Load balancer name", placeholder: "app-alb", required: true },
            {
              key: "Type",
              label: "Type",
              type: "select",
              defaultValue: "application",
              options: [
                { value: "application", label: "Application (ALB)" },
                { value: "network", label: "Network (NLB)" },
              ],
            },
            { key: "Subnets", label: "Subnet IDs (comma-separated)", defaultValue: "subnet-00000000000000007,subnet-00000000000000009", required: true },
          ],
          buildParams: (v) => ({
            Name: v.Name,
            Type: v.Type || "application",
            Subnets: (v.Subnets || "").split(",").map((s) => s.trim()).filter(Boolean),
          }),
        },
        delete: { op: "DeleteLoadBalancer", buildParams: (r) => ({ LoadBalancerArn: r.LoadBalancerArn }) },
      },
      {
        id: "tgs",
        label: "Target groups",
        listOp: "DescribeTargetGroups",
        listPath: ["TargetGroups"],
        idField: "TargetGroupName",
        columns: [
          { header: "Name", field: "TargetGroupName" },
          { header: "Protocol", field: "Protocol" },
          { header: "Port", field: "Port" },
        ],
        create: {
          buttonLabel: "Create target group",
          op: "CreateTargetGroup",
          fields: [
            { key: "Name", label: "Target group name", placeholder: "api-targets", required: true },
            {
              key: "Protocol",
              label: "Protocol",
              type: "select",
              defaultValue: "HTTP",
              options: [
                { value: "HTTP", label: "HTTP" },
                { value: "HTTPS", label: "HTTPS" },
                { value: "TCP", label: "TCP" },
              ],
            },
            { key: "Port", label: "Port", type: "number", defaultValue: "80", required: true },
            { key: "VpcId", label: "VPC ID", defaultValue: "vpc-00000000000000001", required: true },
          ],
          buildParams: (v) => ({
            Name: v.Name,
            Protocol: v.Protocol || "HTTP",
            Port: Number(v.Port) || 80,
            VpcId: v.VpcId || "vpc-00000000000000001",
          }),
        },
        delete: { op: "DeleteTargetGroup", buildParams: (r) => ({ TargetGroupArn: r.TargetGroupArn }) },
      },
    ],
  },
  acm: {
    id: "acm",
    service: "acm",
    fullName: "AWS Certificate Manager (ACM)",
    description: "TLS/SSL certificates.",
    tabs: [
      {
        id: "certs",
        label: "Certificates",
        listOp: "ListCertificates",
        listPath: ["CertificateSummaryList"],
        idField: "CertificateArn",
        columns: [
          { header: "Domain", field: "DomainName" },
          { header: "Status", field: "Status" },
          { header: "ARN", field: "CertificateArn" },
        ],
        create: {
          buttonLabel: "Request certificate",
          op: "RequestCertificate",
          fields: [{ key: "DomainName", label: "Domain name", placeholder: "*.exemplo.com", required: true }],
        },
        inspect: { label: "Describe", op: "DescribeCertificate", buildParams: (r) => ({ CertificateArn: r.CertificateArn }) },
        delete: { op: "DeleteCertificate", buildParams: (r) => ({ CertificateArn: r.CertificateArn }) },
      },
    ],
  },
  cloudformation: {
    id: "cloudformation",
    service: "cloudformation",
    fullName: "AWS CloudFormation",
    description: "Infrastructure-as-code stacks.",
    tabs: [
      {
        id: "stacks",
        label: "Stacks",
        listOp: "ListStacks",
        listPath: ["StackSummaries"],
        idField: "StackName",
        columns: [
          { header: "Stack name", field: "StackName" },
          { header: "Status", field: "StackStatus" },
          { header: "Created", field: "CreationTime" },
        ],
        create: {
          buttonLabel: "Create stack",
          op: "CreateStack",
          fields: [
            { key: "StackName", label: "Stack name", placeholder: "my-stack", required: true },
            {
              key: "TemplateBody",
              label: "Template JSON",
              type: "textarea",
              defaultValue: '{"AWSTemplateFormatVersion":"2010-09-09","Resources":{"DemoQueue":{"Type":"AWS::SQS::Queue"}}}',
              required: true,
            },
          ],
        },
        inspect: { label: "Events", op: "DescribeStackEvents", buildParams: (r) => ({ StackName: r.StackName }) },
        delete: { op: "DeleteStack", buildParams: (r) => ({ StackName: r.StackName }) },
      },
    ],
  },
  kinesis: {
    id: "kinesis",
    service: "kinesis",
    fullName: "Amazon Kinesis Data Streams",
    description: "Real-time data streaming pipelines.",
    tabs: [
      {
        id: "streams",
        label: "Data streams",
        listOp: "ListStreams",
        listPath: ["StreamNames"],
        wrapStringAs: "StreamName",
        idField: "StreamName",
        columns: [{ header: "Stream name", field: "StreamName" }],
        create: {
          buttonLabel: "Create data stream",
          op: "CreateStream",
          fields: [
            { key: "StreamName", label: "Stream name", placeholder: "events-stream", required: true },
            { key: "ShardCount", label: "Shard count", type: "number", defaultValue: "1", required: true },
          ],
          buildParams: (v) => ({ StreamName: v.StreamName, ShardCount: Number(v.ShardCount) || 1 }),
        },
        inspect: { label: "Describe", op: "DescribeStream", buildParams: (r) => ({ StreamName: r.StreamName }) },
        delete: { op: "DeleteStream", buildParams: (r) => ({ StreamName: r.StreamName }) },
      },
    ],
  },
  firehose: {
    id: "firehose",
    service: "firehose",
    fullName: "Amazon Data Firehose",
    description: "Managed streaming delivery streams.",
    tabs: [
      {
        id: "streams",
        label: "Delivery streams",
        listOp: "ListDeliveryStreams",
        listPath: ["DeliveryStreamNames"],
        wrapStringAs: "DeliveryStreamName",
        idField: "DeliveryStreamName",
        columns: [{ header: "Stream name", field: "DeliveryStreamName" }],
        create: {
          buttonLabel: "Create delivery stream",
          op: "CreateDeliveryStream",
          fields: [
            { key: "DeliveryStreamName", label: "Delivery stream name", placeholder: "logs-to-s3", required: true },
            { key: "BucketARN", label: "Destination S3 Bucket ARN", defaultValue: "arn:aws:s3:::app-uploads-local", required: true },
            { key: "RoleARN", label: "IAM Role ARN (trust firehose.amazonaws.com)", defaultValue: "arn:aws:iam::000000000000:role/firehose-delivery-role", required: true },
          ],
          buildParams: (v) => ({
            DeliveryStreamName: v.DeliveryStreamName,
            ExtendedS3DestinationConfiguration: {
              BucketARN: v.BucketARN,
              RoleARN: v.RoleARN,
            },
          }),
        },
        inspect: { label: "Describe", op: "DescribeDeliveryStream", buildParams: (r) => ({ DeliveryStreamName: r.DeliveryStreamName }) },
        delete: { op: "DeleteDeliveryStream", buildParams: (r) => ({ DeliveryStreamName: r.DeliveryStreamName, AllowForceDelete: true }) },
      },
    ],
  },
  elasticache: {
    id: "elasticache",
    service: "elasticache",
    fullName: "Amazon ElastiCache",
    description: "Managed Redis and Memcached cache clusters.",
    tabs: [
      {
        id: "clusters",
        label: "Cache clusters",
        listOp: "DescribeCacheClusters",
        listPath: ["CacheClusters"],
        idField: "CacheClusterId",
        columns: [
          { header: "Cluster ID", field: "CacheClusterId" },
          { header: "Engine", field: "Engine" },
          { header: "Node type", field: "CacheNodeType" },
          { header: "Status", field: "CacheClusterStatus" },
        ],
        create: {
          buttonLabel: "Create cluster",
          op: "CreateCacheCluster",
          fields: [
            { key: "CacheClusterId", label: "Cluster ID", placeholder: "redis-local", required: true },
            {
              key: "Engine",
              label: "Engine",
              type: "select",
              defaultValue: "redis",
              options: [
                { value: "redis", label: "Redis" },
                { value: "memcached", label: "Memcached" },
              ],
            },
            { key: "CacheNodeType", label: "Node type", defaultValue: "cache.t3.micro", required: true },
            { key: "NumCacheNodes", label: "Number of nodes", type: "number", defaultValue: "1", required: true },
          ],
          buildParams: (v) => ({
            CacheClusterId: v.CacheClusterId,
            Engine: v.Engine || "redis",
            CacheNodeType: v.CacheNodeType || "cache.t3.micro",
            NumCacheNodes: Number(v.NumCacheNodes) || 1,
          }),
        },
        delete: { op: "DeleteCacheCluster", buildParams: (r) => ({ CacheClusterId: r.CacheClusterId }) },
      },
    ],
  },
  cloudwatch: {
    id: "cloudwatch",
    service: "cloudwatch",
    fullName: "Amazon CloudWatch",
    description: "Metric alarms, monitoring, and observability.",
    tabs: [
      {
        id: "alarms",
        label: "Metric alarms",
        listOp: "DescribeAlarms",
        listPath: ["MetricAlarms"],
        idField: "AlarmName",
        columns: [
          { header: "Alarm name", field: "AlarmName" },
          { header: "Namespace", field: "Namespace" },
          { header: "Metric", field: "MetricName" },
          { header: "State", field: "StateValue" },
        ],
        create: {
          buttonLabel: "Create alarm",
          op: "PutMetricAlarm",
          fields: [
            { key: "AlarmName", label: "Alarm name", placeholder: "high-cpu-alarm", required: true },
            { key: "Namespace", label: "Namespace", defaultValue: "AWS/EC2" },
            { key: "MetricName", label: "Metric name", defaultValue: "CPUUtilization" },
            { key: "Threshold", label: "Threshold", type: "number", defaultValue: "80" },
          ],
          buildParams: (v) => ({
            AlarmName: v.AlarmName,
            Namespace: v.Namespace || "AWS/EC2",
            MetricName: v.MetricName || "CPUUtilization",
            Statistic: "Average",
            Period: 60,
            EvaluationPeriods: 1,
            Threshold: Number(v.Threshold) || 80,
            ComparisonOperator: "GreaterThanThreshold",
          }),
        },
        delete: { op: "DeleteAlarms", buildParams: (r) => ({ AlarmNames: [r.AlarmName] }) },
      },
      {
        id: "dashboards",
        label: "Dashboards",
        listOp: "ListDashboards",
        listPath: ["DashboardEntries"],
        idField: "DashboardName",
        columns: [
          { header: "Dashboard name", field: "DashboardName" },
          { header: "Last modified", field: "LastModified" },
        ],
        create: {
          buttonLabel: "Create dashboard",
          op: "PutDashboard",
          fields: [
            { key: "DashboardName", label: "Dashboard name", placeholder: "app-metrics", required: true },
            { key: "DashboardBody", label: "Dashboard JSON body", type: "textarea", defaultValue: '{"widgets":[]}', required: true },
          ],
        },
        delete: { op: "DeleteDashboards", buildParams: (r) => ({ DashboardNames: [r.DashboardName] }) },
      },
    ],
  },
  "cognito-idp": {
    id: "cognito-idp",
    service: "cognito-idp",
    fullName: "Amazon Cognito User Pools",
    description: "User directories and authentication pools.",
    tabs: [
      {
        id: "pools",
        label: "User pools",
        listOp: "ListUserPools",
        listParams: { MaxResults: 20 },
        listPath: ["UserPools"],
        idField: "Id",
        columns: [
          { header: "Name", field: "Name" },
          { header: "Pool ID", field: "Id" },
          { header: "Created", field: "CreationDate" },
        ],
        create: {
          buttonLabel: "Create user pool",
          op: "CreateUserPool",
          fields: [{ key: "PoolName", label: "Pool name", placeholder: "app-users", required: true }],
        },
        delete: { op: "DeleteUserPool", buildParams: (r) => ({ UserPoolId: r.Id }) },
      },
    ],
  },
  cloudfront: {
    id: "cloudfront",
    service: "cloudfront",
    fullName: "Amazon CloudFront",
    description: "Content delivery network (CDN) distributions.",
    tabs: [
      {
        id: "distributions",
        label: "Distributions",
        listOp: "ListDistributions",
        listPath: ["DistributionList", "Items"],
        idField: "Id",
        columns: [
          { header: "ID", field: "Id" },
          { header: "Domain name", field: "DomainName" },
          { header: "Status", field: "Status" },
          { header: "Enabled", field: "Enabled" },
        ],
        create: {
          buttonLabel: "Create distribution",
          op: "CreateDistribution",
          fields: [
            { key: "OriginDomainName", label: "Origin domain name", placeholder: "app-uploads-local.s3.amazonaws.com", required: true },
            { key: "Comment", label: "Comment (optional)", placeholder: "Local CDN distribution" },
          ],
          buildParams: (v) => ({
            DistributionConfig: {
              CallerReference: `ui-${Date.now()}`,
              Comment: v.Comment || "",
              Enabled: true,
              Origins: {
                Quantity: 1,
                Items: [{ Id: "origin-1", DomainName: v.OriginDomainName }],
              },
              DefaultCacheBehavior: {
                TargetOriginId: "origin-1",
                ViewerProtocolPolicy: "allow-all",
                MinTTL: 0,
                ForwardedValues: {
                  QueryString: false,
                  Cookies: { Forward: "none" },
                },
              },
            },
          }),
        },
        delete: { op: "DeleteDistribution", buildParams: (r) => ({ Id: r.Id, IfMatch: "ETAG" }) },
      },
    ],
  },
  scheduler: {
    id: "scheduler",
    service: "scheduler",
    fullName: "EventBridge Scheduler",
    description: "Scheduled tasks and cron groups.",
    tabs: [
      {
        id: "groups",
        label: "Schedule groups",
        listOp: "ListScheduleGroups",
        listPath: ["ScheduleGroups"],
        idField: "Name",
        columns: [
          { header: "Group name", field: "Name" },
          { header: "State", field: "State" },
          { header: "ARN", field: "Arn" },
        ],
        create: {
          buttonLabel: "Create schedule group",
          op: "CreateScheduleGroup",
          fields: [{ key: "Name", label: "Group name", placeholder: "daily-jobs", required: true }],
        },
        delete: { op: "DeleteScheduleGroup", buildParams: (r) => ({ Name: r.Name }) },
      },
      {
        id: "schedules",
        label: "Schedules",
        listOp: "ListSchedules",
        listPath: ["Schedules"],
        idField: "Name",
        columns: [
          { header: "Name", field: "Name" },
          { header: "Group", field: "GroupName" },
          { header: "State", field: "State" },
        ],
      },
    ],
  },
  backup: {
    id: "backup",
    service: "backup",
    fullName: "AWS Backup",
    description: "Backup vaults and plans.",
    tabs: [
      {
        id: "vaults",
        label: "Backup vaults",
        listOp: "ListBackupVaults",
        listPath: ["BackupVaultList"],
        idField: "BackupVaultName",
        columns: [
          { header: "Vault name", field: "BackupVaultName" },
          { header: "Recovery points", field: "NumberOfRecoveryPoints" },
          { header: "ARN", field: "BackupVaultArn" },
        ],
        create: {
          buttonLabel: "Create backup vault",
          op: "CreateBackupVault",
          fields: [{ key: "BackupVaultName", label: "Vault name", placeholder: "app-vault", required: true }],
        },
        delete: { op: "DeleteBackupVault", buildParams: (r) => ({ BackupVaultName: r.BackupVaultName }) },
      },
    ],
  },
  glue: {
    id: "glue",
    service: "glue",
    fullName: "AWS Glue",
    description: "Data catalog databases and ETL jobs.",
    tabs: [
      {
        id: "databases",
        label: "Databases",
        listOp: "GetDatabases",
        listPath: ["DatabaseList"],
        idField: "Name",
        columns: [
          { header: "Database name", field: "Name" },
          { header: "Description", field: "Description" },
          { header: "Created", field: "CreateTime" },
        ],
        create: {
          buttonLabel: "Create database",
          op: "CreateDatabase",
          fields: [
            { key: "Name", label: "Database name", placeholder: "analytics_db", required: true },
            { key: "Description", label: "Description", placeholder: "Local catalog database" },
          ],
          buildParams: (v) => ({ DatabaseInput: { Name: v.Name, Description: v.Description || "" } }),
        },
        delete: { op: "DeleteDatabase", buildParams: (r) => ({ Name: r.Name }) },
      },
    ],
  },
  athena: {
    id: "athena",
    service: "athena",
    fullName: "Amazon Athena",
    description: "Interactive SQL workgroups.",
    tabs: [
      {
        id: "workgroups",
        label: "Workgroups",
        listOp: "ListWorkGroups",
        listPath: ["WorkGroups"],
        idField: "Name",
        columns: [
          { header: "Name", field: "Name" },
          { header: "State", field: "State" },
          { header: "Description", field: "Description" },
        ],
        create: {
          buttonLabel: "Create workgroup",
          op: "CreateWorkGroup",
          fields: [
            { key: "Name", label: "Workgroup name", placeholder: "analytics-wg", required: true },
            { key: "Description", label: "Description", placeholder: "Local Athena workgroup" },
          ],
        },
        delete: { op: "DeleteWorkGroup", buildParams: (r) => ({ WorkGroup: r.Name, RecursiveDeleteOption: true }) },
      },
    ],
  },
  mq: {
    id: "mq",
    service: "mq",
    fullName: "Amazon MQ",
    description: "Managed RabbitMQ and ActiveMQ brokers.",
    tabs: [
      {
        id: "brokers",
        label: "Brokers",
        listOp: "ListBrokers",
        listPath: ["BrokerSummaries"],
        idField: "BrokerName",
        columns: [
          { header: "Broker name", field: "BrokerName" },
          { header: "Engine", field: "EngineType" },
          { header: "State", field: "BrokerState" },
        ],
        create: {
          buttonLabel: "Create broker",
          op: "CreateBroker",
          fields: [
            { key: "BrokerName", label: "Broker name", placeholder: "dev-broker", required: true },
            {
              key: "EngineType",
              label: "Engine",
              type: "select",
              defaultValue: "ACTIVEMQ",
              options: [
                { value: "ACTIVEMQ", label: "ActiveMQ" },
                { value: "RABBITMQ", label: "RabbitMQ" },
              ],
            },
            { key: "HostInstanceType", label: "Instance type", defaultValue: "mq.t3.micro", required: true },
          ],
          buildParams: (v) => ({
            BrokerName: v.BrokerName,
            EngineType: v.EngineType || "ACTIVEMQ",
            HostInstanceType: v.HostInstanceType || "mq.t3.micro",
            DeploymentMode: "SINGLE_INSTANCE",
            PubliclyAccessible: false,
            Users: [{ Username: "admin", Password: "LocalPassword123!" }],
          }),
        },
        delete: { op: "DeleteBroker", buildParams: (r) => ({ BrokerId: r.BrokerId }) },
      },
    ],
  },
};

export const ALL_RESOURCE_CONSOLES: Record<string, ResourceConsoleSpec> = {
  ...RESOURCE_CONSOLES,
  ...EXTRA_RESOURCE_CONSOLES,
};

function dig(obj: unknown, path: string[]): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export function ResourceConsole({ spec }: { spec: ResourceConsoleSpec }) {
  const { setBreadcrumbs } = useConsole();
  const [activeTab, setActiveTab] = useState(spec.tabs[0].id);

  useEffect(() => {
    setBreadcrumbs([
      { text: "Console Home", href: "#/" },
      { text: spec.fullName, href: href([spec.id]) },
    ]);
    setActiveTab(spec.tabs[0].id);
  }, [spec, setBreadcrumbs]);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={spec.description}
        actions={
          <Button href={href(["svc", spec.service], { tab: "operations" })}>
            All API operations
          </Button>
        }
      >
        {spec.fullName}
      </Header>

      <Tabs
        activeTabId={activeTab}
        onChange={({ detail }) => setActiveTab(detail.activeTabId)}
        tabs={spec.tabs.map((tab) => ({
          id: tab.id,
          label: tab.label,
          content: <ResourceTab service={spec.service} tab={tab} />,
        }))}
      />
    </SpaceBetween>
  );
}

function ResourceTab({ service, tab }: { service: string; tab: TabSpec }) {
  const { notify } = useConsole();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<Record<string, unknown>[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [formVals, setFormVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [inspected, setInspected] = useState<{ title: string; data: unknown } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await runOp(service, tab.listOp, tab.listParams ?? {});
      const raw = dig(r.result, tab.listPath);
      const arr = Array.isArray(raw) ? raw : [];
      const mapped = tab.wrapStringAs
        ? arr.map((v) => ({ [tab.wrapStringAs!]: v }))
        : arr.map((v) => (v && typeof v === "object" ? (v as Record<string, unknown>) : { value: v }));
      setRows(mapped);
      setSelected([]);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [service, tab]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [rows, filter]);

  const single = selected.length === 1 ? selected[0] : null;

  const openCreate = () => {
    const init: Record<string, string> = {};
    for (const f of tab.create?.fields ?? []) init[f.key] = f.defaultValue ?? "";
    setFormVals(init);
    setShowCreate(true);
  };

  const submitCreate = async () => {
    if (!tab.create) return;
    setBusy(true);
    try {
      const params = tab.create.buildParams ? tab.create.buildParams(formVals) : { ...formVals };
      const r = await runOp(service, tab.create.op, params);
      notify({ type: "success", header: `${tab.create.op} succeeded` });
      setShowCreate(false);
      await load();
      if (r.result && Object.keys(r.result).length > 0 && service === "kms" && tab.create.op === "CreateKey") {
        setInspected({ title: "Created Key", data: r.result });
      }
    } catch (e) {
      notify({ type: "error", header: `${tab.create.op} failed`, content: e instanceof ApiError ? `${e.code}: ${e.message}` : (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const deleteSelected = async () => {
    if (!tab.delete || !selected.length) return;
    if (!(await confirmDialog({ title: `Delete ${selected.length} ${tab.label.toLowerCase()} item(s)?`, confirmLabel: "Delete", danger: true }))) return;
    try {
      for (const row of selected) {
        await runOp(service, tab.delete.op, tab.delete.buildParams(row));
      }
      notify({ type: "success", header: `Deleted ${selected.length} item(s)` });
      await load();
    } catch (e) {
      notify({ type: "error", header: "Delete failed", content: e instanceof ApiError ? e.message : (e as Error).message });
    }
  };

  return (
    <SpaceBetween size="m">
      {error && (
        error.includes("NotImplemented") ? (
          <Alert type="warning" header={`501 NotImplemented — ${service}.${tab.listOp}`}>{error}</Alert>
        ) : (
          <Alert type="error">{error}</Alert>
        )
      )}

      <Table
        header={
          <Header
            variant="h2"
            counter={`(${filtered.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" onClick={load} />
                <Button disabled={!single} onClick={() => single && setInspected({ title: String(single[tab.idField] ?? tab.label), data: single })}>
                  View JSON
                </Button>
                {tab.inspect && (
                  <Button
                    disabled={!single}
                    onClick={async () => {
                      if (!single || !tab.inspect) return;
                      try {
                        const r = await runOp(service, tab.inspect.op, tab.inspect.buildParams(single));
                        setInspected({ title: `${tab.inspect.label}: ${String(single[tab.idField] ?? "")}`, data: r.result });
                      } catch (e) {
                        notify({ type: "error", header: `${tab.inspect.op} failed`, content: e instanceof ApiError ? e.message : (e as Error).message });
                      }
                    }}
                  >
                    {tab.inspect.label}
                  </Button>
                )}
                {tab.delete && (
                  <Button disabled={!selected.length} onClick={deleteSelected}>Delete</Button>
                )}
                {tab.create && (
                  <Button variant="primary" onClick={openCreate}>{tab.create.buttonLabel}</Button>
                )}
              </SpaceBetween>
            }
          >
            {tab.label}
          </Header>
        }
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy={(r) => String(r[tab.idField] ?? JSON.stringify(r))}
        loading={loading && !rows.length}
        items={filtered}
        filter={
          <TextFilter
            filteringText={filter}
            filteringPlaceholder={`Find ${tab.label.toLowerCase()}`}
            onChange={({ detail }) => setFilter(detail.filteringText)}
          />
        }
        columnDefinitions={tab.columns.map((c) => ({
          id: c.field,
          header: c.header,
          cell: (r: Record<string, unknown>) => cell(r[c.field]),
        }))}
        empty={
          <Box textAlign="center" padding={{ vertical: "l" }} color="text-body-secondary">
            <SpaceBetween size="xs">
              <Box variant="strong">No {tab.label.toLowerCase()}</Box>
              {tab.create && <Button variant="primary" onClick={openCreate}>{tab.create.buttonLabel}</Button>}
            </SpaceBetween>
          </Box>
        }
      />

      {tab.create && (
        <Modal
          visible={showCreate}
          onDismiss={() => setShowCreate(false)}
          header={tab.create.buttonLabel}
          footer={
            <Box float="right">
              <SpaceBetween direction="horizontal" size="xs">
                <Button variant="link" onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={tab.create.fields.some((f) => f.required && !(formVals[f.key] ?? "").trim())}
                  onClick={submitCreate}
                >
                  {tab.create.buttonLabel}
                </Button>
              </SpaceBetween>
            </Box>
          }
        >
          <SpaceBetween size="m">
            {tab.create.fields.map((f) => (
              <FormField key={f.key} label={f.label}>
                {f.type === "select" ? (
                  <Select
                    selectedOption={(f.options ?? []).find((o) => o.value === formVals[f.key]) ?? f.options?.[0] ?? null}
                    onChange={({ detail }) => setFormVals((p) => ({ ...p, [f.key]: detail.selectedOption.value ?? "" }))}
                    options={f.options ?? []}
                  />
                ) : f.type === "textarea" ? (
                  <Textarea
                    rows={5}
                    value={formVals[f.key] ?? ""}
                    placeholder={f.placeholder}
                    onChange={({ detail }) => setFormVals((p) => ({ ...p, [f.key]: detail.value }))}
                  />
                ) : (
                  <Input
                    type={f.type === "number" ? "number" : "text"}
                    value={formVals[f.key] ?? ""}
                    placeholder={f.placeholder}
                    onChange={({ detail }) => setFormVals((p) => ({ ...p, [f.key]: detail.value }))}
                  />
                )}
              </FormField>
            ))}
          </SpaceBetween>
        </Modal>
      )}

      <Modal
        visible={Boolean(inspected)}
        onDismiss={() => setInspected(null)}
        header={inspected?.title ?? "Details"}
        size="large"
        footer={<Box float="right"><Button onClick={() => setInspected(null)}>Close</Button></Box>}
      >
        {inspected && <Json value={inspected.data} maxHeight={460} />}
      </Modal>
    </SpaceBetween>
  );
}
