---
description: How YAML, Dagu, and the shell each read quotes, dollar signs, and backslashes in a workflow, and how to pass untrusted values safely.
---

# Quoting and Escaping

A `$` in workflow YAML can be read by three layers in turn, and each one treats quotes differently. This page owns how quoting and escaping work across those layers. The reference forms themselves are listed on [Variables Reference](/writing-workflows/template-variables).

```mermaid
flowchart LR
    Y["1. YAML parser<br/>removes quote delimiters"] --> D["2. Dagu<br/>resolves ${env.X}, ${params.x}"]
    D --> S["3. Shell or program<br/>expands $X, $(cmd)"]
```

1. The YAML parser reads the file and strips the quotes that delimit a scalar.
2. Dagu resolves its own references, such as `${env.FOO}` or `${params.name}`, in fields that support them.
3. The shell, interpreter, or action that receives the text interprets what is left.

## Quick Reference

Assuming `FOO=bar`:

| Authored YAML | Who resolves the reference | Output |
| --- | --- | --- |
| `run: 'printf "%s\n" "${FOO}"'` | The shell. YAML removed the outer quotes. | `bar` |
| `run: printf '%s\n' '${FOO}'` | Nobody. Shell single quotes keep it. | `${FOO}` |
| `run: printf '%s\n' '${env.FOO}'` | Dagu, before the shell runs | `bar` |
| `run: printf '%s\n' '\${env.FOO}'` | Nobody. The backslash stops Dagu, and the quotes stop the shell. | `${env.FOO}` |
| `js.run` with `script: 'return "${env.FOO}";'` | Nobody. Dagu does not resolve `js.run` scripts. | `${env.FOO}` |

The rule behind every row: **shell quotes never stop Dagu-owned references.** `${env.FOO}`, `${params.name}`, `${steps.build.outputs.image}`, and `${context.run.id}` resolve wherever they appear in a value-resolved field. Only a backslash stops them.

## YAML Quotes Are Removed

YAML parses the workflow before Dagu sees it, so quotes that delimit a scalar are not part of the value.

```yaml
env:
  - FOO: bar
  - COPY: '${FOO}'
```

Dagu receives `${FOO}` without the quotes. Root `env` expands unqualified variables, so `COPY` becomes `bar`.

```yaml
steps:
  - id: yaml_quotes
    run: 'printf "%s\n" "${FOO}"'
```

Here too the outer single quotes are YAML syntax. The shell receives `printf "%s\n" "${FOO}"` and expands `FOO`.

## Quotes That Reach Dagu

A reference counts as single-quoted only when the quote characters are still in the text after YAML parsing. Unqualified `$NAME` and `${NAME}` inside such quotes are left alone.

`log.write` is a non-shell action whose `message` expands unqualified variables:

```yaml
env:
  - FOO: bar

steps:
  - id: retained_quotes
    action: log.write
    with:
      message: "literal '${FOO}'"
```

YAML removes the outer double quotes but keeps the inner single quotes, so Dagu leaves `${FOO}` alone and the step writes `literal '${FOO}'`.

In `run`, Dagu already leaves unqualified variables to the shell, and the shell's own quoting decides:

```yaml
steps:
  - id: shell_quotes
    run: printf '%s\n' '${FOO}'
```

The shell prints the literal text `${FOO}`. A Dagu-owned reference behaves differently, because Dagu resolves it before the shell sees the quotes:

```yaml
env:
  - FOO: bar

steps:
  - id: dagu_reference
    run: printf '%s\n' '${env.FOO}'
```

The shell receives `printf '%s\n' 'bar'` and prints `bar`.

## Escaping a Dagu Reference

Put a backslash before the `$` to keep Dagu from resolving a reference. Dagu removes the backslash and passes the rest on.

```yaml
steps:
  - id: literal_reference
    run: printf '%s\n' '\${env.FOO}'
```

The shell receives `printf '%s\n' '${env.FOO}'`, and its single quotes keep the text literal, so the step prints `${env.FOO}`.

- **Non-shell fields**: `\${params.name}` is enough to produce the text `${params.name}`.
- **Shell-backed fields**: escape the reference for Dagu, and also quote or escape it for the shell.
- **YAML double-quoted scalars**: write `\\${params.name}` so that Dagu receives `\${params.name}`. Plain, single-quoted, and block scalars keep the backslash as written.

An even number of backslashes is not an escape: Dagu resolves the reference and removes no backslash.

## Single-Quoted Text in Shell Commands

In a local `run` command for a POSIX or Nix shell, Dagu handles a bare `"${NAME}"` by where it sits:

- **Unquoted or in double quotes**: the shell expands it from the step environment. Dagu leaves it as written.
- **Inside single quotes or a here-document body**, where the shell would never expand it: Dagu fills in the value and escapes any apostrophe, so a JSON body stays valid.
- **Secrets** are never written into the command text. To put one in a single-quoted body, close the quotes around it so the shell expands it.

```yaml
env:
  - NAME: widget

secrets:
  - name: TOKEN
    provider: env
    key: API_TOKEN

steps:
  - id: post
    run: |
      curl -d '{"name":"${NAME}","token":"'"${TOKEN}"'"}' https://api.example.com/items
```

Dagu fills in `NAME` inside the JSON body. The shell expands `TOKEN` between the closed and reopened single quotes.

## Inserted Values Are Not Escaped {#quoting-does-not-sanitize-inserted-values}

Dagu inserts a resolved value as written. It does not shell-escape, JSON-escape, or URL-escape it, and wrapping the reference in shell quotes does not make arbitrary text safe: a value that contains a matching quote ends the quoted span.

When a value must be treated strictly as data, put it in the environment and let the shell expand it inside double quotes:

```yaml
env:
  - MESSAGE: ${MESSAGE}

steps:
  - id: print_message
    run: printf '%s\n' "$MESSAGE"
```

For actions that take separate arguments, such as `action: exec` with `with.args`, pass the value as its own argument.

### Model Output in Shell Commands

A model's reply can contain whatever text the model read, such as a bug report or a web page, so treat it as untrusted. No way of writing it into `run` is safe:

| Written in `run` as | An apostrophe | A quote that closes the span | `$(...)` or backticks |
| --- | --- | --- | --- |
| `'${triage.output.summary}'` | Breaks the step | Runs as code | Stays text |
| `"${triage.output.summary}"` | Stays text | Stays text | Runs as code |
| `"Summary: ${triage.output.summary}"` | Stays text | Runs as code | Runs as code |
| `${triage.output.summary}` | Breaks the step | Runs as code | Runs as code |

Pass it through `env` and read it from the environment:

```yaml
steps:
  - id: triage
    action: harness.run
    with:
      provider: codex
      prompt: Summarize the bug report in REPORT.md. Return JSON with a summary field.
    output_schema:
      type: object
      required: [summary]
      properties:
        summary: { type: string }

  - id: page
    depends: [triage]
    env:
      - SUMMARY: ${triage.output.summary}
    run: ./page.sh "$SUMMARY"
```

How to read the variable safely depends on what runs the command:

| The command runs in | Read it with | Because |
| --- | --- | --- |
| A POSIX or Nix shell on the local host | `"$SUMMARY"` | The shell expands it after parsing the command. |
| A container with a shell | `"$(printenv SUMMARY)"` | Dagu writes `$SUMMARY` into the command before the shell parses it, so `"$SUMMARY"` can run as code. |
| A container without a shell | `"$SUMMARY"` | No shell parses the command, so the value reaches the program as one argument. |
| Another shell or interpreter, such as `fish` or `shell: python3` | The language's API, such as `os.environ["SUMMARY"]` | Dagu writes `$SUMMARY` into the source before it runs. |

An environment variable cannot hold a NUL byte, so a value containing one fails the step. Pass such data in a file.

`dagu validate` warns when the output of a `harness.run`, `chat.completion`, or agent step is written into a shell command. It does not warn for a field that `output_schema` declares as `boolean`, `integer`, or `number`, or limits with `enum`.

## Scripts That Need No Escaping

[`js.run`](/step-types/js) passes `with.script` to its sandbox as written. Dagu does not resolve references there and no shell parses it, so JavaScript template literals and `$` need no escaping. Workflow values enter through `with.input`, which Dagu resolves as usual.

```yaml
params:
  - name: name
    default: world

steps:
  - id: greet
    action: js.run
    with:
      input:
        name: ${params.name}
      script: |
        const price = "$5";
        return `Hello, ${input.name}. Tickets cost ${price}.`;
```

The step prints `Hello, world. Tickets cost $5.`

## Backslashes in Path Fields

In a field that holds a filesystem path, a backslash is part of the path, never an escape. A Windows path keeps its separator before a reference:

```yaml
params:
  - name: name
    default: prod

steps:
  - id: write_log
    action: file.write
    with:
      path: C:\out\${params.name}.log
      content: done
```

Dagu writes to `C:\out\prod.log`. In a path field every reference after a backslash resolves, no backslash is removed, and there is no way to write a literal `${...}`.

| Text in a path field | Result, with `${params.name}` = `prod` and `NAME` = `order-1.txt` |
| --- | --- |
| `C:\out\${params.name}.log` | `C:\out\prod.log` |
| `C:\done\${NAME}` | `C:\done\order-1.txt` |
| `C:\out\\${params.name}` | `C:\out\\prod` |

Every other field, including `run`, `env` values, and action inputs not listed below, keeps the backslash escape. A Windows path in such a field uses `/`, or `\\` before a reference.

::: details Which fields are path fields
Workflow fields: `dotenv` entries, root and step `working_dir`, step `stdin`, `stdout`, and `stderr` with their `artifact` paths, `output.<name>.path`, and `human.task` `with.artifacts`.

| Actions | Path inputs |
| --- | --- |
| `file.*` | `with.path`, `with.source`, `with.destination` |
| `archive.*`, `s3.*` | `with.source`, `with.destination` |
| `wait.file` | `with.path` |
| `template.render` | `with.output` |
| `http.request` | `with.output`, every value under `with.files` |
| `jq.filter`, `data.*` | `with.input` |
| `js.run` | `with.input_file` |
| `xlsx.*` | `with.path`, `with.input`, `with.output` |
| `postgres.*` | `with.output_file`, `with.import.input_file` |
| `sqlite.*` | `with.dsn`, `with.output_file`, `with.import.input_file` |
| `clickhouse.query` | `with.file`, `with.tls_ca` |
| `redis.*` | `with.script_file`, `with.tls_cert`, `with.tls_key`, `with.tls_ca` |
| `git.*` | `with.path`, `with.ssh_key_path` |
| `mail.*` | every entry of `with.attachments` |
| `kubernetes.run`, `k8s.run` | `with.kubeconfig` |
:::

## Related Pages

- [Variables Reference](/writing-workflows/template-variables): reference forms, timing, and precedence
- [Environment Variables](/writing-workflows/environment-variables): defining and importing variables
- [Secrets](/writing-workflows/secrets): values Dagu masks and never writes into commands
