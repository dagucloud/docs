---
description: How YAML, Dagu, and the shell each read quotes, dollar signs, and backslashes in a workflow, and how to pass untrusted values safely.
---

# Quoting and Escaping

In a workflow, three programs read a `$` one after the other: the YAML parser, Dagu, and the shell. Each one treats quotes in its own way. This page shows how to pass values to commands safely, and which quotes to use when a value does not arrive as you expect. For the references that you can write, see [Variables Reference](/writing-workflows/template-variables).

```mermaid
flowchart LR
    Y["1. YAML parser<br/>removes quote delimiters"] --> D["2. Dagu<br/>resolves ${env.X}, ${params.x}"]
    D --> S["3. Shell or program<br/>expands $X, $(cmd)"]
```

1. The YAML parser reads the file and removes the quotes around a whole value.
2. Dagu replaces its own references, such as `${env.FOO}` or `${params.name}`, with their values, in fields that support them.
3. The shell, interpreter, or action that gets the text reads what is left.

## Untrusted Values in Commands {#quoting-does-not-sanitize-inserted-values}

Dagu writes the value of a reference such as `${params.message}` into the command as it is. It does not escape the value for a shell, for JSON, or for a URL. Shell quotes around the reference do not make the value safe, because a quote in the value can end the quoted text, and the rest can run as code.

To pass a value as data, put it in an environment variable and let the shell expand it inside double quotes:

```yaml
params:
  - name: message
    default: hello

steps:
  - id: print_message
    env:
      - MESSAGE: ${params.message}
    run: printf '%s\n' "$MESSAGE"
```

This form is for a POSIX shell, such as `bash` or `sh`, or a Nix shell, on the host or in a sandbox. [Model Output in Shell Commands](#model-output-in-shell-commands) lists the forms for containers, SSH, and other shells.

For an action that takes separate arguments, such as `action: exec` with `with.args`, pass the value as an argument of its own.

## References in `run` {#quotes-that-reach-dagu}

How a reference in `run` is written decides whether Dagu or the shell fills it in. The table is for a POSIX shell, such as `bash` or `sh`, on the host. A Nix shell and a command in a [sandbox](/writing-workflows/sandbox/) work the same way. `FOO` is set to `bar` in the workflow's `env`:

| Written in `run` | Filled in by | Result |
| --- | --- | --- |
| `"${FOO}"` | The shell | `bar` |
| `'${FOO}'` | Nobody, because the shell expands nothing in single quotes | `${FOO}` |
| `'{"name":"${FOO}"}'` | Dagu | `{"name":"bar"}` |
| `'${env.FOO}'` | Dagu | `bar` |
| `'\${env.FOO}'` | Nobody. The backslash stops Dagu, and the single quotes stop the shell. | `${env.FOO}` |

- **References with a prefix**, such as `${env.FOO}`, `${params.name}`, `${steps.build.outputs.image}`, and `${context.run.id}`: Dagu fills them in before the shell starts, also in single quotes. Only a [backslash](#escaping-a-dagu-reference) stops it.
- **Plain names**, `$FOO` and `${FOO}`: Dagu leaves them to the shell, and the quoting rules of the shell apply.
- **Plain names in a JSON body**: inside single quotes or a here-document, Dagu fills in a name that has its own double quotes, `"${FOO}"`. It escapes the value, so the JSON stays valid. This works for variables that the workflow sets, not for those that exist only on the host. Text such as `"id-${FOO}"` stays as written. In a here-document, quote the delimiter, as in `<<'EOF'`. Without the quotes, the shell also reads the inserted value, and `$(...)` in it runs as code.

### Containers, SSH, and Other Shells

In a container, over SSH, or with any other `shell`, such as PowerShell, `fish`, or `python3`, Dagu also fills in plain names:

- Dagu fills in the variables that the workflow sets, secrets included. Any other name, such as `$HOME`, stays as written.
- Single quotes keep a name such as `'$FOO'` as written, but Dagu still fills in `"${FOO}"` in a JSON body.
- In a container without a `shell`, single quotes do not keep a name. Write `\$FOO` there.

A script that starts with a `#!` line and sets no `shell` follows the rules of the [default shell](/step-types/shell#configure-the-shell). When that is a POSIX shell, `$FOO` stays as text in the script, so read the variable in the language of the script.

### Secrets in `run` {#secrets-in-run}

A step on the host or in a sandbox gets its secrets as environment variables. Let the shell or the program read the variable. When Dagu fills in the name instead, the value becomes a part of the script.

`${env.TOKEN}` always puts the value into the script. For `$TOKEN` and `${TOKEN}`, it depends on where the command runs:

| The command runs in | Does Dagu write the value into the script? | Read the secret with |
| --- | --- | --- |
| A POSIX or Nix shell, on the host or in a sandbox | No, also not in a JSON body | `"$TOKEN"` |
| PowerShell, the default on Windows | Yes | `$env:TOKEN` |
| Another shell or interpreter, such as `shell: python3` | Yes | The language of the script, such as `os.environ["TOKEN"]`. In `fish`, use `"$(printenv TOKEN)"`. |
| A container | Yes | The program itself, or `"$(printenv TOKEN)"` in a POSIX `shell`. [Pass the secret to the container](#secrets-in-a-container) first. |
| A remote host, over SSH | Yes | No variable, because Dagu passes none to the host. Store the secret in a file on the host and read it there, for example with `"$(cat ~/.config/app/token)"`. |

Other users of the host can see the arguments of a running program. When a program can read the secret from its environment or from stdin, do not pass it as an argument.

#### Secrets in a JSON Body

In a POSIX shell, close the single quotes around the name of the secret, so that the shell expands it:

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
      printf '%s' '{"name":"${NAME}","token":"'"${TOKEN}"'"}' |
        curl -d @- https://api.example.com/items
```

Dagu fills in `NAME`, and the shell expands `TOKEN`. `printf` is a part of the shell and `curl` reads the body from stdin, so the value is not an argument of a program.

#### Secrets in a Container

A container does not get the secrets or the `env` of the workflow. Set the variable for the container:

| Container | Where to set it |
| --- | --- |
| A step with its own `container` | `TOKEN: ${env.TOKEN}` in the `env` of the step |
| A DAG-level `container` that steps share | `TOKEN: ${env.TOKEN}` in the `env` of the container |
| [`docker.run`](/step-types/docker) | `TOKEN=${env.TOKEN}` in the list `with.container.Env` |

## Model Output in Shell Commands

A model's reply can contain text that the model read, such as a bug report or a web page, so treat it as untrusted. Pass it through `env`:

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

The form `"$SUMMARY"` is for a POSIX or Nix shell on the host or in a sandbox. Elsewhere, Dagu writes the value of `$SUMMARY` into the command, where a shell or an interpreter can run it as code. Use these forms there:

| The command runs in | Read the variable with | Reason |
| --- | --- | --- |
| PowerShell | `$env:SUMMARY` | PowerShell reads the variable while the script runs. |
| `cmd` | No form is safe for free text. Use PowerShell. | `cmd` replaces `%SUMMARY%` before it reads the command. |
| `fish` | `"$(printenv SUMMARY)"` | `printenv` reads the variable while the script runs. |
| Another interpreter, such as `shell: python3` | The language of the script, such as `os.environ["SUMMARY"]` | The program reads the variable while it runs. |
| A step with its own `container` and a POSIX `shell` | `"$(printenv SUMMARY)"` | The container gets the `env` of the step. |
| `docker.run` with a POSIX `shell` | `"$(printenv SUMMARY)"`, with `SUMMARY=${env.SUMMARY}` in `with.container.Env` | The container gets only the variables in `with.container.Env`. |
| A DAG-level `container` with a `shell` | No form is safe for free text. Give the step its own `container`. | The shared container does not get the `env` of a step. |
| Any container without a `shell` | `"$SUMMARY"` | No shell reads the command. The value is one argument of the program. |
| A remote host, over SSH | No form is safe for free text. Write the text to a file and copy it with [`sftp.upload`](/step-types/sftp), or use only a field that `output_schema` limits, such as with `enum`. | Dagu passes no variables to the host. |

An environment variable cannot hold a NUL byte, so a value that contains one fails the step. Pass such data in a file.

Do not write the reply into `run` with a reference. It can fail the step or run as code:

| Written in `run` | What goes wrong |
| --- | --- |
| `'${triage.output.summary}'` | An apostrophe ends the quotes. The step fails, or the text after the apostrophe runs as code. |
| `"${triage.output.summary}"` | `$(...)` and backticks run as code. |
| `"Summary: ${triage.output.summary}"` | A double quote ends the quotes, and the text after it can run as code. `$(...)` and backticks run as code too. |
| `${triage.output.summary}` | The shell reads the whole reply as code. An apostrophe alone fails the step. |

`dagu validate` warns when the output of a `harness.run`, `chat.completion`, or agent step is written into a shell command. It does not warn for a field that `output_schema` declares as `boolean`, `integer`, or `number`, or limits with `enum`.

## YAML Quotes Are Removed

YAML reads the workflow before Dagu does. Quotes around a whole value belong to YAML, and are not a part of the value.

```yaml
env:
  - FOO: bar
  - COPY: '${FOO}'
```

Dagu receives `${FOO}` without the quotes. In root `env`, Dagu fills in plain names, so `COPY` becomes `bar`.

```yaml
steps:
  - id: yaml_quotes
    run: 'printf "%s\n" "${FOO}"'
```

Here too the outer single quotes are YAML syntax. The shell receives `printf "%s\n" "${FOO}"` and expands `FOO`.

## Quotes in Fields Without a Shell

Some fields, such as the `message` of `log.write`, are not read by a shell. Dagu fills in plain names there itself, except inside single quotes that are still in the text after YAML parsing:

```yaml
env:
  - FOO: bar

steps:
  - id: retained_quotes
    action: log.write
    with:
      message: "literal '${FOO}'"
```

YAML removes the outer double quotes and keeps the inner single quotes, so the step writes `literal '${FOO}'`. As in `run`, a name with its own double quotes, `"${FOO}"`, is filled in even there.

## Escaping a Dagu Reference

Put a backslash before the `$` to keep Dagu from resolving a reference. Dagu removes the backslash and passes the rest on.

```yaml
steps:
  - id: literal_reference
    run: printf '%s\n' '\${env.FOO}'
```

The shell receives `printf '%s\n' '${env.FOO}'`, and its single quotes keep the text literal, so the step prints `${env.FOO}`.

- **In a field that no shell reads**, `\${params.name}` is enough to get the text `${params.name}`.
- **In `run`** and other fields that a shell reads, the backslash stops only Dagu. Also quote or escape the text for the shell, as in the example.
- **Inside YAML double quotes**, write `\\${params.name}`, because YAML turns `\\` into one backslash. All other YAML forms keep the backslash as written.

An even number of backslashes is not an escape: Dagu replaces the reference and removes no backslash.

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
- [Secrets](/writing-workflows/secrets): values that Dagu masks
