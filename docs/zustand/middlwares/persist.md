# persist

`persist` middleware lets you persist a store's state across page reloads or application
restarts.

```js
const nextStateCreatorFn = persist(stateCreatorFn, persistOptions)
```

This page is the API reference for `persist`. For a task-oriented walkthrough (choosing a storage
engine, React Native, IndexedDB, Next.js, syncing tabs), see
[Persisting store data](/reference/integrations/persisting-store-data.md).

## Types

### Signature

```ts
persist<T, U = T>(stateCreatorFn: StateCreator<T, [], []>, persistOptions: PersistOptions<T, U>): StateCreator<T, [['zustand/persist', U]], []>
```

`T` is the store's state and `U` is the shape that is actually written to storage (what
[`partialize`](#partialize) returns). `U` defaults to `T`.

### Mutator

```ts
;['zustand/persist', U]
```

## Reference

### `persist(stateCreatorFn, persistOptions)`

#### Parameters

- `stateCreatorFn`: A function that takes `set` function, `get` function and `store` as arguments.
  Usually, you will return an object with the methods you want to expose.
- `persistOptions`: An object to define storage options. Only [`name`](#name) is required. See
  [Options](#options).

#### Returns

`persist` returns a state creator function. The resulting store gets an extra
[`persist`](#persist-api) property, and `setState` also returns whatever the storage's `setItem`
returns (for example a `Promise` with an asynchronous storage).

### Options

The `persistOptions` object has the type `PersistOptions<S, PersistedState = S>`, which you can
import with `import type { PersistOptions } from 'zustand/middleware'`. In the types below, `S` is
your store's state and `PersistedState` is the shape written to storage.

#### `name`

> Type: `string` (required)

The key used to store your state in the storage, so it must be unique.

#### `storage`

> Type: `PersistStorage<PersistedState> | undefined`

> Default: `createJSONStorage(() => window.localStorage)`

The storage the state is read from and written to. Use [`createJSONStorage`](#createjsonstorage)
to build one from any engine that implements [`StateStorage`](#storage-types) (`getItem`,
`setItem` and `removeItem`), such as `localStorage`, `sessionStorage` or React Native's
`AsyncStorage`. The storage can be synchronous or asynchronous; with an asynchronous storage, the
store is hydrated after it has been created (see [Troubleshooting](#troubleshooting)).

`createJSONStorage` calls its getter inside a `try`/`catch`. If the getter throws (for example
`localStorage` is not defined during server-side rendering), there is no storage: the store works
without persistence and every update logs a warning that the storage is currently unavailable.

> \[!WARNING]
> `createJSONStorage` relies on `JSON.parse` and `JSON.stringify` and does not perform any runtime
> validation. The value read from storage is cast directly to your state type without checking its
> shape, so corrupt, stale, or tampered data will not be caught at runtime. For production use,
> consider a custom `PersistStorage` that validates the deserialized value, for example with a
> schema validation library such as [Zod](https://zod.dev).

#### `partialize`

> Type: `(state: S) => PersistedState`

> Default: `(state) => state`

Picks the part of the state that is written to storage. Fields that are left out are not stored,
and keep their initial value after a reload.

```ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type FormStore = {
  draft: string
  theme: 'light' | 'dark'
  isSubmitting: boolean
  setDraft: (draft: string) => void
}

// Keep only specific fields
export const useFormStore = create<FormStore>()(
  persist(
    (set) => ({
      draft: '',
      theme: 'light',
      isSubmitting: false,
      setDraft: (draft) => set({ draft }),
    }),
    {
      name: 'form-storage',
      partialize: (state) => ({ draft: state.draft, theme: state.theme }),
    },
  ),
)

// Or leave specific fields out
export const useOtherFormStore = create<FormStore>()(
  persist(
    (set) => ({
      draft: '',
      theme: 'light',
      isSubmitting: false,
      setDraft: (draft) => set({ draft }),
    }),
    {
      name: 'other-form-storage',
      partialize: ({ isSubmitting, ...rest }) => rest,
    },
  ),
)
```

#### `onRehydrateStorage`

> Type: `(state: S) => ((state?: S, error?: unknown) => void) | void`

Called when hydration starts, before the storage is read, with the current (not yet hydrated)
state. It can return a function that is called when hydration finishes, with the hydrated state,
or with `undefined` and the error if hydration failed.

```ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useBearStore = create<{ bears: number }>()(
  persist(() => ({ bears: 0 }), {
    name: 'bear-storage',
    onRehydrateStorage: (state) => {
      console.log('hydration starts', state)

      // optional
      return (state, error) => {
        if (error) {
          console.log('an error happened during hydration', error)
        } else {
          console.log('hydration finished', state)
        }
      }
    },
  }),
)
```

#### `version`

> Type: `number`

> Default: `0`

The version of the persisted state, written next to it in storage. When the stored version is a
number that differs from this one, the stored state is passed to [`migrate`](#migrate). If there
is no `migrate` function, the stored state is **not** used: the store keeps its initial state,
`console.error` reports that the state couldn't be migrated, and the stored value is overwritten on
the next update. Bump the version when you make a breaking change to the persisted shape (e.g.,
renaming a field).

#### `migrate`

> Type: `(persistedState: unknown, version: number) => PersistedState | PromiseLike<PersistedState>`

> Default: `undefined`

Migrates a stored state whose version doesn't match [`version`](#version). It receives the stored
state and the stored version, and must return a state compatible with the current version, either
directly or through a `PromiseLike`. The migrated state is merged into the store and written back
to storage. See
[Persisting a state through versioning and migrations](#persisting-a-state-through-versioning-and-migrations).

A `PromiseLike` only needs a chainable `then(onFulfilled, onRejected)` method that supports omitted
handlers; it doesn't need `catch` or `finally`. Because of this, any result with a callable `then`
property is treated as a promise-like value, even a plain state object. Don't return a state that
has an action named `then`; give the action a different name.

#### `merge`

> Type: `(persistedState: unknown, currentState: S) => S`

> Default: `(persistedState, currentState) => ({ ...currentState, ...persistedState })`

Combines the stored state with the current state during hydration. `persistedState` is
`undefined` when nothing usable was stored.

The default is a shallow merge, which might not be enough if you persist nested objects. For
instance, if the storage contains `{ foo: { bar: 0 } }` but your store's initial state is
`{ foo: { bar: 0, baz: 1 } }`, the shallow merge replaces `foo` as a whole and `baz` is lost. Use a
deep merge instead, as shown in
[Persisting a state with nested objects](#persisting-a-state-with-nested-objects).

#### `skipHydration`

> Type: `boolean`

> Default: `false`

By default, the store is hydrated when it is created. If `skipHydration` is `true`, the initial
hydration doesn't happen and you have to call [`rehydrate()`](#persist-api) yourself. This is
useful in server-rendered apps, where you want to hydrate only after the first client render. See
[Persisting a state and hydrating it manually](#persisting-a-state-and-hydrating-it-manually) and
[Troubleshooting](#hydration-mismatch-errors-with-server-side-rendering).

### Persist API

A store created with `persist` has a `persist` property. You can use it from inside or outside of
a React component (for example `useBoundStore.persist.rehydrate()`).

```ts
store.persist: {
  setOptions: (options: Partial<PersistOptions<S, PersistedState>>) => void
  clearStorage: () => void
  rehydrate: () => Promise<void>
  hasHydrated: () => boolean
  onHydrate: (listener: (state: S) => void) => () => void
  onFinishHydration: (listener: (state: S) => void) => () => void
  getOptions: () => Partial<PersistOptions<S, PersistedState>>
}
```

- `getOptions()`: Returns the current options, e.g. `store.persist.getOptions().name`.
- `setOptions(options)`: Merges `options` into the current options. For example, change the key
  with `setOptions({ name: 'new-name' })` or the storage with
  `setOptions({ storage: createJSONStorage(() => sessionStorage) })`.
- `clearStorage()`: Removes the item stored under [`name`](#name). The in-memory state is not
  changed.
- `rehydrate()`: Reads the storage and hydrates the store again. Returns a native `Promise` that
  resolves when hydration has finished, so `await`, `.then()`, `.catch()` and `.finally()` all
  work. With a synchronous storage and migration, the state is restored and hydration listeners
  are notified before `rehydrate()` returns, but callbacks attached to the returned promise always
  run asynchronously. If writing the migrated state back to storage fails, the error is passed to
  the callback returned by [`onRehydrateStorage`](#onrehydratestorage) and `hasHydrated()` stays
  `false`; awaiting `rehydrate()` doesn't throw it unless that callback throws.
- `hasHydrated()`: A non-reactive getter that returns `true` once hydration has finished. It
  becomes `false` again while a [`rehydrate()`](#persist-api) is running. If a migration is written
  back through a storage whose `setItem` returns a promise-like value, hydration finishes only once
  that write settles, even when reading and migrating are synchronous. Use
  `await store.persist.rehydrate()` before relying on hydration having finished.
- `onHydrate(listener)`: Calls `listener` with the current state whenever hydration starts.
  Returns an unsubscribe function.
- `onFinishHydration(listener)`: Calls `listener` with the hydrated state whenever hydration
  finishes. Returns an unsubscribe function.

### `createJSONStorage`

> Type:
> `createJSONStorage<S, R = unknown>(getStorage: () => StateStorage<R>, options?: JsonStorageOptions): PersistStorage<S, unknown> | undefined`

Creates a [`storage`](#storage) from any engine that stores strings. `getStorage` returns the
engine (an object with `getItem`, `setItem` and `removeItem`, see [`StateStorage`](#storage-types));
it is called once, and if it throws, `createJSONStorage` returns `undefined`. The engine's `getItem`
can return a string or `null` directly, or a `PromiseLike` that resolves to either.

If you call the returned storage's `getItem` yourself, `await` it to handle both synchronous and
promise-like results. Unlike [`rehydrate()`](#persist-api), it doesn't convert promise-like results
to a native `Promise`, so `.catch()` and `.finally()` aren't guaranteed.

`options` customizes serialization: `options.replacer` is passed to `JSON.stringify` and
`options.reviver` is passed to `JSON.parse`. Both have the type
`(key: string, value: unknown) => unknown`.

```ts
import { createJSONStorage } from 'zustand/middleware'

type DateState = { someDate: Date }

const storage = createJSONStorage<DateState>(() => sessionStorage, {
  replacer: (key, value) => {
    // `JSON.stringify` calls `Date.prototype.toJSON()` before the replacer,
    // so a Date is already an ISO `string` here
    if (key === 'someDate') return { type: 'date', value }
    return value
  },
  reviver: (key, value) => {
    if (
      typeof value === 'object' &&
      value !== null &&
      'type' in value &&
      value.type === 'date' &&
      'value' in value &&
      typeof value.value === 'string'
    ) {
      return new Date(value.value)
    }
    return value
  },
})
```

### Storage types

All of these types can be imported from `zustand/middleware`.

```ts
// An engine that stores strings, such as localStorage or AsyncStorage
interface StateStorage<R = unknown> {
  getItem: (name: string) => string | null | PromiseLike<string | null>
  setItem: (name: string, value: string) => R
  removeItem: (name: string) => R
}

// What persist writes: your (partialized) state and its version
type StorageValue<S> = {
  state: S
  version?: number
}

// What the `storage` option expects
interface PersistStorage<S, R = unknown> {
  getItem: (name: string) => StorageValue<S> | null | PromiseLike<StorageValue<S> | null>
  setItem: (name: string, value: StorageValue<S>) => R
  removeItem: (name: string) => R
}
```

Implement `PersistStorage` directly when you don't want JSON serialization at all, for example to
use [superjson](/reference/integrations/persisting-store-data.md#persist-maps-sets-dates-and-other-non-json-types).

## Usage

### Persisting a state

In this tutorial, we'll create a simple position tracker using a vanilla store and the `persist`
middleware. The example tracks the `position` of the mouse as it moves within a container and
stores the `position` in local storage, so it persists even when the page reloads.

We start by setting up a vanilla store that holds the position (an object with `x` and `y`
coordinates) and an action to update it. We'll also use the `persist` middleware to store the
position in `localStorage`.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    { name: 'position-storage' },
  ),
)
```

Next, we'll track the mouse movements inside a div and update the store with the new position.

```ts
const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})
```

We want to reflect the position updates on the screen by moving a div element
(representing the dot) to the new coordinates.

```ts
const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the complete code.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    { name: 'position-storage' },
  ),
)

const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})

const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the `html` code:

```html
<div id="dot-container" style="position: relative; width: 100vw; height: 100vh;">
  <div
    id="dot"
    style="position: absolute; background-color: red; border-radius: 50%; left: -10px; top: -10px; width: 20px; height: 20px;"
  ></div>
</div>
```

### Persisting a state partially

In this tutorial, we'll create a simple position tracker using a vanilla store and the `persist`
middleware. Additionally, we'll show you how to persist only part of the state
(partial persistence), which can be useful when you don't want to store the entire state in
`localStorage`.

We'll first create a vanilla store that holds the position state and actions to update it. We'll
use the `persist` middleware to persist only the relevant part of the state (in this case, the
context containing the position).

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

type PositionStoreState = {
  context: {
    position: { x: number; y: number }
  }
}

type PositionStoreActions = {
  actions: {
    setPosition: (nextPosition: PositionStoreState['context']['position']) => void
  }
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      context: {
        position: { x: 0, y: 0 },
      },
      actions: {
        setPosition: (position) => set({ context: { position } }),
      },
    }),
    {
      name: 'position-storage',
      partialize: (state) => ({ context: state.context }),
    },
  ),
)
```

Next, we'll track the mouse movements inside a div and update the store with the new position.

```ts
const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().actions.setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})
```

We want to reflect the position updates on the screen by moving a div element
(representing the dot) to the new coordinates.

```ts
const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.context.position.x}px, ${state.context.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the full code to create a dot that follows your mouse movement inside a container and
persists the `context` in `localStorage`.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

type PositionStoreState = {
  context: {
    position: { x: number; y: number }
  }
}

type PositionStoreActions = {
  actions: {
    setPosition: (nextPosition: PositionStoreState['context']['position']) => void
  }
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      context: {
        position: { x: 0, y: 0 },
      },
      actions: {
        setPosition: (position) => set({ context: { position } }),
      },
    }),
    {
      name: 'position-storage',
      partialize: (state) => ({ context: state.context }),
    },
  ),
)

const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().actions.setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})

const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.context.position.x}px, ${state.context.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the `html` code:

```html
<div id="dot-container" style="position: relative; width: 100vw; height: 100vh;">
  <div
    id="dot"
    style="position: absolute; background-color: red; border-radius: 50%; left: -10px; top: -10px; width: 20px; height: 20px;"
  ></div>
</div>
```

### Persisting a state with custom storage

> \[!NOTE]
> `createJSONStorage` does not validate what it reads from storage. See the warning in
> [`storage`](#storage).

In this mini tutorial, we'll create a simple position-tracking system using a vanilla store, where
the position state is persisted in the URL's search parameters. This approach allows state
persistence directly in the browser's URL, which can be useful for maintaining state across page
reloads or sharing links with state embedded.

We need to implement functions to manipulate URL search parameters as if they were a storage
mechanism. This includes retrieving, setting, and removing parameters.

```ts
const getSearchParams = () => {
  return new URL(location.href).searchParams
}

const updateSearchParams = (searchParams: URLSearchParams) => {
  window.history.replaceState({}, '', `${location.pathname}?${searchParams.toString()}`)
}

const getSearchParam = (key: string) => {
  const searchParams = getSearchParams()
  return searchParams.get(key)
}

const updateSearchParam = (key: string, value: string) => {
  const searchParams = getSearchParams()
  searchParams.set(key, value)

  updateSearchParams(searchParams)
}

const removeSearchParam = (key: string) => {
  const searchParams = getSearchParams()
  searchParams.delete(key)

  updateSearchParams(searchParams)
}
```

To use the URL search parameters as storage, we define a `searchParamsStorage` object with
`getItem`, `setItem`, and `removeItem` methods (the [`StateStorage`](#storage-types) interface).
These methods map to our custom functions that
manipulate search parameters.

```ts
import type { StateStorage } from 'zustand/middleware'

const searchParamsStorage: StateStorage = {
  getItem: (key: string) => getSearchParam(key),
  setItem: (key: string, value: string) => updateSearchParam(key, value),
  removeItem: (key: string) => removeSearchParam(key),
}
```

Now, we initialize the vanilla store using the `persist` middleware, specifying that we want to use
our custom storage. Instead of the default `localStorage` or `sessionStorage`, we'll persist the
position data in the URL search parameters.

```ts
import { createStore } from 'zustand/vanilla'
import { persist, createJSONStorage } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      storage: createJSONStorage(() => searchParamsStorage),
    },
  ),
)
```

Next, we'll track the mouse movements inside a div and update the store with the new position.

```ts
const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})
```

We want to reflect the position updates on the screen by moving a div element
(representing the dot) to the new coordinates.

```ts
const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the full code to create a dot that follows your mouse movement inside a container and
persists the position in the URL's search parameters.

```ts
import { createStore } from 'zustand/vanilla'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const getSearchParams = () => {
  return new URL(location.href).searchParams
}

const updateSearchParams = (searchParams: URLSearchParams) => {
  window.history.replaceState({}, '', `${location.pathname}?${searchParams.toString()}`)
}

const getSearchParam = (key: string) => {
  const searchParams = getSearchParams()
  return searchParams.get(key)
}

const updateSearchParam = (key: string, value: string) => {
  const searchParams = getSearchParams()
  searchParams.set(key, value)

  updateSearchParams(searchParams)
}

const removeSearchParam = (key: string) => {
  const searchParams = getSearchParams()
  searchParams.delete(key)

  updateSearchParams(searchParams)
}

const searchParamsStorage: StateStorage = {
  getItem: (key: string) => getSearchParam(key),
  setItem: (key: string, value: string) => updateSearchParam(key, value),
  removeItem: (key: string) => removeSearchParam(key),
}

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      storage: createJSONStorage(() => searchParamsStorage),
    },
  ),
)

const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})

const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the `html` code:

```html
<div id="dot-container" style="position: relative; width: 100vw; height: 100vh;">
  <div
    id="dot"
    style="position: absolute; background-color: red; border-radius: 50%; left: -10px; top: -10px; width: 20px; height: 20px;"
  ></div>
</div>
```

### Persisting a state through versioning and migrations

In this tutorial, we'll explore how to manage state persistence using versioning and migration.
We will demonstrate how to evolve your state schema across versions without breaking existing
persisted data.

Before moving to versioned state management, we simulate an initial state for `version` 0. This is
done by manually setting a `version` 0 state in `localStorage` if it doesn't already exist. The
`version` 0 state saves the coordinates as `x` and `y` fields.

```ts
// For tutorial purposes only
if (!localStorage.getItem('position-storage')) {
  localStorage.setItem(
    'position-storage',
    JSON.stringify({
      state: { x: 100, y: 100 }, // version 0 structure
      version: 0,
    }),
  )
}
```

Next, we use `persist` middleware to handle state persistence. We also add a migration function to
handle changes between versions. In this example, we `migrate` the state from `version` 0 (where
`x` and `y` are separate) to `version` 1, where they are combined into a `position` object.

```ts
migrate: (persisted: any, version) => {
  if (version === 0) {
    persisted.position = { x: persisted.x, y: persisted.y }
    delete persisted.x
    delete persisted.y
  }

  return persisted
}
```

Next, we'll track the mouse movements inside a div and update the store with the new position.

```ts
const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})
```

We want to reflect the position updates on the screen by moving a div element
(representing the dot) to the new coordinates.

```ts
const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the complete code.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

// For tutorial purposes only
if (!localStorage.getItem('position-storage')) {
  localStorage.setItem(
    'position-storage',
    JSON.stringify({
      state: { x: 100, y: 100 },
      version: 0,
    }),
  )
}

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 }, // version 0: just x: 0, y: 0
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      version: 1,
      migrate: (persisted: any, version) => {
        if (version === 0) {
          persisted.position = { x: persisted.x, y: persisted.y }
          delete persisted.x
          delete persisted.y
        }

        return persisted
      },
    },
  ),
)

const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})

const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the `html` code:

```html
<div id="dot-container" style="position: relative; width: 100vw; height: 100vh;">
  <div
    id="dot"
    style="position: absolute; background-color: red; border-radius: 50%; left: -10px; top: -10px; width: 20px; height: 20px;"
  ></div>
</div>
```

### Persisting a state with nested objects

In this tutorial, we'll create a vanilla store that keeps track of a position represented by `x`
and `y` coordinates. We will also implement persistence using `localStorage` and demonstrate how to
handle merging of state with potentially missing fields.

To simulate an initial state for the tutorial, we will check if our position data exists in
`localStorage`. If it doesn't, we'll set it up.

```ts
if (!localStorage.getItem('position-storage')) {
  localStorage.setItem(
    'position-storage',
    JSON.stringify({
      state: { position: { y: 100 } }, // missing `x` field
      version: 0,
    }),
  )
}
```

Now, we will create the store and configure it to use persistence and deep merging.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'
import createDeepMerge from '@fastify/deepmerge'

const deepMerge = createDeepMerge({ all: true })

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      merge: (persisted, current) => deepMerge(current, persisted) as never,
    },
  ),
)
```

Next, we'll track the mouse movements inside a div and update the store with the new position.

```ts
const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})
```

We want to reflect the position updates on the screen by moving a div element
(representing the dot) to the new coordinates.

```ts
const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the complete code.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'
import createDeepMerge from '@fastify/deepmerge'

const deepMerge = createDeepMerge({ all: true })

// For tutorial purposes only
if (!localStorage.getItem('position-storage')) {
  localStorage.setItem(
    'position-storage',
    JSON.stringify({
      state: { position: { y: 100 } }, // missing `x` field
      version: 0,
    }),
  )
}

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      merge: (persisted, current) => deepMerge(current, persisted) as never,
    },
  ),
)

const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})

const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the `html` code:

```html
<div id="dot-container" style="position: relative; width: 100vw; height: 100vh;">
  <div
    id="dot"
    style="position: absolute; background-color: red; border-radius: 50%; left: -10px; top: -10px; width: 20px; height: 20px;"
  ></div>
</div>
```

### Persisting a state and hydrating it manually

In this tutorial, we'll create a vanilla store that keeps track of a position represented by `x`
and `y` coordinates. We will also implement persistence using `localStorage` and explore how to
skip the hydration process and manually trigger rehydration after a delay.

We start by setting up a vanilla store that holds the position (an object with `x` and `y`
coordinates) and an action to update it. Furthermore, we'll also use the `persist` middleware to
store the position in `localStorage` while skipping hydration.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      skipHydration: true,
    },
  ),
)
```

Since we skipped hydration in the initial setup, we will manually rehydrate the state. Here, we're
using `setTimeout` to simulate a delayed rehydration.

```ts
setTimeout(() => {
  positionStore.persist.rehydrate()
}, 2000)
```

Next, we'll track the mouse movements inside a div and update the store with the new position.

```ts
const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})
```

We want to reflect the position updates on the screen by moving a div element
(representing the dot) to the new coordinates.

```ts
const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the complete code.

```ts
import { createStore } from 'zustand/vanilla'
import { persist } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      skipHydration: true,
    },
  ),
)

const $dotContainer = document.getElementById('dot-container') as HTMLDivElement
const $dot = document.getElementById('dot') as HTMLDivElement

$dotContainer.addEventListener('pointermove', (event) => {
  positionStore.getState().setPosition({
    x: event.clientX,
    y: event.clientY,
  })
})

const render: Parameters<typeof positionStore.subscribe>[0] = (state) => {
  $dot.style.transform = `translate(${state.position.x}px, ${state.position.y}px)`
}

setTimeout(() => {
  positionStore.persist.rehydrate()
}, 2000)

render(positionStore.getState(), positionStore.getState())

positionStore.subscribe(render)
```

Here's the `html` code:

```html
<div id="dot-container" style="position: relative; width: 100vw; height: 100vh;">
  <div
    id="dot"
    style="position: absolute; background-color: red; border-radius: 50%; left: -10px; top: -10px; width: 20px; height: 20px;"
  ></div>
</div>
```

## Troubleshooting

### The UI shows the default state first, then jumps to the persisted state

With an asynchronous storage (such as React Native's `AsyncStorage` or IndexedDB), hydration
finishes in a later microtask, after the store has been created. Until then, the store holds its
initial state, so the first render shows default values (for example, your app may think the user
is logged out). With a synchronous storage such as `localStorage`, the store is already hydrated
when it is created.

If your UI depends on persisted values, wait until hydration has finished. Use
[`hasHydrated`](#persist-api) together with [`onHydrate`](#persist-api) and
[`onFinishHydration`](#persist-api):

```tsx
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type SessionStore = {
  token: string | null
  setToken: (token: string | null) => void
}

export const useSessionStore = create<SessionStore>()(
  persist(
    (set) => ({
      token: null,
      setToken: (token) => set({ token }),
    }),
    { name: 'session-storage' },
  ),
)

export const useHydration = () => {
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    // Only needed if you also call `rehydrate()` manually
    const unsubHydrate = useSessionStore.persist.onHydrate(() => setHydrated(false))
    const unsubFinishHydration = useSessionStore.persist.onFinishHydration(() => setHydrated(true))

    setHydrated(useSessionStore.persist.hasHydrated())

    return () => {
      unsubHydrate()
      unsubFinishHydration()
    }
  }, [])

  return hydrated
}

export function App() {
  const hydrated = useHydration()
  const token = useSessionStore((state) => state.token)

  if (!hydrated) return <p>Loading...</p>

  return <p>{token ? 'Logged in' : 'Logged out'}</p>
}
```

Alternatively, keep a flag in the store and set it from [`onRehydrateStorage`](#onrehydratestorage).
Leave the flag out of storage with [`partialize`](#partialize):

```tsx
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type SessionStore = {
  token: string | null
  _hasHydrated: boolean
  setHasHydrated: (hasHydrated: boolean) => void
}

export const useSessionStore = create<SessionStore>()(
  persist(
    (set) => ({
      token: null,
      _hasHydrated: false,
      setHasHydrated: (hasHydrated) => set({ _hasHydrated: hasHydrated }),
    }),
    {
      name: 'session-storage',
      partialize: (state) => ({ token: state.token }),
      onRehydrateStorage: (state) => () => state.setHasHydrated(true),
    },
  ),
)

export function App() {
  const hasHydrated = useSessionStore((state) => state._hasHydrated)

  if (!hasHydrated) return <p>Loading...</p>

  return <p>Ready</p>
}
```

### Hydration mismatch errors with server-side rendering

In frameworks that render on the server (Next.js, Remix, etc.) you may see errors such as
"Text content does not match server-rendered HTML" or "Hydration failed because the initial UI does
not match what was rendered on the server".

There is no `localStorage` on the server, so the server renders the initial state. In the browser,
a synchronous storage hydrates the store as soon as it is created, so the first client render uses
the persisted state and doesn't match the server's HTML.

Make the first client render use the initial state too: set [`skipHydration`](#skiphydration) and
call [`rehydrate()`](#persist-api) after the component has mounted.

```tsx
import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type BearStore = {
  bears: number
  addBear: () => void
}

export const useBearStore = create<BearStore>()(
  persist(
    (set) => ({
      bears: 0,
      addBear: () => set((state) => ({ bears: state.bears + 1 })),
    }),
    { name: 'bear-storage', skipHydration: true },
  ),
)

export function Bears() {
  const bears = useBearStore((state) => state.bears)

  useEffect(() => {
    void useBearStore.persist.rehydrate()
  }, [])

  return <p>{bears} bears</p>
}
```

For another approach with a custom hook, see
[Usage in Next.js](/reference/integrations/persisting-store-data.md#usage-in-nextjs).

### `Map`, `Set` or `Date` values come back as empty objects or strings after a reload

The default storage serializes with `JSON.stringify`, which turns a `Map` or a `Set` into `{}` and
a `Date` into a string. `JSON.parse` doesn't turn them back, so after a reload your state holds
plain values with the wrong type. (Functions are never written to storage, but that's fine: the
default [`merge`](#merge) keeps the functions from your initial state.)

Convert these values with the `replacer` and `reviver` options of
[`createJSONStorage`](#createjsonstorage):

```ts
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

type TagsStore = {
  tags: Set<string>
  counts: Map<string, number>
}

type Tagged = { __type: 'Map' | 'Set'; value: unknown[] }

const isTagged = (value: unknown): value is Tagged =>
  typeof value === 'object' && value !== null && '__type' in value && 'value' in value

export const useTagsStore = create<TagsStore>()(
  persist(
    () => ({
      tags: new Set<string>(),
      counts: new Map<string, number>(),
    }),
    {
      name: 'tags-storage',
      storage: createJSONStorage(() => localStorage, {
        replacer: (_key, value) => {
          if (value instanceof Map) return { __type: 'Map', value: Array.from(value.entries()) }
          if (value instanceof Set) return { __type: 'Set', value: Array.from(value) }
          return value
        },
        reviver: (_key, value) => {
          if (!isTagged(value)) return value
          return value.__type === 'Map'
            ? new Map(value.value as [unknown, unknown][])
            : new Set(value.value)
        },
      }),
    },
  ),
)
```

For `Date`, see the example in [`createJSONStorage`](#createjsonstorage), or store a timestamp
(`number`) instead. To serialize many types at once, use a library such as superjson, see
[Persist `Map`s, `Set`s, `Date`s and other non-JSON types](/reference/integrations/persisting-store-data.md#persist-maps-sets-dates-and-other-non-json-types).

### Persisted state is ignored after changing `version`

The console shows "State loaded from storage couldn't be migrated since no migrate function was
provided", and the store starts with its initial state.

When the stored [`version`](#version) differs from the one in your options and there is no
[`migrate`](#migrate) function, `persist` ignores the stored state. The old value is overwritten
the next time the state changes, so it's lost for good.

Add a `migrate` function that turns every older version into the current shape. Here, version 0
stored `x` and `y` at the top level, and version 1 stores them in `position`:

```ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type PositionStore = {
  position: { x: number; y: number }
  setPosition: (position: PositionStore['position']) => void
}

type PersistedPosition = Pick<PositionStore, 'position'>

type PersistedPositionV0 = { x: number; y: number }

export const usePositionStore = create<PositionStore>()(
  persist(
    (set) => ({
      position: { x: 0, y: 0 },
      setPosition: (position) => set({ position }),
    }),
    {
      name: 'position-storage',
      version: 1,
      partialize: (state): PersistedPosition => ({ position: state.position }),
      migrate: (persistedState, version) => {
        if (version === 0) {
          const { x, y } = persistedState as PersistedPositionV0
          return { position: { x, y } }
        }

        return persistedState as PersistedPosition
      },
    },
  ),
)
```

The same applies when you change a default value in your initial state: the default
[`merge`](#merge) lets stored values win over initial ones, so existing users keep the old value
until you bump `version` and return the new value from `migrate`.

### `rehydrate()` never settles when `setItem` calls an older Zustand store

When you combine Zustand versions, a custom storage's `setItem` may return the result of an older
store's `rehydrate()`. Older versions return an internal synchronous thenable instead of a native
`Promise`. If it rejects, the outer hydration can stay pending, even when `getItem` and `migrate`
are synchronous: the older thenable reports its rejection only through `.catch()` and ignores the
rejection handler passed to `.then()`.

Wrap the older store's result in a native `Promise`:

```ts
setItem: () =>
  new Promise<void>((resolve, reject) => {
    const result = legacyStore.persist.rehydrate()
    if (result) {
      result.then(resolve).catch(reject)
    } else {
      resolve()
    }
  })
```
