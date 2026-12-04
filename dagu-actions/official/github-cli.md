---
description: Automate GitHub repositories, issues, pull requests, releases, and the GitHub API with github-cli@v1, the official action that runs a pinned gh.
---

# GitHub CLI (`github-cli@v1`)

Run a pinned GitHub CLI (`gh`) command to automate repositories, issues, pull requests, releases, or the GitHub API, and get its output as a step output.

Source: [`dagucloud/github-cli`](https://github.com/dagucloud/github-cli)

## Requirements

- On first use on a host, Dagu fetches the action from GitHub and downloads gh v2.92.0 and Node.js v22.21.1. Later runs use the cache.
- Private data and every write operation need a token. Pass it through `with.env`, which reaches gh in local and distributed runs.

## Example

```yaml
secrets:
  - name: GH_TOKEN
    provider: env
    key: GH_TOKEN

steps:
  - id: latest_release
    action: github-cli@v1
    with:
      repo: dagucloud/dagu
      args: [api, "repos/{owner}/{repo}/releases/latest", --jq, .tag_name]
      env:
        GH_TOKEN: ${env.GH_TOKEN}

  - id: print
    depends: latest_release
    env:
      - TAG: ${steps.latest_release.outputs.stdout}
    run: echo "latest release is $TAG"
```

The action runs `gh api repos/{owner}/{repo}/releases/latest --jq .tag_name` with `GH_REPO=dagucloud/dagu`, so gh fills in `{owner}` and `{repo}`. `print` echoes the tag.

`args` is a list passed to `gh` as is, without a shell. Leave out the `gh` name. The action sets `GH_PROMPT_DISABLED=1`, so gh never waits for input.

## Tokens

gh reads `GH_TOKEN` or `GITHUB_TOKEN` for github.com, and `GH_ENTERPRISE_TOKEN` or `GITHUB_ENTERPRISE_TOKEN` for GitHub Enterprise Server. Declare the token in [`secrets`](/writing-workflows/secrets), then hand it to the action in `with.env` as shown above. The secret is masked in logs.

For GitHub Enterprise Server, also set `host`, or put the host in `repo` as `HOST/OWNER/REPO`.

## Inputs

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `args` | Yes | | List of `gh` arguments, without `gh`. |
| `repo` | No | | Sets `GH_REPO`, as `OWNER/REPO` or `HOST/OWNER/REPO`. |
| `host` | No | | Sets `GH_HOST`. |
| `env` | No | | Map of extra environment variables, such as `GH_TOKEN`. Values must be strings. |
| `stdin` | No | | Text written to gh's stdin, such as a body for `--body-file -`. |
| `workdir` | No | Action workspace | Directory to run gh in. |
| `timeoutSeconds` | No | `300` | Timeout, from 1 to 1800 seconds. gh gets SIGTERM, then SIGKILL. |

## Outputs

| Field | Description |
| --- | --- |
| `ok` | `true` when gh exited with 0. |
| `exitCode` | gh exit code. `124` on timeout, `-1` when the input is invalid or gh cannot start. |
| `stdout` / `stderr` | gh output. |
| `durationMs` | Run time in milliseconds. |
| `ghVersion` | First line of `gh --version`. |
| `timedOut` | `true` when `timeoutSeconds` was reached. |
| `error` | `name`, `message`, and `stack` when the input is invalid or gh cannot start. |

When gh fails or times out, the step fails and publishes no outputs. The full result, including gh's error message, is in the log of the action's sub-run. See [Failures](/dagu-actions/execution-model#failures).
