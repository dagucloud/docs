---
description: Transform data between steps with js.run, a JavaScript function body in an embedded sandbox. No Node.js or other interpreter is needed on the host.
---

# JavaScript

`action: js.run` runs a JavaScript function body in an embedded sandbox and writes the returned value to stdout. No Node.js or other interpreter is needed on the host or on workers.

Use it to parse, filter, reshape, or compute values between steps, in place of `python -c`, Node heredocs, or `awk` and `sed` pipelines in `run:`. Keep `run:` for invoking CLIs and for work that needs the network, files, or environment variables. For a single path such as `.items[].id`, [`jq.filter`](/step-types/jq) is enough.

## Basic Usage

```yaml
steps:
  - id: links
    action: js.run
    with:
      input:
        html: '<a href="/docs">Docs</a> <a href="/blog">Blog</a> <a href="/docs">Docs</a>'
      script: |
        const urls = new Set();
        for (const m of input.html.matchAll(/href="([^"]+)"/g)) {
          urls.add(new URL(m[1], "https://example.com").href);
        }
        return [...urls];
    output: LINKS
```

stdout:

```json
[
  "https://example.com/docs",
  "https://example.com/blog"
]
```

The script is the body of an async function with one parameter, `input`. `return` publishes a value; `output: LINKS` captures it for later steps.

- The script is used as written. Dagu does not resolve `${...}` inside it, so JavaScript template literals and `$` need no escaping.
- A syntax error fails `dagu validate` and the editor before a run starts, naming the script line.

## Pass Input

Workflow values reach the script only through `input`. `with.input` takes any YAML value, and references in its strings resolve first:

```yaml
params:
  - NAME: Ada

steps:
  - id: greet
    action: js.run
    with:
      input:
        name: ${params.NAME}
        count: 3
      script: |
        return `Hello ${input.name}, ${input.count} times`;
```

stdout: `Hello Ada, 3 times`. Objects and lists arrive as JavaScript objects and arrays. Without `input` or `input_file`, `input` is `undefined`.

### Strings and JSON

A string `input` and the contents of `input_file` are read according to `format`:

| `format` | A string that holds a JSON object or array | Any other string |
| --- | --- | --- |
| `auto` (default) | Parsed into an object or array | Bound as a string |
| `text` | Bound as a string | Bound as a string |
| `json` | Parsed | Fails the step if it is not valid JSON |

Captured `output:` values are strings, so with `auto` one step's returned object is the next step's object:

```yaml
steps:
  - id: produce
    action: js.run
    with:
      script: |
        return {items: ["a", "b"], count: 2};
    output: DATA

  - id: consume
    depends: produce
    action: js.run
    with:
      input: ${DATA}
      script: |
        return input.items.map((item) => item + input.count);
```

Only a top-level string is parsed. String fields nested inside an `input` object stay strings.

### Read a File

`input_file` binds a file's contents. A relative path resolves against the step working directory. Pass an earlier step's stdout log for large payloads:

```yaml
working_dir: .

steps:
  - id: dump
    run: cat report.json

  - id: summarize
    depends: dump
    action: js.run
    with:
      input_file: ${dump.stdout}
      script: |
        return Object.keys(input).length;
```

## Output

| Returned value | stdout |
| --- | --- |
| `undefined`, or no `return` | Nothing. A notice goes to stderr. |
| A string | The string, followed by a newline. |
| Any other value | JSON with two-space indentation, followed by a newline. |

JSON follows JavaScript rules: `toJSON` is honored, a `Date` becomes an ISO string, and function and `undefined` properties are dropped.

`console.log`, `info`, `warn`, `error`, and `debug` write to stderr, so stdout holds only the returned value.

Fields of a returned object can be read with `${id.output.field}`:

```yaml
working_dir: .

steps:
  - id: range
    action: js.run
    with:
      input:
        days: 7
      script: |
        const end = new Date();
        const start = new Date(end.getTime() - input.days * 86400000);
        return {
          start: start.toISOString().slice(0, 10),
          end: end.toISOString().slice(0, 10),
        };
    output: RANGE

  - id: report
    depends: range
    run: ./report --from ${range.output.start} --to ${range.output.end}
```

## Sandbox

**Available:** the ECMAScript builtins, `URL`, `URLSearchParams`, `console`, and `await` for promises that settle without timers. A promise still pending when the body returns fails the step.

**Not available:** `require` and npm packages, ES modules, `fetch`, the filesystem, `process`, environment variables, and `setTimeout` or other timers. Each run compiles the script again, so steps share no state.

**Time zone:** `Date` local time uses `TZ` from the step's environment, the same value a command step receives. An empty or unknown `TZ` means UTC. Without `TZ`, the host's zone applies.

::: details Language level
The engine implements ECMAScript 5.1 in full and the ES2015 through ES2022 language.

- Syntax: `let` and `const`, arrow functions, template literals, classes with `extends`, getters, private fields, and static blocks, destructuring, spread and rest, default parameters, generators, `async` and `await`, optional chaining `?.`, nullish coalescing `??`, logical assignment, `**`, tagged templates, computed keys.
- Builtins: `Map`, `Set`, `WeakMap`, `Symbol`, `Proxy`, `Reflect`, `BigInt`, typed arrays and `ArrayBuffer`, `Promise.all` and `Promise.any`, `Object.entries`, `Object.fromEntries`, `Object.hasOwn`, `Array.prototype.flat`, `flatMap`, `at`, `findLast`, `includes`, `toSorted`, `with`, `String.prototype.padStart`, `replaceAll`, `matchAll`, and the ES2025 `Set` methods such as `union`.
- Regular expressions: named groups, lookbehind, and the `s`, `u`, and `y` flags.

Not implemented: `import`, `export`, and dynamic `import()`; `Object.groupBy`, `Map.groupBy`, `Promise.withResolvers`, `Array.fromAsync`, the regular expression `v` flag, `WeakRef`, `FinalizationRegistry`; and host APIs outside ECMAScript such as `Intl`, `structuredClone`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`.
:::

When a script needs Node.js built-in modules, files, the network, or environment variables, use the [`node-script@v1`](/dagu-actions/official/node-script) action. It runs the code on a pinned Node.js and installs no npm packages.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `script` | Yes | | JavaScript function body. `return` a value to publish it. |
| `input` | No | | Any YAML value, bound to `input`. Cannot be combined with `input_file`. |
| `input_file` | No | | File whose contents are bound to `input`. Cannot be combined with `input`. |
| `format` | No | `auto` | How string input is read: `auto`, `text`, or `json`. |
| `timeout` | No | Step `timeout`, else `60s` | Longest run time, as seconds (`30`) or a duration (`2m`). |

## Errors and Limits

Validation rejects a missing or empty `script`, both `input` and `input_file`, an unknown field (with a suggestion such as `did you mean "input_file"`), and a script that does not compile.

These fail when the step runs:

- An invalid `format` or `timeout`, a missing or unreadable `input_file`, invalid JSON under `format: json`, or `format: json` with an `input` that is not a string.
- A thrown error or rejected promise. The error names the exception and the script line, such as `js: TypeError: Cannot read property 'x' of null (script line 3)`, and the stack trace goes to stderr.
- A run longer than `timeout`: `js: timeout after 60s; raise with.timeout to allow longer scripts`. A step timeout or `dagu stop` interrupts the script too.

Memory use is not capped, so a script that allocates without bound can exhaust the process. The interrupt takes effect between JavaScript instructions, so a single long builtin call, such as a catastrophic regular expression, cannot be stopped early.
