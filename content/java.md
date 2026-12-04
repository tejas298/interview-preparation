# What is the difference between JDK, JRE and JVM?
@ theory | Beginner | The three layers of the Java platform and how a .java file becomes a running program.

## Short answer

- **JVM** (Java Virtual Machine) executes bytecode. It is platform specific.
- **JRE** (Java Runtime Environment) = JVM + the standard class libraries (`java.lang`, `java.util`, …). It is what you need to *run* Java programs.
- **JDK** (Java Development Kit) = JRE + developer tools (`javac`, `jar`, `javadoc`, `jdb`, `jlink`, `jshell`). It is what you need to *develop* Java programs.

Since Java 11 Oracle no longer ships a standalone JRE; you can build a trimmed runtime for your app with `jlink`.

## How a program runs

1. You write `Hello.java`.
2. `javac` compiles it to platform-independent **bytecode** (`Hello.class`).
3. The JVM's **class loader** loads the class, the **bytecode verifier** checks it, and the **execution engine** runs it — first interpreting, then compiling hot methods to machine code with the **JIT compiler**.

This is why Java is "write once, run anywhere": the bytecode is portable, only the JVM is OS specific.

> **Interview tip:** Mention JIT (HotSpot C1/C2 tiers). Interviewers often follow up with "so is Java interpreted or compiled?" — the answer is *both*.

# Explain the JVM memory model and how garbage collection works
@ theory | Intermediate | Heap, stack, Metaspace, generations and the main garbage collectors.

![JVM architecture and runtime data areas](diagram:jvm-memory)

## Runtime data areas

| Area | Shared? | Stores |
|---|---|---|
| **Heap** | All threads | Every object and array. Split into Young (Eden, S0, S1) and Old generation |
| **Metaspace** | All threads | Class metadata, method info, runtime constant pool (native memory, replaced PermGen in Java 8) |
| **JVM Stack** | Per thread | One *frame* per method call: local variables, operand stack, return address |
| **PC register** | Per thread | Address of the instruction currently executing |
| **Native stack** | Per thread | Frames for native (JNI) methods |

Primitives and references live in stack frames; the objects they point to live on the heap.

## Garbage collection in one minute

An object is eligible for GC when it is **unreachable from any GC root** (thread stacks, static fields, JNI references). The JVM does *not* use reference counting, so cycles are collected fine.

1. New objects are allocated in **Eden**.
2. When Eden fills, a **minor GC** copies survivors to a Survivor space (S0 ↔ S1) and increments their *age*.
3. Objects that survive enough minor GCs (the tenuring threshold) are **promoted** to the Old generation.
4. When Old fills, a **major/full GC** runs — the most expensive one.

This works because of the *weak generational hypothesis*: most objects die young.

## Collectors you should know

- **Serial / Parallel** – stop-the-world, throughput oriented.
- **G1** (default since Java 9) – region based, aims at predictable pauses (`-XX:MaxGCPauseMillis`).
- **ZGC / Shenandoah** – concurrent, pauses in the sub-millisecond to low-millisecond range, even on huge heaps.

## Common errors

- `OutOfMemoryError: Java heap space` – heap too small or a memory leak (e.g. a static `Map` that only grows).
- `OutOfMemoryError: Metaspace` – too many classes loaded (classloader leak).
- `StackOverflowError` – runaway recursion.

# How does HashMap work internally?
@ theory | Intermediate | Hashing, buckets, collisions, treeification, resizing and why equals/hashCode matter.

![HashMap buckets and chained nodes](diagram:hashmap)

## put(key, value)

1. Compute `hash = key.hashCode()` and spread the high bits: `h ^ (h >>> 16)`.
2. Find the bucket: `index = (n - 1) & hash` where `n` is the table length (always a power of two, so this equals `hash % n` but faster).
3. If the bucket is empty, store a new node there.
4. If not, walk the bin: if a node has an equal key (`==` or `equals`) **replace its value**; otherwise **append** a new node.
5. If the bin length reaches **8** (and the table is at least 64), the linked list is converted to a **red-black tree** (O(log n) instead of O(n)). It converts back below 6.
6. After insertion, if `size > capacity × loadFactor` the table **resizes** (doubles).

## get(key)

Hash → index → compare the first node → walk the chain or tree using `equals`. Average **O(1)**, worst case **O(log n)** since Java 8 (was O(n)).

## Key facts

- Default capacity **16**, load factor **0.75**.
- Allows **one `null` key** and many null values (`Hashtable` and `ConcurrentHashMap` allow none).
- **Not thread safe.** Concurrent writes can lose data; use `ConcurrentHashMap`.
- Iteration order is not guaranteed (use `LinkedHashMap` or `TreeMap`).
- Keys should be **immutable**. If a key's `hashCode` changes after insertion you will never find it again.

> **Follow-up:** *What if two different keys have the same hash?* They land in the same bucket (a collision) and are told apart by `equals()`.

# Explain the equals() and hashCode() contract
@ theory | Beginner | The rules, what breaks when they are violated, and a correct implementation.

## The contract

1. If `a.equals(b)` is true, then `a.hashCode() == b.hashCode()` **must** be true.
2. If hash codes are equal, the objects are *not necessarily* equal (collisions are allowed).
3. `equals` must be reflexive, symmetric, transitive, consistent, and `x.equals(null)` must be `false`.

## What breaks if you override only equals()

```java
class Point {
    final int x, y;
    Point(int x, int y) { this.x = x; this.y = y; }
    @Override public boolean equals(Object o) {
        return o instanceof Point p && p.x == x && p.y == y;
    }
    // hashCode() NOT overridden
}

Set<Point> set = new HashSet<>();
set.add(new Point(1, 2));
System.out.println(set.contains(new Point(1, 2))); // false (usually!)
```

The two points are `equals`, but they have different identity hash codes, so `HashSet` looks in the wrong bucket.

## Correct implementation

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (o == null || getClass() != o.getClass()) return false;
    Point p = (Point) o;
    return x == p.x && y == p.y;
}
@Override public int hashCode() {
    return java.util.Objects.hash(x, y);
}
```

Even better: use a **record** (`record Point(int x, int y) {}`), which generates both correctly.

# Why is String immutable and what is the String pool?
@ theory | Beginner | Immutability benefits, string literals vs new String(), intern() and StringBuilder.

## Why immutable?

- **Security** – Strings are used for class names, file paths, URLs and credentials; they cannot be altered after validation.
- **Thread safety** – immutable objects can be shared freely without synchronisation.
- **Caching of hashCode** – the hash is computed once, making Strings ideal `HashMap` keys.
- **String pool** – literals can be shared safely only if nobody can mutate them.

## String pool

```java
String a = "java";
String b = "java";
String c = new String("java");

System.out.println(a == b);          // true  – same pooled instance
System.out.println(a == c);          // false – c is a new heap object
System.out.println(a.equals(c));     // true  – same characters
System.out.println(a == c.intern()); // true  – intern() returns the pooled copy
```

The pool lives on the **heap** (moved from PermGen in Java 7). Always compare content with `equals()`, never `==`.

## String vs StringBuilder vs StringBuffer

| | Mutable | Thread safe | Use for |
|---|---|---|---|
| `String` | No | Yes (immutable) | Constants, keys |
| `StringBuilder` | Yes | No | String building in a single thread (loops!) |
| `StringBuffer` | Yes | Yes (synchronised) | Legacy; rarely needed |

Concatenating with `+=` in a loop creates a new String each iteration (O(n²)); use `StringBuilder`.

# Explain the Java Collections hierarchy and when to use each
@ theory | Beginner | List vs Set vs Queue vs Map and the most common implementations.

![Java Collections Framework hierarchy](diagram:collections)

## Choosing a collection

| Need | Use | Notes |
|---|---|---|
| Ordered, index access | `ArrayList` | O(1) get, O(n) insert in the middle |
| Frequent add/remove at both ends | `ArrayDeque` | Faster than `LinkedList` in almost all cases |
| Unique elements, no order | `HashSet` | O(1) average |
| Unique + insertion order | `LinkedHashSet` | |
| Unique + sorted | `TreeSet` | O(log n), red-black tree |
| Key → value lookup | `HashMap` | O(1) average |
| Sorted keys | `TreeMap` | |
| Thread-safe map | `ConcurrentHashMap` | Fine-grained locking / CAS, not `Hashtable` |
| Priority processing | `PriorityQueue` | Binary heap |

## Frequently asked differences

- **ArrayList vs LinkedList** – ArrayList is backed by an array (fast random access, cache friendly); LinkedList is a doubly linked list (O(1) insert only if you already hold the node). Prefer ArrayList.
- **HashMap vs Hashtable** – Hashtable is synchronised, legacy and forbids nulls.
- **Fail-fast vs fail-safe iterators** – `ArrayList`/`HashMap` iterators throw `ConcurrentModificationException` if the collection is structurally modified during iteration; `CopyOnWriteArrayList` and `ConcurrentHashMap` iterators don't.
- **Comparable vs Comparator** – `Comparable` defines the *natural* order inside the class (`compareTo`); `Comparator` defines external, interchangeable orderings.

# How do Streams and lambdas work? Show common operations
@ coding | Intermediate | Functional interfaces, intermediate vs terminal operations and typical stream code questions.

## Lambdas and functional interfaces

A lambda is a concise implementation of a **functional interface** (one abstract method): `Predicate<T>`, `Function<T,R>`, `Consumer<T>`, `Supplier<T>`, `BiFunction`, `UnaryOperator`.

```java
Predicate<String> isEmpty = s -> s.isEmpty();
Function<String, Integer> length = String::length;   // method reference
```

## Stream pipeline

A stream = **source → intermediate operations (lazy) → terminal operation**. Nothing runs until the terminal operation is called.

```java
record Employee(String name, String dept, double salary) {}

List<Employee> emps = List.of(
    new Employee("Asha", "IT", 90_000),
    new Employee("Ravi", "IT", 75_000),
    new Employee("Meera", "HR", 60_000),
    new Employee("John", "HR", 65_000));

// 1. Names of IT employees earning > 80k, sorted
List<String> names = emps.stream()
    .filter(e -> e.dept().equals("IT") && e.salary() > 80_000)
    .map(Employee::name)
    .sorted()
    .toList();

// 2. Average salary per department
Map<String, Double> avg = emps.stream()
    .collect(Collectors.groupingBy(Employee::dept,
             Collectors.averagingDouble(Employee::salary)));

// 3. Highest paid employee
Optional<Employee> top = emps.stream()
    .max(Comparator.comparingDouble(Employee::salary));

// 4. Second highest salary
double second = emps.stream()
    .map(Employee::salary).distinct()
    .sorted(Comparator.reverseOrder())
    .skip(1).findFirst().orElseThrow();
```

## map vs flatMap

`map` transforms 1 → 1; `flatMap` transforms 1 → many and flattens: `lists.stream().flatMap(List::stream)`.

## Gotchas

- Streams are **single use**.
- Avoid side effects in lambdas; don't mutate shared state in `parallelStream()`.
- Parallel streams use the common ForkJoinPool — only worthwhile for large, CPU-bound, stateless work.

# Explain synchronized, volatile and ExecutorService in Java concurrency
@ theory | Advanced | Visibility vs atomicity, locks, thread pools and how to avoid deadlocks.

## The two problems

1. **Atomicity** – `count++` is read-modify-write, three steps; two threads can interleave and lose an update.
2. **Visibility** – a write by one thread may stay in a CPU cache/register and not be seen by another thread.

## synchronized

Acquires the object's **monitor** – mutual exclusion *and* a happens-before relationship (changes made before releasing are visible to the next thread that acquires). Reentrant.

```java
class Counter {
    private int count;
    public synchronized void inc() { count++; }
    public synchronized int get() { return count; }
}
```

## volatile

Guarantees **visibility** and ordering of a single variable but **not atomicity**. Good for flags (`volatile boolean running`); `volatile int count; count++` is still *wrong*. For counters use `AtomicInteger` (CAS based).

## Thread pools

Creating a thread per task is expensive and unbounded. Use `ExecutorService`:

```java
ExecutorService pool = Executors.newFixedThreadPool(4);
Future<Integer> f = pool.submit(() -> compute());
System.out.println(f.get());       // blocks until done
pool.shutdown();

// Modern composition
CompletableFuture.supplyAsync(() -> fetchUser(id))
    .thenApply(User::email)
    .thenAccept(System.out::println);
```

Since Java 21 you can also use **virtual threads**: `Executors.newVirtualThreadPerTaskExecutor()` — cheap threads ideal for blocking I/O.

## Deadlock

Occurs when threads hold locks in conflicting orders (A holds L1 wants L2, B holds L2 wants L1). Prevent by acquiring locks in a **consistent global order**, using `tryLock` with timeouts, or avoiding nested locks. Diagnose with `jstack`.

## wait/notify vs sleep

`sleep` keeps the lock; `wait` releases it and must be called inside a synchronized block.

# Coding: Reverse a string, check palindrome and find first non-repeating character
@ coding | Beginner | Three classic string problems with clean O(n) solutions.

## 1. Reverse a string

```java
static String reverse(String s) {
    return new StringBuilder(s).reverse().toString();
}

// Without library helpers – two pointers
static String reverseManual(String s) {
    char[] c = s.toCharArray();
    for (int i = 0, j = c.length - 1; i < j; i++, j--) {
        char t = c[i]; c[i] = c[j]; c[j] = t;
    }
    return new String(c);
}
```

Time O(n), space O(n) for the char array.

## 2. Palindrome check (ignoring case and punctuation)

```java
static boolean isPalindrome(String s) {
    int i = 0, j = s.length() - 1;
    while (i < j) {
        while (i < j && !Character.isLetterOrDigit(s.charAt(i))) i++;
        while (i < j && !Character.isLetterOrDigit(s.charAt(j))) j--;
        if (Character.toLowerCase(s.charAt(i++)) != Character.toLowerCase(s.charAt(j--)))
            return false;
    }
    return true;
}
// isPalindrome("A man, a plan, a canal: Panama") -> true
```

Time O(n), **space O(1)** – no extra string is created.

## 3. First non-repeating character

```java
static char firstUnique(String s) {
    Map<Character, Integer> freq = new LinkedHashMap<>();
    for (char ch : s.toCharArray()) freq.merge(ch, 1, Integer::sum);
    for (var e : freq.entrySet())
        if (e.getValue() == 1) return e.getKey();
    throw new NoSuchElementException("no unique character");
}
// firstUnique("swiss") -> 'w'
```

`LinkedHashMap` keeps insertion order so the first entry with count 1 is the answer. O(n) time.

> **Interview tip:** State the complexity and edge cases (null, empty string, Unicode surrogate pairs) before you start coding.

# Coding: Implement an LRU cache
@ coding | Intermediate | Two solutions – LinkedHashMap in 10 lines, and the HashMap + doubly linked list version interviewers want.

## Requirements

`get(key)` and `put(key, value)` both in **O(1)**; when capacity is exceeded evict the **least recently used** entry.

## Solution 1 – LinkedHashMap

`LinkedHashMap` in *access-order* mode moves an entry to the end every time it is read; override `removeEldestEntry` to evict.

```java
class LRUCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;
    LRUCache(int capacity) {
        super(16, 0.75f, true);           // true = access order
        this.capacity = capacity;
    }
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;
    }
}
```

## Solution 2 – HashMap + doubly linked list (from scratch)

The map gives O(1) lookup; the list keeps recency order (head = most recent). Sentinel head/tail nodes remove null checks.

```java
class LRUCache {
    private class Node { int key, val; Node prev, next; Node(int k, int v) { key = k; val = v; } }

    private final int capacity;
    private final Map<Integer, Node> map = new HashMap<>();
    private final Node head = new Node(0, 0), tail = new Node(0, 0);

    LRUCache(int capacity) {
        this.capacity = capacity;
        head.next = tail; tail.prev = head;
    }

    public int get(int key) {
        Node n = map.get(key);
        if (n == null) return -1;
        remove(n); addFront(n);           // mark as most recently used
        return n.val;
    }

    public void put(int key, int value) {
        Node n = map.get(key);
        if (n != null) { n.val = value; remove(n); addFront(n); return; }
        if (map.size() == capacity) {     // evict LRU = node before tail
            Node lru = tail.prev;
            remove(lru); map.remove(lru.key);
        }
        n = new Node(key, value);
        map.put(key, n); addFront(n);
    }

    private void remove(Node n) { n.prev.next = n.next; n.next.prev = n.prev; }
    private void addFront(Node n) {
        n.next = head.next; n.prev = head;
        head.next.prev = n; head.next = n;
    }
}
```

## Notes

- Both operations are O(1).
- Neither version is thread safe; wrap with `Collections.synchronizedMap` or add a lock (or use Caffeine in production).
- Each node stores the **key** so we can remove it from the map during eviction – a classic mistake is forgetting this.
