---
description: Run Codex as a harness.run step inside a Docker or Podman container, with a runner image, an API key or ChatGPT login, and a mounted repository.
---

# Run Codex in a Container

`provider: codex` with a step `container:` runs `codex exec "<prompt>"` inside a runner image. The agent sees only the mounted repository, the image's tools, and the credential you pass. Provider options such as `model` and `sandbox` are on the [Codex](../codex) page.

## Requirements

- A Docker or Podman daemon that the Dagu process can reach. See [Docker](./docker) or [Podman](./podman).
- A runner image with `codex` on `PATH`, built below.
- Outbound HTTPS from the container to the OpenAI API.
- A credential. See [Authentication](#authentication).

## Build the Runner Image

Codex installs from npm:

```dockerfile
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates git ripgrep \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g @openai/codex

USER node
```

```sh
docker build -t dagu-codex-runner:local .
docker run --rm dagu-codex-runner:local codex --version
```

To check the image through Dagu without a model call, run the [smoke test](./images#smoke-test) with `IMAGE=dagu-codex-runner:local AGENT=codex`.

## Run Codex {#step-level-container}

```yaml
working_dir: /srv/repos/app

secrets:
  - name: CODEX_API_KEY
    provider: env
    key: CODEX_API_KEY

steps:
  - id: review
    action: harness.run
    container:
      image: dagu-codex-runner:local
      working_dir: /workspace
      volumes:
        - .:/workspace:ro
    with:
      provider: codex
      prompt: Review this repository and list the highest-risk issues.
    output: REVIEW
```

Inside the container, Dagu runs:

```text
codex exec "Review this repository and list the highest-risk issues." --skip-git-repo-check
```

Dagu adds `--skip-git-repo-check` for every `codex` step unless `with` sets `skip_git_repo_check: false`, in the [deprecated form](../reference#options-as-keys) without `args`. The reply is the step's stdout and is saved as `REVIEW`.

To let Codex edit files, drop `:ro` from the volume and set `args: ["--sandbox", "workspace-write"]`. The files are then written as the container user, so set `container.user` to the owner of the repository, such as `"1000:1000"`, when it differs from `node`.

## Authentication

| Credential | Pass it as |
|---|---|
| API key | `CODEX_API_KEY` |
| ChatGPT login | A mounted, file-based Codex home and `CODEX_HOME` |

Pass the key through `secrets:` as in the example above, so it is masked in logs. To keep it from other steps, list it on the harness step with `secrets: [CODEX_API_KEY]`. See [Credentials](./credentials#step-level-visibility).

### ChatGPT Login

Codex can store its login in the OS keychain, which a container cannot read. Create a separate Codex home that keeps the login in a file, as the user that runs Dagu:

```sh
mkdir -p ~/.codex-dagu
printf 'cli_auth_credentials_store = "file"\n' > ~/.codex-dagu/config.toml
CODEX_HOME=~/.codex-dagu codex login
```

Mount it and point `CODEX_HOME` at it:

```yaml
container:
  image: dagu-codex-runner:local
  working_dir: /workspace
  volumes:
    - .:/workspace:ro
    - ${HOME}/.codex-dagu:/codex-home
  env:
    - CODEX_HOME=/codex-home
```

`${HOME}` resolves on the host that runs the step. Keep the mount writable so Codex can refresh the login. The same home also holds the `config.toml` that the agent loads, so put only Dagu settings in it.

## Share the Run Container

To run tests and Codex in one container, put `container:` at the DAG root instead of on the step. See [Shared Run Container](./#root-level-shared-container). Every step in that container can then read the credential.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Codex reports that it is not logged in or the key is invalid | No credential reached the container. Check the secret, or `CODEX_HOME` and its mount |
| `Not inside a trusted directory` | `skip_git_repo_check` was set to `false`. Remove it, or mount a Git repository |
| `executable file not found in $PATH` | The image does not have `codex` on `PATH` |
| `Permission denied` writing to `/workspace` | Set `container.user` to the uid that owns the repository on the host |

## Related

- [Codex](../codex): provider options and sandbox modes
- [Runner Images](./images)
- [Credentials](./credentials)
