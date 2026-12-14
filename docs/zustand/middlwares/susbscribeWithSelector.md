# subscribeWithSelector

`subscribeWithSelector` middleware lets you subscribe to specific data based on current state.

```js
const nextStateCreatorFn = subscribeWithSelector(stateCreatorFn)
```

## Types

### Signature

```ts
subscribeWithSelector<T>(stateCreatorFn: StateCreator<T, [], []>): StateCreator<T, [['zustand/subscribeWithSelector', never]], []>
```

### Mutator

```ts
;['zustand/subscribeWithSelector', never]
```

## Reference

### `subscribeWithSelector(stateCreatorFn)`

#### Parameters

- `stateCreatorFn`: A function that takes `set` function, `get` function and `store` as arguments.
  Usually, you will return an object with the methods you want to expose.

#### Returns

`subscribeWithSelector` returns a state creator function.

## Usage

### Subscribing to partial state updates

By subscribing to partial state updates, you register a callback that fires whenever the store's
partial state updates. We can use `subscribe` for external state management.

```ts
import { createStore } from 'zustand/vanilla'
import { subscribeWithSelector } from 'zustand/middleware'

type PositionStoreState = { position: { x: number; y: number } }

type PositionStoreActions = {
  setPosition: (nextPosition: PositionStoreState['position']) => void
}

type PositionStore = PositionStoreState & PositionStoreActions

const positionStore = createStore<PositionStore>()(
  subscribeWithSelector((set) => ({
    position: { x: 0, y: 0 },
    setPosition: (position) => set({ position }),
  })),
)

const $dot = document.getElementById('dot') as HTMLDivElement

$dot.addEventListener('mouseenter', (event) => {
  const parent = (event.currentTarget as HTMLDivElement).parentElement as HTMLDivElement
  const parentWidth = parent.clientWidth
  const parentHeight = parent.clientHeight

  positionStore.getState().setPosition({
    x: Math.ceil(Math.random() * parentWidth),
    y: Math.ceil(Math.random() * parentHeight),
  })
})

const render = (position: PositionStoreState['position']) => {
  $dot.style.transform = `translate(${position.x}px, ${position.y}px)`
}

render(positionStore.getInitialState().position)

positionStore.subscribe((state) => state.position, render)

const logger = (x: number) => {
  console.log('new x position', { x })
}

positionStore.subscribe((state) => state.position.x, logger)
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

### The listener runs on every state change

`subscribeWithSelector` compares the previous and next selected values with `Object.is` by default.
A selector that builds a new object or array, like `(state) => [state.x, state.y]`, returns a new
reference on every change, so the listener runs even when `x` and `y` didn't change.

Select a single value, or pass `shallow` as the `equalityFn` option to compare the selected object
or array by its contents:

```ts
import { createStore } from 'zustand/vanilla'
import { subscribeWithSelector } from 'zustand/middleware'
import { shallow } from 'zustand/vanilla/shallow'

type PositionStore = {
  x: number
  y: number
  hovered: boolean
  setHovered: (hovered: boolean) => void
  moveTo: (x: number, y: number) => void
}

const positionStore = createStore<PositionStore>()(
  subscribeWithSelector((set) => ({
    x: 0,
    y: 0,
    hovered: false,
    setHovered: (hovered) => set({ hovered }),
    moveTo: (x, y) => set({ x, y }),
  })),
)

positionStore.subscribe(
  (state) => ({ x: state.x, y: state.y }),
  (position) => console.log('position changed', position),
  { equalityFn: shallow },
)

positionStore.getState().setHovered(true) // The listener doesn't run
positionStore.getState().moveTo(10, 20) // The listener runs
```

### The listener doesn't run until the state changes

A listener only runs when the selected value changes, so it doesn't see the current value when you
subscribe. Pass `fireImmediately: true` to also call it once right away, with the current value as
both arguments:

```ts
import { createStore } from 'zustand/vanilla'
import { subscribeWithSelector } from 'zustand/middleware'

type ThemeStore = {
  theme: 'light' | 'dark'
  setTheme: (theme: 'light' | 'dark') => void
}

const themeStore = createStore<ThemeStore>()(
  subscribeWithSelector((set) => ({
    theme: 'light',
    setTheme: (theme) => set({ theme }),
  })),
)

const unsubscribe = themeStore.subscribe(
  (state) => state.theme,
  (theme) => {
    document.documentElement.dataset.theme = theme
  },
  { fireImmediately: true }, // Applies 'light' now, then every change after that
)
```

Call `unsubscribe()` when you no longer need the listener.

### `Expected 1 arguments, but got 2` when calling `subscribe`

The `subscribe(selector, listener, options)` overload only exists on stores created with the
`subscribeWithSelector` middleware. Without it, `subscribe` accepts just a listener. Wrap your state
creator with `subscribeWithSelector`. It composes with other middleware, for example
`devtools(persist(subscribeWithSelector(...), { name: 'bears' }))`:

```ts
import { createStore } from 'zustand/vanilla'
import { devtools, persist, subscribeWithSelector } from 'zustand/middleware'

type BearStore = { bears: number; addBear: () => void }

const bearStore = createStore<BearStore>()(
  devtools(
    persist(
      subscribeWithSelector((set) => ({
        bears: 0,
        addBear: () => set((state) => ({ bears: state.bears + 1 })),
      })),
      { name: 'bears' },
    ),
  ),
)

bearStore.subscribe(
  (state) => state.bears,
  (bears, previousBears) => console.log({ bears, previousBears }),
)
```
