---
description: Define SSH hosts as labeled nodes in named inventories, manage their credentials and host keys, and list workers as nodes.
---

# Node Inventory

A **node** is a machine on which a workflow can run steps. A node inventory is a named list of nodes that Dagu reaches over SSH, with labels such as `web` or `env=prod`. A workflow selects nodes by these labels, so you can add or replace a machine without a change to the workflow. [Workers](#workers-as-nodes) that set a valid ID are nodes too. Each [namespace](/web-ui/namespaces) has its own inventories and trusted host keys, and all namespaces share the workers.

This page shows how to define and manage nodes. To run steps on them, see [Node Targeting](/writing-workflows/node-targeting).

![The Nodes page lists each node with its inventory, kind, host, and labels](/nodes-page.png)

The **Nodes** page, under **Configure** in the UI, lists every node with its labels. A step with `nodes: web,env=prod` would run on `tokyo-web01` and `tokyo-web02` here.

## Create an Inventory

In the UI, open the **Inventories** tab of the **Nodes** page and select **New inventory**, or **Import** to load a JSON file.

In the CLI, write the inventory to a JSON file and import it:

```bash
dagu nodes import inventories.json
```

The file holds a list of inventories:

```json
[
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
]
```

Every node connects as `deploy` with the key stored in the secret `ssh/tokyo`, and has the labels `site=tokyo` and `env=prod`. `tokyo-db01` connects through `tokyo-jump`.

[Node Fields](#node-fields) lists all settings of a node. To add single nodes later, see [Add and Remove](#add-and-remove). To keep the file in a repository, see [Keep Inventories in Git](#keep-inventories-in-git).

## Test Connections

After you add nodes, test whether Dagu can connect to them. The first test also lets you trust their host keys. A step fails on a node whose host key is unknown.

In the UI, check nodes on the **Nodes** page and test them. The result of each node offers **Trust key** when its key is unknown, and **Replace key** when it has changed.

In the CLI, name the nodes, select them by label, or leave both out to test all SSH nodes:

```bash
dagu nodes test tokyo-web01 tokyo-db01
dagu nodes test --labels web
dagu nodes test
```

A test connects to the node, through its bastion if it has one. It checks the host keys, signs in with the credentials of the node, and runs the command `true`:

```text
tokyo-web01  passed  SHA256:Jx3v...  142ms
tokyo-db01   failed  <error>
1 passed, 1 failed
```

When a host key is unknown or has changed, the command shows its fingerprint and asks whether to trust it. After `y` or `yes`, it trusts the key and tests the node again. Any other answer trusts nothing. For a node behind a bastion, it can ask twice: for the bastion, then for the node.

The exit code is not 0 when a node failed its last test. The test shows only whether the host that runs it can connect. This is the host of the CLI, or the server for a test in the UI or through a [remote context](/getting-started/cli#remote-contexts). It does not show whether a worker can connect.

## Host Keys

A host key shows that Dagu talks to the right host. Dagu checks the key of the node, and of its bastion, before it sends any credential. When the key is unknown or has changed, the connection ends.

A node accepts the key in its `host_key` field, and the key that a person has trusted for it. With `strict_host_key: false`, it accepts any key. `known_hosts` files do not count.

- **To trust a key,** use [`dagu nodes test`](#test-connections), [`dagu nodes add`](#add-and-remove), the **Nodes** page, or the API. A workflow run never trusts a key.
- **To keep a key with the inventory,** set `host_key`. An export does not contain the keys that people have trusted.
- **When a trusted key has changed,** the host may have been reinstalled, or someone may be intercepting the connection. Find out which before you replace the key. When the key differs from `host_key` and no key is trusted for the node, correct `host_key` in the inventory.

Dagu trusts at most one key for each node, and keeps it under the name of the node. A node that gets another host therefore fails with a changed key until you replace the key. When you remove or rename a node, Dagu forgets its key. An import and Git Sync follow the same rules.

## Credentials

An inventory never holds a secret value.

- `key` takes a path, `{ "file": <path> }`, or `{ "secret": <ref> }`. A file holds a private key, or the public key of a key in ssh-agent.
- `password` and `passphrase` take only `{ "secret": <ref> }`. Plain text is an error.
- `<ref>` names a [Dagu-managed secret](/web-ui/secrets), such as `ssh/deploy-key`. Store a private key with its line breaks; see [Storing a Private Key](/step-types/ssh#storing-a-private-key).

A node signs in as an SSH step does: with its `key`, else its `password`, else the default key files in `~/.ssh` and then every key in ssh-agent. See [Authentication](/step-types/ssh#authentication). The key files and the agent are those of the process that connects:

- A run uses those of the Dagu host, or of the worker that runs it.
- `dagu nodes add` and `dagu nodes test` use those of the CLI. With a [remote context](/getting-started/cli#remote-contexts), and on the Nodes page, they use those of the server.

The CLI, the API, the Nodes page, and exports show credentials as key paths and secret refs, never as values.

When a step of a run connects to the node, Dagu reads the credentials once, before the first step, and [masks](/writing-workflows/secrets#masking) them in the run. If a secret cannot be read, the run fails before any step, and the error names the field and the secret.

## Manage Nodes

### Import and Export

`dagu nodes import` reads a JSON file with a list of inventories. `dagu nodes export` prints the same JSON without IDs, so you can import the output into any installation.

```bash
dagu nodes import inventories.json --dry-run    # check, store nothing
dagu nodes import inventories.json              # create new inventories
dagu nodes export > inventories.json            # back up, or move elsewhere
dagu nodes import inventories.json --replace    # apply edits made to the file
```

- An inventory with a new name is created. If the name exists, in upper or lower case, the inventory is refused. With `--replace`, it replaces the existing one as a whole and keeps its ID.
- An inventory that sets `id` is refused.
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

`--labels` takes a [selector](/writing-workflows/node-targeting#selectors). `--inventory` limits the list to one inventory and leaves out worker nodes, and `--format json` prints each node with its defaults applied.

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

A worker is a node when its `worker.id` is a valid [node name](#node-fields). The node has the labels in [`worker.labels`](/server-admin/distributed/worker-labels), and the labels `os` and `arch` that every worker has.

```bash
dagu worker --worker.coordinators=coordinator.internal:50055 \
  --worker.id=tokyo-gw --worker.labels=site=tokyo,gateway
```

```text
NAME      INVENTORY  KIND    HOST          LABELS                                  STATUS
tokyo-gw  -          worker  gw.tokyo.lan  arch=amd64,gateway,os=linux,site=tokyo  online
```

Selectors match the labels of worker nodes in the same way as those of SSH nodes. To keep a worker out of a selector, change its labels. A worker cannot be disabled.

These workers still take runs, but are not nodes:

| Worker | Reason |
| --- | --- |
| Has no `worker.id` | Its ID is `hostname@pid`, which changes at every start. |
| Its `worker.id` is not a valid node name | No node can have this name. The worker logs a warning when it starts. |
| Its `worker.id` is `local` | `local` stands for the Dagu host. |
| Its `worker.id` is the name of an SSH node | The SSH node keeps the name. `dagu nodes list` prints a warning. |

A worker that Dagu has not heard from for 30 seconds goes `offline`. The list can show this up to 45 seconds late, the default of [`scheduler.zombie_detection_interval`](/server-admin/reference#scheduler). The worker stays in the list, selectors still match it, and it is `online` again when it reconnects. To take an offline worker out of the list, run `dagu nodes forget <name>`. It comes back when the worker connects again. An online worker cannot be forgotten.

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

## Inventory Reference

### Inventory Fields

| Field | Meaning |
| --- | --- |
| `name` | Required. 1 to 200 characters, not blank. Unique among all inventories. Upper and lower case make no difference. |
| `description` | Any text |
| `defaults` | Settings for all nodes of the inventory: `labels`, and the fields from `port` through `timeout` in the table below. See [Defaults](#defaults). |
| `nodes` | The nodes of the inventory |

An unknown field is an error. Dagu checks each change against all inventories. A change that breaks a rule stores nothing. Each inventory also gets an ID, such as `inv_7f3k2awqxm`, which stays the same when the name changes.

### Node Fields

| Field | Default | Meaning |
| --- | --- | --- |
| `name` | Required | Letters, digits, `-`, `_`, and `.`, starting with a letter or a digit. At most 200 characters. Unique across all inventories. Upper and lower case make no difference. |
| `host` | Required | A DNS name, an IPv4 address, an IPv6 address without a zone, or `vsock/<CID>` for a [virtual machine](/step-types/ssh#connect-to-a-vm-over-vsock) on a Linux host. The CID is a number from 0 to 4294967294, without a sign or leading zeros. |
| `port` | `22` | SSH port, 1 to 65535. Up to 4294967294 for a `vsock/<CID>` host. |
| `user` | | SSH user. Letters, digits, `.`, `_`, and `-`, starting with a letter, a digit, or `_`. |
| `key` | | Path of a key file, `{ "file": <path> }`, or `{ "secret": <ref> }`. See [Credentials](#credentials). |
| `password` | | `{ "secret": <ref> }` only |
| `passphrase` | | Passphrase of an encrypted key, `{ "secret": <ref> }` only |
| `bastion` | | Name of the node through which Dagu connects. See [Bastions](#bastions). |
| `host_key` | | Public key that the node must show, such as `ssh-ed25519 AAAA…`. See [Host Keys](#host-keys). |
| `strict_host_key` | `true` | Whether Dagu checks the host key |
| `shell` | | Shell that runs the commands on the host |
| `timeout` | `30s` | Time limit to connect, such as `10s` or `1m30s` |
| `labels` | | Labels, as `key` or `key=value`. The [rules for DAG labels](/writing-workflows/labels#label-format) apply. Dagu turns them into lower case. |
| `description` | | Any text |
| `disabled` | `false` | `true` keeps runs off the node. See [Disabled Nodes](#disabled-nodes). |

### Defaults

A default fills a field that a node leaves unset.

- `defaults.labels` are added to each node's labels. A node's label replaces a default label with the same key.
- A node that sets `key` takes no `passphrase` from `defaults`, since a passphrase belongs to its key.
- A default `bastion` does not apply to the node it names.

### Bastions

A bastion is another node of the same inventory. Write its name exactly as that node has it.

- Dagu connects to a bastion directly. A node that has a bastion can therefore not be the bastion of another node.
- A node with a `vsock/<CID>` host can be a bastion, but cannot have one. This also applies to a `bastion` in the defaults.

### Disabled Nodes

`"disabled": true` keeps runs off a node. A disabled node is still listed, matched by selectors, and tested. A step skips it, and a run bound to it fails before any step.

## Storage

Inventories are stored in `data/inventories/`, trusted host keys in `data/host-keys/`, and worker nodes in `data/worker-nodes/`. `dagu nodes export` prints inventories but not trusted keys. See [Backup and Restore](/server-admin/backup-restore).

## Related

- [Node Targeting](/writing-workflows/node-targeting): run steps and workflows on nodes
- [`dagu nodes`](/getting-started/cli#nodes): CLI reference
- [Node Endpoints](/web-ui/api#node-endpoints): REST API
- [SSH](/step-types/ssh): connect to one host from a step
