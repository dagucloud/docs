---
description: Attach labels like env=prod or critical to workflows, then filter workflows and runs by them in the Web UI, the CLI, and the REST API.
---

# Labels

Labels are short `key=value` or `key` markers on a workflow, such as `env=prod`, `team=data`, or `critical`. Use them to find and filter workflows and their runs in the Web UI, `dagu history`, and the REST API.

```yaml
labels: [etl, team=data, env=prod]

steps:
  - run: ./load.sh
```

The Web UI shows labels under each workflow name. Click a label to filter the list by it, or pick labels in the filter box. Here the list is filtered by `etl`:

![Workflow list filtered by the etl label, showing etl-daily and orders-etl with their label chips](/labels-dag-list-filter.png)

## Label Format {#label-format}

| Part | Rule |
| --- | --- |
| Key | 1 to 63 characters: letters, digits, `-`, `_`, `.`. Starts with a letter or digit. |
| Value | Optional. Up to 255 characters: letters, digits, `-`, `_`, `.`, `/`. Starts with a letter or digit. |

- Valid: `critical`, `app.version=1.2`, `path=data/raw`.
- Invalid: `-critical`, `has space`, `owner=@data`. The DAG fails to load.
- Keys and values are stored in lowercase, so `Env=Prod` becomes `env=prod`.

## Write Labels in YAML

The list form is the most common. All of these are accepted:

```yaml
# List of strings
labels: [etl, team=data]

# Map
labels:
  team: data
  env: prod

# List of single-key maps, mixed with strings
labels:
  - etl
  - team: data

# One string, space-separated or comma-separated
labels: "team=data env=prod"
```

A `workspace` label is an ordinary label, with [one exception](/web-ui/namespaces#add-workflows) after an upgrade from v2. A workflow's [namespace](/web-ui/namespaces) is the DAG directory that holds its file, except for a v2 workspace's file that [runs in place](/server-admin/upgrade-to-v3#file-in-place) after the upgrade.

## Filter Workflows and Runs {#filter-syntax}

A filter is a comma-separated list of terms. A workflow or run is selected only when it matches every term.

| Term | Selects | Example |
| --- | --- | --- |
| `key` | Any label with this key | `env` |
| `key=value` | This exact label | `env=prod` |
| `key=` | The key with no value | `critical=` |
| `*` and `?` | Glob in a key or value: `*` is any text, `?` one character | `region=us-*` |
| `!term` | Items that do not match the term | `!env=dev`, `!deprecated` |

- Matching ignores case.
- A malformed term, such as `env==prod`, `=prod`, or a lone `!`, is an error, not an empty result. The API returns `400` with `invalid label filter "<term>"`, and `dagu history` exits non-zero.

::: code-group

```bash [CLI]
dagu history --labels 'env=prod'            # runs labeled env=prod
dagu history --labels 'critical,!env=dev'   # critical runs not in dev
dagu history --labels 'region=us-*'         # any us- region
```

```bash [REST API]
GET /api/v1/dags?labels=team=data,!deprecated
GET /api/v1/dag-runs?labels=env=prod
```

:::

In the Web UI, pick or type labels in the label filter on the **Workflows** and **Executions** pages.

## Labels on a Run

A run records the labels its workflow had when it started, and run filters match those recorded labels. Add extra labels to one run at start:

::: code-group

```bash [CLI]
dagu start --labels "trigger=manual,ticket=ops-142" etl.yaml
```

```json [REST API]
{ "labels": ["trigger=manual", "ticket=ops-142"] }
```

:::

The API field goes in the body of `POST /api/v1/dags/{fileName}/start` or `/enqueue`. `dagu enqueue --labels` works the same way.

## Tags {#tags}

`tags` is the old name for `labels`. It accepts the same formats, and existing YAML still loads. A DAG cannot set both; `dagu validate` reports `labels and deprecated tags cannot both be set`. The `--tags` flag and the `tags` API parameter are deprecated aliases too. See [Tags](/writing-workflows/tags).

## Related

- [Worker Labels](/server-admin/distributed/worker-labels): route steps to workers. Worker labels are separate from workflow labels.
- [Namespaces](/web-ui/namespaces): give each team its own workflows, runs, and access.
- [CLI Reference](/getting-started/cli#history): every `dagu history` flag.
