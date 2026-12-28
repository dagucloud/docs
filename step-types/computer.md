---
description: Automate desktop applications on macOS, Windows, and Linux with computer.run and computer.extract. A model reads the screen, clicks, and types to complete a task written in plain words, and later runs repeat it without the model.
---

# Computer

The actions `computer.run` and `computer.extract` operate desktop applications on the machine that runs the step, the host. You describe each task in plain words. A model looks at screenshots of the application, then clicks and types until the task is done. Dagu records these actions, and later runs repeat them without the model.

Use a computer step for an application that has no API and no command line, such as an ERP client or an old Windows program. For other work, use another step:

- **A website:** [`browser.run`](/step-types/browser) reads the page itself instead of screenshots.
- **A command-line program:** a [`run:`](/step-types/shell) step runs it directly.

This page explains how to write a step. The [Computer Step Reference](/step-types/computer-reference) lists every option, rule, and error.

## Set Up the Host {#setting-up-a-desktop-host}

Dagu must run on the machine with the desktop, in the session of a signed-in user, and the screen must stay unlocked. A step works on the main display.

### macOS

- In **System Settings > Privacy & Security**, allow **Screen Recording** and **Accessibility** for the application that starts Dagu, such as Terminal. When `dagu` runs on its own, allow them for the `dagu` binary.
- Allow them again after you replace an unsigned `dagu` binary.
- Turn off the automatic screen lock.

### Windows

- Start Dagu in the session of the user, for example from the Startup folder, or from Task Scheduler with **Run only when user is logged on**. A Windows service runs in session 0, which has no desktop.
- Sign the user in automatically, and turn off the screen lock.
- Over Remote Desktop, keep the window of the session open, or use the console session instead. Windows stops drawing the screen when the window is minimized or disconnected.
- To operate a program that runs as administrator, run Dagu as administrator too.

### Linux

- Run Dagu in an X11 session with a window manager. A Wayland session does not work.
- On a machine without a screen, use a virtual display. The image `ghcr.io/dagucloud/dagu:desktop` runs a worker on one. Build an image from it that adds your application, and start one container for each desktop. This [Compose file](https://github.com/dagucloud/dagu/blob/main/deploy/docker/desktop/compose.yaml) starts a server with such workers, and the **Screens** page in the UI shows their displays live.
- Turn off the screen lock. Dagu does not notice a locked screen on Linux.
- Install the package `at-spi2-core`, and run Dagu and the applications in one D-Bus session. The image has both. Without them, Dagu cannot read the buttons and fields of a window: [exact checks](#exact-checks) and [pinned steps](#pinned-steps) do not work, and the list of [buttons that a step must not press](/step-types/computer-reference#refused-buttons) has no effect.

### Check the Host

Run `dagu computer check` as the same user and in the same session as Dagu:

```text
$ dagu computer check
System:  darwin
Display: 3024x1964 pixels
Ready:   computer steps can operate this desktop
```

If something is missing, the command prints a `Problem:` line for it and exits with an error. On macOS, it also opens the prompts for missing permissions. See the [CLI reference](/getting-started/cli#computer-check).

## Write a First Step {#basic-usage}

::: warning
The model works with all the rights of the signed-in user. It can press any button, and text on the screen can mislead it. Screenshots go to the provider of the model without masking, and show the whole main display until the step works in an application. Use a separate account or a virtual machine that has only what the workflows need, and read [Safety](#safety) before the first run.
:::

This workflow writes a line in TextEdit on macOS:

```yaml
secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: note
    action: computer.run
    with:
      do:
        - launch: {command: open, args: [-a, TextEdit]}
        - act: Create a new document and type "Hello from Dagu"
        - expect: The document shows Hello from Dagu
```

- `llm` names the model, which must accept images and call tools. The step gets the API key through `secrets`, here from the environment variable `ANTHROPIC_API_KEY`. The variable must be set where the workflow runs: for the Dagu server when you start it in the UI, for the worker when it runs on one, or in your terminal when you run `dagu start`.
- `launch` starts the application. On Windows, give it the path of the program: `launch: C:\Program Files\ERP\client.exe`.
- `act` gives the model a task.
- `expect` fails the step when its statement is false. The model decides this from a screenshot.

Run the workflow twice. In the first run, the model does the `act`. In the second run, Dagu repeats the recorded actions, unless the screen looks different.

### Follow a Run in the UI {#web-ui}

In the UI, open the step and select the **Agent** tab. It shows each operation with its status, duration, token use, and screenshots, and says how the operation ran:

| Label | Meaning |
|-------|---------|
| `model` | The model chose the actions, read the values, or judged the statement. |
| `element` | Dagu used the buttons and fields of the window, without the model. |
| `screen` | Dagu repeated recorded actions at positions in the window, without the model. |
| `exact` | Dagu decided a check or read an outline, without the model. |

When a step fails, Dagu saves a screenshot in the [artifacts](/writing-workflows/artifacts) of the run. The option [`screenshots`](/step-types/computer-reference#screenshots) changes this.

## Combine Operations {#operations}

`with.do` lists the operations of a step. They run in order on one desktop, and each item sets one operation:

| Operation | Effect |
|-----------|--------|
| [`launch`](/step-types/computer-reference#launch) | Starts an application. It keeps running after the step ends. |
| [`act`](#acts) | Gives the model a task. |
| [`extract`](#outputs) | Reads values from the screen into step outputs. |
| [`expect`](#conditions) | Fails the step unless a condition holds. |
| [`ask`](#human-input) | Waits for the answer of a person. |
| `wait` | Pauses for a duration, such as `2s`. |
| `screenshot` | Saves the screen as an artifact under a name. |
| [`outline`](/step-types/computer-reference#outline) | Publishes the buttons, fields, and labels of the window as text. |

Every operation can also have a `timeout`, which is `5m` by default, and a [`when`](#conditions) condition.

This step starts an ERP client, posts an invoice, and reads the document number. `worker_selector` sends the run to a [desktop worker](#distributed-mode):

```yaml
secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY
  - name: ERP_PASSWORD
    provider: env
    key: ERP_PASSWORD

params:
  INVOICE_ID: INV-0001

llm:
  provider: anthropic
  model: claude-opus-5

worker_selector:
  desktop: finance

steps:
  - id: post
    action: computer.run
    with:
      variables:
        password: ${ERP_PASSWORD}
        invoice: ${params.INVOICE_ID}
      do:
        - launch: C:\Program Files\ERP\client.exe
        - act: Log in as clerk with password %password%
        - act: Open the invoice entry form and post invoice %invoice%
        - expect: {statement: A document number is shown, within: 30s}
        - extract:
            instruction: The document number in the status bar
            schema:
              type: object
              properties:
                document_number: { type: string }

  - id: record
    depends: post
    run: echo "${steps.post.outputs.document_number}"
```

`%password%` and `%invoice%` are placeholders for the values in `with.variables`. The model sees only the placeholder, and Dagu types the value. See [Secrets and Variables](#secrets-and-variables).

### Tasks for the Model {#acts}

An `act` is a whole task, such as a login, and not a single click. The model works on it until it reports that the task is done.

The `act` fails when the model reports that it cannot do the task, when the task needs more than 50 actions, or when its `timeout` passes. `max_actions` changes the number of actions. The reference lists [every reason](/step-types/computer-reference#act).

### Values from the Screen {#outputs}

An `extract` needs an instruction and a JSON Schema with `type: object`. Each property at the top level of the schema becomes an output of the step, `${steps.<id>.outputs.<name>}`.

For a step that only reads values, use `computer.extract`:

```yaml
secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: balance
    action: computer.extract
    with:
      instruction: The account balance shown in the banking application
      schema:
        type: object
        properties:
          balance: { type: number }
          currency: { type: string }

  - id: report
    depends: balance
    env:
      - BALANCE: ${steps.balance.outputs.balance}
      - CURRENCY: ${steps.balance.outputs.currency}
    run: echo "$BALANCE $CURRENCY"
```

An `extract` can also read a [table](/step-types/computer-reference#extract).

### Conditions

`expect` fails the step when its condition is false. `when` skips its operation when the condition is false. There are three kinds of conditions:

| Condition | Example | Decided by |
|-----------|---------|------------|
| Statement | `expect: The invoice list shows INV-0001` | The model, from a screenshot. Each check is a model request, and the result can differ between runs. |
| [Exact check](#exact-checks) | `expect: {text: Posted}` | Dagu, from the text and elements of the window. |
| [Value check](/step-types/computer-reference#checks-on-values) | `when: {value: "%contact%", not_equals: ""}` | Dagu, from data that the step has, such as a parameter. |

With `within`, Dagu repeats the check until it holds or the time passes:

```yaml
- expect: {statement: A document number is shown, within: 30s}
- act: Close the reminder dialog
  when: A reminder dialog is open
```

### Exact Checks

Most applications describe their buttons, fields, and labels to the accessibility service of the operating system. Dagu calls these elements. An exact check looks for an element or a text without a screenshot and without the model, so it gives the same answer for the same window:

```yaml
- expect: {text: Posted, within: 30s}
- expect: {element: {role: button, name: Print, enabled: true}, within: 10s}
- act: Close the warning
  when: {window: "Warning*"}
```

- `text` looks for a text in the window.
- `element` looks for exactly one element that matches a [selector](/step-types/computer-reference#selectors).
- `window` checks the title of the window.

To find the role and name of an element, run [`dagu computer elements`](/getting-started/cli#computer-elements) on the host while the application is in front. An application that draws its own controls has no elements. Use a statement for it.

### Questions to a Person {#human-input}

`ask` pauses the step until someone answers in the UI:

```yaml
do:
  - act: Log in as clerk with password %password%
  - ask:
      prompt: Enter the 6-digit code sent to the clerk's phone
      as: otp
      timeout: 15m
    when: {statement: A verification code prompt is shown, within: 10s}
  - act: Type %otp% into the verification code field and continue
    when: A verification code prompt is shown
```

The step gets the status **Waiting**, and its **Agent** tab shows the question. The desktop stays as it is. After the answer, the step continues with the next operation, and the answer is available as `%otp%`.

A person can also reject the question, which fails the step. An `ask` before a task therefore works as an approval. The answer must come within `1h`, or within the `timeout` of the `ask`. The reference explains what a [later answer](/step-types/computer-reference#ask) does.

### Test One Step Alone {#trying-one-step}

While you work on the instructions, run only the computer step:

```bash
dagu start --only post workflow.yaml
```

The other steps are skipped. Recordings work as in a full run. See [Run One Step with Earlier Outputs](/writing-workflows/outputs#running-one-step).

## When the Model Is Asked {#replay-cache}

When the whole step succeeds, Dagu keeps a recording of each `act` on the host. The next run on this host repeats it, which is called a replay:

```mermaid
flowchart TD
  A[Start of an act] --> R{Is there a recording<br>of this act?}
  R -->|No| M[The model does the task]
  R -->|Yes| S{Does the screen<br>match it?}
  S -->|Yes| P[Dagu repeats the actions<br>without the model]
  S -->|No| H[The model continues<br>from this point]
```

- **Dagu repeats the actions:** nothing is sent to the model. The UI shows the status `cache-hit`.
- **The model continues from a point:** it knows which actions already ran. When the step succeeds, Dagu updates the recording. The UI shows the status `healed`.

A recording belongs to one instruction at one position in `do`. If you change either, the model does the task again.

An `extract` works in the same way when Dagu can tie each value to an element of the window. Later runs then read these elements again without the model. Otherwise, the model reads the values in every run. See [`extract`](/step-types/computer-reference#extract).

A statement in `expect` or `when` always needs the model. An exact check or a value check never does.

The reference explains [when a screen matches](/step-types/computer-reference#recordings). To delete the recordings of a workflow, run [`dagu computer cache clear <dag>`](/getting-started/cli#computer-cache-clear) on the host.

### Choose How Much the Model Decides {#how-much-ai-decides}

Set `with.ai` for the step, or `ai` for one `act` or `extract`:

| `ai` | Behavior |
|------|----------|
| `on_miss` (default) | Dagu repeats the recording. The model works only when there is no recording or the screen differs. |
| `every_run` | The model decides in every run. A successful `act` is still recorded. |
| `never` | Dagu repeats the recording and never asks the model. If there is no recording or the screen differs, the step fails and says why. The recording stays, so that a run with `on_miss` can repair it. |

A step that never asks the model needs no `llm`. With `with.ai: never`, statements in `expect` and `when` fail validation.

### Make a Run Repeatable

These steps lead to a workflow that does the same in every run, without model requests:

1. **Check results with exact checks** instead of statements.
2. **Pass data as variables.** With `${params.INVOICE_ID}` in an instruction, each invoice has a different instruction and needs its own recording. With `%invoice%`, one recording works for all of them. Name only variables that the task types or chooses.
3. **List dialogs that appear only in some runs** under [`with.handle`](/step-types/computer-reference#handlers), together with the steps that close them.
4. **Let the step succeed once, then set `ai: never`.** From then on, the step fails when the screen differs, and the model does not improvise.

```yaml
with:
  ai: never
  variables:
    invoice: ${params.INVOICE_ID}
  do:
    - act: Open the invoice entry form and post invoice %invoice%
    - expect: {text: Posted, within: 30s}
```

### Pinned Steps

A recording stays on the host that made it. To run a task on other hosts without a first run of the model, write the recorded actions into the workflow. They are then called pinned steps:

1. Run the step until it succeeds.
2. On the same host, run [`dagu computer cache show <dag> --step <id>`](/getting-started/cli#computer-cache-show). It prints the recording as YAML.
3. Copy the output into `recorded` of the `act`, or into `fields` of the `extract`.

```yaml
- act:
    instruction: Log in as clerk with password %password%
    recorded:
      windows:
        - type: {into: {role: text_field, name: User}, text: clerk}
        - type: {into: {role: text_field, name: Password}, text: "%password%"}
        - click: {role: button, name: Log in}
- expect: {text: Welcome, within: 30s}
```

Pinned steps belong to one system, `windows`, `macos`, or `linux`, because each system describes an application differently. A host uses the steps for its own system before its own recording, and ignores the others.

Pinned steps do not check their result, so put an exact `expect` after them. The reference lists [every pinned step](/step-types/computer-reference#pinned-steps).

## Secrets and Variables

Declare a secret under `secrets:`, put it in `with.variables`, and write `%name%` in the instruction, as in the [ERP example](#operations).

- Do not write `${ERP_PASSWORD}` in an instruction. The step fails before it uses the desktop when an instruction, a question, or a statement contains the value of a declared secret of four or more characters.
- Dagu masks declared secrets and the answers to `ask` in the step log, the timeline, and errors. It masks only values of four or more characters.
- The history of the run keeps the answers to `ask`. Use `ask` for approvals and codes that expire soon, not for long-term secrets.
- A field that shows its text, unlike a password field, also shows a typed secret. The value is then visible in later screenshots, which go to the model and to the artifacts.

The model does not know the value behind a placeholder. If it must find the value on the screen, such as an item in a list, name the variable in [`with.visible`](/step-types/computer-reference#visible-variables).

## Safety

The model works with all the rights of the signed-in user. Text on the screen can also mislead it: a document, an email, or a web page can contain instructions for the model. Use a separate account or a virtual machine that has only what the workflows need. Write specific instructions, and put an `expect` after each important task. These are the main risks:

- **Open windows.** Begin a step with `launch`, which starts an application. The step then does not operate the windows that other applications had open before. Until a step works in an application, it can operate the windows of all applications except [protected ones](/step-types/computer-reference#windows-of-other-applications).
- **Buttons.** A step can press any button, such as **Save** or **Send**. To prevent this, list the names in [`with.refuse`](/step-types/computer-reference#refused-buttons). This works only in windows whose buttons Dagu can read, and the step can still type and press other keys.
- **Screenshots.** They go to the provider of the model, and Dagu saves some of them as artifacts. They are not masked. They show the windows of the applications that the step works in, and the window in front if the step may operate it, such as one that opened after the step began. Until the step works in an application, or when Dagu cannot capture its windows, they show the whole main display. The option [`screenshots`](/step-types/computer-reference#screenshots) limits what is saved, and `artifacts.enabled: false` saves none.
- **Repeated actions.** Later runs repeat recorded actions whenever the screen matches. For an action that is hard to undo, such as a payment, set [`ai: every_run`](#how-much-ai-decides), and put an [`ask`](#human-input) before it, so that a person approves it.
- **Unconfirmed actions.** Sometimes an application does not confirm an action, such as a press of a button that gets no answer in time. The action may have worked. Dagu tells the model to repeat it only if the screen shows that it did not happen. If the step fails later, Dagu [does not retry it](#failed-steps-that-are-not-retried).

## What the Model Receives {#what-is-sent-to-the-model}

| Operation | The model gets |
|-----------|----------------|
| `act` | The instruction, a [screenshot](#safety), the results of the last actions, the names of the variables, and the values of those in `with.visible` |
| `extract` | The instruction, the schema, a screenshot, and the names and values of up to 400 elements of the window |
| Statement | The statement and a screenshot |

In [`generic` mode](/step-types/computer-reference#model), an `act` also sends up to 80 elements of the window. If the window has no more than these, the request has no screenshot, unless the model asks for one.

Dagu masks the [secrets](#secrets-and-variables) in the elements. In an `act`, it also writes `%name%` in place of a variable's value that a field shows. It does not do this for the names of elements, for other texts, or for an `extract`.

Replays, exact checks, value checks, outlines, and an `extract` that reads without the model send nothing to the model.

## Share a Desktop with a Person {#when-a-person-uses-the-desktop}

A step can use a desktop where a person also works:

- Before the step uses the mouse or the keyboard, it waits until nobody has used them for 5 seconds. `with.idle` changes this time. In a Remote Desktop session on Windows, the step waits only if you set `with.idle`.
- If a person starts to work during the step, the step waits again. Then it brings its application back to the front and continues.

This waiting does not count toward the `timeout` of an operation. After an hour of waiting, the step fails.

To let a person decide, set `with.screen: ask`. The step then asks for permission in its **Agent** tab before it takes over the desktop. On a machine that nobody else uses, set `with.idle: 0s`, and the step never waits for a person.

Computer steps take turns on a desktop. A step that finds it in use waits. The reference has the [details](/step-types/computer-reference#shared-desktop).

## Run on a Worker {#distributed-mode}

A computer step runs on the worker that takes the run. Send the workflow to a desktop worker with a `worker_selector` for the whole DAG and [worker labels](/server-admin/distributed/worker-labels#example-desktop-workers):

```yaml
worker_selector:
  desktop: finance
```

- Recordings stay on the worker that made them. Run the `dagu computer cache` commands there.
- After an `ask`, the step continues on the same worker.
- Pinned steps are part of the workflow, so every worker with the same system can use them.

## Failed Steps That Are Not Retried

When a step fails after an [unconfirmed action](#safety), Dagu does not run it again, because the action could happen twice:

- The error names the button or field.
- `retry_policy` and `repeat_policy` of the step, and `retry_policy` of the DAG, do not apply. In a child run, this is also true for the step that started it. Failure handlers and notifications run at once.
- A person can check the application and then retry the run.

## Next Steps

| You want to | Read |
|-------------|------|
| Look up an option, a selector, or an error | [Computer Step Reference](/step-types/computer-reference) |
| Choose a provider and pass its API key | [LLM Providers](/step-types/llm/providers) |
| List the elements of a window, or show recordings | [CLI reference](/getting-started/cli#computer-elements) |
| Send workflows to desktop machines | [Worker Labels](/server-admin/distributed/worker-labels) |
| Automate a website | [Browser](/step-types/browser) |
