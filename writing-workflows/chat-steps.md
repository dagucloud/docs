---
description: Talk with an agent inside a workflow. A chat step replies and waits for a person, continues the conversation on each message, and succeeds when the person ends the chat.
---

# Chat Steps

A chat step lets a person talk with an agent inside a run. The agent replies to the prompt of the step, and the step waits. The person sends a message, and the agent continues the same conversation. When the person ends the chat, the step succeeds with the agent's last reply, and the steps after it run.

Use one when a person and an agent have to agree on something, such as a plan, before the workflow goes on. To make a step a chat step, set `with.chat: true`. It works with the actions [`chat.completion`](/step-types/llm/), [`harness.run`](/step-types/harness/), and [`agent.run`](/step-types/harness/agent-run).

| You want | Use |
|---|---|
| A person and an agent agree on something, turn by turn | `with.chat: true` |
| The agent works alone and asks only when it needs an answer | [`with.ask_user: true`](#let-the-agent-ask) |
| A later step continues what an earlier step and a person agreed on | [`with.conversation`](#continue-a-conversation-across-steps) |
| A person reviews one step's output, then approves or rejects | [Approval gate](/writing-workflows/approval) |
| A person fills in typed values | [Human task](/writing-workflows/human-tasks) |

## Quick Start

```yaml
secrets:
  - name: OPENAI_API_KEY
    provider: env
    key: OPENAI_API_KEY

steps:
  - id: plan
    action: chat.completion
    output: PLAN
    with:
      provider: openai
      model: gpt-5
      prompt: Propose a plan to rotate the database credentials.
      chat: true

  - id: record
    depends: [plan]
    run: printf '%s\n' "${PLAN}"
```

`secrets` passes `OPENAI_API_KEY` from the environment of the Dagu process to the step. Without it, the step fails before any request with `no API key provided`. See [Give a Step the API Key](/step-types/llm/providers#making-the-key-reachable).

1. Start the run. The model replies to the prompt, and the step and the run show `Waiting`.
2. Open the run and select **Reply**. Type a message, such as `Do it during the Saturday window.`, and press Enter. The model answers, and the step waits again.
3. Select **Continue to record**. The chat ends, `plan` succeeds, `PLAN` holds the last reply, and `record` runs.

![The chat of the plan step beside the graph: the conversation, and a box with Continue to record and a message field](/chat-step-panel.png)

## How a Chat Step Runs {#lifecycle}

```mermaid
stateDiagram-v2
    direction LR
    state "Turn" as Turn
    state "Waiting" as Waiting
    [*] --> Turn: the step's prompt
    Turn --> Waiting: turn ends
    Turn --> Failed: first turn fails
    Waiting --> Turn: message
    Waiting --> Succeeded: end the chat
    Waiting --> Aborted: stop the run
```

A **turn** is one answer of the agent. The first turn answers the prompt of the step, and each later turn answers a message. In `chat.completion`, a turn includes the tool calls of the model. In `harness.run` and `agent.run`, a turn is one run of the coding agent's CLI.

After each turn, the step waits for a person. Steps that depend on it do not start, but other branches of the run go on. When nothing else can run, the run shows `Waiting` and uses no process and no worker slot. After a message, the step shows `Not Started` until the turn starts. [How the Run Goes On](/writing-workflows/human-in-the-loop#resuming) has the details.

A waiting chat step has no timeout. It waits until a person sends a message, ends the chat, or [stops the run](/writing-workflows/human-in-the-loop#stopping-a-waiting-run).

- **Messages:** The agent gets a message exactly as written. Dagu does not replace `${...}` in it and adds nothing to it. `with.stdin` and the list of skills go only to the first turn and to the turn after a [push-back](#the-approval-gate). A message can have up to 65,536 bytes.
- **Output:** The stdout and the outputs of the step are those of its last reply.
- **Timeout:** `timeout_sec` limits each turn, not the whole chat.
- **Failure:** When a turn that answers a message fails, `retry_policy` applies first, and a retry answers the same message again. After that, the step waits again and shows the error. Send another message, or end the chat with its last reply. The run does not fail, so Dagu sends no failure notification.
- **Failure of the first turn:** The step fails after its retries, because there is no reply to go on with.

## Talk to a Chat Step

To send a message or to end a chat, you need permission to run the DAG. The audit log records both actions, but not the text of a message.

### In the UI

Open the run and select **Reply**, or select the waiting step in the graph. The **Action required** list of the run also shows its waiting chat steps. On a narrow window, and for a sub-DAG run, the chat is on the **Actions** tab.

- **To send a message,** type it and press Enter, or select **Send**. Shift+Enter starts a new line.
- **To accept the last reply,** select the button above the message field. This ends the chat. The button says what comes next: **Continue to record** when one step depends on the chat, **Continue** when several do, and **Finish chat** when none does or when the step needs an approval. If the step has an `output`, the line beside the button names the variable that gets the last reply.
- **While the agent works,** a reply of `chat.completion` appears as the model writes it. A turn of `harness.run` or `agent.run` shows how long it has taken, and its log under **Show log**. For Claude Code and Codex in `harness.run`, the log shows [what the agent does](/step-types/harness/#live). You can already type the next message and send it after the reply.

The **Chat** tab under the graph keeps the conversation of every chat step. A chat whose run failed or was stopped stays there, but takes no more messages. An image in a reply shows as a link, so that a reply cannot make your browser contact another site.

### From the CLI

[`dagu chat`](/getting-started/cli#chat) reads and continues the chats of runs that are stored on the host where you use it. It needs no server. `show` prints the conversation, `send` sends a message, and `end` ends the chat:

```text
$ dagu chat send --run-id "$RUN_ID" --step plan my-dag "Do it during the Saturday window."
assistant:
The rotation starts on Saturday at 02:00: ...

Step plan waits for a message.
$ dagu chat end --run-id "$RUN_ID" --step plan my-dag
Ended the chat of step plan; DAG-run resumed.
```

`send` continues the run in your terminal until the run waits again or ends, and then prints the reply. When the run goes through a configured queue or needs a worker, the scheduler continues it instead, and the command says so. For a step in a sub-DAG run, add `--sub-run-id`.

### With the REST API

```bash
STEP=$DAGU_URL/dag-runs/my-dag/$RUN_ID/steps/plan

curl -s -X POST "$STEP/messages" -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"message": "Do it during the Saturday window."}'
# {"dagRunId":"0358h8yQH2XNcagQeahnpW","resumed":true,"stepName":"plan"}

curl -s "$STEP/messages" -H "$AUTH"      # the conversation
curl -s -X POST "$STEP/end-chat" -H "$AUTH"
```

[Chat Steps](/web-ui/api#chat-step-endpoints) in the REST API reference explains every response, and lists the paths for a sub-DAG run.

The run details also show the state of a chat. A chat step has `chat: true` in its `step`, and an ask_user step has `askUser: true`. The `chat` object of its node has `messagePending` while a message waits for its answer, and `endedAt` and `endedBy` after a person has ended the chat. When the agent of an ask_user step ended the conversation, `endedBy` is absent.

## Let the Agent Ask {#let-the-agent-ask}

With `with.ask_user: true`, the agent works alone and the step waits only when the agent has a question. The agent asks through a tool with the name `ask_user`.

```yaml
working_dir: /srv/repos/app

steps:
  - id: fix
    action: harness.run
    with:
      provider: claude
      args: ["--permission-mode", "acceptEdits"]
      prompt: Fix the flaky test in the auth module. Ask if the intended behavior is unclear.
      ask_user: true
```

```mermaid
stateDiagram-v2
    direction LR
    state "Turn" as Turn
    state "Waiting" as Waiting
    [*] --> Turn
    Turn --> Waiting: agent asked
    Turn --> Succeeded: agent asked nothing
    Waiting --> Turn: answer
    Waiting --> Succeeded: end
```

When the agent asks, its turn ends and the step waits. You see the question in the chat and answer it with a message. The answer starts the next turn of the same conversation. When a turn ends without a question, the step succeeds with the output of that turn.

In the UI, the question is highlighted. You can also select **Finish without answering**, which ends the conversation. If the agent asked several questions in one turn, you see all of them and answer them in one message.

The rules of chat steps apply to these steps too, including those for [coding agents](#agent-chat-steps). In addition:

- A step cannot have both `chat` and `ask_user`.
- `ask_user` counts as one tool toward `max_tools`, and no other tool of the step can have this name.
- With `harness.run`, Claude Code loads none of its own MCP servers. To give it some, use [`mcp_servers`](/step-types/harness/claude#mcp-servers). Dagu refuses the options `--mcp-config`, `--strict-mcp-config`, `--allowed-tools`, `--disallowed-tools`, and `--permission-prompt-tool`.
- With `harness.run` and `agent.run`, the step fails when the CLI could not connect to the tool, even if the CLI reports success.

## Chat with a Coding Agent {#agent-chat-steps}

In a `harness.run` or `agent.run` chat step, the CLI of a coding agent runs once per turn and continues its session. The agent therefore remembers every earlier turn.

```yaml
working_dir: /srv/repos/app

steps:
  - id: plan
    action: harness.run
    with:
      provider: claude
      prompt: Read issue 42 and propose a fix. Change no files yet.
      chat: true
```

| Action | Providers |
|---|---|
| `chat.completion` | Every provider |
| `harness.run` | `claude`, [ACP agents](#acp-agents) |
| `agent.run` | `claude`, `codex`, [ACP agents](#acp-agents) |

A `harness.run` chat step can run in a [sandbox](/writing-workflows/sandbox/agents), but not in a container.

### What the Agent Remembers

Dagu keeps the session with the run, not in the folder of the CLI, such as `~/.claude`. It puts the session files there for each turn and removes them afterwards. The sessions of a workflow therefore do not appear among your own.

A turn becomes part of the conversation when the CLI ends by itself, with success or failure. A turn that ends by a timeout, a stop, or a signal is lost. A retry continues from the last turn that was kept. A turn also fails when the CLI has written no session file, because the conversation could not go on.

### ACP Agents {#acp-agents}

An [ACP agent](/step-types/harness/acp) keeps its session itself, and Dagu loads that session for each turn. The agent must support `loadSession`.

- **No automatic retry after the prompt.** When a turn fails after the agent may have received its prompt, Dagu does not retry it. The chat waits with the error, even after the first turn. Check what the agent did, then send a message to go on.
- **A kept answer is used again.** When the run dies or is stopped after the agent answered, but before the step ended, a retry ends the step with that answer and does not start the agent. The prompt must be the same, the reply at most 1 MiB, the outputs at most 64 KiB of UTF-8 text, and neither may contain a masked value. Otherwise, a chat waits for your next message, and in any other step only a retry by a person sends the prompt again.
- **The session belongs to one setup.** A later turn needs the same provider, endpoint or command, and working directory.
- **The step runs on the server's host.** Dagu refuses it on a worker, in a sandbox, and in a container. `ask_user` is not available.

### Refused Options

Dagu decides which session the CLI continues. It refuses settings that could change this. In `harness.run` and `agent.run`, these are:

- `with.session` and `with.fallback`
- variables in `env` that make the CLI choose a session, such as `CLAUDE_CODE_RESUME_FROM_SESSION`. Do not set such a variable in a settings file of the CLI either. Dagu does not check these files.

In `harness.run`, Dagu also refuses:

- options that select, copy, move, or turn off a session, such as `--resume`, `--continue`, `--session-id`, `--fork-session`, `--no-session-persistence`, and `--worktree`
- `--input-format` with a value other than `text`, because the CLI would then ignore each message
- short options in `args`, such as `-r`, and option values that start with `-`, because Dagu cannot tell what they do

## Continue a Conversation Across Steps {#continue-a-conversation-across-steps}

`with.conversation` gives a conversation a name. Later `harness.run` and `agent.run` steps with the same name continue it, so an agent can carry out what an earlier step and a person agreed on.

```yaml
working_dir: /srv/repos/app

steps:
  - id: plan
    action: harness.run
    with:
      provider: claude
      prompt: Propose a fix for issue 42. Change no files yet.
      chat: true
      conversation: main

  - id: implement
    action: harness.run
    depends: [plan]
    with:
      provider: claude
      args: ["--permission-mode", "acceptEdits"]
      prompt: Implement the plan that we agreed on.
      conversation: main
```

When the person ends the chat of `plan`, `implement` runs one turn in the same conversation. The agent knows the plan and what the person said about it.

- **Order:** In one DAG, each step of a conversation must depend on the one before it, through `depends` or a reference to its output.
- **Provider:** In one DAG, all steps of a conversation use the same provider. They can mix `harness.run` and `agent.run`, and can run on different hosts. The [providers](#agent-chat-steps) and [refused options](#refused-options) of agent chat steps apply.
- **With or without a chat:** A step can have `chat: true` or `ask_user: true` beside `conversation`. Without them, it runs one turn and ends. It can then also have `output_schema` or `repeat_policy`.
- **Retry:** A step without `chat` and `ask_user` runs its prompt again, after the last turn that was kept. The agent then repeats what the failed turn did, so the work must be safe to repeat. A chat step [answers its message again](#lifecycle). Other rules apply to [ACP agents](#acp-agents).
- **Name:** A name has 1 to 64 letters, digits, `_`, `.`, or `-`. It cannot contain `${...}`. A step without `conversation` has a conversation of its own.

`dagu chat show` and the REST API show the whole conversation for each of its steps, and name the step of every turn. The REST API leaves out the turns of runs in a [workspace](/web-ui/workspaces) that you cannot access.

A `chat.completion` step has no `conversation`. It continues the messages of the steps in its [`depends`](/step-types/llm/messages#sessions).

### In Sub-DAGs

A conversation belongs to the **root run**, the run at the top that no other run called. When a step of a sub-DAG names `main`, it continues the `main` of the root run. Two root runs never share a conversation.

- The root run and its sub-DAG runs can reach the conversation at the same time. One step then waits until the turn of the other ends, and its log says so. The wait counts toward `timeout_sec`.
- The sub-DAG run must be in the same [workspace](/web-ui/workspaces) as the root run. Otherwise the step fails.
- A secret that only the sub-DAG declares is not masked in the turns of other runs. Declare it in the root DAG when the conversation can contain it.

## Ask for Approval After the Chat {#the-approval-gate}

A chat step can have `approval:`. The step then waits for an [approval](/writing-workflows/approval) when the chat has ended. An ask_user step can have one too, and waits for the approval after a turn without a question.

```yaml
secrets:
  - name: OPENAI_API_KEY
    provider: env
    key: OPENAI_API_KEY

steps:
  - id: plan
    action: chat.completion
    output: PLAN
    with:
      provider: openai
      model: gpt-5
      prompt: Propose a migration plan.
      chat: true
    approval:
      prompt: Proceed with this plan?
      input: [FEEDBACK]

  - id: migrate
    depends: [plan]
    run: ./migrate.sh
```

1. While the chat goes on, the step cannot be approved, rejected, or pushed back. The REST API answers `400`.
2. **Finish chat** ends the chat, and the UI shows the approval under the conversation.
3. **Approve** lets the next steps run. **Reject** ends the run. **Retry** (push back) sends the prompt of the step and your feedback to the agent as a new turn of the same conversation, and the chat goes on.

Before the approval, you can also open the chat again: select **Back to chat** and send a message. After the approval, the chat takes no more messages, because the next steps already use the last reply. For the same reason, a chat without an approval cannot be opened again.

A DAG with an approval gate [cannot set `worker_selector`](/writing-workflows/approval#limitations).

## Chat Steps on Workers

A DAG with a chat, ask_user, or conversation step can run on a [worker](/server-admin/distributed/workers/), through `worker_selector` or the default execution mode. A waiting chat step in a sub-DAG run also frees the worker slots of the runs that called it.

- **The next turn can run on another worker.** The conversation moves with the run, because the coordinator's host keeps it. Files that an earlier turn changed in the working directory stay on the first worker.
- **The worker must support these steps.** Dagu does not send the run to a worker with an older release. If no other worker matches, the run waits with the reason `NoMatchingWorker`, or it fails with `no worker runs chat steps: upgrade the matching workers`.

### When No Worker Is Up {#no-worker}

While a scheduler runs, you can send a message or end a chat although no matching worker is up, for example when workers start on demand. Dagu stores the message, and the run waits for a worker without a time limit. The chat shows **Message saved. Waits for a worker with** and the labels that the worker needs. `dagu chat`, the REST API, and MCP report the wait too. Do not send the message again: a second one fails with `409` until the first is answered.

[When No Worker Is Up](/writing-workflows/human-in-the-loop#no-worker) describes this wait for every step that waits for a person.

## Where Conversations Are Stored

A `chat.completion` step keeps its messages with the run, as [every `chat.completion` step](/step-types/llm/messages#sessions) does.

For `harness.run` and `agent.run`, Dagu stores the session files of the CLI and a record of each turn in the directory of the root run. The records contain the prompts and the replies, with the secrets of the run masked. The UI, the CLI, and the API show only these records. The session files are not masked, but only the user that runs Dagu can read them.

- **Retention:** A conversation is deleted with its run, by [`hist_retention_days`](/server-admin/delete-old-runs), by [server-wide retention](/server-admin/delete-old-runs#server-wide-retention), or by `dagu rm --history`.
- **Size:** The files of one conversation can take up to 256 MiB. A turn that would exceed the limit fails and is not kept. To change it, set `conversations.max_size` in bytes, or `DAGU_CONVERSATIONS_MAX_SIZE`. With workers, set it on the coordinator's host.

```yaml
# config.yaml
conversations:
  max_size: 268435456
```

### Files of an Interrupted Turn {#interrupted-turn}

When Dagu is killed or the host stops during a turn, the session files stay in the folder of the CLI, such as `~/.claude`. Dagu removes them the next time it starts on that host, or runs a workflow there. If it cannot remove a file, it logs a warning and tries again at the next start.

Each host that runs these steps, workers included, needs:

- **A data directory that Dagu can write to.** It records there which files to remove. Without it, a turn fails with `chat: record the files of the turn`.
- **A fixed host name, if it is a container** that keeps the folder of the CLI in a volume. A host removes only the files that it recorded under its own name. Set `hostname` in Docker Compose, or `--hostname` in `docker run`.

## Validation Errors

`dagu validate` refuses these settings. For an ask_user or a conversation step, the messages name that kind of step.

| Problem | Error |
|---|---|
| `chat` and `ask_user` on one step | `chat and ask_user cannot be set together` |
| `output_schema`, `repeat_policy`, `session`, or `fallback` on a chat step | `<key> is not valid in a chat step` |
| A chat step in `handler_on` | `chat and ask_user steps cannot be used in handler_on.<handler>` |
| A chat step in `foreach.steps` | `chat and ask_user steps cannot be used inside foreach.steps` |
| `chat` or `ask_user` in the `llm` block of the DAG | `<key> is not valid in a DAG-level llm block` |
| `chat`, `ask_user`, or `conversation` in the `harness` defaults of the DAG | `<key> is not valid in DAG-level harness defaults` |
| `chat`, `ask_user`, or `conversation` in a `fallback` entry | `declare <key> on the step itself` |
| A provider that cannot hold a conversation, such as `codex` in `harness.run` | `the provider "<name>" cannot hold a conversation in <action>; use ...` |
| A `harness.run` chat step in a container | `a chat step of harness.run cannot run in a container` |
| A CLI option that selects or turns off a session | `option_conflict: option "<key>" can select, fork, or turn off a session ...` |
| A variable that makes the CLI choose a session | `the variable <name> can make the CLI select, fork, or move a session ...` |
| Steps of one conversation with different providers | `steps "<a>" and "<b>" name the conversation "<name>" with the providers ...` |
| Steps of one conversation that could run at the same time | `steps "<a>" and "<b>" name the conversation "<name>" and could run at once ...` |

## Related

- [Human-in-the-Loop](/writing-workflows/human-in-the-loop): waiting, resuming, and stopping a waiting run
- [Approval Gates](/writing-workflows/approval)
- [LLM Completion](/step-types/llm/)
- [Coding Agents](/step-types/harness/)
- [`dagu chat`](/getting-started/cli#chat)
