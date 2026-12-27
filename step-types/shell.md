---
description: Run commands and scripts with run, choose the shell per DAG or per step, and start a program without a shell using action exec.
---

# Shell

`run:` executes a command or a script in a shell on the machine that runs the step. It is the default step type: a step with `run:` and no `action:` is a shell step.

Use [`action: exec`](#run-a-program-without-a-shell) when arguments must reach the program exactly as written, with no shell parsing. Use [Docker](/step-types/docker) to run the command in a container.

```mermaid
flowchart LR
  R["run:"] --> F{"Value shape"}
  F -->|"one line"| C["shell runs the line<br/>as one command"]
  F -->|"list"| L["one shell per entry,<br/>in order"]
  F -->|"several lines"| S{"First line is #!<br/>and no with.shell?"}
  S -->|yes| I["that interpreter<br/>runs the script"]
  S -->|no| T["shell runs<br/>the script"]
```

## Basic Usage

```yaml
steps:
  - id: hello
    run: echo "Hello from $(hostname)"
```

The shell receives the line as one command, so pipes, redirects, `$VAR`, and `$(...)` work as in a terminal. The step fails when the shell exits with a non-zero code. Stdout and stderr appear in the step log of the run.

## Run Several Commands {#running-commands}

A list runs its entries one after another. Each entry starts a new shell, and the step stops at the first entry that fails.

```yaml
working_dir: .

steps:
  - id: checks
    run:
      - ./scripts/lint.sh
      - ./scripts/test.sh
```

Entries do not share shell state: a `cd`, `export`, or variable in one entry is gone in the next. Use a script when lines depend on each other.

## Run a Script {#script-behavior}

A multi-line `run:` runs as one script, so `cd`, variables, functions, and control flow carry across lines.

```yaml
working_dir: .

steps:
  - id: build
    run: |
      cd app
      npm ci
      npm run build
```

When the first character of the script starts a shebang and the step does not set `with.shell`, the shebang interpreter runs the script:

```yaml
steps:
  - id: report
    run: |
      #!/usr/bin/env python3
      import platform
      print("python", platform.python_version())
```

`with.shell` names the interpreter directly, and it wins over a shebang:

```yaml
steps:
  - id: report
    run: |
      import sys
      print(sys.version)
    with:
      shell: python3
```

Dagu writes the script to a temporary file and deletes it when the step ends. Do not depend on the script's path, name, or `$0`; use `working_dir` or `DAG_RUN_WORK_DIR` when you need a stable location.

## Choose a Shell {#configure-the-shell}

Set `shell` at the DAG level for every step, and `with.shell` on a step to override it:

```yaml
working_dir: .
shell: ["/bin/bash", "-e", "-u"]

steps:
  - id: build
    run: make build

  - id: notes
    run: Write-Output "release notes"
    with:
      shell: pwsh
```

Dagu picks the first shell that is set:

1. Step `with.shell` (with `with.shell_args`).
2. DAG `shell` (with DAG `shell_args`).
3. Server setting `default_shell` or the `DAGU_DEFAULT_SHELL` environment variable.
4. Platform default: `$SHELL`, then `sh` on macOS and Linux; `pwsh`, then `powershell`, then `cmd` on Windows.

A shell value is a string split on spaces (`"bash -e"`) or an array (`["bash", "-e"]`). Use the array form when an argument contains spaces. Shell values can use references such as `${params.shell}` or `${env.SHELL_BIN}`, resolved when the step starts.

Dagu adds fail-fast flags for some shell families, such as `-e` for `bash` and `sh`. The rules of each shell are on two pages:

- [macOS and Linux](/step-types/shell-unix): POSIX shells, automatic `-e`, `nix-shell`, and commands not found under launchd or systemd.
- [Windows](/step-types/shell-windows): PowerShell, `cmd.exe`, and script encoding.

## Run a Program Without a Shell

`action: exec` starts the program directly. Each `args` item reaches it as one argument, so spaces, quotes, `*`, and `|` are passed through as data.

```yaml
steps:
  - id: convert
    action: exec
    with:
      command: ffmpeg
      args:
        - -i
        - "input file.mov"
        - -vf
        - scale=1280:-1
        - output.mp4
```

A command without a path separator is looked up in `PATH`. Use `exec` when an argument comes from a parameter or another step and must not be interpreted by a shell.

## Pass Values Into Commands

Use a reference such as `${params.name}`, `${env.NAME}`, or `${steps.build.outputs.version}`. Dagu puts its value into the command before the shell starts:

```yaml
working_dir: .

params:
  - region: eu-west-1

steps:
  - id: deploy
    run: ./deploy.sh --region "${params.region}" --user "$USER"
```

Dagu does not escape the values that it puts in. Quote them for the shell, or pass untrusted text through `env` or `action: exec`. See [Quoting and Escaping](/writing-workflows/quoting-and-escaping).

Other forms with a `$` or backticks:

- **`$(...)` and backticks** are left for the shell.
- **`$NAME` and `${NAME}`** are left for the shell when a POSIX shell, such as `bash` or `sh`, or `nix-shell` runs the command on the host or in a [sandbox](/writing-workflows/sandbox/).
- **`$NAME` and `${NAME}` anywhere else**: in a container, over SSH, or with any other `shell`, such as `pwsh` or `python3`, Dagu fills in the variables that the workflow sets, secrets included.

[References in `run`](/writing-workflows/quoting-and-escaping#quotes-that-reach-dagu) has the details. To keep a secret out of the script, see [Secrets in `run`](/writing-workflows/quoting-and-escaping#secrets-in-run).

## Read Standard Input

`stdin` names a file whose contents the command reads on standard input. A relative path resolves against the step working directory.

```yaml
steps:
  - id: fetch
    run: curl -fsS https://example.com/report.csv

  - id: count
    depends: fetch
    stdin: ${fetch.stdout}
    run: wc -l
```

`${fetch.stdout}` is the path of the file that holds the `fetch` step's stdout. See [Standard Input](/writing-workflows/data-flow#standard-input).

## Configuration

`with` fields for a `run:` step. A `run:` step accepts no other `with` fields.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `shell` | No | DAG `shell`, then the server default | Shell or interpreter for this step. String or array. Disables shebang detection and the automatic `-e`. |
| `shell_args` | No | None | Extra arguments for `shell`, as an array. |
| `shell_packages` | No | None | Packages to provide in `nix-shell`. With any other shell, the step fails. See [nix-shell](/step-types/shell-unix#nix-shell). |

`with` fields for `action: exec`:

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `command` | Yes | | Executable path, or a name looked up in `PATH`. |
| `args` | No | None | Arguments, one per item. Strings, numbers, and booleans. |

DAG-level fields:

| Field | Description |
| --- | --- |
| `shell` | Default shell for every `run:` step. String or array. |
| `shell_args` | Arguments appended to the DAG `shell`. |

Other step fields that shell steps use often: `working_dir`, `env`, `stdin`, `stdout`, `stderr`, `timeout_sec`, and `retry_policy`. See the [YAML Specification](/writing-workflows/yaml-specification).

## Output

- **Stdout and stderr** go to the step log. Set `stdout.artifact` to also save stdout as a run artifact; see [Artifacts](/writing-workflows/artifacts#stream-output-to-artifacts).
- **Outputs**: declare names in `outputs` and write `name=value` lines to `$DAGU_OUTPUT_FILE`. Later steps read them as `${steps.<id>.outputs.<name>}`. See [Outputs](/writing-workflows/outputs).
- **Exit code**: zero succeeds; any other code fails the step. For a list, the first failing entry decides.

## Errors and Limits

- A one-line `run:` or a list entry must not contain a line break after references are resolved. Use a multi-line script instead.
- Background work started with `&` is not part of the step result. Call `wait` in the command when the step must include it.
- Shell arguments must not carry the command text. Dagu adds the command flag (`-c`, `-Command`, `/c`) itself; the platform pages list the exact rules.
- `direct` is not a valid shell for `run:`. Use `action: exec`.
