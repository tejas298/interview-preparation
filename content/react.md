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
