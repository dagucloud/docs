---
description: Define SSH hosts as labeled nodes in named inventories, manage their credentials and host keys, and list workers as nodes.
---

# Node Inventory

A node inventory is a named list of SSH hosts with labels. Workflows select hosts by label instead of naming them, and Dagu connects to each host over SSH. Workers that set a valid ID are nodes too.

This page covers defining and managing nodes. To run steps on them, see [Node Targeting](/writing-workflows/node-targeting).

![The Nodes page lists each node with its inventory, kind, host, and labels](/nodes-page.png)

The **Nodes** page, under **Configure** in the UI, lists every node with the labels it ends up with. A step with `nodes: web,env=prod` would run on `tokyo-web01` and `tokyo-web02` here.

## Create an Inventory

Create inventories in any of these ways. All of them store the same JSON record:

- **UI**: on the **Inventories** tab of the **Nodes** page, select **New inventory**, or **Import** a JSON file.
- **CLI**: `dagu nodes import inventories.json`, or `dagu nodes add` for a single node.
- **Git Sync**: keep the file in a repository; see [Keep Inventories in Git](#keep-inventories-in-git).

```json
{
  "name": "Tokyo production",
  "description": "Racks A and B",
  "defaults": {
    "user": "deploy",
    "key": { "secret": "ssh/tokyo" },
    "labels": ["site=tokyo", "env=prod"]
  },
  "nodes": [
    { "name": "tokyo-web01", "host": "10.0.1.11", "labels": ["web"] },
    { "name": "tokyo-web02", "host": "10.0.1.12", "labels": ["web", "canary"] },
    { "name": "tokyo-db01", "host": "db01.internal", "port": 2222, "bastion": "tokyo-jump", "labels": ["db"] },
    { "name": "tokyo-jump", "host": "jump.tokyo.example.com" }
  ]
}
```

Every node connects as `deploy` with the key stored in the secret `ssh/tokyo`, and carries `site=tokyo` and `env=prod`. `tokyo-db01` connects through `tokyo-jump`.

| Field | Meaning |
| --- | --- |
| `name` | Display name, 1 to 200 characters, not blank. Unique among inventories, compared without case |
| `description` | Text |
| `defaults` | Node fields from `port` through `timeout`, and `labels`, applied to the inventory's nodes |
| `nodes` | The inventory's nodes |

Dagu gives each inventory an ID when it is created: `inv_` and 10 lowercase letters or digits. The ID never changes. A record with an unknown field is an error, and a change that breaks any rule, checked against all inventories, stores nothing.

### Node Fields

| Field | Default | Meaning |
| --- | --- | --- |
| `name` | Required | Node name |
| `host` | Required | Host name, IP address, or `vsock/<CID>` |
| `port` | `22` | SSH port, 1 to 65535, or 1 to 4294967294 for a `vsock/<CID>` host |
| `user` | | SSH user |
| `key` | | Key: a path, `{ "file": <path> }`, or `{ "secret": <ref> }`. See [Credentials](#credentials) |
| `password` | | `{ "secret": <ref> }` only |
| `passphrase` | | Passphrase of an encrypted key: `{ "secret": <ref> }` only |
| `bastion` | | Name of another node of the same inventory to connect through |
| `host_key` | | Pinned public key, in `authorized_keys` form such as `ssh-ed25519 AAAA…` |
| `strict_host_key` | `true` | Check the host key. See [Host Keys](#host-keys) |
| `shell` | | Remote shell |
| `timeout` | `30s` | Connect timeout, a positive duration such as `10s` or `1m30s` |
| `labels` | | Labels, as `key` or `key=value` |
| `description` | | Text |
| `disabled` | `false` | `true` keeps runs off the node |

- **Names**: a letter or digit, then letters, digits, `-`, `_`, or `.`, at most 200 characters. Unique across all inventories, compared without case.
- **Host**: a DNS name, an IPv4 address, an IPv6 address without a zone, or `vsock/<CID>`.
- **vsock**: `vsock/<CID>` reaches a virtual machine from a Linux host without a network. The CID is a decimal number from 0 to 4294967294, without a sign or leading zero. See [Connect to a VM over vsock](/step-types/ssh#connect-to-a-vm-over-vsock).
- **User**: a letter, digit, or `_`, then letters, digits, `.`, `_`, or `-`.
- **Labels**: follow the [DAG label rules](/writing-workflows/labels#label-format). Keys and values are lowercased.
- **Bastion**: names a node of the same inventory exactly as written, never the node itself. A bastion connects directly, so a node that uses a bastion cannot be one. A vsock node cannot use a bastion, not even the default one, but it can be one.

### Defaults

A default fills a field that a node leaves unset.

- `defaults.labels` are added to each node's labels. A node's label replaces a default label with the same key.
- A node that sets `key` takes no `passphrase` from `defaults`, since a passphrase belongs to its key.
- A default `bastion` does not apply to the node it names.

### Disabled Nodes

`"disabled": true` keeps runs off a node. A disabled node is still listed, matched by selectors, and tested. A step skips it, and a run bound to it fails before any step.

## Credentials

An inventory never holds a secret value.

- `key` takes a path, `{ "file": <path> }`, or `{ "secret": <ref> }`. A file holds a private key, or the public key of a key in ssh-agent.
- `password` and `passphrase` take only `{ "secret": <ref> }`. Plain text is an error.
- `<ref>` names a [Dagu-managed secret](/web-ui/secrets), such as `ssh/deploy-key`. Store a private key with its line breaks; see [Storing a Private Key](/step-types/ssh#storing-a-private-key).

A node signs in as an SSH step does: with its `key`, else its `password`, else the default key files in `~/.ssh` and then every key in ssh-agent. See [Authentication](/step-types/ssh#authentication). The key files and the agent are those of the process that connects:

- A run uses those of the Dagu host, or of the worker that runs it.
- `dagu nodes add` and `dagu nodes test` use those of the CLI. With a [remote context](/getting-started/cli#remote-contexts), and on the Nodes page, they use those of the server.

The CLI, the API, the Nodes page, and exports show credentials as key paths and secret refs, never as values.

A run resolves its node's credentials once, before its first step, when any step connects to the node. The values join the run's [masking](/writing-workflows/secrets#masking). A ref that does not resolve fails the run before any step, naming the field and the ref.

## Host Keys

With `strict_host_key` on, the default, a node accepts only the key in its `host_key` or the key trusted for it. `known_hosts` files do not apply to inventory nodes. With `strict_host_key: false`, a node accepts any key.

- **One key per node name**: Dagu trusts at most one key per node, kept by name. A node that keeps its name keeps its key, even when its host changes. Removing or renaming a node forgets its key; imports, [Git Sync](/server-admin/git-sync#node-inventories), and edits follow the same rule.
- **Not exported**: trusted keys are not part of an inventory. To keep a key with its inventory, pin it with `host_key`.
- **Trusted on purpose**: a run never trusts a key. Trust keys with [`dagu nodes test`](#test-connections), [`dagu nodes add`](#add-and-remove), the Nodes page, or the API.
- **Fail closed**: an unknown or changed key stops the connection before any credential reaches the host.

### Test Connections

A test checks the host key of each hop, authenticates with the node's credentials, and runs `true`. The test itself never trusts a key.

```bash
dagu nodes test --labels web
```

The command prints one line per node: `<name>  passed  <fingerprint>  <time>` or `<name>  failed  <error>`. When tests stop at keys it can trust, it lists them and asks once per group:

- `Unknown host keys:`, then `Trust these host keys?`
- `Changed host keys:`, each with the trusted and presented fingerprints, then `Replace the trusted host keys?`

Any answer but yes trusts nothing. On yes, the command trusts the keys and tests the stopped nodes again. A node behind a bastion with an unknown key is asked about twice: for the bastion, then for the node. The command ends with `<n> passed, <m> failed`, and exits non-zero when any node failed its last test.

A changed key is offered only when a key is trusted for the node. A key that differs only from the node's `host_key` is fixed in the inventory, not trusted.

## Manage Nodes

### Import and Export

`dagu nodes import` reads a JSON array of inventory records. `dagu nodes export` prints the same JSON without IDs, so the output imports into any installation.

```bash
dagu nodes import inventories.json --dry-run    # check, store nothing
dagu nodes import inventories.json              # create new inventories
dagu nodes export > inventories.json            # back up, or move elsewhere
dagu nodes import inventories.json --replace    # apply edits made to the file
```

- An inventory with a new name is created. One whose name exists, compared without case, is refused unless `--replace` replaces it as a whole, keeping its ID.
- A record that sets `id` is refused.
- The whole import is checked first. When any inventory breaks a rule, nothing is stored, and the error lists every broken rule:

```text
Error: nothing imported:
inventory "Bad": node "x1": password: takes only {"secret": <ref>}
```

Inventories are then stored one at a time. When an import stops partway, the same import with `--replace` finishes it.

### Keep Inventories in Git

Set [`git_sync.inventory_path`](/server-admin/git-sync#node-inventories) to a file in the Git Sync repository, in the same JSON format. Each pull makes the inventories match the file, deleting inventories the file does not hold. Each server can name its own file, so staging and production read different hosts. Edits made on the Nodes page or with `dagu nodes` last only until the next pull.

### List and Show

```bash
dagu nodes list --labels 'site=tokyo,web,!canary'
dagu nodes show tokyo-db01
```

```text
NAME         INVENTORY         KIND  HOST       LABELS                   STATUS
tokyo-web01  Tokyo production  ssh   10.0.1.11  env=prod,site=tokyo,web  enabled
```

`--labels` takes a [selector](/writing-workflows/node-targeting#selectors). `--inventory` limits the list to one inventory, and `--format json` prints each node with its defaults applied.

### Add and Remove

`dagu nodes add` adds one node from flags and tests the connection before it saves:

```bash
dagu nodes add tokyo-web03 --inventory "Tokyo production" \
  --host 10.0.1.13 --labels web
```

- A name the inventory already holds is refused before testing.
- For an unknown host key, `add` prints `The host key of <hop> "<node>" is unknown: <fingerprint>` and asks. On yes, it tests again with that key, and saves the node and trusts the key only when that test passes.
- A node whose test fails is not saved, unless `--no-test` skips the test.
- `--inventory` may be left out when there is one inventory. A relative `--key` path is stored as an absolute path.

`dagu nodes remove <name>` removes a node from its inventory and forgets its trusted key.

### Remote Servers

Every `dagu nodes` command runs against a [remote context](/getting-started/cli#remote-contexts) through the server's API, with the same output. `add` and `test` then connect from the server, so a remote `add` needs a `--key` path the server can read: absolute, or starting with `~` or `$`.

[Remote nodes](/server-admin/remote-nodes) in the UI do not serve their inventories. With a remote node selected, the Nodes page lists no nodes, and the node and inventory API endpoints return `403`.

## Workers as Nodes

A worker that sets `worker.id` to a valid node name is a node of kind `worker`. Its name is the worker ID, its host is the host it reports, and its labels are its [`worker.labels`](/server-admin/distributed/worker-labels) plus the `os` and `arch` labels every worker has.

```bash
dagu worker --worker.coordinators=coordinator.internal:50055 \
  --worker.id=tokyo-gw --worker.labels=site=tokyo,gateway
```

```text
NAME      INVENTORY  KIND    HOST          LABELS                                  STATUS
tokyo-gw  -          worker  gw.tokyo.lan  arch=amd64,gateway,os=linux,site=tokyo  online
```

Worker nodes are listed among inventory nodes in name order, and selectors match their labels the same way. `--inventory` lists no worker nodes.

- **Not a node**: a worker without `worker.id` reports `hostname@pid`, a new ID at every start, and is not a node. A worker whose `worker.id` is not a valid node name logs a warning at start, and `worker.id: local` is never a node, since `local` names the Dagu host.
- **Name clash**: a worker whose ID names an inventory node, compared without case, is not a node. `dagu nodes list` warns on stderr: `worker "<id>" is not a node: inventory "<inventory>" has a node of that name`.
- **Disabling**: `disabled` does not apply to workers. To keep a worker out of a selector, change its labels.
- **Offline**: a worker goes offline when it has sent no heartbeat for 30 seconds, as the coordinator finds at its next zombie detection pass, every [`scheduler.zombie_detection_interval`](/server-admin/reference#scheduler) (`45s` by default). It stays listed as `offline` with its last heartbeat time, and is online again at its next heartbeat.
- **Forget**: `dagu nodes forget <name>` forgets an offline worker node; forgetting an online worker is refused. The worker is listed again when it connects.

On Kubernetes, a worker pool becomes a worker node only with a stable `workerId`. See [Kubernetes (Helm)](/server-admin/deployment/kubernetes).

## Nodes Page

The **Nodes** page filters nodes by inventory, labels, and name. Select a node to see its details, connection settings, credentials as key paths and secret refs, and host key settings.

| Task | Where | Role |
| --- | --- | --- |
| View nodes and inventories | Node list, node drawer, **Inventories** tab | Any signed-in user |
| Test connections | Check nodes and test them, or **Test matched nodes** | Operator |
| Trust or replace host keys | The test panel: **Trust key**, **Trust N unknown keys**, **Replace key** | Developer |
| Add a node | **Add node**. The server tests the connection first; **Add without testing** skips it | Developer |
| Edit a node's labels, disable, or remove it | The node drawer. Other fields are edited on the **Inventories** tab | Developer |
| Create, edit, or delete inventories | **Inventories** tab, as a form or as JSON | Developer |
| Export or import inventories | **Export** and **Import** on the **Inventories** tab | Export: any signed-in user. Import: Developer |
| Forget an offline worker node | The node drawer | Admin |

A test takes at most 1,000 nodes. Changes, tests, trusted keys, and forgotten workers are written to the [audit log](/server-admin/server#audit-logging). Each change names the inventory version it was based on; when someone else changed the inventory since, the change is refused and the page offers to load the current version.

## Storage

Inventories are stored in `data/inventories/`, trusted host keys in `data/host-keys/`, and worker nodes in `data/worker-nodes/`. `dagu nodes export` prints inventories but not trusted keys. See [Backup and Restore](/server-admin/backup-restore).

## Related

- [Node Targeting](/writing-workflows/node-targeting): run steps and workflows on nodes
- [`dagu nodes`](/getting-started/cli#nodes): CLI reference
- [Node Endpoints](/web-ui/api#node-endpoints): REST API
- [SSH](/step-types/ssh): connect to one host from a step
