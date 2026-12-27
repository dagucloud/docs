---
description: Install Dagu, write a two-step YAML workflow, run it from the terminal, and inspect the run, its graph, and its logs in the UI.
---

# Quickstart

Install Dagu, write a two-step workflow, run it from the terminal, and open the run in the UI. It takes about five minutes and needs no database, account, or external service.

## 1. Install

::: code-group

```bash [macOS/Linux]
curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | bash
```

```bash [Homebrew]
brew install dagu
```

```powershell [Windows]
irm https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.ps1 | iex
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu
```

```bash [Docker]
docker pull ghcr.io/dagucloud/dagu:latest
```

:::

- **macOS/Linux and Windows** start a guided setup. It can add `dagu` to your `PATH`, run Dagu as a background service, and create the first admin account. Press Enter to accept a suggested answer, and choose a password for the admin account.
- **Homebrew, npm, and Docker** install the binary or image only. You start Dagu yourself in step 4.
- **To run Dagu as an app** with a menu bar or tray icon, install [Dagu Desktop](/getting-started/installation/desktop). To follow this guide with it, set up its [command line tool](/getting-started/installation/desktop#command-line-tool).

For versions, custom directories, and the Windows graphical installer, see [Installation](/getting-started/installation/).

Check the install:

```bash
dagu version
```

```text
2.32.0
```

With Docker, run `docker run --rm ghcr.io/dagucloud/dagu:latest dagu version`.

## 2. Write Your First Workflow

A workflow (also called a DAG) is a YAML file. In an empty folder, save this as `hello.yaml`:

```yaml
steps:
  - id: hello
    run: echo "Hello from Dagu!"
  - id: step_2
    run: echo "Running step 2"
    depends: hello
```

- **`id`** names the step. Other steps, logs, and the UI refer to it by this name.
- **`run`** is the shell command the step executes.
- **`depends`** makes `step_2` start only after `hello` succeeds. Steps without `depends` start in parallel.

## 3. Run It

::: code-group

```bash [Installed binary]
dagu start hello.yaml
```

```bash [Docker]
mkdir -p ~/.dagu/dags && cp hello.yaml ~/.dagu/dags/
docker run --rm -v ~/.dagu:/var/lib/dagu \
  ghcr.io/dagucloud/dagu:latest dagu start hello
```

:::

`dagu start` runs the workflow in the foreground and prints a summary when it finishes:

```text
Succeeded - 2026-12-04T15:15:04.416+09:00

dag: hello (151ms)
├─log: .../logs/hello/dag-run_20261204_061504Z_0358h3mw.../dag-run_20261204.151504.415.0358h3mw.log
│
├─hello (60ms) [succeeded]
│ ├─echo "Hello from Dagu!"
│ │
│ └─stdout: .../hello.20261204.151504.478.0358h3mw.out
│     Hello from Dagu!
│
└─step_2 (29ms) [succeeded]
  ├─echo "Running step 2"
  │
  └─stdout: .../step_2.20261204.151504.538.0358h3mw.out
      Running step 2

Result: Succeeded
```

Each step shows its status, its command, and the file that holds its output. The command exits with status 0 when the run succeeds and non-zero when it fails, so scripts and CI jobs can rely on it.

A few more commands to try:

```bash
dagu validate hello.yaml   # check the file without running it
dagu dry hello.yaml        # show what would run, without running it
dagu status hello          # show the latest run
dagu history hello         # list recent runs
```

```text
$ dagu history hello
DAG NAME  RUN ID                  STATUS     STARTED (UTC)        DURATION  PARAMS
hello     0358h3mwbnYllsoYTjgbkm  Succeeded  2026-12-04 06:15:04  < 1s      -
```

With Docker, prefix each command with `docker run --rm -v ~/.dagu:/var/lib/dagu ghcr.io/dagucloud/dagu:latest` and use the name `hello` instead of the file name. Every command and flag is listed in the [CLI Reference](/getting-started/cli).

## 4. Open the UI {#_4-open-the-web-ui}

### If Dagu Runs as a Background Service

The guided setup and the Windows graphical installer suggest this service. If you accepted it, the UI is already at <http://localhost:8080>, so do not start a second server. Create the workflow in the UI, or copy `hello.yaml` into the folder that the service reads workflows from, called the DAGs directory:

| Service | DAGs directory |
| --- | --- |
| macOS, or Linux user service | `~/.dagu/dags` |
| Linux system service, from the script installer | `/var/lib/dagu/dags` |
| Linux apt or dnf package | `/var/lib/dagu/dags`, with `sudo install -o dagu -g dagu -m 644 hello.yaml /var/lib/dagu/dags/` |
| Windows | `C:\ProgramData\Dagu\dags`, from PowerShell run as Administrator |

A Linux system service and the Windows service do not share folders with the `dagu` command in your shell. There, `dagu config` prints your account's folders, and a run you start from the shell does not show in the service's UI. Start the workflow in the UI instead.

[Dagu Desktop](/getting-started/installation/desktop) also runs Dagu in the background. With its command line tool, `dagu config` prints its DAGs directory. Copy the file there, and use the app's window as the UI.

### If Dagu Is Not Running Yet

Start the UI, and the scheduler that starts workflows at their set times, in the folder of `hello.yaml`:

::: code-group

```bash [Installed binary]
dagu start-all --dags .
```

```bash [Docker]
docker run --rm -p 8080:8080 -v ~/.dagu:/var/lib/dagu \
  -e DAGU_TZ=America/New_York \
  ghcr.io/dagucloud/dagu:latest
```

:::

With Docker, set `DAGU_TZ` to your time zone. The image uses UTC otherwise.

`--dags .` serves every YAML file in the current folder as a workflow, which is why `hello.yaml` lives in an empty folder. The server keeps running in the foreground until you press `Ctrl+C`.

### Look at the Run

1. Open <http://localhost:8080>.
2. Sign in with the admin account that the script installer created. If there is none yet, the first visit asks you to create it: fill in the form and click **Create account**.
3. Click **Workflows**, then **hello**.

![The hello workflow in the UI: both steps succeeded, and the hello step's log shows "Hello from Dagu!"](/quickstart-hello-log.png)

The graph shows each step colored by its status, and **Activity** charts past runs, including the one you started from the terminal. Select a step in the list at the bottom to read its log. Click **Start** at the top right to run the workflow again from the browser, or open the YAML panel to edit it.

::: details Example workflows in the list
When its DAGs directory is empty, Dagu adds six example workflows, `example-01-basic-sequential` through `example-06-retry-on-failure`. `dagu start-all` without `--dags` uses the default DAGs directory. Set `DAGU_SKIP_EXAMPLES=true` or `skip_examples: true` in `config.yaml` to turn the examples off.
:::

## 5. When a Step Fails

Save this as `greet.yaml` next to `hello.yaml`. It fails, because `greeting.txt` does not exist yet:

```yaml
working_dir: .          # the folder that holds this YAML file

steps:
  - id: prepare
    run: echo "Preparing"
  - id: print
    run: cat greeting.txt
    depends: prepare
```

1. **Run it.** In the UI, open **greet** and click **Start**, or run `dagu start greet.yaml`.
2. **Read the log.** Select the failed `print` step. Its log opens on the error output. The terminal shows the same text:

   ```text
   └─print (28ms) [failed]
     ├─cat greeting.txt
     │
     ├─stderr: .../print.20261222.194620.662.035J3otb.err
     │   cat: greeting.txt: No such file or directory
     │
     └─error: exit status 1
   ```

3. **Fix the cause.** Create the file in the same folder:

   ```bash
   echo "Hello again" > greeting.txt
   ```

4. **Retry the run.** In the UI, click **Retry** at the top and confirm. From the terminal, take the run ID from the history:

   ```bash
   dagu history greet
   dagu retry --run-id <run-id> greet
   ```

The retry runs `print` again and keeps the result of `prepare`. It uses the YAML that the run started with, so after you edit `greet.yaml`, start a new run instead. For other ways, see [Fix a Failed Run](/web-ui/fix-a-failed-run).

With Docker, put both files in `~/.dagu/dags`, and with a background service, in its [DAGs directory](#if-dagu-runs-as-a-background-service).

## 6. Grow the Workflow {#_5-grow-the-workflow}

This workflow runs steps in parallel, takes an input, retries a step that fails, and starts on a schedule. Save it as `page-check.yaml` next to `hello.yaml`:

```yaml
schedule: "0 2 * * *"           # every day at 02:00
params:
  - URL: https://example.com

steps:
  - id: fetch
    run: curl -fsSL ${params.URL} -o page.html
    retry_policy:
      limit: 3
      interval_sec: 10

  - id: size
    run: wc -c < page.html
    depends: fetch

  - id: links
    run: grep -c href page.html
    depends: fetch

  - id: report
    run: echo "page fetched and measured"
    depends: [size, links]
```

```mermaid
flowchart LR
  fetch --> size --> report
  fetch --> links --> report
```

`fetch` retries up to three times, 10 seconds apart. `size` and `links` wait for it and then run in parallel, and `report` waits for both. The steps share the run's work directory, so `page.html` from `fetch` is there for the next steps.

- **To check another page** for one run, override the parameter: `dagu start page-check.yaml -- URL=https://example.org`.
- **The schedule** starts runs only while the background service, `dagu start-all`, or `dagu scheduler` is running. 02:00 is in the server's [time zone](/writing-workflows/scheduling#timezone-support): the host's local time, or `DAGU_TZ` in Docker.

| To | Add | Learn more |
| --- | --- | --- |
| Run on a schedule | `schedule:` with a cron expression | [Scheduling](/writing-workflows/scheduling) |
| Take inputs | `params:`, read with `${params.NAME}` | [Parameters](/writing-workflows/parameters) |
| Retry a flaky step | `retry_policy:` on the step | [Execution Control](/writing-workflows/execution-control) |
| React to failure or clean up | `handler_on:` with `failure` or `exit` | [Lifecycle Handlers](/writing-workflows/lifecycle-handlers) |
| Run steps in a container | `container:` with an `image` | [Container Field](/writing-workflows/container) |
| Pick the working directory | `working_dir:` | [Working Directory](#working-directory) |

::: warning Containers when Dagu runs in Docker
Steps with `container:` need a Docker daemon. If Dagu itself runs in Docker,
[mount the host Docker socket](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker) first.
:::

### Working Directory

Each run gets a folder of its own, and its steps run there unless you set `working_dir`. Set it when steps call scripts or read files next to the YAML file. A relative value starts from the folder that holds the YAML file:

```yaml
working_dir: .          # the folder that holds this YAML file
dotenv: .env            # environment variables, looked up in working_dir first
steps:
  - id: build
    run: ./build.sh
```

## Next Steps

- [Core Concepts](/getting-started/concepts): DAGs, runs, step statuses, and the server processes
- [Writing Workflows](/writing-workflows/): what a workflow file can do
- [Examples](/writing-workflows/examples): patterns to copy and adapt
- [AI Quickstart](/getting-started/quickstart-ai): let an AI coding agent write and run workflows
- [Deployment](/server-admin/deployment/): run Dagu as a long-lived service
