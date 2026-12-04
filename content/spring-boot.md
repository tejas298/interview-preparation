# How does Spring Boot auto-configuration work?
@ theory | Intermediate | @SpringBootApplication, conditional beans, starters and how to debug what got configured.

## What @SpringBootApplication is

A meta-annotation combining three annotations:

- `@SpringBootConfiguration` – marks a configuration class.
- `@ComponentScan` – scans the package (and sub-packages) of the main class for `@Component`s.
- `@EnableAutoConfiguration` – turns on auto-configuration.

## The mechanism

1. **Starters** (e.g. `spring-boot-starter-web`) pull in a curated set of dependencies.
2. On startup `@EnableAutoConfiguration` loads candidate classes listed in
   `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` (older versions used `spring.factories`).
3. Each auto-configuration class is guarded by **conditions**, so it only applies if it makes sense:

| Annotation | Applies when |
|---|---|
| `@ConditionalOnClass` | a class is on the classpath (e.g. `DataSource`) |
| `@ConditionalOnMissingBean` | *you* haven't defined your own bean – your config always wins |
| `@ConditionalOnProperty` | a property has a given value |
| `@ConditionalOnWebApplication` | it is a servlet/reactive web app |

4. Settings are bound to typed properties via `@ConfigurationProperties` (`server.port`, `spring.datasource.url`, …).

## Example: why a DataSource "just appears"

`DataSourceAutoConfiguration` is active because `spring-jdbc` is on the classpath; it reads `spring.datasource.*`; and it backs off if you declare your own `DataSource` bean.

## Debugging

- Run with `--debug` (or `debug=true`) to print the **conditions evaluation report** – which auto-configs matched and why.
- Exclude one: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`.
- `/actuator/conditions` and `/actuator/beans` show the same at runtime.

## Writing your own starter

Create an `@AutoConfiguration` class with conditional `@Bean`s, register it in the `.imports` file, and expose settings through `@ConfigurationProperties`.

# Walk through the lifecycle of an HTTP request in Spring Boot
@ theory | Intermediate | From the embedded Tomcat to DispatcherServlet, controller, service, repository and back.

![Spring Boot request lifecycle](diagram:spring-request)

## Step by step

1. **Embedded server (Tomcat)** accepts the connection and creates `HttpServletRequest/Response`.
2. The **filter chain** runs (Spring Security, CORS, logging). Filters are servlet-level and can short-circuit the request.
3. **DispatcherServlet** – the *front controller* – receives the request.
4. **HandlerMapping** finds the controller method that matches the URL and HTTP verb (`@GetMapping("/users/{id}")`).
5. **HandlerInterceptors** `preHandle` run.
6. **HandlerAdapter** resolves arguments (`@PathVariable`, `@RequestBody` – JSON deserialised by Jackson via `HttpMessageConverter`, `@Valid` validation).
7. The **controller** delegates to a **@Service**, which holds business logic and transaction boundaries, which calls a **@Repository** (Spring Data JPA → Hibernate → JDBC → DB).
8. The return value is serialised back to JSON by `HttpMessageConverter` (for `@RestController`), interceptors `postHandle`/`afterCompletion` run, and the response is sent.
9. Exceptions thrown anywhere are routed to `@ExceptionHandler` / `@ControllerAdvice`.

## Filter vs Interceptor

| Filter | Interceptor |
|---|---|
| Servlet spec, before DispatcherServlet | Spring MVC, after handler mapping |
| Works on raw request/response | Knows which handler (controller method) will run |
| Authentication, CORS, compression | Cross-cutting logic like auditing, locale |

## Layering rule

Controller = HTTP concerns only; Service = business rules + transactions; Repository = persistence. Never return JPA entities directly from controllers – use **DTOs**.

# Explain Inversion of Control, Dependency Injection and bean scopes
@ theory | Beginner | Why Spring creates your objects, constructor injection, and singleton vs prototype scope.

## IoC and DI

**Inversion of Control**: instead of your code creating and wiring its dependencies (`new PaymentService()`), the **Spring container** creates objects ("beans"), wires them and manages their lifecycle. **Dependency Injection** is how that happens.

```java
@Service
public class OrderService {
    private final PaymentGateway gateway;           // depends on an abstraction

    public OrderService(PaymentGateway gateway) {    // constructor injection
        this.gateway = gateway;
    }
}
```

## Types of injection

| Type | Verdict |
|---|---|
| **Constructor** | Preferred: immutable (`final`) fields, mandatory dependencies, easy unit testing without Spring. A single constructor needs no `@Autowired`. |
| Setter | For optional dependencies |
| Field (`@Autowired` on field) | Avoid: hides dependencies, can't be `final`, hard to test |

If two beans implement the same interface, disambiguate with `@Primary` or `@Qualifier("name")`.

## Bean scopes

| Scope | Meaning |
|---|---|
| **singleton** (default) | One instance per container. Must be stateless / thread safe |
| prototype | New instance every time it is requested |
| request / session | One per HTTP request / session (web apps) |

## Bean lifecycle

Instantiate → inject dependencies → `@PostConstruct` → ready → `@PreDestroy` on shutdown. Use these for init/cleanup rather than constructors that do heavy work.

## @Component vs @Service vs @Repository vs @Controller

All are stereotype annotations registering a bean. They add *meaning*: `@Repository` additionally translates persistence exceptions into Spring's `DataAccessException`; `@Controller`/`@RestController` mark web handlers.

# Coding: Build a REST API with validation and global exception handling
@ coding | Intermediate | A complete CRUD controller, DTO validation and a @RestControllerAdvice returning RFC 7807 errors.

## DTO with validation

```java
public record CreateUserRequest(
        @NotBlank String name,
        @Email @NotBlank String email,
        @Min(18) int age) {}

public record UserResponse(Long id, String name, String email) {}
```

## Entity and repository

```java
@Entity
public class User {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    private String name;
    @Column(unique = true) private String email;
    private int age;
    // getters / setters
}

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
}
```

## Service

```java
@Service
@RequiredArgsConstructor           // Lombok: generates the constructor
public class UserService {
    private final UserRepository repo;

    @Transactional
    public UserResponse create(CreateUserRequest r) {
        if (repo.existsByEmail(r.email()))
            throw new DuplicateResourceException("Email already registered: " + r.email());
        User u = new User();
        u.setName(r.name()); u.setEmail(r.email()); u.setAge(r.age());
        User saved = repo.save(u);
        return new UserResponse(saved.getId(), saved.getName(), saved.getEmail());
    }

    @Transactional(readOnly = true)
    public UserResponse get(Long id) {
        return repo.findById(id)
            .map(u -> new UserResponse(u.getId(), u.getName(), u.getEmail()))
            .orElseThrow(() -> new ResourceNotFoundException("User " + id + " not found"));
    }
}
```

## Controller

```java
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {
    private final UserService service;

    @PostMapping
    public ResponseEntity<UserResponse> create(@Valid @RequestBody CreateUserRequest req) {
        UserResponse created = service.create(req);
        URI location = URI.create("/api/users/" + created.id());
        return ResponseEntity.created(location).body(created);   // 201 + Location header
    }

    @GetMapping("/{id}")
    public UserResponse get(@PathVariable Long id) { return service.get(id); }
}
```

## Global exception handler

```java
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    ProblemDetail notFound(ResourceNotFoundException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(DuplicateResourceException.class)
    ProblemDetail conflict(DuplicateResourceException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail invalid(MethodArgumentNotValidException ex) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Validation failed");
        pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
            .collect(Collectors.toMap(FieldError::getField,
                     fe -> String.valueOf(fe.getDefaultMessage()), (a, b) -> a)));
        return pd;
    }
}
```

`ProblemDetail` (Spring 6 / Boot 3) implements **RFC 7807** `application/problem+json`.

> **Interview tip:** Mention correct status codes — 201 on create, 404, 409 for conflicts, 400 for validation — and that entities are never exposed directly.

# What is the N+1 problem in Spring Data JPA and how do you fix it?
@ theory | Intermediate | Why lazy loading causes hundreds of queries and the join-fetch / entity graph / batch fixes.

## The problem

```java
@Entity class Author {
    @Id Long id; String name;
    @OneToMany(mappedBy = "author") List<Book> books;   // LAZY by default
}

List<Author> authors = authorRepo.findAll();      // 1 query
for (Author a : authors)
    System.out.println(a.getBooks().size());      // +1 query PER author
```

For N authors you execute **1 + N** queries. With 1,000 rows that's 1,001 round trips — a classic production slowdown.

## Fixes

### 1. JOIN FETCH in JPQL

```java
@Query("select distinct a from Author a join fetch a.books")
List<Author> findAllWithBooks();
```

### 2. @EntityGraph (declarative, no JPQL)

```java
@EntityGraph(attributePaths = "books")
List<Author> findAll();
```

### 3. Batch fetching

`@BatchSize(size = 50)` or `hibernate.default_batch_fetch_size=50` loads collections for many parents with a single `IN (…)` query. Best when fetching *multiple* collections or when pagination is needed.

### 4. DTO projections

Select only the columns you need: `select new com.x.AuthorDto(a.name, count(b)) …`.

## Notes

- Don't "fix" it by switching to `FetchType.EAGER` — that makes *every* query eager and often worsens N+1.
- Fetching two `List` collections at once causes `MultipleBagFetchException` and a Cartesian product; use `Set`s or separate queries.
- JOIN FETCH with pagination triggers in-memory pagination (`HHH000104` warning) — use batch size instead.
- **Detect it**: enable `spring.jpa.show-sql=true`, use Hibernate statistics or tools like datasource-proxy.

# How does @Transactional work and what are its pitfalls?
@ theory | Advanced | Proxies, propagation, rollback rules and the self-invocation trap.

## How it works

Spring wraps your bean in an **AOP proxy**. When a method annotated with `@Transactional` is called *through the proxy*, the interceptor opens a transaction (via `PlatformTransactionManager`), calls your method, then **commits**, or **rolls back** on exception.

## Propagation (most common)

| Propagation | Behaviour |
|---|---|
| `REQUIRED` (default) | Join the existing transaction, or start one |
| `REQUIRES_NEW` | Suspend the current one and start an independent transaction (e.g. audit log that must persist even on failure) |
| `SUPPORTS` / `NOT_SUPPORTED` / `NEVER` | Optional / suspend / error if a tx exists |
| `MANDATORY` | Must already be inside a transaction |
| `NESTED` | Savepoint inside the current transaction |

## Isolation levels

`READ_COMMITTED` (typical default) prevents dirty reads; `REPEATABLE_READ` also prevents non-repeatable reads; `SERIALIZABLE` prevents phantom reads at a high cost.

## Pitfalls interviewers love

1. **Self-invocation** – calling `this.otherTxMethod()` inside the same class bypasses the proxy, so the annotation is ignored. Fix: move the method to another bean.
2. **Private/final methods** – proxies can't intercept them. Use `public` methods.
3. **Checked exceptions don't roll back** by default – only `RuntimeException` and `Error`. Use `@Transactional(rollbackFor = Exception.class)`.
4. **Swallowed exceptions** – catching the exception inside the method means the proxy never sees it, so it commits.
5. **LazyInitializationException** – accessing lazy associations after the transaction (and session) ended. Fetch what you need inside the transaction or use DTOs.
6. **Long transactions** – don't call remote HTTP services inside a transaction; it holds DB connections.
7. Use `@Transactional(readOnly = true)` for queries – enables optimisations.

# How do you manage configuration with profiles and application.yml?
@ theory | Beginner | Externalised config, profiles, @ConfigurationProperties and property precedence.

## application.yml

```yaml
server:
  port: 8080
spring:
  application:
    name: order-service
  datasource:
    url: jdbc:postgresql://localhost:5432/orders
    username: ${DB_USER:orders}
    password: ${DB_PASSWORD}      # injected from environment — never commit secrets
app:
  payment:
    timeout: 5s
    retries: 3
```

## Profiles

Create `application-dev.yml`, `application-prod.yml` and activate with `--spring.profiles.active=prod` or `SPRING_PROFILES_ACTIVE=prod`. Beans can be profile specific: `@Profile("dev")`.

## Property precedence (highest wins)

1. Command line arguments
2. Environment variables / system properties
3. `application-{profile}.yml`
4. `application.yml`
5. `@PropertySource` and defaults

This is why the same artifact runs everywhere: *build once, configure per environment* (12-factor).

## Type-safe binding

```java
@ConfigurationProperties(prefix = "app.payment")
public record PaymentProperties(Duration timeout, int retries) {}

@SpringBootApplication
@ConfigurationPropertiesScan
public class App { }
```

Prefer `@ConfigurationProperties` over scattered `@Value("${…}")` – it is validated, typed and IDE-friendly. In clouds use Spring Cloud Config, Kubernetes ConfigMaps/Secrets or AWS Secrets Manager for secrets.

# What is Spring Boot Actuator and how do you secure a REST API with JWT?
@ theory | Advanced | Health/metrics endpoints for production, plus the stateless JWT security flow.

## Actuator

Add `spring-boot-starter-actuator` to expose operational endpoints:

| Endpoint | Purpose |
|---|---|
| `/actuator/health` | Liveness/readiness for Kubernetes and load balancers |
| `/actuator/metrics` | JVM, HTTP, DB pool metrics (Micrometer → Prometheus/Grafana) |
| `/actuator/info`, `/env`, `/beans`, `/loggers` | Diagnostics and runtime log-level changes |

Only expose what you need: `management.endpoints.web.exposure.include=health,info,prometheus` and protect the rest.

## JWT authentication flow

1. Client POSTs credentials to `/auth/login`.
2. Server validates them and returns a signed **JWT** (header.payload.signature) containing the subject, roles and expiry.
3. Client sends `Authorization: Bearer <token>` on every request.
4. A **filter** validates the signature and expiry, builds an `Authentication` and puts it in the `SecurityContext`. No server session is stored → **stateless**, easy to scale horizontally.

## Spring Security 6 configuration

```java
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        return http
            .csrf(csrf -> csrf.disable())                       // stateless API using bearer tokens
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/auth/**", "/actuator/health").permitAll()
                .requestMatchers(HttpMethod.DELETE, "/api/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))   // validates JWTs for you
            .build();
    }

    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }
}
```

## Best practices

- Short-lived access tokens + refresh tokens; never store secrets in the payload (it's only Base64 encoded, not encrypted).
- Hash passwords with BCrypt/Argon2.
- Use HTTPS, validate `exp`, `iss`, `aud`, and keep signing keys outside the code.
