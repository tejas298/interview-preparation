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

# Coding: Reverse a singly linked list
@ coding | Beginner | Reverse a linked list both iteratively (O(1) space) and recursively, the single most common linked-list warm-up question. | Coding Practice

## Problem
Given the head of a singly linked list, reverse it and return the new head.

## Iterative solution — O(n) time, O(1) space

```java
class ListNode {
    int val;
    ListNode next;
    ListNode(int val) { this.val = val; }
}

public ListNode reverseIterative(ListNode head) {
    ListNode prev = null;
    ListNode curr = head;
    while (curr != null) {
        ListNode next = curr.next;  // save next before overwriting
        curr.next = prev;           // reverse the pointer
        prev = curr;
        curr = next;
    }
    return prev;   // prev is the new head
}
```

## Recursive solution — O(n) time, O(n) stack space

```java
public ListNode reverseRecursive(ListNode head) {
    if (head == null || head.next == null) return head;   // base case: empty or single node
    ListNode newHead = reverseRecursive(head.next);
    head.next.next = head;    // point the next node back at this one
    head.next = null;         // break the old forward link
    return newHead;
}
```

## Why it's asked
Tests whether you can manipulate pointers without losing track of nodes — the classic mistake is overwriting `curr.next` before saving a reference to the original next node.

# Coding: Detect a cycle in a linked list
@ coding | Intermediate | Floyd's "tortoise and hare" algorithm to detect a cycle in O(1) space, plus finding where the cycle starts. | Coding Practice

## Problem
Given a linked list, determine if it has a cycle, and if so, find the node where the cycle begins.

## Solution — Floyd's cycle detection, O(n) time, O(1) space

```java
public boolean hasCycle(ListNode head) {
    ListNode slow = head, fast = head;
    while (fast != null && fast.next != null) {
        slow = slow.next;          // moves 1 step
        fast = fast.next.next;     // moves 2 steps
        if (slow == fast) return true;   // they meet -> cycle exists
    }
    return false;
}

public ListNode findCycleStart(ListNode head) {
    ListNode slow = head, fast = head;
    while (fast != null && fast.next != null) {
        slow = slow.next;
        fast = fast.next.next;
        if (slow == fast) {
            // reset one pointer to head; both now move at the same speed
            slow = head;
            while (slow != fast) { slow = slow.next; fast = fast.next; }
            return slow;    // meeting point is the cycle's start
        }
    }
    return null;
}
```

## Why it works
If a cycle exists, the fast pointer (2x speed) will eventually lap the slow pointer inside the loop — this is provable with simple modular arithmetic on the distance between them.

# Coding: Find the middle node of a linked list
@ coding | Beginner | Finding the middle node in a single pass using the slow/fast pointer technique, without first counting the list's length. | Coding Practice

## Problem
Return the middle node of a singly linked list. If there are two middle nodes, return the second one.

## Solution — O(n) time, O(1) space

```java
public ListNode findMiddle(ListNode head) {
    ListNode slow = head, fast = head;
    while (fast != null && fast.next != null) {
        slow = slow.next;
        fast = fast.next.next;
    }
    return slow;   // when fast reaches the end, slow is at the middle
}
```

## Why this is the right approach
A naive solution counts the list length first (one pass), then walks `length/2` steps (a second pass) — the slow/fast pointer technique finds the middle in a **single pass**, which also underlies palindrome-checking and merge-sort on linked lists.

# Coding: Merge two sorted linked lists
@ coding | Beginner | Merging two sorted linked lists into one sorted list, iteratively with a dummy head node. | Coding Practice

## Problem
Given the heads of two sorted linked lists, merge them into one sorted list and return its head.

## Solution — O(m+n) time, O(1) extra space

```java
public ListNode mergeTwoLists(ListNode l1, ListNode l2) {
    ListNode dummy = new ListNode(0);   // dummy node simplifies edge cases
    ListNode tail = dummy;
    while (l1 != null && l2 != null) {
        if (l1.val <= l2.val) { tail.next = l1; l1 = l1.next; }
        else { tail.next = l2; l2 = l2.next; }
        tail = tail.next;
    }
    tail.next = (l1 != null) ? l1 : l2;   // attach whichever list has leftovers
    return dummy.next;
}
```

## Why the dummy node matters
Without it, you'd need special-case logic for picking the very first node of the result — the dummy node gives `tail` something to point from on the first iteration, which is then discarded with `dummy.next`.

# Coding: Two Sum
@ coding | Beginner | The canonical hash-map problem: find two numbers in an array that add up to a target, in O(n) instead of the naive O(n²). | Coding Practice

## Problem
Given an array of integers and a target, return the indices of the two numbers that add up to the target.

## Naive solution — O(n²)

```java
public int[] twoSumNaive(int[] nums, int target) {
    for (int i = 0; i < nums.length; i++) {
        for (int j = i + 1; j < nums.length; j++) {
            if (nums[i] + nums[j] == target) return new int[]{i, j};
        }
    }
    throw new IllegalArgumentException("No two sum solution");
}
```

## Optimal solution — O(n) time, O(n) space

```java
public int[] twoSum(int[] nums, int target) {
    Map<Integer, Integer> seen = new HashMap<>();   // value -> index
    for (int i = 0; i < nums.length; i++) {
        int complement = target - nums[i];
        if (seen.containsKey(complement)) {
            return new int[]{seen.get(complement), i};
        }
        seen.put(nums[i], i);
    }
    throw new IllegalArgumentException("No two sum solution");
}
```

## Why it matters
This single-pass hash-map pattern (check for the complement before inserting) generalizes to many "pair-finding" problems — the key insight is trading O(n) extra space for turning an O(n) lookup into O(1).

# Coding: Find duplicate elements in an array
@ coding | Beginner | Three approaches to finding duplicates — brute force, sorting, and a HashSet — with their time/space trade-offs. | Coding Practice

## Problem
Given an array, return all elements that appear more than once.

## HashSet solution — O(n) time, O(n) space

```java
public List<Integer> findDuplicates(int[] nums) {
    Set<Integer> seen = new HashSet<>();
    Set<Integer> duplicates = new LinkedHashSet<>();   // preserves first-seen order, avoids repeats
    for (int num : nums) {
        if (!seen.add(num)) duplicates.add(num);   // add() returns false if already present
    }
    return new ArrayList<>(duplicates);
}
```

## Space-optimized trick (when values are in range [1, n])

```java
public List<Integer> findDuplicatesInPlace(int[] nums) {
    List<Integer> result = new ArrayList<>();
    for (int num : nums) {
        int idx = Math.abs(num) - 1;
        if (nums[idx] < 0) result.add(idx + 1);   // already negated -> it's a duplicate
        else nums[idx] = -nums[idx];                // mark as seen by negating
    }
    return result;
}
```

## Why both matter
The HashSet approach is the general-purpose answer; the in-place negation trick is a common **follow-up** ("can you do it in O(1) extra space?") that only works because the problem constrains values to `[1, n]`.

# Coding: First non-repeating character in a string
@ coding | Beginner | Finding the first character that appears exactly once, using a frequency map in two passes. | Coding Practice

## Problem
Given a string, find the first character that does not repeat.

## Solution — O(n) time, O(1) space (bounded alphabet)

```java
public Character firstNonRepeating(String s) {
    int[] freq = new int[256];               // ASCII frequency table
    for (char c : s.toCharArray()) freq[c]++;
    for (char c : s.toCharArray()) {
        if (freq[c] == 1) return c;            // first char with count exactly 1
    }
    return null;   // no non-repeating character
}
```

## Why two passes, not one

The first pass must see **every** occurrence of a character before you know its total count — you can't decide "non-repeating" from a single forward scan alone, since a character could repeat later in the string.

# Coding: Check if two strings are anagrams
@ coding | Beginner | Determining if two strings are anagrams using sorting versus a character frequency count, with their complexity trade-off. | Coding Practice

## Problem
Given two strings, determine if one is an anagram of the other.

## Sorting approach — O(n log n)

```java
public boolean isAnagramSort(String a, String b) {
    if (a.length() != b.length()) return false;
    char[] ca = a.toCharArray(), cb = b.toCharArray();
    Arrays.sort(ca);
    Arrays.sort(cb);
    return Arrays.equals(ca, cb);
}
```

## Frequency-count approach — O(n), the better answer

```java
public boolean isAnagram(String a, String b) {
    if (a.length() != b.length()) return false;
    int[] count = new int[256];
    for (char c : a.toCharArray()) count[c]++;
    for (char c : b.toCharArray()) count[c]--;
    for (int c : count) if (c != 0) return false;   // every char's net count must be zero
    return true;
}
```

## Interviewer follow-up
"What if the strings contain Unicode, not just ASCII?" — switch the fixed-size array to a `HashMap<Character, Integer>`, which costs a constant-factor slowdown but handles any character set.

# Coding: Implement a stack using an array
@ coding | Beginner | A fixed-capacity array-backed stack with push/pop/peek, including explicit overflow and underflow handling. | Coding Practice

## Problem
Implement a stack (LIFO) from scratch using a plain array, supporting `push`, `pop`, `peek`, and `isEmpty`.

## Solution

```java
class ArrayStack {
    private int[] data;
    private int top = -1;

    public ArrayStack(int capacity) { data = new int[capacity]; }

    public void push(int value) {
        if (top == data.length - 1) throw new IllegalStateException("Stack overflow");
        data[++top] = value;
    }

    public int pop() {
        if (isEmpty()) throw new IllegalStateException("Stack underflow");
        return data[top--];
    }

    public int peek() {
        if (isEmpty()) throw new IllegalStateException("Stack is empty");
        return data[top];
    }

    public boolean isEmpty() { return top == -1; }
}
```

## Why interviewers ask this
It checks whether you understand the LIFO contract well enough to implement it without `java.util.Stack`, and whether you correctly guard both the overflow (array full) and underflow (nothing to pop) edge cases.

# Coding: Implement a queue using two stacks
@ coding | Intermediate | Building FIFO behavior out of two LIFO stacks, with an amortized-O(1) approach versus a simpler always-O(n) one. | Coding Practice

## Problem
Implement a queue (FIFO) using only two stacks.

## Amortized O(1) solution

```java
class QueueWithStacks {
    private Deque<Integer> inStack = new ArrayDeque<>();
    private Deque<Integer> outStack = new ArrayDeque<>();

    public void enqueue(int value) {
        inStack.push(value);
    }

    public int dequeue() {
        if (outStack.isEmpty()) {
            while (!inStack.isEmpty()) {
                outStack.push(inStack.pop());   // reverses order: oldest ends up on top
            }
        }
        if (outStack.isEmpty()) throw new IllegalStateException("Queue is empty");
        return outStack.pop();
    }
}
```

## Why it's amortized O(1), not always O(1)
A single `dequeue()` call can cost O(n) if it has to flip the whole `inStack` over — but each element is only ever flipped **once** in its lifetime, so averaged over many operations, the cost per operation is O(1).

# Coding: Maximum subarray sum (Kadane's algorithm)
@ coding | Intermediate | The classic dynamic-programming problem: find the contiguous subarray with the largest sum, in a single linear pass. | Coding Practice

## Problem
Given an integer array (possibly with negative numbers), find the contiguous subarray with the largest sum.

## Brute force — O(n²)

```java
public int maxSubArrayBrute(int[] nums) {
    int maxSum = Integer.MIN_VALUE;
    for (int i = 0; i < nums.length; i++) {
        int sum = 0;
        for (int j = i; j < nums.length; j++) {
            sum += nums[j];
            maxSum = Math.max(maxSum, sum);
        }
    }
    return maxSum;
}
```

## Kadane's algorithm — O(n) time, O(1) space

```java
public int maxSubArray(int[] nums) {
    int maxEndingHere = nums[0];
    int maxSoFar = nums[0];
    for (int i = 1; i < nums.length; i++) {
        maxEndingHere = Math.max(nums[i], maxEndingHere + nums[i]);  // extend or restart
        maxSoFar = Math.max(maxSoFar, maxEndingHere);
    }
    return maxSoFar;
}
```

## The key insight
At every position, the best subarray ending **there** is either just that element alone, or that element added to the best subarray ending at the **previous** position — whichever is larger. This is dynamic programming with O(1) state.

# Coding: Binary search (iterative and recursive)
@ coding | Beginner | Searching a sorted array in O(log n), with both loop-based and recursive implementations and common off-by-one pitfalls. | Coding Practice

## Problem
Given a sorted array and a target value, return its index, or -1 if not present.

## Iterative solution — O(log n) time, O(1) space

```java
public int binarySearch(int[] arr, int target) {
    int left = 0, right = arr.length - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;   // avoids overflow vs (left+right)/2
        if (arr[mid] == target) return mid;
        else if (arr[mid] < target) left = mid + 1;
        else right = mid - 1;
    }
    return -1;
}
```

## Recursive solution

```java
public int binarySearchRecursive(int[] arr, int target, int left, int right) {
    if (left > right) return -1;
    int mid = left + (right - left) / 2;
    if (arr[mid] == target) return mid;
    return arr[mid] < target
        ? binarySearchRecursive(arr, target, mid + 1, right)
        : binarySearchRecursive(arr, target, left, mid - 1);
}
```

## Common pitfall
Writing `(left + right) / 2` can **overflow** for very large indices in languages with fixed-width integers; `left + (right - left) / 2` avoids that, and is worth mentioning even though Java `int` overflow here is rare in practice.

# Coding: Kth largest element in an array
@ coding | Intermediate | Finding the kth largest element with a min-heap of size k, versus full sorting, with the complexity trade-off. | Coding Practice

## Problem
Given an unsorted array, find the kth largest element.

## Sorting approach — O(n log n)

```java
public int findKthLargestSort(int[] nums, int k) {
    Arrays.sort(nums);
    return nums[nums.length - k];
}
```

## Min-heap approach — O(n log k), better when k is small

```java
public int findKthLargest(int[] nums, int k) {
    PriorityQueue<Integer> minHeap = new PriorityQueue<>();
    for (int num : nums) {
        minHeap.offer(num);
        if (minHeap.size() > k) minHeap.poll();   // evict the smallest once we exceed k
    }
    return minHeap.peek();   // the smallest in the heap IS the kth largest overall
}
```

## Why the heap approach wins for small k
Keeping only `k` elements in the heap at any time means each insertion/eviction costs O(log k), not O(log n) — a meaningful difference when `k` is small relative to a very large `n` (e.g. "top 10 of a billion records").

# Coding: Remove duplicates from a sorted array in place
@ coding | Beginner | A two-pointer technique to remove duplicates from a sorted array in O(1) extra space, without a separate output array. | Coding Practice

## Problem
Given a sorted array, remove duplicates in place so each element appears once, and return the new length.

## Solution — O(n) time, O(1) space

```java
public int removeDuplicates(int[] nums) {
    if (nums.length == 0) return 0;
    int writeIndex = 1;   // next position to write a unique value
    for (int readIndex = 1; readIndex < nums.length; readIndex++) {
        if (nums[readIndex] != nums[writeIndex - 1]) {
            nums[writeIndex] = nums[readIndex];
            writeIndex++;
        }
    }
    return writeIndex;
}
```

## Why the two-pointer pattern works
Because the array is **sorted**, any duplicate of the last written value must be adjacent to it — so you only ever need to compare against `nums[writeIndex - 1]`, not scan backward through everything written so far.

# Coding: Rotate an array to the right by k steps
@ coding | Intermediate | Three approaches to array rotation — extra array, cyclic swaps, and the elegant reverse-three-times trick — each with different space trade-offs. | Coding Practice

## Problem
Given an array, rotate it to the right by `k` steps in place.

## Extra array approach — O(n) time, O(n) space

```java
public void rotateExtraArray(int[] nums, int k) {
    int n = nums.length;
    k %= n;
    int[] result = new int[n];
    for (int i = 0; i < n; i++) result[(i + k) % n] = nums[i];
    System.arraycopy(result, 0, nums, 0, n);
}
```

## Reverse trick — O(n) time, O(1) space (the better answer)

```java
public void rotate(int[] nums, int k) {
    int n = nums.length;
    k %= n;
    reverse(nums, 0, n - 1);        // reverse the whole array
    reverse(nums, 0, k - 1);        // reverse the first k elements
    reverse(nums, k, n - 1);        // reverse the remaining elements
}

private void reverse(int[] nums, int left, int right) {
    while (left < right) {
        int tmp = nums[left]; nums[left] = nums[right]; nums[right] = tmp;
        left++; right--;
    }
}
```

## Why this trick works
Reversing the whole array puts everything in reverse order; reversing each of the two resulting segments individually "un-reverses" them locally while keeping the overall rotation — a neat example of composing simple O(n) operations to get an O(1)-space result.

# Coding: Implement merge sort
@ coding | Intermediate | A stable, O(n log n) divide-and-conquer sort, implemented from scratch with the merge step explained. | Coding Practice

## Solution — O(n log n) time, O(n) space

```java
public void mergeSort(int[] arr, int left, int right) {
    if (left >= right) return;
    int mid = left + (right - left) / 2;
    mergeSort(arr, left, mid);
    mergeSort(arr, mid + 1, right);
    merge(arr, left, mid, right);
}

private void merge(int[] arr, int left, int mid, int right) {
    int[] temp = new int[right - left + 1];
    int i = left, j = mid + 1, k = 0;
    while (i <= mid && j <= right) {
        temp[k++] = (arr[i] <= arr[j]) ? arr[i++] : arr[j++];
    }
    while (i <= mid) temp[k++] = arr[i++];
    while (j <= right) temp[k++] = arr[j++];
    System.arraycopy(temp, 0, arr, left, temp.length);
}
```

## Why it's "stable" and when that matters
Merge sort preserves the relative order of equal elements (because `arr[i] <= arr[j]` always prefers the left half on ties) — important when sorting objects by one field while needing to preserve existing order on a secondary field.

# Coding: Implement quicksort
@ coding | Intermediate | An in-place, average-O(n log n) sort using the Lomuto partition scheme, with its worst-case behavior explained. | Coding Practice

## Solution — average O(n log n), worst case O(n²)

```java
public void quickSort(int[] arr, int low, int high) {
    if (low < high) {
        int pivotIndex = partition(arr, low, high);
        quickSort(arr, low, pivotIndex - 1);
        quickSort(arr, pivotIndex + 1, high);
    }
}

private int partition(int[] arr, int low, int high) {
    int pivot = arr[high];       // Lomuto scheme: pivot is the last element
    int i = low - 1;
    for (int j = low; j < high; j++) {
        if (arr[j] < pivot) {
            i++;
            int tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
        }
    }
    int tmp = arr[i + 1]; arr[i + 1] = arr[high]; arr[high] = tmp;
    return i + 1;
}
```

## Why worst case is O(n²)
If the pivot is always the smallest or largest element (e.g. an already-sorted array with this naive pivot choice), each partition only shrinks the problem by one element — **randomizing the pivot** or using median-of-three selection avoids this in practice.

# Coding: Find the missing number in 1..n
@ coding | Beginner | Finding a single missing number from a sequence using the arithmetic sum formula versus XOR, both O(n) time and O(1) space. | Coding Practice

## Problem
An array contains `n` distinct numbers from `0` to `n`, with exactly one missing. Find it.

## Sum formula approach — O(n) time, O(1) space

```java
public int missingNumber(int[] nums) {
    int n = nums.length;
    int expectedSum = n * (n + 1) / 2;   // sum of 0..n
    int actualSum = 0;
    for (int num : nums) actualSum += num;
    return expectedSum - actualSum;
}
```

## XOR approach — avoids any overflow risk on the sum

```java
public int missingNumberXor(int[] nums) {
    int result = nums.length;
    for (int i = 0; i < nums.length; i++) {
        result ^= i ^ nums[i];   // XOR cancels out all matched pairs, leaving the missing value
    }
    return result;
}
```

## Why mention the XOR version
For very large `n`, the arithmetic sum `n*(n+1)/2` can overflow a 32-bit `int` — XOR has no such overflow concern, which is a thoughtful detail to raise even though the sum approach is simpler to explain.

# Coding: Check if a binary tree is height-balanced
@ coding | Intermediate | Determining if a binary tree is height-balanced in a single bottom-up pass, instead of the naive O(n²) top-down approach. | Coding Practice

## Problem
A tree is balanced if, for every node, the height difference between its left and right subtrees is at most 1.

## Naive top-down — O(n²) in the worst case

```java
public boolean isBalancedNaive(TreeNode root) {
    if (root == null) return true;
    int leftHeight = height(root.left);
    int rightHeight = height(root.right);
    return Math.abs(leftHeight - rightHeight) <= 1
        && isBalancedNaive(root.left) && isBalancedNaive(root.right);
}
private int height(TreeNode node) {
    if (node == null) return 0;
    return 1 + Math.max(height(node.left), height(node.right));
}
```

## Optimized bottom-up — O(n), the better answer

```java
public boolean isBalanced(TreeNode root) {
    return checkHeight(root) != -1;
}
private int checkHeight(TreeNode node) {
    if (node == null) return 0;
    int left = checkHeight(node.left);
    if (left == -1) return -1;              // already found unbalanced below; short-circuit
    int right = checkHeight(node.right);
    if (right == -1) return -1;
    if (Math.abs(left - right) > 1) return -1;   // -1 is a sentinel for "unbalanced"
    return 1 + Math.max(left, right);
}
```

## Why it's O(n) instead of O(n²)
The naive version recomputes `height()` from scratch at every node, re-walking subtrees repeatedly; the optimized version computes height **and** checks balance in the same recursive pass, each node visited exactly once.

# Coding: Level-order (BFS) traversal of a binary tree
@ coding | Beginner | Traversing a binary tree level by level using a queue, returning each level as its own list. | Coding Practice

## Problem
Given a binary tree, return its node values grouped by level, top to bottom.

## Solution — O(n) time, O(n) space

```java
public List<List<Integer>> levelOrder(TreeNode root) {
    List<List<Integer>> result = new ArrayList<>();
    if (root == null) return result;
    Queue<TreeNode> queue = new LinkedList<>();
    queue.offer(root);
    while (!queue.isEmpty()) {
        int levelSize = queue.size();         // snapshot: exactly this many nodes are in this level
        List<Integer> currentLevel = new ArrayList<>();
        for (int i = 0; i < levelSize; i++) {
            TreeNode node = queue.poll();
            currentLevel.add(node.val);
            if (node.left != null) queue.offer(node.left);
            if (node.right != null) queue.offer(node.right);
        }
        result.add(currentLevel);
    }
    return result;
}
```

## Why snapshot `levelSize` before the inner loop
Children get added to the **same** queue during the inner loop — without capturing the level's size up front, the loop condition would also start consuming the next level's nodes, mixing levels together.

# Coding: Lowest common ancestor in a binary search tree
@ coding | Intermediate | Exploiting BST ordering to find the lowest common ancestor in O(h) time, without the general-tree recursive approach. | Coding Practice

## Problem
Given a BST and two node values, find their lowest common ancestor (LCA).

## Solution — O(h) time where h is tree height, O(1) space (iterative)

```java
public TreeNode lowestCommonAncestor(TreeNode root, int p, int q) {
    TreeNode current = root;
    while (current != null) {
        if (p < current.val && q < current.val) {
            current = current.left;      // both targets are smaller -> LCA is in the left subtree
        } else if (p > current.val && q > current.val) {
            current = current.right;     // both are larger -> LCA is in the right subtree
        } else {
            return current;              // split point: this IS the LCA
        }
    }
    return null;
}
```

## Why this is simpler than the general binary-tree LCA
A plain binary tree's LCA algorithm needs to recursively search both subtrees because there's no ordering information — a BST's sorted property lets you decide which single direction to go at each step, turning an O(n) tree-wide search into an O(h) path walk.

# Coding: Valid parentheses checker
@ coding | Beginner | Using a stack to validate that brackets are correctly matched and nested — a direct, idiomatic use case for the stack data structure. | Coding Practice

## Problem
Given a string containing `(){}[]`, determine if the brackets are validly matched and nested.

## Solution — O(n) time, O(n) space

```java
public boolean isValid(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    Map<Character, Character> pairs = Map.of(')', '(', ']', '[', '}', '{');
    for (char c : s.toCharArray()) {
        if (pairs.containsValue(c)) {
            stack.push(c);                     // opening bracket
        } else if (pairs.containsKey(c)) {
            if (stack.isEmpty() || stack.pop() != pairs.get(c)) return false;
        }
    }
    return stack.isEmpty();   // nothing should be left unmatched
}
```

## Why a stack is exactly the right structure
Brackets must close in the **reverse** order they opened (LIFO) — the most recently opened bracket must be the next one closed, which is precisely what a stack's push/pop order enforces.

# Coding: Merge overlapping intervals
@ coding | Intermediate | Sorting intervals by start time, then merging any that overlap in a single linear pass over the sorted list. | Coding Practice

## Problem
Given a list of intervals, merge all overlapping ones.

## Solution — O(n log n) time (dominated by the sort), O(n) space

```java
public int[][] merge(int[][] intervals) {
    if (intervals.length <= 1) return intervals;
    Arrays.sort(intervals, (a, b) -> a[0] - b[0]);   // sort by start time
    List<int[]> merged = new ArrayList<>();
    int[] current = intervals[0];
    merged.add(current);
    for (int i = 1; i < intervals.length; i++) {
        int[] next = intervals[i];
        if (next[0] <= current[1]) {            // overlaps with the current merged interval
            current[1] = Math.max(current[1], next[1]);
        } else {
            current = next;                      // no overlap -> start a new merged interval
            merged.add(current);
        }
    }
    return merged.toArray(new int[0][]);
}
```

## Why sorting first is essential
Once sorted by start time, an interval can only possibly overlap with the **immediately preceding** merged interval — without sorting, you'd need to compare every pair, making the problem O(n²).

# Coding: Longest substring without repeating characters
@ coding | Advanced | A sliding-window solution with a character index map, shrinking the window from the left only as far as needed. | Coding Practice

## Problem
Given a string, find the length of the longest substring without repeating characters.

## Sliding window solution — O(n) time, O(min(n, charset)) space

```java
public int lengthOfLongestSubstring(String s) {
    Map<Character, Integer> lastSeenIndex = new HashMap<>();
    int maxLength = 0;
    int windowStart = 0;
    for (int windowEnd = 0; windowEnd < s.length(); windowEnd++) {
        char c = s.charAt(windowEnd);
        if (lastSeenIndex.containsKey(c) && lastSeenIndex.get(c) >= windowStart) {
            windowStart = lastSeenIndex.get(c) + 1;   // jump window start PAST the earlier duplicate
        }
        lastSeenIndex.put(c, windowEnd);
        maxLength = Math.max(maxLength, windowEnd - windowStart + 1);
    }
    return maxLength;
}
```

## Why the window jumps instead of shrinking one step at a time
A naive sliding window would shrink from the left one character at a time until the duplicate is gone (O(n) per step, O(n²) total) — jumping `windowStart` directly to just past the duplicate's last position does the same job in a single O(1) step, keeping the whole algorithm O(n).

# Coding: Producer-consumer using wait/notify
@ coding | Advanced | The classic concurrency problem solved with a bounded buffer and Java's intrinsic lock wait/notify mechanism. | Coding Practice

## Problem
Implement a bounded buffer where producer threads add items and consumer threads remove them, blocking when the buffer is full or empty respectively.

## Solution

```java
class BoundedBuffer<T> {
    private final Queue<T> queue = new LinkedList<>();
    private final int capacity;

    public BoundedBuffer(int capacity) { this.capacity = capacity; }

    public synchronized void produce(T item) throws InterruptedException {
        while (queue.size() == capacity) {
            wait();                 // releases the lock, blocks until notified
        }
        queue.add(item);
        notifyAll();                // wake up any waiting consumers
    }

    public synchronized T consume() throws InterruptedException {
        while (queue.isEmpty()) {
            wait();
        }
        T item = queue.poll();
        notifyAll();                // wake up any waiting producers
        return item;
    }
}
```

## Why `while`, not `if`, around `wait()`
A thread can wake from `wait()` due to a **spurious wakeup**, or because another thread of the same kind (another consumer) got there first and emptied the queue again — re-checking the condition in a loop after waking guards against acting on a now-stale assumption.

## Modern alternative
In real production code, prefer `java.util.concurrent.BlockingQueue` (e.g. `ArrayBlockingQueue`), which implements exactly this pattern correctly and efficiently — this exercise exists to prove you understand what it's doing underneath.
