---
description: Run OpenCode as a harness.run step inside a Docker or Podman container, with a runner image, model provider credentials, and a mounted repository.
---

# Run OpenCode in a Container

`provider: opencode` with a step `container:` runs `opencode run "<prompt>"` inside a runner image. The agent sees only the mounted repository, the image's tools, and the credential you pass. Provider options such as `model` and `agent` are on the [OpenCode](../opencode) page.

In a container, Dagu always uses the `opencode run` command line. The managed OpenCode service that Dagu uses on the host does not run in containers, so `managed: true` fails there.

## Requirements

- A Docker or Podman daemon that the Dagu process can reach. See [Docker](./docker) or [Podman](./podman).
- A runner image with `opencode` on `PATH`, built below.
- Outbound HTTPS from the container to the model provider's API.
- A credential for that provider. See [Authentication](#authentication).

## Build the Runner Image

OpenCode installs from npm as `opencode-ai`:

```dockerfile
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g opencode-ai

USER node
RUN mkdir -p /home/node/.local/share/opencode
```

```sh
docker build -t dagu-opencode-runner:local .
docker run --rm dagu-opencode-runner:local opencode --version
```

The last line creates OpenCode's data directory as `node`, so a mounted login file can sit inside it while OpenCode still writes its sessions there. To check the image through Dagu without a model call, run the [smoke test](./images#smoke-test) with `IMAGE=dagu-opencode-runner:local AGENT=opencode`.

## Run OpenCode {#step-level-container}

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
      image: dagu-opencode-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: opencode
      model: anthropic/claude-sonnet-4-5
      prompt: Review this repository and list the highest-risk issues.
    output: REVIEW
```

Inside the container, Dagu runs:

```text
opencode run "Review this repository and list the highest-risk issues." --model anthropic/claude-sonnet-4-5
```

The step log notes `harness: using legacy OpenCode CLI because the step runs in a container`. The reply is the step's stdout and is saved as `REVIEW`.

To let OpenCode edit files, drop `:ro` from the volume. The files are then written as the container user, so set `container.user` to the owner of the repository, such as `"1000:1000"`, when it differs from `node`.

## Authentication

OpenCode reads credentials for the provider named in `model`:

| Credential | Pass it as |
|---|---|
| Provider API key | The provider's variable, such as `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` |
| Login from `opencode auth login` | A mounted `auth.json` |

Pass a key through `secrets:` as in the example above, so it is masked in logs. To keep it from other steps, list it on the harness step with `secrets: [ANTHROPIC_API_KEY]`. See [Credentials](./credentials#step-level-visibility). The variable each provider reads is in [OpenCode providers](https://opencode.ai/docs/providers/).

### Login File

`opencode auth login` stores logins in `~/.local/share/opencode/auth.json`. Mount only that file, read-only:

```yaml
container:
  image: dagu-opencode-runner:local
  working_dir: /workspace
  volumes:
    - .:/workspace:ro
    - ${HOME}/.local/share/opencode/auth.json:/home/node/.local/share/opencode/auth.json:ro
```

`${HOME}` resolves on the host that runs the step. The target path follows the image user's home, `/home/node` here.

## Share the Run Container

To run tests and OpenCode in one container, put `container:` at the DAG root instead of on the step. See [Shared Run Container](./#root-level-shared-container). Every step in that container can then read the credential.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `managed OpenCode is not supported inside containers` | Remove `managed: true` from the step |
| OpenCode reports a missing API key | The variable for the provider in `model` did not reach the container |
| `executable file not found in $PATH` | The image does not have `opencode` on `PATH` |
| `Permission denied` under `/home/node/.local/share/opencode` | The image did not create the data directory as `node` before the mount |

## Related

- [OpenCode](../opencode): provider options and the managed service on the host
- [Runner Images](./images)
- [Credentials](./credentials)
