# What is normalization? 1NF through BCNF?
@ theory | Beginner | Progressively removing redundancy from a relational schema through the normal forms, with a before/after example. | Fundamentals

## Why normalize

**Normalization** organizes columns and tables to minimize **redundancy** and avoid **update anomalies** — where the same fact is stored in multiple places and can go out of sync.

## The normal forms

| Form | Rule | Fixes |
|---|---|---|
| **1NF** | Every column holds a single, atomic value; no repeating groups | Multi-valued columns like `phones: "111,222"` |
| **2NF** | 1NF + every non-key column depends on the **whole** primary key, not part of it | Partial dependency in composite keys |
| **3NF** | 2NF + no non-key column depends on another non-key column (no transitive dependency) | `city` depending on `zip_code` which depends on the key |
| **BCNF** | Every determinant is a candidate key (a stricter version of 3NF) | Rare edge cases 3NF misses with overlapping candidate keys |

## Example

```sql
-- Un-normalized: city/state are repeated for every order by the same zip
CREATE TABLE orders_bad (order_id INT, zip_code VARCHAR(10), city VARCHAR(50), state VARCHAR(2), amount DECIMAL);

-- 3NF: zip -> city/state moved to its own table
CREATE TABLE zip_codes (zip_code VARCHAR(10) PRIMARY KEY, city VARCHAR(50), state VARCHAR(2));
CREATE TABLE orders (order_id INT PRIMARY KEY, zip_code VARCHAR(10) REFERENCES zip_codes(zip_code), amount DECIMAL);
```

Updating a zip code's city now happens in **one row**, not every order that used it.

# Denormalization — when and why?
@ theory | Intermediate | Deliberately reintroducing redundancy to cut expensive joins, with the read-vs-write trade-off and a practical example. | Fundamentals

## The trade-off

Normalization optimizes for **write consistency** at the cost of needing joins to reassemble data. **Denormalization** goes the other way: duplicate data to avoid joins, optimizing **read performance** at the cost of needing to keep copies in sync.

## Example

```sql
-- Normalized: needs a join every time you display an order
SELECT o.id, o.total, u.name FROM orders o JOIN users u ON o.user_id = u.id;

-- Denormalized: user name copied onto the order at creation time
CREATE TABLE orders (id INT, user_id INT, user_name_snapshot VARCHAR(100), total DECIMAL);
SELECT id, total, user_name_snapshot FROM orders;   -- no join needed
```

## When it makes sense

- **Read-heavy** systems where the same join runs on nearly every request (a reporting dashboard, a product listing page).
- **Historical snapshots**: an order should show the customer's name *as it was* at purchase time, not reflect a later name change.
- Denormalized read models in **CQRS**, or materialized views/caches rebuilt from the normalized source of truth.

## The cost

Every denormalized copy is a place that can go **stale** if the source changes and the copy isn't updated — mitigate with triggers, application-level sync, or treating the denormalized copy as an intentional point-in-time snapshot (as above) rather than "live" data.

# Primary key vs unique key vs foreign key?
@ theory | Beginner | The three fundamental key constraints: identity, uniqueness and referential integrity, with their defining differences. | Fundamentals

## Comparison

| | Primary Key | Unique Key | Foreign Key |
|---|---|---|---|
| Purpose | Uniquely **identifies** each row | Enforces **uniqueness** on a column, not necessarily the row's identity | Enforces **referential integrity** to another table |
| NULLs allowed | **No** | Yes (usually one NULL allowed per column, varies by DB) | Yes (if the column is nullable) |
| How many per table | **One** (can be composite) | Many | Many |
| Creates a clustered index by default (SQL Server/MySQL InnoDB) | Often yes | No | No |

```sql
CREATE TABLE users (
  id INT PRIMARY KEY,                       -- identifies the row
  email VARCHAR(255) UNIQUE NOT NULL,       -- must be unique, but isn't "the" identity
  manager_id INT REFERENCES users(id)       -- foreign key: must exist in users.id (or be NULL)
);
```

## Why the distinction matters

A table can have exactly one primary key but several unique constraints (email, username) — all enforce "no duplicates" but only the primary key is the canonical identity other tables reference via foreign keys.

# Clustered vs non-clustered index?
@ theory | Intermediate | How the table's physical row order relates to the index, with a diagram of lookup cost for each. | Fundamentals

## Clustered index

The table's **rows themselves are physically stored** in the order of the clustered index's key — there can be only **one** per table, since data can only be physically sorted one way.

```text
Clustered index on `id`:
Disk: [id=1, row data] [id=2, row data] [id=3, row data] ...   -- rows ARE the index leaves
```

## Non-clustered index

A **separate structure** that stores the indexed column(s) plus a pointer (or the clustered key) back to the actual row — the table data itself isn't reordered.

```text
Non-clustered index on `email`:
Index: [email='a@x.com' -> row pointer] [email='b@x.com' -> row pointer] ...
Table data stays in its original (clustered) order elsewhere
```

## Lookup cost difference

| | Clustered | Non-clustered |
|---|---|---|
| Lookup by indexed column | Direct — the data is right there | Find in index, then **follow the pointer** to the actual row (an extra "bookmark lookup") |
| Range scans on the key | Very fast — physically sequential | Slower unless it's a **covering index** |

```sql
CREATE INDEX idx_email ON users(email);           -- non-clustered (default in most DBs)
-- primary key often auto-creates a clustered index in MySQL InnoDB / SQL Server
```

## Guidance

Choose the clustered key to match your **most common range/sequential access pattern** (often the primary key) — it can only be set once per table, so choose thoughtfully (e.g. an auto-increment id for insert-heavy write patterns, since random clustered keys cause page splits).

# How does a B-tree index work?
@ theory | Advanced | The balanced tree structure behind most database indexes, why it gives O(log n) lookups, and why it suits range queries. | Fundamentals

## Structure

A **B-tree** (specifically B+Tree in most databases) is a **balanced, sorted tree** where each node can have many children (not just 2, unlike a binary tree), keeping the tree **shallow** even for millions of rows.

```text
                [50]
         /              \
     [20, 35]          [70, 90]
    /   |   \          /   |   \
 [10] [25] [40]      [60] [80] [95]   <- leaf nodes, linked left-to-right
```

## Why it's fast: O(log n) lookups

Each level of the tree eliminates a large fraction of rows from consideration. With a high **fan-out** (hundreds of keys per node, since nodes are sized to match disk pages), even billions of rows need only **3-4 levels** to reach any value — a handful of disk reads instead of scanning the whole table.

```sql
SELECT * FROM users WHERE id = 12345;   -- with a B-tree index on id: a few page reads, not a full scan
```

## Why B+Trees suit range queries

Leaf nodes are **linked together** in sorted order, so a range query (`WHERE id BETWEEN 100 AND 200`) finds the start point via the tree, then simply walks the linked leaves — no need to re-traverse the tree for each row.

## Why not a hash index for everything

A **hash index** gives O(1) exact-match lookups but **can't support range queries** (`>`, `<`, `BETWEEN`) or sorting, since a hash destroys ordering — B-trees are the default for general-purpose indexes precisely because they support both equality and range queries well.

# Composite indexes and column order?
@ coding | Intermediate | Why the order of columns in a multi-column index determines which queries it can serve, with the "leftmost prefix" rule explained. | Fundamentals

## The leftmost prefix rule

A composite index on `(a, b, c)` can efficiently serve queries filtering on `a`, on `(a, b)`, or on `(a, b, c)` — but **not** on `b` alone or `c` alone, because the index is physically sorted by `a` first, then `b` within each `a`, then `c` within each `b`.

```sql
CREATE INDEX idx_user_status_date ON orders (user_id, status, created_at);

-- Uses the index efficiently (leftmost prefixes):
SELECT * FROM orders WHERE user_id = 42;
SELECT * FROM orders WHERE user_id = 42 AND status = 'SHIPPED';
SELECT * FROM orders WHERE user_id = 42 AND status = 'SHIPPED' AND created_at > '2026-01-01';

-- Does NOT use this index efficiently (skips the leftmost column):
SELECT * FROM orders WHERE status = 'SHIPPED';
SELECT * FROM orders WHERE created_at > '2026-01-01';
```

## Choosing column order

General guidance: put the column used for **equality** filters first, and columns used for **range** filters last — a range filter on a middle column "breaks" the sort order for columns after it.

```sql
-- GOOD: equality columns first, range column last
CREATE INDEX idx ON orders (user_id, status, created_at);
WHERE user_id = 42 AND status = 'SHIPPED' AND created_at > '2026-01-01'   -- created_at range fully usable

-- WORSE if ordered as (user_id, created_at, status): the range on created_at prevents using status efficiently
```

## Covering indexes

If an index includes **every column** a query needs (in the `SELECT`, `WHERE`, and `ORDER BY`), the database can answer the query **entirely from the index**, without touching the table at all — a significant speedup for read-heavy queries.

# When does an index NOT help (or even hurt)?
@ theory | Advanced | Cases where an index is ignored by the optimizer or actively slows things down: low selectivity, functions on columns, and write overhead. | Fundamentals

## Low selectivity

```sql
CREATE INDEX idx_status ON orders(status);   -- status has only 3 distinct values across millions of rows
SELECT * FROM orders WHERE status = 'PENDING';   -- optimizer may ignore the index and scan the table instead
```
If a value matches a large fraction of rows, a full table scan can be **cheaper** than many random index lookups followed by row fetches — the optimizer decides based on estimated selectivity/cardinality.

## Functions/expressions on the indexed column

```sql
CREATE INDEX idx_email ON users(email);
SELECT * FROM users WHERE LOWER(email) = 'a@x.com';   -- index on email is NOT used: the column is wrapped in a function
```
Fix with a **functional/expression index**: `CREATE INDEX idx_email_lower ON users(LOWER(email));`

## Leading wildcard LIKE

```sql
SELECT * FROM users WHERE name LIKE '%smith';   -- can't use a B-tree index: no known prefix to start from
SELECT * FROM users WHERE name LIKE 'smith%';   -- CAN use the index: known prefix
```

## Write overhead

Every index **slows down inserts/updates/deletes**, since each index must also be maintained on every write. A table with ten rarely-queried indexes pays that cost on every single write — index what's actually queried, not everything that might be.

## Small tables

For a table with a handful of rows, a full scan is often **faster** than the overhead of using an index at all — the optimizer usually figures this out, but it explains why a query "not using an index" on a tiny table isn't a bug.

# EXPLAIN / query execution plan — how to read it?
@ coding | Advanced | Using EXPLAIN to see how the database will execute a query, the key fields to check, and what a bad plan looks like. | Fundamentals

## Why

`EXPLAIN` shows the **execution plan** the query optimizer chose — without it, you're guessing whether a query uses an index or scans the whole table.

## PostgreSQL example

```sql
EXPLAIN ANALYZE
SELECT * FROM orders WHERE user_id = 42 AND status = 'SHIPPED';
```
```text
Index Scan using idx_user_status on orders  (cost=0.43..8.45 rows=3 width=120) (actual time=0.02..0.03 rows=2 loops=1)
  Index Cond: ((user_id = 42) AND (status = 'SHIPPED'::text))
Planning Time: 0.15 ms
Execution Time: 0.04 ms
```

## What to check

| Field | What it tells you |
|---|---|
| **Seq Scan** vs **Index Scan** | Whether it's scanning the whole table or using an index — a Seq Scan on a large table for a selective query is usually a problem |
| **rows** (estimated) vs **actual rows** | A big mismatch means the optimizer's statistics are stale (`ANALYZE` the table) |
| **cost** | Relative estimated cost (startup..total), useful for comparing alternative query shapes |
| **Nested Loop / Hash Join / Merge Join** | The join algorithm chosen — a Nested Loop on two large unindexed tables is often slow |

## MySQL equivalent

```sql
EXPLAIN SELECT * FROM orders WHERE user_id = 42;
-- look at `type` (const/eq_ref/ref/range/ALL — ALL means full table scan), `key`, and `rows`
```

## Practical workflow

Run `EXPLAIN ANALYZE` on a slow query, look for `Seq Scan`/`type: ALL` on large tables, add an index on the filtered/joined columns, re-run, and confirm the plan switched to an index scan with a much lower actual execution time.

# JOIN types: INNER, LEFT, RIGHT, FULL, CROSS?
@ coding | Beginner | What rows each join returns, with a small two-table example and output for every join type. | Fundamentals

## Sample data

```sql
-- users: (1, 'Asha'), (2, 'Ben')
-- orders: (101, user_id=1, 'Book'), (102, user_id=3, 'Pen')   -- note: user_id 3 doesn't exist, user 2 has no order
```

## INNER JOIN — only matching rows on both sides

```sql
SELECT u.name, o.item FROM users u INNER JOIN orders o ON u.id = o.user_id;
-- Asha | Book        (Ben and the orphan order are excluded)
```

## LEFT JOIN — all rows from the left, matched or not

```sql
SELECT u.name, o.item FROM users u LEFT JOIN orders o ON u.id = o.user_id;
-- Asha | Book
-- Ben  | NULL        (kept, with NULLs for unmatched order columns)
```

## RIGHT JOIN — all rows from the right, matched or not (mirror of LEFT)

```sql
SELECT u.name, o.item FROM users u RIGHT JOIN orders o ON u.id = o.user_id;
-- Asha | Book
-- NULL | Pen         (the orphan order kept, with NULL for the user)
```

## FULL OUTER JOIN — everything from both sides

```sql
SELECT u.name, o.item FROM users u FULL OUTER JOIN orders o ON u.id = o.user_id;
-- Asha | Book
-- Ben  | NULL
-- NULL | Pen
```

## CROSS JOIN — every combination (Cartesian product)

```sql
SELECT u.name, o.item FROM users u CROSS JOIN orders o;   -- 2 users x 2 orders = 4 rows, no ON clause
```

MySQL doesn't support `FULL OUTER JOIN` directly — it's emulated with `LEFT JOIN UNION RIGHT JOIN`.

# Subquery vs JOIN — performance?
@ theory | Advanced | When a subquery and an equivalent JOIN perform the same, and the cases (correlated subqueries, EXISTS) where one clearly wins. | Fundamentals

## Often equivalent

Modern query optimizers (PostgreSQL, MySQL 8+) frequently **rewrite** a subquery into an equivalent join internally, so for simple cases performance is often identical — don't assume one is always faster without checking `EXPLAIN`.

```sql
-- subquery
SELECT * FROM orders WHERE user_id IN (SELECT id FROM users WHERE country = 'IN');

-- equivalent join
SELECT o.* FROM orders o JOIN users u ON o.user_id = u.id WHERE u.country = 'IN';
```

## Where it genuinely matters: correlated subqueries

```sql
-- Correlated: re-evaluated once PER ROW of the outer query -- can be slow
SELECT * FROM orders o WHERE o.amount > (SELECT AVG(amount) FROM orders o2 WHERE o2.user_id = o.user_id);
```
A naive correlated subquery can run once per outer row; a good optimizer rewrites it to a window function or a join internally, but not all do this equally well — check the plan.

## EXISTS vs IN vs JOIN for existence checks

```sql
-- EXISTS: stops at the first match, often fastest for "does at least one exist"
SELECT * FROM users u WHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);

-- IN: builds/compares against the full subquery result set
SELECT * FROM users u WHERE u.id IN (SELECT user_id FROM orders);
```
`EXISTS` is generally preferred for "at least one related row" checks since it can short-circuit, while `IN` with a large subquery result (especially with NULLs involved) has historically had edge cases and performance quirks in some databases.

## Guidance

Don't guess — always verify with `EXPLAIN ANALYZE`. As a rule of thumb, prefer **JOINs** for combining columns from multiple tables, **EXISTS** for existence checks, and reserve subqueries in `SELECT`/`WHERE` for cases a join can't easily express (e.g. an aggregate compared per row without needing to return the joined columns).

# Correlated vs non-correlated subqueries?
@ theory | Intermediate | Whether the inner query references the outer query's current row, with the resulting difference in execution and a rewrite to a join. | Fundamentals

## Non-correlated subquery

The inner query is **independent** — it can run once, entirely on its own, with no reference to the outer query.

```sql
SELECT * FROM orders
WHERE amount > (SELECT AVG(amount) FROM orders);   -- computed ONCE, used for every outer row
```

## Correlated subquery

The inner query **references a column from the outer query**, so conceptually it must be re-evaluated for **each row** the outer query considers.

```sql
SELECT * FROM orders o
WHERE amount > (SELECT AVG(amount) FROM orders o2 WHERE o2.user_id = o.user_id);   -- per-user average, re-evaluated per row
```

## Performance implication

A correlated subquery that's naively re-run per outer row is **O(n × m)** in the worst case — slow on large tables. Good optimizers often rewrite common correlated patterns into a join or window function internally, but it's worth checking `EXPLAIN` rather than assuming.

## A window function often replaces a correlated subquery cleanly

```sql
SELECT * FROM (
  SELECT *, AVG(amount) OVER (PARTITION BY user_id) AS user_avg
  FROM orders
) t
WHERE amount > user_avg;
```
This computes each user's average **once**, in a single pass, rather than conceptually once per row — usually noticeably faster than the correlated subquery on large datasets.

# GROUP BY vs HAVING vs WHERE?
@ coding | Beginner | The order of operations in a query and why HAVING exists separately from WHERE for filtering on aggregated values. | Fundamentals

## Logical order of execution

```text
FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY -> LIMIT
```

`WHERE` filters **rows before grouping**; `HAVING` filters **groups after aggregation** — this is why you can't use an aggregate function in `WHERE`.

## Example

```sql
SELECT user_id, COUNT(*) AS order_count, SUM(amount) AS total
FROM orders
WHERE status = 'COMPLETED'          -- filters rows BEFORE grouping: only completed orders count
GROUP BY user_id
HAVING COUNT(*) > 5                  -- filters GROUPS after aggregation: only users with more than 5 orders
ORDER BY total DESC;
```

## Why this fails

```sql
SELECT user_id, COUNT(*) FROM orders WHERE COUNT(*) > 5 GROUP BY user_id;
-- ERROR: aggregate functions are not allowed in WHERE
```
At the point `WHERE` runs, grouping hasn't happened yet — there's no `COUNT(*)` to reference. `HAVING` exists specifically because it runs **after** `GROUP BY`, when aggregates are available.

## Performance tip

Always push filters that don't need aggregation into `WHERE` rather than `HAVING` — filtering rows **before** grouping means less data to aggregate in the first place, which is strictly cheaper.

# Window functions — ROW_NUMBER, RANK, LAG/LEAD?
@ coding | Advanced | Computing a value across a set of related rows without collapsing them into groups, with ranking and row-comparison examples. | Fundamentals

## What makes them different from GROUP BY

`GROUP BY` **collapses** rows into one row per group. Window functions compute a value **across a set of related rows** (the "window") while **keeping every row** in the output.

```sql
SELECT user_id, order_date, amount,
       ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY order_date) AS order_sequence,
       RANK()       OVER (PARTITION BY user_id ORDER BY amount DESC) AS amount_rank
FROM orders;
```

## ROW_NUMBER vs RANK vs DENSE_RANK

```sql
-- amounts: 100, 100, 90  (same user, DESC order)
ROW_NUMBER() -- 1, 2, 3   (always unique, arbitrary tiebreak for ties)
RANK()       -- 1, 1, 3   (ties share a rank; next rank SKIPS, like Olympic medals)
DENSE_RANK() -- 1, 1, 2   (ties share a rank; next rank does NOT skip)
```

## LAG/LEAD — compare to a previous/next row

```sql
SELECT order_date, amount,
       LAG(amount) OVER (ORDER BY order_date) AS previous_amount,
       amount - LAG(amount) OVER (ORDER BY order_date) AS change
FROM orders
WHERE user_id = 42;
```
This computes "change since the previous order" **without** a self-join — a common pre-window-function approach that was much more awkward.

## A common use: top-N per group

```sql
SELECT * FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY price DESC) AS rn
  FROM products
) t
WHERE rn <= 3;   -- top 3 most expensive products per category
```

# ACID properties explained?
@ theory | Beginner | Atomicity, Consistency, Isolation, Durability — what each guarantees, with a bank transfer example for each letter. | Fundamentals

## The four properties

| Letter | Guarantee | Bank transfer example |
|---|---|---|
| **Atomicity** | A transaction is all-or-nothing | Debit $100 and credit $100 both happen, or **neither** does — never a half-done transfer |
| **Consistency** | A transaction takes the database from one valid state to another, respecting constraints | A `CHECK (balance >= 0)` constraint is never violated, even mid-transaction |
| **Isolation** | Concurrent transactions don't interfere with each other's intermediate state | Another transaction reading the balance never sees it after the debit but before the credit |
| **Durability** | Once committed, a transaction's changes survive a crash | After `COMMIT` returns, a power failure the next instant doesn't lose the transfer |

## In SQL

```sql
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;   -- atomic: both updates succeed together, or a ROLLBACK undoes both
```

## Why it matters

ACID is what lets you reason about a transaction as a single, safe unit of work even with many concurrent users and the possibility of crashes — it's the foundational guarantee relational databases provide, and the reason distributed systems that give it up (eventual consistency) need extra patterns (sagas, idempotency) to compensate.

# Transaction isolation levels and read phenomena?
@ theory | Advanced | Dirty reads, non-repeatable reads and phantom reads, and the four standard isolation levels that progressively prevent them. | Fundamentals

## The three read phenomena

| Phenomenon | What happens |
|---|---|
| **Dirty read** | Reading another transaction's **uncommitted** changes, which might later be rolled back |
| **Non-repeatable read** | Re-reading the **same row** within one transaction gives a **different value**, because another transaction committed an update in between |
| **Phantom read** | Re-running the **same query** within one transaction returns a **different set of rows**, because another transaction inserted/deleted matching rows in between |

## The four standard isolation levels

| Level | Prevents dirty read | Prevents non-repeatable read | Prevents phantom read |
|---|---|---|---|
| **READ UNCOMMITTED** | No | No | No |
| **READ COMMITTED** (common default) | Yes | No | No |
| **REPEATABLE READ** | Yes | Yes | No (MySQL InnoDB actually also prevents phantoms here, via gap locks) |
| **SERIALIZABLE** | Yes | Yes | Yes |

```sql
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
BEGIN;
SELECT balance FROM accounts WHERE id = 1;   -- re-reading this later in the same transaction gives the SAME value
```

## The trade-off

Stronger isolation (toward `SERIALIZABLE`) prevents more anomalies but **reduces concurrency** — transactions block each other more, or face more retries from serialization conflicts. Most applications default to `READ COMMITTED` and reach for stronger isolation (or explicit locking) only for the specific operations that genuinely need it.

# Optimistic vs pessimistic locking?
@ coding | Intermediate | Locking rows upfront versus checking for conflicts at commit time, with a version-column implementation and when each fits. | Fundamentals

## Pessimistic locking — lock first, assume conflict

```sql
BEGIN;
SELECT * FROM accounts WHERE id = 1 FOR UPDATE;   -- locks the row; other transactions wait
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
COMMIT;                                            -- lock released
```
Assumes conflicts are **likely**, so it locks the row for the duration of the transaction, blocking other writers (and sometimes readers) until it commits or rolls back.

## Optimistic locking — assume no conflict, check at the end

```sql
UPDATE accounts SET balance = balance - 100, version = version + 1
WHERE id = 1 AND version = 5;      -- fails (0 rows updated) if someone else already changed it
```
```java
@Version
private int version;     // JPA: automatically adds this WHERE clause and throws OptimisticLockException on conflict
```
Assumes conflicts are **rare** — reads the current version, does the work, and at write time checks the version hasn't changed. If it has, the update affects 0 rows and the application retries or surfaces a conflict.

## Comparison

| | Pessimistic | Optimistic |
|---|---|---|
| Best for | High contention, short transactions | Low contention, longer "think time" between read and write |
| Concurrency | Lower (blocking) | Higher (no blocking, but possible retries) |
| Failure mode | Waits (or deadlocks) | Fails fast, caller retries |
| Typical use | Bank balance updates, inventory decrements | Editing a document, updating a profile |

Choose pessimistic when losing the race is expensive and contention is high; optimistic when conflicts are rare and you'd rather fail fast and retry than hold locks.

# Deadlocks in databases — detection and prevention?
@ theory | Advanced | How a database detects a lock cycle and resolves it automatically, and application-level strategies to avoid triggering one. | Fundamentals

## How it happens

```sql
-- Transaction A:
UPDATE accounts SET balance = balance - 10 WHERE id = 1;   -- locks row 1
UPDATE accounts SET balance = balance + 10 WHERE id = 2;   -- waits for row 2 (locked by B)

-- Transaction B (concurrently):
UPDATE accounts SET balance = balance - 10 WHERE id = 2;   -- locks row 2
UPDATE accounts SET balance = balance + 10 WHERE id = 1;   -- waits for row 1 (locked by A)
-- A waits for B, B waits for A: deadlock
```

## Detection and resolution

Most databases run a **deadlock detector** that periodically checks for a cycle in the "who's waiting for whom" graph. When found, it picks a **victim** transaction (often the one that's done the least work) and **rolls it back** with an error, letting the other proceed.

```java
try {
    transactionTemplate.execute(status -> { /* ... */ });
} catch (DeadlockLoserDataAccessException e) {
    retry();   // application must handle this and retry the whole transaction
}
```

## Prevention

| Strategy | How it helps |
|---|---|
| **Consistent lock ordering** | Always update rows in the same order (e.g. by id) across all transactions — breaks the circular-wait condition |
| **Keep transactions short** | Less time holding locks means less chance of overlapping with another transaction's locks |
| **Lower isolation when safe** | Fewer/weaker locks held |
| **Index the columns in WHERE clauses** | Avoids accidentally locking far more rows than intended via a full table scan under `FOR UPDATE` |

## Application responsibility

A deadlock is a **normal, expected** occurrence in a busy system, not a bug by itself — the application must catch the resulting error and **retry the transaction**, since one of the two transactions is guaranteed to be rolled back by design.

# MVCC (Multi-Version Concurrency Control)?
@ theory | Advanced | How PostgreSQL/MySQL InnoDB let readers and writers avoid blocking each other by keeping multiple row versions, instead of lock-based reads. | Fundamentals

## The problem MVCC solves

Lock-based concurrency (readers block writers, writers block readers) hurts throughput. **MVCC** lets **readers never block writers and writers never block readers** by keeping multiple **versions** of a row.

## How it works (simplified, PostgreSQL-style)

```text
Row (id=1) versions:
  v1: balance=100, created by txn 5, (not yet deleted)
  v2: balance=90,  created by txn 12, deleted by none (latest)

Transaction 20 (started before txn 12 committed) sees: v1 (balance=100) -- its own consistent snapshot
Transaction 21 (started after txn 12 committed) sees: v2 (balance=90)  -- the latest committed version
```

Each transaction sees a **consistent snapshot** of the data as of when it started (or, with `READ COMMITTED`, as of each statement) — writers create new row versions rather than overwriting in place, so concurrent readers are unaffected.

## Why it matters

- **`SELECT` never blocks on a concurrent `UPDATE`** (and vice versa) under MVCC — a huge concurrency win over purely lock-based systems.
- Old row versions must eventually be cleaned up: PostgreSQL's **VACUUM** process reclaims space from dead row versions; without regular vacuuming, table/index bloat grows over time.
- MySQL's InnoDB implements MVCC via an **undo log** (old versions reconstructed on demand) rather than PostgreSQL's approach of keeping old row versions directly in the table — different implementation, same conceptual guarantee.

## Practical implication

Long-running transactions can prevent old row versions from being cleaned up (PostgreSQL can't vacuum a row version that an old transaction might still need to see) — a long-lived transaction left open is a common, underappreciated cause of table bloat and degraded performance.

# SQL vs NoSQL — when to choose each?
@ theory | Intermediate | Schema flexibility, consistency model and scaling approach compared, with concrete scenarios favoring each. | NoSQL & Scaling

## Comparison

| | SQL (Relational) | NoSQL |
|---|---|---|
| Schema | Fixed, enforced upfront | Flexible/schemaless (mostly) |
| Consistency | Strong (ACID) by default | Often tunable, frequently eventual |
| Relationships | Joins, foreign keys | Usually denormalized; joins avoided or app-side |
| Scaling | Vertical (bigger machine), or complex sharding | Built for horizontal scaling from the start |
| Query flexibility | Rich, ad-hoc SQL queries | Often more limited, access-pattern-driven |
| Maturity/tooling | Very mature (decades), strong tooling | Varies by type/vendor |

## When SQL fits

- Data has clear, **stable relationships** (orders, customers, inventory) that benefit from joins and constraints.
- **Strong consistency** matters (financial transactions, inventory counts).
- Complex, **ad-hoc querying** is a requirement (reporting, analytics).

## When NoSQL fits

- **Massive horizontal scale** is the primary requirement (a social feed, IoT sensor data).
- Data is naturally **document-shaped** or **schema-flexible** (varying product attributes across categories).
- Access patterns are **known and limited** upfront (fetch by key), and you can design the data model around them.

## Practical reality

Most real systems use **both**: a relational database for the core transactional data, with NoSQL stores (Redis for caching, Elasticsearch for search, MongoDB for flexible catalogs) for specific use cases they handle better — "SQL vs NoSQL" is rarely an all-or-nothing choice for an entire system.

# Types of NoSQL databases?
@ theory | Intermediate | Document, key-value, column-family and graph databases, with the access pattern and example product for each. | NoSQL & Scaling

## The four main categories

| Type | Data model | Best for | Examples |
|---|---|---|---|
| **Document** | JSON-like documents, nested structure | Flexible, evolving schemas — content, catalogs, user profiles | MongoDB, Couchbase |
| **Key-value** | Simple key → opaque value | Caching, sessions, very high-throughput simple lookups | Redis, DynamoDB (also multi-model), Memcached |
| **Column-family (wide-column)** | Rows with flexible, sparse columns, grouped by column families | Very large-scale, write-heavy, time-series data | Cassandra, HBase, Bigtable |
| **Graph** | Nodes and relationships (edges) as first-class citizens | Highly connected data — social networks, fraud detection, recommendations | Neo4j, Amazon Neptune |

## Example: document vs graph for the same data

```javascript
// Document (MongoDB): good for "give me this user's full profile"
{ _id: 1, name: "Asha", friends: [2, 5, 9], interests: ["hiking", "jazz"] }

// Graph (Neo4j): good for "find friends-of-friends who share an interest"
(asha)-[:FRIENDS_WITH]->(ben)-[:FRIENDS_WITH]->(cara)
(asha)-[:LIKES]->(jazz)<-[:LIKES]-(cara)
```

## Choosing

Pick based on your **dominant access pattern**, not general popularity: deeply relational, traversal-heavy queries favor graph databases even though they're the least common category; simple, massive-scale key lookups favor key-value stores even though they're the "simplest".

# CAP theorem?
@ theory | Advanced | Consistency, Availability and Partition tolerance — why you can only fully guarantee two of three during a network partition, with real examples. | NoSQL & Scaling

## The theorem

In a **distributed** data store, during a **network partition** (some nodes can't communicate with others), you must choose between:

| Property | Meaning |
|---|---|
| **Consistency (C)** | Every read sees the most recent write (or an error) |
| **Availability (A)** | Every request gets a (non-error) response, even if it might not be the latest data |
| **Partition tolerance (P)** | The system continues operating despite network partitions |

**Partition tolerance is not optional** in any real distributed system (networks fail) — so the real-world choice is between **C and A** when a partition actually occurs.

## CP vs AP systems

```text
CP (choose Consistency over Availability during a partition):
  A node that can't confirm it has the latest data REFUSES to respond, rather than risk a stale answer.
  Examples: ZooKeeper, HBase, MongoDB (with majority write concern)

AP (choose Availability over Consistency during a partition):
  Every node answers with whatever data it has, possibly stale, rather than refuse.
  Examples: Cassandra (tunable), DynamoDB (eventually consistent reads), CouchDB
```

## Important nuance

CAP only describes behavior **during an actual partition** — most of the time (no partition), a well-designed system can offer both consistency and availability. CAP forces a choice specifically in that failure scenario, not as a permanent trade-off at all times.

## Practical takeaway

Choose CP for data where staleness is unacceptable (inventory counts, financial balances); choose AP for data where availability matters more and eventual consistency is tolerable (a social media like count, a shopping cart that can reconcile later).

# BASE vs ACID?
@ theory | Advanced | The alternative consistency model many NoSQL and distributed systems adopt instead of strict ACID transactions. | NoSQL & Scaling

## BASE

An alternative to ACID, common in distributed/NoSQL systems that prioritize availability and scale over strict consistency:

| Letter | Meaning |
|---|---|
| **B**asically **A**vailable | The system guarantees availability, even under failures/partitions |
| **S**oft state | The state may change over time, even without new input, as it propagates/converges |
| **E**ventual consistency | Given enough time with no new writes, all replicas will converge to the same value |

## Example: eventually consistent replication

```text
Write "balance=90" to Node A
Node A immediately returns success (available)
Node A asynchronously replicates to Node B, Node C
  -> for a brief window, reading from Node B might still return the old value
  -> eventually (milliseconds to seconds later), Node B/C converge to "balance=90"
```

## ACID vs BASE comparison

| | ACID | BASE |
|---|---|---|
| Consistency | Strong, immediate | Eventual |
| Availability during partition | May sacrifice it for consistency | Prioritized |
| Typical systems | Traditional RDBMS (PostgreSQL, MySQL) | Cassandra, DynamoDB, many NoSQL stores |
| Mental model | "The data is always correct" | "The data converges to correct, eventually" |

## When BASE is acceptable

Social media likes/view counts, product recommendation caches, DNS — cases where a few seconds of staleness cause no real harm, in exchange for always-available, low-latency responses at massive scale.

# Sharding strategies?
@ theory | Advanced | Range, hash and directory-based sharding, with the hot-spot and rebalancing trade-offs of each. | NoSQL & Scaling

## Why shard

When a single database instance can no longer handle the data volume or write throughput, **sharding** splits data **horizontally** across multiple independent database instances, each holding a subset of rows.

## Range-based sharding

```text
Shard 1: user_id 1-1,000,000
Shard 2: user_id 1,000,001-2,000,000
```
Simple and supports efficient range queries, but can create **hot spots** — if new users (sequential IDs) are heavily active, the newest shard gets disproportionate load.

## Hash-based sharding

```text
shard = hash(user_id) % number_of_shards
```
Distributes load evenly (no hot spots from sequential access), but **range queries become expensive** (scattered across all shards) and **adding a shard requires rehashing** most data (mitigated by consistent hashing).

## Directory-based sharding

```text
Lookup service: user_id -> which shard holds it (stored in a separate mapping table/service)
```
Most flexible — shards can be resized/rebalanced by just updating the directory — but the directory itself becomes a critical, potentially bottlenecked component that needs its own high availability.

## Key design challenges

- **Cross-shard queries/joins** are expensive or impossible without application-level logic.
- **Rebalancing** as data grows needs careful planning (consistent hashing minimizes data movement).
- **Choosing the shard key** well (one that evenly distributes load and aligns with your query patterns) is the single most important decision — a poor choice can't easily be fixed without a painful re-sharding migration.

# Database replication: master-slave vs master-master?
@ theory | Intermediate | Single-writer versus multi-writer replication topologies, with the conflict-resolution challenge multi-master introduces. | NoSQL & Scaling

## Master-slave (primary-replica)

```text
Master (accepts writes) --replicates--> Replica 1 (read-only)
                          --replicates--> Replica 2 (read-only)
```
All writes go to **one** master; replicas handle **read** traffic, offloading read load from the master and providing redundancy. Replication is typically **asynchronous** (some lag) or synchronous (slower writes, zero lag/loss).

```sql
-- application routes reads and writes differently
writeDataSource.execute("UPDATE ...")       -- always the master
readDataSource.query("SELECT ...")           -- a replica, load-balanced across several
```

## Master-master (multi-master)

```text
Master A <--replicates both ways--> Master B
```
Both nodes accept **writes**, each replicating to the other — higher write availability (either can accept writes if the other is down), but introduces the **conflict problem**: what happens if the same row is updated differently on both masters before replication catches up?

## Conflict resolution strategies (multi-master)

- **Last-write-wins** (by timestamp) — simple, but can silently discard a legitimate concurrent update.
- **Application-level merge logic** — more correct, more complex to build.
- **Avoid the conflict entirely** by partitioning writes (each master "owns" a distinct set of rows/regions).

## Guidance

Master-slave is simpler and sufficient for most **read-heavy** workloads. Master-master is reserved for specific needs (multi-region write availability) where its conflict-handling complexity is justified — many teams avoid it unless there's a clear requirement for it.

# Read replicas and replication lag?
@ theory | Intermediate | Scaling reads by adding replicas, and the staleness window this introduces — plus patterns for handling it correctly. | NoSQL & Scaling

## The setup

```text
Primary (writes) --async replication--> Read Replica 1
                 --async replication--> Read Replica 2
```
Read-heavy applications route `SELECT` queries to replicas, freeing the primary to focus on writes — a common, simple way to scale read throughput without sharding.

## Replication lag

Since replication is usually **asynchronous**, a replica can be **milliseconds to seconds behind** the primary. A write to the primary, immediately followed by a read from a replica, might not see that write yet.

```text
t=0:  Write "status=SHIPPED" to primary
t=10ms: Read from replica -> might still show "status=PENDING" (replication hasn't caught up)
t=50ms: Read from replica -> now shows "status=SHIPPED"
```

## Handling the staleness

| Pattern | How |
|---|---|
| **Read-your-writes** | Route a user's own immediate post-write reads to the **primary**, not a replica |
| **Monitor lag** | Alert if lag exceeds a threshold; some drivers can route away from a too-far-behind replica automatically |
| **Accept staleness where it's fine** | Dashboards, analytics, "other users' public data" often tolerate a few seconds of lag |
| **Synchronous replication for critical data** | Trade write latency for zero-lag replicas, only where justified |

## Common mistake

Routing a "confirm your order was placed" read immediately after the write to a lagging replica, showing the user their own order as "not found" — a classic read-your-writes bug caused by replication lag, easily avoided by reading that specific data from the primary right after writing it.

# Connection pooling — why and how (HikariCP)?
@ coding | Intermediate | Reusing a fixed set of database connections instead of opening a new one per request, and tuning pool size correctly. | NoSQL & Scaling

## Why pool connections

Opening a new database connection is **expensive** (TCP handshake, authentication, session setup) — doing it on every request would add significant latency and could exhaust the database's max-connections limit under load. A **connection pool** keeps a set of open, reusable connections.

```java
HikariConfig config = new HikariConfig();
config.setJdbcUrl("jdbc:postgresql://db:5432/orders");
config.setMaximumPoolSize(10);
config.setMinimumIdle(5);
config.setConnectionTimeout(3000);     // max wait for a free connection before throwing
config.setIdleTimeout(600000);
config.setMaxLifetime(1800000);        // recycle connections periodically

HikariDataSource dataSource = new HikariDataSource(config);
```

## Spring Boot (HikariCP is the default since Spring Boot 2)

```properties
spring.datasource.hikari.maximum-pool-size=10
spring.datasource.hikari.minimum-idle=5
spring.datasource.hikari.connection-timeout=3000
```

## Sizing the pool correctly

A common mistake is setting the pool size **too high**, assuming more is always faster — in reality, a database has limited CPU/memory, and too many concurrent connections can **reduce** throughput through context-switching and lock contention. HikariCP's own guidance suggests starting from a formula like `connections = (core_count * 2) + effective_spindle_count` and tuning from real load testing, not guessing a large number.

## Monitoring

Watch pool metrics (active vs idle connections, wait time for a connection) — a consistently exhausted pool (everything active, requests waiting) signals either a genuine need for more capacity or, more often, a **connection leak** (code that checks out a connection and never returns it, usually from a missing `close()`/try-with-resources).

# Database migration tools (Flyway/Liquibase)?
@ coding | Intermediate | Version-controlled, repeatable schema changes applied automatically on startup, instead of manual, undocumented ALTER TABLE statements. | NoSQL & Scaling

## The problem without them

Manually running `ALTER TABLE` statements against production, hoping everyone remembers which changes have been applied where, leads to **schema drift** between environments and no audit trail of what changed, when, or why.

## Flyway — versioned SQL migration files

```text
db/migration/
  V1__create_users_table.sql
  V2__add_email_index.sql
  V3__add_orders_table.sql
```
```sql
-- V2__add_email_index.sql
CREATE INDEX idx_users_email ON users(email);
```

```properties
spring.flyway.locations=classpath:db/migration
spring.flyway.baseline-on-migrate=true
```

On startup, Flyway checks a `flyway_schema_history` table, compares it against the migration files, and applies any **new** ones in order — every environment ends up with the same schema, reproducibly, and the migration files are the single audit trail.

## Liquibase — an alternative, with changelogs (XML/YAML/SQL)

```yaml
databaseChangeLog:
  - changeSet:
      id: 1
      author: asha
      changes:
        - createTable:
            tableName: users
            columns:
              - column: { name: id, type: bigint, constraints: { primaryKey: true } }
```
Liquibase's changelog format is more database-agnostic (can generate the right SQL dialect per target DB) at the cost of being less directly "just SQL" than Flyway.

## Why it matters in CI/CD

Migrations run automatically as part of deployment (or a dedicated migration step), making schema changes **part of the same reviewed, version-controlled pipeline** as code changes — never a manual, undocumented step a human runs by hand against production.

# Soft delete vs hard delete design?
@ theory | Intermediate | Marking a row as deleted versus removing it entirely, with the trade-offs for auditability, foreign keys, and query complexity. | NoSQL & Scaling

## Hard delete

```sql
DELETE FROM orders WHERE id = 42;   -- gone, permanently
```
Simple, reclaims space immediately, but **loses the record entirely** — no audit trail, and any foreign keys referencing it must be handled (cascade, restrict, or set null).

## Soft delete

```sql
ALTER TABLE orders ADD COLUMN deleted_at TIMESTAMP NULL;
UPDATE orders SET deleted_at = now() WHERE id = 42;    -- "deleted", but still in the table

SELECT * FROM orders WHERE deleted_at IS NULL;          -- every query must filter this out
```

## Trade-offs

| | Hard delete | Soft delete |
|---|---|---|
| Auditability/recovery | None — gone for good | Can be "undeleted", kept for compliance/audit |
| Query complexity | Simple | Every query needs `WHERE deleted_at IS NULL` (easy to forget) |
| Storage growth | Bounded | Grows unless periodically purged |
| Uniqueness constraints | Straightforward | Tricky — a "deleted" email shouldn't block a new signup with the same email |
| Foreign key references | Must resolve on delete | Referenced rows can safely stay (they're not really gone) |

## Practical guidance

Use soft delete when **auditability or undo matters** (financial records, user accounts subject to compliance retention) and accept the query discipline it requires — consider a database **view** that automatically filters `deleted_at IS NULL` to reduce the "forgot to filter" risk, or periodically archive/purge genuinely old soft-deleted rows to a separate table to bound growth.

# UUID vs auto-increment primary keys?
@ theory | Advanced | Sequential integers versus random UUIDs as primary keys, with the index fragmentation, distributed-generation and security trade-offs. | NoSQL & Scaling

## Auto-increment integer

```sql
CREATE TABLE orders (id BIGSERIAL PRIMARY KEY, ...);   -- 1, 2, 3, 4, ...
```
**Pros**: small (8 bytes), sequential inserts are efficient for the clustered index (always appended at the end, no page splits), human-readable/sortable by creation order.
**Cons**: predictable (an attacker can guess `order/43` exists next), can't be generated **before** inserting (no client-side ID generation), hard to merge data from multiple independently-generated sources without collisions.

## UUID

```sql
CREATE TABLE orders (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), ...);   -- e.g. 3b1e...-...
```
**Pros**: generated **client-side, before** the insert (useful for distributed systems, offline-first apps, or referencing the ID before the row exists), not guessable/enumerable, globally unique across merged datasets with zero collision risk.
**Cons**: larger (16 bytes vs 4-8), and **random** UUIDs (v4) cause **index fragmentation** — inserts land at random positions in the B-tree's sorted order, rather than always at the end, hurting insert performance and locality at scale.

## The middle ground: sequential/sortable UUIDs

```text
UUIDv7 / ULID: a UUID-shaped value with a leading, sortable timestamp component
```
These give UUID's benefits (client-generated, globally unique, non-enumerable business id) while mostly avoiding the fragmentation problem, since new values are still roughly sequential — an increasingly common compromise for new schemas.

## Guidance

Use auto-increment for internal, single-database-instance primary keys where its simplicity and index efficiency matter most. Reach for UUIDs (ideally sortable ones like UUIDv7) when IDs must be generated client-side, merged across systems, or shouldn't be guessable/enumerable in a public API.

# Database partitioning vs sharding — what's the difference?
@ theory | Advanced | Splitting a table within one database instance versus splitting data across multiple independent database instances. | NoSQL & Scaling

## Partitioning — within ONE database instance

```sql
CREATE TABLE orders (id BIGINT, created_at DATE, ...) PARTITION BY RANGE (created_at);

CREATE TABLE orders_2026_q1 PARTITION OF orders FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE orders_2026_q2 PARTITION OF orders FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');
```
The table is split into smaller physical pieces **managed by the same database engine**, transparent to queries (`SELECT * FROM orders WHERE created_at > '2026-05-01'` automatically only scans the relevant partition — "partition pruning").

## Sharding — ACROSS multiple database instances

```text
Shard 1 (its own DB server): users 1-1,000,000
Shard 2 (a different DB server): users 1,000,001-2,000,000
```
Data is split across **physically separate database servers**, each an independent instance — the application (or a routing layer) must know which shard to query.

## Comparison

| | Partitioning | Sharding |
|---|---|---|
| Scope | One database instance | Multiple independent database instances |
| Transparency | Mostly transparent to the application | The application must be shard-aware |
| Scales | Query performance, maintenance (archiving old partitions) | **Total capacity** — write throughput and storage beyond one machine's limits |
| Cross-partition/shard joins | Still possible, handled by the engine | Expensive or impossible without application logic |

## Why both matter

Partitioning solves "this one table is too big/slow to manage efficiently on one server". Sharding solves "this workload has outgrown what any single server can handle at all" — they're complementary, and a sharded system often partitions each shard's own tables too.

# Full-text search in SQL databases?
@ theory | Intermediate | Built-in text search capabilities (tsvector, FULLTEXT indexes) versus a dedicated search engine, and when each is enough. | NoSQL & Scaling

## Why `LIKE '%term%'` isn't real search

```sql
SELECT * FROM articles WHERE content LIKE '%database%';   -- can't use a B-tree index: full table scan, no relevance ranking
```
A leading wildcard `LIKE` can't use a standard index and has no concept of word boundaries, stemming, or relevance — it's a blunt substring match, not search.

## PostgreSQL full-text search

```sql
ALTER TABLE articles ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || content)) STORED;

CREATE INDEX idx_search ON articles USING GIN (search_vector);

SELECT title, ts_rank(search_vector, query) AS rank
FROM articles, to_tsquery('english', 'database & index') AS query
WHERE search_vector @@ query
ORDER BY rank DESC;
```
This supports stemming ("running" matches "run"), stop-word removal, and relevance ranking — real search, using a proper GIN index.

## MySQL FULLTEXT index

```sql
ALTER TABLE articles ADD FULLTEXT(title, content);
SELECT *, MATCH(title, content) AGAINST('database index' IN NATURAL LANGUAGE MODE) AS score
FROM articles
WHERE MATCH(title, content) AGAINST('database index' IN NATURAL LANGUAGE MODE);
```

## When to reach for a dedicated search engine instead

Built-in full-text search is good for **moderate** needs within an existing relational database. For large-scale, highly relevant, faceted, typo-tolerant search (an e-commerce catalog, a documentation site), a dedicated engine like **Elasticsearch** or **OpenSearch** — purpose-built for ranking, aggregation and scale — usually outperforms a relational database's built-in text search, at the cost of running and syncing a separate system.

# Stored procedures vs application-level logic?
@ theory | Advanced | Where business logic should live — in the database or in application code — weighing performance, portability and testability. | NoSQL & Scaling

## Stored procedures — logic lives in the database

```sql
CREATE PROCEDURE transfer_funds(from_id INT, to_id INT, amount DECIMAL)
BEGIN
  UPDATE accounts SET balance = balance - amount WHERE id = from_id;
  UPDATE accounts SET balance = balance + amount WHERE id = to_id;
END;
```
```sql
CALL transfer_funds(1, 2, 100);
```

**Pros**: runs close to the data (less network round-tripping for multi-step logic), can enforce rules no application bypass can skip, often faster for bulk/complex set-based operations.
**Cons**: harder to **version control, unit test and debug** than application code; locks you into a specific database's procedural language (T-SQL, PL/pgSQL); business logic split across two codebases (app + DB) confuses onboarding and review.

## Application-level logic — logic lives in your service code

```java
@Transactional
void transferFunds(long fromId, long toId, BigDecimal amount) {
    accountRepository.debit(fromId, amount);
    accountRepository.credit(toId, amount);
}
```

**Pros**: easier to **test** (unit tests, mocking), version control alongside the rest of the codebase, portable across databases, easier for most teams to read/maintain.
**Cons**: more network round trips for genuinely data-intensive operations; a careless bypass (a script hitting the DB directly) could skip the logic entirely.

## Modern guidance

Most teams favor **application-level logic** for maintainability and testability, reserving stored procedures/triggers for specific cases where they clearly win: very performance-critical bulk operations, or enforcing an invariant that absolutely must never be bypassable even by direct DB access.

# Query optimization checklist?
@ theory | Advanced | A practical, ordered checklist for diagnosing and fixing a slow query, from EXPLAIN to indexing to query rewriting. | NoSQL & Scaling

## The checklist

1. **Run `EXPLAIN ANALYZE`** — see the actual plan and timing before guessing at a fix.
2. **Look for full table/sequential scans** on large tables where a selective `WHERE` clause should be using an index instead.
3. **Check index column order** — does an existing composite index's leftmost columns actually match this query's filters?
4. **Avoid functions on indexed columns** in `WHERE` (`WHERE LOWER(email) = ...` defeats a plain index on `email`).
5. **Select only needed columns** — `SELECT *` can prevent a covering index from satisfying the query entirely from the index.
6. **Check for N+1 queries** at the application level — one query per row in a loop, instead of one query with a join or a batched `IN (...)`.
7. **Verify statistics are current** (`ANALYZE` the table) — stale statistics can mislead the optimizer into a bad plan.
8. **Consider denormalization or a materialized view** for a repeated, expensive aggregation query.
9. **Check for lock contention** — a query might be fast on its own but waiting on a lock held by another transaction.
10. **Paginate properly** — deep `OFFSET` pagination scans and discards many rows; prefer keyset/cursor pagination for large offsets.

## Example: before and after

```sql
-- Before: full scan, function on indexed column
SELECT * FROM users WHERE LOWER(email) = 'a@x.com';

-- After: functional index matches the query exactly
CREATE INDEX idx_email_lower ON users(LOWER(email));
SELECT id, name, email FROM users WHERE LOWER(email) = 'a@x.com';   -- also trimmed SELECT * to only needed columns
```

## Mindset

Measure before and after every change with `EXPLAIN ANALYZE` — intuition about what's slow in a database is frequently wrong, and a "fix" that isn't verified can make things worse.

# CTEs (Common Table Expressions) and recursive queries?
@ coding | Advanced | Named, reusable subqueries with WITH, and recursive CTEs for hierarchical data like an org chart or category tree. | NoSQL & Scaling

## Basic CTE — a named, readable subquery

```sql
WITH high_value_orders AS (
  SELECT user_id, SUM(amount) AS total
  FROM orders
  GROUP BY user_id
  HAVING SUM(amount) > 1000
)
SELECT u.name, h.total
FROM high_value_orders h JOIN users u ON u.id = h.user_id
ORDER BY h.total DESC;
```
A CTE is essentially a named subquery, mainly for **readability** — breaking a complex query into logical, named steps instead of deeply nested subqueries. Most optimizers treat it the same as an equivalent subquery/join (though some materialize it — check `EXPLAIN` if performance matters).

## Recursive CTE — walking a hierarchy

```sql
WITH RECURSIVE org_chart AS (
  -- anchor: the top of the hierarchy
  SELECT id, name, manager_id, 1 AS level
  FROM employees WHERE manager_id IS NULL

  UNION ALL

  -- recursive step: join the next level down, referencing the CTE itself
  SELECT e.id, e.name, e.manager_id, oc.level + 1
  FROM employees e JOIN org_chart oc ON e.manager_id = oc.id
)
SELECT * FROM org_chart ORDER BY level;
```

This walks an arbitrarily deep management hierarchy (or a category tree, a bill-of-materials, a threaded comment tree) **without knowing the depth in advance** — each iteration finds the next level down, stopping automatically once no new rows match.

## When to reach for it

Any **tree or graph-shaped** data stored in a relational table via a self-referencing foreign key (`manager_id`, `parent_category_id`, `reply_to_id`) — a recursive CTE is the standard SQL way to traverse it, instead of fetching one level at a time in application code with a loop of queries.

# Coding: Find the Nth highest salary
@ coding | Beginner | The single most common SQL interview query, solved with DENSE_RANK (handles ties correctly) and a classic subquery fallback. | SQL Query Practice

## Schema

```sql
CREATE TABLE employees (id NUMBER, name VARCHAR2(50), salary NUMBER, dept_id NUMBER);
```

## Modern solution — DENSE_RANK (handles duplicate salaries correctly)

```sql
SELECT salary
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
    FROM employees
)
WHERE rnk = 3;   -- 3rd highest salary
```

## Classic subquery approach (works on older engines without window functions)

```sql
SELECT MIN(salary) AS third_highest
FROM (
    SELECT DISTINCT salary
    FROM employees
    ORDER BY salary DESC
    FETCH FIRST 3 ROWS ONLY
);
```

## Why DENSE_RANK, not RANK, and not ROW_NUMBER
`ROW_NUMBER` gives every row a unique number even with tied salaries, silently skipping a "real" 3rd-highest value when two employees are tied for 2nd. `RANK` leaves a **gap** after a tie (1,2,2,4). `DENSE_RANK` (1,2,2,3) is what "Nth highest **distinct** value" actually means.

# Coding: Find employees earning more than their manager
@ coding | Intermediate | A self-join on the same table to compare each employee's salary against their manager's, using the employee table's own manager_id column. | SQL Query Practice

## Schema

```sql
CREATE TABLE employees (id NUMBER, name VARCHAR2(50), salary NUMBER, manager_id NUMBER);
```

## Solution

```sql
SELECT e.name AS employee_name, e.salary AS employee_salary,
       m.name AS manager_name, m.salary AS manager_salary
FROM employees e
JOIN employees m ON e.manager_id = m.id
WHERE e.salary > m.salary;
```

## Why this is called a "self-join"
The table is joined to **itself** — once playing the role of "employee" (alias `e`) and once as "manager" (alias `m`) — which is the standard technique whenever a table has a column that references another row in that same table (hierarchies, reporting chains, category trees).

# Coding: Find duplicate rows in a table
@ coding | Beginner | Grouping by every column that defines "duplicate" and filtering with HAVING COUNT > 1, the standard duplicate-detection query. | SQL Query Practice

## Solution

```sql
SELECT email, COUNT(*) AS occurrences
FROM customers
GROUP BY email
HAVING COUNT(*) > 1;
```

## Getting the full duplicate rows, not just the count

```sql
SELECT c.*
FROM customers c
WHERE c.email IN (
    SELECT email FROM customers GROUP BY email HAVING COUNT(*) > 1
);
```

## Why HAVING, not WHERE, for the count filter
`WHERE` filters individual rows **before** grouping; `COUNT(*)` only exists as a value **after** grouping — so a condition on an aggregate like `COUNT(*) > 1` must go in `HAVING`, which filters groups after aggregation.

# Coding: Delete duplicate rows keeping one copy
@ coding | Intermediate | Removing duplicate rows while keeping exactly one, using ROWID and a correlated subquery — an Oracle-specific but very common cleanup query. | SQL Query Practice

## Solution — using ROWID (Oracle-specific)

```sql
DELETE FROM customers c1
WHERE c1.ROWID > (
    SELECT MIN(c2.ROWID)
    FROM customers c2
    WHERE c2.email = c1.email
);
```

## Portable version — using ROW_NUMBER

```sql
DELETE FROM customers
WHERE ROWID IN (
    SELECT rid FROM (
        SELECT ROWID AS rid,
               ROW_NUMBER() OVER (PARTITION BY email ORDER BY id) AS rn
        FROM customers
    )
    WHERE rn > 1
);
```

## Why ROWID instead of the primary key here
`ROWID` is Oracle's internal physical row address — it's guaranteed unique even when a table has no usable primary key defined, making it a reliable tiebreaker for "keep exactly one of these identical-looking rows."

# Coding: Department-wise highest salary
@ coding | Beginner | Finding the highest-paid employee in each department using GROUP BY, then the full row using a join or window function. | SQL Query Practice

## Just the max salary per department

```sql
SELECT dept_id, MAX(salary) AS highest_salary
FROM employees
GROUP BY dept_id;
```

## The full employee row(s) for each department's top earner

```sql
SELECT e.*
FROM employees e
JOIN (
    SELECT dept_id, MAX(salary) AS max_salary
    FROM employees
    GROUP BY dept_id
) top ON e.dept_id = top.dept_id AND e.salary = top.max_salary;
```

## Why the second query needs a join back
`GROUP BY` collapses rows into one per group, discarding all the OTHER columns (name, id) that didn't participate in the aggregation — to recover the full row of the employee who achieved that max, you have to join the aggregated result back to the original table.

# Coding: Employees with no department assigned
@ coding | Beginner | Using a LEFT JOIN with a NULL check to find employees that don't match any department — the standard "find the missing side" pattern. | SQL Query Practice

## Solution

```sql
SELECT e.id, e.name
FROM employees e
LEFT JOIN departments d ON e.dept_id = d.id
WHERE d.id IS NULL;
```

## Why LEFT JOIN, not INNER JOIN
An `INNER JOIN` only keeps rows that match on **both** sides — an employee with no matching department would simply vanish from the result. `LEFT JOIN` keeps every row from `employees` regardless of a match, filling unmatched department columns with `NULL`, which the `WHERE d.id IS NULL` then detects.

# Coding: Second highest salary without LIMIT or TOP
@ coding | Intermediate | A portable way to find the second-highest value using a correlated subquery, for engines without LIMIT/FETCH support or as a resilience exercise. | SQL Query Practice

## Solution

```sql
SELECT MAX(salary) AS second_highest
FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);
```

## Generalizing to the Nth highest with a correlated subquery

```sql
SELECT DISTINCT e1.salary
FROM employees e1
WHERE (
    SELECT COUNT(DISTINCT e2.salary)
    FROM employees e2
    WHERE e2.salary > e1.salary
) = N - 1;   -- substitute N, e.g. 2 for second-highest
```

## Why this is still asked even though window functions exist
It's a classic test of whether you can reason about SQL in pure set-logic terms ("the value that exactly N-1 other distinct values are greater than") — some interviewers specifically disallow `LIMIT`/`FETCH`/`ROW_NUMBER` to force this kind of thinking.

# Coding: Count employees per department, including empty departments
@ coding | Beginner | A LEFT JOIN plus GROUP BY to count employees per department while still showing departments with zero employees. | SQL Query Practice

## Solution

```sql
SELECT d.name AS department, COUNT(e.id) AS employee_count
FROM departments d
LEFT JOIN employees e ON e.dept_id = d.id
GROUP BY d.name;
```

## Why COUNT(e.id), not COUNT(*)
`COUNT(*)` would count every joined row, including the single `NULL`-filled row a `LEFT JOIN` produces for a department with no matching employees — that would (wrongly) show a count of 1 instead of 0. `COUNT(e.id)` only counts **non-NULL** values of `e.id`, correctly reporting 0 for empty departments.

# Coding: Find three or more consecutive numbers in a table
@ coding | Advanced | A classic "gaps and islands" problem: finding rows whose numeric column forms a run of at least three consecutive values, using LAG/LEAD. | SQL Query Practice

## Schema

```sql
CREATE TABLE logs (id NUMBER, num NUMBER);
```

## Solution — using LEAD to peek ahead two rows

```sql
SELECT DISTINCT l1.num
FROM logs l1
WHERE l1.num + 1 = (SELECT num FROM logs l2 WHERE l2.id = l1.id + 1)
  AND l1.num + 2 = (SELECT num FROM logs l3 WHERE l3.id = l1.id + 2);
```

## Cleaner window-function version

```sql
SELECT num
FROM (
    SELECT num,
           num - ROW_NUMBER() OVER (ORDER BY id) AS grp
    FROM logs
)
GROUP BY grp, num
HAVING COUNT(*) >= 3;
```

## The trick behind the window-function version
For a truly consecutive run, `num - ROW_NUMBER()` produces the **same constant value** for every row in that run (since both increase by exactly 1 together) — grouping by that computed constant naturally clusters consecutive runs together, a classic "gaps and islands" technique.

# Coding: Running total (cumulative sum) with a window function
@ coding | Intermediate | Computing a running total per row using SUM() OVER(), the canonical window-function use case replacing manual self-joins. | SQL Query Practice

## Solution

```sql
SELECT order_date, amount,
       SUM(amount) OVER (ORDER BY order_date) AS running_total
FROM orders
ORDER BY order_date;
```

## Running total per customer (partitioned)

```sql
SELECT customer_id, order_date, amount,
       SUM(amount) OVER (PARTITION BY customer_id ORDER BY order_date) AS customer_running_total
FROM orders;
```

## Why window functions replaced the old self-join approach
Before window functions, a running total required a self-join or correlated subquery comparing each row against all **earlier** rows — an O(n²) operation. `SUM() OVER (ORDER BY ...)` computes the same result in a single pass the database engine can optimize far better.

# Coding: Top 3 salaries per department
@ coding | Intermediate | Using RANK() or DENSE_RANK() partitioned by department to get the top N earners within each group, not just overall. | SQL Query Practice

## Solution

```sql
SELECT *
FROM (
    SELECT e.*, DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rnk
    FROM employees e
)
WHERE rnk <= 3;
```

## Why PARTITION BY is the key addition
Without `PARTITION BY dept_id`, `DENSE_RANK()` would rank every employee against the **entire** table, giving a single company-wide top 3 — partitioning resets the ranking independently within each department, which is what "top 3 **per department**" actually requires.

# Coding: Pivot rows into columns
@ coding | Advanced | Transforming row-based category data into a wide, column-per-category report using Oracle's PIVOT clause. | SQL Query Practice

## Source data (rows)

```text
dept_id | quarter | revenue
1       | Q1      | 1000
1       | Q2      | 1500
2       | Q1      | 900
```

## Solution using Oracle's PIVOT clause

```sql
SELECT *
FROM (
    SELECT dept_id, quarter, revenue FROM department_revenue
)
PIVOT (
    SUM(revenue)
    FOR quarter IN ('Q1' AS Q1, 'Q2' AS Q2, 'Q3' AS Q3, 'Q4' AS Q4)
);
```

## Manual equivalent using conditional aggregation

```sql
SELECT dept_id,
       SUM(CASE WHEN quarter = 'Q1' THEN revenue END) AS Q1,
       SUM(CASE WHEN quarter = 'Q2' THEN revenue END) AS Q2
FROM department_revenue
GROUP BY dept_id;
```

## When to use PIVOT vs the manual version
`PIVOT` is cleaner when the target column set is known ahead of time (fixed quarters); the `CASE WHEN` + `GROUP BY` approach works on any database, including ones without a native `PIVOT` clause, and is easier to make dynamic in application code.

# Coding: Find gaps in a sequence of IDs
@ coding | Intermediate | Detecting missing IDs in a sequence using LEAD() to compare each row's ID against the next one's, finding where the gap exceeds 1. | SQL Query Practice

## Solution

```sql
SELECT id AS gap_start, next_id - 1 AS gap_end
FROM (
    SELECT id, LEAD(id) OVER (ORDER BY id) AS next_id
    FROM orders
)
WHERE next_id - id > 1;
```

## Why LEAD, not a self-join on id+1
A self-join assumes IDs increase by exactly 1 with no gaps to begin with (a circular assumption when you're trying to find gaps) — `LEAD()` simply looks at the **actual** next row in sorted order, whatever its ID value is, making it robust to however large a gap might be.

# Coding: Employees who joined in the last 30 days
@ coding | Beginner | A date-range filter using Oracle's SYSDATE and interval arithmetic, a very common "recent activity" style query. | SQL Query Practice

## Solution

```sql
SELECT id, name, hire_date
FROM employees
WHERE hire_date >= SYSDATE - 30
ORDER BY hire_date DESC;
```

## Using ADD_MONTHS for a month-based window instead

```sql
SELECT id, name, hire_date
FROM employees
WHERE hire_date >= ADD_MONTHS(SYSDATE, -1);   -- last 1 month
```

## Why SYSDATE - 30, not a hardcoded date
Subtracting a number of days from `SYSDATE` keeps the query correct indefinitely as time passes — a hardcoded literal date would need to be manually updated every time the report is re-run, a common red flag in query review.

# Coding: Self-join to build an employee-manager report
@ coding | Beginner | A LEFT JOIN self-join to list every employee alongside their manager's name, including top-level employees with no manager. | SQL Query Practice

## Solution

```sql
SELECT e.name AS employee, m.name AS manager
FROM employees e
LEFT JOIN employees m ON e.manager_id = m.id
ORDER BY m.name, e.name;
```

## Why LEFT JOIN, not INNER JOIN, here specifically
The CEO (or any top-level employee) typically has a `NULL` `manager_id` — an `INNER JOIN` would silently drop that row entirely since it has no match on the right side; `LEFT JOIN` keeps it, showing `NULL` for "manager."

# Coding: Customers who placed an order in every month
@ coding | Advanced | Finding customers active in all 12 months of a year by counting DISTINCT months per customer and comparing to 12. | SQL Query Practice

## Solution

```sql
SELECT customer_id
FROM orders
WHERE EXTRACT(YEAR FROM order_date) = 2025
GROUP BY customer_id
HAVING COUNT(DISTINCT EXTRACT(MONTH FROM order_date)) = 12;
```

## Why COUNT(DISTINCT ...), not COUNT(*)
A customer could place **multiple** orders in the same month — `COUNT(*)` would count every individual order, overcounting; `COUNT(DISTINCT EXTRACT(MONTH FROM order_date))` counts how many **unique** months they were active in, which is the actual condition being tested ("every month," not "twelve orders").

# Coding: Month-over-month growth percentage
@ coding | Advanced | Computing percentage change between each month and the previous one using LAG(), a standard reporting/analytics query. | SQL Query Practice

## Solution

```sql
SELECT month, revenue,
       ROUND(
         (revenue - LAG(revenue) OVER (ORDER BY month)) 
         / LAG(revenue) OVER (ORDER BY month) * 100, 2
       ) AS growth_pct
FROM monthly_revenue
ORDER BY month;
```

## Why LAG, and why the first row is NULL
`LAG(revenue)` fetches the revenue value from the **previous** row in the ordered result — for the very first month, there is no previous row, so `LAG()` correctly returns `NULL`, and the growth percentage for that first row is undefined (also `NULL`), which is the mathematically honest answer.

# Coding: Calculate the median salary
@ coding | Advanced | Computing a true median (not approximated by AVG) using Oracle's MEDIAN function, plus the manual percentile-based fallback. | SQL Query Practice

## Solution — Oracle's built-in MEDIAN function

```sql
SELECT dept_id, MEDIAN(salary) AS median_salary
FROM employees
GROUP BY dept_id;
```

## Manual fallback using PERCENTILE_CONT (portable to other engines)

```sql
SELECT dept_id,
       PERCENTILE_CONT(0.5) OVER (PARTITION BY dept_id ORDER BY salary) AS median_salary
FROM employees;
```

## Why AVG is the wrong answer here
`AVG` is heavily skewed by outliers (one executive's enormous salary pulls the average far above what a "typical" employee earns) — the **median** (the middle value when sorted) is far more representative of a typical salary, which is exactly why interviewers ask for it specifically, not just a mean.

# Coding: Conditional aggregation with CASE WHEN
@ coding | Intermediate | Using CASE WHEN inside an aggregate function to compute multiple conditional counts/sums in a single query pass. | SQL Query Practice

## Solution

```sql
SELECT dept_id,
       COUNT(CASE WHEN salary > 100000 THEN 1 END) AS high_earners,
       COUNT(CASE WHEN salary <= 100000 THEN 1 END) AS other_earners,
       SUM(CASE WHEN gender = 'F' THEN salary ELSE 0 END) AS total_female_salary
FROM employees
GROUP BY dept_id;
```

## Why this beats running three separate queries
Each separate query would require its own full table scan; a single query with conditional aggregation computes **all** these conditional metrics in **one pass** over the data — a significant performance win on large tables, and it returns everything in one result set that's easy to use directly in a report.

# Coding: Find overlapping date ranges
@ coding | Advanced | Detecting overlapping reservation/booking periods using a self-join with the classic "starts before the other ends, and ends after the other starts" condition. | SQL Query Practice

## Schema

```sql
CREATE TABLE bookings (id NUMBER, room_id NUMBER, start_date DATE, end_date DATE);
```

## Solution

```sql
SELECT b1.id AS booking1, b2.id AS booking2
FROM bookings b1
JOIN bookings b2 ON b1.room_id = b2.room_id
                 AND b1.id < b2.id                       -- avoid matching a booking with itself or double-counting pairs
                 AND b1.start_date < b2.end_date
                 AND b2.start_date < b1.end_date;
```

## Why that overlap condition, specifically
Two ranges overlap exactly when **each one starts before the other ends** — any other combination (one entirely before or after the other) fails at least one of those two comparisons, which is why both conditions, combined with AND, correctly capture every overlap case including partial ones.

# Coding: Recursive CTE to build an organization chart
@ coding | Advanced | Walking a manager-employee hierarchy top-down with a recursive CTE, showing each employee's depth in the org chart. | SQL Query Practice

## Solution

```sql
WITH org_chart (id, name, manager_id, depth) AS (
    SELECT id, name, manager_id, 0
    FROM employees
    WHERE manager_id IS NULL             -- anchor: the top of the hierarchy (e.g. the CEO)

    UNION ALL

    SELECT e.id, e.name, e.manager_id, oc.depth + 1
    FROM employees e
    JOIN org_chart oc ON e.manager_id = oc.id   -- recursive step: find each level's direct reports
)
SELECT LPAD(' ', depth * 2) || name AS org_tree, depth
FROM org_chart
ORDER BY depth, name;
```

## How a recursive CTE actually executes
The "anchor" part runs once to seed the starting rows; the "recursive" part then re-runs repeatedly, each time using the **previous** iteration's output as its own input (via the self-reference to `org_chart`), until a run produces no new rows — exactly mirroring how you'd walk the hierarchy level by level in code.

# Coding: Find the Nth row using ROW_NUMBER
@ coding | Beginner | Fetching an arbitrary Nth row from a result set by wrapping ROW_NUMBER() in a subquery, independent of any particular column's value. | SQL Query Practice

## Solution

```sql
SELECT *
FROM (
    SELECT e.*, ROW_NUMBER() OVER (ORDER BY id) AS rn
    FROM employees e
)
WHERE rn = 5;   -- the 5th row, by id order
```

## Why you can't just do `WHERE ROW_NUMBER() = 5` directly
Window functions like `ROW_NUMBER()` are computed as part of the `SELECT` list, logically **after** the `WHERE` clause is evaluated — so you can't reference a window function's result directly in the same query's `WHERE`. Wrapping the whole thing in a subquery lets you filter on the already-computed `rn` column in the outer query's `WHERE`.

# Coding: Employees who have never placed an order
@ coding | Intermediate | Comparing NOT EXISTS against NOT IN for finding "anti-join" rows, and why NOT IN silently breaks when NULLs are present. | SQL Query Practice

## NOT EXISTS — the safe, recommended approach

```sql
SELECT e.id, e.name
FROM employees e
WHERE NOT EXISTS (
    SELECT 1 FROM orders o WHERE o.employee_id = e.id
);
```

## NOT IN — looks equivalent, but has a trap

```sql
SELECT e.id, e.name
FROM employees e
WHERE e.id NOT IN (SELECT employee_id FROM orders);
```

## Why NOT IN can silently return zero rows
If **any** row in the `orders` subquery has a `NULL` `employee_id`, the entire `NOT IN` comparison evaluates to `UNKNOWN` for every row, and the query returns **nothing at all** — a subtle, easy-to-miss correctness bug. `NOT EXISTS` has no such issue, which is why it's the generally preferred pattern for anti-joins.

# Coding: Update a column based on a join
@ coding | Intermediate | Updating one table's column using values looked up from a joined table, using Oracle's UPDATE...correlated-subquery pattern. | SQL Query Practice

## Problem
Set each order's `customer_tier` column based on the customer's current `tier` in the `customers` table.

## Solution — correlated subquery (standard SQL, portable)

```sql
UPDATE orders o
SET customer_tier = (
    SELECT c.tier FROM customers c WHERE c.id = o.customer_id
)
WHERE EXISTS (
    SELECT 1 FROM customers c WHERE c.id = o.customer_id
);
```

## Oracle-specific MERGE alternative (often clearer for larger updates)

```sql
MERGE INTO orders o
USING customers c ON (o.customer_id = c.id)
WHEN MATCHED THEN UPDATE SET o.customer_tier = c.tier;
```

## Why the WHERE EXISTS guard matters
Without it, an order whose `customer_id` doesn't match any row in `customers` would have its `customer_tier` subquery return no rows, which `UPDATE ... SET col = (subquery)` turns into `NULL` — silently wiping out any existing value instead of leaving it untouched.

# Coding: Moving average over the last 3 rows
@ coding | Advanced | Computing a trailing moving average using a window frame clause (ROWS BETWEEN), the window-function feature most people haven't used. | SQL Query Practice

## Solution

```sql
SELECT order_date, revenue,
       AVG(revenue) OVER (
           ORDER BY order_date
           ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
       ) AS moving_avg_3day
FROM daily_revenue
ORDER BY order_date;
```

## Why the ROWS BETWEEN clause is the key piece
Without a frame clause, `AVG() OVER (ORDER BY ...)` defaults to `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` — a running average over **everything so far**, not a fixed trailing window. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` explicitly limits the window to exactly the current row plus the two immediately before it, which is what a genuine "3-row moving average" requires.

# Coding: Find the Oracle-specific hierarchical query using CONNECT BY
@ coding | Advanced | Oracle's native hierarchical-query syntax as an alternative to a recursive CTE, including LEVEL and SYS_CONNECT_BY_PATH. | SQL Query Practice

## Solution

```sql
SELECT LPAD(' ', (LEVEL - 1) * 2) || name AS org_tree,
       LEVEL,
       SYS_CONNECT_BY_PATH(name, '/') AS full_path
FROM employees
START WITH manager_id IS NULL
CONNECT BY PRIOR id = manager_id
ORDER SIBLINGS BY name;
```

## CONNECT BY vs a recursive CTE
`CONNECT BY` is Oracle's original, proprietary way to walk hierarchies (predating recursive CTEs in the SQL standard) — it comes with handy built-ins like `LEVEL` (depth) and `SYS_CONNECT_BY_PATH` (the full ancestor path as a string) that a standard recursive CTE has to compute manually, but it's not portable to other database engines the way a recursive CTE is.

# Coding: Find the most frequently ordered product per category
@ coding | Advanced | Combining GROUP BY, a window function, and a filter to find the top item per category — a frequent "top-N-per-group" variant. | SQL Query Practice

## Solution

```sql
SELECT category, product_name, order_count
FROM (
    SELECT p.category, p.product_name,
           COUNT(*) AS order_count,
           RANK() OVER (PARTITION BY p.category ORDER BY COUNT(*) DESC) AS rnk
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    GROUP BY p.category, p.product_name
)
WHERE rnk = 1;
```

## Why GROUP BY and the window function coexist in one query
`GROUP BY` first collapses raw order-item rows into one row per `(category, product_name)` pair with its `COUNT(*)`; the window function then operates **on top of** that already-aggregated result to rank those counts within each category — aggregation and windowing are two separate, sequential steps in the same query, not competing techniques.
