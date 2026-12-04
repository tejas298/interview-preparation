# What is Apache Kafka and how is its architecture organised?
@ theory | Beginner | Topics, partitions, brokers, producers, consumers and why Kafka is fast.

![Kafka architecture with producers, brokers, partitions and consumers](diagram:kafka-arch)

## What it is

Kafka is a distributed, fault-tolerant **event streaming platform**: a durable, append-only **commit log** that many producers write to and many consumers read from independently. Used for event-driven microservices, log/metric pipelines, stream processing and CDC.

## Core concepts

| Concept | Meaning |
|---|---|
| **Broker** | A Kafka server. A cluster has several for scale and fault tolerance |
| **Topic** | Named stream of records (e.g. `orders`) |
| **Partition** | Ordered, immutable log inside a topic. The unit of **parallelism** and ordering |
| **Offset** | Sequential id of a record within a partition |
| **Producer** | Publishes records (key, value, headers, timestamp) |
| **Consumer / Consumer group** | Reads records; the group shares the work |
| **Replication** | Each partition has a **leader** and follower replicas on other brokers |
| **KRaft** | Built-in Raft-based metadata quorum (replaces ZooKeeper in modern Kafka) |

## Why is Kafka fast?

1. **Sequential disk I/O** – append-only logs are friendly to disks and the OS page cache.
2. **Zero-copy** (`sendfile`) from page cache to the network socket.
3. **Batching and compression** of records.
4. **Partitioning** spreads load across brokers and consumers.

## Ordering guarantee

Order is guaranteed **only within a partition**. Records with the same key go to the same partition (hash of key), so all events for `orderId=42` stay in order.

## Retention

Records aren't deleted on consumption. They're kept by time/size (`retention.ms`) or compacted by key (**log compaction** keeps the latest value per key), which lets consumers replay history.

# Explain partitions, consumer groups and rebalancing
@ theory | Intermediate | How Kafka scales consumption, the one-consumer-per-partition rule and what triggers a rebalance.

![Kafka consumer group partition assignment](diagram:kafka-groups)

## Rules

- Within **one consumer group**, each partition is assigned to **exactly one consumer** — so records of a partition are processed in order.
- A consumer can read several partitions.
- **Different groups are independent** – each gets the full stream and tracks its own offsets (publish/subscribe).
- Consumers > partitions → the extra consumers sit **idle**. So the partition count caps your parallelism; choose it based on target throughput.

## Rebalancing

When a consumer joins/leaves/crashes (missed heartbeat or `max.poll.interval.ms` exceeded) or partitions are added, the group coordinator **redistributes partitions**.

- *Eager* rebalancing stops all consumers briefly ("stop-the-world").
- *Cooperative* rebalancing (`CooperativeStickyAssignor`) moves only the affected partitions.
- Reduce churn with **static membership** (`group.instance.id`) and by keeping `poll()` processing short.

## Choosing the partition count

`partitions ≥ max(target throughput / producer throughput per partition, target throughput / consumer throughput per partition)`. You can **increase** partitions later but not decrease, and increasing changes key→partition mapping (breaking ordering for existing keys).

## Partitioner

Default: with a key → `hash(key) % partitions`; without a key → sticky batching across partitions. A custom `Partitioner` can solve hot-key skew.

# Kafka delivery semantics: at-most-once, at-least-once and exactly-once
@ theory | Advanced | Acknowledgements, retries, idempotent producers, transactions and offset commits.

## Producer side

`acks` controls durability:

| acks | Behaviour | Risk |
|---|---|---|
| `0` | Don't wait | Data loss |
| `1` | Wait for the leader | Loss if leader dies before replication |
| `all` (`-1`) | Wait for all **in-sync replicas (ISR)** | Safest; combine with `min.insync.replicas=2` and replication factor 3 |

Retries can cause **duplicates** (ack lost after a successful write). Enable **idempotence** (`enable.idempotence=true`, default in recent clients): the broker uses a producer id + sequence number to drop duplicates within a partition.

## Consumer side

Delivery semantics depend on **when you commit the offset**:

- **At-most-once** – commit *before* processing → crash = lost message.
- **At-least-once** – commit *after* processing → crash = reprocessed message (duplicates). **The common default.** Make consumers **idempotent**.
- **Exactly-once** – needs the producer **transactional API** plus `isolation.level=read_committed`. It atomically writes output records *and* the consumed offsets. Guaranteed inside Kafka (Kafka Streams: `processing.guarantee=exactly_once_v2`). For external systems (DBs), use idempotent writes or the outbox pattern.

## Replication and ISR

Each partition has a leader and followers. The **ISR** is the set of replicas caught up with the leader. If the leader fails, a new leader is elected **from the ISR**. `unclean.leader.election.enable=false` prevents electing an out-of-sync replica (trading availability for no data loss).

## Production config checklist

```properties
# producer
acks=all
enable.idempotence=true
retries=2147483647
delivery.timeout.ms=120000
# topic / broker
replication.factor=3
min.insync.replicas=2
```

# Coding: Kafka producer and consumer with Spring Boot (spring-kafka)
@ coding | Intermediate | Configuration, KafkaTemplate, @KafkaListener, manual acks, retries and a dead-letter topic.

## application.yml

```yaml
spring:
  kafka:
    bootstrap-servers: localhost:9092
    producer:
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
      acks: all
      properties:
        enable.idempotence: true
    consumer:
      group-id: notification-service
      auto-offset-reset: earliest
      enable-auto-commit: false
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.springframework.kafka.support.serializer.JsonDeserializer
      properties:
        spring.json.trusted.packages: com.example.events
    listener:
      ack-mode: manual
```

## Event and topic

```java
public record OrderCreated(String orderId, String customerId, double amount) {}

@Configuration
public class KafkaTopics {
    @Bean NewTopic orders() {
        return TopicBuilder.name("orders").partitions(6).replicas(3).build();
    }
}
```

## Producer

```java
@Service
@RequiredArgsConstructor
@Slf4j
public class OrderEventPublisher {
    private final KafkaTemplate<String, OrderCreated> kafka;

    public void publish(OrderCreated event) {
        // key = orderId → all events of one order go to the same partition (ordering)
        kafka.send("orders", event.orderId(), event)
             .whenComplete((result, ex) -> {
                 if (ex != null) log.error("Publish failed for {}", event.orderId(), ex);
                 else log.info("Sent to partition {} offset {}",
                         result.getRecordMetadata().partition(), result.getRecordMetadata().offset());
             });
    }
}
```

## Consumer with manual acknowledgement

```java
@Component
@Slf4j
public class OrderListener {

    @KafkaListener(topics = "orders", groupId = "notification-service", concurrency = "3")
    public void onOrder(OrderCreated event, Acknowledgment ack) {
        log.info("Received {}", event);
        notify(event);        // must be idempotent – delivery is at-least-once
        ack.acknowledge();    // commit the offset only after successful processing
    }
}
```

## Retry and dead-letter topic

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);          // sends to "orders.DLT"
    return new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3)); // 3 retries, 1s apart
}
```

Poison messages that keep failing are moved to the **DLT** so a bad record doesn't block the partition. Monitor consumer **lag** (`kafka-consumer-groups.sh --describe`) to detect slow consumers.

# Kafka vs RabbitMQ vs SQS – when would you choose each?
@ theory | Intermediate | Log-based streaming vs traditional brokers vs managed queues.

## Mental models

- **Kafka** – a distributed **log**. Consumers *pull* and track their own offset; messages stay after being read and can be **replayed**.
- **RabbitMQ** – a **smart broker** with exchanges and queues (AMQP). Messages are *pushed* to consumers and **removed once acknowledged**.
- **Amazon SQS** – a fully managed **queue** service (standard: at-least-once, best-effort ordering; FIFO: ordered, exactly-once processing within limits). SNS adds fan-out pub/sub.

## Comparison

| | Kafka | RabbitMQ | SQS |
|---|---|---|---|
| Model | Partitioned commit log | Queues + exchanges | Managed queue |
| Retention | Time/size based, replayable | Until consumed | Up to 14 days, until deleted |
| Throughput | Millions msg/s | Tens of thousands/s | Virtually unlimited (managed) |
| Ordering | Per partition | Per queue | FIFO queues only |
| Routing | Topic + key | Rich (direct, topic, fanout, headers) | Simple |
| Consumers | Many independent groups | Competing consumers | Competing consumers |
| Ops effort | High (or use MSK/Confluent) | Medium | None |

## When to choose

- **Kafka** – event streaming, event sourcing, replay, high throughput, stream processing, data pipelines.
- **RabbitMQ** – task/work queues, complex routing, per-message TTL/priority, low-latency RPC-style messaging.
- **SQS/SNS** – simple decoupling on AWS with zero operations.

## Kafka's weak spots

No per-message acknowledgement or priority, no built-in delayed delivery, partition count limits parallelism, and operating a cluster takes expertise.

# What are topics and partitions?
@ theory | Beginner | The fundamental Kafka data structures: topics as named streams, partitions as ordered, append-only logs that enable parallelism. | Fundamentals

## Topics

A **topic** is a named, durable stream of records — the Kafka equivalent of a table or a queue's name. Producers write to a topic; consumers read from it.

## Partitions

Each topic is split into one or more **partitions**, each an **ordered, append-only log** on disk, identified by an ever-increasing **offset**.

```text
Topic "orders" (3 partitions):
Partition 0: [msg0][msg1][msg2][msg3] ...
Partition 1: [msg0][msg1][msg2] ...
Partition 2: [msg0][msg1][msg2][msg3][msg4] ...
```

## Why partitions matter

- **Parallelism**: different partitions can be read by different consumers simultaneously — partitions are the unit of parallel consumption.
- **Ordering**: Kafka guarantees order **only within a single partition**, not across the whole topic.
- **Scalability**: partitions can be spread across different brokers in the cluster.

## Choosing a partition for a message

```java
producer.send(new ProducerRecord<>("orders", orderId, orderJson));  // key = orderId
```
By default, messages with the same **key** always go to the same partition (via a hash of the key), guaranteeing per-key ordering — e.g. all events for order #42 land in the same partition, in send order.

# Producer acks and durability?
@ coding | Intermediate | The acks setting controls how many replicas must confirm a write before the producer considers it successful — the core durability/latency trade-off. | Fundamentals

## The acks setting

| `acks` | Meaning | Durability | Latency |
|---|---|---|---|
| `0` | Producer doesn't wait for any acknowledgment | **Weakest** — messages can be lost silently | Fastest |
| `1` | Waits for the **leader** partition to write it | Lost if the leader fails before replicating | Fast |
| `all` (`-1`) | Waits for **all in-sync replicas** (ISR) to acknowledge | **Strongest** — survives leader failure | Slowest |

```java
Properties props = new Properties();
props.put(ProducerConfig.ACKS_CONFIG, "all");
props.put(ProducerConfig.RETRIES_CONFIG, 3);
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
```

## Durability also depends on min.insync.replicas

```properties
min.insync.replicas=2    # topic-level setting on the broker
```

With `acks=all` and `min.insync.replicas=2` (replication factor 3), a write succeeds only once **2 of the 3 replicas** have it — tolerating one broker failure without data loss, while still rejecting writes if too few replicas are available (favoring consistency over availability in that edge case).

## Guidance

For financial/critical data: `acks=all` + `min.insync.replicas ≥ 2` + idempotent producer. For high-throughput, loss-tolerant data (metrics, clickstreams): `acks=1` trades some durability for throughput.

# Producer idempotence and exactly-once producer?
@ coding | Advanced | How Kafka deduplicates retried produce requests using producer id and sequence numbers, preventing duplicate writes from network retries. | Fundamentals

## The problem without idempotence

```text
Producer sends message -> broker writes it -> ack lost in the network -> producer retries -> DUPLICATE written
```
A network blip after a successful write, but before the ack reaches the producer, causes the producer to retry — writing the same logical message **twice**.

## Idempotent producer

```java
props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);   // also forces acks=all, retries>0, max.in.flight<=5
```

Kafka assigns each producer a **Producer ID (PID)** and tags every message with a **sequence number per partition**. The broker tracks the last sequence number it wrote for each (PID, partition) pair and **silently discards** a retry carrying a sequence number it already has — the broker, not the producer, deduplicates.

```text
Producer sends seq=5 -> broker writes it, ack lost -> producer retries seq=5 -> broker recognizes duplicate, discards it, re-acks
```

## Scope

Idempotence guarantees **exactly-once per partition, per producer session** — it does not, by itself, give exactly-once across multiple partitions or across a read-process-write pipeline (that needs **transactions**, covered next). It's effectively free to enable and is the recommended default for any producer that cares about not duplicating writes.

# Transactional producer / Kafka transactions?
@ coding | Advanced | Atomically writing to multiple partitions/topics, and the read-process-write pattern that gives exactly-once stream processing. | Fundamentals

## The problem

Idempotence alone only prevents duplicates from **retries on one partition**. A "read from topic A, process, write to topics B and C" pipeline still needs those two writes (and the consumer offset commit) to be **atomic together**.

## Transactional producer

```java
props.put(ProducerConfig.TRANSACTIONAL_ID_CONFIG, "order-processor-1");
KafkaProducer<String, String> producer = new KafkaProducer<>(props);
producer.initTransactions();

try {
    producer.beginTransaction();
    producer.send(new ProducerRecord<>("payments", paymentEvent));
    producer.send(new ProducerRecord<>("notifications", notifyEvent));
    producer.sendOffsetsToTransaction(currentOffsets, consumerGroupId);  // commit input offset atomically too
    producer.commitTransaction();                                        // all-or-nothing
} catch (Exception e) {
    producer.abortTransaction();                                         // rolls back all of the above
}
```

## How consumers see it

```java
props.put(ConsumerConfig.ISOLATION_LEVEL_CONFIG, "read_committed");   // hide uncommitted/aborted writes
```
Consumers set to `read_committed` never see messages from an aborted transaction — they only become visible once the whole transaction commits.

## Result: exactly-once stream processing

Combining a transactional producer with offset commits inside the same transaction gives **exactly-once semantics** for read-process-write pipelines (this is also what Kafka Streams uses internally with `processing.guarantee=exactly_once_v2`).

# Consumer offset management: auto-commit vs manual commit?
@ coding | Intermediate | Trading simplicity for control over when a consumer's progress is recorded, with at-least-once and at-most-once implications. | Fundamentals

## Auto-commit (default, simplest)

```properties
enable.auto.commit=true
auto.commit.interval.ms=5000
```
The consumer commits the latest offset **automatically, periodically**, regardless of whether processing actually finished — if the consumer crashes between the last commit and finishing a batch, those messages are **reprocessed** on restart (at-least-once), but if it crashes right after committing but before fully processing, messages can be **lost** (closer to at-most-once) depending on timing.

## Manual commit — commit only after successful processing

```java
props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);

while (true) {
    ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
    for (ConsumerRecord<String, String> record : records) {
        process(record);                       // do the work FIRST
    }
    consumer.commitSync();                     // commit only after the whole batch succeeded
}
```

## commitSync vs commitAsync

```java
consumer.commitAsync((offsets, exception) -> {    // faster, non-blocking, but no retry on failure
    if (exception != null) log.error("commit failed", exception);
});
```
`commitSync()` blocks until the broker acknowledges (safer, slower); `commitAsync()` doesn't block but won't automatically retry a failed commit — many consumers use `commitAsync` for every batch and a final `commitSync` on shutdown, for the best of both.

## Guidance

Manual commit, **after** successful processing, is the standard approach for at-least-once delivery with control over exactly when "done" is recorded — essential when processing has side effects (like writing to a database) that must happen before the offset moves forward.

# Consumer poll loop, max.poll.records and max.poll.interval.ms?
@ theory | Intermediate | How the poll-based consumer model works, and the two settings that control batch size and the deadline for processing it. | Fundamentals

## The poll loop model

Kafka consumers are **pull-based**: the application repeatedly calls `poll()` to fetch a batch of records, processes them, and calls `poll()` again — there's no push/callback model like some message brokers.

```java
while (running) {
    ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
    for (ConsumerRecord<String, String> record : records) process(record);
    consumer.commitSync();
}
```

## max.poll.records

```properties
max.poll.records=500   # default
```
Caps how many records a single `poll()` call returns — tune it down if each record's processing is slow/expensive, so one batch doesn't take too long.

## max.poll.interval.ms

```properties
max.poll.interval.ms=300000   # 5 minutes, default
```
The **maximum time allowed between two `poll()` calls** before Kafka considers the consumer dead and triggers a **rebalance**, reassigning its partitions to other consumers in the group.

## Why this matters

If processing a batch of `max.poll.records` routinely takes longer than `max.poll.interval.ms`, the consumer gets kicked out of the group mid-processing, triggering unnecessary rebalances (and potential duplicate processing). Fix it by lowering `max.poll.records` (smaller batches, faster to process and re-poll) or raising `max.poll.interval.ms` if the processing genuinely needs that long.

# Partition assignment strategies?
@ theory | Advanced | Range, round-robin, sticky and cooperative-sticky assignors — how consumers in a group divide up a topic's partitions, and why sticky matters for rebalances. | Fundamentals

## Why assignment strategy matters

When several consumers in a group subscribe to a topic, Kafka must decide **which consumer gets which partitions** — and, on rebalance, how much that assignment should change.

## Strategies

| Strategy | How it assigns | Rebalance behavior |
|---|---|---|
| **Range** (default, older) | Partitions assigned per-topic, in contiguous ranges, per consumer | Can be uneven across multiple topics |
| **Round robin** | Distributes partitions evenly across all consumers, across all subscribed topics | More even, but reshuffles a lot on rebalance |
| **Sticky** | Round-robin-like balance, but **minimizes partition movement** between consumers on rebalance | Keeps most assignments stable, reducing disruption |
| **Cooperative sticky** (recommended default since Kafka 2.4+) | Like sticky, but rebalances **incrementally** — only moved partitions pause, not the whole group | Least disruptive; avoids a full "stop-the-world" rebalance |

```properties
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
```

## Why it matters in practice

The older "eager" protocol **revokes all partitions from every consumer** before reassigning, causing a brief pause across the whole group on every rebalance. **Cooperative sticky** only revokes the specific partitions that actually need to move, letting unaffected consumers keep processing — meaningfully reducing rebalance-caused downtime in large consumer groups.

# Rebalancing — what triggers it and how do you minimize impact?
@ theory | Advanced | The events that cause a consumer group to reassign partitions, the "stop-the-world" cost, and practical ways to reduce rebalance frequency and impact. | Fundamentals

## What triggers a rebalance

- A consumer **joins** or **leaves** the group (including crashing, or exceeding `max.poll.interval.ms`).
- The number of **partitions changes** (a topic is repartitioned).
- A consumer's **session times out** (missed heartbeats beyond `session.timeout.ms`).

## Why rebalances hurt

During a rebalance, affected consumers **stop processing** while partitions are reassigned — with the older "eager" protocol, this meant the **whole group** paused, not just the consumer whose partitions moved.

## Minimizing impact

| Technique | Effect |
|---|---|
| **Cooperative sticky assignor** | Only reassigns partitions that actually need to move |
| **Static group membership** (`group.instance.id`) | A restarting consumer rejoins with the same identity, avoiding a rebalance entirely for short restarts |
| **Tune `session.timeout.ms`/`heartbeat.interval.ms`** | Avoid false-positive "dead consumer" detection during brief GC pauses or network blips |
| **Tune `max.poll.interval.ms`/`max.poll.records`** | Avoid rebalances caused by slow processing exceeding the poll deadline |
| **Graceful shutdown** (`consumer.close()`) | Lets the consumer proactively leave the group, triggering one clean rebalance instead of waiting for a timeout |

## Monitoring

Track rebalance frequency and duration (`kafka.consumer:type=consumer-coordinator-metrics`) — frequent rebalances are usually a symptom of consumers crashing, slow processing, or auto-scaling churn, and should be investigated rather than just tolerated.

# Static group membership?
@ coding | Advanced | Giving a consumer a persistent identity across restarts so brief outages don't trigger a rebalance, using group.instance.id. | Fundamentals

## The problem

By default, every consumer that joins a group gets a **new, ephemeral member ID**. A consumer that briefly restarts (a deployment, a pod reschedule) looks, from the group coordinator's perspective, like "member left, then a different member joined" — triggering a rebalance for the whole group, even though it's really the same logical consumer coming right back.

## Static membership

```properties
group.instance.id=order-consumer-1   # unique, stable per consumer instance
session.timeout.ms=45000             # give it time to come back before treating it as truly gone
```

With a `group.instance.id` set, the coordinator recognizes a reconnecting consumer as the **same member**, and simply restores its previous partition assignment — **no rebalance** is triggered, as long as it reconnects within `session.timeout.ms`.

## When it helps most

Rolling deployments and auto-scaling scenarios where consumers restart frequently but briefly — without static membership, every rolling restart of a consumer fleet causes a cascade of rebalances across the whole group; with it, each restart is a non-event as long as it's quick.

## Caveat

If a statically-assigned consumer doesn't come back within `session.timeout.ms`, a rebalance happens anyway — static membership avoids unnecessary rebalances for brief interruptions, not a substitute for actually keeping consumers healthy.

# Kafka Streams — what is it and a basic topology?
@ coding | Advanced | A client library for building stream-processing applications directly on Kafka, with a word-count-style topology (map, filter, groupBy, aggregate). | Streams & Connect

## What it is

**Kafka Streams** is a Java library (not a separate cluster to run) for building stream-processing applications that read from and write to Kafka topics — your application *is* the stream processor, scaling by running more instances of it.

## A basic topology

```java
StreamsBuilder builder = new StreamsBuilder();

KStream<String, String> orders = builder.stream("orders");

KStream<String, String> highValue = orders
    .filter((key, value) -> extractAmount(value) > 1000)
    .mapValues(value -> enrichOrder(value));

highValue.to("high-value-orders");

KTable<String, Long> countByStatus = orders
    .groupBy((key, value) -> extractStatus(value))
    .count();

countByStatus.toStream().to("order-status-counts");

KafkaStreams streams = new KafkaStreams(builder.build(), props);
streams.start();
```

## Key operations

| Operation | What it does |
|---|---|
| `filter`/`mapValues` | Stateless transformations, record by record |
| `groupBy`/`groupByKey` | Repartition/group for aggregation |
| `aggregate`/`count`/`reduce` | Stateful operations, backed by local state stores |
| `join` | Combine two streams/tables |

## Why use it instead of a plain consumer

Kafka Streams handles partitioning, state (via embedded RocksDB state stores backed by changelog topics), fault tolerance, and exactly-once processing for you — you write declarative transformations instead of managing a manual poll loop and your own state.

# KTable vs KStream?
@ theory | Advanced | An unbounded sequence of independent events versus a continuously-updated table representing current state, with the same topic read both ways. | Streams & Connect

## KStream — a stream of independent events

Every record is a **new, independent fact** — `KStream` never overwrites previous records; it's the "event log" view.

```java
KStream<String, String> clicks = builder.stream("clicks");   // every click is a distinct event
```

## KTable — a continuously-updated table

A `KTable` interprets the same kind of data as **updates to a key's current value** — a new record for an existing key **replaces** the previous value, like a row update in a database.

```java
KTable<String, UserProfile> profiles = builder.table("user-profiles");  // latest value per user id
```

## The duality

The underlying Kafka topic is identical in both cases (a partitioned, ordered log) — **KStream and KTable are two different interpretations of the same log**: "every record matters" (stream) vs "only the latest record per key matters" (table), and this is exactly how **log compaction** works too.

```text
Topic "user-profiles": (user1, v1) (user2, v1) (user1, v2) (user1, v3)
As KStream: 4 distinct events
As KTable:  user1 -> v3 (latest), user2 -> v1 (latest)
```

## Why both exist

Streams model **event-driven** logic (every order placed triggers an action); tables model **current-state lookups** (join an incoming event against the latest known user profile) — `KStream.join(KTable, ...)` is a very common pattern combining both.

# Kafka Connect — source and sink connectors?
@ theory | Intermediate | Moving data into and out of Kafka without writing custom producer/consumer code, using the Connect framework's source and sink connector model. | Streams & Connect

## What it solves

Writing custom producer/consumer code for every "get data from database X into Kafka" or "write Kafka data into Elasticsearch" integration is repetitive. **Kafka Connect** is a framework for moving data in and out of Kafka using pre-built, configuration-only **connectors**.

## Source connectors — external system into Kafka

```json
{
  "name": "postgres-source",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "db.internal",
    "database.dbname": "orders",
    "table.include.list": "public.orders",
    "topic.prefix": "cdc"
  }
}
```
This streams every row change from the `orders` table into a Kafka topic (this is also how Debezium/CDC is implemented — it's a Kafka Connect source connector).

## Sink connectors — Kafka into an external system

```json
{
  "name": "elasticsearch-sink",
  "config": {
    "connector.class": "io.confluent.connect.elasticsearch.ElasticsearchSinkConnector",
    "topics": "orders",
    "connection.url": "http://elasticsearch:9200",
    "type.name": "_doc"
  }
}
```
This keeps an Elasticsearch index continuously in sync with a Kafka topic.

## Why it matters

Connect runs as its own cluster, handles **offset tracking, scaling (distribute connectors across workers), retries and fault tolerance** for you — you configure JSON, not write and operate custom integration code, and a large ecosystem of existing connectors (databases, S3, Elasticsearch, Salesforce) covers most common integrations off the shelf.

# Schema Registry and Avro/Protobuf?
@ coding | Advanced | Enforcing and evolving message schemas across producers and consumers with a central registry, instead of untyped JSON. | Streams & Connect

## The problem with plain JSON messages

Nothing stops a producer from silently changing a field's name or type — consumers only discover the break when they fail parsing it in production, often much later.

## Schema Registry

A central service storing **versioned schemas** (Avro, Protobuf or JSON Schema) for each topic, enforcing **compatibility rules** (backward/forward/full) before a new schema version is allowed to be registered.

```json
// Avro schema for an Order
{
  "type": "record", "name": "Order",
  "fields": [
    { "name": "id", "type": "string" },
    { "name": "amount", "type": "double" },
    { "name": "status", "type": "string", "default": "PENDING" }   // new field with a default: backward compatible
  ]
}
```

```java
props.put("value.serializer", KafkaAvroSerializer.class);
props.put("schema.registry.url", "http://schema-registry:8081");
```

## What gets sent on the wire

Only a small **schema ID** is embedded in each message, not the full schema — the actual schema is fetched once from the registry and cached, keeping messages compact (Avro's binary encoding is also much smaller than equivalent JSON).

## Compatibility modes

| Mode | Guarantees |
|---|---|
| `BACKWARD` | New schema can read data written with the **old** schema (safe for consumer upgrades first) |
| `FORWARD` | Old schema can read data written with the **new** schema (safe for producer upgrades first) |
| `FULL` | Both — safest, most restrictive |

Choosing `BACKWARD` (the common default) means you can always add a new optional field with a default, but can't remove a field or change its type without planning a migration.

# Compacted topics (log compaction)?
@ theory | Advanced | Retaining only the latest value per key instead of deleting by age, used for topics that represent current state rather than an event history. | Streams & Connect

## Normal retention vs compaction

Normal topics delete old records by **time or size** (`retention.ms`/`retention.bytes`), regardless of key. A **compacted topic** instead guarantees it keeps **at least the latest value for every key**, removing older values for the same key as compaction runs in the background.

```properties
cleanup.policy=compact
```

```text
Before compaction: (user1, v1) (user2, v1) (user1, v2) (user2, v2) (user1, v3)
After compaction:                           (user2, v2) (user1, v3)
```

## Deleting a key: tombstones

```java
producer.send(new ProducerRecord<>("user-profiles", userId, null));   // null value = tombstone
```
A record with a **null value** is a "tombstone" — compaction eventually removes both the tombstone and any earlier values for that key entirely, fully deleting the key from the topic.

## Use cases

- Backing a **KTable** (current-state lookups) without needing infinite storage for every historical update.
- Kafka's own internal `__consumer_offsets` topic is compacted — only the latest committed offset per (group, partition) matters, not the full history of every commit ever made.
- Implementing a "latest configuration per key" distribution mechanism.

## Caveat

Compaction doesn't happen instantly or continuously — it runs periodically, so a consumer reading right after many updates may briefly see more history than "just the latest" until compaction catches up.

# Retention policies — time vs size based?
@ theory | Intermediate | Configuring how long Kafka keeps messages, the two independent limits that apply together, and the trade-offs of long retention. | Streams & Connect

## Time-based retention

```properties
retention.ms=604800000   # 7 days (default)
```
Messages older than this are eligible for deletion, regardless of whether any consumer has read them.

## Size-based retention

```properties
retention.bytes=10737418240   # 10 GB per partition
```
Caps the total size a partition's log can grow to — whichever limit (time or size) is hit **first** triggers deletion of the oldest segments.

## Why Kafka doesn't delete on consumption

Unlike a traditional queue (where a message is removed once consumed/acknowledged), Kafka **keeps messages for the retention period regardless of consumption**, so multiple independent consumer groups can each read the same topic at their own pace, and a new consumer group can start from the beginning (or replay history).

## Trade-offs of long retention

| | Pros | Cons |
|---|---|---|
| **Longer retention** | New consumers can replay more history; recover from longer outages | More disk, more cost, longer leader-failover log recovery |
| **Shorter retention** | Less storage | Consumers down too long may miss data entirely (offset becomes invalid) |

## Practical defaults

Event-sourcing-style topics (the system of record) often use **infinite retention** or compaction; high-volume transient data (metrics, logs) typically uses a few days; always size retention based on "how long could a consumer realistically be down before we'd accept data loss for it".

# Replication factor and ISR (in-sync replicas)?
@ theory | Advanced | How Kafka replicates partitions across brokers for fault tolerance, the leader/follower model, and what "in-sync" actually means. | Replication & Reliability

## Replication model

Each partition has one **leader** broker (handles all reads/writes) and zero or more **follower** replicas that continuously fetch from the leader to stay up to date.

```properties
replication.factor=3   # topic-level: 1 leader + 2 followers, on 3 different brokers
```

```text
Partition 0:  Leader (Broker 1)  <-- Followers fetch -->  Broker 2 (follower)  Broker 3 (follower)
```

## In-Sync Replicas (ISR)

The **ISR** is the set of replicas (including the leader) that are **caught up** with the leader within `replica.lag.time.max.ms`. A follower that falls too far behind is temporarily dropped from the ISR until it catches up.

```properties
min.insync.replicas=2   # with acks=all, a write needs this many ISR members to ack
```

## Why it matters

If the leader fails, Kafka elects a **new leader only from the current ISR** — guaranteeing no committed data is lost (a replica that wasn't caught up can't become leader and silently "forget" acknowledged writes). With `replication.factor=3` and `min.insync.replicas=2`, the cluster tolerates **one broker failure** without losing acknowledged data, while rejecting writes outright if fewer than 2 ISR members are available (favoring consistency over availability in that rare scenario).

# Leader election and the controller broker?
@ theory | Advanced | How Kafka picks a new partition leader after a failure, and the special role of the cluster controller broker (and KRaft's replacement of ZooKeeper). | Replication & Reliability

## Partition leader election

When a partition's leader broker fails, Kafka must pick a new leader from the remaining **in-sync replicas (ISR)** to keep serving reads/writes for that partition.

```text
Partition 0 leader (Broker 1) crashes
 -> Controller picks a new leader from ISR: {Broker 2, Broker 3}
 -> Broker 2 becomes the new leader for Partition 0
```

## The controller broker

One broker in the cluster acts as the **controller** — responsible for detecting broker failures, electing new partition leaders, and propagating metadata (which broker leads which partition) to the rest of the cluster.

## How the controller itself is chosen: ZooKeeper vs KRaft

| | Old model (ZooKeeper) | Current model (KRaft, Kafka 3.3+ default) |
|---|---|---|
| Metadata storage | External ZooKeeper ensemble | Kafka's own internal **metadata quorum** (Raft consensus) |
| Controller election | ZooKeeper leader election | Raft-based election among controller nodes |
| Operational footprint | Two systems to run and tune | One system — Kafka alone |

**KRaft** removed Kafka's dependency on ZooKeeper entirely, simplifying operations (one less distributed system to run, patch and tune) while using the same Raft consensus protocol internally for the metadata/controller role.

## Why it matters

Fast, correct leader election is what makes Kafka resilient to broker failures without data loss or prolonged unavailability — understanding ISR + controller election together explains *how* Kafka achieves that.

# Dead Letter Queue / Dead Letter Topic pattern in Kafka?
@ coding | Advanced | Routing messages that repeatedly fail processing to a separate topic instead of blocking the partition or silently dropping them. | Replication & Reliability

## The problem

If a consumer keeps failing to process one "poison" message (bad data, a bug triggered only by that payload) and simply retries forever, it **blocks the whole partition** — every message behind it waits indefinitely.

## Dead Letter Topic (DLT)

After a bounded number of retries, publish the failing message (with error context) to a separate **dead-letter topic** instead, and move on to the next message.

```java
@RetryableTopic(
    attempts = "3",
    backoff = @Backoff(delay = 1000, multiplier = 2),
    dltTopicSuffix = "-dlt"
)
@KafkaListener(topics = "orders")
public void process(OrderEvent event) {
    orderService.process(event);        // if this throws 3 times, the message goes to "orders-dlt"
}

@DltHandler
public void handleDlt(OrderEvent event, @Header(KafkaHeaders.EXCEPTION_MESSAGE) String error) {
    log.error("order {} sent to DLT: {}", event.getOrderId(), error);
    alertingService.notify(event, error);
}
```

## What to do with DLT messages

- Alert a human/on-call to investigate.
- Provide a way to **inspect, fix and replay** them back into the original topic once the root cause (a bug, bad upstream data) is fixed.
- Monitor the DLT's size/rate as a key operational metric — a growing DLT usually signals a real bug, not a transient blip.

## Why not just skip and log

Logging and skipping **loses the message permanently**. A DLT preserves it for investigation and potential reprocessing, which matters a lot for data you can't regenerate (a one-time customer action).

# Handling poison pill messages?
@ theory | Advanced | Messages that crash the deserializer or processing logic every time, and the strategies to stop them from blocking a partition indefinitely. | Replication & Reliability

## What a poison pill is

A message that **consistently fails** to be processed — not due to a transient issue (which a retry would fix) but a permanent one: malformed data that can't be deserialized, or a value that triggers a bug in the processing logic every single time.

## The danger

Without special handling, a consumer that retries forever on the same message **can never move past it**, blocking that entire partition indefinitely, even though every other message behind it is perfectly fine.

## Handling a deserialization failure

```java
props.put(ErrorHandlingDeserializer.class.getName(), StringDeserializer.class);
props.put("spring.deserializer.value.function", ErrorHandlingDeserializer.class);
// or, with Spring Kafka's container error handler:
```
```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);
    return new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3));   // retry 3x, then DLT
}
```

## Handling a processing-logic failure

Combine a **bounded retry count** with a **dead letter topic** (see the DLT pattern above) — after N failed attempts, route the poison message out of the main flow instead of blocking it forever, and alert so a human can investigate and potentially fix/replay it.

## Prevention

Validate messages as early as possible (ideally at the producer, via Schema Registry) so malformed data never enters the topic in the first place — the cheapest fix for a poison pill is never producing one.

# Message ordering guarantees in Kafka?
@ theory | Intermediate | Why ordering is guaranteed only within a single partition, how to design keys for the ordering you need, and the trade-off with parallelism. | Replication & Reliability

## The guarantee

Kafka guarantees **ordering only within a single partition** — messages within one partition are delivered to a consumer in exactly the order they were written. There is **no ordering guarantee across different partitions** of the same topic.

```text
Partition 0: A1, A2, A3   (always read in this order)
Partition 1: B1, B2       (always read in this order)
             No guarantee about A2 vs B1's relative order
```

## Designing for the ordering you need

```java
producer.send(new ProducerRecord<>("orders", orderId, event));   // same key -> same partition -> ordered
```
All messages with the **same key** (e.g. order ID) hash to the **same partition**, guaranteeing they're processed in send order relative to each other — this is how you get "ordering per entity" without needing global ordering.

## The trade-off

| More partitions | Fewer partitions |
|---|---|
| More parallelism (more consumers can work simultaneously) | Less parallelism |
| Ordering guaranteed only within each (smaller) partition | Ordering guaranteed across a (larger) share of the data |
| A single topic with 1 partition | **Global ordering**, but zero parallelism — rarely acceptable at scale |

## Practical guidance

Choose a partition key that groups together **exactly the records that must stay ordered relative to each other** (e.g. all events for one order, one user, one aggregate) — this gets you both correctness (per-entity ordering) and scalability (parallelism across entities), rather than forcing a false choice between the two.

# Kafka vs traditional message queue (point-to-point vs pub-sub)?
@ theory | Intermediate | Log-based, replayable multi-consumer streaming versus a queue's message-removed-on-consumption model, and when each fits. | Replication & Reliability

## Traditional message queue (RabbitMQ, ActiveMQ, SQS)

A message is delivered to **one consumer** and then **removed** from the queue (point-to-point) — or, with pub-sub/fanout exchanges, copied to each subscriber's own queue. Once consumed and acknowledged, it's gone.

## Kafka's log model

Messages **stay in the topic** for the retention period regardless of consumption. Multiple, independent **consumer groups** can each read the same topic at their own pace, and a consumer can **rewind and replay** history by resetting its offset.

```text
Topic "orders" (retained 7 days):
  Consumer Group "billing"   -> reads at its own pace, tracks its own offset
  Consumer Group "analytics" -> reads the SAME messages independently, its own offset
  Consumer Group "shipping"  -> can rewind to re-read last week's messages if needed
```

## Comparison

| | Traditional MQ | Kafka |
|---|---|---|
| Message lifecycle | Removed once consumed | Retained for the configured period, regardless of reads |
| Replay | Generally not possible | Natural — reset the consumer offset |
| Ordering | Per-queue (often total order) | Per-partition only |
| Throughput at scale | Good | Excellent — built for very high throughput |
| Complex routing (exchanges, topic patterns) | Rich (especially RabbitMQ) | Simpler — topics and partitions only |

## Guidance

Kafka excels at **high-throughput event streaming** where multiple consumers need the same data independently and replay matters (event sourcing, analytics pipelines, log aggregation). A traditional queue can be simpler for **task distribution** (one worker should handle each job exactly once) and offers richer routing semantics out of the box.

# Consumer lag — what it means and how to monitor it?
@ theory | Intermediate | The gap between produced and consumed offsets as the key health metric for a consumer, how to measure it, and what a growing lag signals. | Replication & Reliability

## Definition

**Consumer lag** is the difference between the **latest offset produced** to a partition and the **offset the consumer has committed** — it tells you how far behind a consumer is from "real-time".

```text
Partition offset: producer has written up to 10,000
Consumer committed offset: 9,850
Lag = 150 messages behind
```

## Measuring it

```bash
kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group order-processor
# GROUP            TOPIC   PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
# order-processor  orders  0          9850            10000           150
```
Or programmatically via `KafkaAdminClient`, or exposed as a metric scraped by Prometheus/Grafana (via tools like Burrow or the JMX exporter) for dashboards and alerting.

## What growing lag signals

| Pattern | Likely cause |
|---|---|
| Lag steadily increasing | Consumer can't keep up — too slow, or too few consumer instances for the partition count |
| Lag spikes then recovers | Transient slowdown (a GC pause, a downstream dependency blip) |
| Lag stuck at a fixed, high number | Consumer stopped entirely (crashed, deadlocked) while producers keep writing |

## Responding to lag

Scale out consumers (up to the partition count — more consumers than partitions sit idle), profile/optimize slow processing logic, or increase `max.poll.records` and batch processing to reduce per-record overhead. Lag is one of the **most important SLO/alerting metrics** for any Kafka-based system — it's the earliest signal that a consumer can't keep pace with incoming data.

# Kafka security (SASL, SSL, ACLs)?
@ theory | Advanced | Encrypting traffic, authenticating clients and authorizing per-topic access in a production Kafka cluster. | Replication & Reliability

## Three layers

| Layer | Concern | Mechanism |
|---|---|---|
| **Encryption** | Protect data in transit | **SSL/TLS** between clients and brokers, and between brokers |
| **Authentication** | Verify who a client is | **SASL** (SASL/PLAIN, SASL/SCRAM, or Kerberos/GSSAPI, or mTLS client certs) |
| **Authorization** | Control what an authenticated client can do | **ACLs** — per-principal, per-resource (topic, consumer group) permissions |

## Client configuration (SASL_SSL)

```properties
security.protocol=SASL_SSL
sasl.mechanism=SCRAM-SHA-512
sasl.jaas.config=org.apache.kafka.common.security.scram.ScramLoginModule required username="order-service" password="***";
ssl.truststore.location=/etc/kafka/truststore.jks
```

## ACLs — least privilege per service

```bash
kafka-acls.sh --bootstrap-server localhost:9092 --add \
  --allow-principal User:order-service \
  --operation Write --topic orders

kafka-acls.sh --bootstrap-server localhost:9092 --add \
  --allow-principal User:billing-service \
  --operation Read --topic orders --group billing-group
```

## Why it matters

Without SASL/SSL, Kafka traffic (including payload contents and any embedded secrets) travels **in plaintext** and anyone able to reach the broker port can connect. ACLs ensure a compromised or misconfigured service can only access **the specific topics/groups it actually needs**, not every topic in the cluster — a core part of applying least-privilege to inter-service messaging.

# Multi-datacenter replication (MirrorMaker)?
@ theory | Advanced | Replicating topics between Kafka clusters across regions/datacenters for disaster recovery and geo-locality, and the trade-offs involved. | Replication & Reliability

## Why replicate across clusters

A single Kafka cluster typically lives in one datacenter/region. For **disaster recovery** (survive a whole region going down) or **geo-locality** (serve consumers closer to their region with lower latency), you replicate topics to a Kafka cluster in another region.

## MirrorMaker 2 (MM2)

```properties
clusters = primary, secondary
primary.bootstrap.servers = kafka-us-east:9092
secondary.bootstrap.servers = kafka-eu-west:9092

primary->secondary.enabled = true
primary->secondary.topics = orders, payments
```

MM2 runs as a Kafka Connect cluster, continuously replicating topics (and, optionally, consumer group offsets) from a source cluster to a destination cluster, prefixing topic names by default (`primary.orders`) to avoid collisions if replicating bidirectionally.

## Active-passive vs active-active

| Topology | Description |
|---|---|
| **Active-passive** | One region handles all traffic; the other is a warm standby, replicated continuously, promoted on disaster |
| **Active-active** | Both regions accept writes; requires careful conflict handling since the same logical data can be written independently in two places |

## Trade-offs

Replication is **asynchronous** — a disaster in the primary region can lose the small window of not-yet-replicated data (replication lag). Active-active adds real complexity around conflict resolution and is only worth it when genuine multi-region write availability is a hard requirement, not just "nice to have".

# Kafka Streams state stores and fault tolerance?
@ theory | Advanced | How Kafka Streams maintains local state for stateful operations (aggregations, joins) and recovers it after a failure via changelog topics. | Replication & Reliability

## Why stateful operations need storage

Operations like `count()`, `aggregate()` or a `join` need to remember **running state** between records (a running total, the latest value per key) — this state is kept in a local **state store**, typically backed by embedded **RocksDB**.

```java
KTable<String, Long> countByUser = builder.stream("events")
    .groupBy((key, value) -> extractUserId(value))
    .count(Materialized.as("user-event-counts"));   // named, queryable state store
```

## Fault tolerance: changelog topics

Every state store is automatically backed by a **changelog topic** in Kafka — every update to the local store is also written to this topic, which acts as a replicated, durable backup.

```text
Local RocksDB state store (fast, on-disk, per instance)
      ↓ every update also written to ↓
Changelog topic in Kafka (durable, replicated — the source of truth on recovery)
```

## Recovery after a crash

If an instance crashes and is restarted (possibly on a different machine), Kafka Streams **replays the changelog topic** to rebuild the local state store from scratch before resuming processing — no manual backup/restore needed, and the state ends up consistent with exactly what had been processed.

## Why this design

It combines the **speed of local storage** (RocksDB lookups, no network round trip per record) with the **durability of Kafka's replication** (the changelog), without needing an external database for stateful stream processing.

# Exactly-once semantics (EOS) end to end?
@ theory | Advanced | Combining an idempotent/transactional producer, atomic offset commits and a read_committed consumer to achieve true exactly-once processing. | Replication & Reliability

## The three delivery semantics

| Semantics | Guarantee | Cost |
|---|---|---|
| **At-most-once** | Message processed 0 or 1 times — can lose data | Cheapest, riskiest |
| **At-least-once** | Message processed 1 or more times — never lost, can duplicate | Default/common, needs idempotent processing |
| **Exactly-once** | Message processed exactly once, end to end | Most complex to achieve correctly |

## What "exactly once" actually requires

True exactly-once in a **read-process-write** pipeline needs all three pieces together:

1. **Idempotent + transactional producer** — `enable.idempotence=true` plus `transactional.id` set.
2. **Atomic offset commit with the write** — `producer.sendOffsetsToTransaction(offsets, groupId)` inside the same transaction as the output writes.
3. **`read_committed` isolation on downstream consumers** — so partial/aborted transactions are never visible.

```java
producer.beginTransaction();
producer.send(outputRecord);
producer.sendOffsetsToTransaction(consumedOffsets, groupMetadata);   // input offset AND output write, atomically
producer.commitTransaction();
```

## Kafka Streams makes this simple

```properties
processing.guarantee=exactly_once_v2
```
This single setting wires up transactions, idempotence and atomic offset commits automatically for a Kafka Streams application — hand-rolling the same guarantee with the raw producer/consumer APIs (as above) is possible but significantly more error-prone.

## Important caveat

Exactly-once applies to **Kafka-to-Kafka** pipelines. If your pipeline writes to an **external system** (a database, an API call) as a side effect, you're back to needing idempotent consumers/writes on that external system, since Kafka's transactions can't make an external side effect atomic with a Kafka commit.

# Backpressure handling in Kafka consumers?
@ theory | Advanced | What happens when a consumer can't keep up with incoming messages, and the strategies to avoid overload: pausing, batching and scaling. | Replication & Reliability

## The problem

If a consumer processes messages **slower** than they arrive, naively calling `poll()` in a tight loop can pile up unprocessed records in memory, or overwhelm a downstream system the consumer writes to (a database, another API).

## Strategy 1: pause/resume partitions

```java
if (downstreamIsOverloaded()) {
    consumer.pause(consumer.assignment());   // stop fetching more records temporarily
} else {
    consumer.resume(consumer.assignment());
}
```
Explicitly pausing consumption when a downstream dependency signals it's overloaded, and resuming once it recovers, prevents the consumer from piling up work it can't actually process.

## Strategy 2: tune poll batch size

```properties
max.poll.records=100   # smaller batches: less work to process before the next poll/commit cycle
fetch.max.bytes=1048576
```
Smaller, more frequent batches give finer-grained control and faster feedback than one huge batch that takes a long time to work through.

## Strategy 3: scale out consumers

Add more consumer instances (up to the partition count) so the aggregate processing rate increases — the most common and effective fix when a consumer is structurally too slow for the incoming rate, rather than just dealing with a transient spike.

## Strategy 4: buffer and batch writes downstream

Rather than one database write per record, buffer a batch and do bulk writes — often the biggest real-world backpressure fix, since per-record I/O round trips (not Kafka consumption itself) are frequently the actual bottleneck.

# Choosing the number of partitions?
@ theory | Advanced | The trade-offs that determine partition count: parallelism ceiling, per-partition overhead, ordering needs, and the cost of changing it later. | Replication & Reliability

## Why it matters

Partition count sets the **ceiling on consumer parallelism** for a topic (you can't usefully have more active consumers in a group than partitions — extras sit idle) and interacts with ordering, broker resource usage, and operational overhead.

## Factors to weigh

| Factor | Pushes toward |
|---|---|
| **Target throughput** | More partitions → more parallel consumers → higher aggregate throughput |
| **Number of consumer instances you'll realistically run** | Partitions ≥ max expected consumer count, with some headroom for scaling |
| **Per-partition overhead** | Too many partitions per broker increases file handles, memory, and **leader election time** on failover |
| **Ordering requirements** | Fewer partitions = ordering guarantee covers more data; more partitions = ordering only within smaller slices |
| **Future growth** | Increasing partitions later is possible but **changes key-to-partition mapping** for existing data, breaking per-key ordering guarantees for messages produced after the change |

## A rough starting approach

Estimate target throughput ÷ per-partition throughput (a reasonable rule of thumb is a few MB/s to tens of MB/s per partition, depending on hardware) to get a baseline partition count, then round up somewhat for headroom — but avoid wildly over-provisioning "just in case", since very high partition counts across many topics add real cluster overhead (especially during controller failover, when metadata for every partition must be reloaded).

## Practical guidance

Most teams start with a modest number (6-12) per topic for moderate workloads and increase only when a measured bottleneck justifies it — partition count is easier to reason about when motivated by actual throughput/parallelism needs rather than guessed upfront.

# Testing Kafka producers and consumers?
@ coding | Intermediate | Unit testing with MockProducer, and realistic integration testing with an embedded or containerized Kafka broker. | Replication & Reliability

## Unit testing a producer with MockProducer

```java
MockProducer<String, String> mockProducer = new MockProducer<>(true, new StringSerializer(), new StringSerializer());
OrderPublisher publisher = new OrderPublisher(mockProducer);

publisher.publish(new Order(42, "SHIPPED"));

List<ProducerRecord<String, String>> sent = mockProducer.history();
assertEquals(1, sent.size());
assertEquals("orders", sent.get(0).topic());
```

## Integration testing with an embedded broker (Spring Kafka Test)

```java
@SpringBootTest
@EmbeddedKafka(partitions = 1, topics = { "orders" })
class OrderConsumerIntegrationTest {

    @Autowired KafkaTemplate<String, String> kafkaTemplate;
    @Autowired OrderRepository repository;

    @Test
    void consumesAndPersistsOrder() {
        kafkaTemplate.send("orders", "42", "{\"id\":42,\"status\":\"SHIPPED\"}");

        await().atMost(Duration.ofSeconds(5))
            .untilAsserted(() -> assertThat(repository.findById(42L)).isPresent());
    }
}
```

## Testcontainers (closer to real Kafka, recommended for CI)

```java
@Container
static KafkaContainer kafka = new KafkaContainer(DockerImageName.parse("confluentinc/cp-kafka:7.5.0"));

@DynamicPropertySource
static void props(DynamicPropertyRegistry registry) {
    registry.add("spring.kafka.bootstrap-servers", kafka::getBootstrapServers);
}
```

## Guidance

`MockProducer` is fast and fine for pure unit tests of producer logic. For consumer logic (deserialization, error handling, actual partition/offset behavior), prefer an **embedded broker** or **Testcontainers** — they exercise real Kafka protocol behavior that a pure mock can't faithfully replicate, at the cost of slightly slower test startup.
