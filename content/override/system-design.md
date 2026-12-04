# GET vs POST vs PUT vs PATCH?
@ theory | Beginner | What each HTTP method means in a REST API, which are safe and idempotent, and when to choose each, with example requests.

## Quick comparison

| Method | Purpose | Safe | Idempotent | Body | Typical success |
|---|---|---|---|---|---|
| **GET** | Read a resource | Yes | Yes | No | 200 |
| **POST** | Create a resource / trigger an action | No | **No** | Yes | 201 (+ `Location`) |
| **PUT** | **Replace** a resource completely | No | Yes | Yes | 200 / 204 |
| **PATCH** | **Partially** update a resource | No | Not guaranteed | Yes | 200 / 204 |
| **DELETE** | Remove a resource | No | Yes | Usually no | 204 |

*Safe* = does not change server state. *Idempotent* = repeating the call gives the same end state as calling it once.

## Examples

```http
GET    /users/42                 -> read user 42
POST   /users                    -> create user, server picks the id (201 Created, Location: /users/43)
PUT    /users/42                 -> body must contain the FULL user; missing fields are reset
PATCH  /users/42                 -> body {"email":"new@x.com"} changes only the email
DELETE /users/42                 -> 204 No Content
```

## Rules of thumb

- Never change data with GET: crawlers, prefetchers and caches assume it is safe.
- Use POST for non-idempotent operations (create, payment, send email) and pair it with an **idempotency key** when retries are possible.
- GET and PUT/DELETE can be retried safely by clients and proxies; POST cannot.
- GET responses can be cached; POST responses generally are not.

# PUT vs PATCH?
@ theory | Intermediate | Full replacement versus partial update, with side-by-side examples, idempotency nuances and a Spring controller.

## Difference

| | PUT | PATCH |
|---|---|---|
| Semantics | **Replace** the whole resource | **Modify** only the given fields |
| Request body | Complete representation | Only the changes |
| Idempotent | **Yes** | Usually, but not guaranteed (e.g. "increment by 1" is not) |
| Missing fields | Reset to default / null | Left untouched |
| Payload size | Larger | Smaller |
| Creates if missing | May (upsert) | Normally 404 |

## Example

Existing user: `{"id":42,"name":"Asha","email":"a@x.com","phone":"111"}`

```http
PUT /users/42
{"id":42,"name":"Asha K","email":"a@x.com"}
```
Result: `phone` is now **gone**, because PUT replaced the whole resource.

```http
PATCH /users/42
{"name":"Asha K"}
```
Result: only `name` changes; `email` and `phone` stay.

## Spring Boot

```java
@PutMapping("/users/{id}")
public User replace(@PathVariable long id, @Valid @RequestBody UserRequest body) {
    return service.replace(id, body);                 // all fields required
}

@PatchMapping("/users/{id}")
public User update(@PathVariable long id, @RequestBody Map<String, Object> changes) {
    return service.patch(id, changes);                // apply only provided keys
}
```

PATCH formats: simple partial JSON, **JSON Merge Patch** (RFC 7396) or **JSON Patch** (RFC 6902, operations like `{"op":"replace","path":"/name","value":"X"}`).

## Pitfall

With partial JSON you must distinguish "field absent" (leave alone) from "field is null" (clear it). Use `Optional`/`JsonNullable` or a Map.

# HTTP status codes?
@ theory | Beginner | The five status code classes with the codes interviewers expect, plus which to return for common API outcomes.

## The five classes

| Class | Meaning | Examples |
|---|---|---|
| **1xx** | Informational | 100 Continue, 101 Switching Protocols |
| **2xx** | Success | 200 OK, 201 Created, 202 Accepted, 204 No Content |
| **3xx** | Redirection | 301 Moved Permanently, 302 Found, 304 Not Modified |
| **4xx** | **Client** error | 400, 401, 403, 404, 405, 409, 415, 422, 429 |
| **5xx** | **Server** error | 500, 502, 503, 504 |

## Codes you must know

| Code | Use it when |
|---|---|
| **200 OK** | Request succeeded and there is a body |
| **201 Created** | A resource was created; return `Location` header |
| **202 Accepted** | Accepted for asynchronous processing |
| **204 No Content** | Success with no body (DELETE, PUT) |
| **304 Not Modified** | Client's cached copy (ETag) is still valid |
| **400 Bad Request** | Malformed/invalid request |
| **401 Unauthorized** | Not authenticated (missing/invalid credentials) |
| **403 Forbidden** | Authenticated but not allowed |
| **404 Not Found** | Resource doesn't exist |
| **405 Method Not Allowed** | Wrong HTTP verb for this URL |
| **409 Conflict** | State conflict (duplicate, version mismatch) |
| **415 Unsupported Media Type** | Unsupported `Content-Type` |
| **422 Unprocessable Entity** | Syntactically valid but fails business validation |
| **429 Too Many Requests** | Rate limit exceeded (+ `Retry-After`) |
| **500 Internal Server Error** | Unexpected server bug |
| **502 Bad Gateway** | Gateway got an invalid response from upstream |
| **503 Service Unavailable** | Overloaded or down for maintenance |
| **504 Gateway Timeout** | Upstream did not respond in time |

## Tip

Return the most specific code, and a consistent error body (see *Global exception handling*). Never return 200 with an error message inside.

# 401 vs 403?
@ theory | Beginner | Authentication versus authorization failures, with example scenarios and how Spring Security produces each.

## The difference

| | 401 Unauthorized | 403 Forbidden |
|---|---|---|
| Real meaning | **Unauthenticated**: "who are you?" | **Unauthorized**: "I know you, but you can't do this" |
| Cause | Missing, expired or invalid token/credentials | Valid identity without the needed role/permission |
| Retry with different credentials helps? | **Yes** | Only with a more privileged account |
| Header | Should include `WWW-Authenticate` | None |

## Scenarios

- Call `/orders` with no `Authorization` header → **401**.
- Send an expired JWT → **401** (client should refresh the token).
- A logged-in `USER` calls `DELETE /admin/users/5` → **403**.
- User A requests user B's private order → **403** (or **404** to avoid revealing it exists).

## Spring Security

```java
http.authorizeHttpRequests(a -> a
        .requestMatchers("/admin/**").hasRole("ADMIN")      // wrong role  -> 403
        .anyRequest().authenticated());                     // no auth     -> 401 via AuthenticationEntryPoint
```

`AuthenticationEntryPoint` produces 401; `AccessDeniedHandler` produces 403. Customise both to return your JSON error format.

## Memory aid

*401 = authentication problem, 403 = authorization problem* (despite the confusing name "Unauthorized").

# 400 vs 404?
@ theory | Beginner | When the request itself is wrong versus when the resource does not exist, with edge cases such as unknown ids and invalid ids.

## The difference

| | 400 Bad Request | 404 Not Found |
|---|---|---|
| Problem | The **request** is malformed or invalid | The **resource** doesn't exist |
| Fix | Client corrects the request | Different URL/id, or the resource must be created |

## Examples

| Request | Status | Why |
|---|---|---|
| `POST /users` with invalid JSON | **400** | Can't parse the body |
| `POST /users` with `email: "abc"` | **400** (or 422) | Validation failed |
| `GET /users/abc` where id must be numeric | **400** | Malformed path parameter |
| `GET /users/9999` (well-formed, no such user) | **404** | Resource not found |
| `GET /unknown-endpoint` | **404** | No such route |
| `POST /orders` referencing a missing `productId` in the body | **400 or 422** | The URL exists; the body references something invalid |

## Spring Boot

```java
@GetMapping("/users/{id}")
public User get(@PathVariable long id) {
    return repo.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User " + id + " not found"));
}
```
`MethodArgumentTypeMismatchException` and `HttpMessageNotReadableException` map to **400**.

## Tip

Don't use 404 for empty search results: `GET /users?name=zzz` returns **200 with an empty list**.

# Idempotency?
@ theory | Advanced | What idempotency means, which HTTP methods have it and how to make POST safe with an idempotency key (payment example with code).

## Definition

An operation is **idempotent** if performing it **multiple times has the same effect as performing it once**. It is crucial because networks fail: clients, gateways and message brokers **retry**, and a retry must not charge a customer twice.

## HTTP methods

| Method | Idempotent? |
|---|---|
| GET, HEAD, OPTIONS | Yes (also safe) |
| PUT, DELETE | Yes (`DELETE /orders/5` twice leaves it deleted; second may return 404) |
| POST | **No** — two POSTs create two resources |
| PATCH | Depends on the operation |

## Making POST idempotent: idempotency key

The client sends a unique key (UUID) with each logical operation. The server stores the key and the first response, and returns that stored response for any repeat.

```http
POST /payments
Idempotency-Key: 7d1f3c2e-6a9b-4b0e-9a55-1b0f9f0a1c11
{"orderId":42,"amount":999}
```

```java
@PostMapping("/payments")
public ResponseEntity<Payment> pay(@RequestHeader("Idempotency-Key") String key, @RequestBody PayRequest req) {
    return store.find(key)                                      // seen before -> return same result
        .map(ResponseEntity::ok)
        .orElseGet(() -> {
            Payment p = paymentService.charge(req);
            store.save(key, p);                                 // unique constraint on key prevents races
            return ResponseEntity.status(201).body(p);
        });
}
```

Store keys with a **TTL** (e.g. 24 h), enforce a **unique constraint** so concurrent duplicates cannot both succeed, and reject the same key with a *different* payload (422).

## Elsewhere

- **Kafka consumers**: dedupe by event id, or use idempotent producers (`enable.idempotence=true`).
- **Database**: upserts (`INSERT ... ON CONFLICT DO NOTHING`) and conditional updates make handlers idempotent.

# Sorting/filtering?
@ coding | Intermediate | Designing sort and filter query parameters safely: naming, whitelisting, Spring Data Pageable and Specifications, indexing and ordering with pagination.

## Design the URL

Filters, sorting and pagination are **query parameters** on the collection resource, never separate endpoints:

```http
GET /transactions?status=FAILED&fromDate=2026-01-01&toDate=2026-01-31&sort=createdAt,desc&page=0&size=20
```

| Concern | Convention |
|---|---|
| Filter | One parameter per field (`status=FAILED`), ranges as `fromDate` / `toDate` or `amount_gte` |
| Sort | `sort=field,direction`; several fields allowed (`sort=status,asc&sort=createdAt,desc`) |
| Combine | Filter first, then sort, then paginate |
| Defaults | Always define a default sort and a maximum page size |

## Spring Data: sorting and paging

```java
@GetMapping("/transactions")
public Page<TransactionDto> list(TransactionFilter filter,
        @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
    return service.search(filter, pageable).map(mapper::toDto);
}
```

## Dynamic filters with Specifications

```java
public static Specification<Transaction> of(TransactionFilter f) {
    return (root, query, cb) -> {
        List<Predicate> p = new ArrayList<>();
        if (f.status() != null)   p.add(cb.equal(root.get("status"), f.status()));
        if (f.fromDate() != null) p.add(cb.greaterThanOrEqualTo(root.get("createdAt"), f.fromDate()));
        return cb.and(p.toArray(Predicate[]::new));
    };
}
// repository extends JpaSpecificationExecutor<Transaction>
repo.findAll(TransactionSpecs.of(filter), pageable);
```

## Security and performance

- **Whitelist** sortable/filterable fields. `sort=password` or `sort=1;DROP TABLE` must be rejected with 400.
- Always use **bound parameters** (JPA/Criteria do this), never string concatenation.
- **Index** the columns used for filters and sorts, ideally as a composite index matching the common query.
- Cap `size` (for example 100) to prevent huge responses.
- Large datasets: prefer **keyset (cursor) pagination** over deep OFFSET.

# API versioning?
@ theory | Intermediate | The URI, header, media-type and query-parameter approaches with trade-offs, Spring examples, and how to evolve without breaking clients.

## Why version

Clients you don't control (mobile apps, partner banks) cannot upgrade instantly. Versioning lets you ship **breaking changes** while old clients keep working.

## Strategies

| Strategy | Example | Pros | Cons |
|---|---|---|---|
| **URI path** | `/api/v1/accounts` | Obvious, easy routing, cache- and browser-friendly | URL changes between versions |
| **Header** | `X-API-Version: 2` | Clean URLs | Hidden, harder to test in a browser |
| **Media type** (content negotiation) | `Accept: application/vnd.company.v2+json` | Purist REST, versions the representation | Complex tooling |
| **Query parameter** | `/accounts?version=2` | Easy | Pollutes URLs, caching quirks |

## Spring Boot examples

```java
@RestController
@RequestMapping("/api/v1/accounts")
class AccountControllerV1 { }

@RestController
@RequestMapping("/api/v2/accounts")
class AccountControllerV2 { }

// header-based
@GetMapping(value = "/accounts", headers = "X-API-Version=2")
// media-type based
@GetMapping(value = "/accounts", produces = "application/vnd.company.v2+json")
```

## What is a breaking change?

Breaking: removing/renaming a field, changing a type, making an optional field required, changing status codes or semantics.
Non-breaking: adding an optional field, adding a new endpoint, adding an enum value (if clients tolerate unknown values).

## Good practice

1. Prefer **backward-compatible evolution** (add, don't change) and tolerant readers on the client.
2. Bump the major version only for breaking changes.
3. Publish a **deprecation policy**: announce, add `Deprecation` / `Sunset` headers, monitor usage of old versions, then retire.
4. Keep shared business logic in the service layer; only DTOs and controllers differ per version.
5. Document each version in OpenAPI.

# Rate limiting?
@ theory | Advanced | Why rate limit, the token bucket, leaky bucket and window algorithms compared, Redis-backed implementation and the 429 response contract.

## Purpose

Rate limiting caps how many requests a client can make in a time window. It protects against **abuse and brute force**, absorbs **traffic spikes**, prevents one noisy tenant from starving others (**fair usage**) and controls cost.

## Algorithms

| Algorithm | How it works | Pros / cons |
|---|---|---|
| **Fixed window** | Count requests per fixed interval (e.g. 100 per minute) | Simple; allows a burst of 2x at the window boundary |
| **Sliding window (log / counter)** | Counts requests in the last N seconds, rolling | Accurate; more memory/CPU |
| **Token bucket** | Bucket refills at a steady rate; each request takes a token; bursts allowed up to capacity | Most popular; permits controlled bursts |
| **Leaky bucket** | Requests enter a queue processed at a constant rate | Smooths traffic; adds latency, drops overflow |

## Where to enforce

- **API gateway / edge** (Spring Cloud Gateway `RequestRateLimiter`, Kong, NGINX, AWS API Gateway usage plans) — best first line of defence.
- **In the service** with a library such as **Bucket4j** or Resilience4j `RateLimiter`.
- With several instances, keep counters in **Redis** (atomic `INCR` + `EXPIRE`, or a Lua script) so the limit is global, not per node.

## Example: Bucket4j

```java
Bucket bucket = Bucket.builder()
    .addLimit(Bandwidth.classic(100, Refill.greedy(100, Duration.ofMinutes(1))))
    .build();

if (bucket.tryConsume(1)) {
    return chain.proceed(request);
} else {
    return ResponseEntity.status(429).header("Retry-After", "30").body(error("Rate limit exceeded"));
}
```

## Response contract

Return **429 Too Many Requests** with `Retry-After`, and helpful headers such as `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`.

## Design choices

Limit **per API key / user** (not just IP, which breaks behind NAT), use different tiers per plan, apply stricter limits to sensitive endpoints (login, OTP), and decide whether to **fail open or closed** if Redis is unavailable.

# Request validation?
@ coding | Intermediate | Validating at the boundary with Bean Validation, business-rule checks in the service layer, custom validators and a structured 400 response.

## Principle

**Never trust client input.** Validate at the system boundary (controller/DTO) for format, and in the service layer for business rules. Fail fast with a clear message.

## Layers of validation

| Layer | What | Tool |
|---|---|---|
| Syntax / format | Not null, size, pattern, range, email | Bean Validation annotations on DTOs |
| Business rules | "Balance must cover the amount", "email must be unique" | Service layer; throw a domain exception |
| Data integrity | Uniqueness, foreign keys | DB constraints (final safety net) |

## Bean Validation in Spring Boot

```java
public record TransferRequest(
    @NotBlank @Pattern(regexp = "[A-Z0-9]{10}") String fromAccount,
    @NotBlank String toAccount,
    @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal amount,
    @Size(max = 140) String note) { }

@PostMapping("/transfers")
public ResponseEntity<Void> transfer(@Valid @RequestBody TransferRequest req) { ... }
```

Use `@Validated` on the class for `@PathVariable`/`@RequestParam` constraints (`@Min(1) long id`), and `@Valid` on nested objects to cascade.

## Custom constraint

```java
@Target(FIELD) @Retention(RUNTIME) @Constraint(validatedBy = IbanValidator.class)
public @interface Iban { String message() default "invalid IBAN"; Class<?>[] groups() default {}; Class<? extends Payload>[] payload() default {}; }

class IbanValidator implements ConstraintValidator<Iban, String> {
    public boolean isValid(String v, ConstraintValidatorContext c) { return v == null || IbanUtil.isValid(v); }
}
```

## Error response

`@Valid` failures raise `MethodArgumentNotValidException`; convert them in a global handler into a structured **400**:

```json
{ "status": 400, "error": "Validation failed",
  "fields": [ {"field": "amount", "message": "must be greater than or equal to 0.01"} ] }
```

## Also

Sanitise or encode input used in HTML/SQL (use parameter binding), enforce request-size limits, validate `Content-Type`, and don't leak internal class names or stack traces in messages.

# Global exception handling?
@ coding | Intermediate | Centralising error handling with @RestControllerAdvice: exception-to-status mapping, RFC 7807 Problem Details, logging and a full code example.

## Why

Without it, every controller repeats try/catch blocks and clients receive inconsistent error shapes (or raw stack traces). A **global handler** keeps controllers clean and gives every error the same structure.

## Implementation

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ProblemDetail notFound(ResourceNotFoundException ex) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        p.setTitle("Resource not found");
        return p;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail validation(MethodArgumentNotValidException ex) {
        ProblemDetail p = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        p.setTitle("Validation failed");
        p.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
            .map(e -> Map.of("field", e.getField(), "message", e.getDefaultMessage())).toList());
        return p;
    }

    @ExceptionHandler(DuplicateOrderException.class)
    public ProblemDetail conflict(DuplicateOrderException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(Exception.class)                       // last resort
    public ProblemDetail unexpected(Exception ex) {
        String id = UUID.randomUUID().toString();
        log.error("Unhandled error {}", id, ex);              // full stack trace stays on the server
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error. Reference: " + id);
        return p;
    }
}
```

## Mapping guide

| Exception | Status |
|---|---|
| Validation / unreadable body | 400 |
| Not authenticated / not authorised | 401 / 403 |
| Not found | 404 |
| Business conflict, optimistic lock | 409 |
| Anything unexpected | 500 |

## Best practices

- Use **RFC 7807 / `ProblemDetail`** (built into Spring 6 / Boot 3) as a standard error shape; include timestamp, error code and **correlation id**.
- **Log** the stack trace server-side; **never expose** it or SQL details to the client.
- Create a small hierarchy of domain exceptions rather than throwing `RuntimeException`.
- Extend `ResponseEntityExceptionHandler` to customise Spring's built-in MVC exceptions.

# LRU cache?
@ coding | Intermediate | The Least Recently Used eviction policy, the HashMap + doubly linked list design for O(1) operations, and two Java implementations.

## What it is

An **LRU (Least Recently Used)** cache has a fixed capacity. When full, it evicts the entry that has **not been used for the longest time**, assuming recent data is likely to be needed again.

## Required operations

`get(key)` and `put(key, value)` must both run in **O(1)**. Every access moves the entry to the "most recent" end.

## Design

- **HashMap** `key → node` for O(1) lookup.
- **Doubly linked list** ordered by recency: head = most recent, tail = least recent. A doubly linked list lets you unlink any node in O(1).

```text
HEAD <-> [C] <-> [A] <-> [B] <-> TAIL      get(A) moves A to the front; eviction removes B
 most recent                  least recent
```

## Easy Java version: LinkedHashMap

```java
class LRUCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;

    LRUCache(int capacity) {
        super(capacity, 0.75f, true);              // true = access order
        this.capacity = capacity;
    }

    @Override
    protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;                  // evict the least recently used
    }
}
```

## From scratch (interview version)

```java
class LRUCache {
    private static class Node { int key, val; Node prev, next; Node(int k, int v) { key = k; val = v; } }
    private final int capacity;
    private final Map<Integer, Node> map = new HashMap<>();
    private final Node head = new Node(0, 0), tail = new Node(0, 0);

    LRUCache(int capacity) { this.capacity = capacity; head.next = tail; tail.prev = head; }

    int get(int key) {
        Node n = map.get(key);
        if (n == null) return -1;
        remove(n); addFront(n);
        return n.val;
    }

    void put(int key, int val) {
        Node n = map.get(key);
        if (n != null) { n.val = val; remove(n); addFront(n); return; }
        if (map.size() == capacity) { Node lru = tail.prev; remove(lru); map.remove(lru.key); }
        n = new Node(key, val);
        map.put(key, n); addFront(n);
    }

    private void remove(Node n) { n.prev.next = n.next; n.next.prev = n.prev; }
    private void addFront(Node n) { n.next = head.next; n.prev = head; head.next.prev = n; head.next = n; }
}
```

## Notes

- Not thread-safe: wrap with `Collections.synchronizedMap` or use a library.
- Production options: **Caffeine** (Window TinyLFU, excellent), Redis `maxmemory-policy allkeys-lru`.

# Redis data structures?
@ theory | Intermediate | Each Redis data type with real use cases and commands: strings, hashes, lists, sets, sorted sets, bitmaps, HyperLogLog, streams and geo.

Redis is an in-memory data-structure server. Choosing the right structure is the key skill.

## Structures and use cases

| Type | Description | Typical use | Example commands |
|---|---|---|---|
| **String** | Bytes/text/number up to 512 MB | Cached JSON, counters, locks, sessions | `SET k v EX 60`, `INCR hits`, `SET lock x NX PX 5000` |
| **Hash** | Field → value map | Object such as a user profile; update one field cheaply | `HSET user:1 name Asha age 30`, `HGETALL user:1` |
| **List** | Ordered, push/pop both ends | Queues, recent activity feed | `LPUSH feed 1`, `LRANGE feed 0 9`, `BRPOP queue 0` |
| **Set** | Unordered unique values | Tags, unique visitors, mutual friends | `SADD tags java`, `SISMEMBER`, `SINTER a b` |
| **Sorted set (ZSET)** | Unique members ordered by score | Leaderboards, rate-limit windows, delayed jobs | `ZADD board 100 asha`, `ZREVRANGE board 0 9 WITHSCORES` |
| **Bitmap** | Bit operations on a string | Daily active user flags | `SETBIT active:2026-01-01 42 1`, `BITCOUNT` |
| **HyperLogLog** | Approximate distinct count in ~12 KB | Unique visitors at huge scale (0.81% error) | `PFADD v u1 u2`, `PFCOUNT v` |
| **Stream** | Append-only log with consumer groups | Event processing, lightweight messaging | `XADD`, `XREADGROUP` |
| **Geospatial** | Longitude/latitude indexed in a ZSET | "Find drivers within 5 km" | `GEOADD`, `GEOSEARCH` |

## Spring Data Redis example

```java
redisTemplate.opsForValue().set("session:" + id, session, Duration.ofMinutes(30));
redisTemplate.opsForZSet().add("leaderboard", "asha", 1200);
Set<String> top = redisTemplate.opsForZSet().reverseRange("leaderboard", 0, 9);
redisTemplate.opsForHash().put("user:1", "name", "Asha");
```

## Interview tips

- Hash vs String-JSON: a hash lets you read/update one field without rewriting the whole object.
- Sorted sets give O(log N) inserts and ranges, ideal for rankings.
- Everything is single-threaded per command, so each command is atomic; use Lua scripts or `MULTI` for multi-step atomicity.
- Persistence is optional (RDB snapshots / AOF), and memory is the limiting resource, so set TTLs and a `maxmemory-policy`.

# Cache invalidation?
@ theory | Advanced | Strategies to keep a cache consistent with its source of truth: TTL, explicit eviction, event-driven invalidation and versioned keys, with Spring examples.

> "There are only two hard things in computer science: cache invalidation and naming things."

## The problem

When the source data changes, cached copies become **stale**. Invalidation means removing or refreshing them, which is hard because you must know **what** changed, **where** copies exist (several app instances, CDN, browsers) and handle **races**.

## Strategies

| Strategy | How | Trade-off |
|---|---|---|
| **TTL (time-based)** | Entries expire after N seconds | Simplest; data may be stale up to the TTL |
| **Explicit eviction on write** | Delete/update the key when the DB row changes | Fresh; code must remember every write path |
| **Write-through** | Write cache and DB together | Consistent reads; slower writes |
| **Event-driven** | Publish a change event (Kafka, Redis pub/sub, CDC such as Debezium); every node evicts | Works across instances; more infrastructure |
| **Versioned keys** | `product:42:v7`; a change creates a new key, old ones age out | No delete races; extra bookkeeping |
| **Cache-aside + short TTL** | App loads on miss and TTL bounds staleness | The pragmatic default |

## Spring Cache

```java
@Cacheable(value = "products", key = "#id")
public Product get(long id) { return repo.findById(id).orElseThrow(); }

@CachePut(value = "products", key = "#p.id")           // refresh with the new value
public Product update(Product p) { return repo.save(p); }

@CacheEvict(value = "products", key = "#id")           // remove on delete
public void delete(long id) { repo.deleteById(id); }
```

## Pitfalls

- **Race**: a reader loads old data from the DB, a writer updates DB and evicts, then the reader writes the old value into the cache. Mitigate with short TTLs, versioning, or delete-after-write with a small delayed second delete.
- Multi-instance **local caches** diverge: broadcast invalidation events or use Redis.
- **Evict after the transaction commits**, not before (use `@TransactionalEventListener(phase = AFTER_COMMIT)`).
- Always combine explicit invalidation with a **TTL as a safety net**.

## Interview answer

*Prefer cache-aside with a sensible TTL, evict or update on writes, and use events for cross-node consistency. Choose how much staleness the business can tolerate.*

# Cache eviction policies?
@ theory | Intermediate | LRU, LFU, FIFO, TTL, random and the Redis maxmemory policies compared, with guidance on which to choose.

## Why eviction exists

A cache has limited memory. When it is full, an **eviction policy** decides which entry to remove to make room for a new one. A good policy keeps the entries most likely to be requested again, maximising the **hit ratio**.

## Common policies

| Policy | Evicts | Strength | Weakness |
|---|---|---|---|
| **LRU** (Least Recently Used) | Entry unused for the longest time | Great default for recency-based access | A one-off scan can flush hot data |
| **LFU** (Least Frequently Used) | Entry with the fewest accesses | Keeps stable "hot" keys | Old popular keys linger; needs frequency aging |
| **FIFO** | Oldest inserted entry | Trivial | Ignores usage; may evict hot data |
| **TTL / expiry** | Entries past their time-to-live | Bounds staleness | Not a space policy by itself |
| **Random** | A random entry | Very cheap, no bookkeeping | Unpredictable |
| **Window TinyLFU** | Admission by frequency + recency window | Best hit ratio (used by Caffeine) | More complex |

## Redis `maxmemory-policy`

| Setting | Meaning |
|---|---|
| `noeviction` | Reject writes when full (default) |
| `allkeys-lru` / `allkeys-lfu` | Evict among all keys |
| `volatile-lru` / `volatile-lfu` | Evict only keys that have a TTL |
| `volatile-ttl` | Evict keys closest to expiring |
| `allkeys-random` / `volatile-random` | Random eviction |

```conf
maxmemory 2gb
maxmemory-policy allkeys-lru
```

Redis uses an *approximated* LRU/LFU (sampling) for speed.

## Choosing

- General-purpose cache → **LRU** (or Caffeine's TinyLFU for in-process caching).
- Skewed, stable popularity (a few keys always hot) → **LFU**.
- Cache mixed with must-keep data (sessions, config) → `volatile-*` policies and TTLs only on evictable keys.
- Always pair with **TTLs** to limit staleness, and monitor the **hit ratio and eviction count**.
