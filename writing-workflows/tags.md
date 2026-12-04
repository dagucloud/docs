---
description: tags is the deprecated name for labels. It takes the same formats and still loads, but a DAG cannot set both. Use labels in new workflows.
---

# Tags

`tags` is the old name for [`labels`](/writing-workflows/labels). Dagu reads it as `labels`, with the same formats, lowercase normalization, and filter behavior. Existing YAML keeps working. Use `labels` in new workflows.

| Deprecated | Use instead |
| --- | --- |
| `tags:` in DAG YAML | `labels:` |
| `--tags` on `dagu start`, `dagu enqueue`, `dagu history` | `--labels` |
| `tags` query parameter and request field in the REST API | `labels` |

To migrate, rename the key. The value does not change:

```yaml
labels: [etl, team=data]   # was: tags: [etl, team=data]

steps:
  - run: ./load.sh
```

A DAG that sets both `labels` and `tags` fails to load with `labels and deprecated tags cannot both be set`. The REST API answers `400` when a request sets both. Editors that use the Dagu JSON schema mark `tags` as deprecated.
