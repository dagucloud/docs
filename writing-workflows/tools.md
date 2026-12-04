---
title: Tools
description: Declare pinned command-line tools in a DAG, and Dagu installs them on the worker and puts them on PATH before the run starts.
---

# Tools

Top-level `tools` lists the command-line binaries a workflow needs, each at a pinned version. Dagu installs them on the worker before the run starts and puts them first on `PATH`, so steps do not depend on what happens to be installed on the host.

```yaml
tools:
  - jqlang/jq@jq-1.7.1

steps:
  - id: transform
    run: jq '.items[] | .name' data.json
```

```mermaid
flowchart TB
    D["Run starts"] --> C{"Toolset cached?"}
    C -- "no" --> I["Install on the worker"]
    I --> P["Put toolset first on PATH"]
    C -- "yes" --> P
    P --> S["Steps run"]
```

::: tip Powered by aqua
Packages come from the [aqua](https://github.com/aquaproj/aqua) registry, and Dagu runs the installer internally. The `aqua` CLI does not need to be installed.
:::

## When to Use Tools

Use `tools` for portable CLIs whose exact version matters: `jq` and `yq`, linters and formatters, code generators, converters, and diagnostic tools such as `pprof`.

Install a CLI on the worker instead when it depends on local state: login sessions, local profiles, or plugins, as with `gcloud` or an agent CLI that signs in through a subscription. A CLI that is a single binary and reads its credential from an environment variable works with `tools`; pass the credential through [secrets](/writing-workflows/secrets).

## Declare Tools

The shorthand is `<package>@<version>`, with the package name from the aqua registry:

```yaml
tools:
  - jqlang/jq@jq-1.7.1
  - mikefarah/yq@v4.45.1
```

The object form adds the registry and per-package options:

```yaml
tools:
  provider: aqua
  packages:
    - package: jqlang/jq
      version: jq-1.7.1
      commands: [jq]
```

| Field | Required | Description |
| --- | --- | --- |
| `provider` | No | Only `aqua`, the default. |
| `registry` | No | Where packages are looked up. See [Registry](#registry). |
| `packages[].package` | Yes | Aqua package name, such as `jqlang/jq`. |
| `packages[].version` | Yes | Release tag or source ref. `latest` is rejected. |
| `packages[].digest` | No | `sha256:<64 hex>` of the downloaded artifact. See [Digest Pinning](#digest-pinning). |
| `packages[].commands` | No | Executable names to expose, such as `jq`. Inferred from the registry when omitted. Names only, not paths or arguments, and unique across packages. |
| `packages[].name` | No | Display name. Defaults to the first command or the package basename. |
| `packages[].registry` | No | Registry name for the package. |

Package entries in object form can also use the shorthand string.

## Pin Versions

Every package needs a pinned version. Use a release tag, or a commit SHA for packages that build from source, which pins more tightly than a tag:

```yaml
tools:
  - jqlang/jq@jq-1.7.1
  - google/pprof@d04f2422c8a17569c14e84da0fae252d9529826b
```

### Digest Pinning

A version picks a release, but the asset behind a tag can be replaced. Append the artifact's SHA-256 to pin the downloaded bytes:

```yaml
tools:
  - jqlang/jq@jq-1.7.1#sha256:<64-hex-artifact-digest>
```

In object form, set `digest: sha256:<64-hex-artifact-digest>`. After installing, Dagu compares the digest with the checksum aqua recorded for the download and fails the run on a mismatch.

Each OS and architecture downloads a different asset, so a digest-pinned toolset targets one platform. Take the digest from the upstream release checksums, or from `aqua-checksums.json` in the toolset directory after a first install.

## Registry

Without `registry`, Dagu uses the latest release of the standard aqua registry:

- The release tag is resolved to a commit SHA and cached on disk for 24 hours.
- If the latest release cannot be fetched, Dagu uses the last cached ref of any age, then a ref built into the binary. Looking up the registry never fails a run.

Pin the standard registry to a tag or commit to stop following new releases:

```yaml
tools:
  registry:
    type: standard
    ref: v4.400.0
  packages:
    - jqlang/jq@jq-1.7.1
```

::: details Custom registries
A registry file in a GitHub repository uses `github_content`. `ref` is required, and a commit SHA keeps it immutable.

```yaml
tools:
  registry:
    type: github_content
    repo_owner: example
    repo_name: aqua-registry
    ref: 9f73f3c0b6a3b2f6f8f2db3c77d8f2f79e420f5a
    path: registry.yaml
  packages:
    - example/tool@v1.2.3
```

A registry file on the worker uses `local`:

```yaml
tools:
  registry:
    type: local
    path: /opt/aqua/registry.yaml
  packages:
    - example/tool@v1.2.3
```

- `path` must be absolute on the worker's OS: a POSIX path, a Windows drive path such as `C:\aqua\registry.yaml`, or a UNC path. It is read on the worker that runs the DAG.
- The file must be a regular file of at most 16 MiB. The worker reads it once and installs from that snapshot.
- The file's content is part of the toolset hash, so editing it installs a new toolset. Old toolsets are not removed.
- Add a [digest](#digest-pinning) to fix the downloaded bytes even if the registry or an asset URL changes.
:::

## Agent CLIs

An agent CLI that authenticates with an API key can be installed per workflow. This DAG runs a pinned OpenCode release with nothing preinstalled on the worker:

```yaml
tools:
  - anomalyco/opencode@v1.18.11

secrets:
  - name: OPENROUTER_API_KEY
    provider: env
    key: OPENROUTER_API_KEY

steps:
  - id: review
    action: harness.run
    with:
      provider: opencode
      managed: false
      prompt: Review the most recent commit. Reply with what changed, one risk, and a verdict.
```

`managed: false` makes the step run the CLI found on `PATH`, which is the pinned release. A managed session uses the server Dagu keeps running instead. See [OpenCode](/step-types/harness/opencode#managed-sessions).

## Where Tools Are Installed

Each worker installs into its own tools directory, by default `{paths.data_dir}/tools`. Change it with `paths.tools_dir` or `DAGU_TOOLS_DIR`.

```text
<tools-dir>/aqua/root/                            # shared package downloads
<tools-dir>/aqua/locks/                           # install locks
<tools-dir>/aqua/envs/<os>-<arch>/<toolset-hash>/ # one toolset per declaration
```

- The toolset hash covers the declaration and the worker platform. A worker installs a toolset the first time a run needs it and reuses it afterwards.
- A cached toolset is used without taking a lock. Installs of different toolsets on one worker run in parallel.
- In a distributed setup, each worker keeps its own cache.
- For a worker without internet access, run the DAG once where the registry and downloads are reachable, so the cache is filled.

## Sub-DAGs

`tools` applies to one DAG run. A sub-DAG started with `dag.run` or `dag.enqueue` does not inherit its parent's tools, so declare them in the child too. Each document of a multi-document YAML file is a separate DAG.

```yaml
steps:
  - id: parse
    action: dag.run
    with:
      dag: child_parse
---
name: child_parse
tools:
  - jqlang/jq@jq-1.7.1
steps:
  - id: parse
    run: jq '.items[]' input.json
```

Declaring the same tool in the parent and child installs it once per worker, because both resolve to the same cached package.

Packaged actions follow the same rule: put `tools` in the action's workflow file, not in `dagu-action.yaml`, which accepts only `apiVersion`, `name`, `dag`, `inputs`, and `outputs`.

## Limitations

`tools` reaches steps that run on the worker host. A run of a DAG that declares `tools` fails before its first step if the DAG also uses:

- DAG-level or step-level `container`
- `docker.run` or `container.run`
- `kubernetes.run` or `k8s.run`
- `ssh.run`

For those, install the binary in the image or on the remote host. To use `tools` with one of them, [request it](https://github.com/dagucloud/dagu/issues).

## Troubleshooting

When a command is not found:

- Check that the package exists in the registry and supports the worker's OS and architecture.
- Set `commands` if Dagu cannot infer the executable name.
- Check that the step runs on the host, not in a container, Kubernetes, or over SSH.

## Related Pages

- [YAML Specification](/writing-workflows/yaml-specification): every top-level field
- [Secrets](/writing-workflows/secrets): passing credentials to installed CLIs
- [Configuration Reference](/server-admin/reference): `paths.tools_dir`
