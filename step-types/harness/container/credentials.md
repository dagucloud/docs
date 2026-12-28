---
description: Give an agent in a container its API key, a subscription token, or login files, and keep them from the other steps of the workflow.
---

# Credentials in a Container

An agent in a container has only the variables and the files that you give it. The logins on the host, its keychain, and the environment of the Dagu process stay outside.

In a [sandbox](/writing-workflows/sandbox/agents#authentication) (beta), you can also sign in once from the UI, or use a [model connection](../connections), whose key the agent never sees.

## Use an API Key {#environment-variables}

Declare the key under [`secrets`](/writing-workflows/secrets), and name it in the step of the agent. [Run an Agent](./#step-level-container) has the complete workflow for each CLI.

| Agent | Variable |
| --- | --- |
| Claude Code | `ANTHROPIC_API_KEY`, or `ANTHROPIC_AUTH_TOKEN` for a gateway that `ANTHROPIC_BASE_URL` names |
| Codex | `CODEX_API_KEY` |
| OpenCode | The one of the [provider](https://opencode.ai/docs/providers/) in `model`, such as `ANTHROPIC_API_KEY` |

Dagu masks secrets in logs and in the records of the run. The agent has the real value, and can send it anywhere that its network allows.

### Keep It from Other Steps {#step-level-visibility}

Once a step has a `secrets` list, each step gets only the secrets that it names:

```yaml
working_dir: /srv/repos/app

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: test
    run: make test

  - id: review
    depends: test
    action: harness.run
    secrets: [CODEX_API_KEY]
    container:
      image: dagu-codex:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: codex
      args: ["--sandbox", "danger-full-access"]
      prompt: Review this repository.
```

`test` runs without the key. See [Limit a Secret to Some Steps](/writing-workflows/secrets#step-secrets).

## Use a Subscription {#subscription}

### Claude Code {#claude-code}

Create a token once with `claude setup-token`, and pass it as the secret `CLAUDE_CODE_OAUTH_TOKEN`. This also works when you create the token on a Mac.

On Linux, you can mount the login of the host instead:

```yaml
container:
  image: dagu-claude:local
  working_dir: /workspace
  volumes:
    - .:/workspace
    - ${HOME}/.claude:/claude-config
  env:
    - CLAUDE_CONFIG_DIR=/claude-config
```

On macOS, that login is in the keychain, which a container cannot read.

### Codex {#codex}

Create a folder that keeps the login in a file, as the user that runs Dagu:

```sh
mkdir -p ~/.codex-dagu
printf 'cli_auth_credentials_store = "file"\n' > ~/.codex-dagu/config.toml
CODEX_HOME=~/.codex-dagu codex login
```

Then mount it:

```yaml
container:
  image: dagu-codex:local
  working_dir: /workspace
  volumes:
    - .:/workspace
    - ${HOME}/.codex-dagu:/codex-home
  env:
    - CODEX_HOME=/codex-home
```

### OpenCode {#opencode}

Mount the file that `opencode auth login` writes:

```yaml
container:
  image: dagu-opencode:local
  working_dir: /workspace
  volumes:
    - .:/workspace
    - ${HOME}/.local/share/opencode/auth.json:/home/node/.local/share/opencode/auth.json:ro
```

### What to Know About Login Files {#mounted-credential-directories}

- `${HOME}` is the home of the user that runs Dagu, on the host of the step.
- Mount the folders of Claude Code and Codex without `:ro`, since both CLIs renew their login in it.
- The user of the container must be able to read and write them. Set `container.user` when it cannot.
- The agent can read the login, and with the folder of Claude Code also your settings and past sessions.

## Who Can Read What {#what-reaches-the-container}

| Source | Reaches | Masked in logs |
| --- | --- | --- |
| `secrets` of the workflow | All steps, or only those that [name the secret](#step-level-visibility) | Yes |
| `env`, params, and outputs | All steps | No |
| `env` of the step | The step | No |
| `container.env` and `env_file` of the step | The step | No |
| `container.env` and `env_file` of the workflow | [All steps in that container](./#root-level-shared-container), also those that run code of the project, such as `npm test` | No |
