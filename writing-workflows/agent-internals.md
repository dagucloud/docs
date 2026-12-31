---
description: What an Agent DAG costs, when it stops, how long conversations are shortened, and what it keeps when it waits for a person or is retried.
---

# Agent DAG Internals

This page explains what a run of an [Agent DAG](/writing-workflows/agent) costs, which limits stop it, and what it keeps when it waits for a person or is retried. To write an Agent DAG, start with [Agent DAGs](/writing-workflows/agent).

## What Each Turn Sends {#the-conversation}

In each turn, the agent sends one request to the model and gets back the actions to run. The request contains, in this order:

- **The actions** that the model can choose from.
- **Instructions:** your `llm.system` text and the rules of the loop.
- **The tasks:** the name and description of each task.
- **The conversation:** every earlier action of the agent, and the report of its result.
- **The status:** the status of each task, and every answer that a person has given.

The conversation grows with every turn, and all of it is sent again. In a run of 40 turns, the report of turn 10 is sent up to 30 more times. A [prompt cache](#prompt-cache) lowers the price of the repeated part, but does not remove it. To keep a run cheap:

- Keep reports small. A sub-workflow can [publish only what the agent needs](/writing-workflows/agent#reporting-from-a-sub-workflow).
- Keep `llm.system` and the task descriptions short.
- Lower `llm.max_tool_iterations` for a run that should need few turns.

`llm.max_tokens` limits one reply of the model, not the whole run. `llm.stream` and `llm.thinking` have no effect in an Agent DAG.

## Prompt Cache {#prompt-cache}

Each request begins with everything that the request of the turn before sent ahead of the status. A provider that caches prompts can read that part from its cache for less than the input price.

- With `anthropic`, the cache is opt-in, and Dagu asks for it in every turn, also from a server that `base_url` names. A turn pays 1.25 times the input price for the part it adds to the cache, and the next turn reads that part for a tenth of the input price. The cache keeps a part for five minutes after its last use.
- Once Dagu [shortens old reports](#context-window), each turn shortens the reports that are no longer among the newest `observation_keep_recent`. The request then differs from the one before at the first of them, and the turn writes everything after it to the cache again.

The [model usage](/step-types/llm/reference#model-usage) counts the tokens read from and written to the cache.

## See What a Run Costs {#cost-observability}

The **Chat** tab shows the model and the token counts of each reply, so you can see the conversation grow. The run details add up the [model usage](/step-types/llm/reference#model-usage) of all steps, with the cost when the provider reports it. The agent's own requests count toward the step `__agent__`.

Dagu cannot stop a run at a cost limit. Limit the turns and the size of the conversation instead. If you need a cost limit, [request it](https://github.com/dagucloud/dagu/issues).

## Long Conversations {#context-window}

A model accepts only a limited number of tokens per request, its context window. Dagu shortens old reports before a conversation gets too long:

```yaml
llm:
  max_context_tokens: 200000      # start to shorten at this size
  observation_keep_recent: 20     # keep this many reports complete
  observation_max_bytes: 524288   # cut each new report at this size
```

These are the defaults. When a request reaches `max_context_tokens`, Dagu replaces every report except the newest 20 with one line, and continues to do so for the rest of the run:

```text
turn 3: run_tests → failed (exit 1)
```

Dagu does not know the context window of your model. Set `max_context_tokens` below it, with enough room for the next reply.

If the provider still rejects a request as too long, Dagu also shortens the newest reports and sends the request once more. If that fails too, the [next model](#decision-calls) gets it.

To turn a setting off, set it to `0`:

- `max_context_tokens: 0` shortens reports only after the provider has rejected a request as too long.
- `observation_keep_recent: 0` never shortens a report.
- `observation_max_bytes: 0` never cuts a new report.

## Limits

| Limit | Default | Setting | When it is reached |
|---|---|---|---|
| Turns in a run | 50 | `llm.max_tool_iterations` | The run fails and names the open tasks. |
| Actions at the same time | Unlimited | `max_active_steps` | The other actions of the turn wait. |
| Runs of one action | 5 | Fixed | The action does not run. The agent gets an error and goes on. |
| Questions to a person in a run | 5 | Fixed | The question is not asked. The agent is told to decide without an answer. |
| Replies in a row without an action | 1 | Fixed | The first one gets a reminder. The second one fails the run. |
| Size of a report | 512 KiB | `llm.observation_max_bytes` | The report is cut. |
| Log lines in a report | The last 40 of stdout and of stderr | Fixed | The agent does not see older lines. |
| Each output value of a child run, when the child does not choose its outputs | 2,000 bytes | Fixed | The value is cut. |
| Output that a step captures | 1 MiB | [`max_output_size`](/writing-workflows/yaml-specification#history-and-output-limits) | The step fails. |

- The limits on reports affect only what the model reads. The logs and outputs of the steps stay complete.
- `llm.observation_max_bytes` also cuts the copy of a person's answer that each turn sends. The human task keeps the full answer.
- An action that does not exist, or a call with invalid arguments, uses a turn too.

## When a Model Request Fails {#decision-calls}

Dagu retries a request after a rate limit, a server error, or a network failure. [Automatic Retries](/step-types/llm/reliability#retries-and-availability) lists the errors and the waits. It does not retry an error that would stay the same, such as an invalid key. When a model cannot answer, the next entry of the [`llm.model` list](/writing-workflows/agent#model-fallback) gets the same conversation.

The agent then stays with the model that answered, and does not return to an earlier entry. Only after a wait for a person does it start with the first entry again.

When no model is left, the run fails, and its error names each model with its reason. A failed request does not use a turn.

Each entry of the list can set its own `temperature`, `max_tokens`, `top_p`, `base_url`, `api_key_name`, and `provider_order`. The agent itself has no `retry_policy`.

## Waiting and Retrying {#durability-and-recovery}

When an action waits for a person, the run shows `Waiting` and its process ends. When every waiting action has its answer, the agent goes on where it stopped. `dagu retry` on a failed run starts the agent from the beginning:

| | After an answer | After `dagu retry` |
|---|---|---|
| Conversation | Goes on | Starts empty |
| Tasks | Keep their status | Are all open |
| Limits | Earlier turns, actions, and questions count | Start at zero |
| Model | The first entry of `llm.model` | The first entry of `llm.model` |
| DAG definition | The one that the run started with | The one that the run started with |

After a retry, the agent can run actions again that have already succeeded. Make actions with side effects safe to repeat.

When several actions of a turn wait for a person, the agent gets the reports of the whole turn after the last answer.

A run that you stop while it waits for an action keeps its conversation and tasks after `dagu retry`, and the action waits for the person again. An action with an `approval` runs again first. A question that the agent asked with `ask_user` is not opened again, but the agent can ask it once more.

## Secrets {#secrets-in-the-transcript}

Dagu masks the values of declared [`secrets`](/writing-workflows/secrets#masking) in the requests to the model and in the conversation that it stores. The **Chat** tab shows the masked text.

The inputs that the agent gave to an action are stored masked too. When a call of another workflow has to run again and its inputs contained a secret, the action fails, and the agent can choose it again.

Other sensitive values are not masked, such as a password in `env` or in a file that a step prints. The model provider gets them, and everyone who can open the run can read them. Declare such values as `secrets`.
