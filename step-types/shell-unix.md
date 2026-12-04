---
description: Shell step rules on macOS and Linux, including the default shell, automatic -e, shell arguments, nix-shell packages, and PATH under launchd or systemd.
---

# Shell (macOS / Linux)

This page covers what is specific to `run:` steps on macOS, Linux, and other Unix systems. Command and script forms, shell selection, and `action: exec` are on [Shell](/step-types/shell).

## Default Shell

When neither the step nor the DAG sets a shell, Dagu uses the server setting `default_shell` (or `DAGU_DEFAULT_SHELL`), then the `SHELL` variable of the Dagu process, then `sh`.

`SHELL` is read from the Dagu process environment, which can differ from your terminal. Set `shell` in the DAG when steps need Bash or zsh features.

## Fail Fast With `-e`

Dagu adds `-e` to `sh`, `bash`, `zsh`, `ksh`, `ash`, and `dash`, so a script stops at the first failing command. It does this only when the shell comes from the DAG or a default, not from the step.

| Shell source | `-e` added |
| --- | --- |
| DAG `shell`, `default_shell`, `SHELL`, `sh` | Yes, unless already present |
| Step `with.shell` | No. Add it with `shell_args` |

```yaml
working_dir: .
shell: bash # gets -e

steps:
  - id: build
    run: |
      ./configure
      make

  - id: strict
    run: |
      ./configure
      make
    with:
      shell: bash
      shell_args: ["-e", "-u", "-o", "pipefail"]
```

`-e` does not include `pipefail`. Add `-o pipefail` when a failure inside a pipeline must fail the step.

## Shell Arguments

Dagu runs a one-line command as `<shell> <args> -c '<command>'` and a script as `<shell> <args> <script file>`. Arguments must not carry the command themselves:

- `-c` may appear only as the last argument. A combined flag such as `-lc` fails; use `["-l"]` and let Dagu add `-c`.
- Script steps reject `-c` and `-s`, alone or combined with other flags.

```yaml
shell: ["bash", "-l"] # login shell: loads the user's profile

steps:
  - id: versions
    run: node --version
```

## nix-shell {#nix-shell}

`nix-shell` provides per-step packages through `with.shell_packages`. Nix must be installed on the host.

```yaml
steps:
  - id: tools
    run: |
      python3 --version
      jq --version
    with:
      shell: nix-shell
      shell_packages: [python3, jq]
```

Dagu builds `nix-shell -p python3 -p jq --pure --run '<command>'`:

- `-p <package>` for each `shell_packages` entry.
- `--pure` unless the shell arguments already contain `--pure` or `--impure`. Use `shell_args: ["--impure"]` to keep the host environment.
- `--run` unless the shell arguments already contain it as their last item.
- `set -e;` before the command or script when `nix-shell` comes from the DAG `shell` rather than `with.shell`.

## Commands Not Found Under launchd or systemd

launchd and systemd start services with a short `PATH`, so tools from Homebrew, nvm, pyenv, or `~/.local/bin` are missing. The server setting `login_shell_path` fixes this:

| Value | Behavior |
| --- | --- |
| `auto` (default) | When launchd or systemd started Dagu, read `PATH` from the user's login shell. |
| `always` | Always read `PATH` from the login shell. |
| `never` | Keep the `PATH` of the Dagu process. |

`dagu start-all`, `server`, `scheduler`, and `worker` read it once at startup, so restart them after you change shell startup files. A `PATH` set in DAG or step `env` still takes precedence. The environment variable is `DAGU_LOGIN_SHELL_PATH`.
