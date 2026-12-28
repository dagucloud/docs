---
description: Limit the hosts that a sandboxed step can connect to, reach a service on the host, and read why a connection was refused.
---

# Network of a Sandbox

A [sandbox](./) has no network of the host. Dagu makes each connection for it, and checks it first.

## Limit the Destinations {#network}

Without `network`, a command can open TCP connections to every public address. Private addresses, such as `10.0.0.5`, are refused.

With `network`, it reaches only what the list names. In the [form of a step](./quickstart#form), choose **Only these destinations** under **Network**. In YAML:

```yaml
sandbox:
  image: python:3.13
  network:
    - pypi.org
    - "*.pythonhosted.org"
    - 10.0.0.5:8443
```

| Entry | Reaches |
| --- | --- |
| `pypi.org` | The host, on port 443 |
| `db.example.com:5432` | The host, on this port. A host or address named exactly can be a private one |
| `"*.pythonhosted.org"` | Every name below it, such as `files.pythonhosted.org` and `a.b.pythonhosted.org`, not the name itself. Public addresses only |
| `"*"` | Every public address on every port |
| `host.internal:5432` | A service on the host, at this port of its `localhost` |
| `[]` | Nothing |

- **A wildcard** stands only at the start of a name. `api.*.com` and `example.*` are errors.
- **A port** is one number. `example.com:*` and `example.com:8000-9000` are errors, so add an entry for each port.

### Allow What Was Refused {#allow}

To find what a program needs, run it with a short list. In the UI, the **Details** of the step then list each refused destination:

![The details of a step with three refused destinations: github.com says "Allowed after you save", host.internal has the button Allow, and the metadata address has none](/sandbox/ui-allow.png)

1. Select **Allow** next to a destination. The editor adds its entry to `network`, where the YAML describes the sandbox.
2. Save the workflow. The next run can connect.

- **A destination without the button** is one that no entry allows, such as the metadata address of a cloud or an address in [`sandbox.deny_network`](./manage#deny-network). A destination that contains a secret has none either.
- **A line in place of the buttons** says why the editor cannot add the entry, for example when a custom action describes the sandbox. Add it in YAML.
- **The log** of the step says why each connection was refused.

## Reach a Service on the Host {#host}

In the sandbox, `localhost` is the sandbox itself. To use a database that listens on the host, list its port:

```yaml
sandbox:
  network: ["*", "host.internal:5432"]
```

The command then connects to `host.internal:5432`. The entry `"*"` keeps the Internet beside it.

What Dagu serves an [agent](./agents#services), such as its model connection, needs no entry. It is at a port of `127.0.0.1` in the sandbox while the agent runs. An agent with an API key or a sign-in needs the [hosts of its model](./agents#model-hosts).

## How Dagu Decides {#rules}

```mermaid
flowchart LR
  C[Name and port] --> N{Allowed by network,<br/>and not in<br/>deny_network?}
  N -->|yes| R[Look the name up] --> A{Public address, or<br/>private and<br/>named exactly?}
  A -->|yes| O[Connect to<br/>that address]
  N -->|no| X[Refuse and log]
  A -->|no| X
```

- **The check is on the address, not only on the name.** Dagu connects to exactly the address that it checked. A name that leads to a public address now and to `169.254.169.254` later is refused then.
- **A refused name is not looked up.** With `network`, a command cannot send data out in the names of its lookups, except below a wildcard that you listed.
- **Only `host.internal` leads to the host.** Loopback and link-local addresses, the addresses of the host, and the metadata addresses of clouds are refused also when another entry names them.
- **The setting of the host comes first.** Dagu refuses a destination in [`sandbox.deny_network`](./manage#deny-network), whatever the DAG lists.

## What a List Does Not Stop {#list-limits}

- **Data sent to a listed host.** An agent that may reach `github.com` can push to any repository there for which it has a token.
- **Other sites on the same CDN.** Many sites share the servers of a CDN, such as Cloudflare or Fastly. A program can connect to a listed host and then ask the CDN for another site. Dagu checks the name and the address of a connection, not the request that goes through it.

Do not rely on a list alone to protect a secret. Give a step only the secrets that it needs, and keep the API key of an agent out of the sandbox with a [model connection](./agents#connection).

## What Programs Notice {#programs}

- Programs need no proxy setting.
- A refused connection fails at once, as when nothing listens.
- The lookup of a name gives a placeholder address, also when the name does not exist or is not allowed. Dagu looks up the real address when a program connects, so the program gets the error then.
- UDP and ICMP do not work, so `ping` and HTTP/3 fail. Nothing outside can connect to the sandbox.

See [Platforms and Compatibility](./compatibility#programs) for more.
