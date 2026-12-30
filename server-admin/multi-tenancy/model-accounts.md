---
description: Keep the AI agents of different teams or customers apart at the model provider, with separate keys, prompt caches, sign-ins, sandboxes, and network rules.
---

# AI Agents and Model Accounts

An agent sends its requests to a model provider under an account. The provider keeps accounts apart, not the namespaces, sandboxes, or servers that the requests come from. To separate two tenants there, give them different accounts.

## Choose the Account for Each Tenant {#choose}

- **Teams that may share costs and a cache:** one [shared key](/features/connections/models#shared-keys) for all namespaces.
- **Teams with separate costs or caches:** a [model connection](/features/connections/models) with a key of its own in each namespace.
- **Customers:** a key from an account that no other customer uses, both on [a server for each](./customers) and in [namespaces of one server](./run-only).

Run the agent in a [sandbox](/writing-workflows/sandbox/agents). Dagu adds the key of a model connection outside the sandbox, so an agent that follows a hidden instruction cannot send the key away.

Set [`ai.require_connections`](/features/connections/models#require-connections) to `true` in the `config.yaml` of the server and of each worker to make model steps fail when they have no connection.

## Which Account a Step Uses {#which-account}

| The step uses | Account | Can the agent read the credential? |
| --- | --- | --- |
| Model connection with its own key | That of the key | Only when the agent runs on the server without a sandbox |
| Model connection with a shared key | The same in every namespace that has the key | Only when the agent runs on the server without a sandbox |
| API key in a [secret](/writing-workflows/secrets) | That of the key | Yes |
| [Sign-in](/writing-workflows/sandbox/agents#sign-in) of Claude Code or Codex in a sandbox | That of the person who signed in, for all steps of the namespace on that host that use the sign-in | Yes |

A sign-in of Claude Code can also give the agent the [connectors](https://code.claude.com/docs/en/mcp#use-mcp-servers-from-claude-ai) of the person's claude.ai account, such as Gmail or Google Drive. To turn them off, set `ENABLE_CLAUDEAI_MCP_SERVERS: "false"` in the `env` of the step.

## What a Shared Account Shares {#shared-account}

### Prompt Cache {#prompt-cache}

Providers keep the start of recent prompts for a short time, so that a repeated start costs less. A request uses the cache only when its start is exactly the same, and it never gets text of another request. But the token counts and the speed of an answer can show that somebody sent the same start before.

| Provider | Separate caches for each |
| --- | --- |
| Claude API, Claude Platform on AWS, Microsoft Foundry | [Anthropic workspace](https://platform.claude.com/docs/en/build-with-claude/prompt-caching#cache-storage-and-sharing) |
| Claude on Amazon Bedrock and Google Cloud (Google-managed) | [Organization](https://platform.claude.com/docs/en/build-with-claude/prompt-caching#cache-storage-and-sharing) |
| OpenAI | [Organization](https://developers.openai.com/api/docs/guides/prompt-caching) |

A key belongs to one [Anthropic workspace](https://platform.claude.com/docs/en/manage-claude/workspaces) or organization. Two keys of the same one share its cache.

### Stored Files and Results {#stored-data}

Some providers also store uploaded files, batch results, and earlier responses in the account. Whoever has a key can read what this key reaches. With a model connection, an agent cannot upload, list, or download them, since Dagu passes on only requests to the model. But such a request can use a stored file or response whose ID the agent knows.

### Rate Limits and Costs {#usage}

Requests with one key count together. One tenant can use up the rate limit of the others, and the bill does not say which tenant caused a cost. The limits of an organization also apply to all its workspaces together.

## Keep Agents Apart on One Server {#agents}

Agents of tenants that share a server need more than separate accounts:

- **Run each agent in a [sandbox](/writing-workflows/sandbox/agents).** On the server itself, it runs as the Dagu user, and can read the keys of all connections.
- **Use a sandbox [without a name](/writing-workflows/sandbox/reuse#named-or-temporary)** when one namespace handles the data of several tenants. A named sandbox keeps files and agent sessions for the next step. Other namespaces cannot use it.
- **Give each tenant a working directory of its own.** The agent can read and change everything in it that the step does not [exclude](/writing-workflows/sandbox/files).
- **List the destinations in [`network`](/writing-workflows/sandbox/network).** Without a list, the agent can send what it reads to any public address that the [host](/writing-workflows/sandbox/manage#deny-network) does not refuse. Tools that the model provider runs itself, such as a web search, do not follow the list.
