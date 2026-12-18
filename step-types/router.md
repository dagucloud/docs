---
description: Send execution to different steps based on a runtime value with router.route, using exact, regex, and numeric route patterns.
---

# Router

`action: router.route` compares one value against a set of patterns and runs the steps listed under every pattern that matches. Steps under patterns that do not match are skipped, and so are the steps that follow only them.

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
- **Two routers**: a step that two routers list runs only when a route of each router matches.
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

- **Both ends of a range to one step:** list the step under two routes, such as `"num:<0.1": [needs_review]` and `"num:>0.9": [needs_review]`.
- **A middle band** such as `0.1 < x < 0.9` has no route form. Put the two bounds on the target step as preconditions.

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

A target that the router does not pick is **not routed**. It ends `skipped`, and its error reads `not routed by <router>`.

A step that depends on a step that is not routed is skipped the same way, unless one of its other dependencies is the router or ran after it:

| Its other dependencies | Result |
| --- | --- |
| None | Skipped |
| The router | Runs |
| A step that ran after the router, such as the picked target | Runs |
| Only steps that ran before the router, or apart from it | Skipped |

In this review flow, `VERDICT=reject` picks `close`:

```mermaid
flowchart LR
  F[fetch] --> R{"review<br/>value = reject"}
  R -->|"approve: no match"| M["merge<br/>skipped"]
  R -->|"reject: match"| C["close<br/>runs"]
  M --> D["deploy<br/>skipped"]
  D --> A["announce<br/>skipped"]
  F --> A
  M --> S["summary<br/>runs"]
  C --> S
  R --> U["audit<br/>runs"]
  M --> U
  classDef skipped stroke-dasharray: 5 5
  class M,D,A skipped
```

```yaml
working_dir: .

params:
  - VERDICT: approve

steps:
  - id: fetch
    run: ./fetch.sh

  - id: review
    depends: fetch
    action: router.route
    with:
      value: ${params.VERDICT}
      routes:
        approve: [merge]
        reject: [close]

  - id: merge
    run: ./merge.sh

  - id: deploy
    depends: merge
    run: ./deploy.sh

  - id: announce
    depends: [deploy, fetch]
    run: ./announce.sh

  - id: close
    run: ./close.sh

  - id: summary
    depends: [merge, close]
    run: ./summary.sh

  - id: audit
    depends: [review, merge]
    run: ./audit.sh
```

| Step | With `VERDICT=reject` | Why |
| --- | --- | --- |
| `close` | Runs | The router picked it. |
| `merge` | Skipped | The router did not pick it. |
| `deploy` | Skipped | It follows only `merge`. |
| `announce` | Skipped | `fetch` ran before the router, so it does not put `announce` on the picked route. |
| `summary` | Runs | `close` is on the picked route. |
| `audit` | Runs | It depends on the router. |

With `VERDICT=approve`, the same rules run `merge`, `deploy`, and `announce`, and skip `close`.

**To run a step whatever the router picks**, do one of these:

- Add the router to its `depends`, like `audit`.
- Set `continue_on: skipped` on the target. The steps after it then run as if it were picked.

**When no route matches**, no target is picked. `summary` is skipped too, and only steps that depend on the router, like `audit`, run.

**Other skips.** A picked target that its own `preconditions` skip, or a router that is itself skipped, skips the steps after it like any skipped step. See [Conditions](/writing-workflows/control-flow#conditions).

::: warning Earlier releases
In v2.30.1 and earlier, every step after a target that was not picked still ran. If a workflow relied on that, add the router to the step's `depends`, or set `continue_on: skipped` on the target.
:::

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

At run time:

- A `value` reference that does not resolve stays as literal text and is matched like any other value.
- The only router-specific failure is a non-numeric value with `num:` routes.
