---
description: Look up the options, operations, outputs, recordings, write gate rules, certificates, host settings, and errors of browser.run and browser.extract steps.
---

# Browser Reference

This page has the details of `browser.run` and `browser.extract`. To learn how to write a browser step, read [Browser](/step-types/browser) first.

A step sets its browser options under `with.browser`. An administrator sets options for a whole host under `browser` in the [Dagu config](/server-admin/reference#browser). This page calls the second kind host settings.

## Step Fields {#options}

`browser.run` takes these fields under `with`:

| Field | Description |
| --- | --- |
| `do` | List of [operations](#operations) to run in order. Required. |
| `url` | Page to open before the first operation. |
| `variables` | Values that an `act` can type as `%name%`. |
| `ai` | When the model decides: `on_miss` (default), `every_run`, or `never`. See [Choose How Much the Model Decides](/step-types/browser#how-much-ai-decides). |
| `cache` | `false` means the same as `ai: every_run`. Set `ai` or `cache`, not both. |
| `browser` | [Browser options](#browser-options). |
| `llm` | [Model](#model) of this step. It replaces the whole `llm` block of the DAG. |

`browser.extract` takes `url`, `instruction`, and `schema`, which are required, and `timeout`, `browser`, `variables`, and `llm`. It works like `browser.run` with one `extract` operation.

### Browser Options

These fields go under `with.browser`:

| Field | Description |
| --- | --- |
| `headless` | Run without a window. `true` by default. |
| `executable` | Path of the Chrome or Chromium program. By default, Dagu uses `CHROME_PATH`, and then a standard installation. |
| `viewport` | Size of the page as `{width, height}` in pixels. |
| `proxy` | URL of a proxy server. A proxy that needs a password is not supported. |
| `allowed_domains` | Hosts that the page can request over HTTP and HTTPS. See [Limit the Hosts](/step-types/browser#limit-the-hosts). |
| `screenshots` | When to save a screenshot: `on_failure` (default), `final`, `each`, or `never`. See [Screenshots](#screenshots). |
| `on_confirm` | Answer to a confirm dialog: `accept` (default), `dismiss`, or `fail`. See [Dialogs](#dialogs). |
| `profile` | Name of a [profile](/step-types/browser#profiles) that keeps cookies and storage between runs. |
| `share` | Name of a browser that several steps use in turn. See [Shared Browsers](#shared-browsers). |
| `share_scope` | Whether all items of a `foreach` share one browser (`run`, the default), or only those of one lane (`lane`). See [Share in a `foreach`](#share-scope). |
| `client_certificates` | TLS client certificates and their hosts. See [Client Certificates](#client-certificates). |
| `write_gate` | `off` (default), `record`, `ask`, or `rehearse`. See [Write Gate](#write-gate). |

An entry of `allowed_domains` is a host name with at least two labels, without a scheme, port, or path. `*` can only stand at the start, as in `*.example.com`.

## Operations

Each item of `with.do` sets exactly one operation:

| Operation | Value |
| --- | --- |
| [`act`](#act) | An instruction, or `{instruction, ai, cache}` |
| [`upload`](#uploads) | `{files, into, ai, cache}` |
| [`extract`](#extract) | `{instruction, schema, pages}` |
| [`expect`](#conditions) | A condition |
| [`ask`](#ask) | `{prompt, as, timeout}` |
| `goto` | The URL to open in the current tab |
| `wait` | `{selector}` waits until an element is visible. `{duration}` pauses for a time such as `2s`. |
| `screenshot` | A name for the PNG file |

An item can also set:

| Field | Description |
| --- | --- |
| `when` | A [condition](#conditions). Dagu skips the operation unless it holds. |
| `timeout` | Longest time for the operation, such as `30s`. `2m` by default. |

### `act`

An `act` performs one action, such as a click, typing into one field, a choice from a list, scrolling, or a key press.

Each `%name%` in the instruction must be a key of `with.variables` or the `as` of an earlier `ask`. Otherwise, the workflow does not validate.

### `upload` {#uploads}

`upload` gives files to a file input of the page. This workflow uploads the invoices from a mailbox:

```yaml
llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: invoices
    action: mail.search
    with:
      mailbox: billing@example.com
      subject: Invoice
      has_attachments: true
      save_attachments: true

  - id: file_box
    depends: invoices
    action: browser.run
    with:
      url: https://books.example.com/receipts
      browser:
        profile: books
      do:
        - upload:
            files: ${steps.invoices.outputs.messages}
            into: The receipt drop area
        - expect: {text: Uploaded, within: 1m}
```

| Field | Description |
| --- | --- |
| `files` | Files to upload, as a string or a list. Required. |
| `into` | The file input, or the button or drop area that opens the file picker, in plain words. Without it, the page must have exactly one file input, also counting the frames from its own origin. |
| `ai`, `cache` | As for the [step](#options). They apply only with `into`. |

Each entry of `files` is one of these:

- a path. A relative path starts at the working directory of the step, or of the command in a browser session. `~` is the home folder.
- a pattern, such as `invoices/*.pdf`. Its matches are uploaded in alphabetical order.
- several paths or patterns, one per line
- a JSON list from an earlier step: paths, objects with a `path`, or emails from `mail.search`. For an email, Dagu uploads the attachments that `save_attachments: true` saved.

Dagu uploads each file once, in the order of the list. A file can have up to 50 MB. If a file does not exist, is a folder, or is too large, if a pattern matches nothing, or if an attachment was not saved, the operation fails before it touches the page.

If the element that `into` names is a file input or contains exactly one, it gets the files. Otherwise, Dagu clicks it and gives the files to the file picker that opens. No picker window appears. If no picker opens within five seconds, Dagu uses the one file input nearest to the element. The operation fails if there is no single nearest one.

If the file input takes only one file and `files` names several, the operation fails and uploads nothing. Use one `upload` for each file, or run the step for each file with `foreach`.

The model receives the text of `into` and the page. It never receives the files, their names, or their paths.

### `extract`

`extract` reads data from the page. `schema` is a JSON Schema with `type: object`.

Its top-level properties become [outputs](#outputs) of the step. Dagu drops values that the schema does not list. Two `extract` operations of a step cannot list the same property.

If every value is empty, the step still succeeds. The step log has the warning `extract found nothing on <url>`, and Dagu saves a screenshot of the page unless `screenshots` is `never`. Dagu also removes the rows of a list in which every field is empty, so a list can have fewer rows than its `minItems`. It keeps every entry of a list of plain values.

#### The Address of a Link {#link-addresses}

A field for the address of a link needs `format: uri`. List it under `required` too, because some models leave it out otherwise:

```yaml
schema:
  type: object
  properties:
    listings:
      type: array
      items:
        type: object
        properties:
          name: { type: string }
          link: { type: string, format: uri }
        required: [name, link]
```

Without the format, the field contains an internal ID such as `0-11`, and the step does not fail. When a DAG loads, Dagu warns about a field without the format if its name ends in `url`, `uri`, `link`, or `href`.

#### Lists Across Pages

`pages` reads a list that has several pages, such as a table with a Next button:

```yaml
llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: orders
    action: browser.run
    with:
      url: https://portal.example.com/orders
      do:
        - extract:
            instruction: The unshipped orders the list shows
            schema:
              type: object
              properties:
                orders:
                  type: array
                  items:
                    type: object
                    properties:
                      number: { type: string }
                      total: { type: number }
            pages:
              next: Click the Next page button
```

| Field | Description |
| --- | --- |
| `next` | The `act` that opens the next page. Required. A `%name%` in it must be a key of `with.variables`. |
| `max` | Most pages to read, from 2 to 100. `20` by default. |
| `within` | How long the page can take to change after `next`. `10s` by default. |

Dagu reads the page, performs `next`, waits until the page has changed, and reads again. It joins the items of each top-level array of the schema, which needs at least one. Other properties keep their values from the first page.

The list ends when `next` finds nothing to click, when the page does not change, when a page repeats the items of the page before it, or after `max` pages. When it ends at `max`, the step log has a warning.

Dagu records `next` like an `act`. The model reads each page.

### `expect` and `when` {#conditions}

| Condition | It holds when |
| --- | --- |
| `{text: Order confirmed}` | The visible text of the page contains this text. |
| `{selector: "#total"}` | At least one visible element matches the CSS selector. |
| `{url: /billing}` | The URL of the page contains this text. |
| `The cart shows two items` | The model judges that the statement is true. |

The first three are fixed checks. They take `within`, the time in which the condition can still become true. Without `within`, `expect` waits for the `timeout` of the operation, and `when` checks once. A statement is always checked once.

- **Text:** Full-width letters, digits, and punctuation match their normal forms, so `{text: ABC123}` matches `ＡＢＣ１２３`. Line breaks and repeated spaces count as one space. A `text` of only spaces does not validate.
- **Frames:** `text`, `selector`, and `wait` also read the visible frames of the page that come from the same origin. This includes frames inside these frames. They do not read frames from another origin.
- **URL:** The URL is compared as it is written, without these changes.
- **Selectors:** A selector also matches in open shadow roots. In `wait`, a selector can also be an XPath, or enter a frame with `>>`.

### `ask`

| Field | Description |
| --- | --- |
| `prompt` | The question. Required. |
| `as` | The name for the answer. A later `act` types it as `%name%`. Required. |
| `timeout` | How long the browser stays open for the answer. `1h` by default. |

A person can answer while other steps of the run still run. After the timeout, an answer is refused, or it fails the step on a worker.

When `when` skips an `ask`, there is no answer. An `act` that uses the answer then fails, so give both the same `when`.

On Windows, a step with an `ask` that has no `when` fails when it starts. If the `ask` has a `when`, the step fails only when the condition holds. To use a site that asks for a code, sign in once in a browser session with a window and a profile:

```bash
dagu browser session open <url> --headed --profile <name>
```

Then use the profile in the step, and give the `ask` a `when`. Dagu skips the `ask` while the site stays signed in.

### When an Operation Ends {#page-settling}

A `goto`, `act`, or `upload` ends when the page has finished loading and changing, or after five seconds. If the content comes later, follow the operation with a `wait`, or with an `expect` that has `within`.

If an operation opens a window, the next operations work in that window. Some sites open one only for a moment, such as "Searching...", while the page behind it loads. If that window closes, the next operations continue in the page behind it. If it is still open after that page has loaded, they work in the window.

If the browser stops responding, the step fails a few seconds after the timeout of the operation.

## Outputs

A step publishes the top-level properties of each `extract` schema, and `downloads`. Read them as `${steps.<id>.outputs.<name>}`. `dagu validate` and the DAG editor warn about a name that the step does not publish.

`downloads` is a JSON array with the absolute paths of the files that the step saved, in the order in which they finished. It includes files from before an `ask`, and is empty when there are none. An item of a `foreach` has only its own files. A later step can pass `downloads` to a command, or to `files` of an `upload` or of `chat.completion`. An `extract` cannot list a property with this name.

When the step succeeds, its stdout is one JSON object with all outputs, so `output:` on the step works too.

The step log, on stderr, has one line for each operation:

```text
[start] goto "https://portal.vendor.com/billing" (completed, 0 tokens, 800ms)
[1/6] act "Type %user% into the email field" → fill xpath=/html[1]/body[1]/form[1]/input[1] %user% (cache-hit, 0 tokens, 300ms, via element)
[4/6] expect "text \"Invoices\"" → the page text contains "Invoices" (completed, 0 tokens, 0s, via exact)
[5/6] extract "The most recent invoice" → {"invoice_number":"INV-8812","total":412.5} (completed, 1204 tokens, 2.1s, via model)
```

`via element` is a replayed recording, `via model` is a model request, and `via exact` is a fixed check.

## Files {#screenshots-and-downloads}

Dagu saves the files of a step as [artifacts](/writing-workflows/artifacts) under `browser/<step id>/`. In a `foreach`, each item has its own folder under `browser/<step id>/items/`. A DAG with a browser step stores artifacts unless it sets `artifacts.enabled: false`.

With `artifacts.enabled: false`, Dagu saves no screenshots, a `screenshot` operation fails, and the browser refuses downloads.

### Screenshots

| `screenshots` | Dagu saves a screenshot |
| --- | --- |
| `on_failure` (default) | when the step fails, and when an `extract` finds nothing |
| `final` | as with `on_failure`, and at the end of a successful step |
| `each` | as with `final`, and after every operation |
| `never` | only for a `screenshot` operation |

### Downloads

Dagu saves downloads in the folder `downloads`, with the names that the site suggests. Only an `act` or a `goto` can start a download. After each operation, Dagu waits until the running downloads have finished.

A download can take as long as the longest `timeout` of the `act` and `goto` operations so far. For a large export, set a longer `timeout` on the `act` that starts it. A download that is canceled or takes too long fails the step.

At the end of the step and before an `ask`, Dagu waits up to three seconds for a download to begin. If the site prepares a file for longer, add a `wait` after the `act`.

## Dialogs

Dagu answers every JavaScript dialog, so a dialog never blocks the page. It accepts `alert` and `beforeunload`, and answers `prompt` with its default text. `on_confirm` sets the answer to `confirm`:

| `on_confirm` | Effect |
| --- | --- |
| `accept` (default) | Dagu accepts the dialog. |
| `dismiss` | Dagu cancels the dialog, and the step continues. |
| `fail` | Dagu cancels the dialog, and the operation fails with its message. |

The step log and the **Agent** tab show each dialog and its answer.

## Recordings

[Replay Cache](/step-types/browser#replay-cache) explains recordings. These are the exact rules.

### When a Recording Fits

- The position of the operation, its instruction, and the URL of the page must match. In the URL, Dagu ignores the query, the fragment, and record IDs.
- A record ID is a part of the path with only digits, such as `4812`, or with letters and at least two digits, such as `C-100231`. A version such as `v2` is not one.
- A recording that types the record ID from its own URL is used only for that record.
- The recorded element must be visible and have the same role and name. If other elements look the same, such as a Delete button in each row of a list, the text of the row must also match. For a dropdown, the recorded option must still exist.
- After a change of the layout, a replay can still use a wrong element. Check the result with an `expect`.
- If the page already shows the value of a variable, the recorded action does not use the variable. Such a recording fits only while the variable has the same value. To compare it, the recording keeps a salted digest of the value, not the value. Name only the variables in an instruction that its action types or selects.

### When Recordings Are Kept

- Dagu saves new recordings when the whole step succeeds, also with `ai: every_run`. With the [write gate](#write-gate), it also saves them when a rehearsal stops at a write.
- Some actions leave no recording, for example a click that loads a new page at once. The model then performs them on every run, and with `ai: never` the step fails.
- If an operation fails on the page after a replay, Dagu drops the recordings that this run replayed. With `ai: never`, the next run then fails, because it has no recording.
- Dagu keeps them if the cause is the model, the browser, a download, an `ask`, a [refused page](#refused-pages), or a canceled run.
- With `ai: never`, a recording that does not fit fails the step, and Dagu keeps the recording. A later run with `on_miss` can replace it. The actions before the failure have already run on the page.

### Delete Recordings

- `dagu browser cache clear <dag>` deletes the recordings of a DAG. `--step <id>` limits this to one step.
- `DELETE /api/v1/dags/{fileName}/browser-cache` does the same in the REST API, with `?step=<id>` for one step.
- `dagu rm --history` also deletes them when it deletes the whole history of a DAG.

Each of these works only on the host that runs the command or the request.

## Write Gate

[Write Gate](/step-types/browser#write-gate) explains the modes and how to put a step behind the gate. These are the exact rules.

### Which Requests Are Writes {#writes}

A write is a request with any method except `GET`, `HEAD`, and `OPTIONS`, or a request under `writes` in the [write policy](#write-policy). The gate checks the requests of pages, frames, popups, and workers. The guide explains [what the gate misses](/step-types/browser#write-gate-misses).

These writes do not stop a rehearsal, and do not fail a step in the modes `record` and `ask`:

- Sign-ins that the write policy lists. The gate sends them.
- Background requests that belong to analytics or error reports. The gate blocks them. They are beacons, CSP reports, known services such as Google Analytics and Sentry, and hosts under `noise_hosts` in the write policy.
- Writes that a script of the page sends to another site, if the write policy does not name the host. The gate blocks them.

The gate cannot see what a page sends over a WebSocket or WebTransport connection, so it refuses these connections. A site that needs them does not work behind the gate. For a WebSocket that it cannot refuse, the step log has the line `write_gate unseen`. A rehearsal is then not reliable for this site.

### Rehearsal

A rehearsal stops after the first operation that sends a write. The step ends with the status **Partially Succeeded**, so the steps that depend on it still run. Dagu saves a screenshot of the page unless `screenshots` is `never`.

### The Report

In every mode except `off`, the step saves the file `write-gate.json` with its artifacts:

| Field | Content |
| --- | --- |
| `mode` | The mode of the gate. |
| `stopped_at` | Index in `do` of the operation that stopped the step. The first is `0`. |
| `would_send` | The write that stopped the step. |
| `not_run` | Indexes of the operations that did not run. |
| `writes` | Every write that the gate decided, with its method, URL, signature, field names, and the start of its body. |
| `rehearsable` | `false` when the gate saw a WebSocket that it cannot check. |

The step log and the **Agent** tab also show each write.

In the file, Dagu hides secrets and the values of fields for passwords, tokens, or one-time codes.

### Commit Points

A commit point is one operation together with one kind of write that it sends. You approve commit points, not single requests. Dagu creates one when it blocks a write of an `act` or of an `upload` with `into`. The export of a [browser session](/getting-started/cli#browser-session-export) with a write gate creates them too. A write of any other operation, such as a `goto`, cannot be approved.

- **The operation** is identified by its position, its instruction, and the URL of the page. Here, record IDs in the URL count, so an approval for one record does not apply to another.
- **The write** is identified by its signature: the method, the URL with its numbers and IDs replaced, and the names of the query parameters and of the fields in the body. `POST https://books.example.com/api/deals? {amount}` is an example.

Values are not part of the signature, so one approval covers every amount. There are two exceptions, because their values name the action: `__EVENTTARGET` in ASP.NET forms and `operationName` in GraphQL.

These commands manage the commit points of the DAG `books`:

```bash
dagu browser writes list books
dagu browser writes approve books --step enter_deal
dagu browser writes approve books --from-dag books-trial
dagu browser writes revoke books --step enter_deal
```

- `--signature` limits `approve` and `revoke` to one kind of write.
- `--from-dag` copies the commit points of another DAG to the steps with the same name and approves them. Use it when you rehearse a copy of the DAG.

Commit points stay on the host that ran the step. `dagu browser cache clear` does not delete them.

### `record` Mode {#record}

An operation sends only the writes of its approved commit points. An approved `act` does not ask the model. It repeats the actions that it performed when Dagu created the commit point, with the current values of its variables. If these actions no longer fit the page, the step fails.

Any other write is blocked, and the step fails with `write_blocked`. Dagu creates a commit point for it. A step that saves several times therefore needs one run and one approval for each save.

### `ask` Mode {#write-gate-ask}

`ask` works like `record`. In addition, the step waits before each operation that has a commit point. The **Agent** tab shows what the operation is about to send, a screenshot, and the content of the form.

| Answer | Effect |
| --- | --- |
| **Allow once** | The operation runs and sends its writes. |
| **Allow for this Dagu session** | The same, and Dagu approves the commit point for the mode `record`. |
| **Reject** | The step fails. |
| `skip`, only in the REST API | The operation and the ones after it do not run. The step and the steps that depend on it are skipped. |

To skip, send `{"decision": "skip"}` to `POST /api/v1/dag-runs/{name}/{dagRunId}/steps/{stepName}/agent-interactions/{interactionId}/respond`.

The browser waits up to four hours for the answer. `ask` does not work on Windows.

### Minimum Mode of a Host {#write-gate-host}

The host setting `browser.write_gate`, or `DAGU_BROWSER_WRITE_GATE`, sets the least strict mode for every browser on the host, also for [browser sessions](/step-types/browser#building-a-step-in-a-browser-session). A step can only choose a stricter one. From the least to the most strict, the modes are `off`, `record`, `ask`, and `rehearse`.

### Write Policy

A write policy is a YAML or JSON file that names requests with special treatment. The host setting `browser.write_policy`, or `DAGU_BROWSER_WRITE_POLICY`, is its path:

```yaml
sign_in:
  - host: login.example.com
    path: /session
    secret: PORTAL_PASSWORD
writes:
  - host: books.example.com
    path: /deals/delete*
noise_hosts:
  - "*.hotjar.com"
```

| Key | Description |
| --- | --- |
| `sign_in` | Sign-ins that the gate sends in every mode. With `secret`, the gate sends the request only if its body contains the value of that secret. `secret` names a secret of the DAG or an environment variable of Dagu. If it has no value, Dagu ignores the rule. |
| `writes` | Requests that count as writes, whatever their method. |
| `noise_hosts` | Hosts whose writes are blocked but do not stop the step. |

Only a `sign_in` rule can have `secret`. `host` is a host name, `*.example.com` for its subdomains, or `*` for every host. `path` is an exact path, or the start of a path followed by `*`. Without `path`, the rule applies to every path.

A browser session does not read this setting. Give it the file with `dagu browser session open --write-policy`.

## Shared Browsers

[Use One Browser in Several Steps](/step-types/browser#shared-browsers) shows how to use `share`. These are the exact rules.

- **Turns:** One step at a time uses the browser. The others wait, and their **Agent** tab shows `Waiting for step "..." to finish with the browser shared as "..."`. `share` does not set the order of the steps. `depends` does.
- **Same options:** The steps must have the same values for `headless`, `executable`, `viewport`, `proxy`, `profile`, `client_certificates`, and `write_gate`. Every other option can differ.
- **After a failure:** A failed step leaves the browser open for the next step and for its own retry. If the browser no longer responds, the next step starts a new one.
- **During an `ask`:** The step that waits keeps its browser. The next step with the same `share` starts a new one.
- **End of the run:** The browser closes when the run ends or when the whole run waits for a person. A retry of the run starts a new browser.
- **Profile:** The browser holds its profile until it closes. Another step of the run that sets this profile must also set the `share`. Otherwise, it fails.
- **Part of a workflow:** With `dagu start --only`, the step starts with a new browser, on its `url` or on a blank page. With `--reuse-from`, Dagu also runs every step that shares a browser with a step that runs.

### Share in a `foreach` {#share-scope}

A `foreach` runs up to `max_concurrent` items at the same time. Each of these places is a lane, and a lane runs its items one after another. With `share_scope: lane`, each lane has its own browser, which stays open for the next item. With the default, `run`, all items take turns in one browser.

This `foreach` uses four browsers:

```yaml
- id: enter
  foreach:
    items: ${steps.list.outputs.orders}
    max_concurrent: 4
    steps:
      - id: add
        action: browser.run
        with:
          url: https://orders.example.com
          browser: {share: desk, share_scope: lane}
          do:
            - act: Click the New order button
```

- **Sign-in:** Each lane signs in for itself, in the body of the `foreach`. A step before the `foreach` cannot do it, because it has a different browser, even with the same `share`. Give the sign-in operations a `when`, so that they run only for the first item of a lane.
- **End:** The browsers close when the `foreach` ends. Two `foreach` steps never share a browser.
- **Limit:** If [`browser.max_open`](#limiting-open-browsers) is lower than `max_concurrent`, only that many items run at a time. In a nested `foreach`, the outer lanes divide the limit.
- **Other options:** `lane` needs `share`. It does not work with `profile`, because only one browser at a time can use a profile. Outside a `foreach`, it means the same as `run`.

## Refused Pages

A page counts as refused in these cases:

- The site answers with a bot check from Cloudflare or AWS WAF.
- The page shows a reCAPTCHA, an hCaptcha, or a Cloudflare Turnstile. An invisible reCAPTCHA does not count.
- The site answers `403 Forbidden` or `429 Too Many Requests`.

An `act`, `upload`, `expect`, or `extract` on a refused page fails and names the reason:

```text
do[1] extract failed: shop.example.com answered with a Cloudflare bot check (HTTP 403) in place of the page
```

`goto`, `wait`, `screenshot`, and `ask` still run. An operation with a `when` that holds also runs, except an `extract`. A step that ends on a refused page fails. The step log and the error of the step name the refusal.

### Pass a Bot Check

Checks from Cloudflare, Turnstile, and AWS WAF can pass without a person. Dagu waits up to ten seconds for this. A reCAPTCHA, an hCaptcha, or an AWS WAF CAPTCHA needs a person:

1. On the host that runs the step, open the site in a window, with a profile. Pass the check there:

   ```bash
   dagu browser session open https://shop.example.com --headed --profile shop
   ```

2. Close the session, so that the step can use the profile: `dagu browser session close SESSION_ID`.
3. Set `profile: shop` in the step.

The site decides how long this is valid, and can ask again. You do not need `headless: false` in the step, because Chrome looks the same to the site with and without a window.

### `403` and `429` {#http-403-429}

For `403`, check that the account can open the page and that the site accepts the network of the host. For `429`, run the step less often. If the site still refuses, ask its owner to allow the host, or use the API of the site.

## Client Certificates

Some sites require a TLS client certificate. Chrome takes it from the operating system, which can ask for a password each time. Give the certificate to Dagu instead, so that the step runs without a person:

```yaml
working_dir: .

secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY
  - name: PORTAL_CERT_PASSPHRASE
    provider: env
    key: PORTAL_CERT_PASSPHRASE

llm:
  provider: anthropic
  model: claude-sonnet-5

steps:
  - id: portal
    action: browser.run
    with:
      url: https://portal.example.com
      browser:
        client_certificates:
          - hosts: [portal.example.com, "*.corp.example.com"]
            pfx_file: certs/portal.p12
            passphrase: ${PORTAL_CERT_PASSPHRASE}
      do:
        - expect: {text: Dashboard}
```

A relative path starts at the working directory of the step. `working_dir: .` is the folder of the DAG file.

| Field | Description |
| --- | --- |
| `hosts` | Hosts that get the certificate: a host name, an IP address, `*.example.com` for subdomains, or `*` for every host. |
| `pfx_file` | PKCS#12 file (`.pfx` or `.p12`) with the certificate, its private key, and optionally its chain. |
| `passphrase` | Passphrase of `pfx_file`. Take it from a secret. |
| `passphrase_file` | File with the passphrase, in place of `passphrase`. |
| `cert_file`, `key_file` | PEM certificate with its chain, and its private key without encryption. Use them in place of `pfx_file`. |
| `ca_file` | PEM file with additional authorities for the certificates of servers. Dagu can trust them for other hosts too. To limit them to some hosts, use [`trusted_cas`](#trusted-certificate-authorities). |

If several entries match a host, Dagu uses the first one.

To use a certificate for every browser on a host, also for browser sessions, set it in the Dagu config. The entries of a step come before these:

```yaml
browser:
  client_certificates:
    - hosts: ["*.corp.example.com"]
      pfx_file: /etc/dagu/certs/device.p12
      passphrase_file: /etc/dagu/certs/device.passphrase
```

- **Errors:** If Dagu cannot read a certificate, the step fails before the browser starts. The error names the entry, but never shows the passphrase. If a site rejects a certificate, the operation fails with the reason. The step log names each host that received a certificate.
- **Proxy:** Dagu presents certificates through a proxy on the host. It connects through `with.browser.proxy`, or else through the proxy settings of the system. `with.browser.proxy` must then have the form `[scheme://]host[:port]`, with the scheme `http`, `https`, or `socks5`. A site that needs a certificate cannot be reached through a proxy that asks for a password, or when a Chrome policy sets the proxy.
- **Other sites:** On other sites, Dagu keeps Chrome from asking for a certificate, because nobody could answer. The host setting [`browser.guard_client_certificates`](/server-admin/reference#browser-certificate-trust) controls this.
- **`localhost`:** `*` in `hosts` does not match `localhost`, loopback, and link-local addresses. Name such a host in an entry of its own.
- **Other users of the host:** While the browser is open, every program on the host can use its certificates. Use them only on a host whose users you trust.

## Trusted Certificate Authorities

If the certificate of a site comes from a private certificate authority (CA), add the certificate of that CA to `config.yaml` on the host that runs the browser:

```yaml
browser:
  trusted_cas:
    - hosts: [portal.example.com]
      ca_file: /etc/dagu/certs/company-ca.pem
```

- `ca_file` is a PEM file with the certificates of CAs, or with the self-signed certificate of a site. It must not contain a private key. Convert a DER certificate to PEM first.
- `hosts` takes the same forms as for [client certificates](#client-certificates), without a scheme, port, or path. Add the hosts of a sign-in page too. If several entries match a host, Dagu trusts all of them.

This setting only makes Dagu trust the site. If the site also needs a client certificate or a sign-in, set that up separately.

The setting applies to all browser steps and sessions on the host. Restart Dagu after a change. Browsers that are already open keep the old setting, so keep old files until their runs end.

To test the connection, open a session. This needs no model. If the host has a client certificate for the site, opening it can already sign you in:

```bash
dagu browser session open https://portal.example.com/ --idle-timeout 2m
```

Check `url`, `title`, `warnings`, and [`tls_verified`](/getting-started/cli#browser-session-open) in the result. Then close the session with the `id` from the result:

```bash
dagu browser session close SESSION_ID --force
```

## Model

A step uses the `llm` block of the DAG. `with.llm` replaces that block for one step:

```yaml
steps:
  - id: prices
    action: browser.extract
    with:
      llm:
        provider: openrouter
        model: deepseek/deepseek-v4-flash
      url: https://shop.example.com
      instruction: All product names and prices
      schema:
        type: object
        properties:
          products: { type: array }
```

`model` can be a list. When a model gives an answer that Dagu cannot use, Dagu asks it once more, and then the next model of the list. The step log shows each rejected answer.

Some models always answer that no element matches, also when the element is on the page. If an `act` fails with this message, try another model.

## Host Settings

The [Dagu config reference](/server-admin/reference#browser) lists every setting. A DAG cannot weaken them.

### Chrome's Sandbox {#chrome-sandbox}

Chrome isolates web pages from the host with a sandbox of its own. It does not work everywhere:

- **In a container,** it needs a seccomp profile that allows user namespaces. The [Compose setup](/server-admin/deployment/docker-images#browser-steps) of the `dev` image has one.
- **As root on Linux, or when the variable `CI` is set,** the browser would run without its sandbox. The step fails instead.

If you cannot change this, turn the sandbox off with `browser.sandbox: false` in the Dagu config, or with `DAGU_BROWSER_SANDBOX=false`. A page that exploits a flaw in Chrome then has the permissions of Dagu. In the images of Dagu, this includes `sudo`. Turn it off only if you trust every site that the browser opens.

### Limiting Open Browsers

`browser.max_open`, or `DAGU_BROWSER_MAX_OPEN`, limits how many browsers are open on the host at once. `0`, the default, means no limit.

The limit counts the browsers of running steps, of steps that wait for a person, and of browser sessions. When it is reached, a step waits until a browser closes, for as long as the timeout of the step allows. The **Agent** tab shows `Waiting for another browser to close`.

A run can fill the limit with its own [shared browsers](#shared-browsers), which stay open until the run ends. A step of that run that needs one more browser then fails at once.

## Errors

When an operation fails, look at the screenshot in the **Agent** tab first. An error counts operations from 0, so `do[1]` is the second one. The step log shows the same operation as `[2/3]`.

### The Browser Does Not Start

| Error | Cause | What to do |
| --- | --- | --- |
| `Chrome installation not found; set CHROME_PATH` | The host has no Chrome or Chromium. | Install it, set `CHROME_PATH` or `executable`, or use the `dev` image. |
| `the browser sandbox is on, but the browser runtime turns it off because CI is set` or `when running as root` | Chrome's sandbox does not work here. | Run Dagu as a normal user and without `CI`. See [Chrome's Sandbox](#chrome-sandbox). |
| `Chrome exited before its debugging port was ready` | On Linux, usually the sandbox could not start. | Use the Compose setup of the `dev` image. See [Chrome's Sandbox](#chrome-sandbox). |
| `browser actions need a model for do[N] ...` | The operation needs a model, and there is no `llm` block. | Add `llm` to the DAG or `with.llm` to the step. If all operations have a recording, set `ai: never`. |
| `browser profile "..." is held by DAG run ..., which is waiting for input` | A run that waits for a person uses the profile. | Answer or stop that run. |
| `browser profile "..." is held by browser session ...` | A browser session uses the profile. | Close the session with the command in the message. |
| `browser profile "..." is held by the browser shared as "..." in this run` | A shared browser of the run uses the profile. | Set the same `share` in this step, or use another profile. |
| `browser.share "...": step "..." started the shared browser with other browser settings` | Steps with the same `share` have different options. | Give them the [same options](#shared-browsers). |
| `browser.max_open allows N open browsers, and this run keeps M open ...` | Shared browsers of the run fill the limit. | Raise `browser.max_open`, or set the `share` of one of these browsers. |

### Actions and Checks

| Error | Cause | What to do |
| --- | --- | --- |
| `the model (...) answered that no element on the page matches the instruction` | The element is not on the page, or the model gives this answer to every request. | Reword the instruction or open the right page first. If the element is there, try another [model](#model). |
| `act did not complete: ...` | The action failed. The message has the reason. | Make the instruction more specific, or add a `wait` before it. |
| `act did not complete: the select ... offers no option "..."` | The dropdown does not have this option. The message lists up to 15 that it has. | Correct the instruction or the value of the variable. |
| `the act cannot run without AI: ...` | With `ai: never`, there is no recording on this host, or it does not fit the page. | Run the step with `on_miss` once, and then use `never` again. |
| `warning: ... not replayed: its recording does nothing with %name%` | The recorded action does not use the variable, and its value has changed. | Remove variables from the instruction that the action does not use. See [Recordings](#recordings). |
| `expectation not met: ...` | The condition of an `expect` did not hold. | Correct the `act` before it. If the page needs more time, raise `within` or `timeout`. |
| `selector "..." did not appear within ...` | The element of a `wait` did not become visible. | Check the selector, or raise `timeout`. |
| `confirm dialog "..." was not expected` | The page opened a confirm dialog, and `on_confirm` is `fail`. | Check the `act` that opened it. If the step should confirm, set `on_confirm: accept`. |
| `the browser did not respond within ...` | The page stopped responding. | Raise `timeout` if the page is slow. |
| `... the page read is a window that the page "..." opened ...` | A window stayed open in front of the page. | Look at `NN-failure-opener.png` in the artifacts, which shows the page behind it. |
| `... is outside browser.allowed_domains` or `the page navigated away` | The page moved to a host that is not allowed. | Add the host to `allowed_domains`, or correct the instruction. |

### Variables and Outputs

| Error | Cause | What to do |
| --- | --- | --- |
| `contains the value of secret ...` | An instruction, an `into`, a `next`, a statement, or the prompt of an `ask` contains a secret. | Remove it. In an `act` or a `next`, pass the secret in `variables` and write `%name%`. |
| `act references %name%, which is not in with.variables or an earlier ask` | The variable does not exist. | Correct the name, or add it to `variables`. |
| `the instruction uses %name%, but the ask that sets it did not run` | `when` skipped the `ask`. | Give the `act` the same `when`. |
| A field contains `0-11` in place of an address | The field has no `format: uri`. | See [The Address of a Link](#link-addresses). |
| `output "downloads" is reserved for the files the step downloads` | A schema lists a property `downloads`. | Rename the property. |
| `extract pages collects the items of the schema's top-level array properties, and the schema lists none` | An `extract` with `pages` has no list. | Put the list in a top-level property with `type: array`. |

### Downloads and Uploads

| Error | Cause | What to do |
| --- | --- | --- |
| `download of ... did not finish within ...` | The download took too long. | Raise the `timeout` of the `act` that starts it. |
| `the page has N file inputs; with into, say which one to use` | An `upload` without `into` found several file inputs. | Name one with `into`. |
| `clicking the element opened no file picker, and no single file input is near it` | The element of `into` does not lead to a file input. | Name the button that opens the picker. If it is in a menu, open the menu with an `act` first. |
| `the file input takes one file, and the upload gives N` | The page accepts one file at a time. | Use one `upload` for each file, or `foreach`. |
| `files lists "..." without a path` | The attachment was not saved. | Set `save_attachments: true` in the `mail.search` step. |

### Sites and Certificates

| Error | Cause | What to do |
| --- | --- | --- |
| `... answered with a ... bot check ...` or `... shows a reCAPTCHA challenge ...` | The site shows a bot check. | See [Pass a Bot Check](#pass-a-bot-check). |
| `... refused the page (HTTP 403 Forbidden)` or `(HTTP 429 Too Many Requests)` | The site does not allow the account, the network, or this many requests. | See [`403` and `429`](#http-403-429). |
| `... asks for a TLS client certificate, and none is configured for it` | The site needs a client certificate. | Add one for this host. See [Client Certificates](#client-certificates). |
| `... rejected the client certificate ...` | The site does not accept the certificate. | Check that it is the right one, and that it is not expired or revoked. |
| `with.browser.client_certificates[0]: ... passphrase` | The passphrase does not open the file. | Check the secret and the file. |
| `... presented a server certificate that is not trusted (...)` | Dagu cannot verify the certificate of the site. The message has the reason. | Check the dates and the host name of the certificate. For a private authority, add [`trusted_cas`](#trusted-certificate-authorities). |

### Write Gate and Windows

| Error | Cause | What to do |
| --- | --- | --- |
| `write_blocked: the write gate blocked ...` | The operation sent a write without an approval. The site did not receive it. | Check the write in the step log. If it is right, [approve it](#commit-points). |
| `ask operations are not supported on Windows` | An `ask` ran on Windows. | Sign in with a [browser session](#ask), or run the step on Linux or macOS. |
| `write_gate ask is not supported on Windows` | The mode does not work on Windows. | Run the step on Linux or macOS. |
