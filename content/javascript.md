# var vs let vs const?
@ theory | Beginner | Function scope versus block scope, redeclaration rules, hoisting behavior and the temporal dead zone, compared side by side. | Fundamentals

## Comparison

| | `var` | `let` | `const` |
|---|---|---|---|
| Scope | Function-scoped | **Block**-scoped | **Block**-scoped |
| Redeclaration | Allowed | Error | Error |
| Reassignment | Allowed | Allowed | **Error** |
| Hoisting | Hoisted, initialized to `undefined` | Hoisted, but in the **temporal dead zone** until declared | Same as `let` |

```javascript
function example() {
  if (true) {
    var a = 1;     // leaks out of the if-block (function-scoped)
    let b = 2;     // stays inside the if-block
  }
  console.log(a);  // 1
  console.log(b);  // ReferenceError: b is not defined
}
```

## const doesn't mean immutable

```javascript
const arr = [1, 2, 3];
arr.push(4);        // fine — the ARRAY's contents can change
arr = [5, 6];        // TypeError — the BINDING can't be reassigned
```

`const` prevents **reassigning the variable**, not mutating the object/array it points to.

## Modern guidance

Default to `const`; use `let` only when a variable is genuinely reassigned; avoid `var` entirely in new code — its function-scoping and hoisting behavior are a frequent source of subtle bugs in loops and closures.

# Hoisting?
@ coding | Intermediate | How variable and function declarations are processed before code runs, with the different behavior for var, let/const, and function declarations. | Fundamentals

## What hoisting is

During compilation, JavaScript **moves declarations to the top of their scope** (conceptually) before executing the code — but what exactly is hoisted differs by declaration type.

## var — hoisted and initialized to undefined

```javascript
console.log(x);   // undefined (not an error — the declaration was hoisted, the assignment wasn't)
var x = 5;
```

## let/const — hoisted, but in the "temporal dead zone"

```javascript
console.log(y);   // ReferenceError: Cannot access 'y' before initialization
let y = 5;
```
The declaration is hoisted, but accessing it before the actual `let`/`const` line throws — this window is the **temporal dead zone (TDZ)**.

## Function declarations — fully hoisted, including the body

```javascript
greet();                          // works! "Hello" — the whole function is hoisted
function greet() { console.log('Hello'); }
```

## Function expressions — only the variable is hoisted, not the assignment

```javascript
greet();                          // TypeError: greet is not a function
var greet = function() { console.log('Hello'); };
```

## Practical takeaway

Declare variables and functions **before use**, in the order you read the code — relying on hoisting as a feature (rather than understanding it to debug surprising errors) is considered poor style in modern JavaScript.

# Closures — what are they and why are they useful?
@ coding | Intermediate | A function that remembers variables from its enclosing scope even after that scope has returned, with a counter factory and a module-pattern example. | Fundamentals

## Definition

A **closure** is a function that retains access to variables from the scope in which it was **defined**, even after that outer function has finished executing.

```javascript
function makeCounter() {
  let count = 0;                 // this variable is "closed over"
  return function() {
    count += 1;
    return count;
  };
}

const counter = makeCounter();
counter();   // 1
counter();   // 2 -- `count` persisted between calls, private to this counter instance
```

## Why they're useful

### 1. Private state (the module pattern)

```javascript
function createBankAccount(initialBalance) {
  let balance = initialBalance;        // not accessible from outside at all
  return {
    deposit: (amount) => (balance += amount),
    getBalance: () => balance
  };
}
const account = createBankAccount(100);
account.deposit(50);
console.log(account.getBalance());     // 150 -- balance itself is unreachable directly
```

### 2. Function factories

```javascript
function multiplyBy(factor) {
  return (n) => n * factor;    // remembers `factor` from when it was created
}
const double = multiplyBy(2);
const triple = multiplyBy(3);
```

## The classic closure-in-a-loop bug

```javascript
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log(i), 100);   // logs 3, 3, 3 -- all closures share the SAME `var i`
}
for (let j = 0; j < 3; j++) {
  setTimeout(() => console.log(j), 100);   // logs 0, 1, 2 -- `let` creates a NEW binding per iteration
}
```

# The event loop, call stack, task queue and microtask queue?
@ theory | Advanced | How JavaScript's single-threaded runtime handles asynchronous work: the stack, the queues, and why microtasks always run before macrotasks. | Fundamentals

## The pieces

| Component | Role |
|---|---|
| **Call stack** | Where synchronous function calls execute, one at a time (single-threaded) |
| **Web APIs / Node APIs** | Handle async operations (timers, network, I/O) **outside** the JS engine |
| **Microtask queue** | Promise callbacks (`.then`, `async`/`await` continuations), `queueMicrotask` |
| **Macrotask (task) queue** | `setTimeout`, `setInterval`, I/O callbacks, UI rendering events |

## The loop

```text
1. Run everything on the call stack until it's empty.
2. Drain the ENTIRE microtask queue (even if new microtasks are added during draining).
3. Run ONE macrotask from the task queue.
4. Repeat from step 2.
```

## Why this order produces surprising output

```javascript
console.log('1');
setTimeout(() => console.log('2'), 0);     // macrotask
Promise.resolve().then(() => console.log('3'));   // microtask
console.log('4');

// Output: 1, 4, 3, 2
// Synchronous code runs first (1, 4), then ALL microtasks (3), then the next macrotask (2)
```

## Key rule to remember

**Microtasks always fully drain before the next macrotask runs** — even a `setTimeout(fn, 0)` waits behind every pending Promise callback, which is why promise-based code can "starve" timer callbacks if it keeps scheduling more microtasks.

# == vs ===?
@ coding | Beginner | Loose equality with type coercion versus strict equality without it, the coercion rules, and why === is the recommended default. | Fundamentals

## The difference

`==` performs **type coercion** before comparing; `===` compares **value and type**, with no coercion.

```javascript
0 == '0'        // true  -- '0' coerced to number 0
0 == ''         // true  -- '' coerced to number 0
0 == false      // true  -- false coerced to number 0
null == undefined   // true -- a special-cased rule
'' == false     // true  -- both coerce to 0

0 === '0'       // false -- different types, no coercion
null === undefined  // false -- strict: different types
```

## The infamous coercion quirks

```javascript
[] == false         // true
[] == ![]            // true  (![] is false, then [] == false coerces both sides)
'0' == false         // true
NaN == NaN           // false (NaN is never equal to anything, even itself)
```

These results surprise most developers and are a well-known source of bugs — exactly why `===` is recommended.

## The one common exception

```javascript
if (value == null) { ... }   // intentionally catches BOTH null and undefined in one check
// equivalent strict version: if (value === null || value === undefined)
```

## Guidance

Always use `===`/`!==` by default. ESLint's `eqeqeq` rule enforces this in most production codebases, with the `value == null` idiom as the one commonly allowed exception.

# The `this` keyword — how is it determined?
@ theory | Advanced | The four binding rules (default, implicit, explicit, new), how arrow functions differ, and the common "lost this" bug. | Fundamentals

## `this` is determined by HOW a function is called, not where it's defined

```javascript
function show() { console.log(this); }

show();                    // default binding: `this` is undefined (strict mode) or the global object
const obj = { show };
obj.show();                 // implicit binding: `this` is `obj`
show.call({ x: 1 });        // explicit binding: `this` is { x: 1 }
new show();                  // new binding: `this` is a brand-new object
```

## The "lost this" bug

```javascript
class Timer {
  constructor() { this.seconds = 0; }
  start() {
    setTimeout(function() {
      this.seconds++;          // BUG: `this` here is undefined/global, NOT the Timer instance
    }, 1000);
  }
}
```

## Arrow functions — no own `this`

```javascript
class Timer {
  start() {
    setTimeout(() => {
      this.seconds++;          // CORRECT: arrow functions inherit `this` from the ENCLOSING scope
    }, 1000);
  }
}
```
Arrow functions don't have their own `this` — they capture it **lexically** from where they're defined, which is exactly why they fix the callback-losing-context problem so cleanly.

## Explicit binding methods

```javascript
const bound = show.bind({ x: 1 });   // permanently binds `this`, returns a new function
show.call({ x: 1 }, arg1, arg2);     // calls immediately, args passed individually
show.apply({ x: 1 }, [arg1, arg2]);  // calls immediately, args passed as an array
```

# Arrow functions vs regular functions?
@ theory | Intermediate | Beyond the shorter syntax: differences in `this` binding, `arguments`, constructability, and when each is the right choice. | Fundamentals

## Key differences

| | Regular function | Arrow function |
|---|---|---|
| `this` | Dynamic — depends on how it's called | **Lexical** — inherited from the enclosing scope |
| `arguments` object | Has its own | **None** — must use rest params `(...args)` |
| Can be used as a constructor (`new`) | Yes | **No** — throws `TypeError` |
| Has a `prototype` property | Yes | No |
| Hoisting (as a declaration) | Fully hoisted | Not hoisted (it's an expression) |
| Implicit return | No | Yes, for a single expression: `(x) => x * 2` |

```javascript
function regular() { console.log(arguments); }    // works
const arrow = () => { console.log(arguments); };   // ReferenceError (unless `arguments` exists in an outer scope)

const addAll = (...args) => args.reduce((a, b) => a + b, 0);   // use rest params instead
```

## When to use which

- **Arrow functions**: callbacks, array methods (`map`/`filter`/`reduce`), anywhere you want `this` to stay bound to the enclosing context (event handlers in classes, `setTimeout` callbacks).
- **Regular functions**: object methods that need their own `this` bound to the calling object, functions that need `arguments`, or anything used as a constructor.

```javascript
const obj = {
  name: 'Asha',
  greetArrow: () => console.log(this.name),     // WRONG: `this` is NOT `obj` here (lexical, from outer scope)
  greetRegular() { console.log(this.name); }     // CORRECT: `this` is `obj`
};
```

# Promises — states and chaining?
@ coding | Intermediate | The three promise states, how .then/.catch/.finally chain, and the error-propagation behavior that makes chains resilient. | Fundamentals

## The three states

| State | Meaning |
|---|---|
| **Pending** | Not yet resolved or rejected |
| **Fulfilled** | Resolved successfully, with a value |
| **Rejected** | Failed, with a reason/error |

A promise is **settled** once it's fulfilled or rejected, and can never change state again.

## Chaining

```javascript
fetchUser(id)
  .then((user) => fetchOrders(user.id))     // each .then returns a NEW promise
  .then((orders) => orders.filter((o) => o.status === 'SHIPPED'))
  .then((shipped) => console.log(shipped))
  .catch((err) => console.error('something failed:', err))   // catches ANY rejection in the whole chain
  .finally(() => hideLoadingSpinner());                        // always runs, success or failure
```

## Why chaining works: each .then returns a promise

```javascript
Promise.resolve(1)
  .then((v) => v + 1)        // returns 2 (a plain value is auto-wrapped in a resolved promise)
  .then((v) => Promise.resolve(v + 1))   // returning a promise is "unwrapped" automatically
  .then((v) => console.log(v));          // 3
```

## Error propagation

```javascript
Promise.resolve()
  .then(() => { throw new Error('oops'); })
  .then(() => console.log('skipped'))       // SKIPPED: errors jump straight to the next .catch
  .catch((err) => console.log('caught:', err.message));   // 'caught: oops'
```

An error thrown anywhere in the chain **skips every subsequent `.then`** until a `.catch` handles it — this is what makes promise chains resilient without manual error checks after every step.

# async/await — how does it desugar to promises?
@ coding | Intermediate | async/await as syntactic sugar over promise chains, how try/catch replaces .catch, and the common sequential-vs-parallel mistake. | Fundamentals

## The sugar

```javascript
// async/await
async function getOrderSummary(userId) {
  const user = await fetchUser(userId);
  const orders = await fetchOrders(user.id);
  return orders.length;
}

// equivalent, desugared to promises
function getOrderSummary(userId) {
  return fetchUser(userId)
    .then((user) => fetchOrders(user.id))
    .then((orders) => orders.length);
}
```

`await` pauses the async function until the promise settles, then either returns its resolved value or throws its rejection reason — both are just more readable syntax over the same underlying promise mechanics.

## Error handling: try/catch instead of .catch

```javascript
async function getOrderSummary(userId) {
  try {
    const user = await fetchUser(userId);
    const orders = await fetchOrders(user.id);
    return orders.length;
  } catch (err) {
    console.error('failed:', err);
    return 0;
  }
}
```

## The common mistake: accidental sequential execution

```javascript
// WRONG: waits for the first fetch to finish before even STARTING the second
const user = await fetchUser(1);
const product = await fetchProduct(2);

// RIGHT: both start immediately, run in parallel, and you wait for both
const [user, product] = await Promise.all([fetchUser(1), fetchProduct(2)]);
```

If two `await`s don't depend on each other, running them with `Promise.all` instead of back-to-back `await`s can meaningfully cut total wait time.

# Callback hell — and how promises/async-await solve it?
@ theory | Beginner | The deeply nested callback pattern that grows unreadable with each async step, and how promises and async/await flatten it. | Fundamentals

## Callback hell

```javascript
getUser(id, (err, user) => {
  if (err) return handleError(err);
  getOrders(user.id, (err, orders) => {
    if (err) return handleError(err);
    getOrderDetails(orders[0].id, (err, details) => {
      if (err) return handleError(err);
      renderDetails(details);               // nested deeper with every async step: the "pyramid of doom"
    });
  });
});
```
Each additional asynchronous step adds another level of nesting and another error-handling branch — hard to read, hard to reason about control flow, and error handling is repeated at every level.

## Fixed with Promises

```javascript
getUser(id)
  .then((user) => getOrders(user.id))
  .then((orders) => getOrderDetails(orders[0].id))
  .then((details) => renderDetails(details))
  .catch(handleError);          // ONE error handler for the whole chain
```

## Fixed with async/await (flattest, most readable)

```javascript
async function showFirstOrderDetails(id) {
  try {
    const user = await getUser(id);
    const orders = await getOrders(user.id);
    const details = await getOrderDetails(orders[0].id);
    renderDetails(details);
  } catch (err) {
    handleError(err);
  }
}
```

## Why this matters

The logical flow reads **top-to-bottom, like synchronous code**, with error handling centralized in one `catch`/`.catch` instead of repeated at every nesting level — a major readability and maintainability win for any non-trivial async workflow.

# Prototypal inheritance — the prototype chain?
@ theory | Advanced | How objects inherit properties and methods via a chain of prototype links, instead of classical class-based inheritance, with Object.create and __proto__. | Fundamentals

## The mechanism

Every JavaScript object has an internal link to another object, its **prototype** — when you access a property, the engine looks on the object itself first, then walks up the **prototype chain** until it finds the property or reaches `null`.

```javascript
const animal = { eats: true, walk() { console.log('walking'); } };
const rabbit = Object.create(animal);    // rabbit's prototype is `animal`
rabbit.jumps = true;

console.log(rabbit.eats);    // true  -- found on `animal`, via the prototype chain
rabbit.walk();                // "walking"  -- inherited method
console.log(rabbit.hasOwnProperty('eats'));   // false -- it's inherited, not own
```

## Constructor functions and .prototype

```javascript
function Animal(name) { this.name = name; }
Animal.prototype.eats = true;
Animal.prototype.walk = function() { console.log(this.name + ' is walking'); };

const dog = new Animal('Rex');
dog.walk();                   // "Rex is walking" -- found via Animal.prototype
```

`new Animal('Rex')` creates a new object whose internal prototype link points to `Animal.prototype` — that's the actual mechanism `class` syntax builds on top of.

## The chain, visualized

```text
rabbit -> animal -> Object.prototype -> null
```

## Why it matters

Unlike classical (Java/C#-style) inheritance where a class's shape is fixed at compile time, JavaScript's prototype chain is **dynamic** — you can modify `Animal.prototype` at runtime and every existing instance immediately sees the change, since property lookup happens live, at access time.

# Class syntax vs prototype-based — what's under the hood?
@ theory | Advanced | ES6 classes as syntactic sugar over the same prototype mechanism, with the compiled-down equivalent shown side by side. | Fundamentals

## Class syntax

```javascript
class Animal {
  constructor(name) { this.name = name; }
  walk() { console.log(`${this.name} is walking`); }
  static create(name) { return new Animal(name); }
}

class Dog extends Animal {
  bark() { console.log(`${this.name} says woof`); }
}
```

## The equivalent, written with prototypes directly

```javascript
function Animal(name) { this.name = name; }
Animal.prototype.walk = function() { console.log(`${this.name} is walking`); };
Animal.create = function(name) { return new Animal(name); };

function Dog(name) { Animal.call(this, name); }
Dog.prototype = Object.create(Animal.prototype);    // sets up the inheritance chain
Dog.prototype.constructor = Dog;
Dog.prototype.bark = function() { console.log(`${this.name} says woof`); };
```

`class` is **syntactic sugar** — under the hood it's still building the same prototype chain, just with much cleaner, more familiar syntax (and a few genuine improvements: class bodies are always strict mode, methods are non-enumerable by default, and `extends`/`super` wire up inheritance correctly without the manual `Object.create` dance).

## What class syntax does NOT change

- `this` binding rules are identical — a class method passed as a callback still loses its `this` the same way a prototype method would, unless bound or called as an arrow function.
- No true "private" fields without the `#` syntax (ES2022) — before that, privacy was still convention/closures, same as with plain prototypes.

## Why it matters in interviews

Knowing `class` is sugar over prototypes explains *why* certain "gotchas" (losing `this`, `instanceof` behavior, modifying a parent's prototype affecting existing instances) are identical whether you write classes or prototype functions directly.

# call, apply, bind — differences?
@ coding | Intermediate | Three ways to explicitly control a function's `this`: invoke immediately with a list, invoke immediately with an array, or get a new permanently-bound function. | Fundamentals

## Comparison

| | `call` | `apply` | `bind` |
|---|---|---|---|
| Invokes immediately? | Yes | Yes | **No** — returns a new function |
| Arguments format | Comma-separated list | **Array** | Comma-separated list |
| Return value | The function's return value | The function's return value | A new, bound function |

```javascript
function introduce(greeting, punctuation) {
  console.log(`${greeting}, I'm ${this.name}${punctuation}`);
}

introduce.call({ name: 'Asha' }, 'Hi', '!');          // "Hi, I'm Asha!" -- args as a list
introduce.apply({ name: 'Asha' }, ['Hi', '!']);       // same result -- args as an array
const boundIntroduce = introduce.bind({ name: 'Asha' }, 'Hi');
boundIntroduce('!');                                   // "Hi, I'm Asha!" -- called LATER, `this` and first arg already fixed
```

## A classic use: borrowing an array method for an array-like object

```javascript
function sumArguments() {
  return Array.prototype.reduce.call(arguments, (a, b) => a + b, 0);   // `arguments` isn't a real array
}
```

## bind for event handlers in class components (pre-arrow-function convention)

```javascript
class Button {
  constructor() { this.handleClick = this.handleClick.bind(this); }   // lock `this` once, in the constructor
  handleClick() { console.log(this); }                                   // always correctly bound, however it's called later
}
```

Modern code mostly prefers **arrow functions** for this last use case, but `bind` still shows up for partial application (pre-filling some arguments, as in the `boundIntroduce` example) and in any codebase predating widespread arrow-function/class-field adoption.

# Event delegation?
@ coding | Intermediate | Attaching one listener to a parent instead of many to children, relying on event bubbling, with a dynamic list example. | Fundamentals

## The problem it solves

Attaching a click listener to **every** item in a list means re-attaching listeners whenever items are added dynamically, and wastes memory with many near-identical listeners.

```javascript
// Without delegation: must re-attach every time the list changes
document.querySelectorAll('.item').forEach((el) => {
  el.addEventListener('click', handleClick);
});
```

## Event delegation: one listener on a common ancestor

```javascript
document.querySelector('.item-list').addEventListener('click', (e) => {
  if (e.target.matches('.item')) {                  // check which child was actually clicked
    console.log('clicked item:', e.target.dataset.id);
  }
  if (e.target.matches('.delete-btn')) {
    e.target.closest('.item').remove();
  }
});
```

This works because of **event bubbling**: a click on a child element also fires (bubbles up through) click listeners on every ancestor, up to `document`.

## Why it's better

- **One listener**, regardless of how many items exist — far less memory overhead for large/long lists.
- **Works automatically for dynamically added items** — a new `.item` added later doesn't need its own listener attached; the parent's listener already covers it.
- Common in frameworks' own internals (React attaches one listener at the root and uses its own synthetic event delegation internally for this exact reason).

## Caveat

Not every event bubbles (`focus`/`blur` don't by default — use `focusin`/`focusout` instead, which do), and `e.target` can be a deeply nested child element, so use `.closest()` or `.matches()` to correctly identify the intended target rather than assuming `e.target` is exactly the element you expect.

# Debounce vs throttle?
@ coding | Advanced | Two techniques for rate-limiting a frequently-firing function, with the difference illustrated and implementations for each. | Fundamentals

## The problem

Events like `scroll`, `resize`, or keystrokes in a search box can fire **dozens of times per second** — running an expensive handler (an API call, a heavy re-render) on every single one wastes resources and can feel laggy.

## Debounce — wait for a pause, then run once

```javascript
function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);   // resets the timer on every call
  };
}

const debouncedSearch = debounce((query) => fetchResults(query), 300);
input.addEventListener('input', (e) => debouncedSearch(e.target.value));
// only fires 300ms AFTER the user stops typing, not on every keystroke
```

## Throttle — run at most once per fixed interval

```javascript
function throttle(fn, interval) {
  let lastCall = 0;
  return (...args) => {
    const now = Date.now();
    if (now - lastCall >= interval) {
      lastCall = now;
      fn(...args);
    }
  };
}

const throttledScroll = throttle(() => updateScrollIndicator(), 200);
window.addEventListener('scroll', throttledScroll);
// fires at most once every 200ms WHILE scrolling continues, not only after it stops
```

## When to use which

| | Debounce | Throttle |
|---|---|---|
| Fires | Once, **after** activity stops | Repeatedly, at a **fixed rate**, during activity |
| Use case | Search-as-you-type, form validation, window resize "settled" handling | Scroll position tracking, drag handlers, rate-limiting button clicks |

# Shallow copy vs deep copy?
@ coding | Intermediate | Copying only the top level of an object versus recursively copying nested structures, with spread, structuredClone, and the classic pitfall. | Fundamentals

## The pitfall: shallow copy shares nested references

```javascript
const original = { name: 'Asha', address: { city: 'Pune' } };
const shallowCopy = { ...original };           // spread only copies the TOP level

shallowCopy.name = 'Ben';                      // fine, doesn't affect original
shallowCopy.address.city = 'Mumbai';           // MUTATES original.address too! (same nested object reference)

console.log(original.address.city);            // 'Mumbai' -- unintended side effect
```

## Shallow copy methods

```javascript
const copy1 = { ...original };                 // spread
const copy2 = Object.assign({}, original);     // Object.assign
const arrCopy = [...originalArray];             // works the same for arrays
```

## Deep copy methods

```javascript
const deepCopy = structuredClone(original);     // modern, built-in, handles most types including nested objects/arrays/Maps/Sets
// older workaround (has real limitations):
const deepCopyJson = JSON.parse(JSON.stringify(original));   // loses functions, undefined, Dates become strings, breaks on circular refs
```

```javascript
deepCopy.address.city = 'Mumbai';
console.log(original.address.city);             // 'Pune' -- unaffected, fully independent copy
```

## Guidance

Use `structuredClone()` (now widely supported) for a real deep copy rather than the old `JSON.parse(JSON.stringify(...))` trick, which silently drops functions/`undefined`/`Symbol` values and mishandles `Date`/`Map`/`Set` — know both, but prefer the native, more correct option in new code.

# null vs undefined?
@ theory | Beginner | The two "empty" values in JavaScript, when each appears naturally, and how to check for both at once. | Fundamentals

## The difference

| | `undefined` | `null` |
|---|---|---|
| Meaning | "No value has been assigned" | "Intentionally no value" (explicitly set) |
| Set by | The engine, automatically | A developer, explicitly |
| `typeof` | `'undefined'` | `'object'` (a famous, long-standing JS quirk) |

## Where `undefined` appears naturally

```javascript
let x;                       // undefined -- declared, not assigned
function f(a) { return a; }
f();                          // undefined -- missing argument
const obj = {};
obj.missingKey;               // undefined -- property doesn't exist
function noReturn() {}
noReturn();                   // undefined -- no explicit return value
```

## Where `null` is used deliberately

```javascript
let user = null;              // "explicitly no user yet", a deliberate choice by the programmer
function findUser(id) {
  return users.find((u) => u.id === id) || null;   // explicitly signal "not found"
}
```

## Checking for both at once

```javascript
if (value == null) { ... }            // true for BOTH null and undefined (loose equality's one common accepted use)
if (value === null || value === undefined) { ... }   // the explicit, strict equivalent
```

## Guidance

Let `undefined` represent the engine's "not assigned/not provided" state, and reserve `null` for your own code's deliberate "no value" signal — mixing the two inconsistently makes it unclear whether an absence was intentional.

# var scope vs let/const block scope and the temporal dead zone?
@ theory | Intermediate | Why var leaks out of blocks but let/const don't, and the TDZ period where let/const exist but can't be accessed. | Fundamentals

## Function scope (var) vs block scope (let/const)

```javascript
function test() {
  if (true) {
    var funcScoped = 'a';     // scoped to the whole FUNCTION
    let blockScoped = 'b';     // scoped to this IF block only
  }
  console.log(funcScoped);    // 'a' -- accessible
  console.log(blockScoped);   // ReferenceError -- not accessible outside the block
}
```

## The classic var-in-loop bug

```javascript
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log(i), 0);   // logs 3, 3, 3 -- one shared `var i` across all iterations
}
for (let j = 0; j < 3; j++) {
  setTimeout(() => console.log(j), 0);   // logs 0, 1, 2 -- `let` creates a FRESH binding per iteration
}
```

## The Temporal Dead Zone (TDZ)

```javascript
console.log(typeof x);   // ReferenceError -- NOT 'undefined'! x is in the TDZ
let x = 5;
```
`let`/`const` declarations ARE hoisted to the top of their block, but remain in an uninitialized "temporal dead zone" from the start of the block until the declaration line actually executes — accessing them in that window throws, unlike `var`, which would just silently give `undefined`.

## Why this is considered an improvement

The TDZ turns "used a variable before declaring it" from a silent `undefined` bug (hard to notice) into an immediate, loud error — one of several reasons `let`/`const` are preferred over `var` in modern JavaScript.

# IIFE — what and why?
@ theory | Intermediate | Immediately Invoked Function Expressions: creating a private scope to avoid polluting globals, and their reduced relevance after ES6 modules. | Fundamentals

## Definition

An **Immediately Invoked Function Expression** is a function defined and called in the same statement, creating its own isolated scope.

```javascript
(function() {
  var privateVar = 'only visible inside here';
  console.log('runs immediately');
})();

// arrow function version
(() => {
  console.log('also runs immediately');
})();
```

## Why they were historically important

Before ES6 modules (and `let`/`const` block scoping), every `var` and `function` declared at the top level leaked into the **global scope**, risking name collisions between different scripts loaded on the same page.

```javascript
// Without an IIFE: 'counter' pollutes the global scope
var counter = 0;

// With an IIFE: 'counter' is completely private
(function() {
  var counter = 0;
  window.increment = function() { return ++counter; };   // only the intentionally exposed API is global
})();
```

## Why they're less common now

ES6 **modules** (`import`/`export`) give each file its own scope natively, and **block-scoped `let`/`const`** reduce accidental leakage even in plain scripts — IIFEs are still occasionally seen (especially in bundled library output, or to create an async context before top-level `await` was supported), but are no longer the default pattern for scope isolation in modern code.

# map/filter/reduce — functional array methods?
@ coding | Beginner | The three core functional array operations, what each returns, and chaining them together for a data-processing pipeline. | Fundamentals

## map — transform each element, same length out

```javascript
const prices = [10, 20, 30];
const withTax = prices.map((p) => p * 1.1);   // [11, 22, 33]
```

## filter — keep elements matching a condition, possibly shorter

```javascript
const numbers = [1, 2, 3, 4, 5, 6];
const evens = numbers.filter((n) => n % 2 === 0);   // [2, 4, 6]
```

## reduce — fold the array down to a single value (of any shape)

```javascript
const total = [10, 20, 30].reduce((sum, price) => sum + price, 0);   // 60

const grouped = [
  { category: 'fruit', name: 'apple' },
  { category: 'veg', name: 'carrot' },
  { category: 'fruit', name: 'banana' }
].reduce((acc, item) => {
  (acc[item.category] ??= []).push(item.name);
  return acc;
}, {});
// { fruit: ['apple', 'banana'], veg: ['carrot'] }
```

## Chaining them for a readable pipeline

```javascript
const total = orders
  .filter((o) => o.status === 'COMPLETED')
  .map((o) => o.amount)
  .reduce((sum, amount) => sum + amount, 0);
```

## Why prefer these over a for-loop

They're **declarative** (describe *what* transformation happens, not *how* to iterate), each does one clear thing, and chaining them reads like a pipeline of data transformations — at the cost of creating intermediate arrays for `map`/`filter` (a performance consideration only for very large datasets or hot code paths).

# Destructuring and spread/rest operators?
@ coding | Beginner | Unpacking arrays/objects into variables, and the spread/rest operators that expand or collect values, with practical examples of each. | Fundamentals

## Object destructuring

```javascript
const { name, age, country = 'Unknown' } = user;   // default value if `country` is missing
const { address: { city } } = user;                 // nested destructuring
const { id, ...rest } = user;                        // rest: everything else into a new object
```

## Array destructuring

```javascript
const [first, second, , fourth] = [1, 2, 3, 4];     // skip an element with an empty slot
const [head, ...tail] = [1, 2, 3, 4];                 // head=1, tail=[2,3,4]
let a = 1, b = 2;
[a, b] = [b, a];                                       // swap without a temp variable
```

## Function parameter destructuring

```javascript
function createUser({ name, email, role = 'user' }) {   // destructure right in the signature
  return { name, email, role };
}
```

## Spread — expand an iterable into individual elements

```javascript
const combined = [...arr1, ...arr2];                   // concatenate arrays
const merged = { ...defaults, ...userOverrides };        // merge objects, later keys win
function sum(...numbers) { return numbers.reduce((a, b) => a + b, 0); }   // rest params collect args
console.log(sum(1, 2, 3, 4));                            // 10
```

## Why it matters

These make copying, merging, and extracting values **far more concise** than manual property-by-property assignment, and are now idiomatic throughout modern JavaScript and React/Redux-style immutable state updates.

# Generators and iterators?
@ coding | Advanced | Functions that can pause and resume with yield, and the iterator protocol they implement, with a lazy sequence example. | Fundamentals

## The iterator protocol

An object is **iterable** if it has a `[Symbol.iterator]` method returning an object with a `next()` method that returns `{ value, done }`.

```javascript
const range = {
  [Symbol.iterator]() {
    let current = 1;
    return {
      next: () => current <= 3 ? { value: current++, done: false } : { value: undefined, done: true }
    };
  }
};
for (const n of range) console.log(n);   // 1, 2, 3
```

## Generators — a much simpler way to write iterators

```javascript
function* range(start, end) {
  for (let i = start; i <= end; i++) {
    yield i;                     // pauses here, returns the value, resumes on the next .next() call
  }
}

for (const n of range(1, 3)) console.log(n);   // 1, 2, 3
```

## Lazy, infinite sequences

```javascript
function* naturalNumbers() {
  let n = 1;
  while (true) yield n++;        // infinite, but LAZY -- only computes what's actually consumed
}

function take(iterable, count) {
  const result = [];
  for (const value of iterable) {
    if (result.length >= count) break;
    result.push(value);
  }
  return result;
}

take(naturalNumbers(), 5);       // [1, 2, 3, 4, 5] -- never tries to compute the "whole infinite list"
```

## Why generators matter

They let you write **lazy, pausable** sequences and custom iteration logic with plain, synchronous-looking code (no manual state machine) — and they're also the mechanism `async`/`await` is conceptually built on (an async function is like a generator whose pauses are driven by promises instead of `yield` directly).

# Symbol and its use cases?
@ theory | Advanced | A unique, immutable primitive type mainly used for collision-free object keys and customizing built-in iteration behavior. | Fundamentals

## What a Symbol is

A `Symbol` is a **unique, immutable primitive value** — even two symbols created with the identical description are never equal.

```javascript
const sym1 = Symbol('id');
const sym2 = Symbol('id');
console.log(sym1 === sym2);   // false -- always unique, regardless of description
```

## Use case 1: collision-free object keys

```javascript
const LIBRARY_ID = Symbol('id');
const book = {
  title: 'JavaScript Guide',
  [LIBRARY_ID]: 'internal-tracking-id-123'   // guaranteed never to clash with a 'id' string key another library might add
};

console.log(Object.keys(book));              // ['title'] -- symbol keys are invisible to normal enumeration
console.log(book[LIBRARY_ID]);               // accessible if you have the symbol reference
```

## Use case 2: customizing built-in behavior

```javascript
class Collection {
  constructor() { this.items = [1, 2, 3]; }
  [Symbol.iterator]() {                       // makes instances usable in a for...of loop
    return this.items[Symbol.iterator]();
  }
}
for (const item of new Collection()) console.log(item);   // 1, 2, 3
```

## Why they exist

Symbols let libraries add properties to objects (metadata, internal state, protocol hooks like `Symbol.iterator`/`Symbol.asyncIterator`/`Symbol.toPrimitive`) **without any risk of colliding** with a consumer's own string-keyed properties — the uniqueness guarantee is the whole point.

# WeakMap vs Map, WeakSet vs Set?
@ theory | Advanced | Why "weak" collections allow their keys to be garbage collected, preventing memory leaks when associating data with objects you don't own the lifecycle of. | Fundamentals

## Map/Set hold strong references

```javascript
const cache = new Map();
let obj = { data: 'large payload' };
cache.set(obj, 'metadata');
obj = null;                   // the object is STILL referenced by `cache` -- never garbage collected, even though nothing else points to it
```

## WeakMap/WeakSet hold weak references

```javascript
const cache = new WeakMap();
let obj = { data: 'large payload' };
cache.set(obj, 'metadata');
obj = null;                   // now eligible for garbage collection -- WeakMap's reference doesn't prevent it
```

## Key restrictions on Weak collections

```javascript
const wm = new WeakMap();
wm.set('string key', 'value');   // TypeError -- WeakMap keys must be objects, not primitives
```
- Keys (WeakMap) / values (WeakSet) **must be objects**, never primitives.
- **Not iterable** — no `.keys()`, `.forEach()`, or `for...of`; you can't ask "what's in this WeakMap" because entries can disappear via garbage collection at any time, making enumeration meaningless.

## Why this matters: a practical use case

```javascript
const domNodeMetadata = new WeakMap();

function attachMetadata(domNode, data) {
  domNodeMetadata.set(domNode, data);
}
// if the domNode is later removed from the page and has no other references,
// it (and its metadata entry) can be garbage collected automatically -- no manual cleanup, no memory leak
```

Using a regular `Map` here would **leak memory**: every removed DOM node would stay alive forever just because the Map still referenced it as a key.

# Modules: CommonJS vs ES Modules?
@ theory | Intermediate | Node's original require/module.exports system versus the standardized import/export syntax, with key behavioral differences. | Fundamentals

## CommonJS (Node's original module system)

```javascript
// math.js
function add(a, b) { return a + b; }
module.exports = { add };

// app.js
const { add } = require('./math');
```
- **Synchronous** loading — `require()` blocks until the module is loaded.
- Dynamic by nature — `require()` can be called conditionally, anywhere in the code.

## ES Modules (the standardized, modern syntax)

```javascript
// math.js
export function add(a, b) { return a + b; }
export default function multiply(a, b) { return a * b; }

// app.js
import multiply, { add } from './math.js';
import * as math from './math.js';           // namespace import
```
- **Static** structure — imports/exports are analyzed at parse time, before any code runs (enabling tree-shaking).
- Supports **top-level `await`** and asynchronous loading natively.
- The standard for browsers and modern Node (`"type": "module"` in package.json, or `.mjs` files).

## Key behavioral differences

| | CommonJS | ES Modules |
|---|---|---|
| Loading | Synchronous | Can be asynchronous |
| `this` at the top level | `module.exports` | `undefined` |
| Tree-shaking (dead code elimination) | Hard — dynamic, can't be statically analyzed | **Easy** — static imports/exports are analyzable by bundlers |
| Circular dependencies | Returns a possibly-incomplete `module.exports` | Handled via "live bindings" — more robust |

## Practical note

Node supports both, but mixing them (requiring an ESM file from CommonJS, or vice versa) has rules and gotchas — most new projects default to ES Modules for its static analyzability and browser/bundler compatibility.

# Currying and partial application?
@ coding | Advanced | Transforming a multi-argument function into a chain of single-argument functions, and pre-filling some arguments ahead of time. | Fundamentals

## Currying — transform f(a, b, c) into f(a)(b)(c)

```javascript
function curry(fn) {
  return function curried(...args) {
    if (args.length >= fn.length) return fn(...args);
    return (...more) => curried(...args, ...more);     // keep collecting args until enough are provided
  };
}

function add3(a, b, c) { return a + b + c; }
const curriedAdd = curry(add3);

curriedAdd(1)(2)(3);       // 6
curriedAdd(1, 2)(3);       // 6 -- can also pass several at once
curriedAdd(1)(2, 3);       // 6
```

## Partial application — pre-fill some arguments, call the rest later

```javascript
function partial(fn, ...presetArgs) {
  return (...remainingArgs) => fn(...presetArgs, ...remainingArgs);
}

function greet(greeting, name) { return `${greeting}, ${name}!`; }
const sayHello = partial(greet, 'Hello');
sayHello('Asha');          // "Hello, Asha!"
```

## A practical use: building configured functions

```javascript
const multiply = (a, b) => a * b;
const double = partial(multiply, 2);
const triple = partial(multiply, 3);

[1, 2, 3].map(double);     // [2, 4, 6]
```

## Why it matters

Currying/partial application let you build **specialized, reusable functions** from a general one, and compose cleanly in functional-style pipelines — this is also exactly the mechanism behind libraries like Redux's `connect()` and many utility libraries' `.curry()` helpers.

# Memoization in JavaScript?
@ coding | Advanced | Caching a function's results by its arguments to avoid redundant expensive computation, with a generic memoize wrapper and its limits. | Fundamentals

## The idea

**Memoization** caches a pure function's result keyed by its input, so calling it again with the **same arguments** returns the cached result instantly instead of recomputing.

```javascript
function memoize(fn) {
  const cache = new Map();
  return (...args) => {
    const key = JSON.stringify(args);       // simple key for primitive/simple args
    if (cache.has(key)) return cache.get(key);
    const result = fn(...args);
    cache.set(key, result);
    return result;
  };
}

function slowSquare(n) {
  for (let i = 0; i < 1e8; i++) {}   // simulate expensive work
  return n * n;
}

const fastSquare = memoize(slowSquare);
fastSquare(5);   // slow the first time
fastSquare(5);   // instant -- served from cache
```

## Classic example: Fibonacci with memoization

```javascript
const fib = memoize((n) => (n <= 1 ? n : fib(n - 1) + fib(n - 2)));
fib(40);   // without memoization, exponential time; with it, linear
```

## Requirements and limits

- Only correct for **pure functions** — same input must always produce the same output, with no side effects.
- The cache **grows unboundedly** by default — for long-running processes, use an LRU cache or a max size/TTL instead of a plain `Map`.
- `JSON.stringify` as a cache key is simple but imperfect (doesn't distinguish object key order reliably in all edge cases, and fails for non-serializable args like functions) — for complex argument shapes, a more careful key strategy is needed.

# Error handling: try/catch/finally and custom errors?
@ coding | Intermediate | Structuring error handling with try/catch/finally, creating custom Error subclasses, and handling async errors correctly. | Fundamentals

## Basic try/catch/finally

```javascript
try {
  riskyOperation();
} catch (error) {
  console.error('Something went wrong:', error.message);
} finally {
  cleanup();            // ALWAYS runs, whether an error occurred or not
}
```

## Custom error classes

```javascript
class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
    Error.captureStackTrace?.(this, ValidationError);   // keeps the stack trace clean (V8-specific)
  }
}

function validateAge(age) {
  if (age < 0) throw new ValidationError('Age cannot be negative', 'age');
}

try {
  validateAge(-5);
} catch (error) {
  if (error instanceof ValidationError) {
    console.error(`Validation failed on ${error.field}: ${error.message}`);
  } else {
    throw error;        // re-throw anything you don't know how to handle
  }
}
```

## Async error handling

```javascript
async function fetchData() {
  try {
    const response = await fetch('/api/data');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error('Fetch failed:', error);
    throw error;         // let the caller decide what to do, or return a fallback
  }
}
```

## Common mistake: unhandled promise rejections

```javascript
async function risky() { throw new Error('boom'); }
risky();   // UNHANDLED rejection -- no .catch or try/catch around it
```
Always attach a `.catch()` or wrap an `await` in `try/catch` — an unhandled rejection crashes a Node process (depending on configuration) or silently fails in the browser with just a console warning.

# Immutability patterns in JS?
@ coding | Intermediate | Object.freeze, spread-based updates, and why true deep immutability needs extra care or a dedicated library. | Fundamentals

## Object.freeze — shallow immutability

```javascript
const config = Object.freeze({ apiUrl: '/api', retries: 3 });
config.retries = 5;              // silently fails (throws in strict mode)
console.log(config.retries);      // still 3

const nested = Object.freeze({ a: { b: 1 } });
nested.a.b = 2;                   // WORKS -- freeze is SHALLOW, nested objects aren't frozen
console.log(nested.a.b);          // 2
```

## Deep freeze (manual)

```javascript
function deepFreeze(obj) {
  Object.values(obj).forEach((value) => {
    if (typeof value === 'object' && value !== null) deepFreeze(value);
  });
  return Object.freeze(obj);
}
```

## Immutable updates with spread (the common pattern, especially in React/Redux)

```javascript
const state = { user: { name: 'Asha' }, count: 0 };

const newState = { ...state, count: state.count + 1 };           // shallow update, new top-level object
const newUserState = { ...state, user: { ...state.user, name: 'Ben' } };   // update nested, still spreading each level
```

## Why immutability matters

- Enables **reference-equality checks** (`prevState !== newState`) to cheaply detect "did anything change" — exactly what React's `memo`/`PureComponent` and Redux rely on.
- Eliminates a whole class of bugs from **accidental shared-reference mutation** (two parts of the code holding the "same" object, one mutating it unexpectedly affecting the other).

## For deeply nested state

Manually spreading several levels deep gets unwieldy — libraries like **Immer** let you write code that *looks* mutable while producing a correctly immutable result underneath (the same trick Redux Toolkit uses internally).

# typeof vs instanceof?
@ coding | Beginner | Checking a primitive's type tag versus checking an object's prototype chain membership, with the quirks of each. | Fundamentals

## typeof — checks the primitive type

```javascript
typeof 42;              // 'number'
typeof 'hello';          // 'string'
typeof true;             // 'boolean'
typeof undefined;        // 'undefined'
typeof Symbol();          // 'symbol'
typeof function(){};      // 'function'
typeof {};                // 'object'
typeof [];                 // 'object' -- arrays are NOT distinguished from plain objects by typeof!
typeof null;               // 'object' -- a famous, long-standing JS bug, kept for backward compatibility
```

## instanceof — checks the prototype chain

```javascript
[] instanceof Array;           // true
[] instanceof Object;          // true -- Array.prototype's chain includes Object.prototype
function Dog() {}
new Dog() instanceof Dog;       // true
new Dog() instanceof Object;    // true

42 instanceof Number;           // false -- primitives are NOT instances (only boxed Number objects are)
```

## Distinguishing arrays from plain objects properly

```javascript
Array.isArray([]);       // true -- the correct, reliable way (works even across different realms/iframes, unlike instanceof)
Array.isArray({});        // false
```

## Guidance

Use `typeof` for primitives and to check "is this a function", use `Array.isArray()` specifically for arrays (never `typeof` or `instanceof Array` across iframe/worker boundaries, where `instanceof` can give false negatives), and use `instanceof` for checking custom class instances within the same realm.

# The `new` keyword — what happens under the hood?
@ theory | Advanced | The four steps `new` performs: creating an object, linking its prototype, binding `this`, and handling the return value. | Fundamentals

## The four steps of `new Foo(args)`

```javascript
function Foo(name) {
  this.name = name;
}
Foo.prototype.greet = function() { return `Hi, I'm ${this.name}`; };

const instance = new Foo('Asha');
```

Equivalent manual steps:

```javascript
// 1. Create a brand-new, empty object
const obj = {};

// 2. Link its prototype to the constructor's .prototype
Object.setPrototypeOf(obj, Foo.prototype);

// 3. Call the constructor function with `this` bound to the new object
const result = Foo.call(obj, 'Asha');

// 4. If the constructor explicitly returns an OBJECT, use that instead; otherwise use the new object
const instance = (typeof result === 'object' && result !== null) ? result : obj;
```

## The return-value quirk

```javascript
function Weird() {
  this.a = 1;
  return { b: 2 };          // returning an OBJECT overrides the newly-created instance
}
new Weird();                 // { b: 2 } -- NOT { a: 1 }!

function Normal() {
  this.a = 1;
  return 42;                 // returning a PRIMITIVE is ignored
}
new Normal();                 // Normal { a: 1 } -- the primitive return is discarded
```

## Forgetting `new`

```javascript
function Foo(name) { this.name = name; }
const oops = Foo('Asha');    // called WITHOUT new: `this` is undefined/global, no new object created
console.log(oops);            // undefined -- the function didn't return anything explicitly
```
This is one reason `class` syntax is an improvement: calling a class constructor without `new` throws a clear `TypeError` immediately, instead of silently producing a broken result.

# Web APIs vs the JS engine — what does the browser provide vs the engine?
@ theory | Advanced | Separating what V8/SpiderMonkey (the JS engine) implements from what the browser/Node runtime provides around it, like setTimeout and fetch. | Fundamentals

## The split

**JavaScript, the language** (specified by ECMAScript) only defines things like variables, functions, objects, `Promise`, `Array` — pure computation, with no concept of a DOM, a network, or a clock of its own.

```javascript
// Pure ECMAScript (would work the same in ANY JS engine, even one with no browser/Node around it)
const arr = [1, 2, 3].map((x) => x * 2);
class Foo {}
async function f() { return 1; }
```

**Everything else** — `setTimeout`, `fetch`, the DOM (`document`, `window`), `console.log`, file system access — is provided by the **host environment** (the browser or Node.js), not by the JavaScript engine itself.

```javascript
setTimeout(() => {}, 1000);    // NOT part of JavaScript the language -- a Web API (browser) / timer API (Node)
fetch('/api/data');             // a Web API, not a language feature
document.querySelector('div');  // the DOM API, provided by the BROWSER specifically
console.log('hi');               // provided by the host environment, not the ECMAScript spec
```

## Why this distinction matters for the event loop

```text
JS Engine (V8): call stack, executes synchronous JS and microtasks (Promise callbacks)
Browser/Node runtime: provides setTimeout, fetch, DOM events -- hands completed async work back to the engine via the task queue
```

`setTimeout`'s timer itself is managed by the **browser/Node**, not the JS engine — once the timer expires, the runtime queues the callback as a macrotask for the engine's event loop to eventually pick up and run on the call stack.

## Practical implication

This is why the **same JavaScript language** (via V8) powers both browsers and Node.js, while `document`/`window` only exist in a browser and `fs`/`process` only exist in Node — they're host-provided APIs layered on top of the shared language engine, not part of JavaScript itself.
