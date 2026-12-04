# What are the main features of Java?
@ theory | Beginner | Platform independence, object orientation, robustness, security, multithreading and performance — what each really means and the modern features added since Java 8.

## The classic features

| Feature | What it means in practice |
|---|---|
| **Platform independent** | `javac` compiles source to **bytecode**, which any JVM can run: *write once, run anywhere*. Only the JVM is OS-specific. |
| **Object-oriented** | Everything except primitives is an object; supports encapsulation, inheritance, polymorphism and abstraction. |
| **Robust** | Strong type checking at compile time, checked exceptions, **automatic garbage collection**, no pointer arithmetic. |
| **Secure** | Bytecode verifier, class loaders, the security manager (deprecated) and no direct memory access. |
| **Multithreaded** | Built-in `Thread`, `synchronized`, `java.util.concurrent`; Java 21 adds lightweight **virtual threads**. |
| **High performance** | The **JIT compiler** turns hot bytecode into native machine code at runtime. |
| **Distributed / portable** | Rich networking APIs; `int` is always 32-bit regardless of platform. |
| **Automatic memory management** | The JVM reclaims unreachable objects, avoiding most manual memory bugs. |

## What is *not* in Java (compared with C++)

No pointers, no operator overloading, no multiple inheritance of classes (interfaces fill that role), no manual `delete`.

## Modern Java highlights

- **Java 8**: lambdas, Streams, `Optional`, default methods, `java.time`.
- **Java 10–17**: `var`, switch expressions, text blocks, **records**, pattern matching for `instanceof`, **sealed classes**.
- **Java 21 (LTS)**: virtual threads, record patterns, sequenced collections.

## How to answer in an interview

Pick 4–5 features and *explain one in depth* — e.g. "platform independence: source → bytecode → JVM → JIT → machine code" — rather than reciting a list.

# JDK vs JRE vs JVM?
@ theory | Beginner | What each layer contains, how they relate, and the path from a .java file to a running program.

## The relationship

```text
JDK  =  JRE  +  development tools (javac, jar, javadoc, jshell, jlink...)
JRE  =  JVM  +  core class libraries (java.lang, java.util, ...)
JVM  =  executes bytecode (class loader + execution engine + memory areas)
```

| | Used for | Contains |
|---|---|---|
| **JVM** | **Running** bytecode | Class loader, bytecode verifier, interpreter, JIT compiler, garbage collector |
| **JRE** | Running Java applications | JVM + standard libraries + resources |
| **JDK** | **Developing** and running | JRE + compiler (`javac`) and tools |

Since Java 11 there is no separate JRE download — you install a JDK, or build a minimal runtime for your app with `jlink`.

## From source to execution

```text
Hello.java --javac--> Hello.class (bytecode) --java Hello--> JVM --> output
```

1. `javac` compiles to **platform-independent bytecode**.
2. The **class loader** loads `.class` files; the **verifier** checks them.
3. The **execution engine** interprets bytecode and the **JIT** compiles frequently-used ("hot") methods to native code.

## Why the JVM is platform-specific but bytecode is not

Each OS has its own JVM build that translates the same bytecode to that machine's instructions. That is what makes Java "write once, run anywhere".

## Interview tip

Be ready for *"Is Java interpreted or compiled?"* — **both**: compiled to bytecode, then interpreted and JIT-compiled by the JVM.

# What is garbage collection?
@ theory | Beginner | How the JVM finds and frees unreachable objects: reachability and GC roots, generations, minor vs major GC, what System.gc() really does and how to avoid leaks.

## Definition

**Garbage collection (GC)** is the JVM's automatic memory management: it finds objects that can no longer be used and reclaims their heap memory, so you never call `free()` or `delete`.

## Which objects are garbage?

An object is eligible when it is **unreachable from any GC root**. GC roots include local variables on thread stacks, static fields, active threads and JNI references. Java does **not** use reference counting, so circular references are collected fine.

```java
Order order = new Order();     // reachable through 'order'
order = null;                  // now unreachable -> eligible for GC (not collected immediately)
```

## Generational heap

Most objects die young (*weak generational hypothesis*), so the heap is split:

| Area | Contents | Collection |
|---|---|---|
| **Eden** | Newly allocated objects | **Minor GC** — fast, frequent |
| **Survivor S0/S1** | Objects that survived a minor GC (age counted) | copied between S0 and S1 |
| **Old (tenured)** | Long-lived objects promoted after enough survivals | **Major/Full GC** — slower |
| **Metaspace** | Class metadata (native memory) | when classes unload |

## Phases (conceptually)

1. **Mark** – traverse from the roots and mark reachable objects.
2. **Sweep / evacuate** – free unmarked objects or copy live ones to fresh regions.
3. **Compact** – remove fragmentation.

Many collectors **pause the application** ("stop-the-world") during parts of this; modern ones (G1, ZGC, Shenandoah) minimise pauses.

## Things people get wrong

- `System.gc()` is only a **hint**; the JVM may ignore it. Don't call it.
- Setting a reference to `null` doesn't free memory immediately, it only makes the object *eligible*.
- `finalize()` is deprecated and unreliable — use `try-with-resources` / `Cleaner`.
- GC removes unreachable objects, but **not objects you still reference by mistake** — that is a memory leak (e.g. a static map that keeps growing).

## Useful flags

`-Xms`/`-Xmx` (heap size), `-Xlog:gc*` (GC logs), `-XX:+UseG1GC`, `-XX:MaxGCPauseMillis=200`.

# What are different GC algorithms?
@ theory | Intermediate | Serial, Parallel, G1, ZGC and Shenandoah compared — goals, pause times, when to use each and how to select one.

## The collectors

| Collector | Flag | Goal | Notes |
|---|---|---|---|
| **Serial** | `-XX:+UseSerialGC` | Simplicity, tiny footprint | Single-threaded, stop-the-world. Small heaps, containers with 1 CPU |
| **Parallel** | `-XX:+UseParallelGC` | **Throughput** | Multiple GC threads; pauses can be long. Batch jobs |
| **G1** | `-XX:+UseG1GC` | Balanced throughput and **predictable pauses** | **Default since Java 9.** Region-based heap, collects the regions with most garbage first |
| **ZGC** | `-XX:+UseZGC` | **Ultra-low pauses** (sub-millisecond to few ms) | Mostly concurrent, scales to multi-terabyte heaps; generational mode in Java 21 |
| **Shenandoah** | `-XX:+UseShenandoahGC` | Low pauses | Concurrent compaction (OpenJDK distributions) |
| **Epsilon** | `-XX:+UseEpsilonGC` | No-op collector | Testing/performance experiments only |

> **CMS** (Concurrent Mark Sweep) was deprecated in Java 9 and **removed in Java 14**.

## How they differ

- **Stop-the-world (STW)** pauses stop all application threads. Serial/Parallel have the longest; ZGC/Shenandoah almost none.
- **Throughput** = fraction of time spent running your code instead of GC. Parallel maximises it.
- **Latency** = worst-case pause. ZGC/Shenandoah minimise it at some CPU/memory cost.
- **G1** divides the heap into equal regions (Eden/Survivor/Old are just roles of regions) and tries to meet `-XX:MaxGCPauseMillis`.

## Choosing

| Situation | Pick |
|---|---|
| Typical web service on modern JDK | **G1** (default) |
| Latency-sensitive (trading, real-time APIs), large heap | **ZGC** or Shenandoah |
| Offline batch processing, throughput matters | **Parallel** |
| Tiny container / single core | **Serial** |

## Tuning basics

Set `-Xms` equal to `-Xmx` to avoid resizing, enable GC logs (`-Xlog:gc*`) and measure before changing collectors — **don't tune blindly**.

# == vs .equals()?
@ theory | Beginner | Reference equality versus value equality, with String, Integer and custom-object examples and the pitfalls interviewers test.

## The difference

- **`==`** compares **references** for objects (are they the *same object* in memory?) and **values** for primitives.
- **`.equals()`** compares **logical content** — if the class overrides it. The default `Object.equals()` behaves like `==`.

```java
String a = "java";
String b = "java";
String c = new String("java");

System.out.println(a == b);        // true  — both point to the same pooled literal
System.out.println(a == c);        // false — c is a new object on the heap
System.out.println(a.equals(c));   // true  — same characters
```

## Common surprises

```java
Integer x = 127, y = 127;
System.out.println(x == y);        // true  — Integer cache covers -128..127
Integer p = 1000, q = 1000;
System.out.println(p == q);        // false — different objects
System.out.println(p.equals(q));   // true
```

## Custom classes

```java
class Point {
    final int x, y;
    Point(int x, int y) { this.x = x; this.y = y; }
}
new Point(1, 2).equals(new Point(1, 2));   // false — equals() not overridden, so it is reference equality
```

Override `equals()` **and** `hashCode()` (or use a `record`) to get value semantics.

## Summary table

| | `==` | `equals()` |
|---|---|---|
| Primitives | Compares values | n/a |
| Objects | Same reference? | Same content (if overridden) |
| Can be overridden | No | Yes |
| `null` safe | Yes | `null.equals(...)` → NPE |

## Best practice

Always compare Strings and boxed numbers with `equals()` (or `Objects.equals(a, b)` for null safety). Use `==` only for primitives, enums and genuine identity checks.

# Why should hashCode() be overridden when equals() is overridden?
@ theory | Intermediate | The equals/hashCode contract, what breaks in HashMap and HashSet when only equals is overridden, and a correct implementation.

## The contract

1. If `a.equals(b)` is **true**, then `a.hashCode() == b.hashCode()` **must** hold.
2. Equal hash codes do **not** imply equal objects (collisions are allowed).
3. `hashCode()` must be consistent while the fields used by `equals()` do not change.

## Why hash-based collections need it

`HashMap`/`HashSet` first use `hashCode()` to choose a **bucket**, and only then call `equals()` inside that bucket. If two equal objects produce different hash codes they land in **different buckets** and are never compared.

```java
class Employee {
    final int id;
    Employee(int id) { this.id = id; }
    @Override public boolean equals(Object o) {
        return o instanceof Employee e && e.id == id;
    }
    // hashCode() forgotten -> default identity hash
}

Set<Employee> set = new HashSet<>();
set.add(new Employee(1));
System.out.println(set.contains(new Employee(1)));   // false (usually) — duplicates also sneak in
```

## Correct implementation

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Employee e)) return false;
    return id == e.id;
}
@Override public int hashCode() {
    return Objects.hash(id);               // use the same fields as equals()
}
```

Or simply `record Employee(int id) {}` — equals/hashCode/toString are generated.

## Rules of thumb

- Use the **same fields** in both methods.
- Don't use **mutable fields**: changing one after the object is in a `HashSet` makes it unfindable.
- The reverse also matters: overriding `hashCode` without `equals` makes equal hash codes meaningless for lookups.

# Explain the String class and String Pool.
@ theory | Beginner | Immutable Strings, how the string pool saves memory, literals vs new String(), intern(), and common interview questions about object counts.

## String is immutable

Once created, a `String` cannot change; methods like `toUpperCase()` return a **new** String. Benefits: thread safety, safe use as `HashMap` keys (cached hash code), security (class names, URLs, credentials cannot be altered after validation) and the ability to **share** instances through the pool.

## The String pool

The **string constant pool** is a special area inside the heap where the JVM stores one copy of each distinct string literal.

```java
String s1 = "hello";            // literal -> placed in the pool
String s2 = "hello";            // same literal -> reuses the pooled object
String s3 = new String("hello");// always creates a NEW object on the heap

System.out.println(s1 == s2);          // true
System.out.println(s1 == s3);          // false
System.out.println(s1 == s3.intern()); // true — intern() returns the pooled instance
System.out.println(s1.equals(s3));     // true
```

## Classic question: how many objects?

`String s = new String("abc");` creates **up to two** objects: the literal `"abc"` in the pool (if not already there) and a new String object on the heap. `s` refers to the heap object.

## Concatenation

```java
String a = "ja" + "va";        // compile-time constant -> "java" in the pool (a == "java")
String b = "ja";
String c = b + "va";           // runtime concatenation -> new heap object (c != "java")
```

## Related classes

| Class | Mutable | Thread-safe | Use when |
|---|---|---|---|
| `String` | No | Yes | Constants, keys |
| `StringBuilder` | Yes | No | Building strings in loops |
| `StringBuffer` | Yes | Yes (synchronised) | Legacy |

Since Java 7 the pool lives in the **heap** (not PermGen), so unused pooled strings can be garbage-collected.

# What are wrapper classes?
@ theory | Beginner | The eight wrapper classes, why they exist (collections, generics, null), their caches and immutability, and the traps with == and null.

## Definition

A **wrapper class** is an object that holds a primitive value so it can be used where an object is required.

| Primitive | Wrapper |
|---|---|
| `byte` `short` `int` `long` | `Byte` `Short` `Integer` `Long` |
| `float` `double` | `Float` `Double` |
| `char` `boolean` | `Character` `Boolean` |

## Why they exist

- **Collections and generics only hold objects**: `List<int>` is illegal, `List<Integer>` works.
- They can represent **absence** with `null` (e.g. an optional database column).
- They provide utilities: `Integer.parseInt("42")`, `Integer.MAX_VALUE`, `Double.compare(a, b)`, `Character.isDigit(c)`.

```java
List<Integer> numbers = new ArrayList<>();
numbers.add(10);                       // int -> Integer (autoboxing)
int first = numbers.get(0);            // Integer -> int (unboxing)

int n = Integer.parseInt("123");       // String -> int
String s = Integer.toString(n);        // int -> String
```

## Important properties

- Wrapper objects are **immutable**.
- `Integer.valueOf(int)` uses a **cache for -128..127**, so `==` can be true for small values but false for larger ones — always use `equals()`.
- A wrapper can be `null`; unboxing a null throws **NullPointerException**.
- Wrappers use more memory and are slower than primitives; avoid them in tight loops.

## Primitive vs wrapper

| | Primitive | Wrapper |
|---|---|---|
| Can be null | No | Yes |
| Usable in generics | No | Yes |
| Memory | Small, on the stack/inline | Object header + value on the heap |
| Default (field) | `0`, `false` | `null` |

# Autoboxing and unboxing?
@ theory | Beginner | Automatic conversion between primitives and wrappers, what the compiler really generates, and the performance, null and caching pitfalls.

## Definitions

- **Autoboxing**: automatic conversion of a primitive to its wrapper object (`int` → `Integer`).
- **Unboxing**: automatic conversion of a wrapper back to a primitive (`Integer` → `int`).

```java
Integer boxed = 42;           // compiler writes: Integer.valueOf(42)
int primitive = boxed;        // compiler writes: boxed.intValue()

List<Integer> list = new ArrayList<>();
list.add(5);                  // autoboxing
int x = list.get(0) + 1;      // unboxing, arithmetic, then it can be boxed again
```

## Pitfalls

### 1. NullPointerException on unboxing

```java
Integer count = map.get("missing");   // null
int total = count + 1;                // NPE! unboxing null
```

### 2. Performance in loops

```java
Long sum = 0L;                        // boxed!
for (long i = 0; i < 1_000_000; i++)
    sum += i;                         // creates ~1 million Long objects
```

Use a primitive `long sum = 0;` instead.

### 3. `==` on boxed values

```java
Integer a = 127, b = 127;   System.out.println(a == b);   // true  (cache)
Integer c = 128, d = 128;   System.out.println(c == d);   // false (different objects)
```

### 4. Overload surprises

`list.remove(1)` on a `List<Integer>` removes the element **at index 1**; to remove the value 1 use `list.remove(Integer.valueOf(1))`.

## Summary

Autoboxing is convenient syntax, but it allocates objects, can throw NPEs and breaks `==`. Prefer primitives for arithmetic and counters; use wrappers only where objects are required (collections, generics, nullable values).

# What is final?
@ theory | Beginner | The final keyword on variables, methods, classes and parameters; final vs immutable; effectively final for lambdas; and typical interview traps.

## Meaning by usage

| Applied to | Effect | Example |
|---|---|---|
| **Variable** | Can be assigned **once** | `final int MAX = 10;` |
| **Method** | Cannot be **overridden** | `public final void pay() {}` |
| **Class** | Cannot be **extended** | `public final class String` |
| **Parameter / local** | Cannot be reassigned inside the method | `void f(final int x)` |

```java
final List<String> names = new ArrayList<>();
names.add("Asha");              // OK: the *object* can change
// names = new ArrayList<>();   // compile error: the *reference* cannot change

final int limit;                // blank final: must be assigned exactly once
limit = 5;
```

## `final` ≠ immutable

`final` makes the **reference** constant, not the object it points to. A truly immutable class (like `String`) needs: `final` class, `private final` fields, no setters and defensive copies of mutable inputs.

## Static constants

```java
public static final double PI = 3.14159;   // class-level constant, UPPER_SNAKE_CASE
```

## Effectively final and lambdas

Local variables captured by a lambda or inner class must be `final` or **effectively final** (never reassigned):

```java
int base = 10;                              // effectively final
Function<Integer, Integer> add = n -> n + base;
// base++;                                  // would make the lambda above fail to compile
```

## Why use it

- Safety: prevents accidental reassignment and unwanted overriding.
- Thread-safety: `final` fields have special visibility guarantees after construction.
- Design intent: marks classes not designed for inheritance (`final` utility classes).
- The JVM can optimise `final` methods and constants.

## Interview traps

`final` can't be combined with `abstract` (a class/method can't be both). A `final` method can still be **overloaded** — only overriding is prevented.

# final, finally, finalize()?
@ theory | Beginner | Three unrelated things with similar names: the final modifier, the finally block and the deprecated finalize() method, with a comparison table and code.

## Comparison

| | `final` | `finally` | `finalize()` |
|---|---|---|---|
| What it is | **Keyword** (modifier) | **Block** in exception handling | **Method** of `Object` |
| Purpose | Prevent reassignment / overriding / inheritance | Run cleanup code whether or not an exception occurs | Called by the GC before reclaiming an object |
| Status | Current | Current | **Deprecated** (Java 9), deprecated for removal (Java 18) |

## final

```java
final int x = 5;            // variable can't be reassigned
final class Util { }        // can't be extended
```

## finally

```java
Connection c = null;
try {
    c = dataSource.getConnection();
    // use the connection
} catch (SQLException e) {
    log.error("db error", e);
} finally {
    if (c != null) c.close();   // always executes (see 'Can finally be skipped?')
}
```

Modern code uses **try-with-resources** instead, which closes `AutoCloseable` resources automatically:

```java
try (Connection c = dataSource.getConnection()) {
    // use it
}
```

## finalize()

```java
@Override protected void finalize() { /* release resources */ }   // don't do this
```

Problems: no guarantee **when** (or even if) it runs, slows GC, can resurrect objects and swallows exceptions. Use `try-with-resources` or `java.lang.ref.Cleaner` instead.

## Interview tip

The three share a root word but nothing else — say that first, then give one line for each.

# Checked vs unchecked exceptions?
@ theory | Beginner | The exception hierarchy, what the compiler enforces, when to use each kind, with code and the usual interview follow-ups.

## Hierarchy

```text
Throwable
 ├── Error                 (unchecked – JVM problems: OutOfMemoryError, StackOverflowError)
 └── Exception
      ├── IOException, SQLException ...   (CHECKED)
      └── RuntimeException                 (UNCHECKED)
           ├── NullPointerException
           ├── IllegalArgumentException
           └── IndexOutOfBoundsException ...
```

## Difference

| | Checked | Unchecked |
|---|---|---|
| Superclass | `Exception` (not `RuntimeException`) | `RuntimeException` / `Error` |
| Checked at | **Compile time** — must be caught or declared with `throws` | Not enforced |
| Represents | **Recoverable**, expected conditions (file missing, network error) | **Programming bugs** (null access, bad argument) |
| Examples | `IOException`, `SQLException`, `InterruptedException` | `NullPointerException`, `ArithmeticException` |

## Code

```java
// Checked: the compiler forces you to handle it
void read(String path) throws IOException {
    Files.readString(Path.of(path));
}

try {
    read("data.txt");
} catch (IOException e) {
    log.warn("Could not read file", e);
}

// Unchecked: no declaration required
int divide(int a, int b) {
    return a / b;            // may throw ArithmeticException
}
```

## Custom exceptions

```java
class InsufficientFundsException extends Exception { }            // checked: caller must react
class InvalidOrderException extends RuntimeException { }          // unchecked: indicates a bug / bad input
```

## Which should you use?

Modern frameworks such as Spring prefer **unchecked** exceptions: they keep method signatures clean and let a central handler deal with errors. Use checked exceptions only when the caller can realistically recover.

> **Spring note:** `@Transactional` rolls back on unchecked exceptions by default but **commits** on checked ones unless you set `rollbackFor`.

# throw vs throws?
@ theory | Beginner | The throw statement versus the throws clause: where each is used, syntax, and examples including custom and re-thrown exceptions.

## Difference

| | `throw` | `throws` |
|---|---|---|
| What | **Statement** that actually throws an exception object | **Clause** in the method signature declaring *possible* exceptions |
| Where | Inside a method/block | After the parameter list |
| Followed by | One exception **instance** (`new X()`) | One or more exception **classes**, comma separated |
| Purpose | Raise the exception now | Warn callers they must handle/declare it |

## Code

```java
public void withdraw(double amount) throws InsufficientFundsException {   // throws: declaration
    if (amount > balance) {
        throw new InsufficientFundsException("Balance too low");           // throw: raises it
    }
    balance -= amount;
}

try {
    account.withdraw(500);
} catch (InsufficientFundsException e) {
    System.out.println(e.getMessage());
}
```

## More points

- `throw` can throw only **one** exception at a time; `throws` can list several (`throws IOException, SQLException`).
- A **checked** exception must be caught or declared with `throws`; for unchecked exceptions `throws` is optional.
- You can re-throw or wrap an exception, keeping the cause:

```java
try {
    repository.save(user);
} catch (SQLException e) {
    throw new DataAccessException("Could not save user", e);   // preserve the original as the cause
}
```

- `throw null;` compiles but throws a `NullPointerException`.

# Can we have multiple catch blocks?
@ theory | Beginner | Several catch blocks for one try, ordering rules (specific before general), multi-catch with a pipe, and what happens when none match.

## Yes

A single `try` can be followed by several `catch` blocks; Java runs the **first one whose type matches** the thrown exception and skips the rest.

```java
try {
    String text = Files.readString(Path.of(file));
    int number = Integer.parseInt(text.trim());
} catch (NoSuchFileException e) {            // most specific first
    log.error("File missing: {}", file);
} catch (IOException e) {                    // broader IO problems
    log.error("Read failed", e);
} catch (NumberFormatException e) {          // unrelated type
    log.error("Not a number", e);
} catch (Exception e) {                      // general fallback last
    log.error("Unexpected", e);
}
```

## Ordering rule

Catch blocks must go from **most specific to most general**. Putting a superclass first makes the later subclass block unreachable, and the compiler reports an error:

```java
catch (Exception e) { }
catch (IOException e) { }     // compile error: already caught by Exception
```

## Multi-catch (Java 7+)

When several unrelated exceptions are handled the same way:

```java
try { ... }
catch (IOException | SQLException e) {      // types must not be related by inheritance
    log.error("I/O or DB failure", e);       // 'e' is effectively final
}
```

## Other points

- Only **one** catch block executes for a single exception.
- If no block matches, the exception propagates up (and `finally` still runs).
- Don't catch `Exception`/`Throwable` blindly or leave a catch block empty — you hide bugs.

# Can finally block be skipped?
@ theory | Intermediate | finally almost always runs; the exceptions are System.exit, JVM crashes, infinite loops and daemon thread termination — plus the return-in-finally trap.

## Normal behaviour

`finally` runs after the try/catch **whether or not an exception occurred**, even if the try block executes `return`:

```java
static int test() {
    try {
        return 1;
    } finally {
        System.out.println("finally runs before the method actually returns");
    }
}
```

## When it does **not** complete

| Situation | Why |
|---|---|
| `System.exit(0)` (or `Runtime.halt`) in `try`/`catch` | The JVM shuts down immediately |
| JVM crash, `kill -9`, power failure, `OutOfMemoryError` killing the process | Nothing can run |
| **Infinite loop** or permanent deadlock inside `try` | Execution never reaches `finally` |
| The thread running the code is a **daemon** thread and the JVM exits when all user threads finish | The daemon is abruptly stopped |

```java
try {
    System.out.println("in try");
    System.exit(0);              // finally is skipped
} finally {
    System.out.println("never printed");
}
```

## The return-in-finally trap

```java
static int bad() {
    try {
        throw new RuntimeException("lost!");
    } finally {
        return 42;               // overrides the exception: it is silently swallowed
    }
}
```

A `return` (or a thrown exception) inside `finally` **replaces** whatever the try/catch was doing. Avoid it.

## Best practice

Use `finally` (or better, **try-with-resources**) for cleanup only; never put business logic or `return` statements in it.

# What are Java 8 features?
@ theory | Beginner | Lambdas, functional interfaces, Streams, Optional, default methods, method references, java.time and more — each with a one-line example.

Java 8 (2014) was the biggest language update since generics. It added **functional programming** to Java.

| Feature | What it gives you | Example |
|---|---|---|
| **Lambda expressions** | Concise anonymous functions | `(a, b) -> a + b` |
| **Functional interfaces** | Interfaces with one abstract method, target type of lambdas | `Predicate<T>`, `Function<T,R>`, `Runnable` |
| **Stream API** | Declarative processing of collections | `list.stream().filter(...).map(...).toList()` |
| **Method references** | Shorthand for lambdas that call one method | `String::toUpperCase` |
| **Optional** | Explicit container for "maybe absent" values | `Optional.ofNullable(user)` |
| **Default & static interface methods** | Add behaviour to interfaces without breaking implementers | `default void log() {}` |
| **`java.time` API** | Immutable, thread-safe date/time | `LocalDate.now()`, `Duration`, `ZonedDateTime` |
| **`CompletableFuture`** | Composable asynchronous programming | `supplyAsync(...).thenApply(...)` |
| **Nashorn, `Base64`, `StringJoiner`, repeating annotations** | Smaller additions | `Base64.getEncoder()` |

## A taste of the difference

```java
// Before Java 8
List<String> result = new ArrayList<>();
for (Employee e : employees) {
    if (e.getSalary() > 50_000) {
        result.add(e.getName().toUpperCase());
    }
}
Collections.sort(result);

// Java 8
List<String> result = employees.stream()
    .filter(e -> e.getSalary() > 50_000)
    .map(e -> e.getName().toUpperCase())
    .sorted()
    .collect(Collectors.toList());
```

## Why it matters

Less boilerplate, easier parallelism (`parallelStream()`), and code that says *what* you want rather than *how* to loop. Almost every modern Java codebase uses Streams, lambdas and Optional daily.

# What is a functional interface?
@ theory | Beginner | An interface with exactly one abstract method: @FunctionalInterface, the built-in ones, custom examples and how lambdas map to them.

## Definition

A **functional interface** has **exactly one abstract method** (SAM — single abstract method). It may still have any number of `default`, `static` and `Object`-method declarations. Functional interfaces are the **target types for lambdas and method references**.

```java
@FunctionalInterface
public interface Validator<T> {
    boolean validate(T value);                       // the single abstract method

    default Validator<T> and(Validator<T> other) {   // default methods are allowed
        return v -> validate(v) && other.validate(v);
    }
}

Validator<String> notBlank = s -> !s.isBlank();
Validator<String> shortText = s -> s.length() < 20;
System.out.println(notBlank.and(shortText).validate("hello"));    // true
```

`@FunctionalInterface` is optional but recommended: the compiler **errors** if you accidentally add a second abstract method.

## Built-in functional interfaces (`java.util.function`)

| Interface | Method | Meaning |
|---|---|---|
| `Predicate<T>` | `boolean test(T)` | Condition |
| `Function<T,R>` | `R apply(T)` | Transform |
| `Consumer<T>` | `void accept(T)` | Use a value, return nothing |
| `Supplier<T>` | `T get()` | Produce a value |
| `BiFunction<T,U,R>`, `UnaryOperator<T>`, `BinaryOperator<T>` | | Two-argument and same-type variants |

Older ones in the JDK also qualify: `Runnable`, `Callable<V>`, `Comparator<T>`.

## Using it

```java
Comparator<String> byLength = (a, b) -> Integer.compare(a.length(), b.length());
Runnable task = () -> System.out.println("running");
new Thread(task).start();
```

## Interview traps

- An interface that **re-declares `equals()`** (an `Object` method) still counts as functional.
- An interface that extends another and adds a second abstract method is **not** functional.
- The lambda body's parameter/return types must match the interface method.

# What is a lambda expression?
@ theory | Beginner | Syntax, how lambdas relate to functional interfaces and anonymous classes, variable capture rules and examples.

## Definition

A **lambda expression** is a short, anonymous implementation of a functional interface's single method — essentially *a function you can pass around*.

```text
(parameters) -> expression
(parameters) -> { statements; }
```

## Examples

```java
Runnable r = () -> System.out.println("Hello");                    // no parameters
Function<Integer, Integer> square = x -> x * x;                    // one parameter, parentheses optional
BinaryOperator<Integer> add = (a, b) -> a + b;                     // two parameters
Comparator<String> byLen = (a, b) -> {                             // block body
    int diff = a.length() - b.length();
    return diff;
};

list.sort((a, b) -> a.getAge() - b.getAge());
list.forEach(x -> System.out.println(x));
```

## Compared with an anonymous class

```java
new Thread(new Runnable() {                  // verbose
    @Override public void run() { System.out.println("hi"); }
}).start();

new Thread(() -> System.out.println("hi")).start();    // lambda
```

| | Lambda | Anonymous class |
|---|---|---|
| `this` refers to | The **enclosing** class | The anonymous object itself |
| Creates | An `invokedynamic` call site (no extra class file) | A separate `.class` file |
| Can implement | Only functional interfaces | Any interface or class |

## Variable capture

A lambda can use local variables from the enclosing scope only if they are **final or effectively final** (never reassigned). Instance and static fields can be changed freely.

```java
int factor = 3;                              // effectively final
list.stream().map(n -> n * factor);          // OK
// factor++;                                 // would break the lambda above
```

## Why lambdas

Less code, readable stream pipelines, easy callbacks and behaviour parameterisation (`filter(e -> e.isActive())`).

# Predicate vs Function vs Consumer vs Supplier?
@ theory | Beginner | The four core functional interfaces compared by input/output, with examples and the composition methods interviewers like to ask about.

## At a glance

| Interface | Abstract method | Input → Output | Used by |
|---|---|---|---|
| **Predicate<T>** | `boolean test(T t)` | T → boolean | `filter`, `removeIf`, `anyMatch` |
| **Function<T,R>** | `R apply(T t)` | T → R | `map`, `computeIfAbsent` |
| **Consumer<T>** | `void accept(T t)` | T → nothing | `forEach`, `peek` |
| **Supplier<T>** | `T get()` | nothing → T | `Optional.orElseGet`, lazy values, `Stream.generate` |

Memory aid: *Predicate = question, Function = transformation, Consumer = side effect, Supplier = factory.*

## Examples

```java
Predicate<String> isLong = s -> s.length() > 5;
Function<String, Integer> length = String::length;
Consumer<String> printer = System.out::println;
Supplier<List<String>> listFactory = ArrayList::new;

List<String> words = List.of("java", "streams", "lambda", "go");

words.stream()
     .filter(isLong)                // Predicate
     .map(String::toUpperCase)      // Function
     .forEach(printer);             // Consumer   -> STREAMS, LAMBDA

List<String> fresh = listFactory.get();    // Supplier
```

## Composition methods

```java
Predicate<String> startsWithJ = s -> s.startsWith("j");
Predicate<String> both = isLong.and(startsWithJ);          // and / or / negate
Predicate<String> notLong = isLong.negate();

Function<Integer, Integer> plusOne = x -> x + 1;
Function<Integer, Integer> doubled = x -> x * 2;
plusOne.andThen(doubled).apply(3);      // (3+1)*2 = 8
plusOne.compose(doubled).apply(3);      // (3*2)+1 = 7

Consumer<String> log = s -> System.out.println("LOG " + s);
log.andThen(printer).accept("x");
```

## Variants

`BiPredicate`, `BiFunction`, `BiConsumer` take two inputs; `UnaryOperator<T>` is `Function<T,T>`; `IntPredicate`, `IntFunction`, `ToIntFunction`… avoid boxing for primitives.

# What is Stream API?
@ theory | Beginner | Streams as pipelines of source, intermediate and terminal operations: key properties, a worked example and how streams differ from collections.

## Definition

A **Stream** (`java.util.stream`) is a sequence of elements supporting **declarative, pipelined** operations — filter, map, sort, reduce — over a data source such as a collection or array. It is *not* a data structure; it does not store elements.

## Pipeline structure

```text
source  ->  intermediate operations (lazy)  ->  terminal operation (triggers work)
list.stream().filter(...).map(...).sorted()  .collect(...)
```

```java
record Employee(String name, String dept, double salary) { }

List<String> topEarners = employees.stream()                  // 1. source
    .filter(e -> e.dept().equals("IT"))                       // 2. intermediate
    .sorted(Comparator.comparingDouble(Employee::salary).reversed())
    .limit(3)
    .map(Employee::name)
    .toList();                                                // 3. terminal -> runs the pipeline
```

## Key properties

| Property | Meaning |
|---|---|
| **Lazy** | Intermediate operations do nothing until a terminal operation runs |
| **Single use** | A stream can be traversed once; reuse throws `IllegalStateException` |
| **Non-mutating** | Operations create a new stream; the source collection is unchanged |
| **Internal iteration** | The library controls the loop (enables optimisation and parallelism) |
| **Can be parallel** | `parallelStream()` splits work across threads |

## Stream vs Collection

| | Collection | Stream |
|---|---|---|
| Stores data | Yes | No — computes on demand |
| Traversal | Many times | Once |
| Iteration | External (`for`) | Internal |
| Size | Finite | Can be infinite (`Stream.iterate`) |

## Useful sources and collectors

`Stream.of(...)`, `Arrays.stream(arr)`, `IntStream.range(1, 10)`, `Files.lines(path)`; collectors: `toList`, `toSet`, `toMap`, `groupingBy`, `partitioningBy`, `joining`, `counting`.

```java
Map<String, Long> countByDept = employees.stream()
    .collect(Collectors.groupingBy(Employee::dept, Collectors.counting()));
```

# map() vs flatMap()?
@ coding | Intermediate | One-to-one versus one-to-many transformations with a clear example of flattening nested lists and Optionals.

## The difference

| | `map` | `flatMap` |
|---|---|---|
| Function returns | A **single value** `R` | A **stream** (`Stream<R>`) |
| Mapping | one → one | one → many (zero or more) |
| Result | `Stream<R>` | Stream with the results **flattened** into one |

## Example 1: nested lists

```java
List<List<Integer>> nested = List.of(List.of(1, 2), List.of(3, 4), List.of(5));

// map keeps the nesting: Stream<List<Integer>>
List<List<Integer>> same = nested.stream().map(l -> l).toList();

// flatMap flattens: Stream<Integer>
List<Integer> flat = nested.stream()
    .flatMap(List::stream)
    .toList();                       // [1, 2, 3, 4, 5]
```

## Example 2: splitting text into words

```java
List<String> lines = List.of("java is fun", "streams are powerful");

List<String> words = lines.stream()
    .flatMap(line -> Arrays.stream(line.split(" ")))
    .toList();                       // [java, is, fun, streams, are, powerful]

lines.stream().map(l -> l.split(" ")).toList();     // List<String[]> — arrays, not flattened
```

## Example 3: objects with collections

```java
record Order(String id, List<String> items) { }

List<String> allItems = orders.stream()
    .flatMap(o -> o.items().stream())
    .distinct()
    .toList();
```

## Same idea for Optional

```java
Optional<String> city = findUser(id)               // Optional<User>
    .flatMap(User::getAddress)                      // getAddress() returns Optional<Address>
    .map(Address::getCity);                         // avoids Optional<Optional<...>>
```

## Rule of thumb

If your mapping function itself returns a collection, stream or Optional and you want a *flat* result, use **`flatMap`**; otherwise use `map`.

# filter() vs map()?
@ coding | Beginner | filter selects elements, map transforms them — with a combined pipeline and a note on how element count changes.

## The difference

| | `filter(Predicate<T>)` | `map(Function<T,R>)` |
|---|---|---|
| Purpose | **Keep** only elements that satisfy a condition | **Transform** each element into another value |
| Lambda returns | `boolean` | Any type `R` |
| Number of elements | Same or **fewer** | **Same** |
| Element type | Unchanged (`Stream<T>`) | Can change (`Stream<R>`) |

## Examples

```java
List<Integer> numbers = List.of(1, 2, 3, 4, 5, 6);

numbers.stream().filter(n -> n % 2 == 0).toList();        // [2, 4, 6]   fewer elements
numbers.stream().map(n -> n * n).toList();                 // [1, 4, 9, 16, 25, 36]   same count
```

## Together

```java
record Employee(String name, double salary, boolean active) { }

List<String> names = employees.stream()
    .filter(Employee::active)                  // keep active employees
    .filter(e -> e.salary() > 50_000)          // and well paid
    .map(Employee::name)                       // Stream<Employee> -> Stream<String>
    .map(String::toUpperCase)
    .toList();
```

## Performance tip

Put **`filter` before `map`** (and before `sorted`) so expensive operations run on fewer elements.

## Don't confuse with

- `mapToInt`/`mapToDouble` – map into primitive streams to avoid boxing.
- `flatMap` – when each element maps to many.
- `peek` – debugging only.

# findFirst() vs findAny()?
@ theory | Intermediate | Both return an Optional; findFirst respects encounter order while findAny is free to return any element, which matters for parallel streams.

## Difference

| | `findFirst()` | `findAny()` |
|---|---|---|
| Returns | `Optional<T>` of the **first** element in encounter order | `Optional<T>` of **any** element |
| Sequential stream | Same result as `findAny` in practice (usually the first) | Usually the first |
| **Parallel stream** | Must preserve order → more coordination | Returns whichever element a thread finds first → **faster** |
| Deterministic? | **Yes** | **No** (in parallel) |
| Empty stream | `Optional.empty()` | `Optional.empty()` |

Both are **short-circuiting** terminal operations: the stream stops as soon as a match is found.

## Example

```java
List<String> names = List.of("Asha", "Ravi", "Meera", "Rahul");

Optional<String> first = names.stream()
    .filter(n -> n.startsWith("R"))
    .findFirst();                      // Optional[Ravi] — always

Optional<String> any = names.parallelStream()
    .filter(n -> n.startsWith("R"))
    .findAny();                        // Optional[Ravi] or Optional[Rahul]
```

## Choosing

- Need the **first element in order** (earliest event, lowest id) → `findFirst`.
- Only care that **some** element matches (e.g. existence check, picking any available server) → `findAny`, especially with `parallelStream`.
- For a yes/no answer use `anyMatch`, which is clearer than `findAny().isPresent()`.

## Null warning

Both throw `NullPointerException` if the selected element is `null`, because `Optional` cannot hold null.

# forEach() vs forEachOrdered()?
@ theory | Intermediate | The difference only appears in parallel streams: forEach has no ordering guarantee while forEachOrdered preserves encounter order at a performance cost.

## Difference

| | `forEach` | `forEachOrdered` |
|---|---|---|
| Order guarantee | **None** for parallel streams | **Encounter order** is preserved |
| Sequential stream | Processes in order | Processes in order |
| Parallel stream | Fast; elements handled as threads finish | Slower; threads coordinate to keep order |

## Demonstration

```java
List<Integer> nums = List.of(1, 2, 3, 4, 5, 6, 7, 8);

nums.parallelStream().forEach(n -> System.out.print(n + " "));
// possible output: 6 7 5 8 2 1 4 3   (unpredictable)

nums.parallelStream().forEachOrdered(n -> System.out.print(n + " "));
// always: 1 2 3 4 5 6 7 8   (but processing is not truly parallel for the printing step)
```

## When to use which

- Order doesn't matter (updating independent items, sending notifications) → `forEach`.
- The output order matters (printing, writing a file line by line) → `forEachOrdered`.
- If you need ordered *results*, prefer collecting (`toList()`), which preserves order and is parallel-friendly.

## Side-effect warning

Both are terminal operations meant for side effects. Do **not** mutate shared non-thread-safe state inside them in parallel streams:

```java
List<Integer> out = new ArrayList<>();
nums.parallelStream().forEach(out::add);     // BUG: ArrayList is not thread-safe
List<Integer> safe = nums.parallelStream().toList();   // correct
```

# Intermediate vs terminal operations?
@ theory | Beginner | Lazy intermediate operations versus the terminal operation that triggers the pipeline, with lists of each and a demonstration of laziness.

## The two kinds

| | Intermediate | Terminal |
|---|---|---|
| Returns | **Another Stream** | A **result** (value, collection, `void`, `Optional`) |
| Execution | **Lazy** — only builds the pipeline | **Triggers** the whole pipeline |
| How many | Zero or many in a chain | Exactly one, at the end |
| After it | Stream still usable | Stream is **consumed** (cannot be reused) |

## Common operations

**Intermediate:** `filter`, `map`, `flatMap`, `distinct`, `sorted`, `limit`, `skip`, `peek`, `takeWhile`, `dropWhile`, `mapToInt`.

**Terminal:** `forEach`, `collect`, `toList`, `reduce`, `count`, `min`/`max`, `anyMatch`/`allMatch`/`noneMatch`, `findFirst`/`findAny`, `toArray`.

## Laziness in action

```java
Stream<String> s = List.of("a", "bb", "ccc").stream()
    .filter(x -> { System.out.println("filter " + x); return x.length() > 1; })
    .map(x -> { System.out.println("map " + x); return x.toUpperCase(); });

System.out.println("nothing printed yet");     // no terminal operation -> no work done

List<String> result = s.toList();              // now: filter a, filter bb, map bb, filter ccc, map ccc
```

Elements flow through the pipeline **one at a time** (vertical processing), not stage by stage. With a short-circuiting operation like `limit(2)` or `findFirst()`, the rest of the data is never touched.

## Stateless vs stateful

`filter`/`map` are **stateless**; `sorted`/`distinct` are **stateful** — they may need to see all elements before emitting any, which affects performance and parallelism.

## Reusing a stream

```java
Stream<Integer> st = Stream.of(1, 2, 3);
st.forEach(System.out::println);
st.count();      // IllegalStateException: stream has already been operated upon or closed
```

# What is Parallel Streams
@ theory | Intermediate | How parallelStream splits work over the ForkJoinPool, when it speeds things up and the thread-safety rules you must follow.

## What it is

A **parallel stream** processes elements **concurrently** by splitting the data into chunks and running them on threads from the common **ForkJoinPool** (default size ≈ number of CPU cores − 1), then merging the partial results.

```java
long count = numbers.parallelStream()
    .filter(n -> isPrime(n))
    .count();

// or switch an existing stream
numbers.stream().parallel().map(...).collect(...);
numbers.parallelStream().sequential();      // switch back
```

## How it works

1. The source is split with a **Spliterator** (ArrayList and arrays split very well; LinkedList, `Stream.iterate` split badly).
2. Sub-tasks run in the ForkJoinPool (**fork**).
3. Partial results are combined (**join**), e.g. via `collect` combiners or `reduce` combiners.

## When it helps

- **Large** data sets (tens of thousands of elements or more).
- **CPU-bound**, independent computations per element.
- Cheap splitting (`ArrayList`, arrays, `IntStream.range`).
- **Stateless, non-interfering** operations.

## Rules for correctness

```java
// WRONG: shared mutable state
List<Integer> result = new ArrayList<>();
list.parallelStream().forEach(result::add);          // race condition

// RIGHT: let the stream collect
List<Integer> result = list.parallelStream().map(x -> x * 2).toList();
```

- Operations must be **associative** (e.g. sum works; subtraction does not) for `reduce`.
- Avoid blocking I/O inside the lambda: it ties up the shared pool for the entire JVM.

## Measure before using

Parallel streams have overhead (splitting, thread hand-off). For small data or trivial operations a sequential stream is **faster**. Always benchmark (JMH).

# What is lazy evaluation in streams?
@ theory | Intermediate | Why streams do nothing until a terminal operation, how elements flow one by one, and how short-circuiting and infinite streams depend on it.

## Definition

**Lazy evaluation** means intermediate operations (`filter`, `map`, `sorted`…) are only **recorded**, not executed. The work happens when a **terminal operation** (`collect`, `count`, `findFirst`…) pulls elements through the pipeline.

```java
Stream<Integer> pipeline = List.of(1, 2, 3, 4, 5).stream()
    .filter(n -> { System.out.println("filter " + n); return n % 2 == 1; })
    .map(n -> { System.out.println("map " + n); return n * 10; });
// nothing printed so far

Optional<Integer> first = pipeline.findFirst();
// filter 1
// map 1        <- stops here: the first result is found, elements 2..5 are never processed
```

## Benefits

1. **Short-circuiting** – `findFirst`, `anyMatch`, `limit` stop as soon as the answer is known, saving work.
2. **Efficiency through loop fusion** – all operations are applied to each element in a single pass; no intermediate collections are created.
3. **Infinite streams** become possible:

```java
List<Integer> firstTenEvens = Stream.iterate(0, n -> n + 2)    // infinite source
    .limit(10)
    .toList();
```

4. **Optimisation freedom** – the library can reorder or fuse stages.

## What breaks laziness

Stateful operations such as `sorted()` and `distinct()` must see (almost) all elements before producing output, so they act as barriers.

## Gotcha

Because nothing runs until the terminal operation, a stream that is built but never terminated does **nothing** — a common silent bug:

```java
list.stream().map(x -> { save(x); return x; });     // never executes!
```

# Sequential vs parallel streams?
@ theory | Intermediate | Single-threaded versus fork/join processing: differences in execution, ordering, overhead, safety and when to pick each.

## Comparison

| | Sequential stream | Parallel stream |
|---|---|---|
| Threads | One (the calling thread) | Many (common ForkJoinPool) |
| Order of processing | Encounter order | Not guaranteed (results can still be ordered) |
| Overhead | None | Splitting, scheduling, merging |
| Best for | Small data, I/O, ordered or stateful work | Large CPU-bound, independent tasks |
| Thread safety needed in lambdas | No | **Yes** (no shared mutable state) |
| Debugging | Simple | Harder (non-deterministic) |
| Created by | `stream()` | `parallelStream()` or `stream().parallel()` |

## Example

```java
long start = System.nanoTime();
long sequential = LongStream.rangeClosed(1, 50_000_000).filter(Main::isPrime).count();
System.out.println("seq " + (System.nanoTime() - start) / 1_000_000 + " ms");

start = System.nanoTime();
long parallel = LongStream.rangeClosed(1, 50_000_000).parallel().filter(Main::isPrime).count();
System.out.println("par " + (System.nanoTime() - start) / 1_000_000 + " ms");   // faster on multi-core, CPU-bound work
```

## Decision guide

Use **sequential** by default. Switch to parallel only when:

1. the data set is large,
2. each element needs significant CPU work,
3. the source splits well (`ArrayList`, arrays, ranges),
4. operations are stateless and independent,
5. and a **benchmark proves** it helps.

## Note

All elements of one pipeline are either sequential or parallel — the **last** call to `.parallel()` or `.sequential()` decides for the whole pipeline.

# When should you avoid parallel streams?
@ theory | Intermediate | Small data, I/O or blocking calls, shared mutable state, order-dependent logic and poorly splittable sources — with examples and alternatives.

## Avoid parallel streams when…

| Situation | Why it is a problem |
|---|---|
| **Small data sets** | Splitting and merging overhead exceeds the gain |
| **Blocking or I/O work** (HTTP calls, DB queries, file reads) | Blocks threads of the **shared common pool**, slowing every other parallel stream in the JVM |
| **Shared mutable state** | Race conditions and wrong results |
| **Order-dependent logic** (`forEach`, `limit`, `findFirst`, `skip` on ordered streams) | Requires coordination and may be *slower* than sequential |
| **Poorly splittable sources** (`LinkedList`, `Stream.iterate`, `BufferedReader.lines`) | Cannot divide the work evenly |
| **Inside an already parallel/threaded environment** (web request threads) | Competes for CPU with request handling |
| **Non-associative or stateful operations** in `reduce`/`collect` | Incorrect results |
| **When you can't measure it** | Gains are unpredictable; the code is harder to debug |

## Bad example

```java
users.parallelStream()
     .map(u -> httpClient.fetchProfile(u.id()))      // blocking network call in the common pool
     .toList();
```

Better: use a dedicated `ExecutorService`, `CompletableFuture`, or **virtual threads** (Java 21).

```java
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    List<Future<Profile>> futures = users.stream()
        .map(u -> executor.submit(() -> httpClient.fetchProfile(u.id())))
        .toList();
}
```

## Rule

Parallel streams are for **CPU-bound, independent, side-effect-free work on large, easily-split data** — and only after benchmarking.

# Optional — why and how to use it?
@ coding | Intermediate | Avoiding null with Optional: creation, safe access, transformation, good and bad usage and the methods to remember.

## Why

`Optional<T>` is a container that **may or may not hold a value**. It makes "this method might return nothing" part of the type, so callers cannot forget to handle it, reducing `NullPointerException`s.

## Creating

```java
Optional<String> a = Optional.of("java");          // value must NOT be null (NPE otherwise)
Optional<String> b = Optional.ofNullable(name);    // null -> empty
Optional<String> c = Optional.empty();
```

## Using it

```java
Optional<User> user = userRepository.findByEmail(email);

String name = user.map(User::getName).orElse("Guest");                    // default value
String city = user.map(User::getAddress).map(Address::getCity)
                  .orElseGet(() -> loadDefaultCity());                    // lazy default (Supplier)
User u = user.orElseThrow(() -> new UserNotFoundException(email));        // fail explicitly

user.ifPresent(x -> log.info("Found {}", x));                             // act if present
user.ifPresentOrElse(x -> send(x), () -> log.warn("none"));               // Java 9
Optional<User> adult = user.filter(x -> x.getAge() >= 18);
```

## Key methods

| Method | Purpose |
|---|---|
| `map` / `flatMap` | Transform the value (flatMap when the function returns an Optional) |
| `filter` | Keep value only if predicate matches |
| `orElse(x)` / `orElseGet(supplier)` | Default value (`orElse` always evaluates its argument!) |
| `orElseThrow(...)` | Throw if empty |
| `isPresent()` / `isEmpty()` | Check — prefer the functional methods above |

## Do and don't

- **Do** return `Optional` from methods that may have no result (repository finders).
- **Don't** use it for fields, method parameters or collection elements; return an **empty collection**, not `Optional<List<T>>`.
- **Don't** write `if (opt.isPresent()) { opt.get() ... }` — that is just a null check in disguise.
- `get()` on an empty Optional throws `NoSuchElementException`; avoid it.
- `Optional` is not `Serializable` and not intended for JSON fields.

# Method references?
@ theory | Beginner | The four kinds of method references (static, bound, unbound, constructor), each with the equivalent lambda and when to use them.

## What

A **method reference** (`::`) is a shorthand for a lambda that does nothing except call an existing method or constructor. It makes code shorter and more readable.

## The four kinds

| Kind | Syntax | Equivalent lambda |
|---|---|---|
| **Static method** | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| **Instance method of a particular object** (bound) | `System.out::println` | `x -> System.out.println(x)` |
| **Instance method of an arbitrary object of a type** (unbound) | `String::toUpperCase` | `s -> s.toUpperCase()` |
| **Constructor** | `ArrayList::new` | `() -> new ArrayList<>()` |

## Examples

```java
List<String> names = List.of("asha", "ravi", "meera");

names.forEach(System.out::println);                          // bound: this particular PrintStream
List<String> upper = names.stream().map(String::toUpperCase).toList();      // unbound
List<Integer> nums = Stream.of("1", "2", "3").map(Integer::parseInt).toList();   // static
Supplier<List<String>> factory = ArrayList::new;                              // constructor
Function<String, User> create = User::new;                                    // constructor with an argument
String[] arr = names.stream().toArray(String[]::new);                         // array constructor

names.sort(String::compareToIgnoreCase);                      // unbound with two arguments: a.compareToIgnoreCase(b)
```

## Reading the unbound form

`String::compareToIgnoreCase` as a `Comparator<String>` means `(a, b) -> a.compareToIgnoreCase(b)`: the **first** argument becomes the receiver and the rest are passed as parameters.

## When to prefer a lambda

If the lambda does more than call one method or you need to adapt parameters (`x -> process(x, extra)`), a lambda is clearer.

# Default and static methods in interfaces?
@ theory | Intermediate | Why Java 8 added them, syntax, the diamond-conflict resolution rules and how they differ from abstract classes.

## Why they exist

Before Java 8, adding a method to an interface **broke every implementing class**. **Default methods** let an interface evolve with a ready-made implementation. This is how `List.sort()`, `Collection.stream()` and `Map.forEach()` were added without breaking existing code.

```java
public interface Vehicle {
    String name();

    default String describe() {                       // inherited by implementations; may be overridden
        return "Vehicle: " + name();
    }

    static Vehicle of(String name) {                  // utility method called as Vehicle.of(...)
        return () -> name;
    }
}

class Car implements Vehicle {
    public String name() { return "Car"; }
    // describe() is inherited
}
```

## Static methods

Belong to the interface itself (not inherited by implementations); good for factory/helper methods. Call them as `Vehicle.of("Bike")`.

## The diamond problem and its rules

If a class inherits the same default method from two interfaces, the compiler forces you to resolve it:

```java
interface A { default void hello() { System.out.println("A"); } }
interface B { default void hello() { System.out.println("B"); } }

class C implements A, B {
    @Override public void hello() {
        A.super.hello();                 // explicitly choose (or write your own)
    }
}
```

Rules in order: **1.** a class method (or superclass) always wins; **2.** the more specific interface wins; **3.** otherwise the compiler reports an error and you must override.

## Also in Java 9

`private` interface methods share code between default methods.

## Interface with defaults vs abstract class

| | Interface | Abstract class |
|---|---|---|
| State (instance fields) | No | Yes |
| Multiple inheritance | A class can implement many | Only one superclass |
| Constructors | No | Yes |
| Typical use | Capabilities and contracts | Shared base implementation and state |

# What are records?
@ coding | Intermediate | Java 16 records: concise immutable data carriers, what the compiler generates, compact constructors, and their limitations.

## What

A **record** is a compact way to declare an **immutable data-carrier class**. The compiler generates the constructor, accessors, `equals()`, `hashCode()` and `toString()`.

```java
public record Employee(int id, String name) { }

Employee e = new Employee(101, "Rahul");
System.out.println(e.id());        // accessor: id(), not getId()
System.out.println(e);             // Employee[id=101, name=Rahul]
System.out.println(e.equals(new Employee(101, "Rahul")));   // true — value-based equality
```

Before records you wrote roughly 40 lines (fields, constructor, getters, equals, hashCode, toString) or used Lombok's `@Value`.

## Customising

```java
public record Range(int from, int to) {
    public Range {                                   // compact canonical constructor: validation
        if (from > to) throw new IllegalArgumentException("from > to");
    }
    public int length() { return to - from; }        // extra methods allowed
    public static Range of(int a, int b) { return new Range(a, b); }
}
```

## Rules and facts

- Implicitly **`final`**; extends `java.lang.Record`; can **implement interfaces**.
- Component fields are `private final`; **no setters**.
- Cannot extend another class or declare extra instance fields (only `static` ones).
- **Shallowly immutable**: if a component is a mutable object (`List`), its contents can still change — make a defensive copy: `this.items = List.copyOf(items)`.
- Can be nested and generic: `record Pair<A, B>(A first, B second) { }`.

## Where to use them

DTOs, API request/response objects, map keys, value objects, projections and stream intermediate results. With Java 21 you can **deconstruct** them in pattern matching:

```java
if (obj instanceof Employee(int id, String name)) { ... }
```

## Where not to

JPA entities (they need a no-arg constructor and mutability) and classes needing inheritance or mutable state.

# What are sealed classes?
@ theory | Intermediate | Restricting which classes may extend a type: syntax, permitted subclass modifiers, use with switch pattern matching and why it improves modelling.

## What

A **sealed class or interface** (final in Java 17) explicitly lists which classes may extend or implement it with `permits`. It gives you **controlled inheritance**: more flexible than `final`, safer than an open class.

```java
public sealed interface Shape permits Circle, Rectangle, Triangle { }

public record Circle(double radius) implements Shape { }
public record Rectangle(double w, double h) implements Shape { }
public final class Triangle implements Shape { /* ... */ }
```

## Rules for permitted subclasses

Each permitted subtype must be in the same module/package (or same file if `permits` is omitted) and must declare exactly one of:

| Modifier | Meaning |
|---|---|
| `final` | Cannot be extended further |
| `sealed` | Continues the restricted hierarchy with its own `permits` |
| `non-sealed` | Reopens the hierarchy to anyone |

## Why it is useful: exhaustive switches

The compiler knows every possible subtype, so a `switch` over a sealed type needs **no `default`** and fails to compile if you forget a case after adding a new subtype:

```java
double area(Shape s) {
    return switch (s) {                                  // Java 21 pattern matching
        case Circle c      -> Math.PI * c.radius() * c.radius();
        case Rectangle r   -> r.w() * r.h();
        case Triangle t    -> t.area();
    };
}
```

## Use cases

Domain models with a closed set of alternatives (payment types, AST nodes, events, results like `Success | Failure`), replacing the **visitor pattern** and enum-with-fields hacks.

## Sealed vs final vs enum

`final` forbids all subclasses; an **enum** is a closed set of *instances*; a **sealed** type is a closed set of *classes*, each of which may carry different data.

# What is multithreading?
@ theory | Beginner | Running several threads in one process: why use it, the ways to create threads in Java, the challenges and the modern alternatives.

## Definition

**Multithreading** is executing multiple **threads** (independent paths of execution) inside one process. Threads share the process's heap memory but each has its **own stack** and program counter, so they are cheaper than separate processes.

## Why use it

- **Responsiveness** – keep the UI or request handler free while work happens in the background.
- **Throughput** – serve many requests concurrently (a Spring Boot app handles each HTTP request on a thread from Tomcat's pool).
- **CPU utilisation** – use all cores for parallel computation; overlap waiting (I/O) with other work.

## Ways to create threads

```java
// 1. Runnable (preferred over extending Thread)
Thread t1 = new Thread(() -> System.out.println("hello from " + Thread.currentThread().getName()));
t1.start();

// 2. Extend Thread
class Worker extends Thread { public void run() { /* work */ } }
new Worker().start();

// 3. Executor service: a reusable thread pool
ExecutorService pool = Executors.newFixedThreadPool(4);
Future<Integer> f = pool.submit(() -> compute());      // Callable returns a result
pool.shutdown();

// 4. CompletableFuture for async pipelines
CompletableFuture.supplyAsync(() -> fetchUser(id)).thenApply(User::email).thenAccept(System.out::println);

// 5. Virtual threads (Java 21): very cheap, ideal for blocking I/O
Thread.startVirtualThread(() -> callRemoteService());
```

## Challenges

| Problem | Meaning |
|---|---|
| **Race condition** | Result depends on timing of unsynchronised access to shared data |
| **Visibility** | One thread may not see another's changes without proper synchronisation |
| **Deadlock** | Threads wait for each other's locks forever |
| **Starvation / livelock** | A thread never gets CPU/lock, or threads keep reacting to each other without progress |
| **Overhead** | Context switching, locks, thread creation cost |

## Best practices

Prefer **thread pools** to creating threads manually, keep shared state **immutable** where possible, use `java.util.concurrent` classes (`ConcurrentHashMap`, `BlockingQueue`, `AtomicInteger`) instead of low-level `wait/notify`, and always handle `InterruptedException` properly.

# Thread lifecycle?
@ theory | Intermediate | The six Thread.State values, what moves a thread between them and how to observe states with code.

## The six states

| State | Meaning | How a thread gets there |
|---|---|---|
| **NEW** | Created but `start()` not yet called | `new Thread(...)` |
| **RUNNABLE** | Ready to run or running on a CPU (Java doesn't separate "ready" and "running") | `start()` |
| **BLOCKED** | Waiting to acquire a **monitor lock** (`synchronized`) held by another thread | Entering a `synchronized` block that is locked |
| **WAITING** | Waiting **indefinitely** for another thread's action | `Object.wait()`, `Thread.join()`, `LockSupport.park()` |
| **TIMED_WAITING** | Waiting for a **specified time** | `Thread.sleep(ms)`, `wait(ms)`, `join(ms)` |
| **TERMINATED** | `run()` finished or threw an uncaught exception | End of `run()` |

```text
NEW --start()--> RUNNABLE <--> BLOCKED / WAITING / TIMED_WAITING
                    |
                 run() ends
                    v
               TERMINATED
```

## Observing states

```java
Object lock = new Object();
Thread t = new Thread(() -> {
    synchronized (lock) {
        try { lock.wait(); } catch (InterruptedException ignored) { }
    }
});
System.out.println(t.getState());     // NEW
t.start();
Thread.sleep(100);
System.out.println(t.getState());     // WAITING
synchronized (lock) { lock.notify(); }
t.join();
System.out.println(t.getState());     // TERMINATED
```

## Key facts

- A thread **cannot be restarted** after it terminates (`IllegalThreadStateException`).
- **BLOCKED** (waiting for a lock) is different from **WAITING** (waiting for a signal).
- `Thread.getState()` is for monitoring; don't build logic on it.
- Use `jstack` or a profiler to see states of a running application — many BLOCKED threads usually indicate lock contention.

# Runnable vs Callable?
@ coding | Beginner | Differences in return value, checked exceptions and usage with executors, with examples of Future and get().

## Comparison

| | `Runnable` | `Callable<V>` |
|---|---|---|
| Package | `java.lang` (Java 1.0) | `java.util.concurrent` (Java 5) |
| Method | `void run()` | `V call() throws Exception` |
| Returns a result | **No** | **Yes** |
| Can throw checked exceptions | **No** | **Yes** |
| Run by | `Thread`, `Executor.execute` | `ExecutorService.submit` → `Future<V>` |

## Examples

```java
Runnable r = () -> System.out.println("no result");
new Thread(r).start();

Callable<Integer> c = () -> {
    Thread.sleep(500);
    return 42;                                   // returns a value; may throw checked exceptions
};

ExecutorService pool = Executors.newFixedThreadPool(2);
Future<Integer> future = pool.submit(c);

System.out.println("doing other work...");
Integer result = future.get();                   // blocks until finished (or throws ExecutionException)
// future.get(2, TimeUnit.SECONDS)               // with timeout
pool.shutdown();
```

## Handling errors

If the callable throws, `future.get()` throws **`ExecutionException`** wrapping the cause:

```java
try {
    future.get();
} catch (ExecutionException e) {
    log.error("task failed", e.getCause());
} catch (InterruptedException e) {
    Thread.currentThread().interrupt();          // restore the flag
}
```

## Several tasks at once

```java
List<Callable<String>> tasks = List.of(() -> "a", () -> "b", () -> "c");
List<Future<String>> results = pool.invokeAll(tasks);
```

## Choosing

Use **Runnable** for fire-and-forget actions; use **Callable** when you need a result or must propagate checked exceptions. For composing async work prefer `CompletableFuture`.

# start() vs run()?
@ coding | Beginner | start() creates a new thread that calls run(); calling run() directly executes on the current thread — shown with output and the IllegalThreadStateException trap.

## The difference

| | `start()` | `run()` |
|---|---|---|
| What it does | Creates a **new thread** and the JVM calls `run()` on it | An ordinary method call on the **current** thread |
| Concurrency | Yes | No — sequential |
| Can be called twice | **No** → `IllegalThreadStateException` | Yes, like any method |
| Thread state | NEW → RUNNABLE | unchanged |

## Demonstration

```java
Thread t = new Thread(() ->
    System.out.println("running in " + Thread.currentThread().getName()));

t.run();      // prints: running in main        (no new thread!)
t.start();    // prints: running in Thread-0     (new thread)
```

```java
t.start();
t.start();    // IllegalThreadStateException — a thread can be started only once
```

## Why `start()` is the right call

`start()` registers the thread with the scheduler, allocates its stack and arranges for `run()` to execute asynchronously. `run()` only contains *what* to do; `start()` is what runs it *concurrently*.

## Common interview follow-ups

- *Why not call `run()` directly?* It blocks the caller and gives no parallelism.
- *Can we override `start()`?* Yes, but you must call `super.start()` or no thread is created — don't override it.
- *What if `run()` throws?* The thread dies; set an `UncaughtExceptionHandler` to log it.

# notify() vs notifyAll()?
@ theory | Intermediate | Which waiting threads are woken, why notifyAll is usually safer, and a working wait/notify example with the guarded-wait loop.

## Context

`wait()`, `notify()` and `notifyAll()` are methods of **`Object`** used for **thread coordination**. They must be called while holding the object's monitor (inside `synchronized`), otherwise `IllegalMonitorStateException`.

## Difference

| | `notify()` | `notifyAll()` |
|---|---|---|
| Wakes | **One** arbitrarily chosen waiting thread | **All** threads waiting on that monitor |
| After waking | The thread competes for the lock | All compete; one wins, others go back to BLOCKED/wait |
| Risk | Waking the *wrong* thread (e.g. a producer instead of a consumer) → lost wake-up / stall | More context switching |
| Typical use | Every waiter is identical | Different conditions share one monitor — **safe default** |

## Producer–consumer example

```java
class Buffer {
    private final Queue<Integer> queue = new LinkedList<>();
    private final int capacity = 5;

    public synchronized void put(int x) throws InterruptedException {
        while (queue.size() == capacity) wait();        // 'while', never 'if'
        queue.add(x);
        notifyAll();                                    // wake consumers
    }

    public synchronized int take() throws InterruptedException {
        while (queue.isEmpty()) wait();
        int x = queue.remove();
        notifyAll();                                    // wake producers
        return x;
    }
}
```

## Why `while` and not `if`

Threads can wake up **spuriously**, or another thread may have consumed the item first. Always re-check the condition in a loop.

## Modern alternative

`BlockingQueue` (`ArrayBlockingQueue`, `LinkedBlockingQueue`) or `Lock` + `Condition` replace manual wait/notify with safer, simpler code.

# What is synchronization?
@ theory | Beginner | How synchronized provides mutual exclusion and memory visibility, with a counter example, intrinsic locks and the ways to use it.

## The problem

When several threads read and modify **shared mutable data**, operations can interleave and produce wrong results (race conditions) or stale reads (visibility problems).

## What synchronization does

`synchronized` gives two guarantees:

1. **Mutual exclusion** – only one thread at a time can run code guarded by the same lock (the object's **monitor**).
2. **Visibility / happens-before** – changes made by a thread before releasing the lock are visible to the next thread that acquires it.

## Using it

```java
class BankAccount {
    private int balance;

    public synchronized void deposit(int amount) {        // lock = this
        balance += amount;
    }

    public void withdraw(int amount) {
        synchronized (this) {                              // synchronized block — smaller critical section
            if (balance >= amount) balance -= amount;
        }
    }

    private static int total;
    public static synchronized void addTotal(int x) {     // lock = BankAccount.class
        total += x;
    }
}
```

## Key facts

- The lock is an **intrinsic lock** on an object; threads using *different* lock objects don't exclude each other.
- It is **reentrant**: a thread holding the lock can enter other synchronized code on the same lock.
- The lock is released automatically on normal exit or exception.
- Keep synchronized sections **short**; never call slow or unknown (alien) code while holding a lock.

## Alternatives

`ReentrantLock`, `ReadWriteLock`, atomic classes (`AtomicInteger`), concurrent collections, and immutability. Often the best synchronisation is **no shared mutable state**.

# What is a race condition?
@ theory | Beginner | When the result depends on thread timing: a classic bank-balance example, check-then-act bugs and the ways to eliminate them.

## Definition

A **race condition** occurs when the correctness of a program depends on the **relative timing or interleaving** of operations by multiple threads accessing shared mutable data.

## Example 1: lost update

```java
class Counter {
    int count = 0;
    void increment() { count++; }          // read, add, write — three steps
}
// Two threads each calling increment() 100,000 times usually end with a count LOWER than 200,000
```

## Example 2: check-then-act

```java
if (!map.containsKey(key)) {          // Thread A checks: absent
    map.put(key, value);               // Thread B may insert in between -> A overwrites
}

if (balance >= amount) {               // two threads both pass the check
    balance -= amount;                 // balance goes negative
}
```

## Example 3: lazy initialisation

```java
if (instance == null)                  // two threads may both create a singleton
    instance = new Service();
```

## How to prevent

| Technique | Example |
|---|---|
| Mutual exclusion | `synchronized`, `ReentrantLock` |
| Atomic operations | `AtomicInteger.incrementAndGet()`, `ConcurrentHashMap.putIfAbsent` / `computeIfAbsent` |
| Immutability | `record`, `final` fields, `List.of(...)` |
| Thread confinement | Keep data local to one thread (`ThreadLocal`, method locals) |
| Higher-level tools | `BlockingQueue`, `ExecutorService` instead of shared state |

## How to detect

Race conditions are intermittent. Stress tests, `jcstress`, code review for shared mutable fields, and static analysis (SpotBugs, ThreadSanitizer-style tools) help. Reproducing them often requires many iterations.

# Why is count++ not thread-safe?
@ theory | Beginner | The three hidden steps in count++ (read, add, write), a table showing a lost update, and four correct fixes.

## It looks atomic but isn't

`count++` compiles into **three separate operations**:

1. **Read** the current value of `count` from memory.
2. **Add** 1.
3. **Write** the result back.

Two threads can interleave these steps and one update is lost.

## Lost update timeline (count = 5)

| Step | Thread A | Thread B | count in memory |
|---|---|---|---|
| 1 | reads **5** | | 5 |
| 2 | | reads **5** | 5 |
| 3 | computes 6 | computes 6 | 5 |
| 4 | writes **6** | | 6 |
| 5 | | writes **6** | **6** (should be 7) |

Making the variable `volatile` doesn't help: volatile guarantees **visibility**, not **atomicity** of the compound read-modify-write.

## Demonstration

```java
int[] count = {0};
Runnable r = () -> { for (int i = 0; i < 100_000; i++) count[0]++; };
Thread a = new Thread(r), b = new Thread(r);
a.start(); b.start(); a.join(); b.join();
System.out.println(count[0]);      // usually less than 200000
```

## Fixes

```java
// 1. synchronized
synchronized void inc() { count++; }

// 2. AtomicInteger — lock-free, uses CAS (compare-and-set)
AtomicInteger count = new AtomicInteger();
count.incrementAndGet();

// 3. LongAdder — best for heavily contended counters
LongAdder adder = new LongAdder();
adder.increment();

// 4. ReentrantLock
lock.lock(); try { count++; } finally { lock.unlock(); }
```

## Interview takeaway

`count++` is a **compound action**; thread safety needs atomicity (locks or atomic classes), not just visibility.

# synchronized method vs synchronized block?
@ coding | Intermediate | Which lock each uses, scope of protection, performance and when to prefer a block, with instance and static examples.

## Comparison

| | Synchronized method | Synchronized block |
|---|---|---|
| Lock used | `this` (instance method) or the `Class` object (static method) | **Any object you choose** |
| Scope | The **entire method** | Only the **selected statements** |
| Granularity | Coarse | Fine-grained |
| Flexibility | Low | High — separate locks for separate data |
| Readability | Simple | Slightly more code |

## Code

```java
class Inventory {
    private int stock;
    private final List<String> audit = new ArrayList<>();
    private final Object stockLock = new Object();
    private final Object auditLock = new Object();

    // Method: locks 'this' for the whole body, even the slow part
    public synchronized void addStockSlow(int n) {
        stock += n;
        writeToRemoteLog();                  // slow: other threads are blocked unnecessarily
    }

    // Block: only the shared-state update is protected
    public void addStock(int n) {
        synchronized (stockLock) {
            stock += n;
        }
        writeToRemoteLog();                  // outside the lock
    }

    // Independent locks let unrelated operations run in parallel
    public void log(String msg) {
        synchronized (auditLock) { audit.add(msg); }
    }

    // Static synchronized = lock on Inventory.class
    public static synchronized void reset() { }
}
```

## Best practices

- Prefer **blocks** with a **private final lock object**: outside code cannot lock `this` and cause accidental contention or deadlock.
- Keep the critical section as small as possible.
- Instance and static synchronized methods use **different locks** (`this` vs `Class`) and don't block each other.
- Don't synchronize on a `String` literal, a boxed `Integer` or a non-final field.

# What is volatile?
@ theory | Intermediate | Visibility and ordering guarantees of volatile, what it does not provide, the stop-flag use case and a safe lazy singleton.

## What it guarantees

Marking a field `volatile` gives two guarantees:

1. **Visibility** – every write is immediately visible to all threads; reads always see the latest write (no thread-local caching in registers/CPU caches).
2. **Ordering** – establishes a *happens-before* relationship and prevents the compiler/CPU from reordering reads and writes around it.

## Classic use: a stop flag

```java
class Worker implements Runnable {
    private volatile boolean running = true;     // without volatile the loop might never see the change

    public void run() {
        while (running) { doWork(); }
    }
    public void stop() { running = false; }      // called from another thread
}
```

## What it does NOT provide

**Atomicity of compound actions.** `volatile int count; count++;` is still a race condition. Use `AtomicInteger` or `synchronized` for read-modify-write.

## Safe publication: double-checked locking singleton

```java
class Singleton {
    private static volatile Singleton instance;      // volatile is essential here

    static Singleton get() {
        if (instance == null) {                       // first check, no lock
            synchronized (Singleton.class) {
                if (instance == null)                 // second check, under lock
                    instance = new Singleton();       // volatile prevents seeing a half-built object
            }
        }
        return instance;
    }
}
```

## Rules of thumb

Use `volatile` for **flags and state published by a single writer** where each write is independent of the previous value. Otherwise use locks or atomics.

# volatile vs synchronized?
@ theory | Intermediate | Visibility-only versus mutual exclusion plus visibility, with a comparison table and the guidance on which to use.

## Comparison

| | `volatile` | `synchronized` |
|---|---|---|
| Applies to | **Variables** (fields) | **Methods and blocks** |
| Mutual exclusion | **No** | **Yes** — one thread at a time |
| Visibility | Yes | Yes |
| Atomicity of compound actions (`count++`) | **No** | **Yes** |
| Can block threads | Never | Yes (waiting for the lock) |
| Cost | Cheap (memory barrier) | Higher (lock acquisition, possible contention) |
| Locking object | None | A monitor |

## Example

```java
class Example {
    volatile boolean ready;            // OK: single write, other threads only read
    int counter;

    synchronized void inc() { counter++; }     // needs a lock: read-modify-write
    synchronized int get() { return counter; } // reads synchronized too, to see the latest value
}
```

## Which to use

- **volatile**: simple flags; a field written by one thread and read by others; publishing an immutable object reference.
- **synchronized / Lock**: when several operations must happen **together**, or an update depends on the previous value (counters, check-then-act, invariants across several fields).
- **Atomics** (`AtomicInteger`, `AtomicReference`): lock-free single-variable updates.

## One-liner

*volatile = visibility; synchronized = visibility + atomicity + mutual exclusion.*

# AtomicInteger vs synchronized?
@ coding | Intermediate | Lock-free CAS counters versus lock-based synchronization: how CAS works, code, performance under contention and limits.

## How AtomicInteger works

`AtomicInteger` uses the CPU's **compare-and-swap (CAS)** instruction: *"set the value to `new` only if it is still `expected`"*. If another thread changed it meanwhile, the operation **retries** — no lock, no blocking.

```java
AtomicInteger counter = new AtomicInteger();
counter.incrementAndGet();                       // atomic ++
counter.addAndGet(5);
counter.compareAndSet(10, 20);                   // set to 20 only if currently 10
counter.updateAndGet(x -> Math.min(x * 2, 100)); // arbitrary atomic update function
```

## Same job with synchronized

```java
class SafeCounter {
    private int count;
    public synchronized void increment() { count++; }
    public synchronized int get() { return count; }
}
```

## Comparison

| | `AtomicInteger` | `synchronized` |
|---|---|---|
| Mechanism | CAS, optimistic, lock-free | Monitor lock, pessimistic |
| Blocking | Never (retries instead) | Threads wait for the lock |
| Deadlock possible | No | Yes (with several locks) |
| Scope | **One variable** | Any block of code / several variables |
| Performance | Excellent at low–moderate contention | Slower, but fine for larger critical sections |
| Compound invariants (`a + b == total`) | Cannot protect | **Can** |

## Notes

- Under **very high contention** CAS retries waste CPU; `LongAdder` spreads updates across cells and is faster for counters.
- Atomic classes: `AtomicLong`, `AtomicBoolean`, `AtomicReference<V>`, `AtomicIntegerArray`.
- **ABA problem**: a value changes A → B → A so CAS thinks nothing changed; `AtomicStampedReference` solves it.

## Rule

Single counter/flag/reference → **atomics**. Several variables that must change together → **a lock**.

# What is ReentrantLock?
@ coding | Intermediate | The explicit lock from java.util.concurrent: lock/unlock pattern, tryLock, fairness, Conditions and how it differs from synchronized.

## Definition

`ReentrantLock` (`java.util.concurrent.locks`) is an explicit mutual-exclusion lock with the same basic semantics as `synchronized` but more control. *Reentrant* means the owning thread can acquire it again without blocking (it keeps a hold count).

## Basic pattern — always unlock in `finally`

```java
private final ReentrantLock lock = new ReentrantLock();
private int balance;

public void deposit(int amount) {
    lock.lock();
    try {
        balance += amount;
    } finally {
        lock.unlock();            // guaranteed, even if an exception occurs
    }
}
```

## Features beyond `synchronized`

```java
// 1. tryLock — don't wait forever
if (lock.tryLock(500, TimeUnit.MILLISECONDS)) {
    try { /* critical section */ } finally { lock.unlock(); }
} else {
    log.warn("could not get lock, skipping");
}

// 2. Interruptible waiting
lock.lockInterruptibly();

// 3. Fairness — longest-waiting thread gets it (slower overall)
ReentrantLock fair = new ReentrantLock(true);

// 4. Multiple wait-sets with Condition
Condition notEmpty = lock.newCondition();
notEmpty.await();     // like wait()
notEmpty.signal();    // like notify()
```

## Related

`ReentrantReadWriteLock` (many readers or one writer), `StampedLock` (optimistic reads).

## Risks

- Forgetting `unlock()` leaks the lock forever — hence the mandatory `try/finally`.
- Calling `unlock()` from a thread that doesn't own it throws `IllegalMonitorStateException`.

# What is deadlock?
@ theory | Intermediate | Four necessary conditions, a runnable two-lock example, how it looks in a thread dump and how it differs from livelock and starvation.

## Definition

A **deadlock** happens when two or more threads wait **forever** for locks held by each other, so none can proceed.

## Classic example

```java
Object lockA = new Object(), lockB = new Object();

Thread t1 = new Thread(() -> {
    synchronized (lockA) {
        sleep(100);
        synchronized (lockB) { System.out.println("t1 done"); }   // waits for B
    }
});
Thread t2 = new Thread(() -> {
    synchronized (lockB) {
        sleep(100);
        synchronized (lockA) { System.out.println("t2 done"); }   // waits for A
    }
});
t1.start(); t2.start();      // typically hangs forever
```

## The four Coffman conditions (all must hold)

| Condition | Meaning |
|---|---|
| **Mutual exclusion** | A resource can be held by only one thread |
| **Hold and wait** | A thread holds a resource while waiting for another |
| **No preemption** | Locks can't be forcibly taken away |
| **Circular wait** | A cycle of threads each waiting for the next one's lock |

Break any one and deadlock is impossible.

## Related problems

| Problem | Description |
|---|---|
| **Livelock** | Threads keep reacting to each other and change state but make no progress (two people stepping aside in a corridor) |
| **Starvation** | A thread never gets the lock/CPU because others always win |

## Symptoms

The application hangs, throughput drops to zero, CPU is low, and requests time out. A thread dump (`jstack <pid>`) shows `Found one Java-level deadlock:` with the lock cycle.

## Real-world sources

Nested `synchronized` blocks, DB transactions locking rows in different orders, and thread pools where tasks wait for other tasks queued in the same pool.

# How do you identify/prevent deadlocks?
@ theory | Advanced | Diagnosing with jstack, VisualVM and ThreadMXBean, and prevention strategies: lock ordering, tryLock timeouts, fewer locks and higher-level concurrency utilities.

## Identifying a deadlock

1. **Thread dump**: `jstack <pid>` (or `jcmd <pid> Thread.print`, or `kill -3`). Look for the section "Found one Java-level deadlock" listing the threads and the monitors they hold/wait for.
2. **Tools**: VisualVM, JConsole, Java Mission Control and Flight Recorder show deadlocked threads graphically.
3. **Programmatically**:

```java
ThreadMXBean bean = ManagementFactory.getThreadMXBean();
long[] ids = bean.findDeadlockedThreads();           // null when none
if (ids != null) {
    for (ThreadInfo info : bean.getThreadInfo(ids)) log.error("Deadlocked: {}", info);
}
```

4. **Database side**: look at the DB's deadlock logs (`SHOW ENGINE INNODB STATUS`, PostgreSQL logs).

## Preventing deadlocks

| Strategy | How |
|---|---|
| **Consistent lock ordering** | Always acquire locks in the same global order (e.g. by account id) — breaks circular wait |
| **`tryLock` with timeout** | Back off and retry instead of waiting forever |
| **Fewer / smaller locks** | Reduce nesting; keep critical sections short; avoid calling external code while holding a lock |
| **Lock-free / high-level tools** | `ConcurrentHashMap`, atomics, `BlockingQueue`, immutability |
| **Single lock for related resources** | Coarser but simple |
| **Never block a pool on its own tasks** | Use separate pools for dependent task stages |

## Example: ordered locking

```java
void transfer(Account from, Account to, int amount) {
    Account first  = from.id() < to.id() ? from : to;
    Account second = from.id() < to.id() ? to : from;
    synchronized (first) {
        synchronized (second) {          // same order for every thread -> no cycle
            from.debit(amount);
            to.credit(amount);
        }
    }
}
```

## Example: tryLock

```java
if (lockA.tryLock(1, TimeUnit.SECONDS)) {
    try {
        if (lockB.tryLock(1, TimeUnit.SECONDS)) {
            try { /* work */ } finally { lockB.unlock(); }
        }
    } finally { lockA.unlock(); }
}
```

## Interview answer

*Detect with `jstack`/ThreadMXBean; prevent by removing one of the four Coffman conditions — most practically by enforcing a global lock order or using timeouts.*
