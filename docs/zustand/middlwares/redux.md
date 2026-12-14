# redux

`redux` middleware lets you update a store through actions and reducers just like Redux.

```js
const nextStateCreatorFn = redux(reducerFn, initialState)
```

## Types

### Signature

```ts
redux<T, A extends { type: string }>(reducerFn: (state: T, action: A) => T, initialState: T): StateCreator<T & { dispatch: (action: A) => A }, [['zustand/redux', A]], []>
```

### Mutator

```ts
;['zustand/redux', A]
```

## Reference

### `redux(reducerFn, initialState)`

#### Parameters

- `reducerFn`: It should be pure and should take the current state of your application and an action
  object as arguments, and return the new state resulting from applying the action.
- `initialState`: The value you want the state to be initially. It can be a value of any type,
  except a function.

#### Returns

`redux` returns a state creator function.

## Usage

### Updating state through actions and reducers

```ts
import { createStore } from 'zustand/vanilla'
import { redux } from 'zustand/middleware'

type PersonStoreState = {
  firstName: string
  lastName: string
  email: string
}

type PersonStoreAction =
  | { type: 'person/setFirstName'; firstName: string }
  | { type: 'person/setLastName'; lastName: string }
  | { type: 'person/setEmail'; email: string }

type PersonStore = PersonStoreState & {
  dispatch: (action: PersonStoreAction) => PersonStoreAction
}

const personStoreReducer = (state: PersonStoreState, action: PersonStoreAction) => {
  switch (action.type) {
    case 'person/setFirstName': {
      return { ...state, firstName: action.firstName }
    }
    case 'person/setLastName': {
      return { ...state, lastName: action.lastName }
    }
    case 'person/setEmail': {
      return { ...state, email: action.email }
    }
    default: {
      return state
    }
  }
}

const personStoreInitialState: PersonStoreState = {
  firstName: 'Barbara',
  lastName: 'Hepworth',
  email: 'bhepworth@sculpture.com',
}

const personStore = createStore<PersonStore>()(redux(personStoreReducer, personStoreInitialState))

const $firstNameInput = document.getElementById('first-name') as HTMLInputElement
const $lastNameInput = document.getElementById('last-name') as HTMLInputElement
const $emailInput = document.getElementById('email') as HTMLInputElement
const $result = document.getElementById('result') as HTMLDivElement

function handleFirstNameChange(event: Event) {
  personStore.dispatch({
    type: 'person/setFirstName',
    firstName: (event.target as any).value,
  })
}

function handleLastNameChange(event: Event) {
  personStore.dispatch({
    type: 'person/setLastName',
    lastName: (event.target as any).value,
  })
}

function handleEmailChange(event: Event) {
  personStore.dispatch({
    type: 'person/setEmail',
    email: (event.target as any).value,
  })
}

$firstNameInput.addEventListener('input', handleFirstNameChange)
$lastNameInput.addEventListener('input', handleLastNameChange)
$emailInput.addEventListener('input', handleEmailChange)

const render: Parameters<typeof personStore.subscribe>[0] = (person) => {
  $firstNameInput.value = person.firstName
  $lastNameInput.value = person.lastName
  $emailInput.value = person.email

  $result.innerHTML = `${person.firstName} ${person.lastName} (${person.email})`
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

## Troubleshooting

### `Property 'dispatch' is missing` when passing a type to `createStore`

`redux` adds a `dispatch` function to the state, so the state type you pass to `createStore<T>()` or
`create<T>()` must include it. Passing only the reducer's state type fails:

```ts
const personStore = createStore<PersonStoreState>()(
  redux(personStoreReducer, personStoreInitialState), // Error: Property 'dispatch' is missing
)
```

Either add `dispatch` to the store type, as the [usage example](#updating-state-through-actions-and-reducers)
does, or leave out the type parameter and let `redux` infer it from the reducer:

```ts
import { createStore } from 'zustand/vanilla'
import { redux } from 'zustand/middleware'

type CounterState = { count: number }

type CounterAction = { type: 'counter/increment' } | { type: 'counter/add'; amount: number }

const counterReducer = (state: CounterState, action: CounterAction): CounterState => {
  switch (action.type) {
    case 'counter/increment':
      return { count: state.count + 1 }
    case 'counter/add':
      return { count: state.count + action.amount }
    default:
      return state
  }
}

// The state type is inferred from the reducer and includes `dispatch`
const counterStore = createStore(redux(counterReducer, { count: 0 }))

counterStore.dispatch({ type: 'counter/add', amount: 2 })
counterStore.getState().dispatch({ type: 'counter/increment' })
```

### `dispatch` accepts any action

The action type of `dispatch` is inferred from the reducer's `action` parameter. If you type it as
`{ type: string }` (or leave it loose), `dispatch` accepts any action and typos in action types go
unnoticed. Annotate the parameter with a union of your actions, like `CounterAction` above. Then
`counterStore.dispatch({ type: 'counter/reset' })` is a type error, and `action.amount` is only
available in the `'counter/add'` branch of the reducer.

### Actions don't show up in Redux DevTools

`redux` doesn't connect to Redux DevTools by itself. Wrap it with the
[`devtools`](/reference/middlewares/devtools.md) middleware: every `dispatch` is then logged with its action as the
action name, and you can dispatch actions as JSON (for example `{ "type": "counter/increment" }`)
from the Dispatch panel of the extension.

```ts
import { createStore } from 'zustand/vanilla'
import { devtools, redux } from 'zustand/middleware'

type CounterState = { count: number }

type CounterAction = { type: 'counter/increment' } | { type: 'counter/decrement' }

const counterReducer = (state: CounterState, action: CounterAction): CounterState => {
  switch (action.type) {
    case 'counter/increment':
      return { count: state.count + 1 }
    case 'counter/decrement':
      return { count: state.count - 1 }
    default:
      return state
  }
}

const counterStore = createStore(devtools(redux(counterReducer, { count: 0 }), { name: 'Counter' }))

counterStore.dispatch({ type: 'counter/increment' })
```

> \[!NOTE]
> The action dropdown of the Dispatch panel isn't supported with the `redux` middleware. Type the
> action as JSON instead.
