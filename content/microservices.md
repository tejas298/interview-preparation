# Monolith vs microservices – what are the trade-offs and the key building blocks?
@ theory | Beginner | When to split a system, what you gain, what it costs, and the core components.

![Microservices architecture with API gateway, registry and database per service](diagram:microservices)

## Definitions

- **Monolith** – one deployable unit containing all features, usually one database.
- **Microservices** – many small, independently deployable services, each owning a **business capability** and its **own data**, communicating over the network.

## Comparison

| | Monolith | Microservices |
|---|---|---|
| Deployment | All-or-nothing | Independent per service |
| Scaling | Whole app | Scale only the hot service |
| Tech stack | One | Polyglot possible |
| Team autonomy | Low (shared codebase) | High (team per service) |
| Fault isolation | One bug can take down all | Failures contained (with resilience patterns) |
| Complexity | In the code | In the **infrastructure and operations** |
| Data consistency | Easy ACID transactions | Eventual consistency, sagas |
| Debugging | Single stack trace | Distributed tracing needed |

## Building blocks

1. **API Gateway** – single entry point: routing, authentication, rate limiting, aggregation.
2. **Service discovery** – services register themselves (Eureka, Consul, Kubernetes DNS).
3. **Configuration server** – centralised config and secrets.
4. **Inter-service communication** – REST/gRPC (sync) or messaging (async).
5. **Resilience** – timeouts, retries, circuit breakers, bulkheads.
6. **Observability** – centralised logs, metrics, **distributed tracing** (OpenTelemetry, correlation IDs).
7. **Containerisation and orchestration** – Docker + Kubernetes, CI/CD per service.

> **Interview tip:** A strong answer admits microservices are *not* the default. Start with a well-structured **modular monolith** and extract services when team size, scaling needs or deployment independence justify the operational cost.

# What is an API Gateway and how do service discovery and load balancing work?
@ theory | Intermediate | Gateway responsibilities, client-side vs server-side discovery, and Spring Cloud Gateway config.

## API Gateway responsibilities

- **Routing** requests to the right service (`/orders/**` → order-service)
- **Authentication/authorisation** (validate JWT once at the edge)
- **Rate limiting**, request/response transformation, CORS
- **Aggregation** (compose several service calls into one response)
- SSL termination, caching, logging

Examples: Spring Cloud Gateway, Kong, NGINX, AWS API Gateway.

> The gateway can become a bottleneck/single point of failure – run several instances behind a load balancer and keep it free of business logic. For different clients (mobile/web) the **Backend-for-Frontend (BFF)** pattern uses one gateway per client type.

## Service discovery

Instances are dynamic (autoscaling, restarts), so IPs cannot be hard-coded. Each instance **registers** with a **service registry** and sends heartbeats.

| Style | How | Example |
|---|---|---|
| **Client-side** | Client fetches the instance list from the registry and load-balances itself | Eureka + Spring Cloud LoadBalancer |
| **Server-side** | Client calls a router/load balancer that consults the registry | Kubernetes Services, AWS ALB |

## Spring Cloud Gateway route configuration

```yaml
spring:
  cloud:
    gateway:
      routes:
        - id: order-service
          uri: lb://order-service            # 'lb' = resolve through service discovery
          predicates:
            - Path=/api/orders/**
          filters:
            - StripPrefix=1
            - name: RequestRateLimiter
              args:
                redis-rate-limiter.replenishRate: 10
                redis-rate-limiter.burstCapacity: 20
        - id: user-service
          uri: lb://user-service
          predicates:
            - Path=/api/users/**
```

With Kubernetes you often skip Eureka and rely on built-in DNS and Services, using an Ingress or gateway for the edge.

# How do microservices communicate? Synchronous vs asynchronous
@ theory | Intermediate | REST, gRPC, message brokers, and choosing between request/response and events.

## Synchronous (request/response)

Caller waits for the answer.

- **REST/HTTP+JSON** – simple, ubiquitous, human readable.
- **gRPC** – HTTP/2 + Protobuf: compact, fast, strongly typed contracts, streaming.
- Risk: **temporal coupling** – if the callee is slow or down, the caller suffers. Chains of sync calls multiply latency and failure probability. Mitigate with timeouts, retries, circuit breakers.

## Asynchronous (messaging/events)

Caller publishes a message to a broker (Kafka, RabbitMQ, SQS) and moves on.

- **Loose coupling** – producer doesn't know the consumers.
- **Buffering** – absorbs traffic spikes; consumers process at their own pace.
- Higher resilience, but eventual consistency and harder debugging.

## Choosing

| Use sync when… | Use async when… |
|---|---|
| The user needs an immediate answer (read/query) | Work can complete later (emails, notifications, analytics) |
| Simple request–reply | Many consumers react to one event |
| Strong consistency needed | You need to decouple availability |

## Messages vs events

- **Command** ("ProcessPayment") – directed at one handler, expects action.
- **Event** ("PaymentCompleted") – a fact; zero or many subscribers.

## Reliability tips

- Make consumers **idempotent** (at-least-once delivery means duplicates).
- Use the **Transactional Outbox** pattern to atomically save data *and* publish an event (write the event to an outbox table in the same DB transaction, then relay it).
- Version your contracts; use a schema registry.

# Explain the Saga pattern and how to handle distributed transactions
@ theory | Advanced | Why 2PC is avoided, choreography vs orchestration, and compensating transactions.

![Saga pattern with compensating transactions](diagram:saga)

## The problem

With a **database per service**, one business operation (place an order → charge payment → reserve stock) spans several databases. A single ACID transaction is impossible, and **two-phase commit (2PC)** is avoided because it blocks, doesn't scale and ties services together.

## Saga

A saga is a sequence of **local transactions**. Each commits on its own and then triggers the next step. If a step fails, the saga runs **compensating transactions** that semantically undo the previous steps (refund, release stock, cancel order). Data is **eventually consistent**.

## Two styles

| | Choreography | Orchestration |
|---|---|---|
| Control | Decentralised – services react to each other's events | Central **orchestrator** tells each service what to do |
| Pros | Simple, no single point of failure, loosely coupled | Clear workflow, easier to monitor and change, no cyclic dependencies |
| Cons | Hard to see the whole flow, risk of cyclic dependencies | Orchestrator is extra logic (but not business data) |
| Tools | Kafka/RabbitMQ events | Temporal, Camunda, AWS Step Functions, Axon |

Use choreography for 2–4 simple steps and orchestration for complex workflows.

## Design rules

- Every step needs a **compensation** (e.g. `CreateOrder` ↔ `CancelOrder`).
- Steps and compensations must be **idempotent** and retryable.
- Use **semantic locks** / pending states (`ORDER_PENDING`) so users don't see half-finished data.
- Some actions can't be undone (sent email) – order them last or make them "pivot" transactions.

# What is a Circuit Breaker and how do you implement resilience in microservices?
@ coding | Intermediate | CLOSED/OPEN/HALF-OPEN states, plus a working Resilience4j example with fallback, retry and timeout.

![Circuit breaker state machine](diagram:circuit-breaker)

## Why

If service A keeps calling a failing service B, threads pile up waiting, A degrades, and the failure **cascades** through the system. A circuit breaker **fails fast** to protect the caller and give the callee time to recover.

## States

- **CLOSED** – normal. Calls pass through; failures are counted in a sliding window.
- **OPEN** – failure rate exceeded the threshold. Calls fail immediately (or use a fallback) for a *wait duration*.
- **HALF-OPEN** – a few trial calls are allowed. If they succeed → CLOSED, otherwise → OPEN again.

## Resilience4j with Spring Boot

```yaml
resilience4j:
  circuitbreaker:
    instances:
      inventory:
        sliding-window-size: 10
        failure-rate-threshold: 50          # open when ≥ 50% of calls fail
        wait-duration-in-open-state: 10s
        permitted-number-of-calls-in-half-open-state: 3
  retry:
    instances:
      inventory:
        max-attempts: 3
        wait-duration: 500ms
  timelimiter:
    instances:
      inventory:
        timeout-duration: 2s
```

```java
@Service
public class InventoryClient {
    private final RestClient rest = RestClient.create("http://inventory-service");

    @CircuitBreaker(name = "inventory", fallbackMethod = "fallback")
    @Retry(name = "inventory")
    public StockResponse checkStock(String sku) {
        return rest.get().uri("/stock/{sku}", sku).retrieve().body(StockResponse.class);
    }

    // same parameters + the exception; return a safe default / cached value
    private StockResponse fallback(String sku, Throwable ex) {
        return new StockResponse(sku, 0, "UNKNOWN");
    }
}
```

## Other resilience patterns

| Pattern | Purpose |
|---|---|
| **Timeout** | Never wait forever |
| **Retry with exponential backoff + jitter** | Survive transient errors (only for idempotent calls!) |
| **Bulkhead** | Isolate thread pools/connections so one dependency can't exhaust everything |
| **Rate limiter** | Protect services from overload |
| **Fallback** | Degrade gracefully (cached data, default value) |

Order of decorators matters: typically `Retry( CircuitBreaker( RateLimiter( TimeLimiter( Bulkhead( call ) ) ) ) )`.

# Explain CQRS, Event Sourcing and the Database-per-Service pattern
@ theory | Advanced | Separating reads from writes, storing events as the source of truth, and data ownership.

## Database per service

Each service owns its schema; **no other service reads its tables directly**. Others use its API or events. Benefits: loose coupling, independent schema changes, the freedom to choose SQL/NoSQL per need. Cost: no joins across services, so use API composition or CQRS views.

## CQRS – Command Query Responsibility Segregation

Use **different models** for writes (commands) and reads (queries).

- **Command side** – validates and applies business rules, writes to a normalised, consistent store.
- **Query side** – denormalised read models optimised for screens (e.g. Elasticsearch, Redis, a read replica), updated asynchronously from events.

Good for: read-heavy systems, complex reporting, queries spanning multiple services. Trade-off: eventual consistency between sides, more moving parts.

## Event Sourcing

Instead of storing the *current state*, store the **immutable sequence of events** that led to it (`AccountOpened`, `MoneyDeposited`, `MoneyWithdrawn`). Current state = replay events (with **snapshots** to speed up).

| Pros | Cons |
|---|---|
| Complete audit log | Steeper learning curve |
| Rebuild/replay state, build new read models | Event schema evolution is hard |
| Natural fit with CQRS and messaging | Queries need projections |

They are independent patterns but pair well: events from the write side feed the read-side projections.

## API Composition

For a query like "order with customer and product details", an API gateway/BFF calls each service and merges the responses. It's simple but adds latency; use CQRS views when it gets heavy.

# Coding: Call another service with OpenFeign and propagate errors
@ coding | Intermediate | Declarative REST client with Eureka load balancing, timeouts, fallback and error decoding.

## Dependencies and enabling

```java
@SpringBootApplication
@EnableFeignClients
public class OrderServiceApplication {
    public static void main(String[] args) { SpringApplication.run(OrderServiceApplication.class, args); }
}
```

## Declarative client

```java
@FeignClient(name = "inventory-service", fallbackFactory = InventoryFallbackFactory.class)
public interface InventoryClient {

    @GetMapping("/api/stock/{sku}")
    StockResponse getStock(@PathVariable("sku") String sku);

    @PostMapping("/api/stock/reserve")
    ReservationResponse reserve(@RequestBody ReserveRequest request);
}
```

`name` is the **service id** registered in Eureka; Spring Cloud LoadBalancer picks an instance automatically (client-side load balancing).

## Fallback factory (receives the cause)

```java
@Component
public class InventoryFallbackFactory implements FallbackFactory<InventoryClient> {
    @Override
    public InventoryClient create(Throwable cause) {
        return new InventoryClient() {
            @Override public StockResponse getStock(String sku) {
                return new StockResponse(sku, 0, "UNAVAILABLE");
            }
            @Override public ReservationResponse reserve(ReserveRequest r) {
                throw new ServiceUnavailableException("Inventory down: " + cause.getMessage());
            }
        };
    }
}
```

## Timeouts and error mapping

```yaml
spring:
  cloud:
    openfeign:
      client:
        config:
          default:
            connect-timeout: 2000
            read-timeout: 3000
      circuitbreaker:
        enabled: true            # wraps clients with Resilience4j
```

```java
@Component
public class FeignErrorDecoder implements ErrorDecoder {
    @Override
    public Exception decode(String methodKey, Response response) {
        return switch (response.status()) {
            case 404 -> new ResourceNotFoundException("Not found: " + methodKey);
            case 400 -> new BadRequestException("Bad request to " + methodKey);
            default  -> new ServiceUnavailableException("Remote error " + response.status());
        };
    }
}
```

## Using it

```java
@Service
@RequiredArgsConstructor
public class OrderService {
    private final InventoryClient inventory;

    public void place(Order order) {
        if (inventory.getStock(order.sku()).available() < order.qty())
            throw new OutOfStockException(order.sku());
        // …save order, publish event
    }
}
```

> Spring 6 also offers `RestClient` and HTTP interface clients (`@HttpExchange`) as the modern alternative to Feign.
