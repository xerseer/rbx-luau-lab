# [Roblox Luau Lab (Website)](https://xerseer.github.io/rbx-luau-lab/)

Step-through lessons on Luau for Roblox developers. Each topic runs a short piece of real Luau one step at a time, with the
variables and output beside it, then covers where you would use it in a game and the mistakes to watch for.

Sister site: [Roblox Math Lab](https://xerseer.github.io/rbx-math-lab/).

## How Luau works

| Subject | Topics |
| --- | --- |
| Metatables | What a metatable is, __index as a fallback table, __index as a function, __newindex: guarding writes, Operators: __add, __eq, __lt…, __tostring, __call, __len, __concat, Proxies: watching every change, Weak tables: __mode, rawget, rawset, rawequal, rawlen, __iter: custom for-loops, Locking: __metatable and table.freeze |
| Closures & upvalues | A function that remembers, Two closures, one variable, Closures in loops, Private module state, Memoising a function, Wrappers: once, debounce, throttle, Binding arguments and self, Closures that leak memory |
| Coroutines | Pause and resume, Passing values both ways, Generators with coroutine.wrap, Pipelines: producer → filter → consumer, Scripted sequences, A tiny scheduler of your own, Errors, close and cleanup, Coroutines vs the task library |
| Errors & recovery | Catching errors with pcall, error(message, level), Error objects, xpcall and tracebacks, assert and guard clauses, Results instead of throws, Retry with backoff, Cleanup that always runs |

## Object structures

| Subject | Topics |
| --- | --- |
| Class structures | The class pattern, Colon, dot and self, Static vs instance members, Getters, setters and validation, Truly private state, Typing a class (--!strict), Constructor to Destroy, Closure objects vs metatable classes, Alternative constructors, Objects to plain data and back |
| Inheritance structures | A subclass, Calling the parent, Template methods and hooks, Three levels deep, IsA: checking the family, Abstract base classes, Mixins: borrowing behaviour, Multiple inheritance with __index functions, When inheritance goes wrong |
| Composition structures | Has-a instead of is-a, Delegation and forwarding, A component bag, Injecting behaviour, Cleanup owners (Trove / Maid), Parts that talk through events, Decorators: wrapping an object, Assembling objects from data, Interfaces and duck typing |
| Design patterns | Signals (observer), State machines, Commands and undo, Object pools, Registries and factories, Event bus and queued events, Middleware chains, Flyweights: shared data |

## Codebase craft

| Subject | Topics |
| --- | --- |
| Game architecture | One module, one job, Layers and dependency direction, Require cycles and how to break them, Two-phase startup: Init then Start, A single entry point, One-way data flow, Thin network edges, Config and constants modules, Project layout |
| Style guides | Naming conventions, File order, Early returns over nesting, Small functions with one job, Comments that explain why, Formatting tables and calls, Options tables over boolean arguments, Building strings, Let tools enforce the style |
| Type system | Checking modes, Annotations, Optional values and nil, Table shapes, Unions and literal types, Refinement: narrowing unknown, Function types, Generic functions, Sharing types between modules, Casts, any and when to use them |
| Advanced types | Generic classes, Intersections and overloads, Variadics and type packs, Exhaustive matching with never, Branded IDs, Read-only properties, Type functions, keyof and index |
| Functional programming | Pure functions, Map, filter, reduce, Composing and piping, Currying, Immutable updates, Grouping and partitioning, Recursion over trees, Lazy values |

## Data & speed

| Subject | Topics |
| --- | --- |
| Data structures | Queues that stay fast, Ring buffers, Linked lists, Binary heaps (priority queues), Sets, LRU caches, Tries for prefixes, Sparse sets |
| Algorithms & complexity | How work grows: Big-O, Binary search, Sorting by several keys, Fair shuffles, Dependency order (topological sort), Dynamic programming, Sliding windows, Union-find (connected groups) |
| Performance & memory | Measure before you optimise, Allocation in hot loops, Sizing tables up front, Loops and lookups, Strings: interning and building, Native code generation, Watching memory, Spreading work across frames |
| Buffers & binary data | Bytes in a buffer, Picking number types, Packing a record, Strings inside buffers, A cursor-based writer, Varints: small numbers, small bytes, Bit packing, Delta encoding |
| Save data & migrations | Schemas and reconciling defaults, Versioned migrations, Validating before saving, Dirty flags and autosave, Compare-and-set updates, Session locking, Size budgets, Backups and rollbacks |

## Advanced systems

| Subject | Topics |
| --- | --- |
| Async & scheduling | Promises from scratch, Callbacks into yields, Cancellation tokens, Debounce with timers, Timeouts and races, Limiting concurrency, Async locks (mutex), Waiting on your own signals |
| Entity component systems | Entities, components, systems, Queries over several components, Tags and changing composition, One-frame event components, System order and scheduling, Storage layouts, Syncing ECS to Instances |
| Reactive state | Observable values, Computed values and dependency tracking, Effects: reacting with side effects, Batching updates, Stores, reducers and selectors, Keyed list diffing, Scopes and cleanup, Animated state |
| Interpreters & DSLs | Tokenizing text, Recursive-descent parsing, Evaluating a syntax tree, Pratt parsing (precedence climbing), A game command language, Compiling to closures, A tiny stack machine, Sandboxing user scripts |
| Determinism & rollback | Fixed timesteps, Seeded, separate random streams, Stable iteration order, Quantising numbers, State hashing for desync detection, Replays from inputs, Lockstep networking, Rollback and resimulation |

## Adding a topic

Topics live in `assets/topics/*.js`. Each one calls the subject's registrar with an `ex` (code plus steps), `body`, `uses` and `gotchas`.
A step is `[line, note, vars?, output?]`, where `line` is a line number or a piece of text from that line. See the comment at the top of `assets/lab.js`.
