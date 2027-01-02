---
title: Limit What the Agent Can Do
description: Run Claude Code, Codex, and other coding agents with agent.run, so that the agent gets only the tools that the step names, and no secret of the workflow.
---

# Limit What the Agent Can Do

`action: agent.run` runs a coding agent with only the tools that the step names. Without any, the agent can read its prompt and answer, and do nothing else. This works for [12 CLIs](#built-in-tools), such as Claude Code, Codex, and the Gemini CLI.

The agent runs on the host, unless the step has a [sandbox](#where).

Use it when an agent works unattended on text that others wrote, such as support tickets or pull requests. Such a text can hold instructions of its own. An agent that follows them can still use only the tools that you chose.

In this step, Claude Code can read and search files, and run `git show`:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Review the last commit and list concrete bugs.
      tools:
        builtin:
          read: true
          search: true
          shell:
            allow: ["git show *"]
    output: REVIEW
```

## Add the Step

1. Install the CLI on the host that runs the step, on the `PATH` of Dagu. For a sandbox, Dagu [adds some CLIs](/writing-workflows/sandbox/agents#the-agent-cli) itself, such as Claude Code and Codex.
2. Give the CLI access to a model. Claude Code and Codex can use [their login](#login) on that host. For any other CLI, or for text that others wrote, add a [model connection](/features/connections/models#add-a-model-connection) with your API key.
3. Open the workflow, select the **+** under a step, search for `agent`, and pick **Agent run**.
4. Double-click the new step and select **Form**. Under **Model**, pick the **Agent CLI**, the connection or **The CLI's own sign-in**, and the model. Write the **Prompt**.
5. Under **Tools**, turn on what the task needs:

![The Tools section of the form: read and search are checked, write and edit are not, and git show * is the only allowed command. DAG tools and MCP servers are empty.](/agent-run-tools.png)

## Use the Login of Claude Code or Codex {#login}

Without `connection`, a `claude` or `codex` step uses the login that the CLI has on the host, such as that of a subscription:

```yaml
steps:
  - id: summarize
    action: agent.run
    with:
      provider: claude
      prompt: List three risks of running database backups at noon.
```

Run `claude auth login` or `codex login` once, as the user that runs Dagu. On a distributed worker, do this on the host of the worker. The agent still gets none of your settings, hooks, skills, or MCP servers.

::: warning Text that others wrote
An agent with a tool that reads files outside its folder, such as `shell`, can read a login that the CLI keeps in a file. For text that others wrote, use a connection. The CLI then never holds the key.
:::

| | `claude` | `codex` |
| --- | --- | --- |
| Login | That of `claude auth login`, from version 2.1.144 | The file `auth.json` in `~/.codex`. A login in the keychain of the system does not work |
| `model` | Optional | Required |
| `max_tool_iterations` | Yes | Only with a connection |

- **Workflows with `llm.connection`.** The step uses that connection, not the login.
- **Keys and tokens in the environment.** They do not reach the CLI, such as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, and the `CLAUDE_CODE_OAUTH_TOKEN` of `claude setup-token`.
- **Another account.** Set `CLAUDE_CONFIG_DIR` or `CODEX_HOME` in the `env` of the step to the folder of its login.
- **Settings of your organization.** Settings that it manages at Anthropic or OpenAI for its members still apply.
- **Codex on Windows.** Dagu creates a link to `auth.json`, which Windows allows only to some users. Otherwise the step fails and asks for a connection.
- **Sandboxes.** There, the step needs a connection.

## Where the Agent Runs {#where}

`agent.run` limits the tools of the agent and does not isolate it from the host. Without `sandbox`, the agent runs as the user that runs Dagu. With most CLIs, its tools can then read or change other files of this user too, such as the data directory of Dagu.

To keep the agent away from these files, run it in a [sandbox](/writing-workflows/sandbox/agents) (beta). Of the files of the host, it then sees only the working directory of the step and the folders of the run:

```yaml
working_dir: /srv/repos/app

steps:
  - id: review
    sandbox: true
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Review the code and list concrete bugs.
      tools:
        builtin:
          read: true
          search: true
```

`sandbox` at the top level of the workflow applies to all its agents and commands. In the editor, set it under **Where it runs** in the **Settings** of the step.

`agent.run` cannot run in a container. A step or a workflow with `container` fails validation.

## What the Agent Gets

| | In `agent.run` |
| --- | --- |
| Tools of the CLI | Those of [`tools.builtin`](#built-in-tools) |
| Other tools | The workflows of [`dags`](#dags-and-mcp-servers) and the servers of [`mcp_servers`](#dags-and-mcp-servers) |
| Skills | Those of [`skills`](./skills#agent-run) |
| Folder | The working directory of the step if `tools.builtin` names a tool, or else an empty folder |
| Settings and instructions of the CLI on the host | None |
| Login of the CLI on the host | Only for [Claude Code and Codex](#login) without a connection |
| Secrets of the workflow | [None](#secrets) |

When the agent works in the empty folder, ignore the warning of `dagu validate` about a missing `working_dir`.

This table holds for the CLIs in the [next section](#built-in-tools). Dagu cannot limit the tools of [other agents](#other-agents).

## Tools of the CLI {#built-in-tools}

`read`, `search`, `write`, and `edit` are each `true` or left out. `shell` takes `allow`, a list of commands, and `deny`, a list that wins over it. In both, a final ` *` allows any arguments, as in `git show *`. Dagu refuses `shell: true` and the pattern `*`.

Not every CLI has every tool:

| `provider` | `read` | `search` | `write` and `edit` | `shell` |
| --- | --- | --- | --- | --- |
| `claude` | Yes | Yes | Yes | Yes |
| `cline` | Yes | Yes | Only together | No |
| `codex` | No | No | Only together | Yes, but not with `write` and `edit` |
| `copilot` | Yes | Yes | Only together | No |
| `deepseek` | Yes | Yes | Yes | No |
| `droid` | Yes | Yes | Yes | No |
| `gemini` | Yes | Yes | Only together | Yes |
| `goose` | No | No | Yes | No |
| `kilo` | Yes | Yes | Only together | Yes |
| `opencode` | Yes | Yes | Only together | Yes |
| `pi` | Yes | Yes | Yes | No |
| `qwen` | Yes | No | Only together | Yes |

Some CLIs do more than the step names:

- **Commands.** Claude Code can run a command that it knows to be read-only, although no pattern allows it. Codex and the Gemini CLI accept more arguments than a pattern has, so `git status` also allows `git status --short`.
- **Text in the prompt.** Cline, the Gemini CLI, and Qwen Code take `@<path>` in a prompt for a file and give its content to the model. Cline does so even without a tool. A prompt that starts with `/` can run a command of these CLIs.
- **Files of the project.** With a tool turned on, some CLIs load instructions or skills of the project, such as `GEMINI.md` or `AGENTS.md`. Cline and Kilo Code also load files that can run code, such as hooks, plugins, and MCP servers. Use these two only in a project that you trust.
- **Options.** Dagu passes [`args`](./options#with-to-flag-mapping) to the CLI and does not check them. An option there can give the agent more tools.

## Workflows and MCP Servers as Tools {#dags-and-mcp-servers}

<!-- dagu-example: no-validate; the connection docs must exist -->
```yaml
steps:
  - id: answer
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: claude-sonnet-4-6
      prompt: Draft a reply to the customer of order 1042.
      dags:
        - name: lookup-order
      mcp_servers:
        - connection: docs
          tools: [search]
          unattended: [search]
---
name: lookup-order
description: Look up an order by its number.
params:
  - name: ORDER
    description: The number of the order
steps:
  - run: ./lookup-order.sh "$ORDER"
```

- **`dags`** offers workflows as tools, as in [Tool Calling](/features/chat/tool-calling). Every step of such a workflow must be a command on the same host. It cannot use a container, SSH, or `approval`. In a file of its own, it must be the only workflow of that file. On a [worker](/server-admin/distributed/), put it in the same file as the step.
- **`mcp_servers`** offers the tools of [MCP servers](/features/chat/tool-calling#call-mcp-tools). The agent can call only the tools under `unattended`. An entry with a `url` of its own cannot refer to a secret, so use a connection for a server that needs a credential.

## Limit the Work

| Key | Limit |
| --- | --- |
| `max_tool_iterations` | Turns of the model in one attempt. The attempt fails when it needs one more. No limit by default. Codex needs a connection for it |
| `max_tool_calls` | Calls of the workflows in `dags` in one attempt. With some CLIs, reading a skill counts too. The agent gets an error for a call over the limit. `100` by default |
| `timeout_sec` | Time of the step. Write it on the step, beside `with` |

## See Which Tools the Agent Used

With the CLIs of the [table](#built-in-tools), `${steps.<id>.outputs.tool_calls}` is a JSON array with the names of the tools that the agent called, such as `["read","lookup-order"]`. A later step can check it before the workflow acts on the reply.

## Secrets

The agent gets no secret of the workflow:

- `secrets` on the step fails validation. So does a reference to a secret in its `with` or `env`, or in a field that reaches every step, such as `env` or `params` of the workflow.
- A variable that holds a secret for another reason, such as an output of an earlier step, does not reach the agent. The log of the step names the variable.
- The API key of a model connection stays on the Dagu server.

A later step can still give the agent's code a secret. If the agent changed files and a later step runs them, as `npm test` does, this code gets the secrets of that step.

## Other Agents {#other-agents}

`agent.run` also takes `aider`, `amp`, `antigravity`, `cursor`, `grok`, `kimi`, `kiro`, `omp`, a [custom harness](./custom), and an [ACP agent](./acp). They keep the tools and permissions of their own setup and work in the working directory of the step. From the table above, only the row about secrets holds.

Except for `aider`, which needs a model connection, they use their own login and take no `connection`, `model`, or `effort`. They do not take `system`, `tools`, `dags`, `max_tool_iterations`, or `max_tool_calls`. Of them, only an ACP agent on the same host takes `mcp_servers`. They publish no `tool_calls`.

The pages about custom harnesses and ACP agents describe `harness.run`. In `agent.run`, `acp_permission` does not exist: Dagu refuses each permission that an ACP agent asks for, except for the tools of `mcp_servers`.

## What Works Only in `harness.run` {#limits}

- **Containers.** `agent.run` can use a [sandbox](#where) instead.
- **Defaults of the workflow.** The top-level `harness:` does not apply. Set `provider` on the step, as a name and not as a `${...}` reference.
- **Places.** The step cannot be in `foreach.steps`, or in a workflow with `type: agent`.
- **Goose on Windows.** `agent.run` cannot run Goose there.
- **Skills from GitHub.** `skills` takes only names of the [Skills page](./skills#agent-run).
- **Logins.** Of the CLIs of the table, only Claude Code and Codex can use [their login](#login), and none can use the [sign-in for sandboxes](/writing-workflows/sandbox/agents#sign-in).

## Wait for a Rate Limit {#rate-limits}

A step that failed because the provider limits the rate of requests, or because your subscription reached its usage limit, ends with exit code `75`. To wait and try again, retry on this code:

```yaml
steps:
  - id: summarize
    action: agent.run
    retry_policy:
      limit: 12
      interval_sec: 300
      exit_code: [75]
    with:
      provider: codex
      connection: openai-team
      model: gpt-5.5
      prompt: List the risks of moving a cron job to UTC.
```

Exit code `77` means that the provider rejected the key, or that the CLI has no valid login. `retry_policy` never retries it, because you must first replace the key or log in again.
