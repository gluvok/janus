# combine

`combine` middleware lets you create a cohesive state by merging an initial state with a state
creator function that adds new state slices and actions. This is really helpful as it automatically
infers types, so there's no need for explicit type definitions.

> \[!TIP]
> This makes state management more straightforward and efficient by making the curried versions of
> `create` and `createStore` unnecessary for middleware usage.

```js
const nextStateCreatorFn = combine(initialState, additionalStateCreatorFn)
```

## Types

### Signature

```ts
combine<T extends object, U extends object>(initialState: T, additionalStateCreatorFn: StateCreator<T, [], [], U>): StateCreator<Omit<T, keyof U> & U, [], []>
```

## Reference

### `combine(initialState, additionalStateCreatorFn)`

#### Parameters

- `initialState`: The value you want the state to be initially. It can be a value of any type,
  except a function.
- `additionalStateCreatorFn`: A function that takes `set` function, `get` function and `store` as
  arguments. Usually, you will return an object with the methods you want to expose.

#### Returns

`combine` returns a state creator function.

## Usage

### Creating a store with inferred types

This example shows you how you can create a store and get types automatically inferred, so you
don't need to define them explicitly.

```ts
import { createStore } from 'zustand/vanilla'
import { combine } from 'zustand/middleware'

const positionStore = createStore(
  combine({ position: { x: 0, y: 0 } }, (set) => ({
    setPosition: (position: { x: number; y: number }) => set({ position }),
  })),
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

render(positionStore.getInitialState(), positionStore.getInitialState())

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

### `Property 'increment' does not exist` when calling an action through `get()`

Inside the second argument of `combine`, `get` (and `set`) are typed from the initial state only,
so `get()` doesn't know about the actions you are returning. At runtime `get()` returns the full
state, so this is a type-only problem (see the
[TypeScript guide](/learn/guides/advanced-typescript.md#basic-usage) for the details):

```ts
combine({ count: 0 }, (set, get) => ({
  increment: () => set((state) => ({ count: state.count + 1 })),
  incrementTwice: () => {
    get().increment() // Error: Property 'increment' does not exist on type '{ count: number; }'
    get().increment()
  },
}))
```

Declare the action as a local function and reuse it, so you don't need to read it from `get()`:

```ts
import { createStore } from 'zustand/vanilla'
import { combine } from 'zustand/middleware'

const counterStore = createStore(
  combine({ count: 0 }, (set) => {
    const increment = () => set((state) => ({ count: state.count + 1 }))

    return {
      increment,
      incrementTwice: () => {
        increment()
        increment()
      },
    }
  }),
)

counterStore.getState().incrementTwice()
```

If your actions depend on each other a lot, write the store type yourself and use
`createStore<T>()(...)` without `combine` instead.

### `Type 'User' is not assignable to type 'null'`

`combine` infers the state type from the initial state value, so `{ user: null }` gives `user` the
type `null`, and you can never set it to anything else:

```ts
combine({ user: null }, (set) => ({
  setUser: (user: User) => set({ user }), // Error: Type 'User' is not assignable to type 'null'
}))
```

Widen the type of the initial value with a type assertion:

```ts
import { createStore } from 'zustand/vanilla'
import { combine } from 'zustand/middleware'

type User = { name: string }

const userStore = createStore(
  combine({ user: null as User | null }, (set) => ({
    setUser: (user: User) => set({ user }),
    clearUser: () => set({ user: null }),
  })),
)

userStore.getState().setUser({ name: 'Barbara' })
```

The same applies to empty arrays (`[] as string[]`) and string unions
(`'idle' as 'idle' | 'loading'`).

### Actions disappear after calling `set` with `replace`

Because `set` is typed from the initial state only, `set({ count: 0 }, true)` type-checks even
though it replaces the whole state, actions included. After that call, `increment` and `reset` are
gone from the store. Leave out the `replace` flag (the default shallow merge keeps the actions), or
spread the current state into the replacement:

```ts
import { createStore } from 'zustand/vanilla'
import { combine } from 'zustand/middleware'

const counterStore = createStore(
  combine({ count: 0 }, (set) => ({
    increment: () => set((state) => ({ count: state.count + 1 })),
    // Merges, so `increment` and `reset` stay in the store
    reset: () => set({ count: 0 }),
  })),
)

counterStore.getState().reset()
```
