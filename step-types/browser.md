---
description: Automate websites in a local Chrome with browser.run and browser.extract, driven by natural-language instructions and a model.
---

# Browser

A browser step works on a website in Chrome. It clicks, types, reads data, and transfers files. You write each action in plain words, such as `Click the Sign in button`. On the first run, a model finds the element on the page, and Dagu records the action. Later runs repeat the recorded action without the model.

Use a browser step for a website that has no API. If the site has an API, use [`http.request`](/step-types/http), which does not depend on the layout of a page. For a desktop application, use [`computer.run`](/step-types/computer).

| Action | Use it to |
| --- | --- |
| `browser.extract` | Open one page and read data from it |
| `browser.run` | Work through several operations in one browser, such as signing in and downloading a file |

This page explains how to write a browser step. The [Browser Reference](/step-types/browser-reference) lists every option, rule, and error.

## Requirements

- **Chrome or Chromium** on the host that runs the step. Dagu finds a standard installation. For any other location, set `CHROME_PATH` in the environment of Dagu, or `with.browser.executable` in the step. Dagu controls the browser with the open-source library [Stagehand](https://github.com/browserbase/stagehand).
- **A model** in an `llm` block, from any of the [LLM providers](/step-types/llm/providers). It must follow tool-call schemas reliably. Small local models often choose the wrong element. A step that [never asks a model](#how-much-ai-decides) needs no `llm` block.

In Docker, use the `dev` image with its [Compose setup](/server-admin/deployment/docker-images#browser-steps). The other images have no browser. If Chrome does not start in a container or in CI, see [Chrome's Sandbox](/step-types/browser-reference#chrome-sandbox).

## Read Data From a Page

This workflow reads the top five stories of Hacker News:

```yaml
secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: hn
    action: browser.extract
    with:
      url: https://news.ycombinator.com
      instruction: The top 5 stories with their points
      schema:
        type: object
        properties:
          stories:
            type: array
            items:
              type: object
              properties:
                title: { type: string }
                points: { type: integer }

  - id: report
    depends: hn
    env:
      - STORIES: ${steps.hn.outputs.stories}
    run: echo "$STORIES"
```

- `llm` names the model for the steps of the workflow.
- `secrets` gives the steps the API key of the model, here from the environment variable `ANTHROPIC_API_KEY`. The shorter examples on this page leave this entry out.
- `instruction` says what to read. `schema` is a JSON Schema that says which fields to return.
- Each top-level property of the schema becomes an output of the step. This step has one output, `stories`.

The variable must be set where the workflow runs: for the Dagu server when you start it in the UI, for the worker when it runs on one, or in your terminal when you run `dagu start hn.yaml`.

In the UI, open the run and select the **Agent** tab. It shows each operation with its status, its token use, its screenshots, and its downloads. When a step fails, Dagu saves a screenshot of the page.

## Work Through a Site

`browser.run` takes a list of operations. This step signs in, checks the page, reads the latest invoice, and downloads its PDF:

```yaml
working_dir: .

secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY
  - name: VENDOR_USER
    provider: env
    key: VENDOR_USER
  - name: VENDOR_PASSWORD
    provider: env
    key: VENDOR_PASSWORD

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: invoice
    action: browser.run
    with:
      url: https://portal.vendor.com/billing
      variables:
        user: ${VENDOR_USER}
        password: ${VENDOR_PASSWORD}
      do:
        - act: Type %user% into the email field
        - act: Type %password% into the password field
        - act: Click the Sign in button
        - expect: {text: Invoices}
        - extract:
            instruction: The most recent invoice
            schema:
              type: object
              properties:
                invoice_number: { type: string }
                total: { type: number }
        - act: Download the most recent invoice PDF

  - id: book
    depends: invoice
    env:
      - INVOICE: ${steps.invoice.outputs.invoice_number}
    run: ./book.sh "$INVOICE"
```

`url` opens before the first operation. The outputs of the step are `invoice_number` and `total` from the schema, and `downloads` with the path of the PDF. `working_dir: .` runs `./book.sh` from the folder of the DAG file. Without it, each run has a new directory.

### Operations

Dagu runs the operations in order. After an operation that changes the page, it waits until the page has loaded, for up to five seconds. Each item of `do` sets one of these operations:

| Operation | Use it to |
| --- | --- |
| `act` | Perform one action: click, type, select, scroll, or press a key |
| `expect` | Fail the step unless the page is as you expect |
| `extract` | Read data from the page into outputs |
| `goto` | Open another URL |
| `wait` | Wait until an element is visible, or for a fixed time |
| `upload` | Give local files to the page |
| `screenshot` | Save a picture of the page |
| `ask` | Wait for the answer of a person |

An `act` performs one action. `Sign in with %user% and %password%` types into one field and stops. Write one `act` for each field and one for the button.

Every operation can also set `timeout`, which is two minutes by default, and `when`, a condition for running it. [Operations](/step-types/browser-reference#operations) in the reference has the fields of each operation.

### Check the Page {#conditions}

`expect` fails the step when its condition does not hold. `when` skips its operation. Both take the same conditions:

```yaml
- expect: {text: Order confirmed}      # The page shows this text.
- expect: {url: /billing}              # The URL contains this text.
- act: Accept the cookies
  when: {selector: "#cookie-banner"}   # A visible element matches this CSS selector.
- expect: The cart shows two items     # The model judges this statement.
```

Use `text`, `url`, or `selector` where you can. These fixed checks make no model request and give the same answer on every run. The answer of a model can vary.

A fixed `expect` keeps checking until the condition holds or the operation times out. A fixed `when` checks once. `within` sets another time limit for either. Add it to a `when` if the page can still be loading:

```yaml
- act: Close the survey
  when: {text: Rate your visit, within: 10s}
```

### Use the Data in Later Steps {#outputs}

A later step reads an output as `${steps.<id>.outputs.<name>}`. Text from a website is untrusted, so pass it to a command [through `env`](/writing-workflows/quoting-and-escaping#quoting-does-not-sanitize-inserted-values), as the examples on this page do.

An `extract` that finds nothing does not fail the step. Its outputs are empty, and the step log has a warning. Put an `expect` before it when the page must have the data.

The reference explains how to read [the address of a link](/step-types/browser-reference#link-addresses) and [a list with several pages](/step-types/browser-reference#lists-across-pages).

### Download and Upload Files {#uploads}

Dagu saves each file that the page downloads as an [artifact](/writing-workflows/artifacts) of the run. The output `downloads` is a JSON array of their paths:

```yaml
- id: archive
  depends: invoice
  env:
    - FILES: ${steps.invoice.outputs.downloads}
  run: echo "$FILES" | jq -r '.[]'
```

An `act` cannot upload a file. Use `upload`:

```yaml
- upload:
    files: invoices/*.pdf
    into: The receipt drop area
- expect: {text: Uploaded, within: 1m}
```

- `files` is a path, a pattern, or a list of them. It can also be an output of an earlier step, such as `downloads`.
- `into` names the button or the drop area in plain words. Leave it out when the page has only one file input.
- Many sites send the file in the background. Add an `expect` for what the site shows when it is done.

## Sign In

### Pass a Password {#secrets-and-variables}

Do not write a password in an instruction, because the model receives the instruction. Declare the password as a [secret](/writing-workflows/secrets), pass it in `variables`, and refer to it as `%name%`:

```yaml
secrets:
  - name: PORTAL_PASSWORD
    provider: env
    key: PORTAL_PASSWORD

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: login
    action: browser.run
    with:
      url: https://portal.example.com/login
      variables:
        password: ${PORTAL_PASSWORD}
      do:
        - act: Type %password% into the password field
        - act: Click the Sign in button
        - expect: {text: Dashboard}
```

The browser types the value. The model sees only the text `%password%`.

Dagu protects the values that the DAG declares under `secrets`, if they have four or more characters:

- If an operation contains such a value in a text for the model, or in the prompt of an `ask`, the step fails before it opens the browser.
- If a page shows such a value, Dagu replaces it with `*******` in the text for the model, in the step log, and in the **Agent** tab. It does the same with answers to an `ask`.

::: warning
A value that comes only from `env:` is not a secret. Dagu does not check or hide it. The model receives it when an instruction contains it or when the page shows it.
:::

### Stay Signed In {#profiles}

A profile keeps the cookies and the storage of the browser for later runs. With a profile, sign in only while the page shows the login form:

```yaml
with:
  browser:
    profile: vendor
  do:
    - act: Type %user% into the email field
      when: {selector: "form#login"}
    - act: Type %password% into the password field
      when: {selector: "form#login"}
    - act: Click the Sign in button
      when: {selector: "form#login"}
```

Profiles are stored on the host that runs the step. One run at a time can use a profile, and other runs wait for it. If a [browser session](#building-a-step-in-a-browser-session) or a run that waits for a person has the profile, other runs do not wait. They fail at once.

### Ask a Person for a Code {#human-input}

`ask` pauses the step until a person answers. Use it for a one-time code:

```yaml
do:
  - act: Type %user% into the email field
  - act: Type %password% into the password field
  - act: Click the Sign in button
  - ask:
      prompt: Enter the 6-digit code sent to your phone
      as: otp
      timeout: 15m
    when: {text: Verification code, within: 10s}
  - act: Type %otp% into the code field and submit
    when: {text: Verification code}
```

In the UI, the step has the status **Waiting**, and the **Agent** tab shows the question. The browser stays open. After the answer, the step continues in the same browser and can type the answer as `%otp%`. If the person rejects the question, the step fails.

The browser stays open for `timeout`, which is one hour by default. After that time, the step cannot continue. Select **Start clean session** to run it again from its first operation.

Dagu keeps the answers in the history of the run, so do not use `ask` for a password or another long-term secret. On Windows, `ask` does not work. [Sign in with a browser session](/step-types/browser-reference#ask) there instead.

## When Dagu Asks the Model

| Operation | First run | Later runs |
| --- | --- | --- |
| `act`, and `upload` with `into` | The model finds the element. | Dagu replays the recorded action. It asks the model only when the recording does not fit the page. |
| `extract` | The model reads the page. | The model reads the page. |
| `expect` and `when` with a statement | The model judges it. | The model judges it. |
| Everything else, fixed checks included | No model request | No model request |

A workflow that uses fixed checks therefore asks the model on later runs only for `extract`.

### Replay Cache

The replay cache holds the recordings of a step. Each host has its own. Dagu saves recordings only when the whole step succeeds.

A recording is used when these are the same as before:

- the position of the operation in `do`
- the text of the instruction
- the URL of the page, without its query, its fragment, and record IDs in its path

`/orders/4812/edit` and `/orders/4813/edit` therefore share a recording. If you change an instruction, the model performs that action again on the next run. If you insert an operation, the model also performs the ones after it again.

When the page has changed and the recorded element is gone, the model performs the action again, and the new recording replaces the old one. The step log marks the operation as `healed`.

A replay checks that the element is still the same one. It does not check that the action had the right effect. Add a fixed `expect` after each important `act`. If the `expect` fails, Dagu drops the recordings that the run replayed, and the next run asks the model.

To delete the recordings of a DAG on a host, run `dagu browser cache clear <dag>`. The reference has [all rules for recordings](/step-types/browser-reference#recordings).

### Choose How Much the Model Decides {#how-much-ai-decides}

`with.ai` sets when the model decides for each `act` and each `upload` with `into`. An operation can set its own `ai`.

| `ai` | Behavior |
| --- | --- |
| `on_miss` (default) | Replay the recording. Ask the model when there is none, or when it does not fit the page. |
| `every_run` | Ask the model on every run. |
| `never` | Only replay. When there is no recording, or it does not fit the page, the step fails. |

Use `never` when the model must not decide any action. Run the step once with `on_miss` to record it, and then set `never`:

```yaml
steps:
  - id: sign_in
    action: browser.run
    with:
      url: https://portal.example.com/login
      ai: never
      do:
        - act: Click the Sign in button
        - expect: {text: Dashboard}
```

A step with `ai: never` cannot contain an `extract` or a condition that the model judges. If all its operations work without a model, the DAG needs no `llm` block.

## Build a Step in a Browser Session {#building-a-step-in-a-browser-session}

A browser session is a browser that stays open between commands. Use it to try operations on the real site, one at a time, and then export the ones that worked as a step.

1. Open the session. The result has the `id` of the session and an outline of the page:

   ```bash
   dagu browser session open https://portal.example.com/login \
     --provider openai --model gpt-5-mini
   ```

2. Run one operation per command, with the `id` of your session. Each command prints what it did and the outline of the page after it:

   ```bash
   S=ab2cd3ef4g
   echo '{"act": "Type %user% into the Username field",
          "variables": {"user": "alice"}}' | dagu browser session do $S
   echo '{"act": "Type %password% into the Password field",
          "variables": {"password": {"env": "PORTAL_PASSWORD"}}}' \
     | dagu browser session do $S
   echo '{"act": "Click the Sign in button"}' | dagu browser session do $S
   ```

   `{"env": "PORTAL_PASSWORD"}` reads the value from the environment, and Dagu hides it like a secret.

3. Export the operations that succeeded:

   ```bash
   dagu browser session export $S --dag orders --step fetch --format yaml
   ```

   ```yaml
   - id: fetch
     action: browser.run
     with:
       url: https://portal.example.com/login
       variables:
         password: ${PORTAL_PASSWORD}
         user: ${user}
       do:
       - act: Type %user% into the Username field
       - act: Type %password% into the Password field
       - act: Click the Sign in button
   ```

4. Add the step to the DAG. Declare `PORTAL_PASSWORD` under `secrets`, and add a parameter `user`.
5. Close the session with `dagu browser session close $S`.

Export also saves the recordings of the session for the new step, so its first run on this host does not ask the model for them.

With `--profile` and `--headed`, the session opens a window and keeps its sign-in in a profile. A person can then sign in or pass a CAPTCHA by hand. If you export the sign-in too, add a `when` to its operations, as in [Stay Signed In](#profiles). A session without commands closes after 30 minutes. See [`browser session`](/getting-started/cli#browser-session) for every command and option.

## Run One Step Alone {#trying-one-step}

While you change a browser step, run it without the other steps of the workflow:

```bash
dagu start --only checkout workflow.yaml
```

The step uses the same recordings and the same profile as in a full run. When it reads the output of an earlier step, take that output from a finished run with `--outputs-from <run-id>`. See [Run One Step with Earlier Outputs](/writing-workflows/outputs#running-one-step).

## Use One Browser in Several Steps {#shared-browsers}

By default, each step has its own browser, and so does each item of a `foreach`. A retry of a step closes its old browser and starts a new one.

Steps of a run that set the same name in `share` use one browser in turn. Each step starts on the page that the step before it left, and is still signed in:

```yaml
secrets:
  - name: PORTAL_PASSWORD
    provider: env
    key: PORTAL_PASSWORD

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: sign_in
    action: browser.run
    with:
      url: https://portal.example.com/login
      browser:
        share: portal
      variables:
        password: ${PORTAL_PASSWORD}
      do:
        - act: Type %password% into the password field
        - act: Click the Sign in button
        - expect: {text: Dashboard}

  - id: orders
    depends: sign_in
    action: browser.run
    with:
      browser:
        share: portal
      do:
        - act: Click the Orders link
        - extract:
            instruction: The open orders
            schema:
              type: object
              properties:
                orders: { type: array }
```

Set `depends` to give the steps an order. The browser closes when the run ends, so use a [profile](#profiles) to stay signed in between runs. The reference has [all rules for shared browsers](/step-types/browser-reference#shared-browsers).

## Prevent Unwanted Changes

An `act` can click the wrong button. Two options limit what such a mistake can change on the site.

### Refuse Confirm Dialogs {#dialogs}

By default, Dagu accepts a dialog such as "Delete the row?". Set `on_confirm: fail` for a step that should never confirm anything. Dagu then cancels the dialog and fails the step:

```yaml
with:
  browser:
    on_confirm: fail
```

### Write Gate

A browser saves data on a site by sending it a write: a request with a method such as `POST` or `DELETE`. The write gate blocks writes until a person has approved them for the step. `with.browser.write_gate` sets its mode:

| Mode | Behavior |
| --- | --- |
| `off` (default) | Send every write. |
| `rehearse` | Block every write. The step stops at the first one and reports it. |
| `record` | Send the approved writes. Block any other write, and fail the step. |
| `ask` | Like `record`, and ask a person before each operation that sends a write. |

The gate does not catch every write. It sends a `GET` request even when the site saves data with it, and a step can succeed although the gate blocked a write to another site. Read [What the Gate Misses](#write-gate-misses) before you rely on it.

To use the gate for a step:

1. Run the step with `write_gate: rehearse`:

   ```yaml
   params:
     - AMOUNT: "1000"

   llm:
     provider: anthropic
     model: claude-sonnet-5

   steps:
     - id: enter_deal
       action: browser.run
       with:
         url: https://books.example.com/deals/new
         browser:
           profile: books
           write_gate: rehearse
         variables:
           amount: ${params.AMOUNT}
         do:
           - act: Type %amount% into the Amount field
           - act: Click the Save button
           - expect: {text: Deal saved}
   ```

2. Read in the step log what the step would send. The site has not received it, and the step has the status **Partially Succeeded**:

   ```text
   would send POST https://books.example.com/api/deals; not sent; do[2] did not run
   ```

3. Approve the write for this step of the DAG `books`:

   ```bash
   dagu browser writes approve books --step enter_deal
   ```

4. Change the mode to `record`, or to `ask`.

An approval applies to one operation on one page, and to one kind of write. It does not depend on the values, so this approval covers every amount.

The gate also blocks writes that are part of a sign-in. Sign in with a profile before the rehearsal, or have an administrator allow the sign-in in the write policy. An administrator can also set a minimum mode for every browser on a host. See [Write Gate](/step-types/browser-reference#write-gate) in the reference.

### What the Gate Misses {#write-gate-misses}

- **The site saves data with a `GET` request.** The gate sends the request, because it looks like reading.
- **A script on the page saves data on another site,** such as an API on a different domain. The gate blocks the request, but the step continues. It can succeed although nothing was saved.
- **A service worker or a shared worker of the site opens a WebSocket.** The gate cannot block what it sends. The step log reports it.

For the first two cases, an administrator can list the requests under `writes` in a [write policy](/step-types/browser-reference#write-policy). The gate then treats them like other writes.

## Safety

### What the Model Receives {#what-is-sent-to-the-model}

A model request contains:

- the instruction, the `into` text, or the statement to judge
- the elements of the page with their roles and visible text
- the `schema` of an `extract`, and the names of the variables for an `act`

It never contains uploaded files, screenshots, or the text that the browser typed into fields. In an instruction, the model sees only the names of variables and answers. The API key of the model goes only to the provider, never into the browser.

The visible text of a page can contain private data, such as the name of the user or the value of a variable. The model receives this text. Dagu hides only [secrets and answers](#secrets-and-variables) in it.

### Risks and What to Do

- **A page can mislead the model.** Text on a page, also text from other users of the site, can make an `act` do something else, such as typing a password into the wrong field. Use variables only on sites that you trust, keep instructions specific, and check the result of an important `act` with an `expect`.
- **A page can load from and send to any host.** `allowed_domains` limits the hosts, as shown below. It is not a complete barrier, because it does not cover WebSocket connections and has a known bypass.
- **Screenshots and downloads are not masked.** They can show private data of a signed-in user. Set `screenshots: never` under `with.browser` to save no automatic screenshots, or `artifacts.enabled: false` in the DAG to save no files at all.
- **Chrome runs with the permissions of Dagu.** [Chrome's sandbox](/step-types/browser-reference#chrome-sandbox) limits what a page can do. Keep it on.

### Limit the Hosts

`allowed_domains` lists the hosts that the page can request:

```yaml
with:
  browser:
    allowed_domains: ["*.vendor.com", login.example.com]
```

- `example.com` matches only that host. `*.example.com` matches its subdomains, but not `example.com`.
- List every host that the site uses, also those for sign-in, scripts, and images. The step log and the error of a failed step name the blocked requests, such as `allowed_domains blocked 3 requests: cdn.example.net (3)`.
- If a page breaks without a clear error, a host is often missing in the list.
- A `url` or a `goto` to a host that is not in the list fails before the page opens. The step also fails when a click or a redirect leads to such a host.

## When a Site Does Not Open

| The site | What to do |
| --- | --- |
| Shows a CAPTCHA or another bot check | Pass it once by hand in a browser session. See [Refused Pages](/step-types/browser-reference#refused-pages). |
| Answers `403` or `429` | Check the access of the account, or run the step less often. See [Refused Pages](/step-types/browser-reference#refused-pages). |
| Asks for a client certificate | Give it to Dagu. See [Client Certificates](/step-types/browser-reference#client-certificates). |
| Has a certificate from a private authority | Add the authority on the host. See [Trusted Certificate Authorities](/step-types/browser-reference#trusted-certificate-authorities). |

The reference also lists [error messages](/step-types/browser-reference#errors) with their causes.

## Run Browser Steps on Workers {#distributed-mode}

A browser step runs on the worker that takes it, and that worker needs Chrome. Profiles, recordings, and approved writes stay on that worker. If a DAG depends on them, always send it to the same worker with [`worker_selector`](/server-admin/distributed/worker-labels). After the answer to an `ask`, the step continues on the worker that has its browser.

## Limits

- A step cannot use a browser that Dagu did not start, such as your own open Chrome or a hosted browser service.
- Dagu does not solve CAPTCHAs, and it has no stealth mode for sites that block automation.
- `extract` reads the text of a page. It does not read text in images.
- `ask` and `write_gate: ask` do not work on Windows.

## Related

- [Browser Reference](/step-types/browser-reference)
- [LLM Providers](/step-types/llm/providers)
- [Artifacts](/writing-workflows/artifacts)
- [Human Tasks](/writing-workflows/human-tasks)
