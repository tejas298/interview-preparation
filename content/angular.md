# Explain Angular data binding and the component-template relationship
@ theory | Beginner | Interpolation, property, event and two-way binding with a diagram.

![Angular data binding between component and template](diagram:angular-binding)

## The four bindings

| Syntax | Direction | Example |
|---|---|---|
| Interpolation `{{ }}` | Component → view | `<h1>{{ title }}</h1>` |
| Property binding `[ ]` | Component → view | `<img [src]="avatarUrl">` |
| Event binding `( )` | View → component | `<button (click)="save()">` |
| Two-way `[( )]` | Both | `<input [(ngModel)]="name">` (banana-in-a-box) |

`[(ngModel)]` is just sugar for `[ngModel]="name" (ngModelChange)="name = $event"`.

## A standalone component

```typescript
@Component({
  selector: 'app-counter',
  standalone: true,
  imports: [FormsModule],
  template: `
    <h2>{{ title }}</h2>
    <p>Count: {{ count() }}</p>
    <button (click)="inc()">+1</button>
    <input [(ngModel)]="title">
  `
})
export class CounterComponent {
  title = 'Counter';
  count = signal(0);
  inc() { this.count.update(c => c + 1); }
}
```

## Property vs attribute

Property binding sets the **DOM property** (`input.value`), not the HTML attribute. Attributes need `[attr.aria-label]="label"`.

## Control flow (Angular 17+)

Built-in blocks replace `*ngIf` / `*ngFor`:

```html
@if (user) { <p>{{ user.name }}</p> } @else { <p>Loading…</p> }
@for (item of items; track item.id) { <li>{{ item.name }}</li> }
```

`track` is required — it tells Angular how to reuse DOM nodes.

# What are Angular lifecycle hooks and in what order do they run?
@ theory | Intermediate | ngOnChanges through ngOnDestroy, and what belongs in each hook.

## Order of execution

| Hook | When | Typical use |
|---|---|---|
| `constructor` | Class instantiated | Only dependency injection — no logic |
| `ngOnChanges` | Before init and whenever an `@Input()` changes | React to input changes (receives `SimpleChanges`) |
| `ngOnInit` | Once, after first `ngOnChanges` | Initial data loading, setup |
| `ngDoCheck` | Every change-detection run | Custom change detection (use sparingly) |
| `ngAfterContentInit/Checked` | After projected (`<ng-content>`) content is initialised | Work with `@ContentChild` |
| `ngAfterViewInit/Checked` | After the component's view and children are ready | Access `@ViewChild` elements, third-party widgets |
| `ngOnDestroy` | Just before the component is removed | Unsubscribe, clear timers, detach listeners |

## Example

```typescript
export class UserListComponent implements OnInit, OnDestroy {
  @Input() department!: string;
  users: User[] = [];
  private sub?: Subscription;

  constructor(private api: UserService) {}

  ngOnInit() {
    this.sub = this.api.byDepartment(this.department)
      .subscribe(u => this.users = u);
  }

  ngOnDestroy() { this.sub?.unsubscribe(); }   // prevents memory leaks
}
```

## constructor vs ngOnInit

The constructor runs before inputs are set, so `@Input` values are `undefined` there. Do initialisation in `ngOnInit`.

> **Modern alternative:** `inject()`, `takeUntilDestroyed()` and the `DestroyRef` API remove most manual `ngOnDestroy` boilerplate, and `effect()` / `afterNextRender()` cover many hook use cases with signals.

# How does Angular dependency injection work?
@ theory | Intermediate | Injectors, providedIn root, inject() and provider scopes.

## Concept

Angular has a hierarchical **injector** tree. A class marked `@Injectable` is a **service**; when a component asks for it, Angular looks for a *provider* by walking up the injector hierarchy (component → parent component → … → root) and creates one instance per injector.

```typescript
@Injectable({ providedIn: 'root' })        // singleton for the whole app, tree-shakable
export class AuthService {
  private http = inject(HttpClient);       // functional injection (Angular 14+)
  login(body: Credentials) { return this.http.post<Token>('/api/login', body); }
}

@Component({ /* … */ })
export class LoginComponent {
  private auth = inject(AuthService);
}
```

## Where can you provide a service?

| Provider location | Scope |
|---|---|
| `providedIn: 'root'` | One instance application-wide |
| `providers: [...]` in a component | A new instance **per component** (and its children) |
| Route `providers` | Per lazy-loaded route subtree |

## Why it's useful

- Testability: swap `AuthService` for a mock in `TestBed`.
- Separation: components handle the view, services handle data and logic.
- Interfaces/config via `InjectionToken`:

```typescript
export const API_URL = new InjectionToken<string>('API_URL');
// providers: [{ provide: API_URL, useValue: 'https://api.example.com' }]
```

Also know `useClass`, `useFactory` and `useExisting` provider forms, and the resolution modifiers `@Optional`, `@Self`, `@SkipSelf`.

# Explain change detection, Zone.js and OnPush
@ theory | Advanced | How Angular decides when to re-render and how to make large apps faster.

## Default strategy

Zone.js patches async browser APIs (events, timers, XHR/fetch, promises). After any such task finishes, Angular runs change detection from the **root down through every component** and re-evaluates template bindings. It is simple but checks the whole tree each time.

## OnPush strategy

```typescript
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  /* … */
})
```

An `OnPush` component is checked only when:

1. an `@Input` **reference** changes (immutable updates!),
2. an event handler inside it (or its children) fires,
3. an `async` pipe emits a new value, a **signal** it reads changes, or
4. you call `ChangeDetectorRef.markForCheck()`.

Mutating an array in place (`items.push(x)`) won't trigger an update in OnPush — create a new array: `items = [...items, x]`.

## Signals and zoneless

**Signals** (`signal`, `computed`, `effect`) track exactly which views read which values, so Angular can update only those views. Zoneless mode (stable in recent versions) removes Zone.js entirely and relies on signals, events and `markForCheck`.

## Practical performance tips

- Use `OnPush` + immutable data everywhere possible.
- Always use `track` in `@for` (or `trackBy` in `*ngFor`).
- Don't call functions in templates — use `computed()` signals or pure pipes.
- Lazy load routes (`loadComponent` / `loadChildren`) and use `@defer` blocks.
- Use `NgZone.runOutsideAngular()` for high-frequency events (e.g. `mousemove`, charts).

# Observable vs Promise, and when to use switchMap, mergeMap, concatMap and exhaustMap
@ theory | Intermediate | RxJS essentials with the classic type-ahead search example.

## Observable vs Promise

| | Promise | Observable |
|---|---|---|
| Values | One | Zero, one or many over time |
| Execution | Eager | **Lazy** – runs on `subscribe` |
| Cancellation | No | Yes (`unsubscribe`) |
| Operators | `then`/`catch` | 100+ (`map`, `filter`, `debounceTime`, …) |

Angular's `HttpClient` returns cold observables that complete after one response.

## Flattening operators

When each emitted value starts an *inner* observable (typically an HTTP call), choose the strategy:

| Operator | Behaviour | Use for |
|---|---|---|
| `switchMap` | Cancels the previous inner observable | Type-ahead search, route param → load |
| `mergeMap` | Runs all in parallel | Independent fire-and-forget calls |
| `concatMap` | Queues; one at a time, in order | Ordered saves |
| `exhaustMap` | Ignores new values while one is running | Login/submit button spam |

## Type-ahead search

```typescript
@Component({ /* … */ })
export class SearchComponent {
  private http = inject(HttpClient);
  query = new FormControl('', { nonNullable: true });

  results$ = this.query.valueChanges.pipe(
    debounceTime(300),                  // wait for the user to pause typing
    map(q => q.trim()),
    distinctUntilChanged(),             // skip identical consecutive values
    filter(q => q.length >= 2),
    switchMap(q => this.http.get<Result[]>('/api/search', { params: { q } })
        .pipe(catchError(() => of([])))),   // keep the stream alive on error
  );
}
```

```html
@for (r of results$ | async; track r.id) { <li>{{ r.title }}</li> }
```

The `async` pipe subscribes and unsubscribes automatically.

## Subjects

`Subject` (multicast), `BehaviorSubject` (holds current value, ideal for state), `ReplaySubject` (replays N values). Expose them as `asObservable()` from services.

# Coding: Build a reactive form with validation
@ coding | Intermediate | FormBuilder, built-in and custom validators, cross-field validation and submit handling.

```typescript
import { Component, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';

// Custom validator: no spaces allowed
function noSpaces(c: AbstractControl): ValidationErrors | null {
  return /\s/.test(c.value ?? '') ? { hasSpaces: true } : null;
}

// Cross-field validator applied to the group
function passwordsMatch(g: AbstractControl): ValidationErrors | null {
  return g.get('password')?.value === g.get('confirm')?.value ? null : { mismatch: true };
}

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <label>Username
        <input formControlName="username">
      </label>
      @if (f.username.touched && f.username.errors) {
        <small class="error">
          @if (f.username.errors['required']) { Username is required }
          @if (f.username.errors['minlength']) { Minimum 4 characters }
          @if (f.username.errors['hasSpaces']) { No spaces allowed }
        </small>
      }

      <label>Email <input type="email" formControlName="email"></label>
      <label>Password <input type="password" formControlName="password"></label>
      <label>Confirm <input type="password" formControlName="confirm"></label>
      @if (form.errors?.['mismatch'] && f.confirm.touched) { <small class="error">Passwords differ</small> }

      <button type="submit" [disabled]="form.invalid">Register</button>
    </form>
  `
})
export class RegisterComponent {
  private fb = inject(FormBuilder);

  form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(4), noSpaces]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
  }, { validators: passwordsMatch });

  get f() { return this.form.controls; }

  submit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    console.log(this.form.getRawValue());     // send to API
  }
}
```

## Key points

- **Reactive forms** (model in the class, testable, scalable) vs **template-driven** (`ngModel`, simple forms).
- `FormControl` = one field, `FormGroup` = object, `FormArray` = dynamic list.
- Async validators (e.g. "is username taken?") return an observable and run only after sync validators pass.
- `valueChanges` and `statusChanges` are observables for reacting to input.

# Coding: Create an HTTP interceptor and a route guard
@ coding | Intermediate | Attach a JWT to every request, handle 401 globally, and protect routes with a functional guard.

## Functional interceptor (Angular 15+)

```typescript
import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const token = auth.token();
  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })   // requests are immutable → clone
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) {
        auth.logout();
        router.navigate(['/login']);
      }
      return throwError(() => err);
    })
  );
};
```

Register it once in `app.config.ts`:

```typescript
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
  ],
};
```

## Route guard

```typescript
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn()
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./login.component').then(m => m.LoginComponent) },
  { path: 'admin', canActivate: [authGuard],
    loadChildren: () => import('./admin/admin.routes').then(m => m.ADMIN_ROUTES) },
];
```

## Interview points

- Interceptors run in the order registered for requests, and in reverse for responses.
- A guard returning a `UrlTree` is preferred to calling `navigate()` inside it.
- A client-side guard is **only UX** – always enforce authorisation on the server.
- Other guard types: `canMatch`, `canDeactivate` (unsaved changes), `resolve` (pre-fetch data).

# What is Angular and how does it differ from AngularJS?
@ theory | Beginner | TypeScript-based component framework vs the older JavaScript MVC framework, and the practical differences that matter in interviews. | Fundamentals

**Angular** (2+, currently on the "Angular 17+" release train) is a complete rewrite of **AngularJS** (1.x). They are different frameworks that happen to share a name.

| | AngularJS (1.x) | Angular (2+) |
|---|---|---|
| Language | JavaScript | TypeScript |
| Architecture | MVC, `$scope` | Component-based, hierarchical DI |
| Mobile support | Poor | Built-in (responsive, mobile-first) |
| Performance | Digest cycle, two-way binding on `$scope` | Change detection trees, OnPush, now Signals |
| Tooling | None official | Angular CLI, schematics, standalone APIs |

Angular also moved from NgModules toward **standalone components** as the default, and recently introduced **Signals** for fine-grained reactivity, reducing reliance on Zone.js-driven change detection.

# Components vs directives vs pipes?
@ theory | Beginner | The three fundamental Angular building blocks and when to reach for each. | Fundamentals

| Building block | Purpose | Has a template? |
|---|---|---|
| **Component** | A directive with a view: encapsulates UI + logic | Yes |
| **Directive** | Adds behavior/appearance to an existing element, no own template | No |
| **Pipe** | Transforms a value for display (`{{ price | currency }}`) | No |

```typescript
@Component({ selector: 'app-card', template: `<ng-content></ng-content>` })  // component
export class CardComponent {}

@Directive({ selector: '[appHighlight]' })                                   // attribute directive
export class HighlightDirective { @HostBinding('style.background') bg = 'yellow'; }

@Pipe({ name: 'truncate' })                                                  // pipe
export class TruncatePipe implements PipeTransform {
  transform(v: string, n = 20) { return v.length > n ? v.slice(0, n) + '…' : v; }
}
```

Think of it as: components build the UI tree, directives modify existing elements in that tree, and pipes format data inside templates.

# Structural vs attribute directives?
@ coding | Beginner | *ngIf/*ngFor/@if/@for change the DOM structure; attribute directives like ngClass change appearance/behaviour without adding or removing elements. | Fundamentals

## Structural directives

Add, remove or repeat **elements** in the DOM. Prefixed with `*` in the old syntax, or built into the new control-flow blocks.

```html
<!-- old syntax -->
<div *ngIf="user">{{ user.name }}</div>
<li *ngFor="let item of items; trackBy: trackById">{{ item.name }}</li>

<!-- Angular 17+ control flow (recommended) -->
@if (user) { <div>{{ user.name }}</div> }
@for (item of items; track item.id) { <li>{{ item.name }}</li> }
```

## Attribute directives

Change the **appearance or behaviour** of an existing element without adding/removing it from the DOM.

```typescript
@Directive({ selector: '[appHighlight]' })
export class HighlightDirective {
  @HostListener('mouseenter') onEnter() { this.el.nativeElement.style.background = 'yellow'; }
  @HostListener('mouseleave') onLeave() { this.el.nativeElement.style.background = ''; }
  constructor(private el: ElementRef) {}
}
```

```html
<p appHighlight>Hover me</p>
<p [ngClass]="{ active: isActive }" [ngStyle]="{ color: color }">Styled</p>
```

# What is a standalone component?
@ theory | Intermediate | Components, directives and pipes that declare their own imports instead of belonging to an NgModule, now the default in new Angular apps. | Fundamentals

## Definition

A **standalone** component/directive/pipe sets `standalone: true` and imports exactly what it needs directly, instead of relying on an `NgModule` to declare and export it.

```typescript
@Component({
  selector: 'app-user-card',
  standalone: true,
  imports: [CommonModule, RouterLink, UserAvatarComponent],   // only what this component needs
  template: `<a [routerLink]="['/users', user.id]"><app-user-avatar [user]="user" /></a>`
})
export class UserCardComponent { @Input() user!: User; }
```

```typescript
// bootstrapping without any root NgModule
bootstrapApplication(AppComponent, {
  providers: [provideRouter(routes), provideHttpClient()]
});
```

## Benefits

- Simpler mental model: a component's dependencies are visible right where it's declared.
- Easier lazy loading: `loadComponent` instead of `loadChildren` + a whole module.
- Smaller bundles through better tree-shaking.
- No boilerplate `*Module` classes for small features.

New Angular CLI projects default to standalone; `NgModule` still works and is common in older codebases.

# NgModules vs standalone APIs — when to use each?
@ theory | Intermediate | How the two models coexist, migrating gradually, and when a shared NgModule still earns its place. | Fundamentals

## Coexistence

Standalone components can be used inside an `NgModule`-based app, and vice versa — Angular supports a gradual migration; you don't need a big-bang rewrite.

```typescript
@NgModule({
  declarations: [LegacyComponent],
  imports: [CommonModule, StandaloneWidgetComponent],   // import a standalone component here
  exports: [LegacyComponent]
})
export class LegacyFeatureModule {}
```

## When to still group things

- A **large shared UI library** (buttons, cards, form controls) can still export a single `SharedUiModule` for convenience, though exporting standalone pieces directly works too.
- Legacy code not worth migrating yet.

## When to go standalone

- All new feature work — it's the Angular team's recommended default since v16/v17.
- Anything you want to **lazy load individually** without pulling in a whole module's surface area.

## Migration

The Angular CLI ships an automated schematic: `ng generate @angular/core:standalone` converts components, directives and pipes and removes now-unnecessary NgModules.

# What is content projection (ng-content)?
@ coding | Intermediate | Passing markup into a component from its parent, with single-slot and multi-slot (named) projection examples. | Fundamentals

## Definition

**Content projection** lets a parent component pass markup *into* a child component's template, like `children` in React or slots in Vue.

## Single slot

```typescript
@Component({ selector: 'app-card', template: `<div class="card"><ng-content></ng-content></div>` })
export class CardComponent {}
```
```html
<app-card><p>Any markup goes here</p></app-card>
```

## Multiple named slots with `select`

```typescript
@Component({
  selector: 'app-panel',
  template: `
    <header><ng-content select="[panel-title]"></ng-content></header>
    <main><ng-content></ng-content></main>
    <footer><ng-content select="[panel-footer]"></ng-content></footer>`
})
export class PanelComponent {}
```
```html
<app-panel>
  <h2 panel-title>Settings</h2>
  <p>Body content projects into the default slot.</p>
  <button panel-footer>Save</button>
</app-panel>
```

## Notes

`<ng-content>` is a **placeholder**, not a real element — projected content is compiled in the parent's context (so it can bind to the parent's properties), not the child's.

# ViewChild vs ContentChild?
@ coding | Intermediate | Querying a child element rendered in your own template versus one projected in from a parent, with timing (ngAfterViewInit vs ngAfterContentInit). | Fundamentals

## Difference

| | `@ViewChild` | `@ContentChild` |
|---|---|---|
| Finds | An element/component in **this component's own template** | An element **projected via `<ng-content>`** from the parent |
| Available in | `ngAfterViewInit` | `ngAfterContentInit` |
| Typical use | Reference an input to `.focus()` it, read a child component API | Inspect/configure something a consumer passed in |

## Example

```typescript
@Component({
  selector: 'app-search',
  template: `<input #box><app-results></app-results>`
})
export class SearchComponent implements AfterViewInit {
  @ViewChild('box') box!: ElementRef<HTMLInputElement>;
  @ViewChild(ResultsComponent) results!: ResultsComponent;

  ngAfterViewInit() { this.box.nativeElement.focus(); }    // safe to touch the DOM here
}

@Component({ selector: 'app-tab', template: `<ng-content></ng-content>` })
export class TabComponent implements AfterContentInit {
  @ContentChild(TabTitleDirective) title?: TabTitleDirective;

  ngAfterContentInit() { console.log(this.title?.text); }  // projected content is now available
}
```

Use `{ static: true }` only when you need the reference before `ngOnInit` and it never changes (e.g. not inside `*ngIf`).

# @Input() vs @Output()?
@ coding | Beginner | Passing data down into a component and emitting events back up, with the decorator syntax and signal-based inputs. | Fundamentals

## The parent–child contract

| | `@Input()` | `@Output()` |
|---|---|---|
| Direction | Parent → child | Child → parent |
| Mechanism | A bound property | An `EventEmitter` |
| Template syntax | `[prop]="value"` | `(event)="handler($event)"` |

```typescript
@Component({
  selector: 'app-rating',
  template: `
    <button *ngFor="let s of stars" (click)="select(s)">{{ s <= value ? '★' : '☆' }}</button>`
})
export class RatingComponent {
  @Input() value = 0;
  @Output() valueChange = new EventEmitter<number>();     // valueChange name enables [(value)] banana-in-a-box
  stars = [1, 2, 3, 4, 5];

  select(s: number) { this.value = s; this.valueChange.emit(s); }
}
```
```html
<app-rating [(value)]="movieRating"></app-rating>
```

## Modern alternative: signal inputs (Angular 17.1+)

```typescript
value = input(0);                       // read-only signal input
valueChange = output<number>();         // typed output
select(s: number) { this.valueChange.emit(s); }
```

Signal inputs are simpler to reason about and compose well with `computed()`.

# What are Angular Signals?
@ theory | Advanced | Fine-grained, synchronous reactive primitives introduced to reduce dependence on Zone.js, with writable signals, computed and effects. | Signals & Reactivity

## Definition

A **signal** is a reactive wrapper around a value: reading it (calling it as a function) inside a reactive context (template, `computed`, `effect`) automatically subscribes to future changes — no manual subscription, no `async` pipe needed.

```typescript
@Component({
  selector: 'app-cart',
  template: `
    <p>Items: {{ items().length }}</p>
    <p>Total: {{ total() }}</p>`
})
export class CartComponent {
  items = signal<Item[]>([]);                              // writable signal
  total = computed(() => this.items().reduce((s, i) => s + i.price, 0));  // derived, memoized

  add(item: Item) { this.items.update((list) => [...list, item]); }     // update() with a function
  clear() { this.items.set([]); }                                        // set() with a value
}
```

## Why it matters

- Change detection can become **signal-driven**: only components that read a changed signal re-render, instead of Zone.js checking the whole tree.
- No subscription management, no memory leaks from forgotten `.unsubscribe()`.
- Works well alongside RxJS: `toSignal()` and `toObservable()` convert between the two.

Signals are the foundation for Angular's move toward an optional **zoneless** change detection model.

# computed() and effect() in signals?
@ coding | Advanced | Deriving memoized values from other signals and running side effects when signals change, with cleanup and common pitfalls. | Signals & Reactivity

## computed()

A **derived, memoized** signal: it recalculates only when one of the signals it reads changes, and caches the result otherwise.

```typescript
firstName = signal('Asha');
lastName = signal('Kapoor');
fullName = computed(() => `${this.firstName()} ${this.lastName()}`);   // recomputed only if first/last change
```

## effect()

Runs a **side effect** (logging, syncing to `localStorage`, imperative DOM work) whenever any signal it reads changes.

```typescript
constructor() {
  effect(() => {
    localStorage.setItem('theme', this.theme());                      // re-runs whenever theme() changes
  });

  effect((onCleanup) => {
    const id = setInterval(() => this.tick.update((t) => t + 1), 1000);
    onCleanup(() => clearInterval(id));                                 // cleanup before the next run / on destroy
  });
}
```

## Pitfalls

- Don't write to a signal that the same effect reads — causes infinite loops; Angular throws `NG0600` for this.
- `effect()` must usually run in an injection context (constructor, or pass `{ injector }`).
- Prefer `computed()` for values used in templates; reserve `effect()` for actual side effects, not for deriving state.

# Signals vs RxJS — when to use which?
@ theory | Advanced | Synchronous state versus asynchronous streams: a comparison and guidance on combining both in the same component. | Signals & Reactivity

## Comparison

| | Signals | RxJS Observables |
|---|---|---|
| Model | Synchronous, pull-based reactive value | Asynchronous push-based stream |
| Best for | Component/UI **state** (counts, toggles, derived values) | **Events over time**: HTTP, WebSockets, user input streams, debouncing |
| Operators | `computed`, `effect` (small set) | Huge operator library: `switchMap`, `debounceTime`, `retry`, `combineLatest`… |
| Subscription management | None — automatic | Manual, or via `async` pipe/`takeUntilDestroyed` |
| Multiple values over time | No (always "current value") | Yes, natively |

## Using both together

```typescript
search = signal('');
results$ = toObservable(this.search).pipe(                 // signal -> observable
  debounceTime(300),
  switchMap((q) => this.api.search(q))
);
results = toSignal(this.results$, { initialValue: [] });    // observable -> signal, for the template
```

## Guidance

Use **signals** for plain component/application state and anything you'd otherwise put in a `BehaviorSubject` just to hold a value. Keep **RxJS** for genuinely asynchronous, multi-event sources (HTTP, sockets, debounced search, drag gestures) where its operators earn their complexity.

# What is a pure pipe vs impure pipe?
@ theory | Intermediate | Why Angular only re-runs pure pipes when their input reference changes, the performance implications, and when an impure pipe is justified. | Signals & Reactivity

## Pure pipes (default)

Angular calls a pure pipe's `transform()` **only when the input reference changes** (primitives by value, objects/arrays by reference). This is cheap and is why pipes are generally safe performance-wise.

```typescript
@Pipe({ name: 'currencyX', pure: true })        // default
export class CurrencyXPipe implements PipeTransform {
  transform(v: number) { return `$${v.toFixed(2)}`; }
}
```

If you mutate an array in place (`items.push(x)`), a pure pipe applied to `items` **won't re-run**, because the reference didn't change. Replace the array (`items = [...items, x]`) instead.

## Impure pipes

```typescript
@Pipe({ name: 'filterBy', pure: false })
export class FilterByPipe implements PipeTransform {
  transform(items: Item[], term: string) { return items.filter((i) => i.name.includes(term)); }
}
```

An impure pipe runs on **every change-detection cycle**, regardless of whether its inputs changed — expensive in large templates. Use it only when you genuinely need to react to mutations Angular can't otherwise detect (rare); prefer immutable updates and pure pipes, or move filtering into the component/computed signal instead.

# Custom pipes — how do you write one?
@ coding | Beginner | Implementing PipeTransform, standalone pipe registration, and an example with a parameter. | Signals & Reactivity

## Implementation

```typescript
@Pipe({ name: 'timeAgo', standalone: true })
export class TimeAgoPipe implements PipeTransform {
  transform(value: string | Date): string {
    const seconds = Math.floor((Date.now() - new Date(value).getTime()) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }
}
```

```html
<p>{{ post.createdAt | timeAgo }}</p>
```

## With a parameter

```typescript
transform(value: string, maxLength: number = 20): string {
  return value.length > maxLength ? value.slice(0, maxLength) + '…' : value;
}
```
```html
{{ description | truncate:40 }}
```

## Notes

Keep pipes **pure and stateless** — no HTTP calls, no mutation. For anything async, return an `Observable`/`Promise` and let the template's `async` pipe handle it instead of making your own pipe impure.

# Custom directives — how do you write one?
@ coding | Intermediate | An attribute directive with @HostListener/@HostBinding, and a brief note on structural directives with TemplateRef and ViewContainerRef. | Signals & Reactivity

## Attribute directive

```typescript
@Directive({ selector: '[appTooltip]', standalone: true })
export class TooltipDirective {
  @Input('appTooltip') text = '';
  private tipEl?: HTMLElement;

  constructor(private el: ElementRef, private renderer: Renderer2) {}

  @HostListener('mouseenter') show() {
    this.tipEl = this.renderer.createElement('span');
    this.renderer.setProperty(this.tipEl, 'textContent', this.text);
    this.renderer.appendChild(this.el.nativeElement, this.tipEl);
  }

  @HostListener('mouseleave') hide() {
    if (this.tipEl) this.renderer.removeChild(this.el.nativeElement, this.tipEl);
  }
}
```
```html
<button appTooltip="Click to save">Save</button>
```

## Structural directive (like a mini *ngIf)

```typescript
@Directive({ selector: '[appUnless]' })
export class UnlessDirective {
  constructor(private templateRef: TemplateRef<any>, private vcr: ViewContainerRef) {}
  @Input() set appUnless(condition: boolean) {
    this.vcr.clear();
    if (!condition) this.vcr.createEmbeddedView(this.templateRef);
  }
}
```

Use `Renderer2` instead of touching `nativeElement` directly where possible — it keeps directives safe for server-side rendering and web workers.

# *ngIf/*ngFor vs @if/@for — what changed?
@ theory | Intermediate | The Angular 17+ built-in control flow: syntax differences, performance gains and why track replaces trackBy. | Signals & Reactivity

## Old syntax (structural directives)

```html
<div *ngIf="user; else loading">{{ user.name }}</div>
<ng-template #loading>Loading…</ng-template>

<li *ngFor="let item of items; trackBy: trackById">{{ item.name }}</li>
```

## New built-in control flow (Angular 17+)

```html
@if (user) {
  <div>{{ user.name }}</div>
} @else {
  <p>Loading…</p>
}

@for (item of items; track item.id) {
  <li>{{ item.name }}</li>
} @empty {
  <li>No items</li>
}

@switch (status) {
  @case ('loading') { <spinner /> }
  @case ('error')   { <p>Error!</p> }
  @default          { <p>Ready</p> }
}
```

## Why the change

- **No `CommonModule` import needed** — the new blocks are part of the template compiler itself.
- `track` is **mandatory** in `@for`, forcing you to think about identity (fewer accidental full-list re-renders than a forgotten `trackBy`).
- Benchmarks show noticeably faster change detection and smaller generated code versus `*ngFor`/`*ngIf`.
- `@empty` gives a built-in empty state without extra `*ngIf="items.length === 0"` logic.

Both syntaxes still work; new Angular projects default to the block syntax, and the CLI has a migration schematic (`ng generate @angular/core:control-flow`).

# TrackBy function — why is it important?
@ coding | Intermediate | How Angular diffs lists without identity tracking versus with it, the performance impact, and the correct trackBy/track signature. | Signals & Reactivity

## The problem without tracking

By default, when the array bound to `*ngFor`/`@for` is replaced, Angular has no way to know which items are "the same" — it may **destroy and recreate every DOM node**, losing focus state, animations, and form input values, even if most items didn't actually change.

## The fix

```html
<!-- old syntax -->
<li *ngFor="let user of users; trackBy: trackById">{{ user.name }}</li>

<!-- new control flow: 'track' is mandatory -->
@for (user of users; track user.id) { <li>{{ user.name }}</li> }
```

```typescript
trackById(index: number, user: User) { return user.id; }   // old syntax signature
```

## What it buys you

| Without tracking | With `track`/`trackBy` |
|---|---|
| Diff by array index/reference | Diff by a stable key (id) |
| Reordering a list recreates all DOM nodes | Reordering just moves existing DOM nodes |
| Focus/scroll/animation state lost on update | Preserved for unchanged items |
| Slower for large lists | Significantly faster |

## Rule

Always track by a **stable unique identifier** (database id), never by array index — index-based tracking breaks exactly when items are inserted/removed/reordered, which is when tracking matters most.

# What is Angular's dependency injection hierarchy?
@ theory | Advanced | Root, module, component and element injectors, how resolution walks up the tree, and multi providers. | Dependency Injection & Services

## The injector tree

Angular builds a **tree of injectors** that mirrors the component tree:

```
Root injector (providedIn: 'root', app-level providers)
 └── Module injector(s) (NgModule providers, if any)
      └── Component injector (providers: [...] on @Component)
           └── Element injector (per host element, directives on it)
```

When a component asks for a dependency, Angular walks **up** from its own injector until a provider is found (or throws `NullInjectorError`).

```typescript
@Injectable({ providedIn: 'root' })           // one instance for the whole app
export class AuthService {}

@Component({
  selector: 'app-report',
  providers: [ReportService]                   // new instance per <app-report> instance
})
export class ReportComponent {}
```

## Why it matters

- `providedIn: 'root'` = app-wide singleton, tree-shakable if unused.
- A `providers` array on a component creates a **new instance scoped to that component and its children** — useful for per-instance state (e.g. a wizard's step service) or overriding a service for a sub-tree in tests.
- `@Self()`, `@SkipSelf()`, `@Optional()`, `@Host()` decorators fine-tune where in the tree a dependency is looked up.

# Multi providers / InjectionToken?
@ coding | Advanced | Injecting plain values and configuration with InjectionToken, and collecting several implementations with multi: true. | Dependency Injection & Services

## InjectionToken for non-class dependencies

Classes can be injected by their type, but strings, interfaces and config objects need a token:

```typescript
export interface AppConfig { apiUrl: string; retries: number; }
export const APP_CONFIG = new InjectionToken<AppConfig>('app.config');

bootstrapApplication(AppComponent, {
  providers: [{ provide: APP_CONFIG, useValue: { apiUrl: '/api', retries: 3 } }]
});

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(@Inject(APP_CONFIG) private config: AppConfig) {}
  // or with inject(): private config = inject(APP_CONFIG);
}
```

## Multi providers

`multi: true` lets **several providers register under the same token**, which Angular injects as an array — the pattern behind `HTTP_INTERCEPTORS` and `NG_VALIDATORS`.

```typescript
export const VALIDATION_RULE = new InjectionToken<ValidatorFn>('validation.rule');

providers: [
  { provide: VALIDATION_RULE, useValue: Validators.required, multi: true },
  { provide: VALIDATION_RULE, useValue: Validators.email, multi: true }
]

constructor(@Inject(VALIDATION_RULE) rules: ValidatorFn[]) {}   // rules: [required, email]
```

This is how Angular lets multiple independent libraries each contribute an HTTP interceptor or a form validator without stepping on each other.

# What is a service and how do you share state between components?
@ coding | Beginner | A plain, injectable class for shared logic/state, with a BehaviorSubject-based and a signal-based store example. | Dependency Injection & Services

## Definition

A **service** is just a class decorated with `@Injectable()` that Angular's DI can construct and share. Services typically hold business logic, API calls, or state that several components need.

## Sharing state: RxJS BehaviorSubject

```typescript
@Injectable({ providedIn: 'root' })
export class CartService {
  private itemsSubject = new BehaviorSubject<Item[]>([]);
  items$ = this.itemsSubject.asObservable();           // expose read-only stream

  add(item: Item) { this.itemsSubject.next([...this.itemsSubject.value, item]); }
}
```
```html
<li *ngFor="let i of cart.items$ | async">{{ i.name }}</li>
```

## Sharing state: Signals (simpler, newer)

```typescript
@Injectable({ providedIn: 'root' })
export class CartService {
  items = signal<Item[]>([]);
  total = computed(() => this.items().reduce((s, i) => s + i.price, 0));
  add(item: Item) { this.items.update((list) => [...list, item]); }
}
```

Because `providedIn: 'root'` makes it a singleton, every component that injects `CartService` sees the **same** state — no event emitters or manual syncing between sibling components required.

# Angular Router — basic setup and lazy loading?
@ coding | Intermediate | Defining routes, route parameters, and lazy loading a feature with loadComponent/loadChildren to keep the initial bundle small. | Routing

## Basic route configuration

```typescript
export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'users/:id', component: UserDetailComponent },
  { path: 'admin', loadChildren: () => import('./admin/admin.routes').then((m) => m.ADMIN_ROUTES) },
  { path: 'settings', loadComponent: () => import('./settings/settings.component').then((m) => m.SettingsComponent) },
  { path: '**', component: NotFoundComponent }       // wildcard, must be last
];

bootstrapApplication(AppComponent, { providers: [provideRouter(routes)] });
```

```html
<a routerLink="/users/42" routerLinkActive="active">User 42</a>
<router-outlet></router-outlet>
```

## Reading params

```typescript
export class UserDetailComponent {
  id = input.required<string>();                      // with withComponentInputBinding()
  // or: id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('id'))));
}
```

## Why lazy load

`loadChildren`/`loadComponent` split a feature into its **own JS chunk**, downloaded only when the user navigates there — shrinking the initial bundle and improving first-load performance, especially for admin sections most users never visit.

# Route resolvers?
@ coding | Intermediate | Pre-fetching data before a route activates so the component never renders in a loading state, with a functional resolver. | Routing

## Why

Without a resolver, a component mounts immediately and then fires `ngOnInit` → HTTP call → loading spinner → data. A **resolver** fetches the data *before* the route activates, so the component receives it ready to render.

## Functional resolver (Angular 15+)

```typescript
export const userResolver: ResolveFn<User> = (route) => {
  const api = inject(UserService);
  return api.getUser(route.paramMap.get('id')!);
};

export const routes: Routes = [
  { path: 'users/:id', component: UserDetailComponent, resolve: { user: userResolver } }
];
```

```typescript
export class UserDetailComponent {
  private route = inject(ActivatedRoute);
  user = toSignal(this.route.data.pipe(map((d) => d['user'])));
}
```

## Trade-offs

| | Resolver | Fetch in ngOnInit |
|---|---|---|
| Loading UI | Router-level (e.g. a progress bar), simpler component | Component shows its own spinner |
| Navigation | Blocks until data arrives (or errors) | Navigates immediately, shows loading state |
| Error handling | Can redirect away before the component ever renders | Component must handle the error itself |

Use resolvers for data the page can't render without; use component-level fetching when a loading skeleton is better UX than delaying navigation.

# Route guard types: CanActivate, CanDeactivate, CanMatch?
@ coding | Intermediate | Protecting, confirming navigation away from, and conditionally matching routes, with functional guard examples. | Routing

## CanActivate — allow/deny entering a route

```typescript
export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.isLoggedIn() ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

{ path: 'admin', canActivate: [authGuard], component: AdminComponent }
```

## CanDeactivate — confirm leaving (unsaved changes)

```typescript
export const unsavedChangesGuard: CanDeactivateFn<EditComponent> = (component) =>
  component.isDirty() ? confirm('Discard unsaved changes?') : true;

{ path: 'edit/:id', canDeactivate: [unsavedChangesGuard], component: EditComponent }
```

## CanMatch — decide which route definition applies

Useful for **feature flags**: two routes can share a path, and `canMatch` picks which one loads, falling through to the next match instead of blocking navigation outright (unlike `canActivate`, which blocks it).

```typescript
export const betaFeatureGuard: CanMatchFn = () => inject(FeatureFlags).isEnabled('new-dashboard');

{ path: 'dashboard', canMatch: [betaFeatureGuard], loadComponent: () => import('./new-dashboard.component') },
{ path: 'dashboard', loadComponent: () => import('./old-dashboard.component') }
```

All guards can return `boolean`, a `UrlTree` (redirect) or an `Observable`/`Promise` of either.

# What is Angular Universal / SSR?
@ theory | Advanced | Rendering Angular on the server for faster first paint and SEO, how it works, and the trade-offs versus a pure client-side SPA. | Routing

## What it is

**Angular Universal** (now built into the Angular CLI as `ng add @angular/ssr`) runs your Angular app on a **Node.js server**, rendering the initial HTML there instead of shipping a blank `<app-root></app-root>` for the browser to fill in.

## Why

| Benefit | Why it matters |
|---|---|
| **Faster First Contentful Paint** | The browser gets real HTML immediately, not just a loading spinner |
| **SEO** | Search engine crawlers (and link-preview bots) see fully rendered content |
| **Works without JS** | Content is visible even before Angular's JS bundle finishes loading |

## How it works (simplified)

1. A request hits the Node server.
2. Angular renders the app to an HTML string using the same components, but with platform-server APIs instead of the real DOM.
3. That HTML is sent to the browser immediately.
4. Once Angular's JS loads client-side, it **hydrates**: attaches event listeners to the existing DOM instead of re-rendering from scratch.

## Trade-offs

- Extra infrastructure: you need a Node server (or Angular's prerendering for mostly-static pages).
- Code must be **isomorphic**: no direct `window`/`document` access outside guarded platform checks (`isPlatformBrowser`).
- Slightly more complex deployment than a pure static SPA.

# Hydration in Angular?
@ theory | Advanced | Reusing server-rendered DOM instead of destroying and rebuilding it, and the common errors hydration mismatches cause. | Routing

## Without hydration (older Universal behavior)

The server sends rendered HTML, but when Angular's client bundle loads, it used to **destroy that DOM and re-render everything from scratch** — fast first paint, then a visible flicker and re-layout.

## With hydration (Angular 16+, `provideClientHydration()`)

Angular instead **reuses the existing server-rendered DOM nodes** and just attaches event listeners and reactive bindings to them — no re-render, no flicker, much less work for the browser.

```typescript
bootstrapApplication(AppComponent, {
  providers: [provideClientHydration()]
});
```

## Requirements and pitfalls

- The DOM the client renders **must match** what the server rendered, structurally. Direct DOM manipulation outside Angular's APIs, or conditionally rendering based on `Date.now()`/`Math.random()`, causes **hydration mismatches** — Angular logs a warning and falls back to re-rendering that part.
- Anything reading `window`/`document`/`localStorage` must be guarded (`isPlatformBrowser(this.platformId)`), since those don't exist during server rendering.
- Combine with `@defer` blocks to hydrate below-the-fold content only when it becomes visible, reducing the client-side work further.

# RxJS operators: map, filter, debounceTime, distinctUntilChanged?
@ coding | Intermediate | The everyday operator toolkit for transforming and taming an Observable stream, with a type-ahead example combining all four. | RxJS

## The operators

| Operator | What it does |
|---|---|
| `map` | Transform each emitted value |
| `filter` | Only let values matching a predicate through |
| `debounceTime(ms)` | Wait for a pause in emissions before letting one through — kills rapid-fire keystrokes |
| `distinctUntilChanged()` | Skip a value if it equals the previous one |

## Combined: a search box that only calls the API for meaningful, changed input

```typescript
this.results$ = this.searchControl.valueChanges.pipe(
  map((v) => v.trim()),
  filter((v) => v.length > 2),               // don't search for 1-2 characters
  debounceTime(300),                          // wait for the user to pause typing
  distinctUntilChanged(),                     // skip if the trimmed value didn't actually change
  switchMap((term) => this.api.search(term))
);
```

```html
<input [formControl]="searchControl">
<li *ngFor="let r of results$ | async">{{ r.title }}</li>
```

Without `debounceTime` + `distinctUntilChanged`, every keystroke would fire an HTTP request; with them, only meaningfully new search terms, after a short pause, reach the API — a huge reduction in network traffic and a smoother UI.

# Subject vs BehaviorSubject vs ReplaySubject vs AsyncSubject?
@ theory | Advanced | Four flavors of RxJS Subject, what a late subscriber receives from each, and when to reach for which. | RxJS

## Comparison

| | Initial value required? | What a **new subscriber** gets | Typical use |
|---|---|---|---|
| **Subject** | No | Nothing — only future emissions | Simple event bus |
| **BehaviorSubject** | Yes | The **last** emitted value immediately, then future ones | Current state (logged-in user, selected tab) |
| **ReplaySubject(n)** | No | The **last n** emitted values, then future ones | Activity/notification history |
| **AsyncSubject** | No | Only the **final** value, and only after `complete()` | A single eventual result (e.g. end of a computation) |

## Examples

```typescript
const state = new BehaviorSubject<User | null>(null);
state.subscribe((u) => console.log('late subscriber sees current user:', u));  // gets it immediately
state.next(currentUser);

const history = new ReplaySubject<string>(3);          // keep last 3
['a', 'b', 'c', 'd'].forEach((x) => history.next(x));
history.subscribe(console.log);                         // logs b, c, d (not a)
```

## Rule of thumb

Use a **BehaviorSubject** for "current value" state — it's by far the most common in Angular services (and often now replaced by a **signal**). Reach for `ReplaySubject` only when late subscribers genuinely need history, and `Subject`/`AsyncSubject` are rarer, more specialized cases.

# Unsubscribing from Observables — preventing memory leaks?
@ coding | Advanced | Why forgetting to unsubscribe leaks memory and causes stale callbacks, and the three common fixes: async pipe, takeUntilDestroyed, and manual Subscription. | RxJS

## The problem

Subscribing to a long-lived Observable (an interval, a WebSocket, a store) inside a component and **never unsubscribing** keeps that subscription — and a reference to the destroyed component — alive after the component is removed, leaking memory and sometimes causing errors from code running against a gone component.

```typescript
ngOnInit() {
  interval(1000).subscribe((n) => this.count = n);   // leaks: never stopped when the component is destroyed
}
```

## Fix 1: the `async` pipe (preferred wherever possible)

```html
<p>{{ count$ | async }}</p>   <!-- Angular subscribes on render and unsubscribes on destroy, automatically -->
```

## Fix 2: `takeUntilDestroyed()` (Angular 16+)

```typescript
constructor() {
  interval(1000).pipe(takeUntilDestroyed()).subscribe((n) => this.count = n);
}
```

## Fix 3: manual `Subscription` + `ngOnDestroy`

```typescript
private sub = new Subscription();
ngOnInit() { this.sub.add(this.service.data$.subscribe((d) => this.data = d)); }
ngOnDestroy() { this.sub.unsubscribe(); }
```

## Note

Not every Observable needs unsubscribing — ones that **complete on their own** (a single `HttpClient` request) clean themselves up. The risk is specifically long-lived or infinite streams.

# HttpClient — interceptor chain and error handling?
@ coding | Intermediate | How multiple interceptors compose into a pipeline, and centralizing error handling (401 redirects, retries, toast notifications). | RxJS

## Interceptor chain

Each interceptor wraps the next, like middleware — request flows through them in order, the response flows back in **reverse** order.

```typescript
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).token();
  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req);
};

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  return next(req).pipe(
    retry({ count: 2, delay: 500 }),                                 // retry transient failures
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401) router.navigate(['/login']);
      if (err.status >= 500) inject(ToastService).error('Server error, try again.');
      return throwError(() => err);                                   // re-throw so callers can still react
    })
  );
};

bootstrapApplication(AppComponent, {
  providers: [provideHttpClient(withInterceptors([authInterceptor, errorInterceptor]))]
});
```

## Why centralize it

Without interceptors, every service method would repeat the same header-attaching and error-handling logic. Centralizing it means a single place to change token handling, add retries, or route 401s to the login page.

# Template-driven vs reactive forms?
@ theory | Intermediate | Declarative, directive-driven forms versus explicit, code-driven form models, with a comparison and when to pick each. | Forms

## Comparison

| | Template-driven | Reactive |
|---|---|---|
| Form model | Built implicitly from directives (`ngModel`) | Built explicitly in the component (`FormGroup`) |
| Mutability | Mutable, two-way bound | Immutable updates, more predictable |
| Validation | Template attributes (`required`, `minlength`) | Validator functions in TypeScript |
| Testability | Harder — logic lives partly in the template | Easier — the form model is plain TypeScript |
| Dynamic forms (add/remove fields at runtime) | Awkward | Natural fit (`FormArray`) |
| Scale | Simple forms, quick prototypes | Complex, validation-heavy, dynamic forms |

## Template-driven example

```html
<form #f="ngForm" (ngSubmit)="save(f.value)">
  <input name="email" [(ngModel)]="model.email" required email>
  <span *ngIf="f.controls.email?.invalid && f.controls.email?.touched">Invalid email</span>
</form>
```

## Reactive example

```typescript
form = this.fb.group({ email: ['', [Validators.required, Validators.email]] });
```
```html
<form [formGroup]="form" (ngSubmit)="save(form.value)">
  <input formControlName="email">
</form>
```

For anything beyond a trivial form, reactive forms scale better and are far easier to unit test.

# FormArray — dynamic forms?
@ coding | Intermediate | Managing a variable-length list of form controls/groups, with an add/remove-row example for a list of phone numbers. | Forms

## Why

`FormArray` models a **dynamic list** of controls or groups — the number of fields isn't known at compile time (e.g. "add another phone number", invoice line items).

```typescript
form = this.fb.group({
  name: ['', Validators.required],
  phones: this.fb.array([this.phoneGroup()])     // start with one row
});

phoneGroup() {
  return this.fb.group({
    type: ['mobile', Validators.required],
    number: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]]
  });
}

get phones() { return this.form.get('phones') as FormArray; }

addPhone() { this.phones.push(this.phoneGroup()); }
removePhone(i: number) { this.phones.removeAt(i); }
```

```html
<div formArrayName="phones">
  <div *ngFor="let phone of phones.controls; let i = index" [formGroupName]="i">
    <select formControlName="type"><option value="mobile">Mobile</option><option value="home">Home</option></select>
    <input formControlName="number">
    <button type="button" (click)="removePhone(i)">Remove</button>
  </div>
</div>
<button type="button" (click)="addPhone()">Add phone</button>
```

## Key methods

`push()` adds, `removeAt(i)` removes, `at(i)` accesses a control by index, and the whole array validates as a unit (so you can show a form-level error if the array is empty).

# Custom validators — sync and async?
@ coding | Intermediate | Writing a cross-field synchronous validator and an async validator that checks a username against the server, with debouncing. | Forms

## Synchronous custom validator (cross-field)

```typescript
export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const pass = group.get('password')?.value;
  const confirm = group.get('confirmPassword')?.value;
  return pass === confirm ? null : { mismatch: true };
}

form = this.fb.group({
  password: ['', Validators.required],
  confirmPassword: ['', Validators.required]
}, { validators: passwordsMatch });               // group-level validator
```

## Async validator (server check)

```typescript
export function uniqueUsernameValidator(api: UserService): AsyncValidatorFn {
  return (control: AbstractControl) =>
    control.value
      ? timer(400).pipe(                           // debounce before hitting the server
          switchMap(() => api.checkUsername(control.value)),
          map((taken) => (taken ? { usernameTaken: true } : null)),
          catchError(() => of(null))
        )
      : of(null);
}

username = new FormControl('', {
  validators: [Validators.required],
  asyncValidators: [uniqueUsernameValidator(this.userService)],
  updateOn: 'blur'                                  // avoid hitting the server on every keystroke
});
```

```html
<span *ngIf="username.pending">Checking…</span>
<span *ngIf="username.errors?.['usernameTaken']">Username taken</span>
```

Control status is `PENDING` while an async validator runs, `VALID`/`INVALID` once it resolves.

# Angular change detection strategies — Default vs OnPush, in depth?
@ theory | Advanced | What triggers a check in each strategy, why OnPush needs immutable inputs, and how Signals sidestep the whole problem. | Change Detection & Performance

## Default strategy

On **every** potential event (click, timer, HTTP response, any Zone.js-patched async callback), Angular checks **every component** in the tree, top to bottom, comparing template expressions to their last values. Correct but potentially wasteful at scale.

## OnPush strategy

```typescript
@Component({ selector: 'app-user-card', changeDetection: ChangeDetectionStrategy.OnPush, template: `...` })
export class UserCardComponent { @Input() user!: User; }
```

A component marked `OnPush` is only re-checked when:
1. One of its `@Input()` references **changes** (object identity, not a mutation).
2. An event originates **from within** the component itself (a `(click)` handler it owns).
3. An Observable bound via the `async` pipe emits.
4. `ChangeDetectorRef.markForCheck()` is called explicitly.

## The immutability requirement

```typescript
// WRONG under OnPush: mutating doesn't change the reference Angular compares
this.user.name = 'New name';

// RIGHT: create a new object/array reference
this.user = { ...this.user, name: 'New name' };
```

## Signals change the picture

Components using signals in their templates can be checked **based on which signals actually changed**, regardless of strategy — this is the direction Angular is heading with **zoneless** change detection, making `OnPush` discipline less necessary to hand-roll.

# Zoneless Angular — can you get rid of Zone.js?
@ theory | Advanced | What Zone.js does, why it has downsides, and Angular's experimental zoneless change detection built on signals. | Change Detection & Performance

## What Zone.js does today

Zone.js monkey-patches async browser APIs (`setTimeout`, `Promise`, DOM events, `XMLHttpRequest`) so Angular knows **"something might have changed, run change detection"** without you telling it explicitly. It's why Angular "just works" without manual `markForCheck()` calls in most apps.

## Downsides

- Patches global APIs — can conflict with third-party libraries also doing async work.
- Triggers change detection on async events Angular doesn't actually care about, wasting cycles.
- Adds bundle size and a layer of "magic" that's hard to debug.

## Zoneless (experimental, stabilizing)

```typescript
bootstrapApplication(AppComponent, {
  providers: [provideExperimentalZonelessChangeDetection()]
});
```

Without Zone.js, Angular relies on **signals** to know precisely what changed and schedules change detection only for affected components — more explicit, more predictable, and typically faster, at the cost of needing signal-based (or otherwise explicit) state throughout the app rather than relying on implicit "anything async might have changed something".

## Practical note

Migrating an existing, non-signal-heavy app to zoneless usually means first adopting signals for state that drives the template, since plain mutable fields and manual subscriptions lose their automatic "something changed" trigger once Zone.js is gone.

# Ivy — what changed in Angular's rendering engine?
@ theory | Advanced | The compiler/runtime rewrite that replaced View Engine: incremental DOM, smaller bundles, and better debugging. | Change Detection & Performance

## What Ivy is

**Ivy** is Angular's current compilation and rendering pipeline (default since Angular 9), replacing the older **View Engine**. It's an internal rewrite, invisible in day-to-day component code, but it changed several things that matter in practice.

## Key improvements

| Area | Before (View Engine) | With Ivy |
|---|---|---|
| Rendering model | Virtual-DOM-like diffing of generated factory code | **Incremental DOM**: instructions directly create/update real DOM nodes |
| Bundle size | Larger, less tree-shakable | Each component compiles to independent instructions → better **tree-shaking**, smaller bundles |
| Compilation | Required a full library recompile for AOT consumers | **Locality**: each file compiles independently, faster builds |
| Debugging | Limited | `ng.getComponent(el)`, `ng.getDirectives(el)` and similar dev tools in the console |
| Metadata | `.metadata.json` + "ngfactory" files | None needed — Ivy generates code directly from the `@Component` decorator |

## Why it mattered

Ivy enabled things that came after it: standalone components, better lazy-loaded bundle splitting, and a smaller runtime footprint — most of Angular's recent improvements (Signals included) build on the flexibility Ivy's architecture provides.

# AOT vs JIT compilation?
@ theory | Intermediate | Compiling templates at build time versus in the browser, with the trade-offs in bundle size, startup speed and error detection. | Change Detection & Performance

## Just-in-Time (JIT)

Angular ships the **compiler itself** to the browser, and templates are compiled to JavaScript **at runtime**, in the user's browser, on every page load.

## Ahead-of-Time (AOT) — default for production builds

Templates are compiled to JavaScript **during the build**, so the browser only downloads already-compiled, ready-to-run code.

## Comparison

| | JIT | AOT |
|---|---|---|
| Compiler shipped to browser | Yes (extra ~bundle weight) | No |
| Compilation happens | In the browser, every load | At build time, once |
| Startup speed | Slower (compiles first) | Faster (nothing to compile) |
| Template errors caught | At runtime, in the browser | At **build time** — catches typos/type errors early |
| Bundle size | Larger | Smaller |

## Practical note

`ng build` (production) and `ng serve` both use AOT by default in modern Angular — JIT is largely a legacy/rare mode now (useful mainly for certain plugin/testing scenarios), so in interviews the expected answer is: **always ship AOT-compiled code to production**, for the startup-speed, bundle-size and early-error-detection reasons above.

# What is tree-shaking and how does providedIn: 'root' support it?
@ theory | Intermediate | Removing unused code from the final bundle, and how Angular's DI metadata enables a service to be shaken out if nothing injects it. | Change Detection & Performance

## Tree-shaking

A build-time optimization (via bundlers like esbuild/Webpack/Rollup) that **removes code the app never actually uses** from the final bundle — unused exports, dead branches, and (for Angular specifically) unused services.

## The old way: NgModule providers

```typescript
@NgModule({ providers: [LoggingService] })   // included in the bundle even if nothing injects it
export class AppModule {}
```

Services registered in an `NgModule`'s `providers` array are **always bundled**, because the module system can't statically prove they're unused.

## The Ivy way: providedIn

```typescript
@Injectable({ providedIn: 'root' })
export class LoggingService {}
```

This tells Angular's compiler **where the provider configuration lives right on the class itself**. If no component or service anywhere actually injects `LoggingService`, the bundler can prove it's unreachable and **remove it entirely** from the output — smaller production bundles with zero extra effort.

## Takeaway

Prefer `@Injectable({ providedIn: 'root' })` (or `'platform'`/a specific module) over listing services in `providers` arrays, specifically for this tree-shaking benefit, in addition to it being simpler to write.

# Angular CLI — common commands and schematics?
@ theory | Beginner | The everyday ng commands for generating code, running, building and testing, plus what a schematic actually does. | Tooling & Ecosystem

## Everyday commands

```bash
ng new my-app --standalone                 # scaffold a new project
ng serve                                    # dev server with live reload
ng build                                    # production build (AOT, tree-shaken, minified)
ng test                                     # unit tests (Karma/Jasmine or Jest, depending on setup)
ng e2e                                      # end-to-end tests (if configured)
ng generate component features/user-card    # or: ng g c features/user-card
ng generate service core/auth                # or: ng g s core/auth
ng add @angular/material                     # install + configure a library in one step
ng update                                    # upgrade Angular and its ecosystem together, safely
```

## What a schematic is

A **schematic** is a code-generation/transformation template the CLI runs — `ng generate` and `ng add` are both powered by schematics. Library authors ship their own (`ng add @angular/material` not only installs the package but also configures theming, adds fonts, and updates `angular.json`).

## Why it matters in interviews

The CLI encodes Angular's "opinionated defaults" — consistent file structure, lint rules, build configuration — so teams don't bikeshed tooling, and `ng update` specifically is designed to handle breaking changes with automated migrations where possible.

# State management: NgRx basics (store, actions, reducers, effects, selectors)?
@ theory | Advanced | Redux-style unidirectional state management for Angular: the five core pieces and how data flows through them. | State Management

## The pieces

| Piece | Role |
|---|---|
| **Store** | A single, app-wide observable state tree |
| **Action** | A plain object describing "what happened" (`{ type: '[Cart] Add Item', item }`) |
| **Reducer** | A pure function: `(state, action) => newState` |
| **Effect** | Handles side effects (HTTP calls) triggered by actions, dispatching new actions with the result |
| **Selector** | A memoized function that reads a slice of state |

## Example

```typescript
export const addItem = createAction('[Cart] Add Item', props<{ item: Item }>());

export const cartReducer = createReducer(initialState,
  on(addItem, (state, { item }) => ({ ...state, items: [...state.items, item] }))
);

@Injectable()
export class CartEffects {
  loadCart$ = createEffect(() => this.actions$.pipe(
    ofType(loadCart),
    switchMap(() => this.api.getCart().pipe(map((items) => loadCartSuccess({ items }))))
  ));
  constructor(private actions$: Actions, private api: CartApi) {}
}

export const selectTotal = createSelector(selectCartItems, (items) => items.reduce((s, i) => s + i.price, 0));
```

```typescript
this.store.dispatch(addItem({ item }));
total$ = this.store.select(selectTotal);
```

## Why bother

Unidirectional data flow makes state changes **traceable and debuggable** (Redux DevTools time-travel), at the cost of noticeably more boilerplate than a plain service — worth it mainly for large apps with complex, widely-shared state.

# NgRx vs plain services (RxJS/Signals) — when do you need it?
@ theory | Advanced | Weighing NgRx's boilerplate and tooling against simpler state patterns, and a practical decision framework. | State Management

## The trade-off

NgRx gives you a single, inspectable, time-travel-debuggable state tree with strict unidirectional flow — at the cost of substantial boilerplate (actions, reducers, effects, selectors) for even simple state changes.

## When NgRx earns its keep

- State is **shared across many unrelated parts** of a large app, and tracing "what changed this and why" matters.
- You need **time-travel debugging**, action replay, or strict undo/redo.
- A big team benefits from the **enforced structure** (every change goes through an action — no surprises from a service method mutating something unexpectedly).

## When a plain service is enough

- State is local to a **feature**, not the whole app.
- A `providedIn: 'root'` service holding a `BehaviorSubject` (or, increasingly, **signals**) gives you shared, reactive state with a fraction of the ceremony.

```typescript
@Injectable({ providedIn: 'root' })
export class CartStore {
  items = signal<Item[]>([]);
  total = computed(() => this.items().reduce((s, i) => s + i.price, 0));
  add(item: Item) { this.items.update((l) => [...l, item]); }
}
```

## Modern guidance

Many teams now start with signal-based services and only reach for NgRx (or lighter alternatives like NgRx SignalStore / Elf) once state complexity genuinely demands the structure — "NgRx by default" is less common advice than it was a few years ago.

# Testing: TestBed and shallow vs deep component tests?
@ coding | Intermediate | Configuring Angular's test module, querying the rendered DOM, and the trade-off between stubbing child components and testing the real tree. | Testing

## TestBed setup

```typescript
describe('UserCardComponent', () => {
  let fixture: ComponentFixture<UserCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [UserCardComponent] }).compileComponents();
    fixture = TestBed.createComponent(UserCardComponent);
    fixture.componentInstance.user = { id: 1, name: 'Asha' };
    fixture.detectChanges();                      // triggers ngOnInit + first render
  });

  it('renders the user name', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h3')?.textContent).toContain('Asha');
  });

  it('emits select on click', () => {
    spyOn(fixture.componentInstance.select, 'emit');
    el.querySelector('button')!.dispatchEvent(new Event('click'));
    expect(fixture.componentInstance.select.emit).toHaveBeenCalled();
  });
});
```

## Shallow vs deep

| | Shallow | Deep (integration) |
|---|---|---|
| Child components | Stubbed/replaced with `NO_ERRORS_SCHEMA` or fakes | Rendered for real |
| Speed | Fast | Slower |
| What it verifies | This component's own logic/template in isolation | The whole sub-tree working together |

Favor shallow unit tests for most components, and a smaller number of deeper integration tests for critical flows (checkout, login) where interaction between components matters.

# Testing services with HttpTestingController?
@ coding | Intermediate | Mocking HttpClient requests in unit tests: expecting a request, flushing a response, and asserting no outstanding requests remain. | Testing

## Setup

```typescript
describe('UserService', () => {
  let service: UserService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [UserService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(UserService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());             // fails the test if requests were expected but not made
```

## Asserting a request and controlling the response

```typescript
  it('fetches a user by id', () => {
    service.getUser(42).subscribe((user) => expect(user.name).toBe('Asha'));

    const req = httpMock.expectOne('/api/users/42');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 42, name: 'Asha' });           // simulate the server's response
  });

  it('handles a 404', () => {
    service.getUser(999).subscribe({ error: (err) => expect(err.status).toBe(404) });
    httpMock.expectOne('/api/users/999').flush('Not found', { status: 404, statusText: 'Not Found' });
  });
});
```

## Why it matters

`HttpTestingController` lets you test the service's logic (mapping, error handling, retries) **without a real network call**, while still exercising the actual `HttpClient` code path, not a hand-rolled mock.

# Performance optimization checklist for Angular apps?
@ theory | Advanced | The main levers for a faster Angular app: change detection strategy, lazy loading, trackBy, virtual scrolling, and bundle analysis. | Testing

## Checklist

| Lever | What it does |
|---|---|
| **OnPush / Signals** | Skip change-detection work for components whose inputs/signals haven't changed |
| **`track`/`trackBy` in lists** | Avoid recreating DOM nodes for unchanged items |
| **Lazy loading** (`loadComponent`/`loadChildren`) | Smaller initial bundle; feature code loads on demand |
| **`@defer` blocks** | Defer rendering of below-the-fold or non-critical content until needed/visible |
| **Virtual scrolling** (`cdk-virtual-scroll-viewport`) | Render only the visible rows of a huge list |
| **Pure pipes over methods in templates** | Avoid re-running an expensive function on every change-detection cycle |
| **`trackBy` + immutable updates** | Lets `OnPush` actually skip work instead of always re-rendering |
| **Bundle analysis** (`ng build --stats-json` + `webpack-bundle-analyzer` / `source-map-explorer`) | Find and remove unexpectedly large dependencies |
| **Image optimization** (`NgOptimizedImage`) | Lazy-load, correctly size, and prioritize above-the-fold images |

## The anti-pattern to watch for

```html
<!-- recalculates getFilteredItems() on EVERY change detection run, for the whole component tree -->
<li *ngFor="let i of getFilteredItems()">{{ i.name }}</li>
```

Replace method calls in templates with a **pure pipe**, a **computed signal**, or data pre-computed once in the component — this single change is often the biggest, cheapest win in a sluggish Angular app.
