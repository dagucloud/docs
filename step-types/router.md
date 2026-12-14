---
description: Send execution to different steps based on a runtime value with router.route, using exact, regex, and numeric route patterns.
---

# Router

`action: router.route` compares one value against a set of patterns and runs the steps listed under every pattern that matches. Steps under patterns that do not match are skipped.

Use it when several steps depend on the same value. For one step that runs or skips on its own condition, use [`preconditions`](/writing-workflows/control-flow#conditions) instead.

```mermaid
flowchart LR
  R{"router.route<br/>value = prod"}
  R -->|"prod: match"| P["deploy_prod<br/>runs"]
  R -->|"stg: no match"| S["deploy_stg<br/>skipped"]
  R -->|"re:.*: match"| N["notify<br/>runs"]
```

## Basic Usage

```yaml
working_dir: .

params:
  - environment: prod

steps:
  - id: route
    action: router.route
    with:
      value: ${params.environment}
      routes:
        prod: [deploy_prod]
        stg: [deploy_stg]
        "re:.*": [notify]

  - id: deploy_prod
    run: ./deploy.sh production

  - id: deploy_stg
    run: ./deploy.sh staging

  - id: notify
    run: echo "Deployed ${params.environment}"
```

With `environment=prod`, `deploy_prod` and `notify` run and `deploy_stg` is skipped. The run succeeds even when no route matches.

Target steps depend on the router automatically, so they need no `depends: route`. A router needs `type: graph`, which is the default; a `type: chain` DAG rejects it.

## Route Patterns

Keys under `routes` are patterns, matched against `value` the same way a precondition's `expected` is matched:

| Pattern | Matches when |
| --- | --- |
| `success` | The value equals `success`. |
| `re:^5\d\d$` | The Go regular expression matches the value. |
| `num:>=0.9` | The value is a number and the comparison holds. Operators: `>`, `>=`, `<`, `<=`. |

- **Every match runs.** Routing is not first-match-wins: all matching patterns run their targets.
- **Catch-all**: `re:.*` matches any value, so its targets always run.
- **Fan-out**: one pattern can list several steps.
- **Shared targets**: a step listed under several patterns runs once when any of them matches.
- **Targets** are named by step `id` or `name`.

## Route on Numbers {#numeric-routes}

A `num:` pattern compares the value as a number. Keep the routes mutually exclusive so exactly one target runs:

```yaml
params:
  - score: "0.95"

steps:
  - id: route
    action: router.route
    with:
      value: ${params.score}
      routes:
        "num:>=0.9": [auto_approve]
        "num:<0.9": [needs_review]

  - id: auto_approve
    run: echo "Approved automatically"

  - id: needs_review
    run: echo "Sent for review"
```

A threshold can be one whole reference, such as `"num:>=${params.threshold}"`. Comparison rules are shared with preconditions; see [Compare Numbers](/writing-workflows/control-flow#numeric-comparison).

::: warning Non-numeric values fail the router
When any route uses `num:` and the value is not a number, the router step fails and no target runs, including a `re:.*` catch-all.
:::

To send both ends of a range to one step, list it under two routes, such as `"num:<0.1": [needs_review]` and `"num:>0.9": [needs_review]`. A middle band such as `0.1 < x < 0.9` has no route form; put the two bounds on the target step as preconditions.

## Route on a Step Output

```yaml
working_dir: .

steps:
  - id: detect
    run: |
      printf 'tier=%s\n' "$(./detect-tier.sh)" >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: tier

  - id: route
    depends: detect
    action: router.route
    with:
      value: ${steps.detect.outputs.tier}
      routes:
        gold: [priority_support]
        "re:silver|bronze": [standard_support]

  - id: priority_support
    run: ./open-ticket.sh --priority high

  - id: standard_support
    run: ./open-ticket.sh
```

To route on a model's answer, produce the value with [`decision.evaluate`](/step-types/decision).

## Steps After the Targets

A step that depends on a skipped target still runs; you do not need `continue_on: skipped`. A step targeted by two different routers runs only when a route of each router matches.

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `value` | Yes | | The value to match. Supports references such as `${params.name}` and `${steps.id.outputs.name}`. |
| `routes` | Yes | | Map of pattern to a list of target step ids or names. At least one route. |

## Output

The router writes its decision to stdout, which appears in the step log:

```text
Router evaluating: prod
  prod -> [deploy_prod]
  stg -> [deploy_stg]
  re:.* -> [notify]
```

Exact patterns are listed before `re:` patterns, and a `re:.*` catch-all is listed last. Targets are printed by step name.

## Errors

Validation fails when:

- `value` or `routes` is missing, or `routes` is empty.
- `with` holds a key other than `value` and `routes`, such as a misspelled one.
- A pattern is empty, a `re:` pattern is not a valid regular expression, or a `num:` pattern is not an operator followed by a number.
- A route lists no targets, an empty target, or a step that does not exist.
- The DAG has `type: chain`.

At run time, a `value` reference that does not resolve stays as literal text and is matched like any other value. The only router-specific runtime failure is a non-numeric value with `num:` routes.
