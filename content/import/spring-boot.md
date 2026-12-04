# What is component scanning?
@ theory | Beginner | Component scanning is an automatic mechanism in the Spring Framework that searches designated packages for annotated classes and registers them as Spring beans  | Spring Framework

Component scanning is an automatic mechanism in the Spring Framework that searches designated packages for annotated classes and registers them as Spring beans in the application context

# How does Spring resolve dependencies?
@ theory | Beginner | Spring Boot simplifies dependency management by using a centralized version management system that removes the need for developers to manually configure and align compatible library versions. | Spring Framework

Spring Boot simplifies dependency management by using a centralized version management system that removes the need for developers to manually configure and align compatible library versions. [[1](https://www.geeksforgeeks.org/springboot/spring-boot-dependency-management/)]

It achieves this through two core mechanisms: **BOM (Bill of Materials)** and **Starter Dependencies**.

# Circular dependency in Spring?
@ theory | Intermediate | A circular dependency in Spring occurs when two or more beans depend on each other, creating a closed loop (e.g., Bean A → Bean B → Bean A). | Spring Framework

A **circular dependency** in Spring occurs when two or more beans depend on each other, creating a closed loop (e.g., Bean A → Bean B → Bean A). [[1](https://www.geeksforgeeks.org/java/circular-dependencies-in-spring/),[ 2](https://learncodewithdurgesh.com/tutorials/spring-boot-tutorials/circular-dependency-in-spring-boot)]

When this happens—especially during constructor injection—Spring cannot determine which bean to instantiate first. As a result, the application fails to start and throws a **BeanCurrentlyInCreationException**. Starting with **Spring Boot 2.6**, circular dependencies are **prohibited by default** to enforce fail-fast behavior. [[1](https://medium.com/@kasib/circular-dependency-in-spring-boot-49a661e0dea8),[ 2](https://www.linkedin.com/pulse/circular-dependencies-spring-boot-terala-chittibabu-2yqnc),[ 3](https://oneuptime.com/blog/post/2025-12-22-spring-circular-reference-errors/view),[ 4](https://www.geeksforgeeks.org/java/circular-dependencies-in-spring/),[ 5](https://learncodewithdurgesh.com/tutorials/spring-boot-tutorials/circular-dependency-in-spring-boot)]

# Spring AOP?
@ theory | Beginner | Spring AOP allows you to add behavior around method execution without modifying the method's business logic. | Spring Framework

Spring AOP allows you to add behavior around method execution without modifying the method's business logic.

Imagine you have 100 service methods. You want to log the execution time of every method.

Without AOP, you might write logging code in every method. With AOP, you define the logging behavior once and apply it to the methods that match your rules.

# What are proxies?
@ theory | Beginner | In Aspect-Oriented Programming (AOP), a proxy is a wrapper object that sits between a client and the real target object. | Spring Framework

In Aspect-Oriented Programming (AOP), a **proxy** is a wrapper object that sits between a client and the real target object. Instead of calling the business logic directly, the client interacts with the proxy. The proxy intercepts method calls to execute cross-cutting concerns (such as logging, security, or transactions) before or after delegating the call to the actual target method

# JDK dynamic proxy vs CGLIB?
@ theory | Intermediate | JDK Dynamic Proxies (Default for Interface-Based Beans) Built directly into the Java Reflection API (java.lang.reflect.Proxy). | Spring Framework

**JDK Dynamic Proxies (Default for Interface-Based Beans)**

1.  Built directly into the Java Reflection API (java.lang.reflect.Proxy).
2.  The target object **must implement an interface**.
3.  The proxy implements the same interface(s) and intercepts method calls via an InvocationHandler. [[1](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html),[ 2](https://vrnsky.medium.com/spring-aop-under-the-hood-how-proxies-work-9499fec7f0a2),[ 3](https://bravenewgeek.com/proxies-why-theyre-useful-and-how-theyre-implemented/),[ 4](https://www.youtube.com/watch?v=vmM0-DPZKhs&t=2)]

**CGLIB Proxies (Default for Class-Based Beans or No Interface)**

1.  Used when the target object does not implement any interface.
2.  Creates a **runtime subclass** of the target class and overrides its methods to inject the advice.
3.  Cannot proxy final classes or final methods. [[1](https://www.youtube.com/watch?v=vmM0-DPZKhs&t=2),[ 2](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html),[ 3](https://vrnsky.medium.com/spring-aop-under-the-hood-how-proxies-work-9499fec7f0a2),[ 4](https://jcs.ep.jhu.edu/legacy-ejava-springboot/coursedocs/content/html_single/aop-notes.html)]

# What is Aspect?
@ theory | Beginner | A module containing cross-cutting logic, such as logging | Spring Framework

A module containing cross-cutting logic, such as logging

# Advice types?
@ theory | Beginner | Advice types? | Spring Framework

```java
@Before — runs before the target method.
@After — runs after the method completes, whether normally or exceptionally.
@AfterReturning — runs after successful completion.
@AfterThrowing — runs when the method throws an exception.
@Around — wraps the method invocation and can control whether and when it proceeds.
```

# Pointcut?
@ theory | Intermediate | A pointcut is a predicate or an expression in[ Aspect-Oriented Programming (AOP)](https://en.wikipedia.org/wiki/Aspect-oriented_programming) that matches specif | Spring Framework

A **pointcut** is a predicate or an expression in[ Aspect-Oriented Programming (AOP)](https://en.wikipedia.org/wiki/Aspect-oriented_programming) that matches specific join points (points in the execution flow of a program, such as method executions). [[1](https://stackoverflow.com/questions/15447397/spring-aop-whats-the-difference-between-joinpoint-and-pointcut),[ 2](https://en.wikipedia.org/wiki/Pointcut),[ 3](https://dev.to/anh_trntun_4732cf3d299/what-is-the-difference-between-joint-point-and-point-cuts-in-spring-aop-156h)]

It tells the AOP framework *where* and *when* to run extra code known as **advice** (such as logging, security checks, or transaction management) without modifying the actual business logic.

```java
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.aspectj.lang.annotation.Pointcut;
@Aspect
public class LoggingAspect {
    // Define a reusable pointcut
    @Pointcut("execution(* com.example.service.*.*(..))")
    public void serviceLayerMethods() {}
    // Apply advice before the pointcut matches
    @Before("serviceLayerMethods()")
    public void logBeforeServiceMethod() {
        System.out.println("Executing method in service layer...");
    }
}
```

# What does @SpringBootApplication contain?
@ theory | Beginner | What does @SpringBootApplication contain? | Spring Boot

```java
@SpringBootConfiguration
@EnableAutoConfiguration
@ComponentScan
```

# Auto-configuration?
@ theory | Beginner | Auto-configuration is a feature that automatically sets up software, hardware, or network components without manual intervention. | Spring Boot

**Auto-configuration** is a feature that automatically sets up software, hardware, or network components without manual intervention.

# Starter dependencies?
@ theory | Beginner | Spring Boot starters are pre-configured dependency descriptors that bundle related libraries together to simplify project setup and manage versions automatically. | Spring Boot

Spring Boot starters are pre-configured dependency descriptors that bundle related libraries together to simplify project setup and manage versions automatically. You add a single starter instead of tracking and declaring dozens of individual libraries.

# Spring Boot Actuator?
@ theory | Intermediate | Spring Boot Actuator is a subproject of[ Spring Boot](https://spring.io/guides/gs/actuator-service) that provides production-ready features to help you monitor, audit, and manage your application. | Spring Boot

**Spring Boot Actuator** is a subproject of[ Spring Boot](https://spring.io/guides/gs/actuator-service) that provides production-ready features to help you monitor, audit, and manage your application. It exposes critical runtime information over **HTTP endpoints** or **JMX** with minimal

| **Endpoint ID** | **Description** | **Default Status** |
| :-: | :-: | :-: |
| **/health** | Shows application health status (UP, DOWN) and infrastructure health (DB, disk space). | **Exposed by default** |
| **/metrics** | Exposes OS and JVM metrics (CPU usage, memory usage, thread counts). | Hidden (Must expose) |
| **/env** | Displays environment properties and active Spring profiles. | Hidden (Sensitive) |
| **/loggers** | Shows and dynamic modifies logging levels without restarting the app. | Hidden (Must expose) |
| **/beans** | Returns a complete list of all configured Spring beans. | Hidden (Must expose) |
| **/threaddump** | Performs a thread dump to diagnose thread locks or concurrency issues. | Hidden (Must expose) |
| **/heapdump** | Generates and downloads a JVM heap dump file for memory analysis. | Hidden (Sensitive) |

# Profiles?
@ theory | Intermediate | Spring Boot Profiles provide a core mechanism to segregate parts of your application configuration and make it available only in specific environments. | Spring Boot

**Spring Boot Profiles** provide a core mechanism to segregate parts of your application configuration and make it available only in specific environments. This allows you to use the same application code but switch out databases, credentials, logging levels, and bean behaviors seamlessly between environments like **Development (dev)**, **Testing (test)**, and **Production (prod**

1.  application.properties vs application.yml?
2.  Externalized configuration?

Externalized configuration means keeping configuration separate from application code so that the same packaged application can run in different environments.

For example, development, UAT, and production might use different database URLs, credentials, API endpoints, and logging levels.

# @Value vs @ConfigurationProperties?
@ theory | Beginner | Both can inject configuration, but @ConfigurationProperties is generally better for groups of related settings. | Spring Boot

Both can inject configuration, but @ConfigurationProperties is generally better for groups of related settings.

```java
@ConfigurationProperties(prefix = "payment")
@Value("${payment.timeout}")
```

# How do you handle globa lexceptions?
@ theory | Beginner | I use @RestControllerAdvice with @ExceptionHandler methods to handle exceptions centrally and return consistent error responses. | Spring Boot

I use @RestControllerAdvice with @ExceptionHandler methods to handle exceptions centrally and return consistent error responses.

# @ControllerAdvice vs @RestControllerAdvice?
@ theory | Beginner | Both support cross-cutting controller concerns, including centralized exception handling. | Spring Boot

Both support cross-cutting controller concerns, including centralized exception handling.

```java
@ControllerAdvice applies advice across controllers. Handler methods can return view names or response bodies, depending on their annotations and configuration.
@RestControllerAdvice is effectively @ControllerAdvice combined with @ResponseBody, making it convenient for REST APIs returning JSON.
```

# How do you implement validation?
@ theory | Beginner | @Valid vs @Validated? How do you implement pagination? | Spring Boot

1.  @Valid vs @Validated?
2.  How do you implement pagination?
3.  How do you implement API versioning?
4.  How do you secure REST APIs?
5.  How do you handle CORS?
6.  How do you handle file uploads?
7.  How do you configure multiple databases?
8.  How do you create scheduled jobs?
9.  How do you prevent duplicate scheduled-job execution?

# What is @Transactional?
@ theory | Beginner | It’s Spring’s declarative transaction annotation. | Transactions

It’s Spring’s declarative transaction annotation. When a method annotated with it is called, Spring:

1.  Opens a transaction, or joins an existing one.
2.  Runs the method.
3.  Commits if the method finishes normally, or rolls back if it throws a qualifying exception.

It works through **AOP proxies**. The caller actually talks to a proxy, and the proxy wraps the real method call with begin/commit/rollback logic using a PlatformTransactionManager, such as DataSourceTransactionManager or JpaTransactionManager.

# Where should @Transactional be placed?
@ theory | Beginner | On the service layer. A service method represents one business unit of work, which may span several repository calls. | Transactions

- **On the service layer.** A service method represents one business unit of work, which may span several repository calls.
- **On public methods**, or at class level to apply to all public methods. A method-level annotation overrides the class-level one.
- **On the concrete class rather than the interface.** Interface annotations only work with JDK dynamic proxies and are easy to get wrong.
- **Not on controllers or repositories**, as a rule. Spring Data repositories are already transactional per method.
- **Use** **@Transactional(readOnly = true)** **for query methods.** It lets Hibernate skip dirty checking and lets some drivers optimize.

# What is rollback?
@ theory | Beginner | Rollback undoes every change made within the current transaction and returns the database to its state before the transaction began. | Transactions

Rollback undoes every change made within the current transaction and returns the database to its state before the transaction began. In Spring, rollback is triggered by:

- an exception that matches the rollback rules, or
- an explicit call: TransactionAspectSupport.currentTransactionStatus().setRollbackOnly().

# Checked vs unchecked exception rollback?
@ theory | Beginner | By default: The reasoning is that a checked exception is treated as an expected business outcome, not a system failure. | Transactions

By default:

| **Exception type** | **Default behavior** |
| :-: | :-: |
| RuntimeException (unchecked) | **Rollback** |
| Error | **Rollback** |
| Checked Exception (e.g. IOException, custom checked) | **Commit** |

The reasoning is that a checked exception is treated as an expected business outcome, not a system failure. This catches a lot of people out: throwing a custom checked InsufficientFundsException will **commit** the partial work unless you configure otherwise.

# rollbackFor?
@ theory | Beginner | It overrides the default rules so the listed exceptions also cause a rollback: Many teams use rollbackFor = Exception.class as a standard on service classes. | Transactions

It overrides the default rules so the listed exceptions also cause a rollback:

```java
@Transactional(rollbackFor = Exception.class)            // roll back on everything
@Transactional(rollbackFor = InsufficientFundsException.class)
@Transactional(noRollbackFor = DuplicateWarningException.class) // the opposite
```

Many teams use rollbackFor = Exception.class as a standard on service classes.

**Important caveat:** if you catch the exception inside the method and don’t rethrow it, Spring never sees it, so nothing rolls back.

# Transaction propagation?
@ theory | Intermediate | Propagation defines what happens when a transactional method is called while a transaction may already exist. | Transactions

Propagation defines what happens when a transactional method is called while a transaction may already exist.

| **Propagation** | **Behavior** |
| :-: | :-: |
| REQUIRED (default) | Join the existing transaction, or create a new one |
| REQUIRES\_NEW | Always start a new transaction and suspend the existing one |
| SUPPORTS | Join if one exists, otherwise run non-transactionally |
| NOT\_SUPPORTED | Suspend any existing transaction and run without one |
| MANDATORY | Must run inside an existing transaction, else throw an exception |
| NEVER | Must not run inside a transaction, else throw an exception |
| NESTED | Create a savepoint inside the existing transaction; an inner rollback only goes back to the savepoint (JDBC only, not JPA) |

# REQUIRED vs REQUIRES_NEW?
@ theory | Intermediate | REQUIRED: Inner and outer methods share one physical transaction. | Transactions

**REQUIRED:**

- Inner and outer methods share **one physical transaction**.
- If the inner method throws, the whole transaction is marked rollback-only.
- If the outer method catches that exception and tries to commit, you get UnexpectedRollbackException.

**REQUIRES_NEW:**

- The inner method gets its **own independent transaction**, and the outer one is suspended.
- The inner transaction commits or rolls back on its own, regardless of what the outer one does later.

Classic use case for REQUIRES_NEW: **audit logging**. You want the audit record saved even if the main business transaction fails.

```java
@Transactional
public void processPayment(...) {
    try { paymentService.charge(...); }
    catch (Exception e) { auditService.logFailure(...); throw e; }
}
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void logFailure(...) { auditRepo.save(...); } // survives the outer rollback
```

Trade-off: REQUIRES_NEW uses a second DB connection, so heavy use can exhaust the connection pool.

# Transaction isolation levels?
@ theory | Intermediate | Isolation controls how visible concurrent transactions’ changes are to each other. | Transactions

Isolation controls how visible concurrent transactions’ changes are to each other.

| **Level** | **Dirty read** | **Non-repeatable read** | **Phantom read** |
| :-: | :-: | :-: | :-: |
| READ\_UNCOMMITTED | Possible | Possible | Possible |
| READ\_COMMITTED | Prevented | Possible | Possible |
| REPEATABLE\_READ | Prevented | Prevented | Possible\* |
| SERIALIZABLE | Prevented | Prevented | Prevented |

*MySQL InnoDB largely prevents phantom reads at REPEATABLE_READ by using gap locks.

```java
@Transactional(isolation = Isolation.READ_COMMITTED)
```

Isolation.DEFAULT uses the database’s own default:

- **Oracle:** READ_COMMITTED. Oracle only supports READ_COMMITTED and SERIALIZABLE (plus a read-only mode). Asking for REPEATABLE_READ on Oracle throws an error.
- **PostgreSQL:** READ_COMMITTED.
- **MySQL InnoDB:** REPEATABLE_READ.

Higher isolation means more consistency but less concurrency (more locking or serialization failures).

# Dirty read?
@ theory | Beginner | Reading data another transaction has written but not yet committed. | Transactions

Reading data another transaction has written but **not yet committed**.

Example: T1 updates a balance to 500 without committing. T2 reads 500. T1 then rolls back, so T2 acted on a value that never officially existed.

Prevented at READ_COMMITTED and above.

# Non-repeatable read?
@ theory | Beginner | Reading the same row twice in one transaction and getting different values, because another transaction updated and committed that row in between. | Transactions

Reading the **same row twice** in one transaction and getting **different values**, because another transaction updated and committed that row in between.

Example: T1 reads balance = 1000. T2 updates it to 800 and commits. T1 reads again and gets 800.

Prevented at REPEATABLE_READ and above.

# Phantom read?
@ theory | Beginner | Running the same query twice and getting a different set of rows, because another transaction inserted or deleted matching rows and committed in between. | Transactions

Running the **same query twice** and getting a **different set of rows**, because another transaction inserted or deleted matching rows and committed in between.

Example: T1 runs SELECT * FROM loans WHERE status='PENDING' and gets 5 rows. T2 inserts a pending loan and commits. T1 runs the query again and gets 6 rows.

The key distinction: a non-repeatable read is about **an existing row changing**, while a phantom read is about **rows appearing or disappearing**. Fully prevented at SERIALIZABLE.

# Self-invocation problem with @Transactional?
@ theory | Intermediate | When a method calls another @Transactional method in the same class, the call goes through this, not through the Spring proxy. | Transactions

When a method calls another @Transactional method **in the same class**, the call goes through this, not through the Spring proxy. So the annotation on the called method is **silently ignored**.

```java
@Service
public class OrderService {
    public void placeOrder() {
        saveOrder();   // calls this.saveOrder(), which bypasses the proxy, so no transaction
    }
    @Transactional
    public void saveOrder() { ... }
}
```

This also breaks REQUIRES_NEW on internal calls, which is a common source of bugs.

Fixes, roughly in order of preference:

- **Move the method into a separate bean.** This is the cleanest fix.
- **Use** **TransactionTemplate** for programmatic control.
- **Inject the bean into itself** (@Lazy @Autowired OrderService self; then call self.saveOrder()).
- **Switch to AspectJ weaving** (@EnableTransactionManagement(mode = AdviceMode.ASPECTJ)).

# What happens if @Transactional is on a private method?
@ theory | Beginner | With the default proxy-based AOP, it’s ignored. | Transactions

With the default proxy-based AOP, **it’s ignored**. There’s no error or warning; the method simply runs without a transaction. Proxies can’t intercept private methods.

In Spring 5.x and earlier, only **public** methods were supported.

Since Spring 6.0, class-based (CGLIB) proxies also support **protected and package-private** methods. **Private methods still never work.**

Only AspectJ weaving can make @Transactional work on private methods.

# Can you use @Transactional on a controller?
@ theory | Beginner | Technically yes, since controllers are Spring beans and can be proxied. | Transactions

**Technically yes**, since controllers are Spring beans and can be proxied. But it’s **bad practice** because:

- **Transactions stay open longer**, including during request parsing and response serialization, so DB connections are held longer.
- **Business logic leaks into the web layer**, and transaction boundaries become hard to reason about.
- **Reuse suffers.** Batch jobs, schedulers, and message listeners can’t reuse the same transactional logic.
- **Lazy-loading issues get hidden** that should be solved properly, for example with DTO projections or fetch joins.

Keep transactions in the service layer.

# Distributed transactions?
@ theory | Intermediate | A distributed transaction spans multiple resources: two databases, or a database plus a message broker, or several microservices each with its own DB. | Transactions

A distributed transaction spans **multiple resources**: two databases, or a database plus a message broker, or several microservices each with its own DB. A local @Transactional only covers one resource, through one transaction manager.

The approaches:

**XA/JTA with two-phase commit:** strong consistency, but it is tightly coupled and slow. Uses a JTA manager such as Atomikos or Narayana.

**Saga pattern:** eventual consistency through local transactions plus compensating actions. This is the standard choice in microservices.

**Transactional Outbox:** write the business data and an “event to publish” row in the same local transaction. A relay (a poller, or CDC with Debezium) then publishes the event to Kafka reliably. This avoids the dual-write problem.

# Two-phase commit?
@ theory | Intermediate | A protocol in which a coordinator makes all participants commit atomically. | Transactions

A protocol in which a **coordinator** makes all participants commit atomically.

1.  **Prepare (voting) phase:** the coordinator asks each participant “can you commit?” Each participant does the work, writes to its log, locks its resources, and votes yes or no.
2.  **Commit phase:** if everyone voted yes, the coordinator tells all participants to commit. If anyone voted no, it tells all participants to roll back.

Downsides:

- **Blocking:** if the coordinator crashes after the prepare phase, participants hold their locks indefinitely.
- **Latency:** each transaction needs extra network round trips.
- **Single point of failure** at the coordinator.
- **Limited support:** it requires XA-capable resources, and most modern systems (Kafka, NoSQL stores, REST services) don’t support XA.

This is why 2PC is rarely used across microservices.

# Saga pattern?
@ theory | Intermediate | A saga breaks a distributed transaction into a sequence of local transactions, one per service. | Transactions

A saga breaks a distributed transaction into a **sequence of local transactions**, one per service. Each step commits locally. If a later step fails, **compensating transactions** undo the earlier steps in reverse order.

Example, a loan disbursement flow:

1.  Reserve the limit. Compensation: release the limit.
2.  Debit the source account. Compensation: credit it back.
3.  Credit the beneficiary. If this fails, run compensation 2, then compensation 1.

There are two coordination styles:

- **Choreography:** each service publishes events and the next service reacts to them. There is no central controller.

- Simple to start with.
- Hard to trace and debug as the number of steps grows.
- **Orchestration:** a central orchestrator tells each service what to do and handles failures. Tools include Camunda, Temporal, and Axon.

- Clearer flow, easier monitoring.
- Adds a central component.

Key points to mention in an interview:

- **Sagas give eventual consistency, not isolation.** Intermediate states are visible to other transactions, so you often need semantic locks or “PENDING” statuses.
- **Compensations must be idempotent and retryable.**
- **Pair sagas with the Outbox pattern** so that publishing events is reliable.
