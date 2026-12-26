---
description: The threat model of sandboxed steps, what each guarantee rests on, what happens to common attacks, what is not protected, and how to harden a host.
---

# Sandbox Security Model

This page is for the person who decides whether an agent may run unattended. It states what a [sandbox](./) guarantees, what enforces it, and where it stops. [Architecture](./architecture) describes the parts that it names.

## Threat Model

| Question | Answer |
| --- | --- |
| **What is protected** | The host: its files, its credentials, its other processes, and the private network around it |
| **From whom** | The command of the step and all that it runs: an agent that follows an instruction hidden in a web page, a dependency with a malicious install script, a test from a pull request |
| **What the attacker has** | Root in the sandbox, any program they bring, unlimited attempts, and the working directory |
| **Who is trusted** | The author of the DAG, who decides what the step gets, the operator of the host, and Dagu itself |

A person who can edit DAGs can also run steps on the host. A sandbox does not protect a host from its DAG authors. Use [roles](/server-admin/authentication/user-management) for that.

## Guarantees {#guarantees}

| Guarantee | Enforced by |
| --- | --- |
| **A command makes no system call to the host's kernel** | gVisor's kernel on Linux, and the virtual machine on macOS |
| **It sees no file of the host but the working directory, the repository of a [git worktree](./git#worktrees), and the files of its run** | Nothing else is mounted, so there is no list of hidden files to get wrong |
| **It gets no variable of the Dagu process** | The environment is built from the image and the DAG, and never copied from the host |
| **It cannot reach the host, its loopback, or cloud metadata** | The sandbox has no network of the host. The owner process checks each address before it dials it. An agent step also gets the [ports that Dagu opens for it](./agents#services), and no other |
| **It has no rights beyond the Dagu user** | The sandbox runs as that user. Root in the sandbox is not root on the host |
| **It never runs outside a sandbox** | Without a sandbox, the step fails before its command starts |

The [quickstart](./quickstart) tests most of these on your own host in a few minutes.

## What Happens to Common Attacks {#attacks}

| Attempt | Result |
| --- | --- |
| Read `~/.ssh/id_ed25519` or `~/.aws/credentials` | No such file |
| Read Dagu's variables or memory through `/proc` | No process of the host is there. Process 1 is init of the sandbox, and a command cannot read its memory or variables |
| Fetch credentials from `169.254.169.254` | Refused and logged |
| Use a name that leads to a public address first and to `127.0.0.1` later | The address that is dialed is the one that was checked, so the second attempt is refused |
| Connect to a Docker socket in the working directory | A socket of the host in a shared folder connects to nothing |
| Leave a link in the working directory to a folder of the host | In the sandbox it leads nowhere. A later step whose shared path passes through it fails |
| Fill the disk or the memory | Stops at `disk` and `memory` of the sandbox. The working directory is on the host's disk and does not count |
| Read the API key of a [model connection](./agents#connection) | It is not in the sandbox. The agent holds a secret that ends with its attempt |
| Leave a process behind | It ends with the sandbox, at most a minute after the last step, unless other steps keep the sandbox in use |
| Send data out in DNS lookups | With `network`, a refused name is never looked up |
| Send data out over HTTPS | **Works**, to every address that `network` allows. Without `network`, that is the whole Internet |
| Write a git hook that a later step runs on the host | **Works**. See [Keep the Host Safe](./files#keep-the-host-safe) |

## What It Does Not Protect {#limits}

| Not protected | What to do |
| --- | --- |
| **The Internet.** An agent can send the working directory, and the variables and secrets of its step, to any address it can reach | List destinations in [`network`](./network). Give the step only the secrets that it needs |
| **The working directory.** An agent can change or delete every file in it, and read its `.env` | Commit or push first. Keep secrets elsewhere |
| **Host steps that use the results.** They run what the agent wrote, with the rights of Dagu | Run those steps in a [sandbox too](./files#keep-the-host-safe) |
| **Steps that share a sandbox.** One can read and change what another left there, a sign-in included. While both run, it can reach the folders, the model connection, and the MCP servers of the other | Use [separate sandboxes](./reuse#when-to-keep-steps-apart) |
| **The sign-in of an agent.** Claude Code and Codex read the credential of [their sign-in](./agents#sign-in), so every agent that uses it can copy it | Use a [model connection](./agents#connection), whose key never enters the sandbox |
| **Links that something on the host copied or moved.** Dagu knows the folders that it shared by their place. A copy made with `cp -a` or `git clone` elsewhere is an ordinary folder to it | Do not use such a copy as a working directory without a look at its links |
| **Flaws in the boundary.** A bug in gVisor, in Apple's virtualization, or in the CPU can break it | Keep Dagu up to date, and see below |

### If the Boundary Breaks

An attacker who breaks out has the rights of the user that runs Dagu, not root. So run Dagu as a user of its own, without `sudo` and without your personal keys.

gVisor is a stronger boundary than a container and a weaker one than a virtual machine. For code from strangers who may attack you on purpose, such as a public service that runs what anyone uploads, use a machine for each customer. A sandbox on a shared host is not made for that.

## Harden a Host {#harden}

1. Run Dagu as a dedicated user, on a host that holds only what its DAGs need.
2. Set [`sandbox.deny_network`](./manage#limits) for what no DAG may reach, such as `host.internal` and your internal domains.
3. Put API keys of agents in [model connections](./agents#connection), and give each other secret to the one step that needs it, with [`secrets`](/writing-workflows/secrets) on the step.
4. Put a step that holds a write token in a [sandbox of its own](./git#push), with a `network` list, and make the token as narrow as the service allows.
5. Require a person's [approval](/writing-workflows/approval) between what an agent wrote and what reaches production.
6. Set `max_memory`, `max_disk`, and `max_running` to what the host can spare.

A refused connection is in the log of its step, and the details of the step list each. Stops, deletions, and the start and end of terminals from the UI are in the audit log. What a person types in a terminal is not.

::: info The AppArmor profile on Ubuntu
On Ubuntu 23.10 and later, `dagu sandbox check` prints a profile that lets `dagu` make user namespaces. Programs that `dagu` starts keep that right, steps on the host included. This gives back what Ubuntu restricted, for those programs alone.
:::

## Supply Chain {#supply-chain}

- **gVisor, the guest kernel, and init** ship with each release of Dagu. Their digests are built into `dagu`, which refuses programs with others.
- **Agent CLIs** that Dagu downloads come from their vendors, at a version that Dagu pins, and are checked against a digest before use. Sandboxes see them read-only.
- **Images** come from the registry that the DAG names. Dagu checks their content against the digests of the registry, which proves that it is complete, not that it is harmless. Pin an image with `@sha256:` to always get the same one.
- **Known flaws.** CI scans the gVisor programs that Dagu ships. Known flaws that Dagu accepts for now are listed, each with the reason and an expiry date, in [`.trivyignore.yaml`](https://github.com/dagucloud/dagu/blob/main/.trivyignore.yaml).

## Report a Vulnerability

Write to `company@descarty.com`, or use GitHub's private vulnerability reporting for `dagucloud/dagu`. Please do not open a public issue. See the [security policy](https://github.com/dagucloud/dagu/security/policy).
