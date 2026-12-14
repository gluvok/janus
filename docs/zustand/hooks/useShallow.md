# useShallow

`useShallow` is a React Hook that lets you optimize re-renders.

```js
const memoizedSelector = useShallow(selector)
```

## Types

### Signature

```ts
useShallow<T, U = T>(selectorFn: (state: T) => U): (state: T) => U
```

## Reference

### `useShallow(selectorFn)`

#### Parameters

- `selectorFn`: A function that lets you return data that is based on current state.

#### Returns

`useShallow` returns a memoized version of a selector function using a shallow comparison for
memoization.

## Usage

### Writing a memoized selector

First, we need to set up a store to hold the state for the bear family. In this store, we define
three properties: `papaBear`, `mamaBear`, and `babyBear`, each representing a different member of
the bear family and their respective oatmeal pot sizes.

```ts
import { create } from 'zustand'

type BearFamilyMealsStore = {
  [key: string]: string
}

const useBearFamilyMealsStore = create<BearFamilyMealsStore>()(() => ({
  papaBear: 'large porridge-pot',
  mamaBear: 'middle-size porridge pot',
  babyBear: 'A little, small, wee pot',
}))
```

Next, we'll create a `BearNames` component that retrieves the keys of our state (the bear family
members) and displays them.

```tsx
function BearNames() {
  const names = useBearFamilyMealsStore((state) => Object.keys(state))

  return <div>{names.join(', ')}</div>
}
```

Next, we will create an `UpdateBabyBearMeal` component that periodically updates baby bear's meal
choice.

```tsx
const meals = [
  'A tiny, little, wee bowl',
  'A small, petite, tiny pot',
  'A wee, itty-bitty, small bowl',
  'A little, petite, tiny dish',
  'A tiny, small, wee vessel',
  'A small, little, wee cauldron',
  'A little, tiny, small cup',
  'A wee, small, little jar',
  'A tiny, wee, small pan',
  'A small, wee, little crock',
]

function UpdateBabyBearMeal() {
  useEffect(() => {
    const timer = setInterval(() => {
      useBearFamilyMealsStore.setState({
        babyBear: meals[Math.floor(Math.random() * (meals.length - 1))],
      })
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [])

  return null
}
```

Finally, we combine both components in the `App` component to see them in action.

```tsx
export default function App() {
  return (
    <>
      <UpdateBabyBearMeal />
      <BearNames />
    </>
  )
}
```

Here is what the code should look like:

```tsx
import { useEffect } from 'react'
import { create } from 'zustand'

type BearFamilyMealsStore = {
  [key: string]: string
}

const useBearFamilyMealsStore = create<BearFamilyMealsStore>()(() => ({
  papaBear: 'large porridge-pot',
  mamaBear: 'middle-size porridge pot',
  babyBear: 'A little, small, wee pot',
}))

const meals = [
  'A tiny, little, wee bowl',
  'A small, petite, tiny pot',
  'A wee, itty-bitty, small bowl',
  'A little, petite, tiny dish',
  'A tiny, small, wee vessel',
  'A small, little, wee cauldron',
  'A little, tiny, small cup',
  'A wee, small, little jar',
  'A tiny, wee, small pan',
  'A small, wee, little crock',
]

function UpdateBabyBearMeal() {
  useEffect(() => {
    const timer = setInterval(() => {
      useBearFamilyMealsStore.setState({
        babyBear: meals[Math.floor(Math.random() * (meals.length - 1))],
      })
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [])

  return null
}

function BearNames() {
  const names = useBearFamilyMealsStore((state) => Object.keys(state))

  return <div>{names.join(', ')}</div>
}

export default function App() {
  return (
    <>
      <UpdateBabyBearMeal />
      <BearNames />
    </>
  )
}
```

Everything might look fine, but there's a problem: `Object.keys(state)` returns a new array every
time the selector runs. Since the default equality check is `Object.is`, Zustand treats every result
as a change, so the component re-renders even when the names are the same. In Zustand v5 this
triggers a "Maximum update depth exceeded" error (see [Troubleshooting](#troubleshooting)).

To fix this, we use `useShallow` to make sure the component only re-renders when the actual keys of
the state change:

```tsx
function BearNames() {
  const names = useBearFamilyMealsStore(useShallow((state) => Object.keys(state)))

  return <div>{names.join(', ')}</div>
}
```

Here is what the code should look like:

```tsx
import { useEffect } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

type BearFamilyMealsStore = {
  [key: string]: string
}

const useBearFamilyMealsStore = create<BearFamilyMealsStore>()(() => ({
  papaBear: 'large porridge-pot',
  mamaBear: 'middle-size porridge pot',
  babyBear: 'A little, small, wee pot',
}))

const meals = [
  'A tiny, little, wee bowl',
  'A small, petite, tiny pot',
  'A wee, itty-bitty, small bowl',
  'A little, petite, tiny dish',
  'A tiny, small, wee vessel',
  'A small, little, wee cauldron',
  'A little, tiny, small cup',
  'A wee, small, little jar',
  'A tiny, wee, small pan',
  'A small, wee, little crock',
]

function UpdateBabyBearMeal() {
  useEffect(() => {
    const timer = setInterval(() => {
      useBearFamilyMealsStore.setState({
        babyBear: meals[Math.floor(Math.random() * (meals.length - 1))],
      })
    }, 1000)

    return () => {
      clearInterval(timer)
    }
  }, [])

  return null
}

function BearNames() {
  const names = useBearFamilyMealsStore(useShallow((state) => Object.keys(state)))

  return <div>{names.join(', ')}</div>
}

export default function App() {
  return (
    <>
      <UpdateBabyBearMeal />
      <BearNames />
    </>
  )
}
```

By using `useShallow`, we optimized the rendering process, ensuring that the component only
re-renders when necessary, which improves overall performance.

## Troubleshooting

### I get "Maximum update depth exceeded" when reading multiple values from the store

Since v5, selectors that return a new reference on every call trigger an infinite update loop,
because the default equality check is `Object.is`. The most common case is bundling multiple values
into a single object inside the selector:

```ts title="src/search-store.ts"
import { create } from 'zustand'

type SearchStore = {
  searchValue: string
  setSearchValue: (searchValue: string) => void
}

export const useSearchStore = create<SearchStore>()((set) => ({
  searchValue: '',
  setSearchValue: (searchValue) => set({ searchValue }),
}))
```

The following component triggers the error:

```tsx title="src/search-input.tsx"
import { useSearchStore } from './search-store'

export function SearchInput() {
  const { searchValue, setSearchValue } = useSearchStore((state) => ({
    searchValue: state.searchValue,
    setSearchValue: state.setSearchValue,
  }))

  return <input value={searchValue} onChange={(e) => setSearchValue(e.target.value)} />
}
```

The wrapper object is recreated every time the selector runs, so React's `useSyncExternalStore`
never gets the same snapshot twice. In development React logs
`The result of getSnapshot should be cached to avoid an infinite loop`, then it keeps re-rendering
until it throws `Maximum update depth exceeded`.

Wrap the selector with `useShallow`. It compares the new wrapper's properties with the previous
one's and, when they are the same, returns the previous wrapper:

```tsx title="src/search-input.tsx"
import { useShallow } from 'zustand/react/shallow'
import { useSearchStore } from './search-store'

export function SearchInput() {
  const { searchValue, setSearchValue } = useSearchStore(
    useShallow((state) => ({
      searchValue: state.searchValue,
      setSearchValue: state.setSearchValue,
    })),
  )

  return <input value={searchValue} onChange={(e) => setSearchValue(e.target.value)} />
}
```

Alternatively, subscribe to each value with its own selector, so there is no wrapper object to
recreate:

```tsx title="src/search-input.tsx"
import { useSearchStore } from './search-store'

export function SearchInput() {
  const searchValue = useSearchStore((state) => state.searchValue)
  const setSearchValue = useSearchStore((state) => state.setSearchValue)

  return <input value={searchValue} onChange={(e) => setSearchValue(e.target.value)} />
}
```

The same applies to vanilla stores read with [`useStore`](/reference/hooks/use-store.md#i-get-maximum-update-depth-exceeded-or-the-result-of-getsnapshot-should-be-cached).
See [Requiring stable selector outputs](/reference/migrations/migrating-to-v5.md#requiring-stable-selector-outputs)
in the v5 migration guide for the underlying behavior change.
