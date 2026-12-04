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
