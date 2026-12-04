# Give an overview of the core AWS services every developer should know
@ theory | Beginner | Compute, storage, database, networking, messaging and security services in one map.

## Regions, AZs and the shared responsibility model

- A **Region** is a geographic area; it contains multiple isolated **Availability Zones (AZs)** (separate data centres). Deploy across ≥ 2 AZs for high availability.
- **Shared responsibility** – AWS secures *the cloud* (hardware, facilities, hypervisor); you secure *what you put in it* (IAM, data, OS patches on EC2, security groups).

## Service map

| Category | Services | One-liner |
|---|---|---|
| Compute | **EC2**, Lambda, ECS/EKS, Fargate, Elastic Beanstalk | VMs, serverless functions, containers |
| Storage | **S3**, EBS, EFS, Glacier | Object, block, file, archive |
| Database | **RDS/Aurora**, DynamoDB, ElastiCache, Redshift | Relational, NoSQL, cache, warehouse |
| Networking | **VPC**, Route 53, CloudFront, ELB, API Gateway | Private network, DNS, CDN, load balancing |
| Messaging | **SQS**, SNS, EventBridge, Kinesis, MSK | Queue, pub/sub, event bus, streams, managed Kafka |
| Security | **IAM**, KMS, Secrets Manager, Cognito, WAF | Identity, keys, secrets, user auth |
| DevOps/Observability | CloudFormation/CDK, CodePipeline, **CloudWatch**, X-Ray | IaC, CI/CD, metrics/logs, tracing |

## Typical web application

Route 53 → CloudFront → Application Load Balancer → EC2/ECS in an Auto Scaling Group (private subnets) → RDS Multi-AZ + ElastiCache, static assets in S3, secrets in Secrets Manager, logs/metrics in CloudWatch.

## Well-Architected pillars

Operational excellence, Security, Reliability, Performance efficiency, Cost optimisation, Sustainability.

> **Interview tip:** Tie each service to a *problem* it solves and a *trade-off* (cost, consistency, operational burden) rather than just listing names.

# Explain VPC, subnets, security groups and NACLs
@ theory | Intermediate | Designing a secure multi-AZ network with public and private subnets.

![AWS VPC with public and private subnets across two availability zones](diagram:aws-vpc)

## VPC building blocks

- **VPC** – your logically isolated virtual network with a CIDR range (e.g. `10.0.0.0/16`).
- **Subnet** – a slice of the VPC CIDR inside **one AZ**.
  - **Public subnet** – its route table has a route `0.0.0.0/0 → Internet Gateway (IGW)`.
  - **Private subnet** – no direct route to the IGW. Outbound internet goes via a **NAT Gateway** placed in a public subnet.
- **Route table** – decides where traffic from a subnet goes.
- **Internet Gateway** – horizontally scaled gateway between the VPC and the internet.
- **NAT Gateway** – lets private instances start outbound connections (patches, APIs) without being reachable from outside.
- **VPC endpoints** – private connectivity to AWS services (S3, DynamoDB) without internet or NAT.
- **Peering / Transit Gateway / VPN / Direct Connect** – connect VPCs and on-premises networks.

## Security groups vs NACLs

| | Security Group | Network ACL |
|---|---|---|
| Level | Instance / ENI | Subnet |
| State | **Stateful** (return traffic auto-allowed) | **Stateless** (allow both directions) |
| Rules | **Allow** only | Allow and **Deny**, ordered by number |
| Default | Deny all inbound, allow all outbound | Default NACL allows all |

Best practice: reference **security groups by SG id** (ALB-SG → App-SG → DB-SG) instead of IP ranges.

## Recommended layout

Public subnets: ALB, NAT Gateway. Private subnets: application servers. Isolated private subnets: databases (no internet route). Spread everything over **two or three AZs**.

# Explain IAM – users, roles, policies and least privilege
@ theory | Intermediate | How AWS decides whether an API call is allowed, and why roles beat access keys.

## Core entities

- **User** – a long-term identity (person/app) with credentials.
- **Group** – a collection of users sharing policies.
- **Role** – an identity **assumed temporarily** (no permanent keys). Used by EC2, Lambda, ECS tasks, cross-account access and federated users.
- **Policy** – JSON document defining permissions.

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:PutObject"],
    "Resource": "arn:aws:s3:::my-app-uploads/*"
  }]
}
```

## Policy types

- **Identity-based** – attached to users/groups/roles.
- **Resource-based** – attached to the resource (S3 bucket policy, SQS queue policy) and may grant cross-account access.
- **Permission boundaries** and **Service Control Policies (SCPs)** – maximum permissions (guardrails) for accounts/orgs.

## Evaluation logic

1. Everything is **denied by default**.
2. An explicit **Allow** grants access.
3. An explicit **Deny always wins**.

## Best practices

- **Least privilege** – grant only the required actions and resources.
- Use **roles** (instance profiles / task roles / IRSA) instead of embedding access keys in code or config.
- Enable **MFA** and avoid using the root account.
- Rotate credentials, use IAM Access Analyzer, and prefer SSO (IAM Identity Center) for humans.

# S3 storage classes, versioning, encryption and pre-signed URLs
@ theory | Intermediate | Choosing storage classes for cost, protecting data, and giving temporary access.

## Basics

S3 is **object storage**: objects (up to 5 TB) in **buckets** addressed by key, 11 nines of durability. Strongly consistent for reads after writes. Not a file system — no partial in-place edits.

## Storage classes

| Class | Use for | Retrieval |
|---|---|---|
| **Standard** | Frequently accessed data | Instant |
| **Intelligent-Tiering** | Unknown/changing access patterns | Instant, automatic tiering |
| **Standard-IA / One Zone-IA** | Infrequent access, rapid retrieval | Instant, per-GB retrieval fee |
| **Glacier Instant Retrieval** | Archive needing millisecond access | Instant |
| **Glacier Flexible Retrieval** | Archives | Minutes to hours |
| **Glacier Deep Archive** | Compliance, 7–10 year retention | ~12 hours |

Automate with **Lifecycle rules** (transition after 30 days, expire after 365).

## Data protection

- **Versioning** – keep every version; recover from accidental deletes/overwrites. Combine with MFA Delete.
- **Encryption** – at rest: SSE-S3 (default), SSE-KMS (audit + key control), SSE-C; in transit: HTTPS.
- **Block Public Access** – enable at account level; use bucket policies/IAM instead of ACLs.
- **Replication** – CRR/SRR for DR and compliance. **Object Lock** for WORM.

## Pre-signed URLs

Give time-limited access to a private object without sharing credentials — ideal for direct browser uploads/downloads, bypassing your server:

```java
S3Presigner presigner = S3Presigner.create();
PresignedGetObjectRequest req = presigner.presignGetObject(r -> r
    .signatureDuration(Duration.ofMinutes(10))
    .getObjectRequest(g -> g.bucket("my-app-uploads").key("reports/q1.pdf")));
String url = req.url().toString();
```

Hosting a static site: S3 + CloudFront (+ OAC to keep the bucket private) + ACM certificate + Route 53.

# EC2 vs Lambda vs ECS/Fargate – how do you choose a compute option?
@ theory | Intermediate | Control vs convenience, scaling behaviour, pricing and typical use cases.

## Options

| | EC2 | ECS / EKS on EC2 | Fargate | Lambda |
|---|---|---|---|---|
| Unit | Virtual machine | Containers on your VMs | Containers, serverless nodes | Function |
| You manage | OS, patching, scaling | Cluster nodes | Only the container | Only the code |
| Scaling | Auto Scaling Group (minutes) | Service + capacity scaling | Per task (tens of seconds) | Per request (ms), to zero |
| Max run time | Unlimited | Unlimited | Unlimited | **15 minutes** |
| Billing | Per second while running | Instances | vCPU/GB per second | Per request + GB-ms |
| Best for | Full control, GPUs, legacy, steady load | Many containers, cost control | Containers without servers | Event-driven, spiky, glue code |

## Lambda essentials

- Triggered by API Gateway, S3, SQS, SNS, EventBridge, DynamoDB streams, schedules.
- **Cold start** – first invocation (or scale-out) initialises the runtime. Java is slower: mitigate with **SnapStart**, smaller deployment packages, provisioned concurrency, or GraalVM native image.
- Stateless; use S3/DynamoDB for state. Limits: 10 GB memory, 15 min, concurrency quotas.
- Permissions come from the function's **execution role**.

## EC2 purchasing options

On-Demand, Reserved/Savings Plans (1–3 yr commitment, up to ~70% cheaper), **Spot** (up to ~90% cheaper, can be interrupted – great for batch jobs), Dedicated Hosts.

## Decision rule of thumb

Short, event-driven, unpredictable → **Lambda**. Long-running services packaged as containers → **ECS/EKS on Fargate**. Special hardware or full OS control → **EC2**.

# Auto Scaling and Elastic Load Balancing – how do they deliver high availability?
@ theory | Intermediate | ALB vs NLB, health checks, scaling policies and Multi-AZ design.

## Elastic Load Balancer types

| Type | Layer | Use for |
|---|---|---|
| **Application LB (ALB)** | 7 (HTTP/HTTPS) | Path/host-based routing, microservices, WebSockets, JWT auth |
| **Network LB (NLB)** | 4 (TCP/UDP) | Extreme performance, static IPs, non-HTTP protocols |
| Gateway LB | 3 | Third-party virtual appliances (firewalls) |

An ALB spreads requests across **targets in multiple AZs** and removes unhealthy ones using **health checks** (e.g. `GET /actuator/health` expecting 200).

## Auto Scaling Group (ASG)

Keeps a fleet between `min` and `max` instances using a **launch template** and replaces failed instances automatically.

| Scaling policy | How |
|---|---|
| **Target tracking** | "Keep average CPU at 50%" — simplest, recommended |
| Step scaling | Add N instances at different alarm thresholds |
| Scheduled | Scale up before known peaks (9am) |
| Predictive | ML-based on history |

## Putting it together for high availability

1. ALB across ≥ 2 AZs in public subnets.
2. ASG spanning private subnets in those AZs.
3. **RDS Multi-AZ** (synchronous standby, automatic failover) + read replicas for read scaling.
4. Stateless app servers: sessions in **ElastiCache/DynamoDB**, uploads in S3.
5. Route 53 health checks / failover for multi-region DR.

Remember **horizontal** scaling (more instances) is preferred over **vertical** (bigger instance) because it removes single points of failure.

# SQS vs SNS vs EventBridge – messaging on AWS
@ theory | Intermediate | Queues, pub/sub topics, event buses, and the SNS → SQS fan-out pattern.

## The three services

| | SQS | SNS | EventBridge |
|---|---|---|---|
| Model | **Queue** (pull) | **Pub/sub topic** (push) | **Event bus** with rules |
| Consumers | One consumer processes each message | All subscribers receive a copy | Many targets, filtered by pattern |
| Persistence | Retained up to 14 days | Not stored (retries to subscribers) | Archive/replay available |
| Best for | Decoupling, buffering, work queues | Fan-out notifications | Routing events from AWS services/SaaS/your apps |

## SQS details

- **Standard** – at-least-once, best-effort ordering, nearly unlimited throughput. **FIFO** – ordered per message group, exactly-once processing (lower throughput).
- **Visibility timeout** – after a consumer receives a message it is hidden; if not deleted before the timeout, it reappears (so consumers must be idempotent).
- **Dead-letter queue (DLQ)** – messages that fail `maxReceiveCount` times are moved aside for investigation.
- **Long polling** (`WaitTimeSeconds=20`) reduces cost and empty responses.

## Fan-out pattern

Publish once to an **SNS topic**; subscribe several **SQS queues** (one per downstream service). Each service processes at its own pace and retries independently.

```
OrderService → SNS "order-events" ─┬─► SQS billing-queue   → Billing Lambda
                                   ├─► SQS shipping-queue  → Shipping service
                                   └─► SQS analytics-queue → Analytics
```

## When to use Kinesis/MSK instead

You need ordered streams, **replay**, multiple consumers reading the same data at scale → Kinesis Data Streams or Amazon MSK (managed Kafka).

# Coding: AWS Lambda handler in Java and S3 upload with the AWS SDK v2
@ coding | Intermediate | An S3-triggered Lambda, plus uploading and downloading objects from a Spring service.

## S3-triggered Lambda handler

```java
import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.S3Event;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;

public class ThumbnailHandler implements RequestHandler<S3Event, String> {

    // Created once per execution environment (outside the handler) → reused on warm invocations
    private static final S3Client S3 = S3Client.create();

    @Override
    public String handleRequest(S3Event event, Context ctx) {
        event.getRecords().forEach(rec -> {
            String bucket = rec.getS3().getBucket().getName();
            String key = rec.getS3().getObject().getUrlDecodedKey();   // keys are URL encoded in events
            ctx.getLogger().log("New object: s3://" + bucket + "/" + key);

            HeadObjectResponse meta = S3.headObject(b -> b.bucket(bucket).key(key));
            ctx.getLogger().log("Size: " + meta.contentLength());
            // …process / generate thumbnail / write to another bucket
        });
        return "OK";
    }
}
```

Give the function an **execution role** with `s3:GetObject` on the source bucket and logging permissions. Avoid writing the result into the **same bucket and prefix** that triggers the function — that creates an infinite loop.

## S3 service in Spring Boot

```java
@Configuration
class AwsConfig {
    @Bean S3Client s3Client(@Value("${aws.region}") String region) {
        return S3Client.builder()
            .region(Region.of(region))
            .credentialsProvider(DefaultCredentialsProvider.create())  // IAM role in AWS, ~/.aws locally
            .build();
    }
}

@Service
@RequiredArgsConstructor
public class FileStorageService {
    private final S3Client s3;
    @Value("${aws.bucket}") private String bucket;

    public String upload(MultipartFile file) throws IOException {
        String key = "uploads/" + UUID.randomUUID() + "-" + file.getOriginalFilename();
        s3.putObject(
            PutObjectRequest.builder()
                .bucket(bucket).key(key)
                .contentType(file.getContentType())
                .serverSideEncryption(ServerSideEncryption.AES256)
                .build(),
            RequestBody.fromInputStream(file.getInputStream(), file.getSize()));
        return key;
    }

    public byte[] download(String key) {
        return s3.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(key).build())
                 .asByteArray();
    }

    public void delete(String key) {
        s3.deleteObject(DeleteObjectRequest.builder().bucket(bucket).key(key).build());
    }
}
```

## Points to mention

- **Never hard-code access keys.** `DefaultCredentialsProvider` uses the task/instance/execution role in AWS and your profile locally.
- Large uploads: use **multipart upload** (`S3TransferManager`) or **pre-signed URLs** so files go straight from the browser to S3.
- Validate content type/size and generate your own keys — never trust the client file name.
- Reuse SDK clients (they're thread safe and expensive to create).
