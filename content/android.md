# Activity lifecycle?
@ theory | Beginner | The standard callback sequence an Activity goes through from creation to destruction, with what belongs in each method. | Fundamentals

## The lifecycle methods

```text
onCreate() -> onStart() -> onResume() -> [RUNNING] -> onPause() -> onStop() -> onDestroy()
                  ^                                        |
                  '------------- onRestart() <--------------'
```

| Method | When it's called | What belongs here |
|---|---|---|
| `onCreate()` | Activity first created | Inflate layout, set up ViewModel, one-time initialization |
| `onStart()` | Becoming visible | Start things that need to be visible |
| `onResume()` | Gaining focus, interactive | Start camera previews, sensors, resume animations |
| `onPause()` | Losing focus (another activity appearing on top) | Release resources shared system-wide (camera), save lightweight state, pause animations |
| `onStop()` | No longer visible | Release heavier resources, stop location updates |
| `onDestroy()` | Being destroyed | Final cleanup — unregister listeners created in `onCreate` |

## Example

```kotlin
class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
    }
    override fun onPause() {
        super.onPause()
        camera?.release()        // release shared hardware resource promptly
    }
}
```

## Key facts

- `onPause()` must return **quickly** — the system waits for it before showing the next activity.
- Configuration changes (rotation) by default **destroy and recreate** the activity — use `ViewModel`/`onSaveInstanceState` to survive this.
- `onDestroy()` isn't always guaranteed to run (the system can kill the process outright under memory pressure) — don't rely on it for critical cleanup that must always happen.

# Fragment lifecycle and Fragment vs Activity?
@ theory | Intermediate | The additional view-related lifecycle callbacks a Fragment has beyond an Activity's, and why Fragments exist alongside Activities. | Fundamentals

## Why Fragments exist

A **Fragment** is a reusable portion of UI and behavior that can be combined within an Activity — originally for tablet layouts showing multiple panes, now the standard building block for Jetpack Navigation-based single-Activity apps.

## Fragment lifecycle (superset of Activity's, with view-specific callbacks)

```text
onAttach() -> onCreate() -> onCreateView() -> onViewCreated() -> onStart() -> onResume()
     -> onPause() -> onStop() -> onDestroyView() -> onDestroy() -> onDetach()
```

| Extra callback | Purpose |
|---|---|
| `onAttach()` | Fragment attached to its host Activity |
| `onCreateView()` | Inflate and **return** the fragment's view hierarchy |
| `onViewCreated()` | View exists — safe to set up view-binding, listeners |
| `onDestroyView()` | The view is destroyed, but the **Fragment instance may still exist** (e.g. in the back stack) |

## Fragment vs Activity

| | Activity | Fragment |
|---|---|---|
| Can exist without a host | Yes | **No** — always lives inside an Activity |
| Reusable across screens | Less common | Designed to be composed/reused |
| Has its own lifecycle | Yes | Yes, but tied to its host Activity's |
| Back stack | Managed by the system | Managed explicitly via `FragmentManager` or Navigation component |

## A common pitfall

```kotlin
override fun onDestroyView() {
    super.onDestroyView()
    _binding = null   // MUST null out view binding here -- the Fragment instance can outlive its view
}
```
Holding a view reference past `onDestroyView()` is a classic Fragment memory leak, since the Fragment object itself may persist (e.g. on the back stack) after its view is destroyed.

# What is Jetpack Compose and how does it differ from the View system?
@ theory | Intermediate | Android's modern declarative UI toolkit versus the older imperative XML + View hierarchy, with the same UI built both ways. | Fundamentals

## The old way: imperative Views + XML

```xml
<TextView android:id="@+id/counterText" android:text="0" />
<Button android:id="@+id/incrementButton" android:text="+1" />
```
```kotlin
val textView = findViewById<TextView>(R.id.counterText)
val button = findViewById<Button>(R.id.incrementButton)
var count = 0
button.setOnClickListener {
    count++
    textView.text = count.toString()   // you manually update the view when state changes
}
```

## The new way: declarative Compose

```kotlin
@Composable
fun Counter() {
    var count by remember { mutableStateOf(0) }
    Column {
        Text("$count")
        Button(onClick = { count++ }) { Text("+1") }   // UI is a FUNCTION of state; Compose handles updating the screen
    }
}
```

## Key differences

| | View system (XML + Kotlin/Java) | Jetpack Compose |
|---|---|---|
| Paradigm | Imperative — you mutate views manually | **Declarative** — describe the UI for a given state |
| UI definition | XML layout files + code | Kotlin functions (`@Composable`) only |
| Updating the UI | Manual `findViewById` + `.text =` | Automatic **recomposition** when state changes |
| Boilerplate | View binding, adapters, ViewHolders | Much less — no explicit view lookups |

## Why it matters

Compose eliminates an entire class of bugs where the UI and the underlying state drift out of sync (forgetting to update a TextView after changing a variable) — the UI is always a direct, automatically-updated reflection of current state.

# State management in Compose (remember, mutableStateOf, state hoisting)?
@ coding | Intermediate | How Compose tracks and reacts to state, and the state-hoisting pattern that keeps composables reusable and testable. | Fundamentals

## remember + mutableStateOf — state that survives recomposition

```kotlin
@Composable
fun Counter() {
    var count by remember { mutableStateOf(0) }   // survives recomposition, lost on configuration change
    Button(onClick = { count++ }) { Text("Count: $count") }
}
```
`remember` keeps a value alive across **recompositions** (re-running the composable function); without it, `count` would reset to its initial value on every recomposition.

## State hoisting — moving state up to make a composable stateless/reusable

```kotlin
// Stateless composable: doesn't own the state, just displays and reports events
@Composable
fun Counter(count: Int, onIncrement: () -> Unit) {
    Button(onClick = onIncrement) { Text("Count: $count") }
}

// Caller owns and "hoists" the state
@Composable
fun CounterScreen() {
    var count by remember { mutableStateOf(0) }
    Counter(count = count, onIncrement = { count++ })
}
```

## Why hoist state

- The `Counter` composable becomes **reusable and testable in isolation** — it has no hidden internal state to set up.
- The parent can **coordinate** state across multiple children (e.g. resetting several counters together), which wouldn't be possible if each owned its own private state.
- This is the Compose equivalent of React's "lift state up" pattern — same underlying idea.

## Surviving configuration changes: rememberSaveable

```kotlin
var count by rememberSaveable { mutableStateOf(0) }   // ALSO survives activity recreation (rotation)
```

# Recomposition — what triggers it and how do you avoid unnecessary recomposition?
@ theory | Advanced | How Compose decides which composables to re-run when state changes, and the techniques (stable types, keys, derivedStateOf) to minimize wasted work. | Fundamentals

## What triggers recomposition

Compose **re-executes** a composable function (and only the smallest necessary subset of the UI tree) whenever a `State` object it **reads** changes.

```kotlin
@Composable
fun Screen() {
    var count by remember { mutableStateOf(0) }
    Text("Static text")                 // does NOT recompose -- reads no state
    Text("Count: $count")                // recomposes when `count` changes
    Button(onClick = { count++ }) { Text("+1") }
}
```
Compose is smart enough to **skip** recomposing `Text("Static text")` even though it's in the same function, because it tracks reads at a fine granularity.

## Unnecessary recomposition causes

```kotlin
// WRONG: creates a new lambda/object reference every recomposition, defeats skipping optimizations
@Composable
fun Parent() {
    Child(onClick = { doSomething() })    // new lambda instance every time Parent recomposes
}

// Unstable parameter types (a mutable class without @Stable/@Immutable) also prevent skipping
data class UserState(var name: String)   // 'var' makes this UNSTABLE -- Compose can't assume it won't silently change
```

## Fixes

```kotlin
data class UserState(val name: String)   // 'val' + data class: Compose can treat this as STABLE

val derivedValue by remember {
    derivedStateOf { items.filter { it.isActive }.size }   // only recomposes when the DERIVED result changes, not on every items change
}
```

## Why it matters

Excessive, unnecessary recomposition is the most common Compose performance problem — use the Layout Inspector's recomposition counts to find composables re-running more often than their actual displayed content changes, then apply stable types, hoisted/stable lambdas, and `derivedStateOf` to fix it.

# ViewModel and why does it survive configuration changes?
@ coding | Intermediate | How ViewModel is retained across activity/fragment recreation, and the architecture pattern it enables for separating UI state from UI controllers. | Fundamentals

## The problem it solves

A configuration change (screen rotation) **destroys and recreates** the Activity/Fragment by default — any plain variable holding UI state (a loaded list, form input) would be lost and need refetching.

```kotlin
class UserViewModel : ViewModel() {
    private val _user = MutableLiveData<User>()
    val user: LiveData<User> = _user

    fun loadUser(id: String) {
        viewModelScope.launch {              // tied to the ViewModel's own lifecycle, not the Activity's
            _user.value = repository.getUser(id)
        }
    }
}
```

```kotlin
class UserActivity : AppCompatActivity() {
    private val viewModel: UserViewModel by viewModels()   // same instance survives rotation

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        viewModel.user.observe(this) { user -> updateUi(user) }
        if (savedInstanceState == null) viewModel.loadUser("42")   // only load once, not on every rotation
    }
}
```

## Why it survives rotation

The `ViewModel` is retained by the **ViewModelStore**, which is kept alive across a configuration-change-triggered recreation (the system specifically recognizes this case and reattaches the same `ViewModelStore` to the new Activity instance) — it's only cleared when the Activity **finishes** for real, not just on rotation.

## Why it matters architecturally

`ViewModel` decouples UI **state and logic** from the UI **controller** (Activity/Fragment, which can be destroyed and recreated at any time) — the ViewModel survives, the UI layer just observes and re-renders, matching the MVVM pattern used throughout modern Android.

# LiveData vs StateFlow?
@ theory | Advanced | Two observable holder types for exposing state from a ViewModel, with their lifecycle-awareness and Kotlin-coroutines-ecosystem differences. | Fundamentals

## LiveData — lifecycle-aware, Android-specific

```kotlin
private val _user = MutableLiveData<User>()
val user: LiveData<User> = _user

// in the Activity/Fragment
viewModel.user.observe(viewLifecycleOwner) { user -> updateUi(user) }
```
Automatically stops delivering updates when the observer's lifecycle isn't at least `STARTED`, and resumes when it is — built specifically to avoid updating a destroyed/backgrounded UI.

## StateFlow — Kotlin coroutines' equivalent, not Android-specific

```kotlin
private val _user = MutableStateFlow<User?>(null)
val user: StateFlow<User?> = _user.asStateFlow()

// in the Activity/Fragment
lifecycleScope.launch {
    repeatOnLifecycle(Lifecycle.State.STARTED) {    // manually scope collection to the lifecycle
        viewModel.user.collect { user -> updateUi(user) }
    }
}
```
`StateFlow` is plain Kotlin (usable in non-Android Kotlin code too, like a backend), always has a **current value** (unlike a generic `Flow`), and integrates naturally with coroutines (`combine`, `map`, `debounce` operators).

## Comparison

| | LiveData | StateFlow |
|---|---|---|
| Platform | Android-specific | Pure Kotlin (any platform) |
| Lifecycle awareness | Built-in | Manual, via `repeatOnLifecycle` |
| Operators | Limited (`Transformations.map`) | Full Kotlin Flow operator set |
| Always has a current value | Yes | Yes (unlike plain `Flow`) |
| Current direction | Legacy-maintained | **Recommended** for new code |

## Guidance

Google's current recommendation is **StateFlow** for new code, since it's more powerful (full Flow operators) and not Android-specific — `LiveData` remains common in older or Java-interop codebases where its simpler, automatically-lifecycle-aware `observe()` API was convenient.

# Kotlin Coroutines — basics?
@ coding | Intermediate | Launching asynchronous work with launch/async, suspend functions, and why coroutines are lighter-weight than threads. | Fundamentals

## suspend functions — pausable, non-blocking

```kotlin
suspend fun fetchUser(id: String): User {
    return apiService.getUser(id)    // suspends here without blocking the underlying thread
}
```
A `suspend` function can **pause** at a suspension point (like a network call) and resume later, **without blocking the thread** it was running on — the thread is freed to do other work in the meantime.

## launch — fire and forget, no result returned

```kotlin
viewModelScope.launch {
    val user = fetchUser("42")
    _userState.value = user
}
```

## async/await — run concurrently, get a result back

```kotlin
viewModelScope.launch {
    val userDeferred = async { fetchUser("42") }
    val ordersDeferred = async { fetchOrders("42") }    // runs CONCURRENTLY with the user fetch
    val user = userDeferred.await()
    val orders = ordersDeferred.await()
}
```

## Why coroutines over raw threads

Creating a thread is relatively expensive (memory, OS scheduling overhead); coroutines are **much lighter** — thousands can run "concurrently" multiplexed over a small thread pool, since a suspended coroutine doesn't occupy a thread while waiting.

```kotlin
// sequential by accident (common mistake)
val user = fetchUser("42")        // waits here before starting the next line
val orders = fetchOrders("42")

// concurrent (correct, when independent)
val user = async { fetchUser("42") }
val orders = async { fetchOrders("42") }
```

# Coroutine scopes and structured concurrency?
@ coding | Advanced | viewModelScope and lifecycleScope, and how structured concurrency guarantees no coroutine outlives its intended lifetime, avoiding leaks. | Fundamentals

## The problem structured concurrency solves

Launching a coroutine with no defined "owner" risks it continuing to run (and holding references) even after the component that started it is gone — a classic source of leaks and crashes ("update a destroyed Activity's UI").

## viewModelScope — tied to the ViewModel's lifecycle

```kotlin
class UserViewModel : ViewModel() {
    fun loadUser(id: String) {
        viewModelScope.launch {            // automatically cancelled when the ViewModel is cleared
            _user.value = repository.getUser(id)
        }
    }
}
```

## lifecycleScope — tied to an Activity/Fragment's lifecycle

```kotlin
class UserFragment : Fragment() {
    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        viewLifecycleOwner.lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {   // suspends/cancels work automatically outside STARTED
                viewModel.user.collect { updateUi(it) }
            }
        }
    }
}
```

## Structured concurrency: parent-child relationships

```kotlin
viewModelScope.launch {           // parent coroutine
    launch { task1() }              // child
    launch { task2() }              // child
}   // the parent doesn't complete until BOTH children complete; cancelling the parent cancels both children
```

## Why it matters

A coroutine launched in a properly scoped builder is **automatically cancelled** when its owning scope ends (ViewModel cleared, Fragment's view destroyed) — you get correct cleanup "for free" instead of needing to manually track and cancel every background operation yourself, which was a common source of bugs with older approaches like raw `AsyncTask` or unmanaged threads.

# Dispatchers (Main, IO, Default)?
@ coding | Intermediate | Which thread pool a coroutine actually runs on, and choosing the right dispatcher for UI work, I/O, and CPU-bound computation. | Fundamentals

## The three common dispatchers

| Dispatcher | Backed by | Use for |
|---|---|---|
| **Dispatchers.Main** | The Android UI thread | Updating UI, calling view methods |
| **Dispatchers.IO** | A large pool, optimized for blocking I/O | Network calls, database/disk access, file operations |
| **Dispatchers.Default** | A pool sized to CPU core count | CPU-intensive work: sorting, parsing large data, complex calculations |

## Switching dispatchers within a coroutine

```kotlin
viewModelScope.launch(Dispatchers.Main) {           // starts on Main
    val user = withContext(Dispatchers.IO) {          // switches to IO for the blocking call
        apiService.getUser(id)                         // runs on an IO thread
    }                                                    // automatically switches BACK to Main here
    updateUi(user)                                       // safely back on the Main thread
}
```

## Why the distinction matters

Doing network/disk I/O on `Dispatchers.Main` **blocks the UI thread**, causing jank or an ANR (Application Not Responding). Doing CPU-heavy work on `Dispatchers.IO` wastes that pool's design (optimized for many blocked-waiting threads, not raw CPU throughput) — `Dispatchers.Default`'s pool is sized to actual CPU cores for that purpose instead.

## Common mistake

```kotlin
// WRONG: viewModelScope.launch defaults to Dispatchers.Main.immediate -- this blocks the UI thread
viewModelScope.launch {
    val data = database.query()   // a blocking DB call directly on Main!
}

// RIGHT
viewModelScope.launch {
    val data = withContext(Dispatchers.IO) { database.query() }
}
```

# Room database — basics?
@ coding | Intermediate | Android Jetpack's SQLite abstraction: Entity, DAO and Database classes, with compile-time query verification. | Fundamentals

## The three pieces

```kotlin
@Entity(tableName = "users")
data class User(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val email: String
)

@Dao
interface UserDao {
    @Query("SELECT * FROM users WHERE id = :id")
    suspend fun getUser(id: Long): User?

    @Query("SELECT * FROM users ORDER BY name")
    fun getAllUsers(): Flow<List<User>>        // Flow: automatically emits again when the table changes

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(user: User)

    @Delete
    suspend fun delete(user: User)
}

@Database(entities = [User::class], version = 1)
abstract class AppDatabase : RoomDatabase() {
    abstract fun userDao(): UserDao
}
```

## Building the database instance

```kotlin
val db = Room.databaseBuilder(context, AppDatabase::class.java, "app.db")
    .build()
```

## Why Room over raw SQLite

- **Compile-time query verification** — a typo in `@Query` SQL is caught at **build time**, not as a runtime crash.
- Generates all the boilerplate `SQLiteOpenHelper`/`Cursor` code for you.
- **Flow/LiveData return types** automatically re-emit when the underlying table changes — no manual "refresh after insert" logic needed.
- Built-in **migration** support (`Migration` objects) for schema version upgrades, rather than hand-rolled `onUpgrade()` SQL.

## Pitfall

All database operations must run **off the main thread** (Room enforces this by default and crashes if you try to query synchronously on Main) — always use `suspend` DAO functions, called from a coroutine on `Dispatchers.IO`.

# Retrofit for networking?
@ coding | Intermediate | Declaring a type-safe HTTP API interface and Retrofit generating the implementation, with coroutine suspend functions and error handling. | Fundamentals

## Declaring the API as an interface

```kotlin
interface ApiService {
    @GET("users/{id}")
    suspend fun getUser(@Path("id") id: String): User

    @POST("orders")
    suspend fun createOrder(@Body order: OrderRequest): Response<Order>

    @GET("orders")
    suspend fun getOrders(@Query("status") status: String? = null): List<Order>
}
```

## Building the client

```kotlin
val retrofit = Retrofit.Builder()
    .baseUrl("https://api.example.com/")
    .addConverterFactory(GsonConverterFactory.create())   // or Moshi/kotlinx.serialization
    .client(
        OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .addInterceptor(HttpLoggingInterceptor().setLevel(HttpLoggingInterceptor.Level.BODY))
            .build()
    )
    .build()

val api = retrofit.create(ApiService::class.java)
```

## Calling it from a ViewModel

```kotlin
fun loadUser(id: String) {
    viewModelScope.launch {
        try {
            val user = api.getUser(id)      // suspend function -- Retrofit handles the IO dispatching internally
            _userState.value = UiState.Success(user)
        } catch (e: HttpException) {
            _userState.value = UiState.Error(e.code())
        } catch (e: IOException) {
            _userState.value = UiState.Error(message = "Network error")
        }
    }
}
```

## Why it's standard

Retrofit turns an HTTP API into a **type-safe Kotlin interface** — you call a normal suspend function and get a deserialized object back, with the HTTP request/response/JSON parsing details fully abstracted away.

# Dependency Injection with Hilt/Dagger?
@ coding | Advanced | How Hilt simplifies Dagger's compile-time DI for Android, with module, injection and ViewModel examples. | Fundamentals

## Why DI matters on Android

Without DI, classes construct their own dependencies (`UserRepository(ApiService(), Database())`), making them hard to test (can't substitute a fake) and tightly coupled to concrete implementations.

## Hilt — Dagger with Android-specific boilerplate removed

```kotlin
@HiltAndroidApp
class MyApplication : Application()

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {
    @Provides
    @Singleton
    fun provideApiService(): ApiService =
        Retrofit.Builder().baseUrl(BASE_URL).build().create(ApiService::class.java)
}

class UserRepository @Inject constructor(private val api: ApiService) {   // Hilt provides `api` automatically
    suspend fun getUser(id: String) = api.getUser(id)
}

@HiltViewModel
class UserViewModel @Inject constructor(
    private val repository: UserRepository      // Hilt injects the repository, which injects ApiService
) : ViewModel() { }

@AndroidEntryPoint
class UserActivity : AppCompatActivity() {
    private val viewModel: UserViewModel by viewModels()   // Hilt wires up the whole dependency graph
}
```

## Why it matters for testability

```kotlin
class FakeUserRepository : UserRepository(FakeApiService()) { }   // substitute for tests

@TestInstallIn(components = [SingletonComentral::class], replaces = [NetworkModule::class])
object FakeNetworkModule { @Provides fun provideFakeApi(): ApiService = FakeApiService() }
```

Dependencies are **provided from outside**, not constructed internally — a test can swap in fakes/mocks without changing the class under test at all, which is the whole point of dependency injection.

## Hilt vs raw Dagger

Hilt generates most of the Android-specific boilerplate (components tied to Activity/Fragment/ViewModel lifecycles) that raw Dagger required writing by hand — it's effectively "Dagger, with Android's standard setup done for you", and is Google's current recommendation for Android DI.

# MVVM architecture in Android?
@ theory | Intermediate | Model-View-ViewModel: separating UI, state/logic, and data, with the data flow and why it's Google's recommended architecture. | Fundamentals

## The three layers

```text
View (Activity/Fragment/Composable) <--observes--> ViewModel <--calls--> Model (Repository, data sources)
        |                                              ^
        '------------- user actions ------------------'
```

| Layer | Responsibility |
|---|---|
| **View** | Displays UI, forwards user actions, contains **no business logic** |
| **ViewModel** | Holds UI state, exposes it as `StateFlow`/`LiveData`, handles user actions, survives configuration changes |
| **Model** | Repository + data sources (network, database) — the actual data and business rules |

## Example

```kotlin
class UserViewModel(private val repository: UserRepository) : ViewModel() {
    private val _uiState = MutableStateFlow<UiState>(UiState.Loading)
    val uiState: StateFlow<UiState> = _uiState

    fun loadUser(id: String) {
        viewModelScope.launch {
            _uiState.value = try {
                UiState.Success(repository.getUser(id))
            } catch (e: Exception) {
                UiState.Error(e.message)
            }
        }
    }
}

class UserActivity : AppCompatActivity() {
    private val viewModel: UserViewModel by viewModels()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lifecycleScope.launch {
            viewModel.uiState.collect { state -> render(state) }   // View just renders whatever state it's given
        }
    }
}
```

## Why Google recommends it

The View has **no logic to test independently** — all meaningful logic lives in the ViewModel, which can be **unit tested without any Android framework dependencies** (no Activity, no device needed), since it only depends on the Repository interface.

# MVI vs MVVM?
@ theory | Advanced | Unidirectional, single-state-object architecture versus MVVM's more flexible observable properties, with the trade-offs. | Fundamentals

## MVVM — ViewModel exposes separate observable properties

```kotlin
class UserViewModel : ViewModel() {
    val user: StateFlow<User?> = ...
    val isLoading: StateFlow<Boolean> = ...
    val error: StateFlow<String?> = ...
}
```
Multiple independent streams — flexible, but the View must coordinate reading all of them together, and invalid combinations (loading=true AND error="something" at once) are possible unless carefully guarded.

## MVI — Model-View-Intent: one single state object, unidirectional flow

```kotlin
data class UserUiState(
    val user: User? = null,
    val isLoading: Boolean = false,
    val error: String? = null
)

sealed class UserIntent {
    data class LoadUser(val id: String) : UserIntent()
    object Retry : UserIntent()
}

class UserViewModel : ViewModel() {
    private val _state = MutableStateFlow(UserUiState())
    val state: StateFlow<UserUiState> = _state

    fun handleIntent(intent: UserIntent) {
        when (intent) {
            is UserIntent.LoadUser -> loadUser(intent.id)
            is UserIntent.Retry -> loadUser(lastId)
        }
    }

    private fun loadUser(id: String) {
        _state.update { it.copy(isLoading = true, error = null) }
        viewModelScope.launch {
            _state.update {
                try { it.copy(isLoading = false, user = repository.getUser(id)) }
                catch (e: Exception) { it.copy(isLoading = false, error = e.message) }
            }
        }
    }
}
```

## Comparison

| | MVVM | MVI |
|---|---|---|
| State shape | Several independent properties | **One** immutable state object |
| Invalid state combinations | Possible unless carefully managed | Prevented — the whole state is replaced atomically |
| User actions | Direct method calls on the ViewModel | Explicit `Intent`/`Action` objects, dispatched through one entry point |
| Predictability/debuggability | Good | **Excellent** — every state is a single snapshot, easy to log/replay |
| Boilerplate | Less | More (sealed classes for every intent/state) |

## Guidance

MVI's single-state-object discipline shines for **complex screens** with many interdependent pieces of state (forms, multi-step flows) where invalid combinations are a real risk. For simpler screens, plain MVVM with a few `StateFlow` properties is often simpler and sufficient.

# Intent — explicit vs implicit?
@ coding | Beginner | Starting a known component directly versus asking the system to find any component that can handle an action, with examples of each. | Fundamentals

## Explicit Intent — target a specific component

```kotlin
val intent = Intent(this, DetailActivity::class.java)
intent.putExtra("userId", "42")
startActivity(intent)
```
You name the **exact class** to start — used for navigation within your own app, where you know precisely which Activity/Service should handle it.

## Implicit Intent — describe an action, let the system find a handler

```kotlin
val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))
startActivity(intent)         // the system shows a chooser, or opens the user's default browser

val shareIntent = Intent(Intent.ACTION_SEND).apply {
    type = "text/plain"
    putExtra(Intent.EXTRA_TEXT, "Check this out!")
}
startActivity(Intent.createChooser(shareIntent, "Share via"))
```
You describe **what you want done** (view a URL, share text, pick a contact), and Android resolves it to whichever installed app(s) declare they can handle that action — possibly showing the user a chooser if several can.

## How the system matches an implicit intent

```xml
<!-- in another app's manifest -->
<activity android:name=".ShareReceiverActivity">
    <intent-filter>
        <action android:name="android.intent.action.SEND" />
        <category android:name="android.intent.category.DEFAULT" />
        <data android:mimeType="text/plain" />
    </intent-filter>
</activity>
```
Apps declare `<intent-filter>` elements in their manifest describing which implicit intents they can handle — the system matches your Intent's action/category/data against all installed apps' filters.

## Guidance

Use explicit intents for navigation **within your own app** (you always know the target class); use implicit intents to **delegate to other apps** or the system for capabilities you don't want to implement yourself (sharing, opening a URL, picking a photo, sending an email).

# Services: Foreground vs Background, and WorkManager?
@ theory | Advanced | The three ways to run work outside the UI, their visibility/restriction trade-offs, and when to use each given modern background-execution limits. | Fundamentals

## Background Service (heavily restricted on modern Android)

```kotlin
class SyncService : Service() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // do work
        return START_NOT_STICKY
    }
    override fun onBind(intent: Intent?): IBinder? = null
}
```
Since Android 8 (API 26), the OS **aggressively restricts** what a plain background service can do while the app isn't visible — it can be killed quickly to conserve battery/memory.

## Foreground Service — for work the user should know is happening

```kotlin
class MusicPlaybackService : Service() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = buildPlaybackNotification()
        startForeground(NOTIFICATION_ID, notification)   // REQUIRED: a persistent, visible notification
        return START_STICKY
    }
}
```
Must show a **persistent notification** so the user is always aware it's running (music playback, an active navigation session, an ongoing call) — in exchange, it's much less likely to be killed by the system.

## WorkManager — deferrable, guaranteed background work

```kotlin
class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        return try {
            syncData()
            Result.success()
        } catch (e: Exception) {
            Result.retry()
        }
    }
}

val syncRequest = PeriodicWorkRequestBuilder<SyncWorker>(1, TimeUnit.HOURS)
    .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
    .build()
WorkManager.getInstance(context).enqueue(syncRequest)
```

## Choosing

| Need | Use |
|---|---|
| User-visible, ongoing work (music, navigation) | **Foreground Service** |
| Deferrable work, even if the app is killed/device reboots | **WorkManager** |
| Immediate, short-lived work tied to the current screen | A coroutine in `lifecycleScope`/`viewModelScope` |

WorkManager is the modern, recommended choice for "do this eventually, reliably, respecting constraints (network, battery)" — it handles rescheduling across app restarts and device reboots automatically.

# Broadcast receivers?
@ coding | Intermediate | Reacting to system-wide or app-wide events (battery, connectivity, custom app events), with registration approaches and modern restrictions. | Fundamentals

## What they're for

A **BroadcastReceiver** lets a component respond to system-wide or app-wide **events** it didn't directly trigger — battery level changes, connectivity changes, a custom event broadcast by another part of your own app.

```kotlin
class BatteryLowReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BATTERY_LOW) {
            notifyUserToSaveBattery()
        }
    }
}
```

## Registering: manifest-declared vs dynamic (context-registered)

```xml
<!-- Manifest-declared: works even if the app isn't running -- but HEAVILY restricted since Android 8 for most implicit broadcasts -->
<receiver android:name=".BatteryLowReceiver">
    <intent-filter><action android:name="android.intent.action.BATTERY_LOW" /></intent-filter>
</receiver>
```

```kotlin
// Dynamic: registered in code, only active while the component is alive
val receiver = BatteryLowReceiver()
registerReceiver(receiver, IntentFilter(Intent.ACTION_BATTERY_LOW))
// MUST unregister to avoid a leak:
override fun onDestroy() { unregisterReceiver(receiver); super.onDestroy() }
```

## Why manifest-declared broadcasts are restricted

Since Android 8, most **implicit** broadcasts (ones not specifically targeted at your app) can no longer wake up an app via a manifest-declared receiver — this was a significant battery drain source when many installed apps all registered for common system events. Use dynamic registration, or `WorkManager`/`JobScheduler` for most background-triggered work instead.

## Custom app-internal events

```kotlin
LocalBroadcastManager is deprecated -- prefer a shared Flow/SharedFlow, or a library like EventBus, for in-app events now
```
For communication **within your own app**, a `SharedFlow` in a shared ViewModel/singleton is now the recommended pattern over broadcast receivers.

# Content providers?
@ coding | Advanced | Exposing structured data to other apps through a standard interface, with a custom provider and the system providers it builds on. | Fundamentals

## What they're for

A **ContentProvider** exposes your app's data to **other apps** (or even other processes within your own app) through a standard, permission-controlled interface — the mechanism behind the system's own Contacts, MediaStore, and Calendar providers.

## Using an existing content provider

```kotlin
val cursor = contentResolver.query(
    MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
    arrayOf(MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME),
    null, null, null
)
cursor?.use {
    while (it.moveToNext()) {
        val name = it.getString(it.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME))
    }
}
```

## Defining a custom content provider

```kotlin
class NotesProvider : ContentProvider() {
    override fun query(uri: Uri, projection: Array<String>?, selection: String?,
                        selectionArgs: Array<String>?, sortOrder: String?): Cursor? {
        return database.query("notes", projection, selection, selectionArgs, null, null, sortOrder)
    }
    override fun insert(uri: Uri, values: ContentValues?): Uri? { ... }
    // also: update(), delete(), getType()
}
```
```xml
<provider android:name=".NotesProvider" android:authorities="com.example.notesprovider" android:exported="true" />
```

## Why use one instead of a direct database/API

- Standardized **CRUD interface** (`query`/`insert`/`update`/`delete`) any app can use, regardless of your underlying storage.
- Fine-grained **permission control** over who can read/write what.
- Integrates with `CursorLoader`/`ContentObserver` for automatic UI updates on data changes.

## Modern relevance

ContentProviders are much less commonly hand-written now than in early Android — most apps consume existing system providers (contacts, media, calendar) rather than defining their own, since cross-app data sharing is now often better served by REST APIs or dedicated SDKs — but they remain the standard mechanism where true OS-level data sharing between arbitrary apps is required.

# Android app components overview?
@ theory | Beginner | The four fundamental building blocks every Android app is composed of, and when each is the right tool. | Fundamentals

## The four components

| Component | Purpose | Example |
|---|---|---|
| **Activity** | A single, focused screen with a UI | A login screen, a product detail screen |
| **Service** | Runs in the background, no UI | Playing music, syncing data |
| **BroadcastReceiver** | Responds to system-wide or app-wide events | Reacting to a connectivity change |
| **ContentProvider** | Manages and shares structured data | Exposing contacts/media to other apps |

## How they're declared

```xml
<application>
    <activity android:name=".MainActivity">
        <intent-filter>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent-filter>
    </activity>
    <service android:name=".SyncService" />
    <receiver android:name=".ConnectivityReceiver" />
    <provider android:name=".NotesProvider" android:authorities="com.example.notes" />
</application>
```

Every component (except some dynamically registered broadcast receivers) must be **declared in the manifest** so the system knows it exists and can instantiate it when needed — even one your app never explicitly constructs directly (the OS itself creates Activity/Service instances via these declarations).

## Why this architecture

Android apps aren't a single `main()` entry point like a desktop app — the OS can start any of your declared components independently (opening a specific Activity via a deep link, starting a Service to handle a background task, invoking a BroadcastReceiver for a system event) without your app's "main" flow being involved at all.

# Jetpack Navigation component?
@ coding | Intermediate | Defining screens and the paths between them in one graph, with type-safe argument passing and the single-Activity pattern it enables. | Fundamentals

## The navigation graph

```xml
<navigation xmlns:android="http://schemas.android.com/apk/res/android">
    <fragment android:id="@+id/userListFragment" android:name=".UserListFragment">
        <action android:id="@+id/toUserDetail" app:destination="@id/userDetailFragment" />
    </fragment>
    <fragment android:id="@+id/userDetailFragment" android:name=".UserDetailFragment">
        <argument android:name="userId" app:argType="string" />
    </fragment>
</navigation>
```

## Navigating with type-safe arguments (Safe Args)

```kotlin
// From the list screen
val action = UserListFragmentDirections.toUserDetail(userId = "42")
findNavController().navigate(action)

// In the detail screen -- generated, type-safe argument access
class UserDetailFragment : Fragment() {
    private val args: UserDetailFragmentArgs by navArgs()
    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        loadUser(args.userId)   // no manual Bundle.getString() casting needed
    }
}
```

## With Jetpack Compose

```kotlin
NavHost(navController, startDestination = "userList") {
    composable("userList") { UserListScreen(onUserClick = { id -> navController.navigate("userDetail/$id") }) }
    composable("userDetail/{userId}") { backStackEntry ->
        UserDetailScreen(userId = backStackEntry.arguments?.getString("userId"))
    }
}
```

## Why use it instead of manual FragmentTransactions

- **One graph** visualizes the whole app's navigation flow, instead of scattered `FragmentTransaction` calls.
- Automatic **back stack management** and **deep link** handling.
- **Safe Args** generates type-safe classes for passing arguments, eliminating manual `Bundle` key/type mismatches.
- Underpins the common **single-Activity architecture**, where one Activity hosts a `NavHostFragment` and all screens are destinations within it.

# RecyclerView and the ViewHolder pattern?
@ coding | Intermediate | Efficiently displaying large scrollable lists by recycling a small number of views, with an Adapter/ViewHolder implementation. | Fundamentals

## The problem it solves

Creating a new View object for every item in a list of thousands would be extremely wasteful — `RecyclerView` **recycles** a small, fixed number of views (just enough to fill the visible screen plus a small buffer), reusing them as the user scrolls.

## The ViewHolder pattern

```kotlin
class UserViewHolder(itemView: View) : RecyclerView.ViewHolder(itemView) {
    private val nameText: TextView = itemView.findViewById(R.id.nameText)
    fun bind(user: User) { nameText.text = user.name }
}

class UserAdapter(private val users: List<User>) : RecyclerView.Adapter<UserViewHolder>() {
    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): UserViewHolder {
        val view = LayoutInflater.from(parent.context).inflate(R.layout.item_user, parent, false)
        return UserViewHolder(view)        // only called enough times to fill the screen + buffer
    }
    override fun onBindViewHolder(holder: UserViewHolder, position: Int) {
        holder.bind(users[position])        // called MANY more times, reusing the recycled holder
    }
    override fun getItemCount() = users.size
}
```

```kotlin
recyclerView.layoutManager = LinearLayoutManager(context)
recyclerView.adapter = UserAdapter(userList)
```

## Why ViewHolder specifically matters

Without caching view references in a ViewHolder, every `onBindViewHolder` call would re-run `findViewById()` — an expensive view-tree traversal, repeated on every single scroll-triggered rebind. The ViewHolder looks up each child view **once**, when the item view is first created, and reuses those references on every subsequent bind.

## Efficient list updates: DiffUtil

```kotlin
class UserDiffCallback(private val old: List<User>, private val new: List<User>) : DiffUtil.Callback() {
    override fun areItemsTheSame(oldPos: Int, newPos: Int) = old[oldPos].id == new[newPos].id
    override fun areContentsTheSame(oldPos: Int, newPos: Int) = old[oldPos] == new[newPos]
    override fun getOldListSize() = old.size
    override fun getNewListSize() = new.size
}
```
`DiffUtil` computes the **minimal set of changes** between an old and new list, animating only what actually changed instead of re-rendering the whole list — or simply use `ListAdapter`, which wraps this pattern automatically.

# Memory leaks in Android — common causes and LeakCanary?
@ theory | Advanced | The usual sources of Android memory leaks (static references, inner classes, listeners), and using LeakCanary to detect them. | Fundamentals

## Common causes

```kotlin
// 1. Static reference to a Context/View -- outlives the Activity that created it
companion object {
    var activityRef: Activity? = null   // NEVER do this: holds the Activity alive forever, even after it's destroyed
}

// 2. Non-static inner class (anonymous listener) implicitly holding the outer Activity
class MyActivity : AppCompatActivity() {
    private val handler = Handler(Looper.getMainLooper())
    override fun onCreate(savedInstanceState: Bundle?) {
        handler.postDelayed({ updateUi() }, 60_000)    // this lambda implicitly holds `this` (the Activity)
        // if the Activity is destroyed before 60s, it can't be garbage collected until the callback fires
    }
}

// 3. Fragment view binding not cleared
override fun onDestroyView() {
    super.onDestroyView()
    // forgetting: _binding = null  -- leaks the whole view hierarchy
}

// 4. A registered listener/observer never unregistered
locationManager.requestLocationUpdates(provider, 0, 0f, listener)   // leaks if never removeUpdates() in onDestroy
```

## LeakCanary — automatic leak detection

```gradle
debugImplementation("com.squareup.leakcanary:leakcanary-android:2.14")
```
Simply adding the dependency is enough — LeakCanary automatically watches for destroyed Activities/Fragments that should have been garbage collected, detects when they weren't, and shows a notification with the **retention path** (exactly which reference chain is keeping it alive) to pinpoint the leak.

## General prevention habits

- Avoid static references to `Context`/`View`/`Activity`.
- Use `applicationContext` instead of an Activity context where a long-lived reference is genuinely needed.
- Always unregister listeners/observers in the matching lifecycle callback (`onDestroy`, `onDestroyView`).
- Use `WeakReference` when a callback genuinely must hold a reference that shouldn't prevent garbage collection.

# ANR (Application Not Responding) — causes and prevention?
@ theory | Advanced | What triggers Android's ANR dialog, the common causes (blocking the main thread), and how to diagnose one from a trace file. | Fundamentals

## What triggers an ANR

The system shows an **"App Not Responding"** dialog, offering to force-close the app, when the **main (UI) thread** is blocked for too long — typically around 5 seconds for input events, or a shorter window for broadcast receivers.

## Common causes

```kotlin
// 1. Blocking network/disk I/O on the main thread
override fun onClick(v: View) {
    val response = apiService.getUserSync(id)   // SYNCHRONOUS call directly on the UI thread -- classic ANR cause
}

// 2. A long-running loop/computation on the main thread
fun onButtonClick() {
    for (i in 0 until 10_000_000) { heavyComputation(i) }   // blocks the UI thread for seconds
}

// 3. A deadlock involving the main thread
synchronized(lockA) {
    synchronized(lockB) { }   // if another thread locks B then waits for A, and this is on the main thread: ANR
}

// 4. A slow BroadcastReceiver.onReceive()
override fun onReceive(context: Context, intent: Intent) {
    Thread.sleep(10_000)   // onReceive must return QUICKLY; long work belongs in a Service/WorkManager instead
}
```

## Fixes

Move all I/O and heavy computation **off the main thread** — use coroutines with `Dispatchers.IO`/`Dispatchers.Default`, never a blocking synchronous call directly in a click handler or `onReceive()`.

## Diagnosing an existing ANR

Android captures a **trace file** showing every thread's stack at the moment of the ANR — look specifically at the **main thread's stack trace** to see exactly what it was blocked doing (often a lock wait, a synchronous I/O call, or Binder call) at the time.

# App permissions (runtime permissions)?
@ coding | Intermediate | Requesting dangerous permissions at runtime (since Android 6), checking current status, and handling denial gracefully. | Fundamentals

## Permission categories

| Category | Behavior | Example |
|---|---|---|
| **Normal** | Granted automatically at install, just declared in the manifest | `INTERNET`, `VIBRATE` |
| **Dangerous** | Must be requested **at runtime** (since Android 6/API 23), user can approve/deny | `CAMERA`, `ACCESS_FINE_LOCATION`, `READ_CONTACTS` |

## Requesting a dangerous permission

```kotlin
val requestPermissionLauncher = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
) { isGranted ->
    if (isGranted) startCamera() else showPermissionDeniedMessage()
}

fun checkCameraPermission() {
    when {
        ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED -> {
            startCamera()
        }
        shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) -> {
            showRationaleDialog { requestPermissionLauncher.launch(Manifest.permission.CAMERA) }
        }
        else -> requestPermissionLauncher.launch(Manifest.permission.CAMERA)
    }
}
```

## Manifest declaration (still required, in addition to the runtime request)

```xml
<uses-permission android:name="android.permission.CAMERA" />
```

## Explaining why (rationale)

`shouldShowRequestPermissionRationale()` returns true if the user previously **denied** the permission (without checking "don't ask again") — a good app shows an explanation of *why* it needs the permission before re-requesting, rather than just repeating the system dialog with no context.

## Graceful degradation

A well-designed app should handle **permanent denial** gracefully — disable the dependent feature with an explanation, rather than crashing or repeatedly nagging; direct the user to app settings if they want to grant it later.

# Parcelable vs Serializable?
@ theory | Intermediate | Two ways to pass objects between Android components, with Parcelable's significant performance advantage and why it's Android-specific. | Fundamentals

## Serializable — standard Java mechanism, reflection-based

```kotlin
data class User(val id: String, val name: String) : java.io.Serializable

intent.putExtra("user", user)
val user = intent.getSerializableExtra("user") as User
```
Simple to implement (just mark the class), but uses **Java reflection** under the hood, which is **significantly slower** and creates more garbage-collectable temporary objects — a real cost when passing data frequently (e.g. between many RecyclerView items or in a hot path).

## Parcelable — Android-specific, manually optimized (or generated)

```kotlin
@Parcelize                              // Kotlin's plugin generates the boilerplate automatically
data class User(val id: String, val name: String) : Parcelable

intent.putExtra("user", user)
val user = intent.getParcelableExtra<User>("user")
```
Designed **specifically for Android's IPC mechanism** (passing data between processes/components) — explicitly writes/reads each field to/from a `Parcel`, avoiding reflection entirely, which makes it considerably faster than `Serializable`.

## Comparison

| | Serializable | Parcelable |
|---|---|---|
| Mechanism | Java reflection | Explicit field read/write (or Kotlin `@Parcelize` generates it) |
| Performance | Slower | **Significantly faster** |
| Platform | Standard Java, portable | Android-specific |
| Boilerplate (pre-Kotlin) | None | Historically substantial (now eliminated by `@Parcelize`) |

## Guidance

Always prefer `Parcelable` (via `@Parcelize`) for data passed between Android components (`Intent` extras, `Bundle` arguments) — `Serializable` is reserved for cases needing actual Java serialization portability outside Android-specific mechanisms (writing to a file, non-Android interop).

# SharedPreferences vs DataStore?
@ coding | Intermediate | The legacy key-value storage API versus Jetpack's modern, coroutine-friendly, type-safe replacement. | Fundamentals

## SharedPreferences — the legacy API

```kotlin
val prefs = getSharedPreferences("settings", Context.MODE_PRIVATE)
prefs.edit().putString("username", "asha").apply()
val username = prefs.getString("username", null)
```
Simple, but **synchronous on first read** (can block the calling thread the first time), no built-in way to **observe changes** reactively, not type-safe (raw string/int/boolean pairs with no schema), and `commit()`/`apply()` edge cases around atomicity have historically caused subtle bugs.

## DataStore — the modern Jetpack replacement

```kotlin
val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "settings")

suspend fun saveUsername(context: Context, username: String) {
    context.dataStore.edit { prefs -> prefs[stringPreferencesKey("username")] = username }
}

val usernameFlow: Flow<String?> = context.dataStore.data
    .map { prefs -> prefs[stringPreferencesKey("username")] }   // observe changes reactively
```

## Proto DataStore — fully typed, schema-based storage

```protobuf
message UserSettings { string username = 1; bool notifications_enabled = 2; }
```
```kotlin
val settingsFlow: Flow<UserSettings> = context.settingsDataStore.data   // strongly typed, no string keys at all
```

## Comparison

| | SharedPreferences | DataStore |
|---|---|---|
| API style | Synchronous | **Asynchronous (coroutines/Flow)** |
| Reactive observation | No (manual listener API, clunky) | **Built-in**, via Flow |
| Type safety | None (raw key-value) | Preferences DataStore: partial; **Proto DataStore: fully typed** |
| Current recommendation | Legacy | **Google's recommended replacement** |

# Android build process (Gradle, APK vs AAB)?
@ theory | Intermediate | How Gradle compiles and packages an Android app, and the difference between a traditional APK and the Play-Store-standard AAB. | Fundamentals

## The build pipeline (simplified)

```text
Kotlin/Java source + resources + manifest
  -> Compile to .class/.dex bytecode
  -> Merge resources and manifests (from app + all dependencies)
  -> Package into APK or AAB
  -> Sign with a keystore
```

## APK (Android Package) — the traditional, installable format

```bash
./gradlew assembleRelease   # produces app-release.apk
```
A single file containing **all** code and resources for **every** device configuration (all screen densities, all supported CPU architectures) — works everywhere but is larger than necessary for any individual device.

## AAB (Android App Bundle) — the modern publishing format

```bash
./gradlew bundleRelease   # produces app-release.aab
```
Uploaded to the **Play Store**, which then generates and serves **optimized, device-specific APKs** to each user — only the resources/code/native libraries that device actually needs, meaningfully reducing download size compared to a universal APK.

## Build variants and flavors

```gradle
android {
    buildTypes {
        debug { isDebuggable = true }
        release { isMinifyEnabled = true; proguardFiles(...) }
    }
    productFlavors {
        free { applicationIdSuffix = ".free" }
        paid { applicationIdSuffix = ".paid" }
    }
}
```
Flavors × build types combine (`freeDebug`, `paidRelease`, etc.) to produce distinct variants from the same codebase — useful for free/paid tiers, white-labeled apps, or different backend environments.

## Why AAB is now required

Since 2021, the Play Store **requires new apps to publish as an AAB**, not a raw APK — it's the standard distribution format specifically because of the download-size savings from device-specific optimized delivery.

# ProGuard/R8 — code shrinking and obfuscation?
@ coding | Advanced | Removing unused code and renaming classes/methods for a smaller, harder-to-reverse-engineer release build, with common configuration pitfalls. | Fundamentals

## What R8 does (ProGuard's modern replacement, built into the Android Gradle plugin)

```gradle
android {
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}
```

| Step | What it does |
|---|---|
| **Shrinking** | Removes unused classes, methods and fields the compiler can prove are unreachable |
| **Obfuscation** | Renames classes/methods/fields to short, meaningless names (`a`, `b`, `c`) — harder to reverse-engineer |
| **Optimization** | Inlines, simplifies and restructures bytecode for smaller, faster output |
| **Resource shrinking** | Removes unused resources (layouts, drawables, strings) too |

## Why this breaks reflection-based code (the common pitfall)

```kotlin
// WRONG without a keep rule: R8 may rename/remove this class since nothing calls it DIRECTLY in code
// but something uses reflection (Gson, Retrofit's dynamic proxies, etc.) to find it by name
data class ApiResponse(val status: String, val data: List<Item>)
```

```proguard
# proguard-rules.pro -- keep classes used via reflection by Gson/Moshi/Retrofit models
-keep class com.example.models.** { *; }
-keepattributes Signature
```

## Why it matters

- Smaller APK/AAB size — real impact on install conversion rates.
- Obfuscation adds a (modest, not bulletproof) layer of protection against casual reverse-engineering of release builds.
- The most common R8 bug is a **runtime crash from a missing `-keep` rule** on a class accessed reflectively (JSON model classes, classes referenced only from XML, native method signatures) — always test a release build thoroughly, since these issues don't appear in an unminified debug build at all.

# Multithreading in Android (Handler/Looper, from AsyncTask to Coroutines)?
@ theory | Advanced | The evolution of Android's background-work APIs: deprecated AsyncTask, the underlying Handler/Looper mechanism, and the modern Coroutines approach. | Fundamentals

## AsyncTask — deprecated (API 30+), historically common

```kotlin
// Deprecated: had lifecycle leak issues, awkward cancellation, and inconsistent threading behavior across versions
class FetchUserTask : AsyncTask<String, Void, User>() {
    override fun doInBackground(vararg params: String): User = fetchUser(params[0])
    override fun onPostExecute(result: User) { updateUi(result) }
}
```
Deprecated specifically because of its tendency to leak Activity references (if the Activity is destroyed before the task finishes) and inconsistent execution behavior across Android versions.

## Handler/Looper — the underlying mechanism everything else is built on

```kotlin
val handlerThread = HandlerThread("background").apply { start() }
val backgroundHandler = Handler(handlerThread.looper)
val mainHandler = Handler(Looper.getMainLooper())

backgroundHandler.post {
    val result = doHeavyWork()
    mainHandler.post { updateUi(result) }   // explicitly hop back to the main thread
}
```
A `Looper` runs a message queue on a thread; `Handler` posts work (`Runnable`s or messages) to that queue — this is the low-level primitive that `Dispatchers.Main`, `AsyncTask`, and the original `View.post()` are all ultimately built on.

## Coroutines — the current recommended approach

```kotlin
viewModelScope.launch {
    val result = withContext(Dispatchers.IO) { doHeavyWork() }
    updateUi(result)        // automatically back on Main
}
```
Coroutines wrap the same underlying thread-pool/dispatcher mechanics in a much more readable, structured-concurrency-safe API, with automatic cancellation tied to lifecycle-aware scopes — this is why they've effectively replaced both raw `Handler`/`Thread` usage and `AsyncTask` for new code.

## Why this history matters in interviews

Understanding that `AsyncTask` → `Handler`/`Looper` → `Coroutines` represents an **evolution** (not three unrelated options) shows you understand *why* coroutines won: they solve the same thread-hopping problem with far less boilerplate and far fewer lifecycle-leak footguns.

# Jetpack Compose side effects (LaunchedEffect, DisposableEffect, SideEffect)?
@ coding | Advanced | Running non-composable work (coroutines, subscriptions, analytics) safely in response to composition, with the right effect handler for each case. | Fundamentals

## Why "side effects" need special handling in Compose

A `@Composable` function's body should be a **pure description of UI** — launching a coroutine or subscribing to a listener directly in the function body would re-trigger on every recomposition, which is wrong. Effect APIs scope this work correctly to composition lifecycle.

## LaunchedEffect — run a suspend function tied to composition

```kotlin
@Composable
fun UserScreen(userId: String, viewModel: UserViewModel) {
    LaunchedEffect(userId) {              // re-runs ONLY when `userId` changes, cancelled if UserScreen leaves composition
        viewModel.loadUser(userId)
    }
}
```

## DisposableEffect — set up and clean up something non-Compose (a listener, a callback)

```kotlin
@Composable
fun LocationScreen() {
    DisposableEffect(Unit) {
        val listener = LocationListener { }
        locationManager.requestLocationUpdates(provider, 0, 0f, listener)
        onDispose {                        // REQUIRED: cleanup when leaving composition
            locationManager.removeUpdates(listener)
        }
    }
}
```

## SideEffect — run on every successful recomposition (rare, for syncing to non-Compose state)

```kotlin
@Composable
fun AnalyticsScreen(screenName: String) {
    SideEffect {
        analytics.setCurrentScreen(screenName)   // runs after EVERY recomposition, no keys, no cleanup
    }
}
```

## Choosing the right one

| Effect | Use for |
|---|---|
| `LaunchedEffect(key)` | Launching a coroutine (suspend function), re-run when `key` changes |
| `DisposableEffect(key)` | Anything needing explicit cleanup (listeners, observers) |
| `SideEffect` | Syncing Compose state to a non-Compose system, run on every recomposition |
| `rememberCoroutineScope()` | A scope for launching coroutines from a callback (like `onClick`), not tied to composition itself |

# Testing in Android (Espresso, JUnit, Mockito)?
@ coding | Intermediate | The test pyramid applied to Android: fast local unit tests versus slower instrumented UI tests, with an example of each. | Fundamentals

## Local unit tests (JUnit + Mockito) — fast, run on the JVM, no device/emulator needed

```kotlin
class UserViewModelTest {
    @Test
    fun `loadUser sets success state on successful fetch`() = runTest {
        val fakeRepository = mockk<UserRepository>()
        coEvery { fakeRepository.getUser("42") } returns User("42", "Asha")

        val viewModel = UserViewModel(fakeRepository)
        viewModel.loadUser("42")

        assertEquals(UiState.Success(User("42", "Asha")), viewModel.uiState.value)
    }
}
```
Run entirely in the JVM (no Android framework needed), extremely fast — the bulk of a healthy Android test suite should be here, testing ViewModels, repositories, and plain business logic in isolation with fakes/mocks.

## Instrumented UI tests (Espresso) — run on a real device/emulator

```kotlin
@RunWith(AndroidJUnit4::class)
class LoginActivityTest {
    @Test
    fun loginButton_disabledWhenFieldsEmpty() {
        ActivityScenario.launch(LoginActivity::class.java)
        onView(withId(R.id.loginButton)).check(matches(not(isEnabled())))

        onView(withId(R.id.emailField)).perform(typeText("a@x.com"))
        onView(withId(R.id.passwordField)).perform(typeText("secret"))
        onView(withId(R.id.loginButton)).check(matches(isEnabled()))
    }
}
```
Espresso drives real UI interactions (typing, clicking, scrolling) and asserts on actual rendered views — necessarily slower (needs an emulator/device) and only practical for a smaller number of critical user flows.

## Compose UI testing

```kotlin
@get:Rule val composeTestRule = createComposeRule()

@Test
fun counter_incrementsOnClick() {
    composeTestRule.setContent { Counter() }
    composeTestRule.onNodeWithText("Count: 0").assertExists()
    composeTestRule.onNodeWithText("+1").performClick()
    composeTestRule.onNodeWithText("Count: 1").assertExists()
}
```

## Guidance

Push as much logic as possible into ViewModels/repositories, testable with fast local unit tests — reserve Espresso/Compose UI tests for the **critical few** end-to-end flows (login, checkout), the same test-pyramid principle that applies to backend testing.

# App startup optimization?
@ theory | Advanced | Reducing cold-start time: the three start types, what runs during Application.onCreate, and practical techniques (App Startup library, baseline profiles). | Fundamentals

## Three types of app start

| Type | What happens | Typical duration |
|---|---|---|
| **Cold start** | Process doesn't exist — system creates it, runs `Application.onCreate()`, then the first Activity | Slowest |
| **Warm start** | Process still exists, but the Activity was destroyed — recreated faster, process setup skipped | Medium |
| **Hot start** | Activity just brought back to foreground, nothing recreated | Fastest |

## What commonly slows down Application.onCreate

```kotlin
class MyApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        initAnalyticsSdk()       // these ALL run synchronously, blocking cold start, before any UI shows
        initCrashReporting()
        initImageLoadingLibrary()
        initPaymentSdk()
    }
}
```
Every SDK initialized here **blocks** the time until the first screen is visible — a common, easily-overlooked source of slow cold starts as an app accumulates more third-party SDKs over time.

## Jetpack App Startup library — initialize in dependency order, lazily where possible

```kotlin
class AnalyticsInitializer : Initializer<AnalyticsSdk> {
    override fun create(context: Context): AnalyticsSdk = AnalyticsSdk.init(context)
    override fun dependencies(): List<Class<out Initializer<*>>> = emptyList()
}
```
Consolidates multiple `ContentProvider`-based SDK initializers (a common pattern SDKs used to use, each adding its own startup cost) into a single, ordered, more efficient initialization sequence.

## Other techniques

- **Baseline Profiles** — pre-compile the app's critical startup code path ahead-of-time (AOT) instead of relying on the JIT compiler to warm up on first run.
- **Defer non-critical initialization** (analytics, non-essential SDKs) until after the first frame is drawn, using `Handler.post` or a lazy initialization pattern.
- **Measure, don't guess** — Android Studio's **App Startup** profiling tools and the **Macrobenchmark** library give real, reproducible cold-start timing instead of anecdotal "it feels slow".

# Deep links and app linking?
@ coding | Intermediate | Opening a specific screen directly from a URL, with custom scheme vs App Links (verified HTTPS), and Navigation component integration. | Fundamentals

## Custom scheme deep link — simplest, not verified

```xml
<activity android:name=".ProductActivity">
    <intent-filter>
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="myapp" android:host="product" />
    </intent-filter>
</activity>
```
```text
myapp://product/42   -- clicking this link opens ProductActivity directly, IF the app is installed
```
Simple, but **any app** can declare the same custom scheme — there's no ownership verification, so another malicious app could register `myapp://` too and intercept the link.

## App Links — verified HTTPS deep links (the recommended, secure approach)

```xml
<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https" android:host="example.com" android:pathPrefix="/product" />
</intent-filter>
```
```json
// hosted at https://example.com/.well-known/assetlinks.json -- proves you own the domain
[{ "relation": ["delegate_permission/common.handle_all_urls"],
   "target": { "package_name": "com.example.app", "sha256_cert_fingerprints": ["..."] } }]
```
Using a real `https://` URL plus a verification file hosted on your domain proves **domain ownership** — Android then opens your app directly (no chooser dialog) for links to that domain, and **falls back to the browser** automatically if the app isn't installed.

## With Jetpack Navigation component

```xml
<fragment android:name=".ProductDetailFragment">
    <deepLink app:uri="https://example.com/product/{productId}" />
</fragment>
```

## Why App Links are preferred

Custom schemes are unverified and can be hijacked by another app; App Links are cryptographically tied to your verified domain, give a seamless no-chooser experience, and gracefully degrade to opening the website if the app isn't installed — the standard approach for marketing links, push notifications, and sharing.

# Security best practices in Android apps?
@ theory | Advanced | Encrypted storage, certificate pinning, ProGuard obfuscation, and secure handling of API keys/tokens in a production Android app. | Fundamentals

## Never hardcode secrets in source code

```kotlin
// WRONG: visible in decompiled APK, even after R8 obfuscation (string constants aren't renamed)
val apiKey = "sk_live_abc123xyz"
```
Secrets should come from a **backend token-exchange flow**, a secrets manager, or at minimum be kept out of version control (`local.properties`, injected via CI secrets at build time) — none of which fully protect a client-embedded secret, since a determined attacker can still extract it from the APK; truly sensitive keys belong server-side, not in the app at all.

## Encrypted local storage

```kotlin
val masterKey = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
val encryptedPrefs = EncryptedSharedPreferences.create(
    context, "secure_prefs", masterKey,
    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
)
```
Use `EncryptedSharedPreferences`/the Jetpack Security library for anything sensitive (tokens, PII) rather than plain `SharedPreferences`, which stores values in an easily-readable XML file on a rooted device.

## Certificate pinning — defend against man-in-the-middle attacks

```kotlin
val certificatePinner = CertificatePinner.Builder()
    .add("api.example.com", "sha256/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
    .build()
val client = OkHttpClient.Builder().certificatePinner(certificatePinner).build()
```
Pins the expected server certificate/public key, so the app rejects a connection even if an attacker presents a technically-valid certificate from a compromised or coerced Certificate Authority.

## Other essentials

- **Minimal permissions** — request only what's actually needed, at the point it's needed, not all upfront.
- **ProGuard/R8 obfuscation** on release builds — raises the bar for casual reverse-engineering (not a substitute for not embedding real secrets).
- **Biometric authentication** (`BiometricPrompt`) for sensitive actions, rather than rolling your own PIN/password storage.
- **Network Security Config** to disable cleartext (`http://`) traffic entirely and control which CAs are trusted.
- Validate and sanitize any data received via deep links/Intents — a malicious app can craft an Intent or deep link with unexpected extras.
