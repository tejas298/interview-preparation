# What are the main features of Java?
@ theory | Beginner | Java is an object-oriented, platform-independent and robust(Strong type checking, exception handling, garbage collection, and memory management make Java robust) programming language. | Core Java

Java is an object-oriented, platform-independent and robust(Strong type checking, exception handling, garbage collection, and memory management make Java robust) programming language. Its major features include automatic memory management through garbage collection, multithreading, exception handling, security, portability and high performance through JVM JIT compilation.

# JDK vs JRE vs JVM?
@ theory | Beginner | JVM is responsible for executing Java bytecode. | Core Java

JVM is responsible for executing Java bytecode. JRE provides the JVM and runtime libraries required to run Java applications. JDK contains the development tools along with the runtime environment and is used to develop and run Java applications.

# How does JVM work?
@ theory | Intermediate | JVM loads the class using the class loader, verifies the bytecode, allocates runtime memory areas, and executes the bytecode through the execution engine. | Core Java

### Step 1 — Compilation

```text
Hello.java
    ↓
javac
    ↓
Hello.class
```

The .class file contains **bytecode**.

### Step 2 — JVM starts

When we run:

java Hello

JVM starts.

### Step 3 — Class Loading

The **Class Loader** loads required classes into memory.

There are several class-loader concepts, including:

- Bootstrap ClassLoader
- Platform ClassLoader
- Application/System ClassLoader

### Step 4 — Bytecode verification

JVM verifies the bytecode for correctness and security.

### Step 5 — Runtime memory areas

JVM creates/manages areas such as:

- Heap
- Stack
- Metaspace
- PC Register
- Native Method Stack

### Step 6 — Execution

The JVM Execution Engine executes bytecode.

It can use:

**Interpreter**

Bytecode → Execute instruction by instruction

and

**JIT Compiler**

```text
Frequently executed bytecode
        ↓
JIT compilation
        ↓
Native machine code
```

JIT improves performance for frequently executed code.

JVM loads the class using the class loader, verifies the bytecode, allocates runtime memory areas, and executes the bytecode through the execution engine. The JVM initially interprets bytecode and uses JIT compilation to compile frequently executed code into native machine code for better performance.

# Explain stack vs heap memory.
@ theory | Beginner | Each thread has its own stack containing method frames, local variables and references. | Core Java

Each thread has its own stack containing method frames, local variables and references. The heap is shared between threads and is primarily used for objects and arrays. Garbage collection primarily manages heap memory, while stack frames are automatically removed when method execution completes.

### Comparison

| **Stack** | **Heap** |
| :-: | :-: |
| Per-thread | Shared among threads |
| Stores method frames/local data | Stores objects/arrays |
| Automatically managed as methods enter/exit | Managed largely by GC |
| Very fast access | Generally more expensive than stack access |
| StackOverflowError possible | OutOfMemoryError possible |

# What is garbage collection?
@ theory | Beginner | Garbage collection is the JVM's automatic memory-management mechanism. | Core Java

Garbage collection is the JVM's automatic memory-management mechanism. It identifies objects that are no longer reachable from GC roots and reclaims their memory. Setting an object reference to null only makes the object eligible for GC; it does not guarantee immediate collection.

# What are different GC algorithms?
@ theory | Beginner | Java provides several garbage collectors such as Serial, Parallel, G1, ZGC and Shenandoah. | Core Java

Java provides several garbage collectors such as Serial, Parallel, G1, ZGC and Shenandoah. Serial focuses on simplicity, Parallel focuses on throughput, G1 balances throughput and pause-time goals, while ZGC and Shenandoah target very low pause times and large heaps.

# What is a memory leak in Java?
@ theory | Intermediate | A memory leak occurs when an application keeps references to objects that are no longer logically required. | Core Java

A memory leak occurs when an application keeps references to objects that are no longer logically required.

Because the objects are still reachable, the Garbage Collector **cannot reclaim them**.

Example:

```java
static List<Object> list = new ArrayList<>();
public void process() {
    Object obj = new Object();
    list.add(obj);
}
```

Every time process() runs:

Object 1 → list

Object 2 → list

Object 3 → list

Object 4 → list

...

Even if the application doesn't need these objects anymore, the static list still references them.

Therefore:

```text
Object
  ↓
still reachable
  ↓
GC cannot remove
  ↓
Heap usage increases
  ↓
OutOfMemoryError
```

A Java memory leak occurs when objects that are no longer logically needed remain reachable through references, preventing garbage collection. Common causes include static collections, unbounded caches and improperly managed ThreadLocals or listeners. I would investigate it using heap dumps, GC logs and tools such as Eclipse MAT or Java Flight Recorder

# == vs .equals()?
@ theory | Beginner | == compares primitive values directly, but for objects it compares references. | Core Java

== compares primitive values directly, but for objects it compares references. equals() is intended for logical equality and its behavior depends on the implementation of the class. For example, String overrides equals() to compare content. Whenever we override equals(), we should also maintain the equals-hashCode contract by overriding hashCode().

# Why should hashCode() be overridden when equals() is overridden?
@ theory | Beginner | When we override equals(), we must override hashCode() because hash-based collections such as HashMap and HashSet first use hashCode to locate a bucket and then use equals to determine equality. | Core Java

When we override equals(), we must override hashCode() because hash-based collections such as HashMap and HashSet first use hashCode to locate a bucket and then use equals to determine equality. The equals-hashCode contract requires equal objects to have the same hash code.

# Explain the String class and String Pool.
@ theory | Beginner | String is an immutable class in java.lang. | Core Java

String is an immutable class in java.lang. String literals are interned and stored in the JVM's String Pool. If two identical string literals are used, they can refer to the same pooled object. Using new String() creates a distinct object, while intern() returns the canonical pooled representation.

# Why is String immutable?
@ theory | Intermediate | String is immutable primarily for security, safe sharing through the String Pool, thread safety, and stable hash codes. | Core Java

### 1. Security

Strings are used for sensitive information such as:

Username

Password

File paths

URLs

Database connection strings

Class names

If String were mutable, a value could change after security validation.

### 2. String Pool

Because Strings are immutable, Java can safely share one String object:

```java
String a = "Java";
String b = "Java";
```

Both can safely refer to the same object.

If Strings were mutable:

a → "Java"

b → "Java"

a changes → "Python"

b would also unexpectedly become "Python"

Immutability makes pooling safe.

### 3. Thread safety

Immutable objects are inherently safer to share between threads because their state cannot change after construction.

### 4. HashCode caching

Strings are frequently used as keys in:

HashMap

HashSet

Because the value cannot change, the String's hash code can safely be cached.

### 5. Class loading and JVM internals

Strings are heavily used in class names, method names, field names, reflection, class loading and other JVM mechanisms. Immutability makes these values safer to share.

String is immutable primarily for security, safe sharing through the String Pool, thread safety, and stable hash codes. Since the String value cannot change after creation, the JVM can safely reuse String objects and String values can safely be used as keys in hash-based collections.

# String vs StringBuilder vs StringBuffer?
@ theory | Intermediate | String is immutable, so repeated modifications create new objects. | Core Java

| **Feature** | **String** | **StringBuilder** | **StringBuffer** |
| :-: | :-: | :-: | :-: |
| Mutable | ❌ | ✅ | ✅ |
| Thread-safe | Immutable/safe to share | ❌ | ✅ |
| Performance for repeated modification | Poor | Best generally | Slower than StringBuilder |
| Synchronization | N/A | No | Yes |
| Typical use | Fixed text | Single-threaded modification | Shared mutable buffer with synchronization needs |

String is immutable, so repeated modifications create new objects. StringBuilder is mutable and generally preferred for repeated string modifications in single-threaded code because it doesn't synchronize methods. StringBuffer is also mutable but provides synchronized methods and therefore has additional synchronization overhead.

# What are wrapper classes?
@ theory | Beginner | Wrapper classes provide object representations of Java primitive types. | Core Java

Wrapper classes provide object representations of Java primitive types. They are useful when an object is required, such as in collections and generics, and they also provide utility methods for parsing and conversion

# Autoboxing and unboxing?
@ theory | Beginner | Autoboxing automatically converts a primitive into its corresponding wrapper object, while unboxing converts a wrapper object back to a primitive. | Core Java

Autoboxing automatically converts a primitive into its corresponding wrapper object, while unboxing converts a wrapper object back to a primitive. One important issue is that unboxing a null wrapper causes a NullPointerException

# What is final?
@ theory | Beginner | What is final? | Core Java

```text
final prevents reassignment for variables, overriding for methods, and inheritance for classes. For a final reference, the reference cannot point to another object, although the referenced object's state may still be mutable.
```

# final, finally, finalize()?
@ theory | Beginner | final, finally, finalize()? | Core Java

```text
final is a keyword used to restrict variables, methods and classes. finally is an exception-handling block generally used for cleanup. finalize() was an old GC-related cleanup mechanism, but it has been deprecated for removal and should not be used in modern Java.
```

# Checked vs unchecked exceptions?
@ theory | Beginner | Checked exceptions are exceptions other than RuntimeException and its subclasses that the compiler requires us to catch or declare. | Core Java

Checked exceptions are exceptions other than RuntimeException and its subclasses that the compiler requires us to catch or declare. Unchecked exceptions are RuntimeException subclasses and don't have that compile-time requirement. Checked exceptions are often used for recoverable external conditions, while unchecked exceptions are commonly used for programming errors or invalid state.

# throw vs throws?
@ theory | Beginner | throw vs throws? | Core Java

| **throw** | **throws** |
| :-: | :-: |
| Used inside method | Used in method signature |
| Actually throws exception | Declares possible propagated exceptions |
| Throws an exception object | Lists exception types |
| Usually one at a time | Can declare multiple |

```text
throw is used to explicitly throw an exception object, while throws is used in a method signature to declare exceptions that the method may propagate to its caller.
```

# Can we have multiple catch blocks?
@ theory | Beginner | Yes, Java supports multiple catch blocks. | Core Java

Yes, Java supports multiple catch blocks. They must be ordered from the most specific exception to the most general exception. Java also supports multi-catch when multiple exception types require the same handling

# Can finally block be skipped?
@ theory | Beginner | Finally normally executes when control leaves the try/catch construct, regardless of whether an exception occurs. | Core Java

Finally normally executes when control leaves the try/catch construct, regardless of whether an exception occurs. However, it may not execute if the JVM terminates abruptly, for example through System.exit(), a forced process termination, or a JVM crash.

# What are Java 8 features?
@ theory | Beginner | Lambda expressions Functional interfaces Stream API Method references Optional New Date and Time API Interface enhancements Other important additions Completabl | Java 8+ Features

1. Lambda expressions

2. Functional interfaces

3. Stream API

4. Method references

5. Optional

6. New Date and Time API

7. Interface enhancements

8. Other important additions

CompletableFuture, Collectors, Base64, StringJoiner, forEach and parallel arrays.

# What is a functional interface?
@ theory | Intermediate | A functional interface has exactly one abstract method. | Java 8+ Features

A functional interface has exactly one abstract method. It may also contain default methods, static methods and methods corresponding to public methods of Object.

### Four built-in functional interfaces you must memorize

| **Interface** | **Input** | **Output** | **Main method** |
| :-: | :-: | :-: | :-: |
| Predicate\<T\> | T | Boolean | test() |
| Function\<T,R\> | T | R | apply() |
| Consumer\<T\> | T | Nothing | accept() |
| Supplier\<T\> | Nothing | T | get() |

E.g

```java
Predicate<Integer> isEven = a -> a%2 == 0;
System.out.println(isEven.test(45));
Function<String, Integer> length = s -> s.length();
length.apply("Function");
Consumer<String> con = s -> System.out.println(s);
con.accept("Hello");
Supplier<String> sup = () -> Math.random();
sup.get();
```

# What is a lambda expression?
@ theory | Beginner | A lambda expression is a concise way to provide an implementation of a functional interface without creating a separate named class. | Java 8+ Features

A lambda expression is a concise way to provide an implementation of a functional interface without creating a separate named class.

# Predicate vs Function vs Consumer vs Supplier?
@ theory | Beginner | In Java 8, Predicate, Function, Consumer, and Supplier are the four fundamental functional interfaces located in the java.util.function package. | Java 8+ Features

In Java 8, Predicate, Function, Consumer, and Supplier are the four fundamental **functional interfaces** located in the java.util.function package. Each has a single abstract method (SAM) and defines a distinct contract based on inputs and outputs

# What is Stream API?
@ theory | Beginner | In Java, the[ Java Stream API](https://docs.oracle.com/javase/8/docs/api/java/util/stream/Stream.html) provides a modern, functional approach to processing coll | Java 8+ Features

In Java, the[ Java Stream API](https://docs.oracle.com/javase/8/docs/api/java/util/stream/Stream.html) provides a modern, functional approach to **processing collections of data** (like Lists, Sets, or Arrays). Instead of writing complex loops (for or while) and conditional checks, developers can write clean, readable code to filter, transform, and aggregate data

# map() vs flatMap()?
@ theory | Intermediate | map() vs flatMap()? | Java 8+ Features

| **Feature** | **map()** | **flatMap()** |
| :-: | :-: | :-: |
| **Primary Purpose** | Transforms each individual element. | Transforms and merges (flattens) nested streams/collections. |

```java
List<String> names = List.of("alice", "bob", "charlie"); List<String> uppercaseNames = names.stream() .map(String::toUpperCase) // Each string maps to exactly 1 uppercase string .collect(Collectors.toList());
List<List<String>> itinerary = List.of( List.of("London", "Paris"), List.of("Tokyo"), List.of("New York", "Chicago") );
// If you used map() here, you would get: Stream<List<String>>
// Instead, use flatMap() to break open the inner lists: List<String> allCities =
itinerary.stream().flatMap(List::stream) // Flattens List<List<String>> into Stream<String> .collect(Collectors.toList());
// Output: [London, Paris, Tokyo, New York, Chicago]
```

# filter() vs map()?
@ theory | Beginner | The core difference is that map() transforms data, while filter() selects a subset of data. | Java 8+ Features

The core difference is that map() transforms data, while filter() selects a subset of data. Both are higher-order functions that loop through an iterable (like an array or list) without modifying the original data structure

# findFirst() vs findAny()?
@ theory | Beginner | findFirst() vs findAny()? | Java 8+ Features

| **Feature** | **findFirst()** | **findAny()** |
| :-: | :-: | :-: |
| **Primary Behavior** | Returns the **very first element** based on the stream's encounter order. | Returns **any element** from the stream without guaranteeing order. |
|   |   |   |

# forEach() vs forEachOrdered()?
@ theory | Beginner | forEach() vs forEachOrdered()? | Java 8+ Features

| **Feature** | **forEach()** | **forEachOrdered()** |
| :-: | :-: | :-: |
| **Sequential Stream** | Processes in encounter order (practically) | Processes in encounter order |
| **Parallel Stream** | Non-deterministic (order depends on thread timing) | Strict encounter order preserved |
| **Performance** | Fast (full parallel execution) | Slower on parallel streams (synchronizes order) |
| **Best Used When** | Order does not matter, or using sequential streams | Sequence is critical (e.g., logs, sequential transactions) on parallel streams |

# Intermediate vs terminal operations?
@ theory | Beginner | Intermediate vs terminal operations? | Java 8+ Features

| **Feature** | **Intermediate Operations** | **Terminal Operations** |
| :-: | :-: | :-: |
| **Return Type** | Always returns a Stream | Returns a non-stream value, collection, or void |
| **Execution Style** | Lazy (waits for a terminal trigger) | Eager (starts execution immediately) |
| **Pipelining** | Can be chained together | Ends the pipeline (cannot be chained) |
| **Count in a Pipeline** | Can have zero, one, or many | Must have only one (at the very end) |

# what is Parallel Streams
@ theory | Intermediate | parallel stream is a feature in the Java Stream API (introduced in Java 8) that splits a data source into multiple smaller substreams, processes them concurrent | Java 8+ Features

**parallel stream** is a feature in the Java Stream API (introduced in Java 8) that splits a data source into multiple smaller substreams, processes them concurrently across multiple CPU cores, and then combines the results.

Call .parallelStream() directly on a Collection (such as a List or Set):

```java
List<Integer> numbers = Arrays.asList(1, 2, 3, 4, 5);
int sum = numbers.parallelStream().mapToInt(Integer::intValue).sum();
```

When to Use Parallel Streams

**Large datasets:** There are enough elements to make the split worth the effort.

**CPU-intensive operations:** Each element requires heavy computation.

**Independent elements:** Operations on one element do not rely on or affect the state of another.

**Pure functions:** Side effects are completely avoided

# What is lazy evaluation in streams?
@ theory | Beginner | Lazy evaluation in streams is an optimization strategy where data processing is deferred until the exact moment a result is required. | Java 8+ Features

**Lazy evaluation in streams** is an optimization strategy where data processing is deferred until the exact moment a result is required. Instead of executing computations as soon as they are defined, a stream builds a **blueprint or pipeline of operations**. The actual computation is triggered exclusively when a **terminal operation** is invoked

# Sequential vs parallel streams?
@ theory | Beginner | In Java, sequential streams process data elements one at a time using a single thread, whereas parallel streams divide the data into chunks and process them con | Java 8+ Features

In Java, sequential streams process data elements one at a time using a single thread, whereas parallel streams divide the data into chunks and process them concurrently across multiple threads using the common ForkJoinPool

# When should you avoid parallel streams?
@ theory | Beginner | You should avoid using a parallel stream when the data size is small, the data source splits inefficiently, or the tasks involve blocking I/O operations | Java 8+ Features

You should avoid using a parallel stream when the data size is small, the data source splits inefficiently, or the tasks involve blocking I/O operations

# Optional — why and how to use it?
@ theory | Beginner | The Optional class in Java 8 is a container object used to represent the presence or absence of a value, helping developers avoid NullPointerException crashes a | Java 8+ Features

The Optional class in Java 8 is a container object used to represent the presence or absence of a value, helping developers avoid NullPointerException crashes and making the possibility of missing data explicit

```java
// Without Optional (risky null checks)
String name = user != null ? user.getName() : "UNKNOWN";
// With Optional (clean and explicit)
String name = Optional.ofNullable(user) .map(User::getName) .orElse("UNKNOWN");
```

# Method references?
@ theory | Beginner | Method references in Java are a compact, shorthand syntax used to point directly to an existing method or constructor by its name without executing it. | Java 8+ Features

**Method references** in Java are a compact, shorthand syntax used to point directly to an existing method or constructor by its name without executing it. Introduced in **Java 8**, they use the double colon (::) operator to make lambda expressions shorter, cleaner, and much more readable when the lambda simply forwards parameters to a single method

# Default and static methods in interfaces?
@ theory | Beginner | In Java (introduced in Java 8), default and static methods allow interfaces to contain actual method implementations (bodies). | Java 8+ Features

In Java (introduced in Java 8), **default and static methods** allow interfaces to contain actual method implementations (bodies). Prior to this update, interfaces could only declare abstract methods.

# What changed in Java 17?
@ theory | Intermediate | What changed in Java 17? | Java 8+ Features

### 1. Important Java 17 features

| **Feature** | **Introduced in** | **Why it matters** |
| :-: | :-: | :-: |
| Local-variable type inference (var) | Java 10 | Reduces repetitive type declarations |
| Switch expressions | Java 14 | Returns values directly from switch |
| Text blocks | Java 15 | Makes multiline strings easier to read |
| Records | Java 16 | Concise data carrier classes |
| Pattern matching for instanceof | Java 16 | Removes explicit casts |
| Sealed classes | Java 17 | Restricts which classes can extend or implement a type |
| Strong encapsulation of JDK internals | Java 17 | Improves platform security and maintainability |
| Helpful NullPointerException messages | Java 14 | Makes null-related failures easier to diagnose |
| New random number generator API | Java 17 | Provides a more extensible random-generation API |

# What are records?
@ theory | Beginner | Records simplify classes that primarily store data. | Java 8+ Features

Records simplify classes that primarily store data. Before Java 16, you typically wrote constructors, getters, equals(), hashCode() and toString() manually or used Lombok.

```java
public record Employee(int id, String name) {}
Employee emp = new Employee(101, "Rahul");
System.out.println(emp.id());
System.out.println(emp.name());
System.out.println(emp);
```

Important interview points:

Record components generate accessor methods, not JavaBean-style getId() methods.

Records implicitly extend java.lang.Record.

Records are implicitly final.

Component fields are final, but a record is not automatically deeply immutable if a component refers to a mutable object.

# What are sealed classes?
@ theory | Beginner | Sealed classes restrict which classes can extend a parent class or implement an interface The permitted implementations must follow the sealed hierarchy rules. | Java 8+ Features

Sealed classes restrict which classes can extend a parent class or implement an interface The permitted implementations must follow the sealed hierarchy rules. A permitted subclass can be declared final, sealed, or non-sealed.

# Process vs thread?
@ theory | Intermediate | A process is an independent program in execution, while a thread is a unit of execution within a process. | Multithreading & Concurrency

A process is an independent program in execution, while a thread is a unit of execution within a process.

| **Process** | **Thread** |
| :-: | :-: |
| Has its own memory space | Shares process memory with other threads |
| More expensive to create | Generally cheaper to create |
| Communicates using IPC mechanisms | Communicates through shared objects |
| Failure is generally isolated | An unhandled thread failure can affect the process, depending on the failure |
| Has its own resources | Shares many process resources |

Example: When we run two independent Spring Boot applications, they generally run as separate processes. Within one Spring Boot application, multiple threads can handle incoming HTTP requests.

# What is multithreading?
@ theory | Beginner | Multithreading is the execution of multiple threads within the same process to improve responsiveness and throughput. | Multithreading & Concurrency

Multithreading is the execution of multiple threads within the same process to improve responsiveness and throughput.

In Java, we can implement concurrent tasks using Thread, Runnable, Callable, or ExecutorService.

Example: A Spring Boot application can handle multiple HTTP requests concurrently using its server's thread pool.

Benefits:

- Better CPU utilization.
- Improved application responsiveness.
- Concurrent processing of independent tasks.

However, multithreading introduces challenges such as race conditions, deadlocks, and synchronization overhead.

# Thread lifecycle?
@ theory | Beginner | The six states are: NEW: Thread created but not started. | Multithreading & Concurrency

The six states are:

- NEW: Thread created but not started.
- RUNNABLE: Ready to run or running.
- BLOCKED: Waiting to acquire a monitor lock.
- WAITING: Waiting indefinitely for another thread's action.
- TIMED_WAITING: Waiting for a specified duration.
- TERMINATED: Execution has completed.

# Runnable vs Callable?
@ theory | Beginner | Both represent tasks that can be executed by another thread. | Multithreading & Concurrency

Both represent tasks that can be executed by another thread.

| **Runnable** | **Callable\<V\>** |
| :-: | :-: |
| run() method | call() method |
| Returns void | Returns a value of type V |
| Cannot declare checked exceptions | Can throw checked exceptions |
| Commonly used with Thread and executors | Commonly submitted to executors that return a Future |

```java
Runnable task = () -> System.out.println("Processing");
Callable<Integer> taskWithResult = () -> 100;
ExecutorService executor = Executors.newSingleThreadExecutor();
Future<Integer> future = executor.submit(taskWithResult);
System.out.println(future.get());
executor.shutdown();
```

# start() vs run()?
@ theory | Beginner | start() asks the JVM to start a new thread, which then executes the run() method. | Multithreading & Concurrency

start() asks the JVM to start a new thread, which then executes the run() method.

Calling run() directly executes the method on the current thread, like a normal method call.

```java
Thread t = new Thread(() ->
    System.out.println(Thread.currentThread().getName())
);
```

t.run();   // Executes on the current thread

t.start(); // Executes on a new thread

The first call prints the current thread's name, usually main. The second prints a separate thread name.

Important: A Thread instance cannot be started more than once. Calling start() again throws IllegalThreadStateException.

# sleep() vs wait()?
@ coding | Intermediate | Example: By comparison: Interview tip: wait() is for coordination between threads. | Multithreading & Concurrency

| **Thread.sleep()** | **Object.wait()** |
| :-: | :-: |
| Method of Thread | Method of Object |
| Pauses the current thread for a duration | Waits for notification or timeout |
| Does not release held monitor locks | Releases the monitor lock on the object |
| Does not require owning a monitor | Must be called while owning that object's monitor |
| Throws InterruptedException | Throws InterruptedException |

Example:

```java
synchronized (lock) {
    lock.wait(); // Releases lock's monitor while waiting
}
```

By comparison:

```java
synchronized (lock) {
    Thread.sleep(1000); // Continues holding lock's monitor
}
```

Interview tip: wait() is for coordination between threads. sleep() is for delaying execution.

# notify() vs notifyAll()?
@ theory | Beginner | Both are methods of Object used for thread coordination. | Multithreading & Concurrency

Both are methods of Object used for thread coordination.

- notify() wakes one arbitrarily selected thread waiting on the object's monitor.
- notifyAll() wakes all threads waiting on that monitor; they must compete to reacquire the lock.

# What is synchronization?
@ theory | Beginner | Synchronization controls concurrent access to shared mutable data to prevent race conditions. | Multithreading & Concurrency

Synchronization controls concurrent access to shared mutable data to prevent race conditions.

In Java, synchronized uses an object's monitor lock and establishes memory visibility guarantees.

# What is a race condition?
@ theory | Beginner | A race condition occurs when the result of a program depends on the timing or interleaving of concurrent operations. | Multithreading & Concurrency

A race condition occurs when the result of a program depends on the timing or interleaving of concurrent operations.

If two threads increment count concurrently, both might read the same value and overwrite each other's updates.

# Why is count++ not thread-safe?
@ theory | Beginner | Because count++ is a read-modify-write operation, not a single atomic operation. | Multithreading & Concurrency

Because count++ is a read-modify-write operation, not a single atomic operation.

Multiple threads can interleave these steps and lose updates.

# synchronized method vs synchronized block?
@ theory | Beginner | synchronized method vs synchronized block? | Multithreading & Concurrency

| **Synchronized method** | **Synchronized block** |
| :-: | :-: |
| Locks the method's associated monitor | Locks the specified object's monitor |
| Entire method body is protected | Only the selected section is protected |
| Simpler to read | Allows more granular locking |

# What is volatile?
@ theory | Beginner | The volatile keyword in Java is a field modifier used in multithreaded programming to ensure memory visibility and prevent instruction reordering. | Multithreading & Concurrency

The **volatile** **keyword in Java** is a field modifier used in multithreaded programming to ensure memory visibility and prevent instruction reordering.

Marking a variable as volatile forces the Java Virtual Machine (JVM) and CPU to **read and write directly from the main memory (RAM)** rather than a thread's local cache. Any write operation becomes immediately visible to all other threads.

# volatile vs synchronized?
@ theory | Beginner | volatile vs synchronized? | Multithreading & Concurrency

| **volatile** | **synchronized** |
| :-: | :-: |
| Provides visibility and ordering guarantees | Provides mutual exclusion and memory visibility |
| Does not provide mutual exclusion | Provides mutual exclusion for the same monitor |
| Suitable for independent state flags | Suitable for protecting compound state changes |
| Does not block a thread to acquire a monitor | May block while acquiring the monitor |

# AtomicInteger vs synchronized?
@ theory | Beginner | AtomicInteger vs synchronized? | Multithreading & Concurrency

| **AtomicInteger** | **synchronized** |
| :-: | :-: |
| Ideal for simple atomic integer operations | Suitable for compound critical sections |
| Common operations are lock-free | Uses monitor locking |
| Cannot automatically protect related fields as one transaction | Can protect multiple fields together under one lock |
| Offers atomic compare-and-update methods | Supports arbitrary logic inside the critical section |

# What is ReentrantLock?
@ theory | Beginner | ReentrantLock is an explicit locking mechanism from java.util.concurrent.locks. | Multithreading & Concurrency

ReentrantLock is an explicit locking mechanism from java.util.concurrent.locks.

It allows the same thread to acquire the same lock repeatedly, provided it releases it the corresponding number of times.

# ReentrantLock vs synchronized?
@ theory | Intermediate | When would you use ReentrantLock? When I need timed lock acquisition, interruptible acquisition, multiple conditions, or explicit lock-management features. | Multithreading & Concurrency

| **ReentrantLock** | **synchronized** |
| :-: | :-: |
| Explicit lock and unlock | Lock management is automatic |
| Supports tryLock() | No equivalent direct timeout-based monitor acquisition |
| Supports interruptible lock acquisition | Monitor acquisition cannot be interrupted in the same way |
| Supports multiple Condition objects | Uses wait(), notify(), and notifyAll() |
| Optional fairness setting | No fairness guarantee |

When would you use ReentrantLock?

When I need timed lock acquisition, interruptible acquisition, multiple conditions, or explicit lock-management features. Otherwise, I prefer synchronized because it is simpler and automatically releases the monitor when the block exits.

# What is deadlock?
@ theory | Beginner | Deadlock occurs when two or more threads wait indefinitely for resources held by each other. | Multithreading & Concurrency

Deadlock occurs when two or more threads wait indefinitely for resources held by each other.

Example:

- Thread A acquires Lock 1 and waits for Lock 2.
- Thread B acquires Lock 2 and waits for Lock 1.

Neither thread can proceed.

# How do you identify/prevent deadlocks?
@ theory | Beginner | What is livelock? What is starvation? ExecutorService? | Multithreading & Concurrency

1.  What is livelock?
2.  What is starvation?
3.  ExecutorService?
4.  FixedThreadPool vs CachedThreadPool?
5.  What is Future?
6.  CompletableFuture?
7.  How do you handle exceptions in CompletableFuture?
8.  CountDownLatch vs CyclicBarrier?
9.  Semaphore?
10. ThreadLocal?
11. What happens if ThreadLocal is not cleaned up?
12. How would you design a thread-safe singleton?
