# REST principles?
@ theory | Intermediate | REST(Representational State Transfer Application Programming Interface ) is an architectural style for designing APIs around resources. | REST API

REST(Representational State Transfer Application Programming Interface ) is an architectural style for designing APIs around resources. The key principles are:

**Resource-based URLs:** nouns, not verbs, like /accounts/123/transactions.

**Standard HTTP methods** to act on resources (GET, POST, PUT, PATCH, DELETE).

**Stateless:** each request carries everything the server needs, with no session stored on the server. This makes horizontal scaling easy.

**Client-server separation:** the UI and the backend evolve independently.

**Uniform interface:** consistent conventions for URLs, methods, status codes and representations (usually JSON).

**Cacheable:** responses declare whether they can be cached.

**Layered system:** clients don't know if they're talking to the server directly or through a gateway or load balancer.

# GET vs POST vs PUT vs PATCH?
@ theory | Beginner | GET: reads a resource. It's safe (no side effects) and idempotent, and it can be cached. | REST API

**GET:** reads a resource. It's safe (no side effects) and idempotent, and it can be cached.

**POST:** creates a new resource or triggers an action. It's not idempotent, so repeating it can create duplicates.

**PUT:** replaces a whole resource at a known URL. It's idempotent.

**PATCH:** partially updates a resource, sending only the changed fields.

**DELETE:** removes a resource, and is idempotent too.

# PUT vs PATCH?
@ theory | Beginner | PUT replaces the entire resource, so the client sends the full representation. | REST API

PUT replaces the entire resource, so the client sends the full representation. Any field it leaves out may be reset or nulled. PATCH sends only the fields that change. PUT is simpler and always idempotent. PATCH saves bandwidth and avoids overwriting fields the client doesn't know about, which matters with large objects or concurrent edits. For example, to change just a customer's phone number, I'd use PATCH. To replace the whole customer record from an import, I'd use PUT.

# HTTP status codes?
@ theory | Beginner | They're grouped by class: 2xx success: 200 OK, 201 Created (with a Location header), 204 No Content. | REST API

They're grouped by class:

**2xx success:** 200 OK, 201 Created (with a Location header), 204 No Content.

**3xx redirection:** 301 Moved Permanently, 304 Not Modified (caching).

**4xx client errors:** 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict, 422 Unprocessable Entity, 429 Too Many Requests.

**5xx server errors:** 500 Internal Server Error, 502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout.

# 401 vs 403?
@ theory | Beginner | 401 means the caller is not authenticated: no credentials, an expired token or an invalid one. | REST API

401 means the caller is not authenticated: no credentials, an expired token or an invalid one. The fix is to log in or refresh the token. 403 means the caller is authenticated, but doesn't have permission for that resource or action. Logging in again won't help. Example: a missing JWT gives 401, while a valid JWT of a normal user calling an admin-only endpoint gives 403.

# 400 vs 404?
@ theory | Beginner | 400 means the request itself is malformed or invalid: bad JSON, a missing required field, or an invalid parameter format. | REST API

400 means the request itself is malformed or invalid: bad JSON, a missing required field, or an invalid parameter format. 404 means the request is well-formed but the resource doesn't exist, such as GET /accounts/999 where 999 isn't found. A related case is 422, used when the syntax is fine but business validation fails. Some teams use 400 for that too, so I stay consistent with whatever the team has agreed.

# Idempotency?
@ theory | Beginner | An operation is idempotent if performing it once or many times has the same effect on the server's state. | REST API

An operation is idempotent if performing it once or many times has the same effect on the server's state. GET, PUT and DELETE are idempotent by definition. POST is not, so a retry after a network timeout can create a duplicate, for example two payments. To make POST safe, I use an **idempotency key**: the client sends a unique key in a header, the server stores the key with the result, and if the same key arrives again, it returns the stored response instead of processing it again. This is critical in banking and payment flows.

# Pagination?
@ theory | Beginner | Pagination returns large result sets in chunks, to protect the server and keep responses fast. | REST API

Pagination returns large result sets in chunks, to protect the server and keep responses fast.

- **Offset/limit (page and size):** simple and supports jumping to any page, but gets slow on large offsets and can skip or duplicate rows if data changes mid-browse.
- **Cursor/keyset pagination:** uses the last seen ID or timestamp as a marker. It's faster and stable for large or fast-changing data, but doesn't support jumping to an arbitrary page.

I always set a default and a maximum page size, and return metadata like total count, page, and next/previous links. In Spring, Pageable and Page<T> handle the offset style.

# Sorting/filtering?
@ theory | Beginner | I expose them as query parameters, like GET /transactions?status=FAILED&fromDate=2026-01-01&sort=createdAt,desc. | REST API

I expose them as query parameters, like GET /transactions?status=FAILED&fromDate=2026-01-01&sort=createdAt,desc. I whitelist the allowed sort and filter fields to avoid exposing internals or allowing injection, and I make sure the underlying columns are indexed. For complex filters I use Spring Data Specifications or Criteria queries. I apply filtering before pagination, and always bind parameters rather than concatenating SQL.

# API versioning?
@ theory | Beginner | Versioning lets me change the API without breaking existing clients. | REST API

Versioning lets me change the API without breaking existing clients. The main approaches are:

**URI versioning:** /api/v1/accounts. The most common and the easiest to understand and route.

**Header versioning:** a custom header or media type like Accept: application/vnd.company.v2+json. It keeps URLs clean but is less visible.

**Query parameter:** ?version=2. Simple but less clean.

I prefer URI versioning for its clarity. I try to make only backward-compatible changes (adding optional fields), and bump the version only for breaking ones. I also announce deprecation timelines to clients, which matters a lot when banks depend on the API.

# Rate limiting?
@ theory | Beginner | Rate limiting caps how many requests a client can make in a time window, to protect against abuse, brute-force attacks and overload, and to ensure fair usage. | REST API

Rate limiting caps how many requests a client can make in a time window, to protect against abuse, brute-force attacks and overload, and to ensure fair usage. Common algorithms are token bucket, leaky bucket, and fixed or sliding window. It's usually enforced at the API gateway or with a library like Bucket4j, using Redis for a shared counter across multiple instances. When the limit is exceeded, I return **429 Too Many Requests** with a Retry-After header. Limits can be set per user, per API key or per IP.

# Request validation?
@ theory | Beginner | I validate at the boundary and never trust client input. | REST API

I validate at the boundary and never trust client input. In Spring Boot, I use Bean Validation annotations (@NotNull, @Size, @Pattern, @Email) on DTOs with @Valid on the controller parameter. For business rules like "the balance must be sufficient", I validate in the service layer. I validate types, ranges, lengths and formats, and sanitize input to prevent injection. Validation failures return 400 with a clear, structured message listing which fields failed, without leaking internals.

# Global exception handling?
@ theory | Beginner | I centralize it with @RestControllerAdvice and @ExceptionHandler methods, so controllers stay clean and every error has the same shape. | REST API

I centralize it with @RestControllerAdvice and @ExceptionHandler methods, so controllers stay clean and every error has the same shape. I map exceptions to the right status codes: validation errors to 400, not found to 404, business conflicts to 409, and unexpected exceptions to 500. The response is a consistent structure, ideally RFC 7807 Problem Details, with a timestamp, error code, message and a correlation ID. I log the full stack trace on the server but never expose it to the client, since that would be a security leak.

# How do you design a production-ready REST API?
@ theory | Intermediate | I cover these areas: Design: resource-oriented URLs, correct methods and status codes, consistent naming and a clear contract, documented with OpenAPI/Swagger. | REST API

I cover these areas:

- **Design:** resource-oriented URLs, correct methods and status codes, consistent naming and a clear contract, documented with OpenAPI/Swagger.
- **Security:** HTTPS, authentication and authorization (JWT or OAuth2), input validation, rate limiting, CORS configured properly and secure headers.
- **Reliability:** idempotency for unsafe operations, timeouts and retries, global exception handling and proper transaction management.
- **Performance:** pagination, indexed queries, caching where appropriate, and compression.
- **Evolvability:** versioning and backward compatibility.
- **Observability:** structured logging with correlation IDs, metrics, health checks and alerting.
- **Quality:** unit and integration tests, and a CI/CD pipeline with quality gates.
- **Operations:** deployment with rollback, config separated from code and audit logging for sensitive actions.

# What is caching?
@ theory | Beginner | Caching means storing frequently used or expensive-to-compute data in a faster layer, so the next request doesn't have to go to the slow source like the database or an external API. | Caching

Caching means storing frequently used or expensive-to-compute data in a faster layer, so the next request doesn't have to go to the slow source like the database or an external API. The goal is lower latency and less load on the backend. The trade-off is staleness: cached data can go out of date, so I need an expiry (TTL) and an invalidation strategy. In my Spring Boot apps, I'd cache things like reference data, configuration and lookup tables that are read often and change rarely, not data that must always be real-time, like account balances.

# LRU cache?
@ theory | Beginner | LRU stands for Least Recently Used. It's an eviction policy: when the cache is full, it removes the entry that hasn't been accessed for the longest time, on the | Caching

LRU stands for Least Recently Used. It's an eviction policy: when the cache is full, it removes the entry that hasn't been accessed for the longest time, on the assumption that recently used data is likely to be used again. It's typically implemented with a hash map plus a doubly linked list, which gives O(1) for both get and put. In Java, you can build a simple one using LinkedHashMap with access order enabled and overriding removeEldestEntry. Libraries like Caffeine and Redis (with allkeys-lru) also support LRU-style eviction.

# Local cache vs Redis?
@ theory | Intermediate | A local (in-memory) cache lives inside the application's JVM, such as Caffeine or Ehcache. | Caching

A local (in-memory) cache lives inside the application's JVM, such as Caffeine or Ehcache. It's extremely fast, with no network hop, and simple to set up. But each instance has its own copy, so in a multi-node deployment the caches can be inconsistent, and the cache is lost on restart.

Redis is a distributed, external cache shared by all instances. It gives consistency across nodes, survives app restarts, and supports persistence, TTLs and rich data structures. The cost is a network call, extra infrastructure to run and secure, and serialization overhead.

My rule of thumb: use a local cache for small, read-heavy, rarely changing data on a single node, or when tolerating slight inconsistency is fine. Use Redis when running multiple instances, when the data must be shared or consistent, or when I need things like sessions, rate limiting or distributed locks. Sometimes I use both, with a local cache as L1 and Redis as L2.

# Redis data structures?
@ theory | Beginner | Strings Hashes: field-value maps, good for storing objects like a user profile. | Caching

Strings

**Hashes:** field-value maps, good for storing objects like a user profile.

**Lists:** ordered collections, used for queues and recent-activity feeds.

**Sets:** unordered unique values, good for tags, unique visitors and membership checks.

**Sorted Sets (ZSET):** unique values with a score, used for leaderboards, rankings and time-ordered data.

**Bitmaps and HyperLogLog:** compact structures for flags and approximate unique counts.

**Streams:** an append-only log for event processing and messaging.

**Geospatial:** stores and queries locations by radius.

# Cache-aside pattern?
@ theory | Beginner | In cache-aside, the application manages the cache itself. | Caching

In cache-aside, the application manages the cache itself. On a read, I check the cache first. If it's a hit, I return it. On a miss, I load from the database, put the result in the cache with a TTL, and return it. On a write, I update the database and then invalidate (or update) the cache entry. It's the most common pattern because the cache only holds data that's actually requested, and if the cache goes down, the app still works by falling back to the database. The downside is that the first request after a miss is slow, and there's a small window where the cache can be stale. In Spring Boot, @Cacheable and @CacheEvict implement this style.

# Write-through vs write-behind?
@ coding | Beginner | In write-through, every write goes to the cache and the database synchronously, in the same operation. | Caching

In write-through, every write goes to the cache and the database synchronously, in the same operation. The cache is always consistent with the DB, and data is safe, but writes are slower because they wait for both.

In write-behind (write-back), the write goes to the cache first and is flushed to the database asynchronously, in batches or after a delay. Writes are very fast and the DB load drops, but there's a risk of data loss if the cache fails before the flush, and the DB lags behind the cache.

I'd use write-through where consistency matters, such as financial or audit data. I'd consider write-behind only for high-volume, loss-tolerant data like counters, activity logs or analytics.

# Cache invalidation?
@ theory | Beginner | Cache invalidation means removing or refreshing cached data when the source data changes, so users don't see stale values. | Caching

Cache invalidation means removing or refreshing cached data when the source data changes, so users don't see stale values. It's famously hard because you have to know when and where the data changed. The main approaches are:

**TTL-based:** let entries expire automatically.

**Explicit eviction:** delete or update the entry when the underlying data is written.

**Event-driven:** publish a change event (for example via a message queue or Redis pub/sub) so all nodes invalidate their copies.

**Versioned keys:** include a version in the key, so a change simply creates a new key.

# TTL?
@ theory | Beginner | TTL stands for Time To Live. It's the duration an entry stays in the cache before it's automatically expired. | Caching

TTL stands for Time To Live. It's the duration an entry stays in the cache before it's automatically expired. It bounds how stale data can get and prevents the cache from growing forever. A short TTL gives fresher data but more cache misses and DB load. A long TTL gives better hit rates but more staleness. I choose it based on how often the data changes and how much staleness the business can tolerate: minutes for semi-dynamic data, hours or days for reference data. I also add a small random jitter to TTLs so many keys don't expire at the same moment.

# Cache stampede?
@ theory | Beginner | A cache stampede (also called thundering herd or dogpile) happens when a popular key expires and many concurrent requests all miss at once, and all of them hit the database to rebuild the same value. | Caching

A cache stampede (also called thundering herd or dogpile) happens when a popular key expires and many concurrent requests all miss at once, and all of them hit the database to rebuild the same value. That sudden spike can overload or crash the database. Ways to prevent it:

**Locking or single-flight:** only one request rebuilds the value while the others wait or get the old value.

**TTL jitter:** randomize expiry so keys don't all expire together.

**Early refresh:** refresh the entry in the background before it expires.

**Serving stale data** briefly while refreshing.

**Pre-warming** the cache for known hot keys.

# Cache penetration?
@ theory | Beginner | Cache penetration is when requests ask for data that doesn't exist in either the cache or the database, such as non-existent IDs. | Caching

Cache penetration is when requests ask for data that doesn't exist in either the cache or the database, such as non-existent IDs. Since there's nothing to cache, every request goes through to the database. It can happen by accident or as a deliberate attack. Defenses:

**Cache null results** for a short TTL, so repeated lookups for the same missing key are absorbed.

**Bloom filter** in front of the cache, to quickly reject keys that definitely don't exist.

**Input validation** to reject obviously invalid IDs early.

**Rate limiting** on suspicious clients.

# Cache eviction policies?
@ theory | Beginner | Eviction policies decide what to remove when the cache is full: LRU (Least Recently Used): removes the entry not accessed for the longest time. | Caching

Eviction policies decide what to remove when the cache is full:

**LRU (Least Recently Used):** removes the entry not accessed for the longest time. The most common default.

**LFU (Least Frequently Used):** removes the entry accessed the fewest times, which is good for stable hot data.

**FIFO:** removes the oldest entry regardless of use. Simple, but not smart.

**TTL-based:** removes entries once they expire.

**Random:** removes a random entry, which is cheap and sometimes good enough.

# When should you NOT use caching?
@ theory | Beginner | I avoid caching when: Data must always be real-time and accurate, like account balances or transaction status in banking, where stale data is a risk. | Caching

I avoid caching when:

- **Data must always be real-time and accurate,** like account balances or transaction status in banking, where stale data is a risk.
- **Data changes very frequently,** so entries are invalidated before they're reused and the hit rate is low.
- **Data is rarely reused,** so the cache just wastes memory.
- **The source is already fast,** so the cache adds complexity for no gain.
- **Data is highly sensitive** and caching would create extra security or compliance exposure, for example personal or credential data sitting in a shared cache.
- **The added complexity isn't justified,** since invalidation bugs can cause hard-to-debug stale data issues.
