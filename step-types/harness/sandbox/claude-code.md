---
description: Run Claude Code as a harness.run step inside a Docker or Podman container, with a runner image, scoped credentials, and a mounted repository.
---

# Run Claude Code in a Container

`provider: claude` with a step `container:` runs `claude -p "<prompt>"` inside a runner image. The agent sees only the mounted repository, the image's tools, and the credential you pass. Provider options such as `model` and `permission_mode` are on the [Claude Code](../claude) page.

## Requirements

- A Docker or Podman daemon that the Dagu process can reach. See [Docker](./docker) or [Podman](./podman).
- A runner image with `claude` on `PATH`, built below.
- Outbound HTTPS from the container to the Anthropic API.
- A credential. See [Authentication](#authentication).

## Build the Runner Image

Claude Code installs from npm and needs Node.js 18 or later:

```dockerfile
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g @anthropic-ai/claude-code

USER node
```

```sh
docker build -t dagu-claude-runner:local .
docker run --rm dagu-claude-runner:local claude --version
```

The image runs as the `node` user, because Claude Code refuses `--dangerously-skip-permissions` as root. To check the image through Dagu without a model call, run the [smoke test](./images#smoke-test) with `IMAGE=dagu-claude-runner:local AGENT=claude`.

## Run Claude Code {#step-level-container}

```yaml
working_dir: /srv/repos/app

secrets:
  - name: ANTHROPIC_API_KEY
    provider: env
    key: ANTHROPIC_API_KEY

steps:
  - id: review
    action: harness.run
    container:
      image: dagu-claude-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: claude
      model: sonnet
      prompt: Review this repository and list the highest-risk issues.
    output: REVIEW
```

Inside the container, Dagu runs:

```text
claude -p "Review this repository and list the highest-risk issues." --model sonnet
```

The reply is the step's stdout and is saved as `REVIEW`. The container is removed when the step ends.

To let Claude Code edit files, drop `:ro` from the volume and grant edits, for example `args: ["--permission-mode", "acceptEdits"]`. The files are then written as the container user, so set `container.user` to the owner of the repository, such as `"1000:1000"`, when it differs from `node`.

## Authentication

| Credential | Pass it as | Notes |
|---|---|---|
| API key | `ANTHROPIC_API_KEY` | Works with `bare: true` |
| Bearer token | `ANTHROPIC_AUTH_TOKEN` | Typically for an LLM gateway set with `ANTHROPIC_BASE_URL` |
| Subscription token | `CLAUDE_CODE_OAUTH_TOKEN`, created once with `claude setup-token` | Not read when `bare: true` |
| Login files | A mounted Claude Code config directory and `CLAUDE_CONFIG_DIR` | Linux logins only |

Pass a token through `secrets:` as in the example above, so it is masked in logs. To keep it from other steps, list it on the harness step with `secrets: [CLAUDE_CODE_OAUTH_TOKEN]`. See [Credentials](./credentials#step-level-visibility).

`bare: true` skips the keychain and OAuth, so it authenticates only with `ANTHROPIC_API_KEY` or an `apiKeyHelper`.

### Login Files

On Linux, Claude Code keeps its login in `~/.claude/.credentials.json`. Mount the directory and point `CLAUDE_CONFIG_DIR` at it:

```yaml
container:
  image: dagu-claude-runner:local
  working_dir: /workspace
  volumes:
    - .:/workspace:ro
    - ${HOME}/.claude:/claude-config
  env:
    - CLAUDE_CONFIG_DIR=/claude-config
```

`${HOME}` resolves on the host that runs the step. Keep the mount writable so Claude Code can refresh the login. On macOS the login is in the Keychain, not in `~/.claude`, so use `claude setup-token` instead.

## Share the Run Container

To run `npm test` and Claude Code in one container, put `container:` at the DAG root instead of on the step. See [Shared Run Container](./#root-level-shared-container). Every step in that container can then read the credential.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Not logged in · Please run /login` | No credential reached the container, or `bare: true` is set with a token other than `ANTHROPIC_API_KEY` |
| `--dangerously-skip-permissions cannot be used with root/sudo privileges` | Run the container as a non-root user: `USER node` in the image or `container.user` |
| `executable file not found in $PATH` | The image does not have `claude` on `PATH` |
| `Permission denied` writing to `/workspace` | Set `container.user` to the uid that owns the repository on the host |

## Related

- [Claude Code](../claude): provider options and permissions
- [Runner Images](./images)
- [Credentials](./credentials)
- [Claude Code authentication](https://code.claude.com/docs/en/iam)
