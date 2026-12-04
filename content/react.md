# What is the Virtual DOM and how does reconciliation work?
@ theory | Intermediate | Why React keeps an in-memory tree, the diffing heuristics and the role of keys.

![React virtual DOM update cycle](diagram:react-vdom)

## Idea

Touching the real DOM is slow (layout and paint). React keeps a **lightweight JavaScript tree** (the Virtual DOM) describing the UI. When state changes:

1. React **re-renders** the component functions to produce a *new* virtual tree.
2. It **diffs** the new tree against the previous one (**reconciliation**).
3. It applies only the **minimal set of changes** to the real DOM in a batch (**commit phase**).

A general tree diff is O(n³); React uses two heuristics to get **O(n)**:

- Elements of **different types** produce different trees – React tears down the old subtree and builds a new one.
- **Keys** identify which children in a list are the same between renders.

## Why keys matter

```jsx
// Good: stable, unique ids
{todos.map(t => <TodoItem key={t.id} todo={t} />)}

// Bad: index as key breaks when items are inserted, removed or reordered –
// state (like an input's text) sticks to the wrong row
{todos.map((t, i) => <TodoItem key={i} todo={t} />)}
```

## Fiber

Since React 16 the reconciler is **Fiber**: rendering is split into small units that can be paused, prioritised and resumed. This powers concurrent features (`useTransition`, `useDeferredValue`, Suspense) so urgent updates like typing aren't blocked by heavy renders.

## Common misconceptions

- "Virtual DOM is always faster than the DOM" – no; it's a trade-off that keeps declarative code fast *enough*.
- Re-rendering ≠ updating the DOM. A component can re-render without a single DOM mutation.
- A parent re-rendering re-renders its children by default (unless memoised).

# Explain useState and useEffect – including the dependency array and cleanup
@ theory | Beginner | Rules of hooks, stale closures, effect timing and the most common mistakes.

## useState

```jsx
const [count, setCount] = useState(0);

setCount(count + 1);          // uses the value captured by this render
setCount(c => c + 1);         // functional update – always uses the latest state
```

State updates are **asynchronous and batched**; the new value is visible on the *next render*. State must be updated **immutably** (`setItems([...items, x])`), never `items.push(x)`.

## useEffect

Runs **after render** to synchronise with something outside React (network, subscriptions, timers, DOM APIs).

```jsx
useEffect(() => {
  const id = setInterval(() => setSeconds(s => s + 1), 1000);
  return () => clearInterval(id);        // cleanup: runs before the next effect and on unmount
}, []);                                   // dependency array
```

| Dependency array | Runs |
|---|---|
| omitted | After **every** render |
| `[]` | Once after mount |
| `[a, b]` | After mount and whenever `a` or `b` changes |

## Rules of Hooks

1. Call hooks only at the **top level** (not in loops, conditions or nested functions).
2. Call them only from function components or custom hooks.

React relies on the *call order* to match state to hooks.

## Common mistakes

- **Stale closure** – an effect with `[]` that reads `count` always sees the initial value. Add it to deps or use the functional updater.
- **Missing dependencies** – use the `react-hooks/exhaustive-deps` lint rule.
- **Infinite loop** – setting state inside an effect that depends on that state, or passing a new object/array literal as a dependency each render.
- **Unnecessary effects** – derive values during render instead (`const full = first + ' ' + last`) and handle user actions in event handlers.
- In development **StrictMode** mounts, unmounts and remounts components to expose missing cleanups.

# useMemo, useCallback and React.memo – when should you use them?
@ theory | Intermediate | Referential equality, avoiding wasted renders and why premature memoisation hurts.

## The problem

Every render creates new object, array and function identities. A memoised child receiving `onSave={() => …}` sees a *different* prop each time and re-renders anyway.

## The three tools

| Tool | What it caches | Use for |
|---|---|---|
| `React.memo(Component)` | The rendered output – skips re-render if props are shallow-equal | Expensive child components |
| `useMemo(() => value, deps)` | A **computed value** | Heavy calculations, stable object/array props |
| `useCallback(fn, deps)` | A **function identity** (`useMemo(() => fn)`) | Callbacks passed to memoised children or used in effect deps |

```jsx
const Row = React.memo(function Row({ item, onSelect }) {
  console.log('render', item.id);
  return <li onClick={() => onSelect(item.id)}>{item.name}</li>;
});

function List({ items }) {
  const [selected, setSelected] = useState(null);

  const sorted = useMemo(
    () => [...items].sort((a, b) => a.name.localeCompare(b.name)),
    [items]
  );
  const handleSelect = useCallback(id => setSelected(id), []);   // stable identity

  return <ul>{sorted.map(i => <Row key={i.id} item={i} onSelect={handleSelect} />)}</ul>;
}
```

## When NOT to use them

Memoisation has a cost (memory + comparison). **Measure first** with the React DevTools Profiler. Typical fixes that don't need it: move state down, lift expensive content up as `children`, or split the component. The **React Compiler** can add memoisation automatically.

## Other performance tools

Code splitting (`React.lazy` + `Suspense`), list virtualisation (`react-window`), `useTransition` for non-urgent updates, avoiding anonymous object props in hot paths.

# Context API vs Redux – how do you manage state in React?
@ theory | Intermediate | Local, lifted, context, and external stores, and how to choose.

## Kinds of state

1. **Local UI state** – `useState` / `useReducer` inside a component.
2. **Lifted state** – move to the nearest common parent and pass props.
3. **Shared / global client state** – theme, auth user, cart → Context or a store.
4. **Server state** – cached remote data → use **TanStack Query** / SWR, *not* Redux.
5. **URL state** – filters and pagination belong in the query string.

## Context

```jsx
const ThemeContext = createContext('light');

function App() {
  const [theme, setTheme] = useState('light');
  const value = useMemo(() => ({ theme, setTheme }), [theme]);   // stable value
  return <ThemeContext.Provider value={value}><Page /></ThemeContext.Provider>;
}

const { theme } = useContext(ThemeContext);   // any descendant
```

Context avoids **prop drilling**, but **every consumer re-renders** whenever the value changes, so it suits rarely-changing data. Split contexts by concern.

## Redux Toolkit

A predictable store: a single state tree changed only by dispatching **actions** handled by pure **reducers**. RTK removes boilerplate:

```jsx
const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] },
  reducers: {
    added: (state, action) => { state.items.push(action.payload); },   // Immer allows "mutation"
    removed: (state, action) => { state.items = state.items.filter(i => i.id !== action.payload); },
  },
});
```

| | Context + useReducer | Redux Toolkit / Zustand |
|---|---|---|
| Setup | None | Library |
| Re-render control | Coarse | Fine-grained selectors |
| DevTools / middleware | No | Yes (time travel, thunks) |
| Best for | Small/medium shared state | Large apps, complex flows |

# Controlled vs uncontrolled components and lifting state up
@ theory | Beginner | Who owns the form value – React state or the DOM – and when each is appropriate.

## Controlled component

React state is the **single source of truth**; the input displays `value` and reports changes via `onChange`.

```jsx
function NameForm() {
  const [name, setName] = useState('');
  return (
    <form onSubmit={e => { e.preventDefault(); save(name); }}>
      <input value={name} onChange={e => setName(e.target.value)} />
      <button disabled={!name.trim()}>Save</button>
    </form>
  );
}
```

Pros: instant validation, formatting, conditional UI. Cons: re-renders on every keystroke (usually fine).

## Uncontrolled component

The DOM keeps the value; you read it when needed through a **ref** or `FormData`.

```jsx
function Upload() {
  const fileRef = useRef(null);
  return <input type="file" ref={fileRef} onChange={() => console.log(fileRef.current.files[0])} />;
}
```

`<input type="file">` is always uncontrolled. Libraries such as **React Hook Form** use uncontrolled inputs for performance.

## Lifting state up

When two siblings need the same data, move the state to their closest common parent and pass value + setter down. If many levels are involved, use context or a store.

## Props vs state

| Props | State |
|---|---|
| Passed from the parent, **read-only** | Owned by the component, changeable |
| Changing them re-renders the child | Setting it re-renders the component |

# Coding: Write a useDebounce custom hook and a debounced search
@ coding | Intermediate | A reusable hook with cleanup, used to avoid firing an API call on every keystroke.

## The hook

```jsx
import { useEffect, useState } from 'react';

export function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);          // reset the timer if value changes again
  }, [value, delay]);

  return debounced;
}
```

## Using it

```jsx
function Search() {
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query, 400);
  const [results, setResults] = useState([]);

  useEffect(() => {
    if (debounced.length < 2) { setResults([]); return; }
    const controller = new AbortController();

    fetch(`/api/search?q=${encodeURIComponent(debounced)}`, { signal: controller.signal })
      .then(r => r.json())
      .then(setResults)
      .catch(e => { if (e.name !== 'AbortError') console.error(e); });

    return () => controller.abort();         // cancel the in-flight request
  }, [debounced]);

  return (
    <>
      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search…" />
      <ul>{results.map(r => <li key={r.id}>{r.title}</li>)}</ul>
    </>
  );
}
```

## Why this design

- The input stays responsive (controlled by `query`), while the **API call is driven by the debounced value**.
- Cleanup on every change prevents the old timeout from firing.
- `AbortController` avoids **race conditions** where an older, slower response overwrites a newer one.

## Related: throttle vs debounce

**Debounce** waits until activity stops (search box, resize end). **Throttle** allows at most one call per interval (scroll handlers).

# Coding: Fetch data with a reusable useFetch hook (loading, error, cancel)
@ coding | Intermediate | Handling loading/error states, request cancellation and avoiding setState after unmount.

```jsx
import { useEffect, useReducer } from 'react';

function reducer(state, action) {
  switch (action.type) {
    case 'start':   return { data: null, loading: true, error: null };
    case 'success': return { data: action.data, loading: false, error: null };
    case 'error':   return { data: null, loading: false, error: action.error };
    default: return state;
  }
}

export function useFetch(url) {
  const [state, dispatch] = useReducer(reducer, { data: null, loading: true, error: null });

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: 'start' });

    fetch(url, { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => dispatch({ type: 'success', data }))
      .catch(error => {
        if (error.name !== 'AbortError') dispatch({ type: 'error', error: error.message });
      });

    return () => controller.abort();
  }, [url]);

  return state;
}
```

## Usage

```jsx
function UserProfile({ id }) {
  const { data, loading, error } = useFetch(`/api/users/${id}`);

  if (loading) return <p>Loading…</p>;
  if (error)   return <p role="alert">Failed: {error}</p>;
  return <h2>{data.name}</h2>;
}
```

## What interviewers look for

1. `fetch` does **not** reject on 404/500 – you must check `res.ok`.
2. Handling **all three states** (loading, error, data).
3. **Cleanup** with `AbortController` when `url` changes or the component unmounts.
4. `useReducer` makes related state transitions atomic (no `loading=false` with stale `data`).

In real projects prefer **TanStack Query**, which adds caching, retries, deduplication, background refetching and pagination out of the box.

# What is JSX and how is it compiled?
@ theory | Beginner | The syntax extension that lets you write markup in JavaScript, and what it actually compiles down to (React.createElement / the jsx runtime). | Core Concepts

## What it is

**JSX** is a syntax extension that lets you write HTML-like markup inside JavaScript. It isn't understood by browsers directly — a compiler (Babel, SWC, esbuild) transforms it into plain function calls.

```jsx
const element = <h1 className="title">Hello, {name}!</h1>;
```

compiles to (classic runtime):

```javascript
const element = React.createElement('h1', { className: 'title' }, 'Hello, ', name, '!');
```

or, with the modern **automatic JSX runtime** (React 17+, no `import React` needed just to use JSX):

```javascript
import { jsx as _jsx } from 'react/jsx-runtime';
const element = _jsx('h1', { className: 'title', children: ['Hello, ', name, '!'] });
```

## Key facts

- Each JSX call returns a plain JavaScript object (a React element) describing what should be on screen — not actual DOM.
- Expressions go in `{ }`; JSX attributes use `camelCase` (`className`, `onClick`) because they map to DOM properties, not HTML attribute names.
- A component must return a **single root** (or a `<>Fragment</>`), because `createElement` returns one object.

# Functional vs class components?
@ theory | Beginner | Why hooks made function components the default, and the few things only class components still do (error boundaries). | Core Concepts

## Comparison

| | Function components | Class components |
|---|---|---|
| State | `useState`/`useReducer` | `this.state` + `this.setState` |
| Lifecycle | `useEffect` and friends | `componentDidMount`, `componentDidUpdate`, `componentWillUnmount` |
| `this` binding issues | None | Common source of bugs (`this.handleClick.bind(this)`) |
| Code reuse | Custom hooks | Higher-order components / render props (more boilerplate) |
| Current recommendation | **Default choice** | Legacy / one remaining use case |

```jsx
// function component
function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
}

// equivalent class component
class Counter extends React.Component {
  state = { count: 0 };
  render() {
    return <button onClick={() => this.setState({ count: this.state.count + 1 })}>{this.state.count}</button>;
  }
}
```

## The one thing class components still do

**Error boundaries** (`componentDidCatch`/`getDerivedStateFromError`) have no hook equivalent yet, so a small class component is still used for that specific purpose even in an otherwise all-functional codebase.

# What is the Fiber architecture?
@ theory | Advanced | React's internal reconciliation engine that enables interruptible, priority-based rendering, replacing the old synchronous stack reconciler. | Core Concepts

## The problem it solves

React's original ("stack") reconciler rendered the whole component tree **synchronously, top to bottom, with no way to pause** — a large update could block the main thread long enough to make the UI feel janky (dropped keystrokes, missed animation frames).

## What Fiber is

**Fiber** (React 16+) is a reimplementation of the reconciler as a **linked-list-like tree of units of work** ("fibers"), where each fiber represents a component instance and can be processed, paused, resumed or abandoned independently.

```text
Fiber node ≈ { type, props, stateNode, child, sibling, return, alternate, ... }
```

## What it enables

- **Interruptible rendering**: React can pause work to let the browser handle a higher-priority event (user input), then resume.
- **Priority-based scheduling**: urgent updates (typing) can jump ahead of less urgent ones (loading a big list).
- **Concurrent features** built on top: `startTransition`, `useDeferredValue`, Suspense for data fetching.
- **Two phases**: a "render" phase (can be paused/discarded, builds the work-in-progress tree) and a "commit" phase (synchronous, applies DOM changes) — only the render phase is interruptible.

Most app code never touches Fiber directly, but it's the mechanism that makes Concurrent React possible.

# Reconciliation and keys — why keys matter?
@ coding | Intermediate | How React diffs two render trees, why list items need a stable key, and the bugs that show up when index is used as a key. | Core Concepts

## Reconciliation

When state changes, React builds a new element tree and **diffs** it against the previous one (not the real DOM) to compute the minimal set of DOM operations needed. Two heuristics make this fast: different element **types** at the same position mean "replace the subtree"; same type means "update props/children in place".

## Why keys matter for lists

Without a `key`, React matches list children **by position**. If you reorder, insert or remove items, React may update the wrong DOM node's state/content instead of actually moving it.

```jsx
{items.map((item) => <ListItem key={item.id} item={item} />)}   // stable key: id
```

## The index-as-key trap

```jsx
{items.map((item, i) => <ListItem key={i} item={item} />)}   // breaks on reorder/insert/remove
```

If item order changes, React still thinks "position 0 is the same component as before" and may:
- Preserve the **wrong** internal state (an input's typed value appears on the wrong row after a delete).
- Do unnecessary re-renders or skip necessary ones.

## Rule

Always key by a **stable, unique identifier** from your data (a database id), never by array index, unless the list is static and never reorders/filters.

# useRef — what is it used for?
@ coding | Beginner | A mutable box that persists across renders without causing re-renders, used for DOM access and for values that shouldn't trigger a re-render. | Hooks

## Two uses

### 1. Accessing a DOM node

```jsx
function SearchBox() {
  const inputRef = useRef(null);
  useEffect(() => { inputRef.current.focus(); }, []);
  return <input ref={inputRef} />;
}
```

### 2. A mutable value that survives re-renders, without causing one

```jsx
function Timer() {
  const intervalId = useRef(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    intervalId.current = setInterval(() => setCount((c) => c + 1), 1000);
    return () => clearInterval(intervalId.current);
  }, []);

  return <p>{count}</p>;
}
```

## Key facts

- `ref.current` can be mutated **directly** — unlike state, changing it does **not** trigger a re-render.
- Useful for: DOM references, storing a previous value, a timer/interval id, tracking "is this the first render", or any value a callback needs without wanting to re-run effects when it changes.
- Don't read/write `ref.current` during rendering for anything that affects output — that defeats React's render model; reserve it for effects and event handlers.

# useReducer vs useState?
@ theory | Intermediate | When a reducer scales better than individual state setters: complex state shapes, multiple related updates, and testable transition logic. | Hooks

## When useState is enough

Independent pieces of simple state (`isOpen`, `name`, `count`) — `useState` is simpler and more direct.

## When useReducer is better

- **Several related state fields** that change together in response to the same actions.
- **State transitions with logic** worth testing in isolation (a form wizard, a shopping cart).
- Needing the **same update logic** from many places (pass `dispatch` down instead of several different setter callbacks).

```jsx
function reducer(state, action) {
  switch (action.type) {
    case 'add':    return { ...state, items: [...state.items, action.item] };
    case 'remove': return { ...state, items: state.items.filter((i) => i.id !== action.id) };
    case 'clear':  return { ...state, items: [] };
    default: throw new Error(`Unknown action: ${action.type}`);
  }
}

function Cart() {
  const [state, dispatch] = useReducer(reducer, { items: [] });
  return (
    <button onClick={() => dispatch({ type: 'add', item: newItem })}>Add</button>
  );
}
```

## Benefits

The reducer function is **pure and standalone** — testable with plain `expect(reducer(state, action)).toEqual(...)`, no component rendering required. It also decouples "what happened" (the action) from "how state changes" (the reducer), similar to Redux but local to one component (and `useReducer` + Context is a lightweight substitute for Redux in many apps).

# useLayoutEffect vs useEffect?
@ theory | Advanced | The timing difference — before vs after the browser paints — and the narrow cases where layout effect avoids a visible flicker. | Hooks

## Timing

| | `useEffect` | `useLayoutEffect` |
|---|---|---|
| Runs | **After** the browser paints the screen | **Before** the browser paints, synchronously after DOM mutations |
| Blocks paint | No | Yes |
| Typical use | Data fetching, subscriptions, logging — the vast majority of effects | Measuring/mutating the DOM when the result must be visible in the **same** frame |

## The flicker problem useLayoutEffect solves

```jsx
function Tooltip({ targetRef }) {
  const [position, setPosition] = useState(null);

  useEffect(() => {                          // WRONG for this case: paints once at (0,0), then jumps
    setPosition(computePositionFrom(targetRef.current));
  }, []);

  useLayoutEffect(() => {                    // RIGHT: measures and repositions before the browser paints
    setPosition(computePositionFrom(targetRef.current));
  }, []);

  return <div style={{ top: position?.top }}>Tooltip</div>;
}
```

With `useEffect`, the tooltip could flash briefly at its wrong initial position before snapping to the correct one. `useLayoutEffect` avoids that visible jump because it runs — and can trigger a synchronous re-render — before the browser ever shows the first position.

## Guidance

Default to `useEffect`. Reach for `useLayoutEffect` only for DOM measurement/mutation that must be reflected before paint (tooltips, animations, scroll position); it blocks the browser so overusing it hurts performance.

# Rules of Hooks — why can't hooks be conditional?
@ theory | Intermediate | The call-order dependency hooks rely on, what breaks when a hook is called conditionally, and the ESLint rule that catches it. | Hooks

## The rule

Hooks must be called **in the same order, every render**, and only at the **top level** of a component or custom hook — never inside conditions, loops, or nested functions.

```jsx
// WRONG
function Profile({ user }) {
  if (user) {
    const [name, setName] = useState(user.name);   // sometimes called, sometimes not
  }
  const [age, setAge] = useState(0);
}
```

## Why it matters: how hooks are implemented

React doesn't track hooks by name — it keeps an **ordered list** per component instance (a linked list in the fiber) and matches each `useState`/`useEffect` call to its slot **by call order** across renders. If a hook is skipped on some renders, every hook *after* it shifts into the wrong slot, and React reads/writes the wrong state.

```jsx
// CORRECT: always call the hook, make the logic conditional instead
function Profile({ user }) {
  const [name, setName] = useState(user?.name ?? '');
  const [age, setAge] = useState(0);
  if (!user) return null;
  // ...
}
```

## Enforcement

The `eslint-plugin-react-hooks` `rules-of-hooks` rule catches violations at lint time — nearly every production React setup enables it, because the bugs it prevents are subtle and hard to debug from a stack trace alone.

# What causes unnecessary re-renders and how do you prevent them?
@ theory | Advanced | Common causes — new object/function references, context value changes, parent re-renders — and the fixes: memo, useMemo, useCallback, splitting context. | Hooks

## Common causes

| Cause | Example |
|---|---|
| **New object/array/function literal each render** | `<Child config={{ a: 1 }} />` — a new object every render, even if contents are identical |
| **Parent re-renders** | Every child re-renders by default when its parent does, regardless of whether its own props changed |
| **Context value changes** | Every consumer of a Context re-renders whenever the provided value's reference changes, even if they only read one unrelated field |
| **Inline event handlers** | `<Child onClick={() => doThing(id)} />` defeats `React.memo` on `Child`, since the prop is a new function every time |

## Fixes

```jsx
const Row = React.memo(function Row({ item, onSelect }) {   // skip re-render if props are shallow-equal
  return <li onClick={() => onSelect(item.id)}>{item.name}</li>;
});

function List({ items }) {
  const handleSelect = useCallback((id) => setSelected(id), []);   // stable function reference
  const style = useMemo(() => ({ padding: 8 }), []);                // stable object reference
  return items.map((item) => <Row key={item.id} item={item} onSelect={handleSelect} />);
}
```

## Also consider

- Splitting one large Context into several smaller ones, so a consumer only re-renders for the slice it actually reads.
- Moving state **down** to the component that needs it, instead of lifting it higher than necessary.
- Profiling with **React DevTools Profiler** before optimizing — memoizing everything has its own cost and can make code harder to read for no measurable benefit.

# Props drilling — what is it and what are the solutions?
@ theory | Intermediate | Passing data through many layers of components that don't need it, and the three common fixes: composition, Context, and state libraries. | Core Concepts

## The problem

**Prop drilling** is passing a prop through several intermediate components that don't use it themselves, just to get it to a deeply nested child.

```jsx
<App user={user}>
  <Layout user={user}>
    <Sidebar user={user}>
      <UserMenu user={user} />   {/* only this one actually needs it */}
    </Sidebar>
  </Layout>
</App>
```

## Fix 1: Composition (pass components, not just data)

```jsx
<Layout sidebar={<Sidebar userMenu={<UserMenu user={user} />} />} />
```
Intermediate components forward `children`/slots without knowing about `user` at all.

## Fix 2: Context

```jsx
const UserContext = createContext(null);
<UserContext.Provider value={user}><Layout /></UserContext.Provider>
// deep inside: const user = useContext(UserContext);
```

## Fix 3: A state management library

Redux, Zustand or Jotai let any component read shared state directly, without threading it through the tree at all — most useful once several unrelated subtrees need the same data.

## Guidance

Prop drilling two or three levels is often fine and more explicit than Context. Reach for Context (or a library) when the nesting gets deep or the data is needed in many unrelated branches of the tree.

# Context API deep dive — performance pitfalls?
@ coding | Advanced | How Context re-renders every consumer on value change, why memoizing the provider value matters, and splitting context to limit the blast radius. | Core Concepts

## The pitfall

**Every** component that calls `useContext(MyContext)` re-renders whenever the provider's `value` prop gets a **new reference** — even if the component only cares about one field that didn't actually change.

```jsx
function App() {
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState('light');

  // WRONG: a new object every render -> every consumer re-renders on ANY state change in App
  return (
    <AppContext.Provider value={{ user, theme, setTheme }}>
      <Dashboard />
    </AppContext.Provider>
  );
}
```

## Fix 1: memoize the value

```jsx
const value = useMemo(() => ({ user, theme, setTheme }), [user, theme]);
```

## Fix 2: split into separate contexts

```jsx
<UserContext.Provider value={user}>
  <ThemeContext.Provider value={theme}>
    <Dashboard />                    {/* a theme-only consumer won't re-render when user changes */}
  </ThemeContext.Provider>
</UserContext.Provider>
```

## Fix 3: don't use Context for high-frequency updates

Context isn't optimized for values that change on every keystroke or animation frame — a dedicated state library (which can use selectors to subscribe to just a slice) usually fits that case better.

## Rule of thumb

Context is a **dependency-injection mechanism**, not a performance-optimized state store — treat frequent, fine-grained updates as a sign to look at Zustand/Redux/Jotai instead.

# Redux core concepts: store, actions, reducers?
@ theory | Intermediate | The three principles of Redux and the unidirectional data flow, with a minimal store/action/reducer example. | State Management

## Three principles

1. **Single source of truth** — the whole app state lives in one store (a plain object tree).
2. **State is read-only** — the only way to change it is to dispatch an **action** describing what happened.
3. **Changes are made with pure functions** — **reducers** take `(state, action)` and return a new state, never mutating the old one.

```javascript
// action
const increment = () => ({ type: 'counter/increment' });

// reducer: pure function
function counterReducer(state = { value: 0 }, action) {
  switch (action.type) {
    case 'counter/increment': return { value: state.value + 1 };
    default: return state;
  }
}

// store
const store = createStore(counterReducer);
store.dispatch(increment());
console.log(store.getState());   // { value: 1 }
```

## In a React app

```jsx
<Provider store={store}>
  <App />
</Provider>

function Counter() {
  const value = useSelector((state) => state.value);
  const dispatch = useDispatch();
  return <button onClick={() => dispatch(increment())}>{value}</button>;
}
```

The unidirectional flow (dispatch → reducer → new state → re-render) makes state changes traceable and, with Redux DevTools, replayable step by step.

# Redux Toolkit — why use it over plain Redux?
@ theory | Intermediate | How RTK removes the usual Redux boilerplate: createSlice, built-in Immer, and configureStore's sane defaults. | State Management

## The problem with "plain" Redux

Classic Redux requires hand-written action type constants, action creators, and reducers with manual immutable-update spreading — a lot of boilerplate for simple state changes, and an easy place to accidentally mutate state.

## Redux Toolkit's fix: createSlice

```javascript
const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] },
  reducers: {
    addItem(state, action) { state.items.push(action.payload); },     // looks like mutation...
    removeItem(state, action) { state.items = state.items.filter((i) => i.id !== action.payload); }
  }
});

export const { addItem, removeItem } = cartSlice.actions;    // action creators generated for free
export default cartSlice.reducer;
```

That `state.items.push(...)` is safe because RTK uses **Immer** under the hood: you write code that *looks* mutable, and Immer produces a correctly immutable update behind the scenes.

## Other RTK conveniences

```javascript
const store = configureStore({ reducer: { cart: cartSlice.reducer } });   // DevTools + thunk middleware included
```

- `configureStore` wires up Redux DevTools and the thunk middleware automatically.
- `createAsyncThunk` standardizes async action patterns (pending/fulfilled/rejected).
- **RTK Query** (a data-fetching layer built on top) often replaces hand-written thunks for API calls entirely.

RTK is now the officially recommended way to write Redux — "plain Redux" boilerplate is mostly a thing of the past.

# Redux middleware — redux-thunk vs redux-saga?
@ theory | Advanced | Two approaches to side effects in Redux: simple async functions versus generator-based effect orchestration, with trade-offs. | State Management

## Why middleware exists

Reducers must be **pure** — no API calls, no side effects. Middleware sits between `dispatch` and the reducer to handle **async logic and side effects** before a plain action reaches the store.

## redux-thunk — simplest option

Lets an action creator return a **function** instead of a plain object; that function receives `dispatch`/`getState`.

```javascript
const fetchUser = (id) => async (dispatch) => {
  dispatch({ type: 'user/loading' });
  try {
    const user = await api.getUser(id);
    dispatch({ type: 'user/loaded', payload: user });
  } catch (err) {
    dispatch({ type: 'user/error', payload: err.message });
  }
};
```

## redux-saga — generator-based effect orchestration

```javascript
function* fetchUserSaga(action) {
  try {
    const user = yield call(api.getUser, action.payload.id);
    yield put({ type: 'user/loaded', payload: user });
  } catch (err) {
    yield put({ type: 'user/error', payload: err.message });
  }
}
function* rootSaga() { yield takeEvery('user/fetch', fetchUserSaga); }
```

## Comparison

| | Thunk | Saga |
|---|---|---|
| Learning curve | Low (just async functions) | Higher (generators, effect creators) |
| Testability | Harder (mocking `fetch`/promises) | Easier (effects are plain descriptions, assert without mocking) |
| Complex flows (cancel, debounce, race several calls) | Awkward | Built-in effects (`takeLatest`, `debounce`, `race`, `cancel`) |

## Guidance

Thunks cover most apps' needs simply. Reach for sagas specifically when you need **complex orchestration** — cancellation, debouncing a stream of actions, coordinating multiple concurrent async flows — that thunks make clumsy.

# Zustand, Recoil, Jotai — alternatives to Redux?
@ theory | Intermediate | Lighter-weight state libraries that trade Redux's structure for less boilerplate, with a short Zustand and Jotai example. | State Management

## Why alternatives exist

Redux's strict unidirectional flow is valuable at scale but adds ceremony (actions, reducers, providers) that feels heavy for simpler shared state. Several libraries offer a middle ground.

## Zustand — a minimal store, no boilerplate, no Provider needed

```javascript
const useCartStore = create((set) => ({
  items: [],
  addItem: (item) => set((state) => ({ items: [...state.items, item] })),
}));

function Cart() {
  const items = useCartStore((state) => state.items);     // selector: only re-renders if items changes
  const addItem = useCartStore((state) => state.addItem);
  return <button onClick={() => addItem(newItem)}>{items.length}</button>;
}
```

## Jotai — atomic, bottom-up state (inspired by Recoil)

```javascript
const countAtom = atom(0);
const doubledAtom = atom((get) => get(countAtom) * 2);   // derived atom

function Counter() {
  const [count, setCount] = useAtom(countAtom);
  const doubled = useAtom(doubledAtom)[0];
  return <button onClick={() => setCount((c) => c + 1)}>{count} / {doubled}</button>;
}
```

## Comparison

| | Redux (+RTK) | Zustand | Jotai/Recoil |
|---|---|---|---|
| Model | Single store, actions/reducers | Single store, direct setters | Many small, composable atoms |
| Boilerplate | Moderate (less with RTK) | Minimal | Minimal |
| DevTools/middleware ecosystem | Richest | Growing | Growing |
| Best for | Large apps, strict structure wanted | Most apps needing simple shared state | Fine-grained, independently-updating pieces of state |

# TanStack Query (React Query) — why use it over useEffect for data fetching?
@ theory | Advanced | Caching, deduplication, background refetching and request state out of the box, versus hand-rolled fetch-in-useEffect code. | State Management

## The useEffect-fetch pattern and its problems

```jsx
function UserProfile({ id }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/users/${id}`).then((r) => r.json()).then((data) => { if (!cancelled) { setUser(data); setLoading(false); } });
    return () => { cancelled = true; };
  }, [id]);
  // No caching: navigating away and back re-fetches. No retry, no refetch-on-focus, no deduping
  // identical concurrent requests from two components, manual cancellation boilerplate...
}
```

## With TanStack Query

```jsx
function UserProfile({ id }) {
  const { data: user, isLoading, error } = useQuery({
    queryKey: ['user', id],
    queryFn: () => fetch(`/api/users/${id}`).then((r) => r.json()),
  });
  if (isLoading) return <Spinner />;
  if (error) return <ErrorMessage error={error} />;
  return <h1>{user.name}</h1>;
}
```

## What it gives you for free

- **Caching** keyed by `queryKey` — revisiting the same data is instant, then silently refetched in the background.
- **Deduplication** of identical in-flight requests from different components.
- **Automatic refetch** on window focus / reconnect, configurable stale time.
- Built-in **loading/error/retry** state, and `useMutation` for writes with optimistic updates and cache invalidation.

It replaces the data-fetching half of what Redux was often used for, and most teams now pair it with a small client-state library (or just `useState`/Context) for UI-only state, rather than putting server data in Redux at all.

# Suspense and React.lazy?
@ coding | Intermediate | Code-splitting a component with lazy() and showing a fallback while it loads, with a lazy-loaded route example. | Rendering Patterns

## React.lazy — code splitting

```jsx
const Settings = React.lazy(() => import('./Settings'));   // separate JS chunk, loaded on demand

function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </Suspense>
  );
}
```

`React.lazy` only works for **default exports** of components; the import is deferred until the component is actually rendered, and `Suspense` shows its `fallback` while the chunk downloads.

## Suspense for data fetching

Newer data libraries (React Query with `useSuspenseQuery`, Relay, frameworks like Next.js) can also "suspend" a component while data loads, letting the **same** `Suspense` boundary handle both code and data loading:

```jsx
<Suspense fallback={<Spinner />}>
  <UserProfile id={42} />   {/* suspends internally while its data query is pending */}
</Suspense>
```

## Why it matters

Suspense centralizes loading states at a **boundary** instead of every component managing its own spinner logic, and pairs naturally with code splitting to keep the initial bundle small — users only download the code for the screen they're actually viewing.

# Error boundaries?
@ coding | Intermediate | Catching render-time errors in a subtree so one broken component doesn't crash the whole app, with the class-component implementation (still required). | Rendering Patterns

## Why they exist

An uncaught error during rendering **unmounts the entire component tree** by default — one bug in a widget could blank the whole page. An **error boundary** catches errors in its child tree and renders a fallback UI instead.

## Implementation (still requires a class component — no hook equivalent exists)

```jsx
class ErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError(error) {
    return { hasError: true };                        // render fallback on next render
  }

  componentDidCatch(error, info) {
    logErrorToService(error, info.componentStack);     // side effect: logging
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}
```

```jsx
<ErrorBoundary fallback={<p>Something went wrong.</p>}>
  <WidgetThatMightThrow />
</ErrorBoundary>
```

## What it does NOT catch

- Errors in **event handlers** (use a regular `try/catch` there).
- Errors in **async code** (`setTimeout`, promises) — unless re-thrown during render.
- Errors during **server-side rendering**.
- Errors **in the boundary itself**.

Place boundaries around independent sections of the UI (a dashboard widget, a third-party embed) so a failure stays contained instead of taking down the whole page.

# Portals in React?
@ coding | Intermediate | Rendering a child into a DOM node outside the parent hierarchy — the mechanism behind modals, tooltips and toasts — while keeping React's event bubbling. | Rendering Patterns

## The problem

A modal or tooltip often needs to render **outside** its parent's DOM position (to escape `overflow: hidden` or a low `z-index` stacking context), but logically it's still part of that component's tree.

## createPortal

```jsx
function Modal({ children, onClose }) {
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>,
    document.getElementById('modal-root')          // a <div> outside #root, in index.html
  );
}
```

```jsx
function App() {
  return (
    <div id="app-content">
      {showModal && <Modal onClose={() => setShowModal(false)}>Hello!</Modal>}
    </div>
  );
}
```

The modal's DOM lives under `#modal-root`, but it's still a child of `App` in **React's tree** — it receives context from ancestors normally, and events that bubble from inside it are caught by React event handlers on its logical ancestors, not just its DOM ancestors.

## Common uses

Modals, dropdown menus, tooltips, toast notifications — anything that must visually escape a parent container's layout constraints while staying part of the same component logic and state.

# Fragments — why use <> </>?
@ theory | Beginner | Returning multiple elements without an extra wrapper DOM node, and the keyed fragment syntax for lists. | Rendering Patterns

## The problem

A component must return a **single** root node. Wrapping multiple siblings in an extra `<div>` just to satisfy that rule adds unnecessary DOM nesting (which can break CSS Grid/Flexbox layouts that expect direct children, and adds noise to the DOM tree).

```jsx
// adds an unwanted wrapper <div>
function TableRowGroup() {
  return (
    <div>
      <td>Name</td>
      <td>Age</td>
    </div>
  );
}
```

## Fragments

```jsx
function TableRowGroup() {
  return (
    <>
      <td>Name</td>
      <td>Age</td>
    </>
  );
}
```

`<>...</>` is shorthand for `<React.Fragment>...</React.Fragment>` and produces **no extra DOM node at all** — the children render as direct siblings.

## Keyed fragments

The shorthand `<>` can't take a `key`; use the full `<React.Fragment key={...}>` when mapping a list of fragments:

```jsx
{items.map((item) => (
  <React.Fragment key={item.id}>
    <dt>{item.term}</dt>
    <dd>{item.definition}</dd>
  </React.Fragment>
))}
```

# Higher-Order Components (HOC)?
@ coding | Intermediate | A function that takes a component and returns an enhanced one — the pre-hooks pattern for sharing logic, with a withAuth example and its pitfalls. | Rendering Patterns

## Definition

A **HOC** is a function `(Component) => EnhancedComponent` that adds behavior or props to a wrapped component without modifying it directly — a pattern for reusing logic before hooks existed (and still seen in some libraries like `react-redux`'s `connect`).

```jsx
function withAuth(WrappedComponent) {
  return function AuthenticatedComponent(props) {
    const user = useAuth();
    if (!user) return <Navigate to="/login" />;
    return <WrappedComponent {...props} user={user} />;
  };
}

const ProtectedDashboard = withAuth(Dashboard);
```

## Common pitfalls

- **Naming collisions**: wrapping several HOCs (`withAuth(withTheme(withRouter(Component)))`) creates "wrapper hell" and makes debugging the component tree harder.
- **Prop name clashes**: two HOCs injecting a prop with the same name silently override each other.
- **Static methods are lost** unless manually copied (`hoistNonReactStatics`).
- **Ref forwarding** requires `React.forwardRef` inside the HOC to pass refs through to the wrapped component.

## Modern alternative

Most logic HOCs used to provide (shared data fetching, shared behavior) is now better expressed as a **custom hook** — hooks compose more cleanly than nested HOCs, with none of the wrapper-hell or naming-collision issues. HOCs still show up in some library APIs and for cross-cutting concerns tied to the rendered output itself (like `connect`).

# Render props pattern?
@ coding | Intermediate | Sharing logic by passing a function as a child/prop that returns UI, with an example, and why hooks have mostly replaced it. | Rendering Patterns

## Definition

A **render prop** is a prop whose value is a **function** that returns JSX — the component calls that function with some data/state, letting the caller decide what to render.

```jsx
function MouseTracker({ render }) {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  return (
    <div onMouseMove={(e) => setPosition({ x: e.clientX, y: e.clientY })}>
      {render(position)}
    </div>
  );
}
```

```jsx
<MouseTracker render={(pos) => <p>Mouse at {pos.x}, {pos.y}</p>} />

// or using `children` as the function (a common variant)
<MouseTracker>{(pos) => <p>Mouse at {pos.x}, {pos.y}</p>}</MouseTracker>
```

## Why it existed

Like HOCs, render props were a way to **share stateful logic** between components before hooks — a component owns some state/behavior and exposes it via a function instead of baking in the rendering itself.

## Why hooks largely replaced it

```jsx
function useMousePosition() {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const handler = (e) => setPosition({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', handler);
    return () => window.removeEventListener('mousemove', handler);
  }, []);
  return position;
}

function Component() {
  const position = useMousePosition();        // no wrapper component, no nested function-as-child
  return <p>Mouse at {position.x}, {position.y}</p>;
}
```

A custom hook achieves the same logic-sharing without adding a component to the tree or nesting render functions — render props are now mostly seen in older codebases and a handful of library APIs.

# Compound components pattern?
@ coding | Advanced | Components that implicitly share state via Context so a parent and its children form one flexible, declarative API, with a Tabs example. | Rendering Patterns

## Definition

**Compound components** are a set of components designed to be used together, where the parent manages shared state and implicitly passes it to its children (via Context), letting the consumer compose the markup flexibly instead of passing everything through props.

```jsx
const TabsContext = createContext(null);

function Tabs({ defaultValue, children }) {
  const [active, setActive] = useState(defaultValue);
  return <TabsContext.Provider value={{ active, setActive }}>{children}</TabsContext.Provider>;
}

Tabs.List = function TabList({ children }) { return <div className="tab-list">{children}</div>; };

Tabs.Tab = function Tab({ value, children }) {
  const { active, setActive } = useContext(TabsContext);
  return <button className={active === value ? 'active' : ''} onClick={() => setActive(value)}>{children}</button>;
};

Tabs.Panel = function TabPanel({ value, children }) {
  const { active } = useContext(TabsContext);
  return active === value ? <div>{children}</div> : null;
};
```

```jsx
<Tabs defaultValue="profile">
  <Tabs.List>
    <Tabs.Tab value="profile">Profile</Tabs.Tab>
    <Tabs.Tab value="settings">Settings</Tabs.Tab>
  </Tabs.List>
  <Tabs.Panel value="profile"><ProfileForm /></Tabs.Panel>
  <Tabs.Panel value="settings"><SettingsForm /></Tabs.Panel>
</Tabs>
```

## Why it's powerful

The consumer controls **layout and composition** freely (reorder tabs, wrap one in a conditional, add custom markup between them) while the state management (which tab is active) stays encapsulated — this is how libraries like Radix UI and Headless UI structure their component APIs.

# React Router — nested and dynamic routes?
@ coding | Intermediate | Setting up routes, nested layouts with Outlet, and reading dynamic segments with useParams, in React Router v6+. | Routing

## Basic setup (React Router v6+)

```jsx
const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,                        // shared layout
    children: [
      { index: true, element: <Home /> },
      { path: 'users', element: <UserList /> },
      { path: 'users/:id', element: <UserDetail /> },
      { path: '*', element: <NotFound /> }
    ]
  }
]);

<RouterProvider router={router} />
```

## Nested layouts with Outlet

```jsx
function Layout() {
  return (
    <div>
      <Nav />
      <Outlet />              {/* the matched child route renders here */}
    </div>
  );
}
```

## Reading dynamic segments

```jsx
function UserDetail() {
  const { id } = useParams();                   // '/users/42' -> id === '42'
  const { data: user } = useQuery({ queryKey: ['user', id], queryFn: () => fetchUser(id) });
  return <h1>{user?.name}</h1>;
}
```

## Navigation

```jsx
const navigate = useNavigate();
<button onClick={() => navigate('/users')}>Back to list</button>
<Link to={`/users/${id}`}>View user</Link>
```

Nested routes let a shared layout (nav bar, sidebar) stay mounted while only the inner content changes between pages — matching Angular's `<router-outlet>` or Vue's `<router-view>` conceptually.

# useParams, useNavigate, useLocation?
@ coding | Beginner | The three everyday React Router hooks for reading route data and navigating programmatically, with a combined example. | Routing

## useParams — read dynamic URL segments

```jsx
// route: path="/products/:category/:id"
const { category, id } = useParams();   // '/products/shoes/42' -> { category: 'shoes', id: '42' }
```

## useNavigate — programmatic navigation

```jsx
const navigate = useNavigate();

function handleSubmit() {
  saveOrder().then(() => navigate('/orders', { state: { justCreated: true } }));
}

navigate(-1);                            // go back, like history.back()
navigate('/login', { replace: true });   // replace current entry instead of pushing a new one
```

## useLocation — read the current URL/state

```jsx
const location = useLocation();
console.log(location.pathname, location.search, location.state);

const query = new URLSearchParams(location.search);
const page = query.get('page') ?? '1';
```

## Combined example: redirect after login, preserving where the user came from

```jsx
function ProtectedRoute({ children }) {
  const location = useLocation();
  if (!useAuth().user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname ?? '/';
  const onSuccess = () => navigate(from, { replace: true });
}
```

# Server-side rendering with React — Next.js basics?
@ theory | Advanced | Why render on the server, the App Router's file-based routing, and the trade-off between SSR, static generation and client rendering. | Server Rendering

## Why SSR

Rendering React to HTML on the **server** (rather than shipping a blank page the browser fills in) improves first paint speed and SEO, the same motivation as Angular Universal.

## Next.js — file-based routing

```text
app/
  layout.jsx         # shared layout, wraps every page
  page.jsx            # route: /
  about/page.jsx      # route: /about
  users/[id]/page.jsx # route: /users/:id (dynamic segment)
```

```jsx
// app/users/[id]/page.jsx — a Server Component by default
export default async function UserPage({ params }) {
  const user = await fetchUser(params.id);        // runs on the server, no useEffect needed
  return <h1>{user.name}</h1>;
}
```

## Three rendering modes, chosen per route

| Mode | When it renders | Best for |
|---|---|---|
| **SSG** (Static Generation) | At build time | Marketing pages, blog posts — content rarely changes |
| **SSR** (Server-Side Rendering) | Per request | Personalized/frequently changing content |
| **CSR** (Client-Side Rendering) | In the browser, after JS loads | Highly interactive, user-specific widgets inside an otherwise static/SSR page |

Next.js (and similar frameworks like Remix) let you mix these per route, rather than forcing one strategy for the whole app.

# Hydration mismatch errors — what causes them?
@ theory | Advanced | Why the server-rendered HTML must match the client's first render exactly, common causes, and how to avoid the warning/flash. | Server Rendering

## What hydration is

After the server sends rendered HTML, React's client bundle **hydrates** it: it attaches event listeners and internal state to the **existing** DOM nodes instead of re-rendering from scratch — much faster than discarding and rebuilding the tree.

## The requirement

For hydration to work, the client's first render **must produce the exact same markup** the server sent. If it doesn't, React logs a hydration mismatch warning and, depending on severity, may discard the server markup and re-render client-side (losing the performance benefit, and causing a visible flash).

## Common causes

```jsx
// WRONG: different output on server vs client
<p>{new Date().toLocaleString()}</p>              // server renders one time, client renders a different one
<p>{Math.random()}</p>                             // different random value each render
{typeof window !== 'undefined' && <ClientOnlyWidget />}   // renders nothing on server, something on client
```

## Fixes

```jsx
// defer client-only rendering until after hydration
const [mounted, setMounted] = useState(false);
useEffect(() => setMounted(true), []);
return mounted ? <ClientOnlyWidget /> : null;

// or explicitly opt a subtree out of SSR (Next.js)
const ClientOnlyWidget = dynamic(() => import('./ClientOnlyWidget'), { ssr: false });
```

Also watch for browser extensions injecting attributes into the DOM before hydration runs — a well-known source of **false-positive** hydration warnings unrelated to your own code.

# React Server Components — what are they?
@ theory | Advanced | Components that render only on the server, never ship their JS to the client, and how they differ from traditional SSR. | Server Rendering

## What they are

**React Server Components (RSC)** are components that render **exclusively on the server** — their code (and its dependencies) never gets sent to the browser at all, not even as part of initial SSR hydration.

```jsx
// Server Component (default in Next.js App Router) — can be async, can query a DB directly
export default async function ProductList() {
  const products = await db.query('SELECT * FROM products');   // runs only on the server
  return (
    <ul>
      {products.map((p) => <ProductCard key={p.id} product={p} />)}
    </ul>
  );
}

// Client Component — opts into the browser bundle for interactivity
'use client';
function LikeButton({ productId }) {
  const [liked, setLiked] = useState(false);
  return <button onClick={() => setLiked(!liked)}>{liked ? '♥' : '♡'}</button>;
}
```

## How this differs from traditional SSR

Traditional SSR still ships **all** component code to the client for hydration — the server-rendered HTML is just a head start. RSCs are **never** hydrated and **never** shipped as JS; only components explicitly marked `'use client'` (and their dependencies) reach the browser bundle.

## Benefits

- Zero client-bundle cost for server-only components (data fetching, formatting, markdown rendering) — smaller JS downloads.
- Can access server-only resources directly (databases, file systems, secrets) without an API layer in between.
- Composable with Client Components: a Server Component can render a Client Component as a child, passing serializable props.

RSCs are a React 18+/Next.js App Router capability — they require framework support, not something you opt into in a plain Create React App/Vite SPA.

# Concurrent rendering, startTransition and useDeferredValue?
@ coding | Advanced | Marking updates as non-urgent so React can keep the UI responsive, with a search-filter example for each API. | Server Rendering

## The problem

A large, expensive re-render (filtering 10,000 rows on every keystroke) can make typing feel laggy, because React finishes the current render fully before handling the next input event.

## startTransition — mark an update as low priority

```jsx
function SearchPage() {
  const [query, setQuery] = useState('');
  const [isPending, startTransition] = useTransition();

  function handleChange(e) {
    setQuery(e.target.value);                      // urgent: keep the input responsive
    startTransition(() => {
      setFilteredResults(filterHugeList(e.target.value));  // non-urgent: can be interrupted/delayed
    });
  }

  return (
    <>
      <input value={query} onChange={handleChange} />
      {isPending && <Spinner />}
      <ResultsList items={filteredResults} />
    </>
  );
}
```

React keeps the input itself instantly responsive, while the expensive list re-render happens at lower priority and can be interrupted if the user types again.

## useDeferredValue — defer a value instead of a state update

```jsx
function SearchPage({ query }) {
  const deferredQuery = useDeferredValue(query);   // "lags behind" query during heavy renders
  return <ResultsList query={deferredQuery} />;     // re-renders at lower priority
}
```

## Difference

`startTransition` wraps the **state update that causes** the slow render; `useDeferredValue` wraps a **value** you don't control the setter for (e.g. a prop) and lets React defer re-rendering based on it.

# Strict Mode — what does it do?
@ theory | Intermediate | A development-only wrapper that surfaces bugs by intentionally double-invoking certain functions, and why effects run twice in dev. | Server Rendering

## What it is

`<StrictMode>` is a **development-only** tool (it has zero effect in production builds) that helps surface bugs by intentionally doing extra, detectable work.

```jsx
<React.StrictMode>
  <App />
</React.StrictMode>
```

## What it checks for

- **Double-invokes** component function bodies, `useState`/`useReducer`/`useMemo` initializers, and effect setup+cleanup (mount → unmount → mount) to surface code that isn't **pure** or effects that don't clean up correctly.
- Warns about legacy/deprecated APIs (old context API, string refs, `findDOMNode`).
- Helps prepare codebases for concurrent features, which depend on components being able to render more than once without visible side effects.

## Why effects seem to "run twice" in development

```jsx
useEffect(() => {
  console.log('mounted');          // logs twice in dev under StrictMode
  return () => console.log('cleanup');
}, []);
// dev console: mounted -> cleanup -> mounted
```

This is **intentional** and only in development: it's React simulating "what if this component were unmounted and remounted" (which concurrent rendering can actually do) to catch effects that leak resources or assume they only ever run once. If doubling breaks your app, the effect likely has a missing cleanup function, not a React bug.

# TypeScript vs PropTypes for type checking?
@ theory | Beginner | Compile-time static typing versus runtime prop validation, and why most codebases have moved to TypeScript. | Testing

## PropTypes — runtime checking

```jsx
function UserCard({ name, age }) {
  return <p>{name}, {age}</p>;
}
UserCard.propTypes = {
  name: PropTypes.string.isRequired,
  age: PropTypes.number
};
```

Checked **at runtime, in development builds only** — a console warning appears if a wrong type is passed, but only once the component actually renders with bad data; nothing catches the mistake before that.

## TypeScript — compile-time checking

```tsx
interface UserCardProps { name: string; age?: number; }

function UserCard({ name, age }: UserCardProps) {
  return <p>{name}, {age}</p>;
}
```

Checked **at build/edit time** — your editor flags a type error as you write `<UserCard name={42} />`, long before the code runs, and types cover much more than props: function signatures, API response shapes, hook return types, generics.

## Comparison

| | PropTypes | TypeScript |
|---|---|---|
| When checked | Runtime (dev only) | Compile time (and in the editor) |
| Coverage | Component props only | The whole codebase |
| Production overhead | None (stripped) | None (types erased at build) |
| Refactoring safety | Low | High — renaming a field flags every broken usage |

## Current state

TypeScript has largely replaced PropTypes in new projects — it catches more, earlier, with better tooling (autocomplete, inline docs, safe refactors).

# Testing with React Testing Library — the philosophy?
@ theory | Intermediate | Testing behavior as a user experiences it instead of implementation details, with a form-submission test example. | Testing

## The guiding principle

> "The more your tests resemble the way your software is used, the more confidence they can give you."

React Testing Library (RTL) deliberately makes it **hard** to test implementation details (internal state, which method got called) and **easy** to test what a user actually sees and does.

## Example

```jsx
test('submits the login form with entered credentials', async () => {
  const onSubmit = jest.fn();
  render(<LoginForm onSubmit={onSubmit} />);

  await userEvent.type(screen.getByLabelText(/email/i), 'asha@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'secret123');
  await userEvent.click(screen.getByRole('button', { name: /log in/i }));

  expect(onSubmit).toHaveBeenCalledWith({ email: 'asha@example.com', password: 'secret123' });
  expect(await screen.findByText(/welcome back/i)).toBeInTheDocument();
});
```

## Query priority (recommended order)

`getByRole` > `getByLabelText` > `getByPlaceholderText` > `getByText` > `getByTestId` (last resort) — querying by role/label matches how a screen reader or real user identifies elements, which also nudges you toward writing more accessible markup.

## What this buys you

Refactoring a component's internals (switching `useState` to `useReducer`, splitting it into smaller components) **doesn't break the tests**, as long as the user-visible behavior stays the same — tests tied to implementation details break on every refactor even when nothing is actually broken.

# Mocking API calls in tests (MSW)?
@ coding | Intermediate | Intercepting network requests at the network level with Mock Service Worker, instead of mocking fetch/axios directly. | Testing

## Why not just mock fetch directly

```jsx
global.fetch = jest.fn(() => Promise.resolve({ json: () => Promise.resolve(mockUser) }));
```

Works, but couples the test to **how** the component fetches (fetch vs axios vs a custom client), and every test file re-implements similar mocking boilerplate.

## Mock Service Worker (MSW) — intercepts at the network layer

```javascript
// mocks/handlers.js
export const handlers = [
  http.get('/api/users/:id', ({ params }) => {
    return HttpResponse.json({ id: params.id, name: 'Asha' });
  }),
  http.post('/api/login', async ({ request }) => {
    const body = await request.json();
    return body.password === 'wrong'
      ? HttpResponse.json({ error: 'Invalid credentials' }, { status: 401 })
      : HttpResponse.json({ token: 'fake-jwt' });
  })
];
```

```javascript
// setupTests.js
const server = setupServer(...handlers);
beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

```jsx
test('shows the fetched user name', async () => {
  render(<UserProfile id="42" />);
  expect(await screen.findByText('Asha')).toBeInTheDocument();   // real fetch happens, MSW intercepts it
});
```

## Why it's preferred

The component's actual networking code runs unmodified (no mocking `fetch` or swapping the HTTP client) — MSW intercepts at the **network boundary**, so tests exercise real request/response handling, including error paths, and the same handlers can be reused in the browser for manual/dev-mode mocking too.

# Performance profiling — React DevTools Profiler?
@ theory | Intermediate | Recording a render session, reading the flame graph, and spotting components that re-render more than expected or take unusually long. | Testing

## What it does

The **React DevTools Profiler** (a tab in the React DevTools browser extension) records renders during an interaction and shows, per commit, which components rendered, how long each took, and **why** (if "Record why each component rendered" is enabled).

## Workflow

1. Open the **Profiler** tab, click record, perform the interaction you want to analyze (typing, clicking a button), stop recording.
2. The **flame graph** shows each commit as a column; wider/taller bars mean slower renders. Grey bars mean "didn't render this commit".
3. Click a component to see its render duration and (if enabled) **why it re-rendered**: "props changed", "state changed", "parent re-rendered", "hooks changed".
4. The **ranked chart** view sorts components by render time, surfacing the worst offenders directly.

## What to look for

- A component re-rendering on **every** interaction when its own props/state didn't change — usually a `React.memo` candidate, or a sign the parent is passing a new object/function reference each time.
- A single component taking disproportionately long — look for expensive computation in the render body that should be memoized with `useMemo`, or moved out of the render path.
- Renders that cascade far wider than expected — often traced back to Context value changing, or state that should live lower in the tree.

Profile **before** optimizing — intuition about what's slow is frequently wrong, and `React.memo`/`useMemo` everywhere has its own cost.

# Code splitting strategies?
@ theory | Intermediate | Route-based, component-based and vendor splitting, with tooling (dynamic import, lazy, bundler config) for each. | Testing

## Why split code

Shipping the entire app as one JS bundle means users download code for screens they may never visit — splitting it into smaller chunks loaded on demand shrinks the initial download and speeds up first interaction.

## Route-based splitting (the most common, highest-impact)

```jsx
const Settings = React.lazy(() => import('./pages/Settings'));
const Reports = React.lazy(() => import('./pages/Reports'));
// each route's code downloads only when the user navigates there
```

## Component-based splitting (for heavy, rarely-used widgets)

```jsx
const RichTextEditor = React.lazy(() => import('./RichTextEditor'));   // e.g. a big WYSIWYG library

{showEditor && (
  <Suspense fallback={<Spinner />}>
    <RichTextEditor />
  </Suspense>
)}
```

## Vendor/dependency splitting (bundler configuration)

Most modern bundlers (Vite, Webpack) automatically split large shared dependencies (React itself, a charting library) into separate cacheable chunks, so updating your own app code doesn't invalidate the vendor chunk's browser cache.

## Measuring impact

Use `source-map-explorer` or `vite-bundle-visualizer`/`webpack-bundle-analyzer` to see what's actually in each chunk — code splitting without measuring can leave an unexpectedly large library duplicated across chunks or still sitting in the main bundle.

# Styling approaches: CSS Modules vs styled-components vs Tailwind?
@ theory | Intermediate | Three common ways to style React components, with trade-offs in scoping, runtime cost and developer experience. | Forms & Styling

## CSS Modules — scoped CSS files

```css
/* Button.module.css */
.button { padding: 8px 16px; border-radius: 6px; }
.primary { background: blue; color: white; }
```
```jsx
import styles from './Button.module.css';
<button className={`${styles.button} ${styles.primary}`}>Save</button>
```
Class names are hashed at build time (`Button_button__a1b2c`), so styles never leak between components — zero runtime cost, plain CSS you already know.

## styled-components — CSS-in-JS

```jsx
const Button = styled.button`
  padding: 8px 16px;
  background: ${(props) => (props.primary ? 'blue' : 'gray')};
`;
<Button primary>Save</Button>
```
Styles live next to the component and can use props/theme directly, but add a small runtime cost (generating and injecting styles) and an extra dependency.

## Tailwind — utility classes

```jsx
<button className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">Save</button>
```
No separate CSS files to maintain and no naming decisions, at the cost of longer, less readable `className` strings — mitigated with tools like `clsx`/`tailwind-merge` for conditional classes.

## Choosing

| Priority | Good fit |
|---|---|
| Zero runtime cost, familiar CSS | CSS Modules |
| Dynamic, prop-driven styling, theming | styled-components (or CSS Modules + CSS variables) |
| Fast prototyping, design-system constraints baked in | Tailwind |

# Controlled inputs with multiple fields and file uploads?
@ coding | Intermediate | Managing a multi-field form with one state object, and handling a file input, which is always uncontrolled by necessity. | Forms & Styling

## Multiple controlled fields with one state object

```jsx
function SignupForm() {
  const [form, setForm] = useState({ name: '', email: '', bio: '' });

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));    // one handler for every field, via name attribute
  }

  return (
    <form>
      <input name="name" value={form.name} onChange={handleChange} />
      <input name="email" value={form.email} onChange={handleChange} />
      <textarea name="bio" value={form.bio} onChange={handleChange} />
    </form>
  );
}
```

## File inputs — always uncontrolled

```jsx
function AvatarUpload() {
  const [preview, setPreview] = useState(null);

  function handleFile(e) {
    const file = e.target.files[0];                     // File object, not a value you can set
    if (file) setPreview(URL.createObjectURL(file));
  }

  return (
    <>
      <input type="file" accept="image/*" onChange={handleFile} />   {/* no `value` prop possible */}
      {preview && <img src={preview} alt="preview" width={100} />}
    </>
  );
}
```

A file input's value **cannot** be set programmatically (browser security restriction), so `<input type="file">` is always uncontrolled — you read `e.target.files` on change instead of binding a `value`. Call `URL.revokeObjectURL(preview)` in a cleanup effect to avoid leaking memory from unused preview URLs.

# useId hook?
@ coding | Intermediate | Generating stable, unique ids for accessibility attributes that are also safe across server and client rendering. | Forms & Styling

## The problem it solves

Linking a label to an input via `htmlFor`/`id` needs a **unique** id — hardcoding one breaks if the component renders more than once on the page, and generating one with `Math.random()` or a counter causes a **hydration mismatch** in SSR apps (server and client would generate different values).

```jsx
// WRONG for SSR: random ids differ between server and client renders
const id = `field-${Math.random()}`;
```

## useId

```jsx
function LabeledInput({ label }) {
  const id = useId();                        // stable, unique, same on server and client
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input id={id} />
    </>
  );
}
```

```jsx
<LabeledInput label="Email" />
<LabeledInput label="Password" />   {/* each instance gets its own unique id automatically */}
```

## Multiple related ids in one component

```jsx
function PasswordField() {
  const id = useId();
  return (
    <>
      <input id={`${id}-input`} aria-describedby={`${id}-hint`} />
      <p id={`${id}-hint`}>Must be at least 8 characters</p>
    </>
  );
}
```

`useId` is specifically **not** meant for list keys (use a stable data id for those) — it exists for accessibility attributes and other DOM id needs.

# useSyncExternalStore?
@ theory | Advanced | Safely subscribing a component to data that lives outside React (a browser API, a third-party store) without tearing under concurrent rendering. | Forms & Styling

## The problem it solves

Before this hook, subscribing to external state (a custom store, `window.matchMedia`, a WebSocket) with `useState` + `useEffect` could produce **tearing** under concurrent rendering — different parts of the UI briefly showing different versions of the same external value during a single update.

## Usage

```javascript
function subscribe(callback) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function useOnlineStatus() {
  return useSyncExternalStore(
    subscribe,                              // how to subscribe/unsubscribe
    () => navigator.onLine,                 // how to read the current client value
    () => true                              // how to read the value during SSR (no `navigator` on the server)
  );
}

function StatusBanner() {
  const isOnline = useOnlineStatus();
  return isOnline ? null : <p>You are offline.</p>;
}
```

## Where it's used

Most developers won't call this hook directly often — it's the mechanism **library authors** use under the hood (Redux's `useSelector`, Zustand, Jotai all build on `useSyncExternalStore`) to safely bridge an external store into React's rendering model. Know it conceptually for interviews; you rarely write it by hand in application code.

# Event handling and synthetic events?
@ theory | Beginner | React's cross-browser event wrapper, event pooling history, and the difference from native DOM events. | Forms & Styling

## SyntheticEvent

React wraps native DOM events in a **SyntheticEvent** object with a consistent API across browsers, attached via a single listener at the root (not one per element, historically at `document`, now at the root container) for performance.

```jsx
function Button() {
  function handleClick(e) {
    console.log(e.type);               // 'click' — same API regardless of browser
    e.preventDefault();                 // works the same as on native events
    e.stopPropagation();
  }
  return <button onClick={handleClick}>Click</button>;
}
```

## Event pooling (older React versions, removed in React 17+)

In React ≤16, synthetic event objects were **pooled and reused** — reading `e.target` asynchronously (after an `await` or in a `setTimeout`) returned `null` unless you called `e.persist()` first. **React 17 removed pooling**, so this gotcha no longer applies in current versions — but it's a common interview question about React's history.

```jsx
// React 17+: no e.persist() needed
async function handleSubmit(e) {
  e.preventDefault();
  await saveForm();
  console.log(e.target);   // still valid, unlike in React ≤16
}
```

## Accessing the native event

```jsx
function handleClick(e) {
  console.log(e.nativeEvent);   // the underlying native DOM event, if ever needed
}
```

# Memoization pitfalls — when do memo/useMemo hurt performance?
@ theory | Advanced | Comparing props/dependencies isn't free, and over-memoizing can make an app slower, harder to read, or silently buggy with stale closures. | Forms & Styling

## Memoization isn't free

`React.memo` does a shallow prop comparison **every render** to decide whether to skip re-rendering. For a cheap component, that comparison can cost more than just re-rendering would have — wrapping every component in `memo` "just in case" can make things slower, not faster.

```jsx
const TinyLabel = React.memo(function TinyLabel({ text }) {
  return <span>{text}</span>;    // re-rendering this is cheaper than comparing props to skip it
});
```

## Dependency array bugs: stale closures

```jsx
function SearchBox({ onSearch }) {
  const [query, setQuery] = useState('');

  const debouncedSearch = useMemo(
    () => debounce((q) => onSearch(q), 300),
    []                                    // WRONG: captures the first onSearch forever, even if it changes
  );
}
```

If `onSearch` ever changes (a new function from the parent), this memoized debounced function keeps calling the **stale** version — a classic, hard-to-spot bug from an incomplete dependency array.

## Memoizing a value that changes every render anyway

```jsx
const style = useMemo(() => ({ color: props.dynamicColor }), [props.dynamicColor]);  // fine
const style2 = useMemo(() => ({ color: Math.random() }), []);                          // pointless: "memoized" but wrong
```

## Guidance

- Memoize **expensive computations** and components that **actually** re-render often with the **same** props, not everything by default.
- Keep dependency arrays complete and correct — `eslint-plugin-react-hooks`'s `exhaustive-deps` rule catches most mistakes.
- **Profile first.** Reach for memoization to fix a measured problem, not as a reflexive habit — the added complexity has a real cost in readability too.
