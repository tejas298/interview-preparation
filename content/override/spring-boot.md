# What is component scanning?
@ theory | Beginner | How Spring finds @Component, @Service, @Repository and @Controller classes on the classpath and registers them as beans, without any XML or @Bean methods.

## Short answer

**Component scanning** is the process where Spring searches one or more base packages for classes annotated with a *stereotype annotation* and registers each of them as a **bean definition** in the application context. It is what lets you write `@Service` on a class and then simply inject it elsewhere — you never call `new` or declare the bean by hand.

## What gets detected

| Annotation | Meaning |
|---|---|
| `@Component` | Generic Spring-managed component |
| `@Service` | Business logic layer (same behaviour as `@Component`, adds intent) |
| `@Repository` | Persistence layer; also translates persistence exceptions to `DataAccessException` |
| `@Controller` / `@RestController` | Web layer handlers |
| `@Configuration` | Class containing `@Bean` methods (itself a `@Component`) |

Any custom annotation that is *meta-annotated* with `@Component` is detected too.

## How to enable it

```java
@Configuration
@ComponentScan(basePackages = "com.example.shop")     // classic Spring
public class AppConfig { }

@SpringBootApplication                                  // Spring Boot: scans the package of this class
public class ShopApplication {                          // and all of its sub-packages
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

`@SpringBootApplication` already contains `@ComponentScan`, so **the main class must sit in the root package** of your application (`com.example.shop`). Classes in `com.example.other` would *not* be found.

## What happens at startup

1. Spring walks the classpath of the base packages and reads the **class metadata** (using ASM bytecode reading, so classes are not loaded yet).
2. For each class carrying a stereotype annotation it creates a `BeanDefinition`.
3. The default bean name is the class name with a lowercase first letter (`OrderService` → `orderService`). Override it with `@Service("orders")`.
4. Later, the container instantiates the beans, injects their dependencies and runs lifecycle callbacks.

## Filtering and customising

```java
@ComponentScan(
    basePackages = "com.example",
    excludeFilters = @ComponentScan.Filter(type = FilterType.ANNOTATION, classes = Deprecated.class))
```

You can also scan multiple packages or use `basePackageClasses = OrderService.class` for a refactor-safe, type-safe alternative to string package names.

## Common problems

- **`NoSuchBeanDefinitionException`** – the class is outside the scanned packages or lacks a stereotype annotation.
- **Slow startup** – scanning a huge base package (e.g. `com`) forces Spring to read thousands of classes. Keep it narrow.
- **Duplicate bean names** – two classes with the same simple name in different packages clash; give one an explicit name.

## Component scanning vs `@Bean`

Use component scanning for **your own classes**. Use `@Bean` methods inside a `@Configuration` class for **third-party classes** you cannot annotate (e.g. `ObjectMapper`, `RestClient`) or when construction needs custom logic.

# How does Spring resolve dependencies?
@ theory | Intermediate | The autowiring algorithm: match by type, narrow with @Primary and @Qualifier, then fall back to the parameter name — plus the errors you see when it fails.

## The idea

When Spring creates a bean it must supply every dependency that bean declares (constructor parameters, setters or fields). This is **dependency injection**, and the container performs it through **autowiring**.

```java
@Service
public class OrderService {
    private final PaymentGateway gateway;          // dependency declared as a type
    public OrderService(PaymentGateway gateway) {   // Spring finds a matching bean and passes it in
        this.gateway = gateway;
    }
}
```

## The resolution algorithm

1. **Collect candidates by type.** Spring looks for every bean whose type is assignable to the requested type (`PaymentGateway` and all its implementations).
2. **Exactly one candidate?** It is injected. Done.
3. **No candidate?** If the dependency is required → `NoSuchBeanDefinitionException`. If it is `Optional<T>`, `@Nullable` or `@Autowired(required = false)`, `null`/empty is injected.
4. **More than one candidate?** Spring narrows them in this order:
   - a candidate marked **`@Primary`** wins;
   - otherwise the one matching an explicit **`@Qualifier("name")`**;
   - otherwise the candidate whose **bean name equals the parameter or field name**;
   - still ambiguous → `NoUniqueBeanDefinitionException`.

```java
@Component @Primary class StripeGateway implements PaymentGateway { }
@Component("paypal") class PayPalGateway implements PaymentGateway { }

@Service
class CheckoutService {
    CheckoutService(PaymentGateway gateway,                       // gets StripeGateway (@Primary)
                    @Qualifier("paypal") PaymentGateway backup) { } // gets PayPalGateway
}
```

## Injecting several beans at once

```java
@Service
class NotificationService {
    private final List<Notifier> notifiers;            // every Notifier bean, ordered by @Order
    private final Map<String, Notifier> byName;        // bean name -> bean
    NotificationService(List<Notifier> notifiers, Map<String, Notifier> byName) { ... }
}
```

This is the standard way to implement the **strategy pattern** in Spring.

## Constructor selection

If a class has **one constructor**, Spring uses it automatically (no `@Autowired` needed since Spring 4.3). With several constructors mark the one to use with `@Autowired`.

## Lazy and optional dependencies

- `@Lazy` on the injection point injects a lazy-resolution proxy — also used to break cycles.
- `ObjectProvider<T>` lets you fetch the dependency on demand (`provider.getIfAvailable()`).

## Typical errors

| Error | Cause | Fix |
|---|---|---|
| `NoSuchBeanDefinitionException` | No bean of that type | Add stereotype annotation, `@Bean`, or fix component scan |
| `NoUniqueBeanDefinitionException` | Several candidates | `@Primary` or `@Qualifier` |
| `BeanCurrentlyInCreationException` | Circular dependency | See the circular-dependency question |

> **Not to be confused with** *Maven/Gradle dependency management*: Spring Boot also manages **library versions** with a BOM (`spring-boot-dependencies`) and starters — see the Starter dependencies question.

# Circular dependency in Spring?
@ theory | Intermediate | What a circular dependency is, why constructor injection fails, how Spring tolerated setter-injection cycles, why Boot 2.6+ forbids them and the right ways to fix one.

## What it is

A circular dependency exists when beans depend on each other in a loop: **A needs B, and B needs A** (or a longer chain A → B → C → A).

```java
@Service
class OrderService {
    private final InvoiceService invoiceService;
    OrderService(InvoiceService invoiceService) { this.invoiceService = invoiceService; }
}

@Service
class InvoiceService {
    private final OrderService orderService;
    InvoiceService(OrderService orderService) { this.orderService = orderService; }
}
```

To create `OrderService`, Spring needs a finished `InvoiceService`; to create that it needs a finished `OrderService` — neither can be built first.

## What happens

With **constructor injection** the application fails at startup:

```text
BeanCurrentlyInCreationException: Error creating bean with name 'orderService':
Requested bean is currently in creation: Is there an unresolvable circular reference?
```

Since **Spring Boot 2.6**, circular references are **prohibited by default** (even for setter/field injection) so the problem shows up immediately instead of hiding a design smell. You can re-enable them with `spring.main.allow-circular-references=true` — but treat that as a temporary workaround.

## How Spring used to tolerate setter/field cycles

For singleton beans Spring keeps three internal caches (finished singletons, early singleton references, singleton factories). It can expose a *partially created* bean early, so `A` gets a reference to the not-yet-initialised `B`, and `B` is completed afterwards. This does **not** work for constructor injection or prototype scope, and it can expose half-initialised objects.

## How to fix it

| Fix | How | Verdict |
|---|---|---|
| **Redesign** | Extract the shared logic into a third bean `C` that both `A` and `B` use | Best — removes the cycle |
| **Events** | `A` publishes an `ApplicationEvent`; `B` listens, so `A` doesn't call `B` | Great for decoupling |
| **Move the dependency** | Pass the data as method arguments instead of injecting the bean | Simple |
| `@Lazy` on one injection point | Injects a lazy proxy resolved on first use | Quick fix |
| `ObjectProvider<B>` | Fetch `B` only when needed | Explicit and clear |
| Setter injection + allow-circular-references | Legacy behaviour | Avoid |

```java
@Service
class OrderService {
    private final InvoiceService invoiceService;
    OrderService(@Lazy InvoiceService invoiceService) {   // breaks the creation-time cycle
        this.invoiceService = invoiceService;
    }
}
```

## Interview tip

A cycle is almost always a **layering problem** (two services knowing too much about each other). Say that `@Lazy` is a tourniquet and the real fix is to separate responsibilities.

# Spring AOP?
@ theory | Intermediate | Aspect-oriented programming in Spring: core terminology, a working @Around timing aspect, what Spring uses it for internally and its limitations.

## The problem AOP solves

Some concerns cut across many classes: logging, security checks, transactions, caching, auditing, metrics. Without AOP you copy that code into every method, which clutters the business logic and is easy to forget.

**Aspect-Oriented Programming** lets you write that logic **once** (an *aspect*) and declare *where* it applies (a *pointcut*). Spring applies it at runtime by wrapping beans in **proxies**.

## Core terminology

| Term | Meaning | Example |
|---|---|---|
| **Aspect** | A class holding cross-cutting logic | `LoggingAspect` |
| **Join point** | A point during execution where an aspect *could* run. In Spring AOP: **always a method execution** | `OrderService.placeOrder()` |
| **Pointcut** | Expression selecting which join points | `execution(* com.example.service..*(..))` |
| **Advice** | The code to run, and when | `@Before`, `@Around`, … |
| **Target** | The real object being advised | the actual `OrderService` |
| **Proxy** | The wrapper Spring creates around the target | CGLIB subclass |
| **Weaving** | Linking aspects to targets (Spring does it at runtime via proxies) | |

## Example: measure execution time of every service method

```java
@Aspect
@Component
public class TimingAspect {

    private static final Logger log = LoggerFactory.getLogger(TimingAspect.class);

    @Around("execution(* com.example.service..*(..))")
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long start = System.nanoTime();
        try {
            return pjp.proceed();                     // call the real method
        } finally {
            long ms = (System.nanoTime() - start) / 1_000_000;
            log.info("{} took {} ms", pjp.getSignature().toShortString(), ms);
        }
    }
}
```

In Spring Boot add `spring-boot-starter-aop`; auto-configuration enables `@EnableAspectJAutoProxy` for you. None of the 100 service methods had to change.

## Where Spring uses AOP itself

`@Transactional`, `@Cacheable`, `@Async`, `@Retryable`, `@PreAuthorize`/method security, `@Validated` method validation — all are implemented as advice applied through proxies.

## Spring AOP vs AspectJ

| | Spring AOP | AspectJ |
|---|---|---|
| Weaving | Runtime proxies | Compile-time / load-time bytecode weaving |
| Join points | Public method calls on Spring beans | Methods, constructors, field access, static init… |
| Setup | Trivial | Needs a weaver/agent |
| Performance | Small proxy overhead | Faster, no proxies |

## Limitations to mention

- Works only on **Spring-managed beans** and (by default) **public method calls coming through the proxy**.
- **Self-invocation** (`this.method()`) bypasses the proxy, so the advice does not run.
- `final` classes/methods cannot be proxied by CGLIB.

# What are proxies?
@ theory | Intermediate | What a proxy is, how Spring creates one for your beans, what that means for @Transactional and friends, and a minimal hand-written JDK proxy.

![A Spring proxy wraps the target bean and applies advice around each call](diagram:spring-proxy)

## Definition

A **proxy** is an object that stands in front of another object (the **target**) and exposes the same methods. Callers talk to the proxy; the proxy can run extra logic *before* and *after* delegating to the real method — or decide not to delegate at all.

## Why Spring uses them

Spring never changes your classes. To add behaviour such as transactions, caching or security it **replaces the bean in the container with a proxy**. Other beans that inject `OrderService` actually receive the proxy.

## How a bean becomes a proxy

1. The container creates and initialises your bean normally.
2. A `BeanPostProcessor` (`AnnotationAwareAspectJAutoProxyCreator`) checks whether any advisor/aspect matches the bean's methods (e.g. does it have `@Transactional`?).
3. If yes, it wraps the bean in a proxy and registers **the proxy** under the bean name.

You can see it in the class name:

```java
System.out.println(orderService.getClass());
// class com.example.OrderService$$SpringCGLIB$$0
```

## Writing a proxy by hand (JDK dynamic proxy)

```java
interface Greeter { String greet(String name); }

Greeter target = name -> "Hello " + name;

Greeter proxy = (Greeter) Proxy.newProxyInstance(
    Greeter.class.getClassLoader(),
    new Class<?>[] { Greeter.class },
    (p, method, args) -> {
        System.out.println("before " + method.getName());
        Object result = method.invoke(target, args);    // delegate to the real object
        System.out.println("after " + method.getName());
        return result;
    });

proxy.greet("Asha");     // before greet, after greet
```

Spring does the same thing, but driven by pointcuts and advice.

## Consequences you must know

- **Self-invocation bypasses the proxy** — `this.save()` inside the same class skips `@Transactional`.
- Only methods visible to the proxy are advised (public methods by default).
- `final` classes and methods cannot be overridden by CGLIB proxies.
- Injecting by concrete class when a JDK proxy is used causes a `ClassCastException` — inject the interface.
- Inside the bean, `this` is the target, not the proxy.

# JDK dynamic proxy vs CGLIB?
@ theory | Intermediate | The two proxy mechanisms Spring uses, a side-by-side comparison, which one Spring Boot picks by default and the limitations of each.

## The two mechanisms

**JDK dynamic proxy** – part of the Java standard library (`java.lang.reflect.Proxy`). It generates a class at runtime that **implements the same interfaces** as the target and forwards every call to an `InvocationHandler`.

**CGLIB proxy** – a bytecode library repackaged inside Spring (`org.springframework.cglib`). It generates a **runtime subclass of the target class** and overrides its methods to add the advice.

## Comparison

| | JDK dynamic proxy | CGLIB proxy |
|---|---|---|
| Requires an interface? | **Yes** | No |
| How it works | Implements the interface(s) | Subclasses the target class |
| Can proxy `final` class? | n/a | **No** |
| `final` methods | n/a | Not advised (call goes straight to the target) |
| Private methods | Not part of an interface | Not overridable → not advised |
| Injection type | Must inject by **interface** | Can inject by interface **or class** |
| Dependency | Built into the JDK | Bundled with Spring |

## What Spring does by default

- **Spring Framework (plain)** – uses a JDK proxy if the bean implements at least one interface, otherwise CGLIB.
- **Spring Boot 2.0+** – sets `spring.aop.proxy-target-class=true`, so **CGLIB is used by default** even when interfaces exist. This avoids surprises such as `ClassCastException` when you inject a class type.

```java
// JDK proxy only: the proxy is NOT an instance of OrderServiceImpl
@Autowired OrderServiceImpl service;     // ClassCastException / injection failure
@Autowired OrderService service;         // works

// Force the choice
@EnableAspectJAutoProxy(proxyTargetClass = true)     // always CGLIB
```

## Practical rules

- Don't make `@Transactional`/`@Cacheable` classes or methods `final` — the advice would silently not run.
- Keep a no-surprise design: depend on interfaces where it makes sense, but you don't need them just for proxying.
- Since Spring 4 CGLIB proxies use Objenesis, so the target constructor is **not** called twice.

# What is Aspect?
@ theory | Beginner | An aspect is a class that packages a cross-cutting concern (logging, security, auditing…) as advice plus the pointcuts that say where it applies.

## Definition

An **aspect** is a module that encapsulates a **cross-cutting concern** — behaviour needed in many places that does not belong to any single business class. In Spring it is a normal bean annotated with `@Aspect` that contains **pointcuts** (where) and **advice** (what and when).

## Anatomy of an aspect

```java
@Aspect                                   // marks the class as an aspect
@Component                                // makes it a Spring bean so it is picked up
@Order(1)                                 // optional: lower number = higher priority
public class AuditAspect {

    @Pointcut("@annotation(com.example.Audited)")      // WHERE: methods annotated with @Audited
    void auditedMethods() { }

    @AfterReturning(pointcut = "auditedMethods()", returning = "result")   // WHAT + WHEN
    void audit(JoinPoint jp, Object result) {
        log.info("User {} called {} -> {}", currentUser(), jp.getSignature().getName(), result);
    }
}
```

Usage is declarative; the business class stays clean:

```java
@Service
class AccountService {
    @Audited
    public Money withdraw(String accountId, Money amount) { ... }
}
```

## Typical aspects

| Concern | Aspect does |
|---|---|
| Logging | Log method entry/exit and arguments |
| Performance monitoring | Time method calls |
| Security | Check roles before method runs |
| Auditing | Record who did what |
| Transactions | Begin/commit/rollback around service methods |
| Retry / rate limiting | Re-run or throttle calls |

## Aspect vs advice vs pointcut

- **Aspect** = the whole module (class).
- **Pointcut** = *which* methods.
- **Advice** = *what code* runs and *when* relative to the method.

When several aspects apply to the same method, control their order with `@Order` or the `Ordered` interface.

# Advice types?
@ theory | Intermediate | The five kinds of AOP advice, when each one runs, what each can access, with a single example showing all of them and their execution order.

## The five advice types

| Annotation | Runs | Typical use | Can change result / stop call? |
|---|---|---|---|
| `@Before` | Before the method | Validation, auth checks, logging arguments | Can only stop it by throwing |
| `@AfterReturning` | After the method returns **normally** | Log or post-process the result | Can read the result (not replace it) |
| `@AfterThrowing` | After the method **throws** | Alerting, error logging | Can read the exception |
| `@After` (finally) | After the method, **always** (success or exception) | Cleanup | No |
| `@Around` | **Wraps** the method | Timing, caching, retry, transactions | **Yes** — decides whether to call `proceed()` and can alter the result |

## One aspect showing every type

```java
@Aspect
@Component
public class DemoAspect {

    @Pointcut("execution(* com.example.service.PaymentService.pay(..))")
    void pay() { }

    @Before("pay()")
    void before(JoinPoint jp) {
        log.info("BEFORE  args={}", Arrays.toString(jp.getArgs()));
    }

    @AfterReturning(pointcut = "pay()", returning = "receipt")
    void afterReturning(Object receipt) {
        log.info("RETURNED {}", receipt);
    }

    @AfterThrowing(pointcut = "pay()", throwing = "ex")
    void afterThrowing(Exception ex) {
        log.error("FAILED {}", ex.getMessage());
    }

    @After("pay()")
    void after() {
        log.info("AFTER (finally)");
    }

    @Around("pay()")
    Object around(ProceedingJoinPoint pjp) throws Throwable {
        log.info("AROUND start");
        Object result = pjp.proceed();            // forget this and the real method never runs!
        log.info("AROUND end");
        return result;
    }
}
```

## Execution order (Spring 5.2.7+)

For one aspect, a successful call runs:

`@Around` (before proceed) → `@Before` → **method** → `@AfterReturning` → `@After` → `@Around` (after proceed)

If the method throws: `@Around` → `@Before` → **method** → `@AfterThrowing` → `@After` → exception propagates through `@Around`.

## Choosing

Prefer the **least powerful** advice that does the job (`@Before` over `@Around`). Use `@Around` when you need to measure time, catch/retry, cache, or replace the return value. Always rethrow or return the value from `@Around`, or you will swallow exceptions or return `null` by accident.

# Pointcut?
@ theory | Intermediate | Pointcuts select the join points where advice applies; learn the designators (execution, within, @annotation, bean), how to read an expression and how to combine them.

## Definition

A **pointcut** is a predicate that **matches join points** — in Spring AOP, method executions. It answers *"where should this advice run?"*. A **join point** is the actual point in execution (a specific method call); the pointcut is the rule that selects some of them.

## Reading an `execution` expression

```text
execution( public  *  com.example.service.*Service.*  (..) )
           ^modifier ^return ^package + class pattern ^method ^args
```

| Part | Meaning |
|---|---|
| `public` | Optional modifier |
| `*` (return type) | Any return type |
| `com.example.service.*Service` | Any class ending in `Service` in that package |
| `.*` | Any method name |
| `(..)` | Any number/type of arguments |

Package wildcards: `com.example.service.*` = one level; `com.example.service..*` = this package **and sub-packages**.

## Common pointcut designators

| Designator | Matches | Example |
|---|---|---|
| `execution` | Method signature | `execution(* com.example..*Service.save*(..))` |
| `within` | All methods of types in a package/class | `within(com.example.web..*)` |
| `@annotation` | Methods annotated with X | `@annotation(com.example.Audited)` |
| `@within` | Methods of classes annotated with X | `@within(org.springframework.stereotype.Service)` |
| `args` | By argument type | `args(java.lang.String,..)` |
| `bean` | By bean name | `bean(*Repository)` |

## Combining

Use `&&`, `||` and `!`:

```java
@Aspect
@Component
public class LoggingAspect {

    @Pointcut("execution(* com.example.service..*(..))")
    public void serviceLayer() { }

    @Pointcut("@annotation(com.example.NoLog)")
    public void noLog() { }

    @Before("serviceLayer() && !noLog()")          // all service methods except the opted-out ones
    public void logBefore(JoinPoint jp) {
        System.out.println("Calling " + jp.getSignature().toShortString());
    }
}
```

Naming pointcuts (`serviceLayer()`) makes them **reusable** across aspects and easier to read than repeating long expressions.

## Tips

- Prefer **annotation-based** pointcuts for opt-in behaviour (clear and refactor-safe).
- Overly broad pointcuts (`execution(* *(..))`) advise everything and hurt startup time and performance.
- The `JoinPoint` argument gives you the signature, arguments and target; `ProceedingJoinPoint` (in `@Around`) adds `proceed()`.

# What does @SpringBootApplication contain?
@ theory | Beginner | The three annotations bundled in @SpringBootApplication, what each does and how to customise scanning and exclusions.

## It is a shortcut annotation

`@SpringBootApplication` is a **meta-annotation** that combines three annotations so a single line enables the whole Boot setup:

```java
@SpringBootConfiguration     // = @Configuration: this class can declare @Bean methods
@EnableAutoConfiguration     // turn on Spring Boot's auto-configuration
@ComponentScan               // scan this package and its sub-packages for components
public @interface SpringBootApplication { ... }
```

| Annotation | What it does |
|---|---|
| **`@SpringBootConfiguration`** | Specialised `@Configuration`; marks the primary configuration class (used by `@SpringBootTest` to find your app) |
| **`@EnableAutoConfiguration`** | Imports auto-configuration classes (web server, `DataSource`, Jackson, JPA…) that activate based on the classpath and your own beans |
| **`@ComponentScan`** | Detects `@Component`, `@Service`, `@Repository`, `@Controller` starting from the package of the annotated class |

## The usual main class

```java
package com.example.shop;                       // root package: everything below is scanned

@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

`SpringApplication.run` creates the `ApplicationContext`, runs auto-configuration, starts the embedded server (Tomcat by default) and publishes lifecycle events.

## Customising

```java
@SpringBootApplication(
    scanBasePackages = {"com.example.shop", "com.example.shared"},     // scan extra packages
    exclude = { DataSourceAutoConfiguration.class })                   // switch off an auto-config
public class ShopApplication { ... }
```

You can also use `excludeName`, or `spring.autoconfigure.exclude` in `application.yml`.

## Common mistakes

- **Main class in the default package** or deeper than your other packages → components are not found.
- Putting it in `com.example.shop.config` while controllers live in `com.example.shop.web` → they are outside its sub-packages and are missed.
- Splitting the three annotations is possible (e.g. in tests or when you need finer control), but rarely necessary.

# Auto-configuration?
@ theory | Beginner | What Spring Boot auto-configuration is, how conditions decide what is configured, how your own beans win, and how to see or disable it.

## Definition

**Auto-configuration** is Spring Boot's mechanism for **automatically creating and configuring beans based on what is on your classpath, what properties you set and what beans you already defined**. It is why adding `spring-boot-starter-web` gives you a running web server, `DispatcherServlet` and JSON support without writing any configuration.

> Full internals are in the in-depth guide: [How does Spring Boot auto-configuration work?](/topics/spring-boot/how-does-spring-boot-auto-configuration-work.html)

## How it works in four steps

1. `@SpringBootApplication` includes `@EnableAutoConfiguration`.
2. Boot reads the list of candidate classes from `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` inside the `spring-boot-autoconfigure` jar.
3. Each candidate is guarded by **conditions** (`@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnProperty`…). Only candidates whose conditions are met are applied.
4. Settings come from `application.yml` via `@ConfigurationProperties` (`spring.datasource.url`, `server.port`…).

## Example

| You add | Boot configures |
|---|---|
| `spring-boot-starter-web` | Embedded Tomcat, `DispatcherServlet`, Jackson `ObjectMapper` |
| `spring-boot-starter-data-jpa` + a JDBC driver | `DataSource`, `EntityManagerFactory`, transaction manager |
| `spring-boot-starter-actuator` | Health and metrics endpoints |

## Your configuration always wins

Most auto-configured beans are annotated `@ConditionalOnMissingBean`, so if you declare your own bean the default **backs off**:

```java
@Bean
ObjectMapper objectMapper() {          // replaces Boot's default ObjectMapper
    return new ObjectMapper().findAndRegisterModules();
}
```

## See and control it

```yaml
debug: true          # prints the "conditions evaluation report": what matched and what did not
spring:
  autoconfigure:
    exclude: org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
```

You can also exclude it in code (`@SpringBootApplication(exclude = ...)`) and inspect it at runtime with `/actuator/conditions`.

## Why it matters

It removes boilerplate and follows *convention over configuration* while remaining fully overridable — a common interview theme is **"how can you replace a default bean?"** (define your own) and **"how do you disable it?"** (exclude).

# Starter dependencies?
@ theory | Beginner | What Spring Boot starters are, which ones you use daily, what a starter actually contains, how version management works and how to swap a default.

## Definition

A **starter** is a curated *dependency descriptor* — essentially a POM with no code — that pulls in everything needed for one capability, with versions that are known to work together. You add **one** dependency instead of hunting for a dozen.

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
</dependency>
```

This single line transitively brings Spring MVC, embedded Tomcat, Jackson, validation support and logging.

## Commonly used starters

| Starter | Provides |
|---|---|
| `spring-boot-starter-web` | Spring MVC, REST, embedded Tomcat, Jackson |
| `spring-boot-starter-data-jpa` | Spring Data JPA, Hibernate, transaction support |
| `spring-boot-starter-security` | Spring Security |
| `spring-boot-starter-validation` | Bean Validation (Hibernate Validator) |
| `spring-boot-starter-actuator` | Health checks, metrics, operational endpoints |
| `spring-boot-starter-test` | JUnit 5, Mockito, AssertJ, Spring Test |
| `spring-boot-starter-aop` | Spring AOP and AspectJ |
| `spring-boot-starter-cache` | Cache abstraction |

Naming convention: official starters are `spring-boot-starter-*`; third-party ones are `*-spring-boot-starter`.

## Version management (the BOM)

Notice that the dependency above has **no version**. Your project inherits from `spring-boot-starter-parent` (or imports the `spring-boot-dependencies` BOM), which defines tested versions for hundreds of libraries.

```xml
<parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.3.0</version>
</parent>
```

Override one library version through a property: `<jackson-bom.version>2.17.1</jackson-bom.version>`.

## Starters and auto-configuration work together

The starter brings the **libraries** onto the classpath; auto-configuration then notices them (`@ConditionalOnClass`) and configures the beans.

## Swapping a default

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-web</artifactId>
    <exclusions>
        <exclusion>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-tomcat</artifactId>
        </exclusion>
    </exclusions>
</dependency>
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-jetty</artifactId>
</dependency>
```

## Creating your own

Package shared configuration as an **auto-configuration module** plus a thin starter POM that depends on it — useful for company-wide logging, security or client libraries.

# Profiles?
@ theory | Beginner | Spring profiles for environment-specific configuration: file naming, five ways to activate them, @Profile on beans, profile groups and best practices.

## What a profile is

A **profile** is a named set of configuration (properties and beans) that is active only in certain environments such as `dev`, `test` and `prod`. The same build artifact then runs everywhere with different settings — *build once, configure per environment*.

## Environment-specific properties

```text
application.yml              # always loaded (shared defaults)
application-dev.yml          # loaded when profile "dev" is active
application-prod.yml         # loaded when profile "prod" is active
```

```yaml
# application.yml
spring:
  application:
    name: order-service
server:
  port: 8080

# application-dev.yml
spring:
  datasource:
    url: jdbc:h2:mem:devdb
logging:
  level:
    com.example: DEBUG
```

Properties in the profile file **override** the same keys in `application.yml`.

## Ways to activate a profile

| Method | Example |
|---|---|
| Property file | `spring.profiles.active=dev` |
| Command line | `java -jar app.jar --spring.profiles.active=prod` |
| Environment variable | `SPRING_PROFILES_ACTIVE=prod` |
| JVM argument | `-Dspring.profiles.active=prod` |
| Tests | `@ActiveProfiles("test")` |

Several profiles can be active at once: `--spring.profiles.active=prod,aws`. If none is set, the `default` profile is used.

## Profile-specific beans

```java
@Configuration
class MailConfig {

    @Bean
    @Profile("dev")
    MailSender consoleMailSender() { return new ConsoleMailSender(); }     // just prints

    @Bean
    @Profile("prod")
    MailSender smtpMailSender() { return new SmtpMailSender(); }           // real e-mail

    @Bean
    @Profile("!prod")                                                      // every profile except prod
    DataSeeder seeder() { return new DataSeeder(); }
}
```

## Multi-document YAML and groups

```yaml
spring:
  profiles:
    group:
      prod: [prod-db, prod-logging]       # activating "prod" also activates these
---
spring:
  config:
    activate:
      on-profile: prod-db
  datasource:
    url: jdbc:postgresql://db.internal:5432/orders
```

## Best practices

- **Never commit secrets** in profile files; read them from environment variables or a secrets manager (`password: ${DB_PASSWORD}`).
- Keep profile differences small — if `dev` and `prod` behave very differently you lose test value.
- Avoid `if (profile == "prod")` in code; use `@Profile` or properties instead.
- Command-line arguments and environment variables override profile files.

# @Value vs @ConfigurationProperties?
@ theory | Intermediate | Two ways to inject configuration: @Value for single values and @ConfigurationProperties for type-safe, validated groups of settings — with code, a comparison table and when to pick each.

## @Value – one value at a time

```java
@Service
class PaymentService {
    @Value("${payment.timeout:5000}")          // property with default
    private int timeoutMs;

    @Value("#{systemProperties['user.home']}") // SpEL expression
    private String home;
}
```

Good for a single, simple setting. It can also evaluate **SpEL expressions**.

## @ConfigurationProperties – a group of related settings

```yaml
payment:
  timeout: 5s
  retries: 3
  gateway:
    url: https://api.pay.example.com
    api-key: ${PAY_API_KEY}
```

```java
@ConfigurationProperties(prefix = "payment")
@Validated
public record PaymentProperties(
        @NotNull Duration timeout,
        @Min(0) @Max(10) int retries,
        Gateway gateway) {

    public record Gateway(@NotBlank String url, @NotBlank String apiKey) { }
}

@SpringBootApplication
@ConfigurationPropertiesScan        // or @EnableConfigurationProperties(PaymentProperties.class)
class App { }
```

```java
@Service
class PaymentService {
    private final PaymentProperties props;
    PaymentService(PaymentProperties props) { this.props = props; }   // typed, immutable, validated
}
```

## Comparison

| | `@Value` | `@ConfigurationProperties` |
|---|---|---|
| Granularity | Single property | Whole prefix / object tree |
| Type safety | Weak (string keys) | Strong (typed classes or records) |
| Relaxed binding (`api-key`, `apiKey`, `API_KEY`) | Limited | **Yes** |
| Nested objects, lists, maps | Awkward | Natural |
| Validation (`@Validated`) | No | **Yes** — fails fast at startup |
| IDE auto-complete / metadata | No | Yes (with `spring-boot-configuration-processor`) |
| SpEL expressions | **Yes** | No |
| Durations / sizes (`5s`, `10MB`) | Manual | Built-in conversion |

## When to use which

- Use **`@ConfigurationProperties`** for anything that is more than one value or reused in several places — this is the recommended default in Spring Boot.
- Use **`@Value`** for a one-off value or when you need SpEL.

## Pitfalls

- `@Value` on a `static` field does not work.
- Missing property without a default makes `@Value` fail at startup (`Could not resolve placeholder`) — add `:default` if optional.
- `@ConfigurationProperties` classes need to be registered (scan or `@EnableConfigurationProperties`) and, for records, a single constructor or `@ConstructorBinding` in older versions.

# How do you handle global exceptions?
@ coding | Intermediate | Centralised error handling with @RestControllerAdvice and @ExceptionHandler: complete example, response format, handler ordering and what not to leak to clients.

## The problem

Without central handling every controller needs try/catch blocks, error formats differ across endpoints, and stack traces may leak to users. **`@RestControllerAdvice`** lets you handle exceptions for *all* controllers in one place.

## A complete handler

```java
public record ApiError(Instant timestamp, int status, String error, String message, String path,
                       Map<String, String> fieldErrors) { }

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiError> notFound(ResourceNotFoundException ex, HttpServletRequest req) {
        return build(HttpStatus.NOT_FOUND, ex.getMessage(), req, null);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)          // @Valid @RequestBody failures
    public ResponseEntity<ApiError> validation(MethodArgumentNotValidException ex, HttpServletRequest req) {
        Map<String, String> fields = ex.getBindingResult().getFieldErrors().stream()
            .collect(Collectors.toMap(FieldError::getField, FieldError::getDefaultMessage, (a, b) -> a));
        return build(HttpStatus.BAD_REQUEST, "Validation failed", req, fields);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiError> forbidden(AccessDeniedException ex, HttpServletRequest req) {
        return build(HttpStatus.FORBIDDEN, "Access denied", req, null);
    }

    @ExceptionHandler(Exception.class)                                 // last resort
    public ResponseEntity<ApiError> unexpected(Exception ex, HttpServletRequest req) {
        log.error("Unhandled error on {}", req.getRequestURI(), ex);   // full detail in the log...
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong", req, null); // ...generic text to the client
    }

    private ResponseEntity<ApiError> build(HttpStatus status, String msg, HttpServletRequest req, Map<String, String> fields) {
        return ResponseEntity.status(status)
            .body(new ApiError(Instant.now(), status.value(), status.getReasonPhrase(), msg, req.getRequestURI(), fields));
    }
}
```

## How Spring picks a handler

1. An `@ExceptionHandler` inside the **same controller** is tried first, then those in `@ControllerAdvice` classes.
2. The **most specific** exception type wins (`ResourceNotFoundException` before `Exception`).
3. If nothing matches, Boot's default `/error` handling (`BasicErrorController`) produces the response.

## Modern alternative: RFC 7807

Spring 6 / Boot 3 provides `ProblemDetail` (`application/problem+json`). Enable it with `spring.mvc.problemdetails.enabled=true` or return it from handlers: `ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage())`.

## Best practices

- **Log** server errors (5xx) with the stack trace; **never return** the stack trace or SQL errors to the client.
- Use consistent error JSON and correct HTTP codes (400 validation, 401/403 security, 404 missing, 409 conflict, 500 unexpected).
- Define a small hierarchy of business exceptions (`BusinessException` → `ResourceNotFoundException`, …).
- Exceptions thrown in **filters** (before the DispatcherServlet) are *not* caught by `@ControllerAdvice` — handle those in the filter or an `AuthenticationEntryPoint`.
- Extend `ResponseEntityExceptionHandler` if you want Spring's standard MVC exceptions (`HttpMessageNotReadableException`, `MethodArgumentTypeMismatchException`…) handled consistently too.

# @ControllerAdvice vs @RestControllerAdvice?
@ theory | Beginner | RestControllerAdvice is ControllerAdvice plus ResponseBody; see the difference in return values, code for both and how to limit the scope of an advice class.

## The relationship

```java
@ControllerAdvice
@ResponseBody
public @interface RestControllerAdvice { ... }       // exactly that combination
```

Both register a class whose methods apply to **many controllers** — typically `@ExceptionHandler`, `@ModelAttribute` and `@InitBinder` methods. The only difference is how return values are handled.

| | `@ControllerAdvice` | `@RestControllerAdvice` |
|---|---|---|
| Return value | Interpreted as a **view name** (unless the method has `@ResponseBody`) | Always written to the **response body** (JSON/XML) |
| Typical app | Server-rendered pages (Thymeleaf/JSP) | REST APIs |
| Equivalent to controller type | `@Controller` | `@RestController` |

## Side by side

```java
// MVC application: redirect to an error page
@ControllerAdvice
class WebExceptionHandler {
    @ExceptionHandler(ResourceNotFoundException.class)
    String notFound(ResourceNotFoundException ex, Model model) {
        model.addAttribute("message", ex.getMessage());
        return "error/404";                                   // view name
    }
}

// REST API: return JSON
@RestControllerAdvice
class ApiExceptionHandler {
    @ExceptionHandler(ResourceNotFoundException.class)
    ResponseEntity<Map<String, String>> notFound(ResourceNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", ex.getMessage()));
    }
}
```

## Limiting the scope

By default advice applies to **all controllers**. Narrow it:

```java
@RestControllerAdvice(basePackages = "com.example.api")            // by package
@RestControllerAdvice(assignableTypes = {OrderController.class})   // by controller class
@RestControllerAdvice(annotations = RestController.class)          // by annotation
```

Use `@Order` to control the sequence when several advice classes exist (e.g. a specific one before a generic fallback).

## Rule of thumb

REST backend (the common case today) → **`@RestControllerAdvice`**. Server-side-rendered pages → `@ControllerAdvice`.

# How do you implement validation?
@ coding | Intermediate | Bean Validation in Spring Boot: dependency, constraint annotations, @Valid vs @Validated, validating path/query parameters, custom validators and returning clean error responses.

## Setup

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```

This brings **Jakarta Bean Validation** with Hibernate Validator as the implementation.

## 1. Annotate the request DTO

```java
public record CreateUserRequest(
        @NotBlank(message = "name is required") @Size(max = 50) String name,
        @NotBlank @Email String email,
        @Min(value = 18, message = "must be at least 18") int age,
        @NotNull @Valid Address address) { }                      // @Valid cascades into nested objects

public record Address(@NotBlank String city, @Pattern(regexp = "\\d{6}") String pincode) { }
```

Common constraints: `@NotNull`, `@NotBlank` (strings), `@NotEmpty` (collections), `@Size`, `@Min`/`@Max`, `@Positive`, `@Email`, `@Pattern`, `@Past`/`@Future`.

## 2. Trigger validation in the controller

```java
@RestController
@RequestMapping("/api/users")
@Validated                                           // enables validation of path/query parameters
class UserController {

    @PostMapping
    ResponseEntity<Void> create(@Valid @RequestBody CreateUserRequest request) { ... }

    @GetMapping("/{id}")
    User get(@PathVariable @Positive Long id) { ... }

    @GetMapping
    List<User> list(@RequestParam @Min(0) int page, @RequestParam @Max(100) int size) { ... }
}
```

## @Valid vs @Validated

| | `@Valid` (Jakarta) | `@Validated` (Spring) |
|---|---|---|
| Source | Standard `jakarta.validation` | Spring-specific |
| Validation **groups** | No | **Yes** (`@Validated(OnCreate.class)`) |
| Use on class to enable method-level validation | No | **Yes** |
| Cascading into nested objects | **Yes** (on the field) | No |
| Typical use | `@RequestBody` parameter, nested fields | Controllers/services with `@PathVariable`, `@RequestParam`; groups |

## 3. Return a clean error

The two exception types to handle:

| Failing input | Exception |
|---|---|
| `@Valid @RequestBody` DTO | `MethodArgumentNotValidException` (400) |
| `@Validated` class with simple parameters | `ConstraintViolationException` (handle → 400) |

```java
@RestControllerAdvice
class ValidationHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail onBody(MethodArgumentNotValidException ex) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Validation failed");
        pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
            .collect(Collectors.toMap(FieldError::getField, FieldError::getDefaultMessage, (a, b) -> a)));
        return pd;
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ProblemDetail onParams(ConstraintViolationException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
    }
}
```

## 4. A custom constraint

```java
@Target({FIELD, PARAMETER}) @Retention(RUNTIME)
@Constraint(validatedBy = IndianMobileValidator.class)
public @interface IndianMobile {
    String message() default "invalid mobile number";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

class IndianMobileValidator implements ConstraintValidator<IndianMobile, String> {
    public boolean isValid(String value, ConstraintValidatorContext ctx) {
        return value == null || value.matches("[6-9]\\d{9}");     // null is handled by @NotNull
    }
}
```

## Good practice

- Validate at the **boundary** (controller DTOs) *and* enforce business rules in the service layer; database constraints are the last line of defence.
- Use **groups** to apply different rules for create vs update.
- Never trust client-side validation alone.
- Related API-design questions — pagination, versioning, CORS, file uploads, securing REST APIs — are covered under *System Design & APIs*.

# What is @Transactional?
@ theory | Beginner | Declarative transaction management in Spring: what the annotation does, the proxy behind it, its attributes and a money-transfer example.

![Lifecycle of a Spring declarative transaction](diagram:tx-lifecycle)

## Why transactions

A **transaction** groups several database operations into one unit of work that is **all-or-nothing** (ACID: Atomicity, Consistency, Isolation, Durability). Transferring money is the classic example: debiting account A and crediting account B must both happen or neither.

## What `@Transactional` does

It is Spring's **declarative** transaction support — you describe *what* should be transactional with an annotation instead of writing begin/commit/rollback code. When a transactional method is called, Spring:

1. **Opens** a transaction (or joins an existing one) through a `PlatformTransactionManager`.
2. **Runs** your method.
3. **Commits** if it finishes normally, or **rolls back** if it throws an exception that matches the rollback rules.

## How it works internally

Spring wraps your bean in an **AOP proxy**. The caller talks to the proxy; a `TransactionInterceptor` starts the transaction, calls the real method, and decides commit or rollback afterwards. The transaction manager depends on your persistence technology: `JpaTransactionManager` (JPA/Hibernate), `DataSourceTransactionManager` (JDBC/MyBatis). Spring Boot auto-configures the right one and enables transaction management for you.

## Example

```java
@Service
public class TransferService {
    private final AccountRepository accounts;
    public TransferService(AccountRepository accounts) { this.accounts = accounts; }

    @Transactional
    public void transfer(Long fromId, Long toId, BigDecimal amount) {
        Account from = accounts.findById(fromId).orElseThrow();
        Account to   = accounts.findById(toId).orElseThrow();

        if (from.getBalance().compareTo(amount) < 0)
            throw new InsufficientFundsException(fromId);   // RuntimeException -> everything rolls back

        from.debit(amount);
        to.credit(amount);
        // no explicit save needed: JPA flushes the changes on commit
    }
}
```

If `credit` fails after `debit` succeeded, the debit is **undone**.

## Attributes

| Attribute | Purpose | Default |
|---|---|---|
| `propagation` | How to behave if a transaction already exists | `REQUIRED` |
| `isolation` | Visibility of concurrent changes | database default |
| `readOnly` | Hint that no writes happen (enables optimisations) | `false` |
| `timeout` | Seconds before the transaction is rolled back | none |
| `rollbackFor` / `noRollbackFor` | Exceptions that force / prevent rollback | RuntimeException and Error roll back |

## Programmatic alternative

```java
TransactionTemplate tx = new TransactionTemplate(transactionManager);
tx.executeWithoutResult(status -> { /* work */ });
```

Useful when you need transaction control **inside** a method or want to avoid the proxy limitations (self-invocation).

# Where should @Transactional be placed?
@ theory | Intermediate | Put it on public service-layer methods (or the class), on the concrete class, with readOnly for queries; why not on controllers or repositories — with examples.

## The rule of thumb

Put transaction boundaries on the **service layer**, where one method represents **one business use case** ("place order", "transfer money").

```java
@Service
@Transactional(readOnly = true)                 // class level: default for every public method
public class OrderService {

    public Order findOrder(Long id) { ... }     // read-only transaction

    @Transactional                              // method level overrides the class level
    public Order placeOrder(OrderRequest request) {
        Order order = orderRepository.save(new Order(request));
        inventoryService.reserve(order);         // joins the same transaction (REQUIRED)
        paymentService.charge(order);
        return order;                            // commit happens when this method returns
    }
}
```

## Guidelines

| Do | Why |
|---|---|
| Annotate **service** methods | A use case spans several repository calls that must succeed or fail together |
| Use **public** methods | Proxies intercept public calls (protected/package-private only in Spring 6+ with CGLIB) |
| Prefer **class level** `readOnly = true` + method-level override for writes | Safe default, fewer annotations |
| Annotate the **concrete class** | Annotations on interfaces only work with JDK proxies and are easy to get wrong |
| Use `readOnly = true` for queries | Hibernate skips dirty checking and flush; some drivers/DBs route to replicas |
| Keep transactions **short** | They hold a DB connection and locks |

## Where *not* to put it

- **Controllers** – business logic leaks into the web layer and the method cannot be reused by schedulers, batch jobs or message listeners (see the controller question).
- **Repositories** – Spring Data repository methods are already transactional (`SimpleJpaRepository` is `@Transactional(readOnly = true)`, with write methods overridden). Adding it to every repository call means each call is its own tiny transaction, which defeats atomicity across calls.
- **Private methods or self-invoked methods** – the proxy never sees them.
- **Around slow remote calls** – don't hold a DB transaction while calling an external HTTP service.

## Nested service calls

If `OrderService.placeOrder()` calls `PaymentService.charge()`, both annotated `@Transactional`, they share **one** transaction because the default propagation is `REQUIRED`. The outermost method decides the commit.

# What is rollback?
@ theory | Beginner | Rollback undoes everything done in the current transaction: which exceptions trigger it, setRollbackOnly, UnexpectedRollbackException, and what a rollback cannot undo.

## Definition

**Rollback** discards every database change made inside the current transaction and restores the data to the state it had when the transaction began. It is the "nothing" half of the *all-or-nothing* guarantee (atomicity).

## When Spring rolls back

- Automatically when a **`RuntimeException` or `Error`** escapes the `@Transactional` method.
- When you mark it explicitly:

```java
@Transactional
public void process(Order order) {
    try {
        paymentClient.charge(order);
    } catch (PaymentException e) {                       // checked exception: no automatic rollback
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();   // force it
        log.warn("Payment failed, rolling back", e);
    }
}
```

- Or by throwing an exception listed in `@Transactional(rollbackFor = ...)`.

## What it looks like

```java
@Transactional
public void register(User user) {
    userRepository.save(user);                // INSERT executed (not yet committed)
    emailService.sendWelcome(user);           // throws RuntimeException
}                                             // -> ROLLBACK: the user row is not stored
```

## The rollback-only trap

If an inner method that **joined** the outer transaction throws a RuntimeException, the transaction is marked *rollback-only*. Even if the outer method catches that exception and carries on, the final commit fails with:

```text
UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only
```

To keep the outer work, run the inner call in its own transaction (`REQUIRES_NEW`) or don't call it inside the same transaction.

## What rollback cannot undo

Only **transactional resources** (the database connection) are rolled back. These are not:

- e-mails, SMS, HTTP calls to other systems, files written to disk;
- messages already published to Kafka/RabbitMQ;
- in-memory state (caches, static variables).

Run such side effects **after** a successful commit — e.g. with `@TransactionalEventListener(phase = AFTER_COMMIT)` — or use the outbox pattern.

## Interview tip

Remember: *the proxy decides commit or rollback after your method returns or throws*, so an exception you catch and swallow inside the method means **commit**.

# Checked vs unchecked exception rollback?
@ theory | Intermediate | Why Spring commits on checked exceptions by default, the three cases with code, how to change the behaviour and the classic exam trap.

## Default behaviour

| Exception thrown from the method | Default result |
|---|---|
| Unchecked (`RuntimeException` and subclasses, e.g. `IllegalStateException`) | **Rollback** |
| `Error` (e.g. `OutOfMemoryError`) | **Rollback** |
| **Checked** (`Exception` subclasses that are not runtime, e.g. `IOException`, custom `extends Exception`) | **Commit** |

## Why?

The rule is inherited from EJB: an unchecked exception means *something unexpected went wrong* (a bug or system failure) → undo the work. A checked exception is treated as an *expected business outcome* the caller is forced to handle (e.g. "insufficient funds") → the work done so far may still be valid, so Spring commits and lets the caller decide.

## The three cases in code

```java
@Transactional
public void a() {
    repo.save(new Row());
    throw new IllegalStateException("boom");          // unchecked -> ROLLBACK
}

@Transactional
public void b() throws IOException {
    repo.save(new Row());
    throw new IOException("disk problem");             // checked -> COMMIT (row is saved!)
}

@Transactional(rollbackFor = Exception.class)
public void c() throws IOException {
    repo.save(new Row());
    throw new IOException("disk problem");             // checked, but configured -> ROLLBACK
}
```

## The classic trap

```java
public class InsufficientFundsException extends Exception { }      // checked

@Transactional
public void withdraw(Long id, BigDecimal amount) throws InsufficientFundsException {
    account.debit(amount);                      // already changed
    if (account.getBalance().signum() < 0)
        throw new InsufficientFundsException(); // developer expects rollback...
}                                               // ...but Spring COMMITS the negative balance
```

## Fixes

1. Make the business exception **unchecked** (`extends RuntimeException`) — the modern preference.
2. Or declare `@Transactional(rollbackFor = InsufficientFundsException.class)` (or `Exception.class` as a team standard).
3. Or validate **before** changing any state.

## Remember

If you **catch** an exception inside the method and don't rethrow it, Spring never sees it, so nothing rolls back regardless of its type.

# rollbackFor?
@ theory | Intermediate | The rollbackFor, rollbackForClassName and noRollbackFor attributes: syntax, how Spring chooses between conflicting rules, and where to apply them.

## Purpose

`rollbackFor` **extends the default rollback rules** so the listed exceptions also cause a rollback, most importantly **checked exceptions**, which would otherwise commit.

## Attributes

| Attribute | Meaning |
|---|---|
| `rollbackFor` | Exception classes that trigger rollback (subclasses included) |
| `rollbackForClassName` | Same, but given as class-name strings |
| `noRollbackFor` | Exception classes that must **not** trigger rollback, even if they are runtime exceptions |
| `noRollbackForClassName` | Class-name version |

## Examples

```java
@Transactional(rollbackFor = Exception.class)            // roll back on everything
public void createOrder(OrderRequest r) throws Exception { ... }

@Transactional(rollbackFor = InsufficientFundsException.class)   // only this checked exception
public void withdraw(...) throws InsufficientFundsException { ... }

@Transactional(noRollbackFor = DuplicateWarningException.class)  // runtime exception, but keep the work
public void importRows(...) { ... }

@Transactional(rollbackFor = {PaymentException.class, StockException.class})  // several types
public void checkout(...) { ... }
```

## When rules conflict

Spring compares the thrown exception with all rules and picks the **closest match in the inheritance hierarchy**. If you configure `rollbackFor = Exception.class` and `noRollbackFor = MyWarning.class`, a thrown `MyWarning` matches the more specific rule and **does not roll back**.

## Class-level default

```java
@Service
@Transactional(rollbackFor = Exception.class)        // standard for the whole service
public class BillingService {
    @Transactional(readOnly = true)                  // method annotation replaces the class annotation entirely
    public Invoice find(Long id) { ... }
}
```

Note that a method-level `@Transactional` **replaces** (does not merge with) the class-level attributes — repeat `rollbackFor` if you need it there too.

## Caveat

It only helps when the exception actually **leaves** the method. If you catch and swallow it, the transaction commits.

## Many teams' standard

Either make business exceptions unchecked, or put `rollbackFor = Exception.class` on every transactional service so checked exceptions can never silently commit.

# Transaction propagation?
@ theory | Advanced | All seven propagation levels — what each does when a transaction already exists or not — with a scenario table, a code example and the common pitfalls.

## What propagation controls

**Propagation** defines what happens when a `@Transactional` method is called and a transaction **may already be active** (because the caller is transactional). It answers: *join it, start a new one, or refuse?*

## The seven levels

| Propagation | If a transaction exists | If none exists | Typical use |
|---|---|---|---|
| **REQUIRED** (default) | Join it | Start a new one | Normal service methods |
| **REQUIRES_NEW** | **Suspend** it and start a brand-new independent one | Start a new one | Audit logs, outbox writes that must commit regardless of the caller |
| **SUPPORTS** | Join it | Run without a transaction | Read helpers that work either way |
| **NOT_SUPPORTED** | Suspend it, run **without** a transaction | Run without | Long non-transactional work (reports, calls to slow systems) |
| **MANDATORY** | Join it | **Throw** `IllegalTransactionStateException` | Methods that must never be called outside a transaction |
| **NEVER** | **Throw** an exception | Run without | Code that must not run in a transaction |
| **NESTED** | Run in a **savepoint** inside the existing transaction | Start a new one | Partial rollback of a sub-step |

## Example scenario

```java
@Service
class OrderService {
    @Autowired AuditService audit;
    @Autowired PaymentService payment;

    @Transactional                                   // T1
    public void placeOrder(Order order) {
        orderRepository.save(order);
        audit.log("order placed " + order.getId());  // REQUIRES_NEW -> commits on its own (T2)
        payment.charge(order);                       // REQUIRED -> joins T1
        throw new IllegalStateException("fail");     // T1 rolls back: order and payment undone
    }                                                // ...but the audit row stays committed
}

@Service
class AuditService {
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(String message) { auditRepository.save(new AuditEntry(message)); }
}
```

## Important details

- **REQUIRED** shares one physical transaction. If the inner method throws a RuntimeException the *whole* transaction is marked rollback-only.
- **REQUIRES_NEW** uses a **second database connection**: it commits/rolls back independently. Beware of pool exhaustion and of **deadlocks** if the outer transaction holds a lock on a row the inner one needs.
- **NESTED** uses JDBC savepoints; reliably supported with `DataSourceTransactionManager`. With `JpaTransactionManager` it needs `nestedTransactionAllowed=true` and has limitations — test before relying on it. An inner failure rolls back only to the savepoint, and the outer transaction can continue.
- Propagation settings work **only through the proxy**; calling a `REQUIRES_NEW` method on `this` has no effect (self-invocation).

## Which to remember for interviews

`REQUIRED` (default), `REQUIRES_NEW` (independent commit) and `NESTED` (savepoint) are asked most. Know the difference between *REQUIRES_NEW* (a separate transaction) and *NESTED* (part of the same one, partial rollback).

# REQUIRED vs REQUIRES_NEW?
@ coding | Intermediate | Shared transaction versus independent transaction: behaviour, example outcomes in each failure case, the rollback-only trap and connection/deadlock risks.

## The core difference

| | `REQUIRED` | `REQUIRES_NEW` |
|---|---|---|
| Existing transaction | **Joins** it | **Suspends** it and starts a new one |
| Physical transactions | One shared | Two independent |
| Database connections | One | Two (outer is parked) |
| Commit | Together with the outer one | Immediately when the inner method ends |
| If inner fails | Marks the shared transaction **rollback-only** | Only the inner transaction rolls back |
| If outer fails later | Inner work is rolled back too | Inner work **stays committed** |

## Example

```java
@Service
class RegistrationService {
    @Autowired private UserService users;
    @Autowired private AuditService audit;

    @Transactional
    public void register(User u) {
        users.create(u);                     // REQUIRED  -> part of the registration transaction
        audit.record("REGISTER " + u.getEmail());   // REQUIRES_NEW -> separate transaction
        if (u.isBlocked()) throw new IllegalStateException("blocked");
    }
}

@Service class UserService {
    @Transactional public void create(User u) { repo.save(u); }
}

@Service class AuditService {
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String msg) { auditRepo.save(new Audit(msg)); }
}
```

**Result when `register` throws:** the user row is rolled back (REQUIRED), but the audit row is **kept** (REQUIRES_NEW had already committed). That is exactly what you want for audit trails: *record the attempt even if the business operation failed*.

## Failure matrix

| Situation | REQUIRED inner | REQUIRES_NEW inner |
|---|---|---|
| Inner throws, outer doesn't catch | Everything rolls back | Inner rolls back; outer rolls back as exception propagates |
| Inner throws, outer **catches** it | Outer commit fails: `UnexpectedRollbackException` | Outer continues and commits |
| Outer fails after inner succeeded | Inner rolled back | Inner remains committed |

## Pitfalls

- **Connection pool exhaustion** – every nested `REQUIRES_NEW` needs an extra connection while the outer one is held. Under load with a small pool this can freeze the application.
- **Deadlock** – if the outer transaction has locked a row (e.g. an update) and the inner `REQUIRES_NEW` tries to update the same row, the inner waits for a lock the outer will never release.
- **Same class call** – `this.record(...)` does not go through the proxy, so `REQUIRES_NEW` is ignored; place the method in another bean.
- Don't use `REQUIRES_NEW` to "fix" rollback-only problems without understanding why the inner call failed.

# Transaction isolation levels?
@ theory | Advanced | The four isolation levels, which anomalies each prevents, defaults in MySQL/PostgreSQL/Oracle, how to set them in Spring and the performance trade-off.

## What isolation means

**Isolation** is the "I" in ACID: how much one running transaction can see of the **uncommitted or concurrent changes** made by others. Stronger isolation means fewer anomalies but more locking/waiting and lower concurrency.

## The four standard levels

| Level (`Isolation.`) | Dirty read | Non-repeatable read | Phantom read | Notes |
|---|---|---|---|---|
| `READ_UNCOMMITTED` | Possible | Possible | Possible | Almost never used |
| `READ_COMMITTED` | **Prevented** | Possible | Possible | Default in PostgreSQL, Oracle, SQL Server |
| `REPEATABLE_READ` | Prevented | **Prevented** | Possible* | Default in MySQL InnoDB |
| `SERIALIZABLE` | Prevented | Prevented | **Prevented** | Safest, slowest — transactions behave as if run one after another |

\*Databases differ: MySQL InnoDB's REPEATABLE_READ also prevents most phantoms (next-key locks), and PostgreSQL's REPEATABLE_READ is snapshot isolation that prevents phantoms too. Oracle supports only READ_COMMITTED and SERIALIZABLE (plus read-only).

## Setting it in Spring

```java
@Transactional(isolation = Isolation.REPEATABLE_READ)
public Report monthlyReport(YearMonth month) {
    // all reads inside see one consistent snapshot of the data
}

@Transactional(isolation = Isolation.DEFAULT)       // use the database's default level
```

`Isolation.DEFAULT` leaves the decision to the database.

## Important notes

- The isolation level is applied **only when a new transaction starts**. If a method with `REQUIRED` joins an existing transaction, its own isolation setting is ignored.
- Higher isolation → more locks / more retries (e.g. serialization failures in PostgreSQL that you must retry).
- Pick the **lowest level that keeps your business rules correct**. Most applications run on `READ_COMMITTED` and use **optimistic locking** (`@Version`) or **pessimistic locking** (`@Lock(PESSIMISTIC_WRITE)` / `SELECT … FOR UPDATE`) for the few hot spots.

## Choosing

| Need | Choice |
|---|---|
| General CRUD | `READ_COMMITTED` |
| Reports needing one consistent snapshot | `REPEATABLE_READ` |
| Strict invariants (e.g. seat booking with counts) | `SERIALIZABLE` or explicit locking |

# Dirty read?
@ theory | Intermediate | A dirty read happens when a transaction reads another transaction's uncommitted data; timeline example, consequences, which isolation levels prevent it and how to avoid it.

## Definition

A **dirty read** occurs when transaction **T2 reads data written by T1 that T1 has not committed yet**. If T1 later rolls back, T2 has used a value that *never officially existed*.

## Timeline

| Step | Transaction 1 | Transaction 2 | Balance seen |
|---|---|---|---|
| 1 | `UPDATE account SET balance = 500 WHERE id = 1` (was 1000) | | |
| 2 | | `SELECT balance FROM account WHERE id = 1` | **500** (uncommitted!) |
| 3 | `ROLLBACK` — balance returns to 1000 | | |
| 4 | | Makes a decision based on 500 | wrong |

## Why it is dangerous

T2 may approve a loan, send an e-mail or compute a report from data that was cancelled. These errors are hard to reproduce because they depend on timing.

## Prevention

- Use **`READ_COMMITTED` or higher** — a transaction only ever sees committed data.
- Only `READ_UNCOMMITTED` allows dirty reads. (PostgreSQL treats READ_UNCOMMITTED as READ_COMMITTED, so it never exposes dirty data; MySQL and SQL Server do.)

```java
@Transactional(isolation = Isolation.READ_COMMITTED)
public BigDecimal currentBalance(Long accountId) { ... }
```

## Interview one-liner

*"A dirty read is reading uncommitted changes from another transaction; READ_COMMITTED prevents it."*

# Non-repeatable read?
@ theory | Intermediate | Reading the same row twice in one transaction and seeing different values; timeline, difference from dirty reads, prevention with REPEATABLE_READ or locking.

## Definition

A **non-repeatable read** happens when a transaction **reads the same row twice and gets different values**, because another transaction **updated and committed** that row in between.

## Timeline

| Step | Transaction 1 | Transaction 2 |
|---|---|---|
| 1 | `SELECT balance FROM account WHERE id = 1` → **1000** | |
| 2 | | `UPDATE account SET balance = 800 WHERE id = 1` |
| 3 | | `COMMIT` |
| 4 | `SELECT balance FROM account WHERE id = 1` → **800** | |

Inside T1 the same query returned two answers, so any logic that assumed a stable value (such as "balance was 1000, withdraw 900") can now be wrong.

## Difference from a dirty read

| | Dirty read | Non-repeatable read |
|---|---|---|
| Other transaction committed? | **No** | **Yes** |
| Problem | Seeing data that may vanish | Seeing data change *during* your transaction |

## Prevention

- Isolation **`REPEATABLE_READ` or `SERIALIZABLE`** — the database keeps the row stable (via row locks or a snapshot) for the rest of your transaction.
- Or lock the row explicitly when you intend to update it:

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select a from Account a where a.id = :id")
Account findForUpdate(@Param("id") Long id);          // SELECT ... FOR UPDATE
```

- Or use **optimistic locking**: a `@Version` column makes the update fail (`OptimisticLockException`) if someone else changed the row first, and you retry.

## Interview one-liner

*"Same row, read twice, different values because another transaction committed an update — prevented by REPEATABLE_READ."*

# Phantom read?
@ theory | Intermediate | Re-running a query and seeing new or missing rows because of another committed insert/delete; timeline, comparison to non-repeatable reads and how to prevent phantoms.

## Definition

A **phantom read** happens when a transaction **runs the same query twice** and the **set of rows differs**, because another transaction **inserted or deleted rows** that match the query's condition and committed in between.

## Timeline

| Step | Transaction 1 | Transaction 2 |
|---|---|---|
| 1 | `SELECT * FROM loans WHERE status = 'PENDING'` → **5 rows** | |
| 2 | | `INSERT INTO loans (..., status) VALUES (..., 'PENDING')` |
| 3 | | `COMMIT` |
| 4 | `SELECT * FROM loans WHERE status = 'PENDING'` → **6 rows** | |

The new row is the "phantom": it appeared although T1 never saw it being inserted.

## Non-repeatable read vs phantom read

| | Non-repeatable read | Phantom read |
|---|---|---|
| What changes | The **values of an existing row** | The **number of rows** matching a condition |
| Caused by | `UPDATE` by another transaction | `INSERT` / `DELETE` by another transaction |
| Row locks help? | Yes (locking the row) | No — you cannot lock rows that do not exist yet (needs range/predicate locks) |

## Real-life problem

Counting on a query result for a business rule, e.g. *"a customer may have at most 5 pending loans"*: two transactions both count 4, both insert one, and the customer ends up with 6.

## Prevention

- **`SERIALIZABLE`** isolation — the strictest level, treats the query range as locked. Be ready to retry on serialization failures.
- Database-specific behaviour: MySQL InnoDB (`REPEATABLE_READ` with next-key locks) and PostgreSQL (`REPEATABLE_READ` snapshot) already prevent many phantoms.
- Enforce the rule in the database: a **unique constraint** or a counter row updated with a lock.
- Lock a parent row (e.g. the customer) before counting/inserting so concurrent operations queue up.

## Interview one-liner

*"A phantom read is a different set of rows on re-query because another transaction inserted or deleted matching rows; only SERIALIZABLE fully prevents it."*

# Self-invocation problem with @Transactional?
@ coding | Advanced | Why calling a @Transactional method from the same class ignores the annotation, shown with a broken example, how to prove it and five ways to fix it.

![A Spring proxy wraps the target bean and applies advice around each call](diagram:spring-proxy)

## The problem

`@Transactional` is implemented by a **proxy** that sits *between the caller and your bean*. A call from another bean goes through the proxy; a call from **inside the same class** (`this.method()`) goes **directly** to the target and skips the proxy — so no transaction logic runs.

## Broken example

```java
@Service
public class OrderService {

    public void processOrders(List<Order> orders) {      // not transactional
        for (Order o : orders) {
            saveOrder(o);                                  // this.saveOrder() -> NO proxy -> NO transaction
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void saveOrder(Order o) {                       // annotation is silently ignored when called above
        orderRepository.save(o);
        if (o.isInvalid()) throw new IllegalStateException();   // nothing is rolled back separately
    }
}
```

The same applies to `@Async`, `@Cacheable`, `@Retryable`, `@PreAuthorize` and any other proxy-based annotation.

## How to prove it

```java
// inside saveOrder():
log.info("tx active = {}", TransactionSynchronizationManager.isActualTransactionActive());   // false
```

Or set `logging.level.org.springframework.transaction.interceptor=TRACE` and look for "Getting transaction for ..." lines — they do not appear.

## Fixes

### 1. Move the method to another bean (recommended)

```java
@Service
public class OrderService {
    private final OrderWriter writer;
    public OrderService(OrderWriter writer) { this.writer = writer; }

    public void processOrders(List<Order> orders) {
        orders.forEach(writer::saveOrder);                 // call goes through the proxy
    }
}

@Service
class OrderWriter {
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void saveOrder(Order o) { ... }
}
```

### 2. Use `TransactionTemplate` (programmatic)

```java
public void processOrders(List<Order> orders) {
    for (Order o : orders) {
        txTemplate.executeWithoutResult(status -> saveOrder(o));
    }
}
```

### 3. Inject the proxy of itself

```java
@Autowired @Lazy private OrderService self;
...
self.saveOrder(o);          // goes through the proxy
```

Works, but is considered a design smell.

### 4. Expose the current proxy

Set `@EnableAspectJAutoProxy(exposeProxy = true)` and call `((OrderService) AopContext.currentProxy()).saveOrder(o);` — couples code to Spring AOP.

### 5. AspectJ weaving

`@EnableTransactionManagement(mode = AdviceMode.ASPECTJ)` weaves the advice into the bytecode, so even `this` calls are transactional — heavier setup.

## Interview answer

*"The proxy is bypassed on internal calls, so the annotation is ignored. I'd move the method to a separate bean so the call crosses the proxy."*

# What happens if @Transactional is on a private method?
@ theory | Intermediate | Why it is silently ignored, which method visibilities work in Spring 5 vs 6 and with each proxy type, and what to do instead.

## Short answer

With Spring's default **proxy-based** AOP, `@Transactional` on a **private** method is **silently ignored** — no error, no warning, the method just runs without a transaction (or inherits the caller's, if any).

## Why

A proxy works by **overriding or implementing** the target's methods.

- A **CGLIB** proxy is a *subclass* of your bean. A subclass cannot override a `private` method, so the call goes straight to the original code.
- A **JDK proxy** only implements the *interface* methods, which are always public.
- Calls from inside the class (`this.`) bypass the proxy anyway (self-invocation).

```java
@Service
class ReportService {
    public void generate() {
        archive();                 // private + this-call: no transaction at all
    }

    @Transactional                 // ignored!
    private void archive() { repo.save(new Archive()); }
}
```

## Which visibilities work

| Method visibility | JDK proxy | CGLIB, Spring ≤ 5.x | CGLIB, Spring 6+ (Boot 3) |
|---|---|---|---|
| `public` | Yes (interface methods) | Yes | Yes |
| `protected` / package-private | No | No | **Yes** |
| `private` | No | No | **No** |
| `final` | n/a | No | No |

(`@Transactional` on non-public methods only works in Spring 6+ when the bean is proxied with CGLIB.)

## Fixes

1. **Make the method `public`** and call it from *another bean* so the call crosses the proxy.
2. Put the transactional method in a **separate service class**.
3. Use **`TransactionTemplate`** inside the class for programmatic control.
4. Switch to **AspectJ weaving** (`mode = AdviceMode.ASPECTJ`) — only then private methods can be advised.

## Tip

IntelliJ/Sonar will warn about `@Transactional` on private methods; heed it. To verify any transactional behaviour, log `TransactionSynchronizationManager.isActualTransactionActive()`.

# Can you use @Transactional on a controller?
@ theory | Intermediate | Technically yes, but why it is bad design: what the transaction actually covers, reuse and layering problems, open-session-in-view, and the recommended structure.

## Technically yes

A controller is just a Spring bean, so it can be proxied and `@Transactional` will start a transaction around the controller method. Spring does not forbid it. **It is still bad practice.**

## What the transaction really covers

The proxy wraps only the **controller method call**. Request parsing (JSON → object) happens *before* it and response serialisation (object → JSON) *after* it, so they are **not** inside the transaction. The real problems are different:

| Problem | Explanation |
|---|---|
| **Layering** | Transaction boundaries belong to a *business use case*, not to an HTTP endpoint. Mixing them puts business rules in the web layer. |
| **No reuse** | A scheduler, Kafka listener or batch job that needs the same logic cannot reuse a transactional controller method. |
| **Long transactions** | Anything the controller method does — remote HTTP calls, file I/O, building large responses — now holds a DB connection and locks. |
| **Hidden design flaws** | Wrapping everything in one transaction can mask lazy-loading problems that should be solved with fetch joins or DTO projections. |
| **Testing** | Unit-testing business logic now requires controller and web concerns. |
| **Multiple use cases** | One endpoint calling several services makes it unclear which parts should commit or fail together. |

## Better structure

```java
@RestController
@RequestMapping("/api/orders")
class OrderController {
    private final OrderService service;
    OrderController(OrderService service) { this.service = service; }

    @PostMapping
    ResponseEntity<OrderDto> create(@Valid @RequestBody CreateOrderRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.place(r));   // transaction lives in the service
    }
}

@Service
class OrderService {
    @Transactional
    public OrderDto place(CreateOrderRequest r) { ... }       // one use case = one transaction
}
```

The controller stays thin: parse → call service → map to response.

## Open Session in View (related)

Spring Boot sets `spring.jpa.open-in-view=true` by default, which keeps the Hibernate session open for the **whole request** so lazy associations can be read while the response is rendered. It is convenient but hides N+1 queries and keeps resources longer. Many teams set it to `false` and return **DTOs** built inside the service transaction.

## Interview answer

*"It works technically, but transactions belong in the service layer, which represents the business unit of work and keeps controllers thin, transactions short and logic reusable."*
