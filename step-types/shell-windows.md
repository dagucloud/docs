---
description: Shell step rules on Windows, including the default shell, PowerShell error handling and UTF-8 scripts, cmd.exe, and Git Bash.
---

# Shell (Windows)

This page covers what is specific to `run:` steps on Windows. Command and script forms, shell selection, and `action: exec` are on [Shell](/step-types/shell).

## Default Shell

When neither the step nor the DAG sets a shell, Dagu uses the server setting `default_shell` (or `DAGU_DEFAULT_SHELL`), then the first of these found in `PATH`:

1. `pwsh` (PowerShell 7)
2. `powershell` (Windows PowerShell)
3. `cmd`
4. The `SHELL` variable, as set by Git Bash or MSYS

Set `shell` in the DAG so every host runs the same shell:

```yaml
shell: pwsh

steps:
  - id: disk
    run: Get-PSDrive C | Select-Object Used, Free
```

## PowerShell

Dagu treats `pwsh` and `powershell` the same way:

| Form | Invocation |
| --- | --- |
| One-line `run:` | `pwsh -NoProfile -NonInteractive -Command "<preamble>; <command>"` |
| Multi-line `run:` | `pwsh -ExecutionPolicy Bypass -NoProfile -NonInteractive -File <script>.ps1` |

Dagu adds each flag only when your shell arguments do not set it already. The preamble sets `$ErrorActionPreference = 'Stop'` and UTF-8 console encoding, so cmdlet errors and `Write-Error` fail the step and non-ASCII output is readable in the log.

```yaml
steps:
  - id: cleanup
    run: |
      $old = Get-ChildItem C:\logs -Filter *.log |
        Where-Object LastWriteTime -lt (Get-Date).AddDays(-30)
      $old | Remove-Item
      Write-Output "Removed $($old.Count) files"
    with:
      shell: powershell
```

Dagu saves scripts as UTF-8 with a byte order mark, so Windows PowerShell reads them correctly whatever the system code page.

A native program that exits non-zero does not stop a PowerShell script. Check `$LASTEXITCODE` when the step must fail:

```yaml
working_dir: .

steps:
  - id: build
    run: |
      msbuild App.sln /p:Configuration=Release
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    with:
      shell: pwsh
```

Shell argument rules:

- `-Command` or `-C` may appear only as the last argument, and only for one-line commands.
- `-File` or `-F` may appear only as the last argument, and only for scripts.
- `-EncodedCommand` and inline values such as `-Command:Get-Date` fail.

## cmd.exe

With `shell: cmd`, Dagu runs `cmd /c <command>` for one line and saves a script as a `.bat` file. `cmd` resolves to the path in `COMSPEC` when it exists.

```yaml
working_dir: .

steps:
  - id: copy_report
    run: |
      @echo off
      copy report.csv \\fileserver\reports\ || exit /b 1
      echo Copied.
    with:
      shell: cmd
```

A batch script continues after a failing command. End a command with `|| exit /b 1` to stop at that line. `/c` may appear in shell arguments only as the last item.

## Git Bash

A shell named `bash` follows the [macOS and Linux rules](/step-types/shell-unix), including the automatic `-e`. Use the array form, because the path contains a space:

```yaml
working_dir: .
shell: ["C:\\Program Files\\Git\\bin\\bash.exe"]

steps:
  - id: checksum
    run: sha256sum dist/*.zip > checksums.txt
```

## Scripts and Paths

- Call `.ps1`, `.cmd`, and `.bat` files in the working directory with an explicit path, such as `.\deploy.ps1`. Steps start in a fresh per-run directory unless `working_dir` is set; `working_dir: .` runs them from the folder that holds the DAG file.
- In YAML double quotes, write each backslash twice (`"C:\\tools"`), or use single quotes (`'C:\tools'`).
- Use `action: exec` to start a program with exact arguments and no shell. See [Run a Program Without a Shell](/step-types/shell#run-a-program-without-a-shell).
