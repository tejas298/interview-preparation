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

# What is a microservice and how is it different from SOA?
@ theory | Beginner | Small, independently deployable services owning their own data, versus SOA's shared enterprise service bus and centralized governance. | Fundamentals

## Definition

A **microservice** is a small, independently deployable service that owns its own data and business capability, communicating with others over the network (REST, gRPC, messaging).

## vs SOA

| | SOA | Microservices |
|---|---|---|
| Integration | Centralized **ESB** (Enterprise Service Bus) | Smart endpoints, dumb pipes — logic in services, not the network |
| Data | Often a **shared database** | **Database per service** |
| Governance | Centralized, heavyweight | Decentralized — teams choose their own stack |
| Size | Larger, often "department-sized" | Smaller, single-capability |
| Deployment | Coupled, frequently monolithic releases | Independent deployment per service |

## Why it matters

Microservices trade the ESB's central coordination for **team autonomy** and independent deployability, at the cost of needing to solve service discovery, distributed transactions and observability yourselves instead of the bus solving them for you.

# Strangler Fig pattern for migrating a monolith?
@ theory | Advanced | Incrementally replacing a monolith by routing traffic for new/migrated features to microservices while the old system still serves the rest. | Fundamentals

## The idea

Named after the strangler fig vine that grows around a tree and gradually replaces it. Instead of a risky big-bang rewrite, you put a **routing layer** (API gateway/proxy) in front of the monolith and move one capability at a time to a new service, routing just that traffic away.

```text
Client -> [Router/Gateway] -> Monolith (shrinking)
                           -> New Order Service (grows)
                           -> New Payment Service (grows)
```

## Steps

1. Identify a bounded, low-risk capability (e.g. "search") to extract first.
2. Build it as a new microservice, with its own data store, backed by replicated/synced data if needed.
3. Route that capability's traffic to the new service via the gateway; the monolith stops handling it.
4. Repeat for the next capability until the monolith is "strangled" down to nothing (or a small remaining core).

## Why it's preferred over a rewrite

- Delivers value incrementally — each extracted service ships independently.
- Keeps the system **running and releasable** throughout the migration.
- Limits blast radius: a problem in the new service doesn't take down everything, and you can roll the gateway rule back.

# Decomposition strategies — by business capability vs by subdomain?
@ theory | Advanced | Two complementary ways to decide service boundaries: organizational capabilities and Domain-Driven Design subdomains, with an example. | Fundamentals

## By business capability

Decompose around **what the business does** (Order Management, Inventory, Payments, Shipping) — each maps to a relatively stable organizational function, regardless of how the technical implementation changes.

## By subdomain (Domain-Driven Design)

Decompose around **DDD bounded contexts**: core domain (your competitive advantage — gets the most investment), supporting subdomains (necessary but not differentiating), and generic subdomains (solved problems — buy, don't build, e.g. authentication).

```text
E-commerce example:
  Core:       Pricing & Promotions (the business's differentiator)
  Supporting: Order Management, Inventory
  Generic:    Authentication, Notifications (could use a third-party service)
```

## Why both matter

Business-capability decomposition gives a **map of services**; DDD's bounded contexts give the **precise boundaries and shared language** within each. In practice teams use both: capabilities as the first cut, then DDD event-storming workshops to refine where exactly one service ends and another begins — avoiding both "nano-services" (too fine-grained, too much network chatter) and services that still span multiple unrelated concerns.

# Service discovery: client-side vs server-side?
@ theory | Intermediate | Where the load-balancing decision happens — in the calling client, or behind a router — with examples of each (Eureka + Ribbon vs a cloud load balancer). | Fundamentals

## Why discovery is needed

In a dynamic environment (auto-scaling, containers, rolling deployments) a service's IP addresses change constantly — hardcoding them doesn't work. **Service discovery** lets a caller find healthy instances of a service by name.

## Client-side discovery

```text
Client -> queries Service Registry (Eureka) for "order-service" instances
       -> picks one itself (client-side load balancing, e.g. Spring Cloud LoadBalancer)
       -> calls it directly
```
The calling service contains the discovery/load-balancing logic.

## Server-side discovery

```text
Client -> Load Balancer / API Gateway (knows the registry)
       -> routes to a healthy "order-service" instance
```
The client just calls a fixed endpoint (the load balancer); it has no knowledge of discovery at all — common with cloud load balancers (AWS ALB) or Kubernetes Services.

## Comparison

| | Client-side | Server-side |
|---|---|---|
| Extra network hop | No | Yes (through the LB) |
| Client complexity | Higher (needs a discovery client library) | Lower |
| Works across languages easily | Needs a client library per language | Yes — any HTTP client works |
| Typical example | Netflix Eureka + Ribbon/Spring Cloud LoadBalancer | Kubernetes Service, AWS ALB, NGINX |

Kubernetes-based architectures lean server-side (the platform handles it); Netflix-style Spring Cloud stacks historically used client-side.

# Eureka vs Consul vs Kubernetes service discovery?
@ theory | Intermediate | Three concrete implementations of a service registry, their health-checking mechanisms, and when each fits. | Fundamentals

## Comparison

| | Netflix Eureka | HashiCorp Consul | Kubernetes (built-in) |
|---|---|---|---|
| Model | Client-side registry, AP (availability-favoring) | Registry + health checks + KV store + service mesh features, strongly consistent (Raft) | DNS-based `Service` objects, server-side |
| Health checking | Heartbeats from instances | Active checks (HTTP/TCP/script) | Kubelet liveness/readiness probes |
| Extra features | Minimal — just a registry | KV store, multi-datacenter, Connect (service mesh) | Native to the platform, integrates with Ingress |
| Typical stack | Spring Cloud Netflix (older) | Polyglot, HashiCorp ecosystem (Vault, Nomad) | Any Kubernetes workload |

## Spring Boot + Eureka example

```java
@EnableEurekaClient
@SpringBootApplication
public class OrderServiceApplication { }
```
```yaml
eureka:
  client:
    service-url:
      defaultZone: http://localhost:8761/eureka/
```

## Guidance

On **Kubernetes**, use its built-in `Service`/DNS discovery — adding Eureka on top is usually redundant. **Consul** suits polyglot, multi-datacenter or VM-based (non-Kubernetes) deployments wanting richer health checks and a service mesh. **Eureka** is mostly seen in legacy Spring Cloud Netflix stacks now in maintenance mode.

# API Gateway responsibilities?
@ theory | Intermediate | The cross-cutting concerns centralized at the edge: routing, auth, rate limiting, aggregation and protocol translation. | Fundamentals

## Core responsibilities

| Responsibility | Why centralize it |
|---|---|
| **Routing** | Map external paths to internal services, hiding internal topology |
| **Authentication/Authorization** | Validate tokens once, at the edge, instead of in every service |
| **Rate limiting** | Protect backend services from abuse/overload |
| **Request aggregation** | Combine calls to several services into one client-facing response |
| **Protocol translation** | e.g. expose REST externally while internal services use gRPC |
| **SSL termination** | Handle TLS once at the edge |
| **Logging/metrics** | A single choke point to observe all external traffic |
| **Response caching** | Cache GET responses close to the client |

## Spring Cloud Gateway example

```java
@Bean
public RouteLocator routes(RouteLocatorBuilder builder) {
    return builder.routes()
        .route("orders", r -> r.path("/api/orders/**")
            .filters(f -> f.stripPrefix(1).requestRateLimiter(c -> c.setRateLimiter(redisRateLimiter())))
            .uri("lb://order-service"))
        .build();
}
```

## Pitfall

Don't let the gateway become a **bottleneck or a single point of failure** — run multiple stateless instances behind a load balancer, and don't put business logic in it; it should route and apply cross-cutting policy, not implement domain rules.

# Backend for Frontend (BFF) pattern?
@ theory | Advanced | A dedicated API gateway per client type (web, mobile), shaped around each client's needs instead of one generic gateway. | Fundamentals

## The problem

A single, generic API gateway trying to serve web, mobile and third-party clients ends up either over-fetching for some (wasting mobile bandwidth) or under-fetching for others (forcing extra round trips).

## The pattern

Create a **separate gateway per client type**, each tailored to that client's exact needs:

```text
Web app      -> Web BFF  -> aggregates: user, orders, recommendations (rich payload, few calls)
Mobile app   -> Mobile BFF -> smaller, flatter payload, fewer fields, optimized for bandwidth/battery
Partner API  -> Partner BFF -> stable, versioned, different auth model
```

```java
@RestController
class MobileOrderBff {
    @GetMapping("/mobile/orders/{id}")
    MobileOrderView get(@PathVariable long id) {
        var order = orderClient.get(id);
        var user = userClient.get(order.userId());
        return new MobileOrderView(order.id(), order.total(), user.name());   // only what mobile needs
    }
}
```

## Trade-offs

More gateways to build and maintain, and some duplication of aggregation logic across them — worth it when client needs genuinely diverge (a rich web dashboard vs a bandwidth-constrained mobile app), not worth it if clients' needs are nearly identical.

# Distributed tracing (Sleuth/Zipkin/OpenTelemetry)?
@ coding | Advanced | Tracking a single request as it flows across many services, with trace IDs, spans, and a Spring Boot + OpenTelemetry example. | Fundamentals

## The problem

A single user request might touch five services. When something is slow or fails, logs scattered across five different machines, with no shared identifier, make root-causing nearly impossible.

## The solution: trace propagation

Every request gets a **trace ID** (constant for the whole request) and each service call gets its own **span ID** (child of the caller's span), propagated via HTTP headers (`traceparent` in the W3C standard, or `X-B3-TraceId` for Zipkin/B3).

```text
Trace abc123
 ├─ span: API Gateway (12ms)
 │   └─ span: Order Service (45ms)
 │       └─ span: Payment Service (30ms)
 │       └─ span: Inventory Service (8ms)
```

## Spring Boot with OpenTelemetry (current standard, replacing Sleuth)

```yaml
management:
  tracing:
    sampling:
      probability: 1.0
otel:
  exporter:
    otlp:
      endpoint: http://jaeger:4317
```

```java
@GetMapping("/orders/{id}")
Order get(@PathVariable long id) {
    log.info("fetching order {}", id);    // automatically tagged with trace/span id in logs
    return orderService.find(id);
}
```

## Visualizing

Tools like **Jaeger** or **Zipkin** render the trace as a waterfall/flame graph, making it obvious which downstream service added the latency.

# Centralized logging (ELK stack)?
@ theory | Intermediate | Aggregating logs from many service instances into one searchable place with Elasticsearch, Logstash/Fluentd and Kibana, plus structured logging practice. | Fundamentals

## The problem

With dozens of service instances, each writing to its own local log file, `ssh`-ing into each one to `grep` is unworkable and loses logs when a container is destroyed.

## The ELK (or EFK) stack

```text
Service instances -> Filebeat/Fluentd (ship logs) -> Logstash (parse/enrich) -> Elasticsearch (store/index) -> Kibana (search/dashboard)
```

| Component | Role |
|---|---|
| **Elasticsearch** | Stores and indexes logs for fast full-text/structured search |
| **Logstash / Fluentd / Filebeat** | Collects, parses and ships logs from each instance |
| **Kibana** | Dashboard/search UI over Elasticsearch |

## Structured logging (JSON), not plain text

```java
log.info("order processed", kv("orderId", order.id()), kv("amount", order.total()), kv("userId", userId));
// -> {"message":"order processed","orderId":42,"amount":99.50,"userId":7,"traceId":"abc123"}
```

Structured, JSON-formatted logs (with a **correlation/trace ID** on every line) let Kibana filter and aggregate precisely — "show me every log line for trace abc123 across all services" — which free-text log lines can't support reliably.

## Alternatives

Many teams now use managed equivalents (Datadog, Splunk, Grafana Loki) which bundle shipping, storage and dashboards with less operational overhead than self-hosted ELK.

# Correlation ID pattern?
@ coding | Intermediate | Threading one identifier through every service a request touches, generated at the edge and propagated via header, for joining logs and traces. | Fundamentals

## Definition

A **correlation ID** is a unique identifier generated when a request first enters the system (at the gateway or the first service) and passed along to every downstream call, so all logs/traces for that one logical request can be tied together.

## Implementation

```java
// Gateway or a filter at the edge of each service
public class CorrelationIdFilter extends OncePerRequestFilter {
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) {
        String correlationId = Optional.ofNullable(req.getHeader("X-Correlation-Id"))
            .orElse(UUID.randomUUID().toString());
        MDC.put("correlationId", correlationId);           // attaches it to every log line via MDC
        res.setHeader("X-Correlation-Id", correlationId);
        try { chain.doFilter(req, res); } finally { MDC.remove("correlationId"); }
    }
}
```

```java
// Propagate it on every outgoing call
RestTemplate template = ...;
template.getInterceptors().add((request, body, execution) -> {
    request.getHeaders().add("X-Correlation-Id", MDC.get("correlationId"));
    return execution.execute(request, body);
});
```

## Why it matters

Without it, correlating "this slow checkout" across the gateway, order service, payment service and notification service logs is guesswork. With it, one `grep correlationId=abc123` (or a Kibana filter) pulls every related log line across the whole distributed call chain.

# Bulkhead pattern?
@ coding | Advanced | Isolating resource pools per dependency so one slow/failing service can't exhaust threads needed by the rest of the application. | Fundamentals

## The problem it solves

If calls to a slow downstream service (say, a flaky payment provider) share the same thread pool as everything else, enough slow/hanging calls can **exhaust all available threads**, making the whole application unresponsive — even for requests that don't touch payments at all.

## The pattern

Named after a ship's bulkheads: isolated compartments so one breach doesn't sink the whole vessel. Give each dependency its **own, separate resource pool** (thread pool or semaphore).

```java
@Bulkhead(name = "paymentService", type = Bulkhead.Type.THREADPOOL)
public CompletableFuture<PaymentResult> charge(PaymentRequest req) {
    return CompletableFuture.supplyAsync(() -> paymentClient.charge(req));
}
```
```yaml
resilience4j.thread-pool-bulkhead:
  instances:
    paymentService:
      max-thread-pool-size: 10
      core-thread-pool-size: 5
      queue-capacity: 20
```

## Result

If `paymentService` calls back up (slow provider), only its **own** 10-thread pool fills up — other endpoints using their own pools keep serving requests normally. Combine with a **circuit breaker** so, once the bulkhead is saturated or calls keep timing out, further calls fail fast instead of queuing.

# Retry pattern with exponential backoff?
@ coding | Intermediate | Retrying transient failures with increasing delay and jitter, using Resilience4j, and why naive immediate retries make outages worse. | Fundamentals

## Why naive retries are dangerous

Retrying immediately, in a tight loop, when a downstream service is struggling **adds more load to an already-struggling service**, often making an outage worse (a "retry storm").

## Exponential backoff with jitter

```java
@Retry(name = "inventoryService", fallbackMethod = "fallback")
public Stock checkStock(String sku) {
    return inventoryClient.getStock(sku);
}
```
```yaml
resilience4j.retry:
  instances:
    inventoryService:
      max-attempts: 4
      wait-duration: 500ms
      enable-exponential-backoff: true
      exponential-backoff-multiplier: 2      # 500ms, 1s, 2s, 4s between attempts
      retry-exceptions:
        - java.io.IOException
        - org.springframework.web.client.ResourceAccessException
```

Adding **random jitter** to each delay prevents many clients from retrying at exactly the same moment and re-creating a thundering herd.

## What to retry (and what not to)

- **Retry**: transient network errors, timeouts, 503/429 responses.
- **Don't retry**: 400/404/422 (the request itself is wrong — retrying won't help), and non-idempotent operations unless protected by an idempotency key (see the idempotency topic).

Combine retries with a **circuit breaker** — once a service is clearly down, stop retrying altogether and fail fast instead of adding more load while it recovers.

# Timeout pattern?
@ theory | Intermediate | Why every network call needs an explicit timeout, the difference between connect and read timeouts, and the cascading-failure risk of having none. | Fundamentals

## Why it matters

Without an explicit timeout, a call to a slow/hung downstream service can **block a calling thread indefinitely**. Enough of these pile up and exhaust the caller's thread pool — a single slow dependency cascades into an outage of services that don't even depend on it directly.

## Two kinds of timeout

| Timeout | Meaning |
|---|---|
| **Connect timeout** | Max time to establish the TCP connection |
| **Read/response timeout** | Max time to wait for the response after the request is sent |

```java
RestClient client = RestClient.builder()
    .requestFactory(ClientHttpRequestFactorySettings.DEFAULTS
        .withConnectTimeout(Duration.ofSeconds(2))
        .withReadTimeout(Duration.ofSeconds(5)))
    .build();
```

```java
@TimeLimiter(name = "inventoryService")
public CompletableFuture<Stock> checkStock(String sku) {
    return CompletableFuture.supplyAsync(() -> inventoryClient.getStock(sku));
}
```

## Guidance

Set timeouts **shorter than** your own service's SLA budget for that call, and tune them per dependency — a critical payment call might tolerate a longer timeout than a "nice to have" recommendations call that should fail fast and fall back to a default. Always pair timeouts with a sensible **fallback** (cached data, a default, a graceful error) rather than letting the timeout itself surface as a raw error to the end user.

# Idempotent consumers in microservices?
@ coding | Advanced | Handling duplicate message delivery from at-least-once messaging systems by deduplicating on the consumer side. | Fundamentals

## Why consumers must be idempotent

Most messaging systems (Kafka, SQS, RabbitMQ with manual ack) guarantee **at-least-once** delivery — a message can be delivered more than once (after a consumer crash before acknowledging, a network retry, a rebalance). If "process order" isn't idempotent, a duplicate delivery could **charge the customer twice**.

## Implementation: dedupe by a stored message id

```java
@KafkaListener(topics = "orders")
public void handle(OrderEvent event) {
    if (processedEventRepository.existsById(event.getEventId())) {
        log.info("duplicate event {}, skipping", event.getEventId());
        return;                                              // already processed, safe no-op
    }
    orderService.process(event);
    processedEventRepository.save(new ProcessedEvent(event.getEventId()));  // same transaction as the business write
}
```

## Making it atomic

Save the "processed" marker in the **same database transaction** as the business side-effect (both commit, or both roll back) — otherwise a crash between the two leaves you either able to double-process or unable to record that you did.

```sql
BEGIN;
INSERT INTO orders (...) VALUES (...);
INSERT INTO processed_events (event_id) VALUES ('evt-123');
COMMIT;
```

## Other approaches

Natural idempotency through the operation itself (`UPDATE balance = 100` is idempotent; `UPDATE balance = balance - 10` is not), or upserts keyed by a business id (`INSERT ... ON CONFLICT DO NOTHING`).

# Outbox pattern?
@ coding | Advanced | Reliably publishing an event in the same transaction as a database write, avoiding the dual-write problem, with a Debezium-based implementation. | Fundamentals

## The dual-write problem

```java
@Transactional
void placeOrder(Order order) {
    orderRepository.save(order);           // writes to the DB
    kafkaTemplate.send("orders", order);   // sends to Kafka — a SEPARATE system
}
```

If the DB commit succeeds but the Kafka send fails (or the reverse), the database and the event stream **disagree** — there's no way to atomically commit to two different systems.

## The outbox pattern

Write the event to an **outbox table in the same database transaction** as the business change, then a separate process publishes from the outbox to Kafka.

```sql
BEGIN;
INSERT INTO orders (...) VALUES (...);
INSERT INTO outbox (id, aggregate_type, payload, created_at) VALUES (gen_random_uuid(), 'Order', '{...}', now());
COMMIT;                                     -- both succeed or both roll back, atomically
```

## Publishing from the outbox

Either a poller (`SELECT ... WHERE published = false`, publish, mark published) or, more commonly today, **Change Data Capture** via Debezium, which tails the database's write-ahead log and publishes new outbox rows to Kafka automatically, with no polling and near-zero added latency.

## Result

The database write and the "fact that an event happened" are now atomic — Kafka eventually receives the event (at-least-once), and the consumer side handles duplicates with idempotency, as above.

# Change Data Capture (CDC) / Debezium?
@ theory | Advanced | Streaming database row changes as events by reading the transaction log, instead of dual-writing or polling, with a Debezium/Kafka Connect example. | Fundamentals

## What CDC is

**Change Data Capture** captures row-level insert/update/delete events from a database and streams them elsewhere (typically Kafka) — in **near real-time**, by reading the database's own replication/transaction log rather than querying the tables.

## Why log-based CDC (Debezium)

```text
PostgreSQL WAL / MySQL binlog -> Debezium (Kafka Connect source connector) -> Kafka topics -> downstream consumers
```

| Approach | Downside |
|---|---|
| Polling (`SELECT * WHERE updated_at > last_poll`) | Misses deletes, adds query load, polling delay |
| Dual-write (app writes to DB and Kafka) | The dual-write problem — not atomic |
| **Log-based CDC (Debezium)** | Captures every change, including deletes, with minimal load on the source DB, as a side-effect of the DB's own replication mechanism |

```json
// A Debezium change event for an UPDATE
{
  "before": { "id": 42, "status": "PENDING" },
  "after":  { "id": 42, "status": "SHIPPED" },
  "op": "u",
  "source": { "table": "orders", "ts_ms": 1700000000000 }
}
```

## Uses

Implementing the **outbox pattern** without a poller, keeping a search index (Elasticsearch) or cache in sync with the database, feeding a data lake/warehouse, and building audit logs — all without modifying the application's write path at all.

# Choreography vs orchestration in Sagas?
@ theory | Advanced | Decentralized event reactions versus a central coordinator directing a multi-step distributed transaction, with the trade-offs of each. | Fundamentals

## Choreography — each service reacts to events

```text
Order Service: creates order -> publishes OrderCreated
Payment Service: listens for OrderCreated -> charges -> publishes PaymentCompleted (or PaymentFailed)
Inventory Service: listens for PaymentCompleted -> reserves stock -> publishes StockReserved
Order Service: listens for StockReserved -> marks order CONFIRMED
```

No central coordinator — each service knows what event to react to and what to publish next.

## Orchestration — a central coordinator drives the flow

```java
public class OrderSagaOrchestrator {
    public void handle(OrderCreatedEvent e) {
        if (!paymentClient.charge(e.orderId())) { compensateOrder(e.orderId()); return; }
        if (!inventoryClient.reserve(e.orderId())) { compensatePayment(e.orderId()); return; }
        orderClient.confirm(e.orderId());
    }
}
```

A single service explicitly calls each step and handles compensation on failure.

## Comparison

| | Choreography | Orchestration |
|---|---|---|
| Coupling | Services only know event names, loosely coupled | Orchestrator knows about every participant |
| Visibility of the overall flow | Scattered across services — harder to see "the whole saga" | Centralized — one place reads the whole flow |
| Complexity as steps grow | Gets tangled (hard to trace who reacts to what) | Scales better — add a step in one place |
| Single point of failure | None | The orchestrator itself |

## Guidance

Choreography suits **simple, few-step** sagas. Orchestration scales better and is far easier to debug/monitor as the number of steps grows — most production sagas beyond 3-4 steps use orchestration (often with a framework like Camunda or a lightweight custom state machine).

# Two-phase commit vs Saga — why avoid 2PC in microservices?
@ theory | Advanced | The blocking, availability cost of distributed 2PC transactions versus the saga pattern's eventual consistency, and when 2PC still makes sense. | Fundamentals

## Two-Phase Commit (2PC)

A transaction coordinator asks every participant to **prepare** (lock resources, vote yes/no), then, if all voted yes, tells them all to **commit**.

```text
Coordinator -> Prepare -> [Order DB, Payment DB, Inventory DB]
Coordinator <- Yes/Yes/Yes
Coordinator -> Commit -> [Order DB, Payment DB, Inventory DB]
```

## Why it's a poor fit for microservices

- **Blocking**: participants hold locks from "prepare" until the final "commit" — if the coordinator or any participant is slow/down, everyone else's locks stay held, hurting availability.
- **Tight coupling**: all participants must be reachable and support the same XA transaction protocol, which conflicts with microservices' independent deployability and polyglot persistence (not every NoSQL store even supports XA).
- **Doesn't scale** well across network boundaries and many services.

## The Saga alternative

A sequence of **local transactions**, each committing immediately, with **compensating actions** to undo previous steps if a later one fails — trading strict (synchronous, blocking) consistency for **eventual consistency** without holding cross-service locks.

## When 2PC still makes sense

Within a **single database** (or a small, tightly controlled set of resources under one team's control) where strong consistency genuinely outweighs availability concerns — not across independently-owned microservices.

# Service mesh (Istio) — what problems does it solve?
@ theory | Advanced | Offloading cross-cutting networking concerns (mTLS, retries, observability, traffic shaping) from application code into infrastructure, via sidecar proxies. | Fundamentals

## The problem

Every service re-implementing retries, timeouts, circuit breaking, mTLS and tracing in application code (via libraries like Resilience4j) means **duplicated logic across every language/stack**, and upgrading that logic means redeploying every service.

## The service mesh answer

A **service mesh** (Istio, Linkerd) moves these concerns into the **infrastructure layer**, via a lightweight **sidecar proxy** (Envoy, for Istio) deployed alongside every service instance, transparently intercepting all network traffic.

```text
Service A --(local)--> Envoy sidecar A --(network, mTLS)--> Envoy sidecar B --(local)--> Service B
```

## What it provides, without touching application code

| Capability | How |
|---|---|
| **mTLS between services** | Sidecars automatically encrypt/authenticate traffic |
| **Retries, timeouts, circuit breaking** | Configured declaratively, enforced by the sidecar |
| **Traffic shaping** | Canary releases, traffic mirroring, A/B testing via routing rules |
| **Observability** | Uniform metrics/traces for every service, with zero app-code changes |

## Trade-off

Significant added operational complexity (another system to run, understand and debug) and a bit of latency per hop — worth it mainly at a scale where the duplicated-library-logic problem is genuinely painful across many services and teams; small systems rarely need one.

# Sidecar pattern?
@ theory | Intermediate | Deploying a helper process alongside a service instance to handle a cross-cutting concern, the general pattern behind service mesh proxies and log shippers. | Fundamentals

## Definition

A **sidecar** is a separate process/container deployed **alongside** a service instance (same pod in Kubernetes), handling a concern that's useful to isolate from the main application's code.

```text
Pod:
  ┌─────────────┐   ┌──────────────┐
  │   App        │   │  Sidecar      │
  │  container   │ ↔ │  container    │
  └─────────────┘   └──────────────┘
  shares network/lifecycle, deployed and scaled together
```

## Common uses

| Sidecar | Purpose |
|---|---|
| **Envoy proxy** (Istio) | mTLS, retries, routing — the service mesh pattern |
| **Log shipper** (Fluentd) | Tail the app's logs and forward them, without the app knowing about logging infrastructure |
| **Config/secret fetcher** (Vault Agent) | Fetch and refresh secrets, write them to a shared volume the app reads |

## Why it's useful

It lets you add or upgrade cross-cutting infrastructure **without modifying or redeploying the application container** — the sidecar is swapped independently, and the same sidecar image works across services written in different languages, since it operates at the network/filesystem level rather than inside the app's process.

# Config management: Spring Cloud Config / centralized configuration?
@ coding | Intermediate | Externalizing and centralizing configuration across many service instances, with dynamic refresh, instead of baking config into each deployment. | Fundamentals

## The problem

With dozens of service instances across environments (dev/staging/prod), managing configuration via environment variables or baked-in property files per deployment becomes error-prone and hard to audit.

## Spring Cloud Config

```text
Git repo (config-repo) --- Config Server ---> fetched at startup by each service
```

```yaml
# bootstrap.yml in order-service
spring:
  application:
    name: order-service
  config:
    import: "configserver:http://config-server:8888"
```

```properties
# config-repo/order-service.properties
inventory.service.timeout=5000
feature.new-checkout.enabled=false
```

## Dynamic refresh without a restart

```java
@RefreshScope
@RestController
class FeatureController {
    @Value("${feature.new-checkout.enabled}")
    private boolean newCheckoutEnabled;
}
```
A `POST /actuator/refresh` (or a Spring Cloud Bus event broadcast to all instances) re-reads config without redeploying.

## Benefits

Single source of truth (version-controlled in Git, with full history/audit trail), environment-specific overrides, and the ability to change a feature flag or timeout across a fleet of instances **without a redeploy** — essential once you have more than a handful of service instances to manage by hand.

# Blue-green vs canary deployments?
@ theory | Intermediate | Two zero-downtime deployment strategies: switching all traffic at once versus gradually ramping it, with the trade-offs of each. | Fundamentals

## Blue-green deployment

Run **two identical production environments**: "blue" (current, live) and "green" (new version). Deploy to green, test it, then switch **all** traffic to green at once (router/load balancer change). Blue stays as an instant rollback target.

```text
100% traffic -> Blue (v1)         then      100% traffic -> Green (v2)
  0% traffic -> Green (v2, tested)            0% traffic -> Blue (v1, kept for rollback)
```

## Canary deployment

Gradually shift **a small percentage** of traffic to the new version, monitor error rates/latency, and ramp up if healthy — or roll back if not.

```text
95% -> v1, 5% -> v2   (watch metrics)
80% -> v1, 20% -> v2  (still healthy, keep going)
0% -> v1, 100% -> v2  (fully rolled out)
```

## Comparison

| | Blue-green | Canary |
|---|---|---|
| Switch | Instant, all at once | Gradual, percentage-based |
| Infrastructure cost | Two full environments running simultaneously | Can often reuse the same pool, just weighted routing |
| Blast radius if something's wrong | 100% of traffic immediately, until rollback | Limited to the canary percentage |
| Rollback speed | Instant (flip the router back) | Also fast, but some users already saw the bad version |

## Guidance

Canary is generally safer for catching issues that only show up under real production load, since it limits exposure; blue-green is simpler to reason about and gives an instant, clean rollback — many teams combine both (canary first, then blue-green-style full cutover once confident).

# Health checks and readiness/liveness probes?
@ coding | Intermediate | The difference between "is the process alive" and "is it ready for traffic," and how Kubernetes/Spring Boot Actuator implement each. | Fundamentals

## Liveness vs readiness

| | Liveness | Readiness |
|---|---|---|
| Question | "Is this instance **alive**, or should it be restarted?" | "Is this instance **ready to receive traffic** right now?" |
| Failure action | Kubernetes **restarts** the container | Kubernetes **removes it from the load balancer** temporarily, no restart |
| Example failure | Deadlocked process, out-of-memory | Still warming up a cache, a dependency (DB) is temporarily down |

## Spring Boot Actuator

```yaml
management:
  endpoint:
    health:
      probes:
        enabled: true
  health:
    livenessstate.enabled: true
    readinessstate.enabled: true
```
```text
GET /actuator/health/liveness   -> { "status": "UP" }
GET /actuator/health/readiness  -> { "status": "DOWN" }   -- e.g. DB connection pool exhausted
```

## Kubernetes wiring

```yaml
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
```

## Pitfall

Don't make the **liveness** probe check downstream dependencies (DB, another service) — if the database blips, Kubernetes would restart every instance unnecessarily, even though the process itself is fine. Dependency checks belong in **readiness**, not liveness.

# Contract testing (Pact) — why is it needed in microservices?
@ coding | Advanced | Verifying a consumer and provider agree on an API contract without a full integration environment, using consumer-driven contract tests. | Fundamentals

## The problem

Full end-to-end integration tests across many services are **slow, flaky, and require spinning up the whole system**. But without some cross-service testing, a provider can break a consumer's expectations without either team noticing until production.

## Consumer-driven contract testing (Pact)

1. The **consumer** writes a test describing what it expects from the provider (a "pact").

```javascript
// consumer test
test('fetching a user returns name and email', async () => {
  await provider.addInteraction({
    state: 'user 42 exists',
    uponReceiving: 'a request for user 42',
    withRequest: { method: 'GET', path: '/users/42' },
    willRespondWith: { status: 200, body: { id: 42, name: like('Asha'), email: like('a@x.com') } }
  });
  const user = await client.getUser(42);
  expect(user.name).toBeDefined();
});
```

2. This generates a **contract file** (JSON), published to a Pact Broker.
3. The **provider's** CI pipeline replays the contract against its real API and verifies it still satisfies every consumer's expectations — **before** deploying.

## Why it beats full integration tests

Each side can test independently and fast — the consumer never calls a real provider, and the provider verifies against recorded expectations rather than spinning up every consumer. The Pact Broker can also enforce "**can-i-deploy**" checks, blocking a provider deployment that would break a consumer still depending on the old contract.

# Monitoring and observability — the three pillars?
@ theory | Intermediate | Logs, metrics and traces, what each answers, and how they complement each other when diagnosing a production issue. | Fundamentals

## The three pillars

| Pillar | Answers | Example tool |
|---|---|---|
| **Logs** | "What exactly happened, in detail, at this point in time?" | ELK, Loki |
| **Metrics** | "How is the system behaving in aggregate, over time?" (latency, error rate, throughput) | Prometheus, Micrometer, Grafana |
| **Traces** | "What path did this specific request take, and where did time go?" | Jaeger, Zipkin, OpenTelemetry |

## How they combine during an incident

1. A **metric** alert fires: p99 latency on `order-service` spiked.
2. A **trace** for a slow request shows most of the time was spent in a call to `inventory-service`.
3. The **logs** for that specific trace ID on `inventory-service` show a connection pool exhaustion error.

Each pillar alone gives an incomplete picture: metrics tell you *something* is wrong and roughly where; traces narrow down *which hop*; logs give the *specific root cause*.

## Spring Boot setup

```yaml
management:
  endpoints.web.exposure.include: health,metrics,prometheus
  tracing.sampling.probability: 1.0
```
```java
@Timed(value = "order.process.time")            // Micrometer metric
public void processOrder(Order order) { ... }
```

Modern "observability" platforms (Datadog, Grafana stack, New Relic) increasingly correlate all three automatically — clicking a slow trace span jumps directly to the matching logs.

# Domain-Driven Design — bounded context?
@ theory | Advanced | The DDD concept that defines where a model's terms and rules apply, and why it maps naturally to microservice boundaries. | Fundamentals

## Definition

A **bounded context** is an explicit boundary within which a particular domain model — its terms, rules and meanings — is consistent and well-defined. The same word can mean different things in different contexts.

## Example: "Customer" means different things in different contexts

```text
Sales context:    Customer = { leadSource, salesRep, dealStage }
Shipping context: Customer = { shippingAddress, deliveryPreferences }
Billing context:  Customer = { paymentMethod, invoiceHistory, taxId }
```

Trying to build **one** "Customer" model shared across all three teams leads to a bloated class nobody fully understands and constant merge conflicts between teams with different needs.

## Mapping to microservices

Each bounded context typically becomes one (or a small group of) microservice(s), each with its own data model for "Customer" tailored to its own context, synchronized where needed via events rather than a shared database/class.

```text
Sales Service (own Customer model) --(CustomerCreated event)--> Billing Service (own Customer model, subset of fields)
```

## Why it matters for microservices

Bounded contexts give a **principled way to draw service boundaries** based on where a model's meaning genuinely changes — rather than drawing them arbitrarily by database table or team org chart, which tends to produce either overly chatty or overly coupled services.

# Anti-corruption layer?
@ theory | Advanced | A translation layer that protects your service's domain model from a legacy or external system's different, "leaking" model. | Fundamentals

## The problem

Integrating directly with a legacy system (or a messy external API) means its model's quirks, naming and assumptions **leak into your own domain model** — every consumer ends up coupled to the legacy system's shape.

## The pattern

Put a translation layer — the **anti-corruption layer (ACL)** — between your service and the external system, converting its model into your own clean domain model at the boundary.

```java
// Legacy system returns a messy, inconsistent shape
class LegacyCustomerDto { String cust_nm; String addr_ln1, addr_ln2; int stat_cd; }

// ACL translates it into your own clean domain model
@Component
class LegacyCustomerAdapter {
    Customer toDomain(LegacyCustomerDto legacy) {
        return new Customer(
            legacy.cust_nm.trim(),
            new Address(legacy.addr_ln1, legacy.addr_ln2),
            CustomerStatus.fromLegacyCode(legacy.stat_cd)   // translate magic numbers to a proper enum
        );
    }
}
```

## Why it matters

Your service's own domain model stays **clean and consistent**, shaped by your own ubiquitous language, rather than contorted to match a legacy system's accidental quirks. If the legacy system changes or is eventually replaced, only the ACL needs updating — the rest of your codebase, built against your own clean model, is unaffected.

# Microservices testing pyramid?
@ theory | Advanced | How the classic unit/integration/e2e pyramid gets an extra layer — contract tests — for distributed systems, and the right proportion of each. | Fundamentals

## The pyramid, adapted for microservices

```text
         /\
        /e2e\          few — slow, brittle, expensive across many services
       /------\
      /contract\       moderate — Pact tests verify inter-service agreements fast, without a live provider
     /----------\
    /integration \     moderate — test against a real DB/broker (Testcontainers), within one service
   /--------------\
  /   unit tests    \  many — fast, isolated, the bulk of your test suite
 /------------------\
```

## Why contract tests are the microservices-specific addition

A monolith's internal calls are checked by the compiler; cross-service calls are not. Without contract tests, the only way to catch a provider breaking a consumer is a full end-to-end test (slow, and needs every service running) — contract tests close that gap cheaply, verified independently per service in CI.

## Guidance per layer

| Layer | What it tests | Tooling |
|---|---|---|
| Unit | A class's logic in isolation | JUnit, Mockito |
| Integration | A service against a real DB/broker | Testcontainers, `@SpringBootTest` |
| Contract | API agreement between consumer and provider | Pact |
| End-to-end | A full user journey across the real, deployed system | Selenium/Playwright, Cucumber — kept deliberately few |

Keep e2e tests to the **critical few** user journeys (checkout, login) — a large e2e suite across many microservices becomes slow and flaky fast, and failures are hard to localize to a specific service.

# Kubernetes basics for microservices?
@ theory | Intermediate | The core Kubernetes objects a microservices deployment uses: Pod, Deployment, Service, ConfigMap/Secret and Ingress, with a minimal manifest. | Fundamentals

## Core objects

| Object | Role |
|---|---|
| **Pod** | The smallest deployable unit — one or more containers sharing network/storage |
| **Deployment** | Manages a set of identical Pod replicas, handles rolling updates and self-healing |
| **Service** | A stable network endpoint (DNS name + virtual IP) load-balancing across a Deployment's Pods |
| **ConfigMap / Secret** | External configuration and sensitive values, injected into Pods |
| **Ingress** | Routes external HTTP(S) traffic into the cluster, to the right Service, by host/path |

## Minimal manifest for a microservice

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: order-service }
spec:
  replicas: 3
  selector: { matchLabels: { app: order-service } }
  template:
    metadata: { labels: { app: order-service } }
    spec:
      containers:
      - name: order-service
        image: myrepo/order-service:1.4.0
        ports: [{ containerPort: 8080 }]
        livenessProbe: { httpGet: { path: /actuator/health/liveness, port: 8080 } }
        readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }
---
apiVersion: v1
kind: Service
metadata: { name: order-service }
spec:
  selector: { app: order-service }
  ports: [{ port: 80, targetPort: 8080 }]
```

## Why it matters for microservices

Kubernetes natively provides much of what microservices need: service discovery (DNS-based `Service` objects), load balancing, rolling deployments, self-healing (restarting failed Pods), and horizontal scaling — reducing how much of that each team needs to build themselves.

# gRPC vs REST for inter-service communication?
@ theory | Advanced | Binary, strongly-typed RPC versus text-based HTTP APIs: performance, tooling and when each fits for service-to-service calls. | Fundamentals

## Comparison

| | REST (JSON over HTTP) | gRPC (Protocol Buffers over HTTP/2) |
|---|---|---|
| Payload format | Text (JSON) — human-readable, larger | Binary (protobuf) — compact, faster to (de)serialize |
| Protocol | HTTP/1.1 typically | HTTP/2 — multiplexing, header compression |
| Contract | Often informal (OpenAPI as documentation) | **Strict schema** (`.proto` file), code generated for every language |
| Streaming | Awkward (SSE, WebSockets as workarounds) | **Native** bidirectional streaming |
| Browser support | Native | Needs grpc-web + a proxy (not directly callable from browsers) |
| Tooling/debuggability | `curl`, Postman — very approachable | Needs `grpcurl`/specific tooling; less human-eyeball-friendly |

## Example .proto contract

```protobuf
service InventoryService {
  rpc CheckStock (StockRequest) returns (StockResponse);
}
message StockRequest { string sku = 1; }
message StockResponse { int32 quantity = 1; }
```

## Guidance

- **External/public APIs, browser clients**: REST (or GraphQL) — accessibility and tooling win.
- **Internal, high-throughput service-to-service calls**: gRPC — the binary format and HTTP/2 multiplexing meaningfully cut latency and bandwidth at scale, and the strict schema catches contract mismatches at compile time rather than at runtime.

Many architectures mix both: REST/GraphQL at the public edge (via a BFF), gRPC internally between services.
