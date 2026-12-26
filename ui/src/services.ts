/** Services with dedicated Cloudscape consoles. Every other service uses ServiceExplorer (#/svc/<id>). */
export interface ServiceDef {
  id: string; // route id
  catalogId: string; // botocore / emulator service id
  label: string;
  fullName: string;
  description: string;
  icon: string; // generated icon tile (public/icons)
  core?: boolean;
}

const icon = (catalogId: string) => `/icons/${catalogId}.svg`;

export const SERVICES: ServiceDef[] = [
  { id: "s3", catalogId: "s3", label: "S3", fullName: "Amazon Simple Storage Service", description: "Scalable storage in the cloud", icon: icon("s3"), core: true },
  { id: "sqs", catalogId: "sqs", label: "SQS", fullName: "Amazon Simple Queue Service", description: "Managed message queues", icon: icon("sqs"), core: true },
  { id: "sns", catalogId: "sns", label: "SNS", fullName: "Amazon Simple Notification Service", description: "Pub/Sub topics & fan-out", icon: icon("sns"), core: true },
  { id: "secretsmanager", catalogId: "secretsmanager", label: "Secrets Manager", fullName: "AWS Secrets Manager", description: "Store, retrieve and rotate secrets", icon: icon("secretsmanager"), core: true },
  { id: "dynamodb", catalogId: "dynamodb", label: "DynamoDB", fullName: "Amazon DynamoDB", description: "NoSQL database tables & items", icon: icon("dynamodb"), core: true },
  { id: "lambda", catalogId: "lambda", label: "Lambda", fullName: "AWS Lambda", description: "Serverless compute functions", icon: icon("lambda"), core: true },
  { id: "iam", catalogId: "iam", label: "IAM", fullName: "AWS Identity and Access Management", description: "Users, groups, roles & policies", icon: icon("iam"), core: true },
  { id: "apigateway", catalogId: "apigateway", label: "API Gateway", fullName: "Amazon API Gateway", description: "REST, HTTP & WebSocket APIs", icon: icon("apigateway"), core: true },
  { id: "eventbridge", catalogId: "events", label: "EventBridge", fullName: "Amazon EventBridge", description: "Event buses & rules", icon: icon("events"), core: true },
  { id: "stepfunctions", catalogId: "stepfunctions", label: "Step Functions", fullName: "AWS Step Functions", description: "State machines & workflows", icon: icon("stepfunctions"), core: true },
  { id: "appsync", catalogId: "appsync", label: "AppSync", fullName: "AWS AppSync", description: "GraphQL APIs", icon: icon("appsync"), core: true },
  { id: "opensearch", catalogId: "opensearch", label: "OpenSearch", fullName: "Amazon OpenSearch Service", description: "Search & analytics domains", icon: icon("opensearch"), core: true },
  { id: "es", catalogId: "es", label: "Elasticsearch", fullName: "Amazon Elasticsearch Service", description: "Legacy ES domains", icon: icon("es"), core: true },
  { id: "route53", catalogId: "route53", label: "Route 53", fullName: "Amazon Route 53", description: "DNS hosted zones & records", icon: icon("route53"), core: true },
  { id: "route53domains", catalogId: "route53domains", label: "Route 53 Domains", fullName: "Amazon Route 53 Domains", description: "Register domains & pricing", icon: icon("route53domains"), core: true },
  { id: "ses", catalogId: "ses", label: "SES", fullName: "Amazon Simple Email Service", description: "Verified identities & templates", icon: icon("ses"), core: true },
  { id: "ssm", catalogId: "ssm", label: "Parameter Store", fullName: "AWS Systems Manager", description: "Configuration parameters", icon: icon("ssm"), core: true },
  { id: "kms", catalogId: "kms", label: "KMS", fullName: "AWS Key Management Service", description: "Encryption keys & aliases", icon: icon("kms"), core: true },
  { id: "logs", catalogId: "logs", label: "CloudWatch Logs", fullName: "Amazon CloudWatch Logs", description: "Log groups & streams", icon: icon("logs"), core: true },
  { id: "ec2", catalogId: "ec2", label: "EC2", fullName: "Amazon EC2", description: "VPCs, subnets, SGs, keys & instances", icon: icon("ec2") },
  { id: "rds", catalogId: "rds", label: "RDS", fullName: "Amazon RDS", description: "DB instances & clusters", icon: icon("rds") },
  { id: "ecr", catalogId: "ecr", label: "ECR", fullName: "Amazon ECR", description: "Container image repositories", icon: icon("ecr") },
  { id: "ecs", catalogId: "ecs", label: "ECS", fullName: "Amazon ECS", description: "Container clusters", icon: icon("ecs") },
  { id: "eks", catalogId: "eks", label: "EKS", fullName: "Amazon EKS", description: "Kubernetes clusters", icon: icon("eks") },
  { id: "elbv2", catalogId: "elbv2", label: "ELB / ALB", fullName: "Elastic Load Balancing", description: "Load balancers & target groups", icon: icon("elbv2") },
  { id: "acm", catalogId: "acm", label: "ACM", fullName: "AWS Certificate Manager", description: "TLS/SSL certificates", icon: icon("acm") },
  { id: "cloudformation", catalogId: "cloudformation", label: "CloudFormation", fullName: "AWS CloudFormation", description: "IaC stacks & events", icon: icon("cloudformation") },
  { id: "kinesis", catalogId: "kinesis", label: "Kinesis", fullName: "Amazon Kinesis", description: "Data streams", icon: icon("kinesis") },
  { id: "firehose", catalogId: "firehose", label: "Firehose", fullName: "Amazon Data Firehose", description: "Delivery streams", icon: icon("firehose") },
  { id: "elasticache", catalogId: "elasticache", label: "ElastiCache", fullName: "Amazon ElastiCache", description: "Redis & Memcached clusters", icon: icon("elasticache") },
  { id: "cloudwatch", catalogId: "cloudwatch", label: "CloudWatch", fullName: "Amazon CloudWatch", description: "Alarms & dashboards", icon: icon("cloudwatch") },
  { id: "cognito-idp", catalogId: "cognito-idp", label: "Cognito", fullName: "Amazon Cognito User Pools", description: "User pools & auth", icon: icon("cognito-idp") },
  { id: "cloudfront", catalogId: "cloudfront", label: "CloudFront", fullName: "Amazon CloudFront", description: "CDN distributions", icon: icon("cloudfront") },
  { id: "scheduler", catalogId: "scheduler", label: "Scheduler", fullName: "EventBridge Scheduler", description: "Schedule groups & schedules", icon: icon("scheduler") },
  { id: "backup", catalogId: "backup", label: "Backup", fullName: "AWS Backup", description: "Backup vaults", icon: icon("backup") },
  { id: "glue", catalogId: "glue", label: "Glue", fullName: "AWS Glue", description: "Data catalog databases", icon: icon("glue") },
  { id: "athena", catalogId: "athena", label: "Athena", fullName: "Amazon Athena", description: "SQL workgroups", icon: icon("athena") },
  { id: "mq", catalogId: "mq", label: "Amazon MQ", fullName: "Amazon MQ", description: "RabbitMQ / ActiveMQ brokers", icon: icon("mq") },
  { id: "autoscaling", catalogId: "autoscaling", label: "Auto Scaling", fullName: "Amazon EC2 Auto Scaling", description: "Auto Scaling groups", icon: icon("autoscaling") },
  { id: "elb", catalogId: "elb", label: "Classic ELB", fullName: "Classic Load Balancer", description: "Legacy load balancers", icon: icon("elb") },
  { id: "efs", catalogId: "efs", label: "EFS", fullName: "Amazon EFS", description: "Elastic file systems", icon: icon("efs") },
  { id: "fsx", catalogId: "fsx", label: "FSx", fullName: "Amazon FSx", description: "Managed file systems", icon: icon("fsx") },
  { id: "cloudtrail", catalogId: "cloudtrail", label: "CloudTrail", fullName: "AWS CloudTrail", description: "API audit trails", icon: icon("cloudtrail") },
  { id: "config", catalogId: "config", label: "AWS Config", fullName: "AWS Config", description: "Compliance rules", icon: icon("config") },
  { id: "xray", catalogId: "xray", label: "X-Ray", fullName: "AWS X-Ray", description: "Distributed tracing rules", icon: icon("xray") },
  { id: "codecommit", catalogId: "codecommit", label: "CodeCommit", fullName: "AWS CodeCommit", description: "Private Git repos", icon: icon("codecommit") },
  { id: "codebuild", catalogId: "codebuild", label: "CodeBuild", fullName: "AWS CodeBuild", description: "CI build projects", icon: icon("codebuild") },
  { id: "codepipeline", catalogId: "codepipeline", label: "CodePipeline", fullName: "AWS CodePipeline", description: "CI/CD pipelines", icon: icon("codepipeline") },
  { id: "codedeploy", catalogId: "codedeploy", label: "CodeDeploy", fullName: "AWS CodeDeploy", description: "Deployment apps", icon: icon("codedeploy") },
  { id: "elasticbeanstalk", catalogId: "elasticbeanstalk", label: "Elastic Beanstalk", fullName: "AWS Elastic Beanstalk", description: "PaaS applications", icon: icon("elasticbeanstalk") },
  { id: "apprunner", catalogId: "apprunner", label: "App Runner", fullName: "AWS App Runner", description: "Managed container apps", icon: icon("apprunner") },
  { id: "batch", catalogId: "batch", label: "AWS Batch", fullName: "AWS Batch", description: "Batch job queues", icon: icon("batch") },
  { id: "emr", catalogId: "emr", label: "EMR", fullName: "Amazon EMR", description: "Big data clusters", icon: icon("emr") },
  { id: "dms", catalogId: "dms", label: "DMS", fullName: "AWS Database Migration Service", description: "Replication instances & endpoints", icon: icon("dms") },
  { id: "redshift", catalogId: "redshift", label: "Redshift", fullName: "Amazon Redshift", description: "Data warehouse clusters", icon: icon("redshift") },
  { id: "docdb", catalogId: "docdb", label: "DocumentDB", fullName: "Amazon DocumentDB", description: "MongoDB-compatible clusters", icon: icon("docdb") },
  { id: "neptune", catalogId: "neptune", label: "Neptune", fullName: "Amazon Neptune", description: "Graph database clusters", icon: icon("neptune") },
  { id: "memorydb", catalogId: "memorydb", label: "MemoryDB", fullName: "Amazon MemoryDB", description: "Durable Redis clusters", icon: icon("memorydb") },
  { id: "keyspaces", catalogId: "keyspaces", label: "Keyspaces", fullName: "Amazon Keyspaces", description: "Cassandra keyspaces", icon: icon("keyspaces") },
  { id: "sagemaker", catalogId: "sagemaker", label: "SageMaker", fullName: "Amazon SageMaker", description: "ML notebook instances", icon: icon("sagemaker") },
  { id: "bedrock", catalogId: "bedrock", label: "Bedrock", fullName: "Amazon Bedrock", description: "Foundation models catalog", icon: icon("bedrock") },
  { id: "rekognition", catalogId: "rekognition", label: "Rekognition", fullName: "Amazon Rekognition", description: "Vision collections", icon: icon("rekognition") },
  { id: "polly", catalogId: "polly", label: "Polly", fullName: "Amazon Polly", description: "Text-to-speech voices", icon: icon("polly") },
  { id: "wafv2", catalogId: "wafv2", label: "WAF v2", fullName: "AWS WAF v2", description: "Regional Web ACLs", icon: icon("wafv2") },
  { id: "guardduty", catalogId: "guardduty", label: "GuardDuty", fullName: "Amazon GuardDuty", description: "Threat detection detectors", icon: icon("guardduty") },
  { id: "budgets", catalogId: "budgets", label: "Budgets", fullName: "AWS Budgets", description: "Cost & usage budgets", icon: icon("budgets") },
  { id: "ce", catalogId: "ce", label: "Cost Explorer", fullName: "AWS Cost Explorer", description: "Cost analytics (501 note)", icon: icon("ce") },
  { id: "route53resolver", catalogId: "route53resolver", label: "Route 53 Resolver", fullName: "Route 53 Resolver", description: "VPC DNS resolver endpoints", icon: icon("route53resolver") },
  { id: "servicediscovery", catalogId: "servicediscovery", label: "Cloud Map", fullName: "AWS Cloud Map", description: "Service discovery namespaces", icon: icon("servicediscovery") },
  { id: "pipes", catalogId: "pipes", label: "EventBridge Pipes", fullName: "EventBridge Pipes", description: "Point-to-point integrations", icon: icon("pipes") },
  { id: "schemas", catalogId: "schemas", label: "Schema Registry", fullName: "EventBridge Schema Registry", description: "Event schemas & registries", icon: icon("schemas") },
  { id: "appconfig", catalogId: "appconfig", label: "AppConfig", fullName: "AWS AppConfig", description: "Feature flags & config", icon: icon("appconfig") },
  { id: "lightsail", catalogId: "lightsail", label: "Lightsail", fullName: "Amazon Lightsail", description: "Simple virtual servers", icon: icon("lightsail") },
  { id: "transfer", catalogId: "transfer", label: "Transfer Family", fullName: "AWS Transfer Family", description: "Managed SFTP/FTPS servers", icon: icon("transfer") },
  { id: "iot", catalogId: "iot", label: "IoT Core", fullName: "AWS IoT Core", description: "Connected devices (things)", icon: icon("iot") },
  { id: "ecr-public", catalogId: "ecr-public", label: "ECR Public", fullName: "Amazon ECR Public", description: "Public container repos", icon: icon("ecr-public") },
  { id: "cloudhsmv2", catalogId: "cloudhsmv2", label: "CloudHSM", fullName: "AWS CloudHSM", description: "HSM clusters", icon: icon("cloudhsmv2") },
  { id: "ds", catalogId: "ds", label: "Directory Service", fullName: "AWS Directory Service", description: "Managed AD/LDAP", icon: icon("ds") },
  { id: "sesv2", catalogId: "sesv2", label: "SES v2", fullName: "Amazon SES v2", description: "Next-gen email identities", icon: icon("sesv2") },
  { id: "fis", catalogId: "fis", label: "FIS", fullName: "AWS Fault Injection Service", description: "Chaos experiment templates", icon: icon("fis") },
  { id: "s3control", catalogId: "s3control", label: "S3 Control", fullName: "Amazon S3 Control", description: "Account access points", icon: icon("s3control") },
  { id: "timestream-write", catalogId: "timestream-write", label: "Timestream", fullName: "Amazon Timestream", description: "Time-series databases", icon: icon("timestream-write") },
  { id: "network-firewall", catalogId: "network-firewall", label: "Network Firewall", fullName: "AWS Network Firewall", description: "VPC firewalls", icon: icon("network-firewall") },
  { id: "amplify", catalogId: "amplify", label: "Amplify", fullName: "AWS Amplify", description: "Full-stack web apps", icon: icon("amplify") },
  { id: "amplifybackend", catalogId: "amplifybackend", label: "Amplify Backend", fullName: "AWS Amplify Backend", description: "Amplify backend buckets", icon: icon("amplifybackend") },
  { id: "ram", catalogId: "ram", label: "RAM", fullName: "AWS Resource Access Manager", description: "Cross-account resource shares", icon: icon("ram") },
];

export const CORE_SERVICES = SERVICES.filter((s) => s.core);

export function serviceById(id: string | undefined): ServiceDef | undefined {
  return SERVICES.find((s) => s.id === id);
}

/** Curated page for a catalog id, if one exists (e.g. "events" -> EventBridge page). */
export function curatedForCatalogId(catalogId: string): ServiceDef | undefined {
  return SERVICES.find((s) => s.catalogId === catalogId);
}
