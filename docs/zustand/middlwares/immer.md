# immer

`immer` middleware lets you perform immutable updates.

> \[!WARNING]
> In order to use `immer` from `zustand/middleware/immer` you need to install
> the `immer` library.

```js
const nextStateCreatorFn = immer(stateCreatorFn)
```

This page is the API reference for `immer`. For installation and more examples, see the
[Immer middleware guide](/reference/integrations/immer-middleware.md).

## Types

### Signature

```ts
immer<T>(stateCreatorFn: StateCreator<T, [], []>): StateCreator<T, [['zustand/immer', never]], []>
```

### Mutator

```ts
;['zustand/immer', never]
```

## Reference

### `immer(stateCreatorFn)`

#### Parameters

- `stateCreatorFn`: A function that takes `set` function, `get` function and `store` as arguments.
  Usually, you will return an object with the methods you want to expose.

#### Returns

`immer` returns a state creator function. In that state creator, and on the resulting store,
`set`/`setState` accept an updater function that receives an Immer
[draft](https://immerjs.github.io/immer/produce) of the state. Mutate the draft and don't return
anything; Immer produces the next immutable state from your changes:

```ts
set(nextStateOrUpdater: T | Partial<T> | ((state: Draft<T>) => void), shouldReplace?: false)
set(nextStateOrUpdater: T | ((state: Draft<T>) => void), shouldReplace: true)
```

Updater functions are passed to Immer's `produce`. Plain objects are passed to `set` as they are,
so they are merged into the state just like without `immer`.

## Usage

### Updating state without boilerplate code

In the next example, we're going to update the `person` object. Since it's a nested object, we need
to create a copy of the entire object before making the update.

```ts
import { createStore } from 'zustand/vanilla'

type PersonStoreState = {
  person: { firstName: string; lastName: string; email: string }
}

type PersonStoreActions = {
  setPerson: (
    nextPerson:
      | PersonStoreState['person']
      | ((person: PersonStoreState['person']) => PersonStoreState['person']),
  ) => void
}

type PersonStore = PersonStoreState & PersonStoreActions

const personStore = createStore<PersonStore>()((set) => ({
  person: {
    firstName: 'Barbara',
    lastName: 'Hepworth',
    email: 'bhepworth@sculpture.com',
  },
  setPerson: (nextPerson) =>
    set((state) => ({
      person: typeof nextPerson === 'function' ? nextPerson(state.person) : nextPerson,
    })),
}))

const $firstNameInput = document.getElementById('first-name') as HTMLInputElement
const $lastNameInput = document.getElementById('last-name') as HTMLInputElement
const $emailInput = document.getElementById('email') as HTMLInputElement
const $result = document.getElementById('result') as HTMLDivElement

function handleFirstNameChange(event: Event) {
  personStore.getState().setPerson((person) => ({
    ...person,
    firstName: (event.target as any).value,
  }))
}

function handleLastNameChange(event: Event) {
  personStore.getState().setPerson((person) => ({
    ...person,
    lastName: (event.target as any).value,
  }))
}

function handleEmailChange(event: Event) {
  personStore.getState().setPerson((person) => ({
    ...person,
    email: (event.target as any).value,
  }))
}

$firstNameInput.addEventListener('input', handleFirstNameChange)
$lastNameInput.addEventListener('input', handleLastNameChange)
$emailInput.addEventListener('input', handleEmailChange)

const render: Parameters<typeof personStore.subscribe>[0] = (state) => {
  $firstNameInput.value = state.person.firstName
  $lastNameInput.value = state.person.lastName
  $emailInput.value = state.person.email

  $result.innerHTML = `${state.person.firstName} ${state.person.lastName} (${state.person.email})`
}

render(personStore.getInitialState(), personStore.getInitialState())

personStore.subscribe(render)
```

Here's the `html` code:

```html
<label style="display: block">
  First name:
  <input id="first-name" />
</label>
<label style="display: block">
  Last name:
  <input id="last-name" />
</label>
<label style="display: block">
  Email:
  <input id="email" />
</label>
<p id="result"></p>
```

To avoid manually copying the entire object before making updates, we'll use the `immer`
middleware.

```ts
import { createStore } from 'zustand/vanilla'
import { immer } from 'zustand/middleware/immer'

type PersonStoreState = {
  person: { firstName: string; lastName: string; email: string }
}

type PersonStoreActions = {
  setPerson: (
    nextPerson: PersonStoreState['person'] | ((person: PersonStoreState['person']) => void),
  ) => void
}

type PersonStore = PersonStoreState & PersonStoreActions

const personStore = createStore<PersonStore>()(
  immer((set) => ({
    person: {
      firstName: 'Barbara',
      lastName: 'Hepworth',
      email: 'bhepworth@sculpture.com',
    },
    setPerson: (nextPerson) =>
      set((state) => {
        if (typeof nextPerson === 'function') {
          nextPerson(state.person)
        } else {
          state.person = nextPerson
        }
      }),
  })),
)

const $firstNameInput = document.getElementById('first-name') as HTMLInputElement
const $lastNameInput = document.getElementById('last-name') as HTMLInputElement
const $emailInput = document.getElementById('email') as HTMLInputElement
const $result = document.getElementById('result') as HTMLDivElement

function handleFirstNameChange(event: Event) {
  personStore.getState().setPerson((person) => {
    person.firstName = (event.target as any).value
  })
}

function handleLastNameChange(event: Event) {
  personStore.getState().setPerson((person) => {
    person.lastName = (event.target as any).value
  })
}

function handleEmailChange(event: Event) {
  personStore.getState().setPerson((person) => {
    person.email = (event.target as any).value
  })
}

$firstNameInput.addEventListener('input', handleFirstNameChange)
$lastNameInput.addEventListener('input', handleLastNameChange)
$emailInput.addEventListener('input', handleEmailChange)

const render: Parameters<typeof personStore.subscribe>[0] = (state) => {
  $firstNameInput.value = state.person.firstName
  $lastNameInput.value = state.person.lastName
  $emailInput.value = state.person.email

  $result.innerHTML = `${state.person.firstName} ${state.person.lastName} (${state.person.email})`
}

render(personStore.getInitialState(), personStore.getInitialState())

personStore.subscribe(render)
```

## Troubleshooting

### Error: An immer producer returned a new value and modified its draft

The full message is "\[Immer] An immer producer returned a new value _and_ modified its draft.
Either return a new value _or_ modify the draft."

An arrow function without braces returns the value of its expression. Here, the updater both
changes the draft (`state.count++`) and returns a number. TypeScript doesn't catch this, because a
function that returns a value is assignable to one that returns `void`:

```ts
// Wrong: Returns the result of `state.count++`
set((state) => state.count++)
```

Wrap the body in braces so the updater returns `undefined`:

```ts
import { createStore } from 'zustand/vanilla'
import { immer } from 'zustand/middleware/immer'

type CounterStore = {
  count: number
  increment: () => void
}

export const counterStore = createStore<CounterStore>()(
  immer((set) => ({
    count: 0,
    increment: () =>
      set((state) => {
        state.count++
      }),
  })),
)
```

See also [Immer's pitfalls](https://immerjs.github.io/immer/pitfalls).

### Error: The plugin for 'MapSet' has not been loaded into Immer

The full message is "\[Immer] The plugin for 'MapSet' has not been loaded into Immer. To enable the
plugin, import and call `enableMapSet()` when initializing your application."

Immer only supports drafting `Map` and `Set` once you enable its
[MapSet plugin](https://immerjs.github.io/immer/map-set). Call `enableMapSet()` once, before the
first update, for example where you create the store:

```ts
import { enableMapSet } from 'immer'
import { createStore } from 'zustand/vanilla'
import { immer } from 'zustand/middleware/immer'

enableMapSet()

type SelectionStore = {
  selectedIds: Set<string>
  toggle: (id: string) => void
}

export const selectionStore = createStore<SelectionStore>()(
  immer((set) => ({
    selectedIds: new Set<string>(),
    toggle: (id) =>
      set((state) => {
        if (state.selectedIds.has(id)) {
          state.selectedIds.delete(id)
        } else {
          state.selectedIds.add(id)
        }
      }),
  })),
)
```

### Subscribers aren't called after updating a class instance

Immer only drafts plain objects, arrays, `Map`s and `Set`s (see
[Immer's complex objects](https://immerjs.github.io/immer/complex-objects)). An instance of your
own class is not drafted: the updater mutates the real object in the current state, Immer sees no
changes and returns the same state, and Zustand skips calling the subscribers because the state
didn't change. Components don't re-render, even though the value has changed.

Mark the class as draftable with `[immerable] = true`:

```ts
import { immerable } from 'immer'
import { createStore } from 'zustand/vanilla'
import { immer } from 'zustand/middleware/immer'

class User {
  [immerable] = true

  constructor(public name: string) {}
}

type UserStore = {
  user: User
  rename: (name: string) => void
}

export const userStore = createStore<UserStore>()(
  immer((set) => ({
    user: new User('Barbara'),
    rename: (name) =>
      set((state) => {
        state.user.name = name
      }),
  })),
)

userStore.subscribe((state) => console.log(state.user.name)) // logs after `rename`
```

### Error: Cannot add property, object is not extensible

You may also see "Cannot assign to read only property". Immer freezes the state it produces, so
after the first update through `set`, the objects in your state are read-only. Mutating them
directly, for example through `get()` or `getState()`, throws:

```ts
// Wrong: Mutates the frozen state outside of `set`
get().todos.push(todo)
```

Make every change inside a `set` updater, on the draft:

```ts
import { createStore } from 'zustand/vanilla'
import { immer } from 'zustand/middleware/immer'

type Todo = { title: string; done: boolean }

type TodoStore = {
  todos: Todo[]
  addTodo: (todo: Todo) => void
}

export const todoStore = createStore<TodoStore>()(
  immer((set) => ({
    todos: [],
    addTodo: (todo) =>
      set((state) => {
        state.todos.push(todo)
      }),
  })),
)
```

### Exporting a store fails with `TS2742`, `TS4023` or `TS7056`

With `declaration` enabled in your `tsconfig.json`, for example in a library, TypeScript writes the
type of every exported value into a `.d.ts` file. If you don't annotate a store created with
`immer`, TypeScript has to infer that type, which includes Immer's `WritableDraft` and the types of
your state. That fails when TypeScript can't name one of those types from the exporting file,
which is common with pnpm's non-hoisted `node_modules`, or when the type is too large to write
out:

```plaintext
TS2742: The inferred type of 'useCounterStore' cannot be named without a reference to '.pnpm/...'. This is likely not portable. A type annotation is necessary.
TS4023: Exported variable 'useCounterStore' has or is using name 'WritableDraft' from external module "..." but cannot be named.
TS7056: The inferred type of this node exceeds the maximum length the compiler will serialize. An explicit type annotation is needed.
```

Annotate the store so TypeScript doesn't have to infer its type, and add a bare
`import 'zustand/middleware/immer'`:

```ts
// Keeps the `zustand/immer` mutator in the emitted `.d.ts`
import 'zustand/middleware/immer'
import { create, type Mutate, type StoreApi, type UseBoundStore } from 'zustand'
import { immer } from 'zustand/middleware/immer'

type CounterStore = {
  count: number
  increment: () => void
}

export type UseCounterStore = UseBoundStore<
  Mutate<StoreApi<CounterStore>, [['zustand/immer', never]]>
>

export const useCounterStore: UseCounterStore = create<CounterStore>()(
  immer((set) => ({
    count: 0,
    increment: () =>
      set((state) => {
        state.count++
      }),
  })),
)
```

- `Mutate<StoreApi<CounterStore>, [['zustand/immer', never]]>` is the store with the
  [mutator](#mutator) of `immer` applied. `UseBoundStore` turns it into the hook that `create`
  returns. For a store made with `createStore`, use the `Mutate<...>` type alone.
- The bare import is what keeps the type working in other packages. `immer` is only used as a
  value, so TypeScript leaves its import out of the `.d.ts`. Without an import of
  `zustand/middleware/immer`, the `.d.ts` doesn't load the `zustand/immer` mutator, and code that
  imports your store sees its type as `never`. A bare import is always kept in the `.d.ts`, and it
  adds no code, because the file already imports `immer` from the same module. Type-only forms such
  as `import type {} from '...'` or `/// <reference types="..." />` are dropped from the `.d.ts`, so
  they don't work here.

When you combine middleware, list one mutator per middleware, starting from the outermost one, and
add a bare import for each module they come from:

```ts
import 'zustand/middleware'
import 'zustand/middleware/immer'
import { create, type Mutate, type StoreApi, type UseBoundStore } from 'zustand'
import { devtools } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'

type CounterStore = {
  count: number
  increment: () => void
}

export type UseCounterStore = UseBoundStore<
  Mutate<StoreApi<CounterStore>, [['zustand/devtools', never], ['zustand/immer', never]]>
>

export const useCounterStore: UseCounterStore = create<CounterStore>()(
  devtools(
    immer((set) => ({
      count: 0,
      increment: () =>
        set(
          (state) => {
            state.count++
          },
          undefined,
          'counter/increment',
        ),
    })),
  ),
)
```

See the
[mutators reference](/learn/guides/advanced-typescript.md#middleware-and-their-mutators-reference)
for the mutator of each middleware.
