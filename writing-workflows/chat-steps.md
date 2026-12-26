---
description: Talk with an agent inside a workflow. A chat step replies and waits for a person, continues the conversation on each message, and succeeds when the person ends the chat.
---

# Chat Steps

A chat step lets a person talk with an agent inside a run. The agent replies to the step's prompt, and the step waits. The person sends a message, and the agent continues the same conversation. When the person ends the chat, the step succeeds with the agent's last reply, and the steps after it run.

`with.chat: true` makes a [`chat.completion`](/step-types/llm/), [`agent.run`](/step-types/agent-run), or [`harness.run`](/step-types/harness/) step a chat step.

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

`secrets` passes `OPENAI_API_KEY` from the environment of the Dagu process to the step. Without it, the step fails before any request with `no API key provided`. See [Making the Key Reachable](/step-types/llm/providers#making-the-key-reachable).

1. `plan` runs its first turn on its prompt. The reply is in the step's log, and the step and the run enter `Waiting`.
2. Open the run and select **Reply**. Type a message, such as `Do it during the Saturday window.`, and press Enter. The run resumes, the model answers, and the step waits again.
3. Select **Continue to record**. The chat ends, `plan` succeeds, `PLAN` holds the last reply, and `record` runs.

![The chat of the plan step beside the graph: the conversation, and a box with Continue to record and a message field](/chat-step-panel.png)

The same from a shell on the host of the runs:

```bash
dagu chat send --run-id <run-id> --step plan my-dag "Do it during the Saturday window."
dagu chat end --run-id <run-id> --step plan my-dag
```

## How a Chat Step Runs {#lifecycle}

```mermaid
stateDiagram-v2
    direction LR
    state "Turn" as Turn
    state "Waiting" as Waiting
    [*] --> Turn: the step's prompt
    Turn --> Waiting: turn succeeds
    Turn --> Failed: turn fails
    Waiting --> Turn: message
    Waiting --> Succeeded: end the chat
    Waiting --> Aborted: stop the run
```

- **Turn.** One run of the agent on one prompt: the step's prompt first, then each message. In `chat.completion`, a turn is one answer of the model, tool calls included. In `agent.run` and `harness.run`, it is one run of the CLI. The turn's reply is the step's stdout, and its outputs are the step's outputs.
- **Waiting.** After each turn, the step waits for a person. Steps that depend on it do not start. When nothing else in the run can run, the run shows `Waiting` and its process exits, as for an [approval gate](/writing-workflows/human-in-the-loop#lifecycle). No process runs and no worker slot is held while a chat step waits.
- **Message.** A run that still runs other steps takes the message itself and starts the turn that answers it. Otherwise the message is stored with the run, and the run resumes. The step shows `Not Started` until the turn starts.
- **End of the chat.** The step succeeds with the outputs of its last turn, and the run goes on. A step with `approval:` waits for its approval instead; see [The Approval Gate](#the-approval-gate).
- **Stop the run.** To abandon a chat, [stop the run](/writing-workflows/human-in-the-loop#stopping-a-waiting-run). A waiting chat step waits until a person acts or the run is stopped; it has no timeout.

Rules:

- `timeout_sec` limits each turn, not the whole chat.
- A turn that fails fails the step, and its `retry_policy` applies. A retry of a turn that answered a message answers the same message. A retry of the run or the step continues the conversation.
- A message is the prompt of its turn, as written. Dagu does not evaluate `${...}` in it and adds nothing to it: no `with.stdin`, no list of skills. The step's prompt and `with.stdin` go to the first turn and to a [push-back](#the-approval-gate) turn only.
- A message can be up to 65,536 bytes.
- A chat step cannot be a `handler_on` step or a step in `foreach.steps`, and cannot have `repeat_policy` or `output_schema`.

### If Dagu Stops Before the Run Resumes {#interrupted-resume}

The server or `dagu chat` stores a message or the end of a chat first, and resumes the run second. If that process dies in between, a running scheduler resumes the run by itself, usually within two minutes. Do not send the message again.

- The same holds for an approval, a push-back, a rejection in a sub DAG run, and an answer to a coding agent's question.
- A sub DAG run resumes only while its root run waits. Once the root run has ended, nothing resumes.
- When the resume itself keeps failing, the scheduler tries six times with growing waits, then logs `Gave up resuming a DAG run after its manual action`. The message stays stored. Continue the run with `dagu retry --run-id <run-id> <dag>`. For a sub DAG run, name the next step to run: `dagu retry --run-id <root-run-id> --sub-run-id <id> --step <step> <root-dag>`.
- Without a running scheduler, continue the run with `dagu retry` as well.

## Talk to a Chat Step

The UI, the CLI, and the API follow the same rules. Sending a message and ending a chat need the permission to run the DAG, and each writes an audit entry: `dag_step_chat_message`, with the size of the message but not its text, or `dag_step_chat_end`.

### In the UI

Open the run and select **Reply**, or select the waiting step in the graph. On a wide window, the chat opens in a tab of the right column, and you can switch to another tab without losing a message you have not sent. On a narrow window, and for a sub DAG run, the chat is on the **Actions** tab. The run's **Action required** list shows waiting chat steps beside waiting human tasks. The **Chat** tab under the graph keeps the conversation of every chat step.

- **To send a message,** type it and press Enter, or select **Send**. Shift+Enter starts a new line.
- **To accept the last reply,** select the button above the message field. It ends the chat and names what follows: **Continue to record** when one step waits for this one, **Continue** when several do, and **Finish chat** when none does or the step has an approval gate. When the step has an `output`, the line beside the button says which variable the last reply becomes.
- **To go back after Finish chat,** select **Back to chat** under the conversation and send a message. This works while the step waits for its approval. Without an approval gate, the next steps already have the last reply, so the chat cannot open again.
- **For an [ask_user](#let-the-agent-ask) step,** the question is highlighted. Answer it, or select **Finish without answering**.
- **While a turn runs,** a `chat.completion` reply appears as the model writes it. An `agent.run` or `harness.run` turn shows the time it has taken, with its log under **Show log**, and its reply when the turn ends. For Claude Code and Codex in `harness.run`, the log shows [what the agent does](/step-types/harness/#live) as it happens. You can write the next message, and send it after the reply.
- **An image in a reply** shows as a link, so a reply cannot make your browser contact another site.
- **A chat that its run stopped,** by a failure or a stop, shows its conversation without a message field.

### From the CLI

[`dagu chat`](/getting-started/cli#chat) `show`, `send`, and `end` read and change the runs on the host where they run. They need no server.

```text
$ dagu chat send --run-id "$RUN_ID" --step plan plan "Take plan B."
assistant:
Plan B: ...

Step plan waits for a message.
$ dagu chat end --run-id "$RUN_ID" --step plan plan
Ended the chat of step plan; DAG-run resumed.
```

`send` runs the resumed run in the foreground until it waits again or finishes, then prints the reply. A run whose queue is configured, or that needs a worker, is left to the scheduler instead, and the command says so. Add `--sub-run-id` for a step in a sub DAG run.

### With the REST API

```bash
STEP=$DAGU_URL/dag-runs/plan/$RUN_ID/steps/plan

curl -s -X POST "$STEP/messages" -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"message": "Take plan B."}'
# {"dagRunId":"0358h8yQH2XNcagQeahnpW","resumed":true,"stepName":"plan"}

curl -s "$STEP/messages" -H "$AUTH"      # the conversation
curl -s -X POST "$STEP/end-chat" -H "$AUTH"
```

| Response | When |
| --- | --- |
| `200` with `dagRunId`, `stepName`, and `resumed` | The message or the end is accepted. `resumed` tells whether the run goes on: it was running, or it resumed. `workerWait` is set while the run [waits for a worker](#no-worker). |
| `400` | The step is not a chat step, or the message is empty or longer than 65,536 bytes. |
| `404` | The run or the step does not exist. |
| `409` | The step does not wait for a message: a turn is pending or runs, or the chat or the run has ended. Also when the run needs a worker, none is up, and the run cannot wait for one, such as that of a library DAG. |
| `503` | The run would wait for a worker or in a queue, but no scheduler runs. Nothing is stored. |
| `504` | A running run has not answered within seven seconds. It can still take the action, so check the step first. |

A step of a sub DAG run has the same endpoints under `/dag-runs/{name}/{dagRunId}/sub-dag-runs/{subDAGRunId}/steps/{stepName}`. See [Chat Steps](/web-ui/api#chat-step-endpoints) in the REST API reference.

In the run details, a chat step's `step` has `chat: true`. Its node has `chat` once a person acted on it: `messagePending` while a message waits for its turn, and `endedAt` and `endedBy` once the chat ended. The node never holds the text of a message.

## Agent Chat Steps

An `agent.run` or `harness.run` chat step holds one conversation of its CLI. Each turn after the first resumes the CLI's session, so the agent recalls every earlier turn.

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
| `agent.run` | `claude`, `codex` |
| `harness.run` | `claude` |

Dagu keeps the conversation with the run, not in the CLI's own folders:

- Before each turn, Dagu copies the conversation's files to the folder where the CLI reads them. The first turn starts a session, and each later turn resumes it.
- A turn whose CLI exits on its own, with success or failure, is kept. A turn that the step's timeout, a stop, or a signal ended keeps nothing, and a retry runs from the last kept turn.
- After every turn, Dagu removes the session's files from the CLI's folders, `~/.claude` included, so no session of a chat step stays among the account's own sessions. If Dagu is killed or the host stops during a turn, Dagu removes them the next time it starts on that host. See [Files of an Interrupted Turn](#interrupted-turn).
- A turn whose CLI wrote no session file fails, since the conversation could not continue.

A chat step decides which session the CLI resumes and what it reads, so `dagu validate` refuses:

- `with.session` and `with.fallback`, and `chat` in DAG-level `harness:` defaults or a `fallback` entry.
- In `harness.run`: an option that selects, forks, moves, or turns off a session, such as `--resume`, `--continue`, `--session-id`, `--fork-session`, `--no-session-persistence`, or `--worktree`; a short option in `args`, since Dagu cannot tell which option it is; an option value that starts with `-`; and `--input-format` other than `text`, with which the CLI would ignore each message.
- A variable in `env` that makes the CLI pick a session, such as `CLAUDE_CODE_RESUME_FROM_SESSION`. This check is best-effort: a settings file of the CLI can still set such a variable.
- A `harness.run` chat step in a container. It can run in a [sandbox](/writing-workflows/sandbox/agents).
- `codex` in `harness.run`. Use `agent.run` for a `codex` chat step.

`agent.run` and `harness.run` treat `chat` as a key of Dagu. It never passes to the CLI as a flag.

## The Approval Gate

A chat step can have `approval:`. Its gate opens when the chat ends.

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

- While the chat waits for a message, the step offers no approval: the `approve`, `reject`, and `push-back` endpoints answer `400`.
- **Finish chat** ends the chat and leaves the step waiting for its approval, which the UI then shows under the conversation. A message sent before the approval opens the chat again, and the step waits for its approval once more when that chat ends. After the approval, a message answers `409`.
- **Approve** lets the steps after it run. **Reject** ends the run, as on any step.
- **Push back** runs a turn on the step's prompt and the reviewer's feedback, in the same conversation, and the chat then waits for a message again. In `agent.run` and `harness.run`, the turn resumes the session; its prompt does not name the log of the earlier turn.
- As for any approval gate, a DAG with one cannot set `worker_selector`. See [Approval Gates](/writing-workflows/approval#limitations).

## Let the Agent Ask {#let-the-agent-ask}

`with.ask_user: true` gives the agent the tool `ask_user`. The agent works on its own and the step waits only when the agent asks a question.

```yaml
steps:
  - id: fix
    action: agent.run
    with:
      provider: claude
      connection: anthropic-main
      model: sonnet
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

- The tool is the one of [Agent DAGs](/writing-workflows/agent): `ask_user`, with one string argument, `question`. A call records the question and tells the agent to end its turn.
- A turn that asked leaves the step waiting. The question is the reply that the person sees in the UI, `dagu chat show`, and `GET …/messages`. The person answers with a message, as to a chat step, and the answer is the next turn's prompt, in the same conversation.
- A turn that asked more than once has every question as its reply, in the order of the calls, separated by a blank line.
- A turn that asked nothing ends the conversation: the step succeeds with that turn's outputs. A step with `approval:` waits for its approval instead.
- A person can end the conversation while it waits, as with a chat step.

Rules:

- `ask_user` takes the actions and providers of a chat step, and every rule of [Agent Chat Steps](#agent-chat-steps). A step cannot set both `chat` and `ask_user`.
- `ask_user` counts against `max_tools`, and no other tool of the step can take its name.
- In `chat.completion`, the tool joins the step's tools, and the response that calls it ends the turn.
- In `agent.run` and `harness.run`, the CLI reaches the tool through an MCP server that Dagu runs for each turn, also in a step without `dags`. A CLI that exits with 0 without reaching that server fails the step.
- A `harness.run` ask_user step runs Claude Code with `--strict-mcp-config`, so the CLI loads none of its own MCP servers, as with [`mcp_servers`](/step-types/harness/claude#mcp-servers). The step refuses the options `--mcp-config`, `--strict-mcp-config`, `--allowed-tools`, `--disallowed-tools`, and `--permission-prompt-tool`.
- In the run details, an ask_user step's `step` has `askUser: true`. When the agent ended the conversation, its node has `chat.endedAt` with no `endedBy`.

## Continue a Conversation Across Steps {#continue-a-conversation-across-steps}

`with.conversation` names a conversation that an `agent.run` or `harness.run` step continues. A later step works with what an earlier one and a person agreed on.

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

`plan` is a chat step. When the person ends the chat, `implement` runs one turn in the same conversation, so the agent knows the plan and the person's answers.

- The name has 1 to 64 letters, digits, `_`, `.`, or `-`, and no `${...}` reference. It is a key of Dagu, never a CLI flag.
- The name belongs to the root DAG run. A step of a sub DAG run that names `main` continues the root run's `main`. Two root runs never share a conversation. A chat step that names no conversation has one of its own.
- A step may set `chat: true` or `ask_user: true` beside `conversation`. Without either, the step runs one turn: it resumes the conversation, is kept when its CLI exits on its own, and keeps nothing on a timeout, a stop, or a kill. A retry runs its prompt again from the last kept turn, so the agent repeats what the failed turn did.
- A conversation step has the provider rules of an [agent chat step](#agent-chat-steps). `output_schema` and `repeat_policy` stay valid on a step without `chat` or `ask_user`.
- The steps of a DAG that name one conversation use one provider, and may mix `agent.run` and `harness.run`. Each must depend on the one before it, through `depends` or a reference to its output, so no two run at once. `dagu validate` refuses steps that could.
- The steps of one conversation may run on different hosts: the server's host, or any worker that runs chat steps.
- Steps of different DAG runs of one root are not ordered when the DAG loads. A turn that starts while a turn of another DAG run of the conversation runs fails, naming the conversation.
- A step of a sub DAG run continues a named conversation only when the sub DAG run is in the root run's [workspace](/web-ui/workspaces).
- `GET …/messages` and `dagu chat show` of a conversation step show every kept turn of the conversation, each with the step that ran it. The API leaves out a turn of a DAG run in a workspace that the caller cannot see.
- A conversation step cannot be a `handler_on` step or a step in `foreach.steps`. `conversation` is not valid in DAG-level `harness:` defaults, in a `fallback` entry, or in a `chat.completion` step, whose steps continue messages through [`depends`](/step-types/llm/messages#sessions).

## Where Conversations Are Stored

A `chat.completion` chat step keeps its messages with the run, as any [`chat.completion` step](/step-types/llm/messages#sessions) does.

An `agent.run` or `harness.run` conversation lives in the root DAG run's directory, beside its attempts:

```text
data/dag-runs/<dag>/dag-runs/2026/12/21/
└── dag-run_20261221_090000Z_<run-id>/
    ├── a_20261221_090000_123Z_<attempt>/
    └── conversations/<conversation>-<hash>/   # one folder per conversation
        ├── files/          # the CLI's session files, turn by turn
        ├── turns.jsonl     # one line per kept turn: prompt, reply, step, sender
        └── head.json       # the last kept turn and the active one
```

- The record of each turn holds its prompt and its reply, masked with the run's secrets. The API and `dagu chat show` serve only these records, never the session files.
- The files are readable only by the Dagu user. Dagu never parses them.
- Retention deletes a conversation with its run: [`hist_retention_days`](/server-admin/operations#log-cleanup), [server-wide retention](/server-admin/operations#server-wide-retention), or `dagu rm --history`.
- `conversations.max_size` in the server configuration limits the files of one conversation, 256 MiB by default (`DAGU_CONVERSATIONS_MAX_SIZE`, in bytes). A turn that would pass it keeps nothing and fails.

```yaml
# config.yaml
conversations:
  max_size: 268435456
```

### Files of an Interrupted Turn {#interrupted-turn}

Before a turn places the conversation's files in the CLI's folders, Dagu records them in `agent-turns/` of the data directory on the host that runs the turn. When the turn ends, Dagu removes the files, then the record. The record names folders and the conversation's ID. It holds no prompt or reply.

When Dagu is killed or the host stops during a turn, the files are removed the next time one of these starts on that host:

- `dagu server`, `dagu scheduler`, `dagu worker`, or `dagu start-all`
- a DAG run on the host, such as `dagu start`
- a turn of any agent chat, ask_user, or conversation step

Dagu leaves the files alone while the CLI of the interrupted turn, or another turn of the same conversation, still runs. It never follows a link. When it cannot remove a file, it logs a warning and tries again at the next start.

- **The data directory must be writable** on every host that runs these steps, workers included. Otherwise the turn fails before the CLI starts, with `chat: record the files of the turn`.
- **Containers need a fixed host name** when the CLI's folders, such as `~/.claude`, are in a volume. A host removes only the files recorded under its own host name, so a container that is recreated with a new name leaves the old files in the volume. Set `hostname` in Docker Compose, or `--hostname` in `docker run`.
- **Files left by an older release** have no record. Only the next turn of that step on that host removes them.

## Chat Steps on Workers

A DAG with a chat, ask_user, or conversation step runs on a [worker](/server-admin/distributed/workers/) as any DAG does, through `worker_selector` or the default execution mode.

- Such a run goes only to a worker that reports that it runs chat steps. A worker of an older release does not report it. While no matching worker reports it, the run waits with the reason `NoMatchingWorker`, or the dispatch fails with `no worker runs chat steps: upgrade the matching workers`.
- The conversation stays with the root DAG run on the coordinator's host. A turn on a worker downloads the conversation's files from the coordinator and uploads what the turn added. `conversations.max_size` applies on the coordinator's host.
- A waiting run ends its process on the worker and releases its slot. The next turn runs on whichever worker that runs chat steps claims the resumed run. The worker of an earlier turn may be gone, with its disk.
- A chat or ask_user step may be in a sub DAG run, on a worker of its own or in the process of its caller. Every run that calls it waits too and releases its slot.

### When No Worker Is Up {#no-worker}

Workers may start on demand, such as in a sandbox, and be gone between two turns. A message, an answer, the end of a chat, or an approval is stored also while no matching worker is up:

- The run waits for a worker without a time limit. It takes no queue slot and does not repeat `handler_on.wait`, its mail, or its notifications. A root run that resumes on its own shows `Queued`; one that resumes through a sub DAG run stays `Waiting`, as does every run in between.
- The chat shows **Message saved. Waits for a worker with** and the labels. `dagu chat`, the REST API (`workerWait`), and MCP report the same.
- Within seconds after a matching worker starts, the run resumes and the turn runs once.
- A second message gets `409` until the first one is answered.
- [Stopping the run](/writing-workflows/human-in-the-loop#stopping-a-waiting-run) ends the wait.

The scheduler resumes the run, so it must be running. Without it, a message is refused and not stored; an approval stays stored.

- **A worker that stops just as the run resumes:** a sub DAG run on a worker of its own is held for `coordinator.worker_wait_timeout`, then waits again. `handler_on.wait`, its mail, and its notifications run once more. A root run stays queued for the next worker and keeps its queue slot.
- **A DAG from the library** cannot wait for a worker: the message is refused.
- **An agent session** that asks a question, such as in `agent.run` with `opencode`, continues only on the worker that holds it.

## Limits

- A turn on another worker starts from the conversation's files alone. Edits that an earlier turn made to the run's working directory on another worker are not there.
- A secret that only a sub DAG declares is not masked in the turns of other DAG runs of the same conversation. Declare a secret that the conversation may see in the root DAG.
- Do not downgrade Dagu while a chat or ask_user step waits. An older release does not continue the conversation of an `agent.run` or `harness.run` step and cannot answer an ask_user step. See [Upgrades](/server-admin/upgrades#upgrading-from-2-31-1-or-earlier).
- `codex` holds a conversation only in `agent.run`, not in `harness.run`.

## Errors

`dagu validate` refuses these, among others. For an ask_user step, the errors name an ask_user step.

| Case | Error |
|---|---|
| `chat` and `ask_user` on one step | `chat and ask_user cannot be set together` |
| `output_schema`, `repeat_policy`, `session`, or `fallback` on a chat step | `<key> is not valid in a chat step` |
| A chat step in `handler_on` | `chat and ask_user steps cannot be used in handler_on.<handler>` |
| A chat step in `foreach.steps` | `chat and ask_user steps cannot be used inside foreach.steps` |
| `chat` in a DAG-level `llm` block | `chat is not valid in a DAG-level llm block` |
| `chat` in DAG-level `harness` defaults | `chat is not valid in DAG-level harness defaults` |
| A provider that cannot hold a conversation | `the provider "<name>" cannot hold a conversation in <action>; use ...` |
| A `harness.run` option that selects, forks, or turns off a session | `option_conflict: option "<key>" can select, fork, or turn off a session ...` |
| A variable that makes the CLI pick a session | `the variable <name> can make the CLI select, fork, or move a session ...` |
| Steps of one conversation with different providers | `steps "<a>" and "<b>" name the conversation "<name>" with the providers ...` |
| Steps of one conversation that could run at once | `steps "<a>" and "<b>" name the conversation "<name>" and could run at once ...` |

## Related

- [Human-in-the-Loop](/writing-workflows/human-in-the-loop): waiting, resuming, and stopping a waiting run
- [Approval Gates](/writing-workflows/approval)
- [LLM Completion](/step-types/llm/)
- [Coding agents (`harness.run`)](/step-types/harness/)
- [`dagu chat`](/getting-started/cli#chat)
