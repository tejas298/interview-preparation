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
