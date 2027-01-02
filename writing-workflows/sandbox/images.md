---
description: Choose the image of a sandbox, sign in to a private registry, use an image that you built yourself, and move to a new version.
---

# Images

The image gives a sandbox its files: the system, the languages, and the tools. Without `image`, a new sandbox gets the [default image of its host](./resources#defaults). That is `node:26`, which has Node.js, Python, git, and a C compiler, unless it was changed. Any other OCI image works, such as one for Docker:

```yaml
sandbox:
  image: ghcr.io/acme/tools:1.4

steps:
  - id: test
    run: make test
```

In the UI, set it in the field **Image** of the [form of a step](./quickstart#form), or of [**New sandbox**](./manage#create).

Dagu pulls the image itself. The host needs no Docker.

## What an Image Needs {#needs}

- **A build for the CPU of the host.** That is ARM64 on a Mac with Apple silicon.
- **A shell.** A `run` step uses `/bin/sh` unless you choose another one. An image without a shell, such as a distroless one, fails the step.

Dagu uses the files and the variables (`ENV`) of the image. It ignores its `USER`, `WORKDIR`, `ENTRYPOINT`, and `CMD`: a command runs as `root` of the sandbox, in the working directory of the step.

If only a few tools are missing, [install them with `setup`](./tools) instead of building an image.

## Private Registries {#private}

1. In the UI, open **Profiles & Secrets**, select **Secret refs**, and [save the token](/web-ui/secrets) of the registry, for example as `ci/registry-token`.
2. Name it in the workflow:

```yaml
registry_auths:
  ghcr.io:                                  # the registry, as in the image name
    username: my-user
    password: { secret: ci/registry-token }

sandbox:
  image: ghcr.io/acme/tools:1.4

steps:
  - id: test
    run: make test
```

Dagu pulls the image on the host. The token stays there: no step gets it as a variable, and logs show it as `*******`.

::: details A token from Vault, AWS, or another provider
`{ secret: <ref> }` reads a secret that Dagu manages. For one of a [provider](/writing-workflows/secrets#direct-provider-refs), declare it under `secrets` and refer to it:

```yaml
secrets:
  - name: REGISTRY_TOKEN
    provider: vault
    key: kv/data/ci/registry/token

registry_auths:
  ghcr.io:
    username: my-user
    password: ${env.REGISTRY_TOKEN}

steps:
  - id: test
    secrets: []          # this step does not get REGISTRY_TOKEN
    run: make test
```

Every step gets the secrets of the workflow as variables, also in a sandbox, until a step has [`secrets`](/writing-workflows/secrets#step-secrets).
:::

### For All Workflows and the UI {#host-login}

A shell and a sandbox that you make with **New sandbox** belong to no workflow, so no `registry_auths` applies to them. Set `DOCKER_AUTH_CONFIG` in the environment of Dagu instead, and restart it:

```bash
AUTH=$(printf '%s' "my-user:$TOKEN" | base64 | tr -d '\n')
export DOCKER_AUTH_CONFIG="{\"auths\":{\"ghcr.io\":{\"auth\":\"$AUTH\"}}}"
```

| Login | Applies to | Do commands see it? |
| --- | --- | --- |
| `registry_auths` in a workflow | The steps of that workflow | No, with `{ secret: <ref> }` |
| `registry_auths` in [Base Config](/server-admin/base-config) | The steps of all workflows of the [namespace](/web-ui/namespaces) | The same |
| `DOCKER_AUTH_CONFIG` | All workflows, shells, and **New sandbox**, on that host | No |

`registry_auths` comes first. `DOCKER_AUTH_CONFIG` applies to a registry that it does not name.

- With a secret in Base Config, every run of the namespace reads it when it starts, so a missing or disabled secret stops them all.
- A [worker](./workers) pulls the image on its own host, so set `DOCKER_AUTH_CONFIG` there.
- `dagu sandbox shell` reads the variable from the terminal where you run it.
- Dagu does not read the login that `docker login` saved.
- The login must be a user name and a password or token. An entry with only an `identitytoken` or a `registrytoken` fails.

## An Image That You Built {#local}

Dagu does not look at the images of Docker on the host. Push yours to a registry first. One on the same host needs neither HTTPS nor a login:

```bash
docker run -d --name registry -p 127.0.0.1:5001:5000 registry:3
docker build -t localhost:5001/tools:1 .
docker push localhost:5001/tools:1
```

Then use `image: localhost:5001/tools:1`.

## Move to a New Version {#update}

Dagu downloads an image once and keeps it on the host. If you push other content to the same tag, that host goes on with what it has, also in new sandboxes. So give each version its own tag, or name the digest:

```yaml
sandbox:
  image: ghcr.io/acme/tools@sha256:d95585d1a54d2d94fc7a012024d9712572b1aa1d0f27355b92bfd44869272d28
```

A [named sandbox](./reuse) keeps the image that it was made from. Delete it once to move it to another image, which also deletes its installed tools and sign-ins.

::: info
An image on the host needs no login, so every workflow on that host can use it once one of them has pulled it. Do not put secrets in an image.
:::

Dagu deletes an image that no sandbox used for 14 days, and sooner when the [disk limit of the host](./resources#full) is reached.

## Download Progress and Errors {#errors}

The log of the step shows how far the download is. A host downloads one image at a time, so a step can wait for its turn, and its log says so. The wait and the download count toward the timeout of the step.

A slow download continues. If the registry sends nothing for one minute, the step fails, and the error names the registry.

| The error says | What to do |
| --- | --- |
| `the registry asks for a login` | Dagu has no login for this registry. The key in `registry_auths` must be the registry of the image name |
| `401 Unauthorized` | The registry refused the login. Check the user name, and that the token is valid and may read the image |
| `has only a token` | Use a user name and a password or token |
| `the image has no build for` | Build the image for the CPU of the host, or use another |
