---
description: Options, operations, selectors, pinned steps, window rules, and errors of the desktop actions computer.run and computer.extract.
---

# Computer Step Reference

This page lists every option, rule, and error of `computer.run` and `computer.extract`. To learn how to write a step, start with [Computer](/step-types/computer).

An *element* is a button, a field, a label, or another part of a window that the application describes to the accessibility service of the operating system. The *host* is the machine that runs the step.

## Options

`computer.run` takes these options under `with`:

| Option | Default | Description |
|--------|---------|-------------|
| `do` | Required | The [operations](#operations), in order. |
| `ai` | `on_miss` | [How much the model decides](/step-types/computer#how-much-ai-decides): `on_miss`, `every_run`, or `never`. |
| `find_within` | `10s` | How long a [replay](#recordings) waits for an element or for a matching screen. `0` looks once. |
| `handle` | None | [Handlers](#handlers) for screens that appear only in some runs. |
| `idle` | `5s` | How long nobody may have used the [desktop](#shared-desktop) before the step does. `0s` turns the waiting off. |
| `input` | `screen` | How a replay operates an element: `screen` or [`direct`](#direct-input). |
| `llm` | The `llm` of the DAG | The model of this step. It replaces the `llm` of the DAG entirely. |
| `marks` | On at the console of the machine, off in a Remote Desktop session | Shows a person at the desktop where each action lands, with the name of the step. Works on macOS and Windows. |
| `max_actions` | `50` | How many actions an `act` can take. |
| `max_rows` | `10000` | How many rows a later run reads from a [table](#extract). |
| `maximize` | `true` | Whether the step [maximizes](#window-size) the window that it works in. |
| `mode` | `auto` | How an `act` uses the [model](#model): `auto`, `native`, or `generic`. |
| `on_confirmation` | `fail` | What happens when the provider of the model asks a person to confirm an action: `fail` or [`allow`](#act). |
| `refuse` | None | Words in the names of [buttons that the step must not press](#refused-buttons). |
| `screen` | `when_away` | How the step takes over the [desktop](#shared-desktop): `when_away` or `ask`. |
| `screenshots` | `on_failure` | Which [screenshots](#screenshots) are saved. |
| `variables` | None | Values for the `%name%` placeholders. |
| `visible` | None | Names of [variables whose values the model can see](#visible-variables). |

`cache: false` is an older way to write `ai: every_run`. Set `ai` or `cache`, not both.

`computer.extract` takes `instruction` and `schema`, and can take `timeout`, `mode`, `ai`, `maximize`, `max_rows`, `screenshots`, and `llm`. It works as a `computer.run` with one `extract`.

## Operations

Each item of `do` sets exactly one operation:

| Operation | Value |
|-----------|-------|
| [`launch`](#launch) | A program, or `{command, args}` |
| [`act`](#act) | An instruction, or an object with `instruction` |
| [`extract`](#extract) | An object with `instruction` and `schema` |
| `expect` | A [condition](#conditions) |
| `wait` | A duration, such as `2s` |
| `screenshot` | A name for the image, of letters, digits, `.`, `_`, and `-` |
| [`outline`](#outline) | A name for the output |
| [`ask`](#ask) | An object with `prompt` and `as` |

An item can also set:

| Field | Description |
|-------|-------------|
| `when` | A [condition](#conditions). If it is false, the operation is skipped, and the timeline shows the reason. |
| `timeout` | The maximum time for the operation. The default is `5m`. |

### `launch`

`launch` starts a program in the working directory of the step, without a shell. A string is the program itself, a path or a name on the `PATH`, so spaces in it need no quotes. To pass arguments, write an object. On macOS, start applications through `open`:

```yaml
- launch: {command: open, args: [-a, TextEdit]}
```

The step then waits until a window of the application is in front, for up to 5 seconds, or for the `timeout` when it is shorter. After that, it continues, also without a window. If an application starts slowly, wait for its window with an exact check:

```yaml
- launch: C:\Program Files\ERP\client.exe
- expect: {window: ERP}
```

From then on, the step [works in this application](#windows-of-other-applications), also when its window did not appear in time. Dagu takes the name of the application from `open -a` on macOS and from the `.exe` file on Windows, and finds its windows by this name. The name must therefore be the one that the system gives the windows. An [`outline`](#outline) shows it as `app`.

With another command, such as a script, the step waits for any new window. If none appears, the next operation uses the window in front.

### `act`

| Field | Description |
|-------|-------------|
| `instruction` | The task. A string in place of the object is the instruction. |
| `recorded` | [Pinned steps](#pinned-steps) for each system. |
| `ai`, `max_actions`, `find_within`, `input`, `maximize` | Replace the [option](#options) of the step for this task. |

The model gets a screenshot, chooses actions, and gets a new screenshot when the screen stops changing. Each such cycle is a round. The rounds repeat until the model reports that the task is done. When an action fails, Dagu skips the other actions of the round and tells the model, which can try another way.

An `act` fails when:

- the model reports that it cannot do the task
- the model answers three times in a row without an action or a report
- the model repeats earlier actions in three rounds, and the screen does not change
- the task needs more than `max_actions` actions
- the provider of the model asks a person to confirm the next actions, and `on_confirmation` is `fail`
- the `timeout` of the operation passes

With `on_confirmation: allow`, Dagu confirms such actions by itself. To let a person decide, put an [`ask`](#ask) before the task as well.

### `extract`

| Field | Description |
|-------|-------------|
| `instruction` | What to read. |
| `schema` | A JSON Schema with `type: object`. |
| `fields` | [Pinned fields](#pinned-fields) for each system. |
| `ai`, `max_rows`, `maximize` | Replace the [option](#options) of the step for this operation. |

**Outputs.** Each property at the top level of the schema becomes an output of the step. Dagu checks references to these outputs when it loads the DAG, and drops values that the schema does not list. Two operations of a step cannot publish the same output. When the step succeeds, its stdout is one JSON object with all outputs, so [`output:`](/writing-workflows/outputs) also works. Progress goes to stderr.

**Later runs.** After a successful `extract`, Dagu remembers where it found each value. Later runs read the value there, without the model:

| Type in the schema | Read again from | Conversion |
|--------------------|-----------------|------------|
| `string` | The element that showed the value | Spaces at the ends are removed. |
| `number`, `integer` | The element that showed the value | Currency signs and digit grouping are removed, and full-width digits are converted. |
| `boolean` | A checkbox | Checked is `true`. |
| `array` of objects with simple fields | A table or list | Dagu reads every row, up to `max_rows`. It finds each column by its header, so a column can move. |

Dagu can remember a simple value only when exactly one element of the window shows it, and the model read it from that element and not from the picture. Other objects and arrays always need the model.

With `ai: on_miss`, the model reads all values again when one of them cannot be read this way. With `ai: never`, the `extract` then fails. A schema with a field that always needs the model fails validation under `never`.

### `outline`

`outline` publishes the elements of the window as text, without the model. Use it to find the names of buttons and fields before you write instructions and [selectors](#selectors):

```yaml
steps:
  - id: look
    action: computer.run
    with:
      do:
        - launch: {command: open, args: [-a, TextEdit]}
        - outline: window

  - id: show
    depends: look
    env:
      - OUTLINE: ${steps.look.outputs.window}
    run: printf '%s\n' "$OUTLINE"
```

The first line of the text is the window. Each element has a line of its own, indented under the element that contains it:

```text
window "Invoice entry" app="ERP"
  text_field label="Customer" id="customer"
  group "Payment" id="paymentGroup"
    combo_box "Method" value="Card" id="methodBox"
    button "Save" id="saveButton" disabled
```

- A line has the role and the name. It adds `label`, `value`, and `id` when they differ from the name, and `disabled` when the element takes no input.
- Elements without any text are left out, unless a person can click or fill them.
- The text lists up to 400 elements, and says when there are more.
- Secrets are masked as in the [step log](/step-types/computer#secrets-and-variables).
- Once the step works in an application, `outline` reads only the windows of that application, also behind other windows. It fails when it can reach only a window of another application.
- The name of the output starts with a letter and contains only letters, digits, and `_`.
- An `outline` needs the same systems as an [exact check](#conditions).

### `ask`

| Field | Description |
|-------|-------------|
| `prompt` | The question. |
| `as` | The name of the answer. Later operations use it as `%name%`. |
| `timeout` | How long the question can be answered. The default is `1h`. |

The step waits with the status **Waiting**, and other computer steps can use the desktop. After the answer, it continues with the next operation on the same host, and values from earlier `extract` operations are still there.

- The model sees only the placeholder of the answer. It can type the answer, but cannot read it.
- An answer after the `timeout` is refused, and the step keeps waiting. On a worker, when the run is waiting, the late answer fails the step.
- **Start clean session** in the UI runs the step again from the first operation.

## Conditions

`expect` and `when` take a condition. It is a statement, or an object with exactly one of these checks:

| Check | Holds when | Uses the model |
|-------|------------|----------------|
| `statement` | The model says that the statement is true for a screenshot. A string in place of the object is a statement. | Yes |
| `text` | The name or value of a visible element contains the text. | No |
| `element` | Exactly one visible element matches the [selector](#selectors). | No |
| `window` | The title of the window contains the text. `*` stands for any characters. | No |
| `value` | The value is equal to `equals`, or differs from `not_equals`. See [Checks on Values](#checks-on-values). | No |

`within` sets how long Dagu repeats a check that is false. Without it:

| Check | In `expect` | In `when` |
|-------|-------------|-----------|
| `statement` | Checked once | Checked once |
| `text`, `element`, `window` | Repeated until the `timeout` of the operation | Repeated for 2 seconds |
| `value` | Checked once. It takes no `within`. | Checked once. It takes no `within`. |

With `within`, the model judges a statement again every few seconds.

`text`, `element`, and `window` are the [exact checks](/step-types/computer#exact-checks):

- They read the window of the application that the selector names or that the step works in. Before the step works in an application, they read the window in front.
- They replace `%name%` placeholders with the values of `with.variables` and of earlier `ask` answers, except in `id` and `app` of a selector. The step fails when such a value is empty.
- They are false for a window without elements. Use a statement for such a window.
- When a check fails while a dialog is in front, the error names the dialog and its text.
- They need macOS, 64-bit Windows, or Linux with the [accessibility service](/step-types/computer#linux).

### Checks on Values

A check with `value` compares data that the step already has, such as a parameter or an output of an earlier step. Use it for a part of the task that only some runs need. This is more reliable than an instruction such as "if there is a second contact":

```yaml
with:
  variables:
    contact: ${params.SECOND_CONTACT}
    same: ${params.SAME_ADDRESS}
  do:
    - act: Enter the first contact
    - act: Enter %contact% as the second contact
      when: {value: "%contact%", not_equals: ""}
    - act:
        instruction: Tick Same as billing address
        recorded:
          macos:
            - check: {role: checkbox, name: Same as billing address}
      when: {value: "%same%", equals: "yes"}
    - act:
        instruction: Untick Same as billing address
        recorded:
          macos:
            - uncheck: {role: checkbox, name: Same as billing address}
      when: {value: "%same%", equals: "no"}
```

An empty value is allowed, so `not_equals: ""` asks whether there is a value. `*` has no special meaning here. Pinned steps have no condition of their own, so each optional part needs its own `act`, as in the example.

## Selectors

A selector describes one element. It needs a `role` and at least one of `name`, `id`, or `near`:

| Key | Selects |
|-----|---------|
| `role` | The kind of element: `button`, `text_field`, `text`, `checkbox`, `radio`, `combo_box`, `list_item`, `menu_item`, `tab`, `link`, `cell`, `list`, `group`, `window`, or `other`. |
| `name` | The whole name of the element. `*` stands for any characters. |
| `id` | The identifier that the application gives the element. If you also set `name`, it only chooses between elements with the same `id`. |
| `near` | The element that belongs to a label: `{label: Phone, side: right}`. This is the one that the application connects to the label, or else the nearest one on this side of it. `side` is `right`, `below`, `left`, or `above`. |
| `in` | Only elements inside a container, such as a group. The container is a selector too, and must match exactly one element. |
| `enabled` | With `true`, only elements that take input. With `false`, only elements that do not, such as a grayed-out button. |
| `nth` | One of several matches, counted from `0`, in rows from the top left. |
| `app` | Only elements of this application. Write the name of its program without the extension, or on Linux the class of the window. Upper and lower case make no difference. |
| `window` | Only elements of a window with this text in its title. `*` stands for any characters. |

When several elements match, Dagu does not choose one. The check is false, or the replay has a [miss](#recordings). Add `in`, `near`, `window`, or `nth` to the selector.

Dagu treats full-width and half-width characters as equal, and ignores extra spaces. This applies to names, labels, titles, `text` checks, and `value` checks. It also ignores a colon at the end of a label.

## Variables

A `%name%` in an `act`, an exact check, or a value check must be a key of `with.variables` or the `as` of an earlier `ask`. Any other name fails validation. In other texts, `%name%` stays as it is.

[Secrets and Variables](/step-types/computer#secrets-and-variables) in the guide explains how to pass a secret, and what is masked.

### Visible Variables

The model does not know the values of variables. Sometimes it must know one, for example to find an item in a list. Name such variables in `with.visible`. Never name one whose value is secret, because the value goes to the model:

```yaml
secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

params:
  CATEGORY: Office supplies

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: categorize
    action: computer.run
    with:
      variables:
        category: ${params.CATEGORY}
      visible: [category]
      do:
        - act: Choose %category% as the expense category
```

The recording keeps `%category%` instead of the value, so a later run with another category chooses that one.

Each name must be a key of `with.variables`. The step fails before it uses the desktop when a visible value contains a declared secret of any length. Dagu cannot detect a password that is not declared as a secret.

## Recordings

A *replay* repeats the recorded actions of an `act`. [When the Model Is Asked](/step-types/computer#replay-cache) explains when it happens.

**Miss.** A replay has a *miss* when it does not find its element or its screen, or when an action is not allowed. With `ai: on_miss`, the model then takes over. With `ai: never`, the `act` fails, and the error names the reason.

**Placeholders.** Dagu records typed text with its placeholders, not with the values. It does the same for an element whose name is the value of a variable, so one recording works for every value.

**Deleted recordings.** When an operation fails after a replay, Dagu deletes the recordings that the step replayed, and the next run asks the model. It keeps them when the failure says nothing about the recording: a failed model request, screenshot, `launch`, or `ask`, a person who uses the desktop, a canceled run, or a miss under `ai: never`. [`dagu computer cache clear`](/getting-started/cli#computer-cache-clear) and [`dagu rm --history`](/getting-started/cli#rm) without `--older-than` delete all recordings of a DAG on the host.

**Limits.** A replay follows the current `max_actions` and `on_confirmation` of the step. A recorded action that they do not allow is a miss.

**Unused variables.** Sometimes a recording does nothing with a variable that the instruction names, for example because the field already showed the right value. Such a recording is valid only for that value. With another value, the model does the task again, or the `act` fails under `ai: never`. To avoid this, name only variables that the task types or chooses.

### Replay by Element

When the application has elements, Dagu records which button or field each action used. A replay finds that element again, wherever it is now. The window can move, be on another display, or show other data.

- The replay waits up to `find_within` for each element. If an element does not appear, the replay has a miss.
- If a dialog of the application blocks the window, the replay has a miss, unless a [handler](#handlers) closes the dialog. The log names the dialog and its text.

### Replay by Position

When an action did not use an element, Dagu records its position in the window instead. A replay compares the window with the recorded picture, and then clicks at the same position in the window.

- The window can move, and other parts of the screen can change.
- The window must have the same size. Another size is a miss. [Maximizing](#window-size) it in every run takes care of this.
- If the system does not name the window, Dagu compares the whole display, which must have the recorded size.

### Direct Input

By default, a replay moves the pointer and presses keys, as a person does. With `input: direct`, the element acts by itself: a button is pressed, a checkbox changes, a list item is selected, a combo box opens, and a field gets its text at once.

Direct input needs no pointer. Some applications react only to the pointer or to single keys, and do not notice it. Test it before you use it.

- An element that does not support an action gets the pointer and the keys as usual.
- A field gets its text at once only if it showed exactly the typed text in the recorded run.
- On Linux, direct input only fills the text fields of GTK applications.
- A replay always uses direct input for a press that the model made through the element itself, as it can in [`generic` mode](#model).

## Pinned Steps

[Pinned steps](/step-types/computer#pinned-steps) are recorded actions in the workflow. `recorded` of an `act` lists them for each system, `windows`, `macos`, or `linux`. Each item is one of these:

| Step | Value | Effect |
|------|-------|--------|
| `click`, `double_click`, `right_click` | A selector | Clicks the center of the element. |
| `check`, `uncheck` | A selector with `role: checkbox` | Clicks the checkbox if it is not in this state yet, and waits until it is. |
| `type` | `{into, text}` | Types a text into the field that the selector `into` names. |
| `key` | Keys, such as `ctrl+s` | Presses the keys. With `focus: <selector>` in the same item, the element gets the focus first. |
| `choose` | `{from, option}` | Sets a combo box or a pop-up menu to the option with this text. |
| `scroll` | `{on, dy}` | Scrolls over an element by `dy` steps of the mouse wheel. A positive number scrolls down. |
| `wait` | A duration | Pauses. |

Each step waits up to `find_within` for its element. If all steps run, the `act` is done without the model, and its status is `cache-hit`. If one fails, the replay has a [miss](#recordings). With `ai: every_run`, pinned steps do not run.

**Checkboxes.** A click of the model on a checkbox is recorded as `check` or `uncheck`. A replay therefore does not change a checkbox that already has the right state. In Chrome and Electron applications on macOS, toggle buttons have the role `checkbox` too.

**Options.** `choose` does nothing when the control already shows the option. It also works when the list opens outside the window, as in Chrome and Electron applications. It never presses Return.

```yaml
- choose: {from: {role: combo_box, id: category}, option: "%category%"}
```

**Recordings as pinned steps.** `dagu computer cache show` prints a comment when a recording does nothing with a variable that its instruction names. As pinned steps, such a recording leaves the field as it is, so add the missing step.

### Pinned Fields

`fields` of an `extract` works in the same way. Each output gets a selector. A table gets `container`, the selector of the table, and `columns`, which gives the header of the column for each property:

```yaml
- extract:
    instruction: The phone number and the orders of the customer
    schema:
      type: object
      properties:
        phone: {type: string}
        orders:
          type: array
          items:
            type: object
            properties:
              number: {type: string}
              total: {type: number}
    fields:
      macos:
        phone: {role: text_field, near: {label: Phone, side: right}}
        orders:
          container: {role: list, name: Orders}
          columns: {number: Order No., total: Amount}
```

Dagu reads a pinned field without the model. For a field without a pin, it uses what the host remembers from earlier runs.

## Handlers

Some screens appear only in some runs, such as a question about unsaved data or a notice after an update. A handler in `with.handle` recognizes such a screen and closes it, so the operations do not have to mention it:

```yaml
with:
  handle:
    - name: Discard confirmation
      when: {text: Discard the entered data?}
      recorded:
        macos:
          - click: {role: button, name: Discard}
        windows:
          - click: {role: button, name: Discard}
  do:
    - act: Press Reset
    - expect: {element: {role: text_field, name: Customer}, within: 10s}
```

| Field | Description |
|-------|-------------|
| `name` | The name in the log and in errors. Without it, Dagu uses the check. |
| `when` | A `text`, `element`, or `window` [check](#conditions), without `within`. |
| `recorded` | [Pinned steps](#pinned-steps) for each system. A host without steps for its system ignores the handler. |

Dagu looks for these screens before each replayed action, before the model looks at the screen or acts, and while the step waits for an element, a check, or a screen. It runs the first handler whose check holds, and then continues.

- Write a check that matches only this screen, such as its message. A text that the next screen also shows starts the handler again.
- If a step needs the same handler more than 20 times, the step fails.
- While a handler runs, Dagu looks for no other handler.
- Placeholders in a handler can use only `with.variables`.

## Refused Buttons

`with.refuse` lists words. The step does not press an element with one of these words in its name. Use it for a run that must not save or send, such as a test:

```yaml
with:
  refuse: [Save, Submit, 保存]
  do:
    - act: Fill in the order form without saving it
```

- The rule covers clicks on the element or on anything inside it, such as its label. It also covers drags that start on it, and options in a list.
- The step does not press Return while a button with such a name is in the window, because Return can press the default button. This includes a line break in typed text.
- A word in Latin letters matches only whole words. `Save` does not match `Unsaved`. Other words match any part of a name. Upper and lower case, and full-width and half-width characters, make no difference.
- The model learns why the action failed, and can try another way. In a replay, the action is a [miss](#recordings).

[Safety](/step-types/computer#safety) in the guide explains what `refuse` does not prevent.

## Windows of Other Applications

A step works in the applications that it launched, in the one that the previous computer step of the run used, and in those where an exact check holds or a replay finds an element.

From then on, the step does not operate windows that other applications had open when it started. This includes their menus, their icons in the menu bar, and the Dock or taskbar. An action on such a window fails, and the model can try another way. In a replay, the action is a [miss](#recordings). If such a window comes to the front while nobody uses the desktop, the step brings its own application back.

The step can use windows that open while it runs, such as a save dialog or a page that a link opens. To work in an application that is already open, name it in `launch`, which brings it to the front.

A step never operates the application that started Dagu, such as a terminal. Dagu cannot find this application when a service manager starts Dagu. To protect it, or other windows, set these environment variables for the Dagu process:

| Variable | Protects |
|----------|----------|
| `DAGU_DESKTOP_PROTECTED_APPS` | Applications, as a list of executable names with commas between them. |
| `DAGU_DESKTOP_PROTECTED_TITLES` | Windows with one of these texts in the title, such as a page in a browser, as a list with commas between them. `*` stands for any characters. |

## Window Size

A step maximizes each window that it works in, also one that opens during an `act`. The window then has the same size in every run, and the model can read it better. The step log names each maximized window.

- On macOS, the window fills the main display between the menu bar and the Dock. It does not enter full screen.
- A window on another display moves to the main display.
- Dialogs, panels, and windows of a fixed size keep their size.
- The step maximizes each window once. If a person changes the size later, it stays.
- The step does not maximize a window that a person left in front.
- An `act` that [works in the background](#working-in-the-background) does not change the size.

`maximize: false` turns this off for the step or for one `act` or `extract`.

## Shared Desktop

### Waiting for a Person

The guide describes [how a step waits for a person](/step-types/computer#when-a-person-uses-the-desktop). This section has the exact rules.

Before a step launches an application, changes a window, or uses the mouse or keyboard, it waits until nobody has used them for `idle`. Its own actions do not count, nor do those of the computer step before it. The timeline shows the wait as a `waiting` event with the name `person`.

If a person uses the desktop while the model chooses its next actions, the step waits again. It then compares the window with the screenshot that the model saw:

- If the window looks the same, the actions run. For typing and keys, the window must also still have the keyboard focus.
- Otherwise, the actions do not run and do not count toward `max_actions`. The step brings its application back, and the model gets a new screenshot. This also happens with `idle: 0s`.

A replay also waits when a person uses the desktop between two actions. It then brings its application back and looks for the element again, with the full `find_within`.

### Working in the Background

Some operations need neither the mouse nor the keyboard. They run while a person works in another application: exact checks, value checks, `outline`, `wait`, and an `extract` that reads remembered elements. Exact checks, `outline`, and such an `extract` do take the desktop when the step works in no application yet, or when the window of its application is closed or minimized.

An `act` also starts in the background when the step works in an application that has an open window with elements. The model sees only the windows of this application:

- **In [`generic` mode](#model),** it can press buttons and fill fields that act by themselves. On Linux, only the text fields of GTK applications do.
- **On macOS,** it can also use its window in every mode: click or double-click with the left button, type, and press keys without the Command key. The pointer does not move.

For any other action, such as a right click, a scroll, or a drag, the step waits for the person, brings its window to the front, and keeps the desktop until the `act` ends.

### Asking for the Desktop

With `screen: ask`, the first operation that needs the desktop puts the step in **Waiting**. Its **Agent** tab shows the question **Use your screen**:

```yaml
with:
  screen: ask
  do:
    - launch: {command: open, args: [-a, TextEdit]}
    - act: Create a new document and type "Hello from Dagu"
```

- **Allow:** the step continues with this operation, and does not ask again in this attempt. An `act` that already did a part in the background does not repeat it.
- **Refuse:** the step fails.

The step waits up to 24 hours for the answer. Meanwhile, it takes no screenshot, and other steps can use the desktop. After the permission, the step still waits for `idle`.

In one case, the step takes the desktop without the question: an operation other than an `act` by the model has already used an element, and then needs the desktop. It cannot begin again, so it only waits for `idle`.

### Several Computer Steps

Only one step at a time controls the desktop of a user, also when several Dagu processes run on the host. A step gives the desktop back after each operation, so steps in different applications can alternate. Steps in the same application run one after the other. On Linux, each X display is a desktop of its own.

A step that waits for another one shows a `waiting` event with the name `desktop` or `app`.

## Screenshots

Dagu saves screenshots as PNG files in the [artifacts](/writing-workflows/artifacts) under `computer/<step id>/`, with at most 1920 pixels on the longer side. [Safety](/step-types/computer#safety) in the guide explains which windows they show. A DAG with a computer step stores artifacts by default.

| `screenshots` | Saved |
|---------------|-------|
| `on_failure` | When the step fails |
| `final` | When the step fails, and at the end of a successful step |
| `each` | After every operation except `outline`, `ask`, and skipped ones, when the step fails, and at the end |
| `never` | Only by a `screenshot` operation |

A failing step saves no screenshot while another step uses the desktop, or before a person allows it with `screen: ask`.

With `artifacts.enabled: false`, a `screenshot` operation fails.

## Model

`llm` has the same settings as for other steps that call a model. See [LLM Providers](/step-types/llm/providers).

`mode` sets how an `act` uses the model:

| `mode` | Behavior |
|--------|----------|
| `auto` | Uses the computer-use tool of `anthropic`, `openai`, and `gemini` for models that support it. Uses function tools for other models. |
| `native` | Uses only the computer-use tool. A provider without one fails validation, and a model without one fails the step. |
| `generic` | Uses only function tools. They work with every model that accepts images and calls tools, also through OpenRouter or a local server. |

These models have a computer-use tool: Claude Opus 4.8, the Claude 5 models, and later ones; GPT-5.4 and later, except nano models; Gemini 3.5 and later. Dagu assumes that a model ID that it does not know has one. Set `mode: generic` if that is wrong, such as for a deployment with its own name.

A computer step cannot use a [model connection](/features/connections/models).

**Several models.** An `extract` and a statement try the models of the list in order. An `act` changes to the next model only when a model fails before any action ran, because another model cannot continue a half-finished task.

**Invalid answers.** When the answer to an `extract` or a statement is not valid, Dagu asks the same model once more, and then the next model. The step log shows the rejected answer after `warning: <provider>/<model> answer rejected`. The tokens of all requests count.

## Host Details

**Locked screen.** On macOS and Windows, a step that starts while the screen is locked, nobody is signed in, or another user has the display, waits until the desktop is available. The `timeout` of the step limits this wait, or 24 hours without one. The timeline shows it as a `waiting` event with the name `screen`. If the screen locks or another user takes the display while a step runs, the step fails. The step keeps the display and the machine awake while it uses the desktop.

**Prompts on Windows.** A secure prompt that covers the whole screen, such as one from User Account Control, fails the step.

**Input methods on macOS.** A step types through an ASCII-capable input source, such as ABC. If another one is active, such as Japanese Hiragana, the step changes it to type, and changes it back. Keep one ASCII-capable source enabled in **System Settings > Keyboard > Input Sources**. Otherwise, typing fails.

**Chrome and Electron on macOS.** These applications create their elements only when a step asks for them the first time.

## Errors {#troubleshooting}

### Host

| Error | Cause | Fix |
|-------|-------|-----|
| `desktop automation is supported on macOS, Windows, and Linux only` | The step ran on another system. | Send the DAG to a worker on one of these systems with `worker_selector`. |
| `Screen Recording permission is missing` or `Accessibility permission is missing` | macOS does not allow this for the process that runs Dagu. | Allow it in **System Settings > Privacy & Security**, then restart Dagu. |
| `the screen is locked; unlock it and keep it unlocked while computer steps run` | The Mac was locked before or during the step. | Unlock it, and turn off the automatic screen lock. |
| `another user's session has the display; switch back to this user` | Another user of the Mac is active. | Switch back to the user that runs Dagu. |
| `the process runs in session 0, which has no desktop` | Dagu runs as a Windows service. | [Run it in the session of the user](/step-types/computer#windows). |
| `the input desktop is not accessible; the screen may be locked` | The Windows screen is locked, or a secure prompt is open. | Unlock the screen, and turn off the screen lock. |
| `the remote desktop session is disconnected, ...` | The Remote Desktop session has no open window. | Connect again, and keep the window open. |
| `... runs elevated, so Windows drops input sent to it` | The application runs as administrator, and Dagu does not. | Run both with the same rights. |
| `SendInput delivered ... events; the desktop is locked or a secure prompt is shown` | Windows did not accept the input. | Unlock the screen, or close the prompt. |
| `DISPLAY is not set; ...` | Dagu on Linux does not run in an X11 session. | Start Dagu in the session or on a [virtual display](/step-types/computer#linux). |
| `the display belongs to a Wayland session, ...` | The Linux desktop uses Wayland. | Sign in to an X11 session, or use a virtual display. |
| `no window manager runs on the display, ...` | The Linux display has no window manager. | Start one, such as `openbox`. |
| `exact checks need macOS, 64-bit Windows, or Linux: ...` | The host cannot read elements. | Send the DAG to another worker, or use a statement. |

### Configuration

| Error | Cause | Fix |
|-------|-------|-----|
| `computer actions need a model` | The step has no `llm`. | Add an `llm` to the DAG or to `with`. |
| `provider "..." has no native computer use; set mode to "generic"` | `mode: native` is set for a provider without a computer-use tool. | Use `auto` or `generic`. |
| `the model does not support the provider's native computer use` | `mode: native` is set for a model without the tool. | Use a newer model, or `auto`. |
| `contains the value of secret ...` | A text for the model contains a secret. | Put the secret in `with.variables`, and write `%name%`. |
| `act references %name%, which is not in with.variables or an earlier ask` | The variable is missing or misspelled. | Add it to `with.variables`, or correct the name. |
| `the instruction uses %name%, but the ask that sets it did not run` or `the check uses %name%, but ...` | The `ask` was skipped, or the value of a check is empty. | Give the operation the same `when` as the `ask`, or a [value check](#checks-on-values) that skips it when the value is empty. |
| `output "<name>" is already published by do[<n>]` | Two operations publish the same output. | Rename one of them. |

### Tasks and Checks

| Error | Cause | Fix |
|-------|-------|-----|
| `the model could not complete the task: ...` | The model reported that the task is not possible. | Look at the screenshot of the failure. Correct the instruction, or the operation before it. |
| `the model stopped without reporting the task done` | The model answered without actions. | Write a more specific instruction, or use another model. |
| `the model kept acting for N rounds without changing the screen` | The model repeated actions without effect. | Look at the screenshot of the failure. Write a more specific instruction, or split the task. |
| `the task needed more than max_actions (...) actions` or `the model kept sending batches larger than the actions left` | The task is too large, or the model makes no progress. | Split the task, or increase `max_actions`. |
| `act did not finish within ...` | The `timeout` of the operation passed. | Increase it, or split the task. |
| `the model provider asks a person to confirm the next actions (...)` | A safety check of the provider stopped the task. | Put an `ask` before the task, and set `on_confirmation: allow`. |
| `expectation not met: ...` | The condition of an `expect` is false. | Look at the screenshot of the failure. Correct the operation before it, or add `within`. |
| `... is not there; N elements match` | The selector matches several elements. | Add `in`, `near`, `window`, or `nth`. |
| `... is not there` | No element matches the selector. | Compare the role and name with `dagu computer elements`, or increase `within`. |
| `... is in front, not ...` or `no window of ... shows ...` | A `window` check found another title. | Correct the title, or the operation before it. |
| `... exposes no elements` | The application draws its own controls, or runs as administrator on Windows. | Use a statement. |

### Replays and Pinned Steps

| Error | Cause | Fix |
|-------|-------|-----|
| `the act cannot run without AI: ...` or `the extract cannot run without AI: ...` | With `ai: never`, the host has no usable recording, or the screen differs. The error says which. | Run the step once with `on_miss`, or add [pinned steps](#pinned-steps). |
| `its recording does nothing with %name%, so it fits only the value %name% had when it was recorded` | The recording has an [unused variable](#recordings), and this run has another value. | Name only variables that the task uses, or run the step with `on_miss`. |
| `... was not found within ...` | An element did not appear within `find_within`. | Increase `find_within`, or run the step once with `on_miss`. |
| `the dialog "..." is in front, showing "..."` | A dialog blocks the window of the element. | Add a [handler](#handlers), or correct the operation before it. |
| `handle "...": the screen was still there after 20 times` | The handler does not close its screen, or its check also matches the next screen. | Write a check that matches only this screen, and compare the selectors with `dagu computer elements`. |
| `... shows "...", not "...", after every way to choose it` | `choose` could not set the option. | Compare the text of the option, and the role and name of the control, with `dagu computer elements`. |
| `... does not say whether it is checked` | `check` or `uncheck` names an element without a checked state. | Use `click`, and put an exact `expect` after it. |
| `... it is not checked after the click` or `... unchecked after the click` | The click did not change the checkbox, or the application changed it back. | Check that the selector names the checkbox and not its label. |

### Windows and People

| Error | Cause | Fix |
|-------|-------|-----|
| `a person kept using the desktop for 1h 0m, so the step gave up waiting` | Someone used the mouse or keyboard for an hour. | Run the step when the desktop is free, or set `idle: 0s` on a machine that nobody else uses. |
| `that is a window of ..., which was open before this step and is not an app it works in` | The action would reach a [window of another application](#windows-of-other-applications). | Name the right application in `launch`, or correct the instruction. |
| `a window of ... is in front, not of ..., the app this step works in, and an outline reads only that app's windows` | Another application is in front of an `outline`. | Bring the application of the step to the front first. |
| `... belongs to the application that runs this step, which it never operates` or `... is a page of the application that runs this step, which it never operates` | The window belongs to the application that runs Dagu, or is protected by an [environment variable](#windows-of-other-applications). | Bring the right application to the front with `launch`. |
| `... is not pressed in this step, which refuses ...` or `Return is not pressed: it may press the default button ...` | The button has a word of [`with.refuse`](#refused-buttons) in its name. | Write the instruction so that the task does not need the button, or remove the word. |
| `The application did not confirm the action on ..., which may have taken effect, so the step is not retried` | The application did not answer in time. | Check in the application whether the action worked, then [retry the run](/step-types/computer#failed-steps-that-are-not-retried). |
