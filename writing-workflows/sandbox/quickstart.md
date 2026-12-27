---
description: Run a first sandboxed workflow from the UI, see which files and addresses it can reach, open a terminal in the sandbox, and clean up.
---

# Sandbox Quickstart

Run a first workflow in a [sandbox](./) from the UI, and see which files and addresses it can reach.

## 1. Check the Host

Open the Dagu UI and select **Resources > Sandboxes**.

![The Sandboxes page before the first sandbox, with a New sandbox button and a short YAML example to copy](/sandbox/ui-empty.png)

If the host cannot run a sandbox yet, this page says what is missing and gives the commands to copy. On Ubuntu 23.10 and later, that is an AppArmor profile. Run them, then select the refresh button. See [Platforms and Compatibility](./compatibility) for the hosts that work.

## 2. Create the Workflow

1. Select **Workflows**, then **New**. Name it `try-sandbox` and select **Create**.
2. In the **YAML** tab, replace the text with this:

```yaml
working_dir: ~/sandbox-demo
sandbox: { name: dev }

steps:
  - id: inside
    run: |
      uname -s; id -un
      echo "from the sandbox" > result.txt
      ls -A ..
      env | cut -d= -f1 | sort

  - id: network
    depends: inside
    run: |
      for url in http://169.254.169.254/ http://10.0.0.5/ https://example.com/; do
        curl -s -o /dev/null -m 5 -w "$url %{http_code}\n" "$url" || true
      done

  - id: outside
    depends: network
    sandbox: false
    run: uname -s; ls -l result.txt
```

3. Select **Start**, the blue button at the top right. Then select **Save & Run**, and **Enqueue**.

The first run downloads the default image, `node:26`, which is about 400 MB. The log of the step, under **stderr**, shows how far it is. Later runs do not download it again.

## 3. Read What Happened

Select a step in the graph. Its log is below, and its details are on the right.

![The finished run with the network step selected: its details name the sandbox dev, its image, and two refused destinations](/sandbox/ui-run.png)

**`inside`** runs on Linux as `root`, also on a Mac. `ls -A ..` lists your home folder, and finds only `sandbox-demo`: the rest of your home does not exist in the sandbox. The last command lists the variables: those of the image and of the run, and none of yours.

**`network`** reaches the Internet, but neither the metadata service of a cloud nor a private address:

```text
http://169.254.169.254/ 000
http://10.0.0.5/ 000
https://example.com/ 200
```

The details list both under **Refused destinations**. Select **stderr** in the log to read why each one was refused.

**`outside`** runs on the host. It finds `result.txt`, and the file belongs to you and not to `root`.

## 4. Look Inside

Go back to **Resources > Sandboxes**. The sandbox `dev` is there, with everything that a step installed in it.

![The Sandboxes page with the memory, CPUs, and disk in use, and the sandbox dev with its state, image, size, and last use](/sandbox/ui-list.png)

Select `dev`, then **Open terminal**:

![The page of the sandbox dev, with its image, CPUs, memory, disk, and size, and an open terminal in it](/sandbox/ui-terminal.png)

The terminal is for admins, and needs no setting. It needs the [built-in sign-in](/server-admin/authentication/), which is the default. With another sign-in, the page shows a command to run on the host instead.

When you are done, close the terminal and select **Delete**.

## 5. Put Your Own Step in a Sandbox {#form}

For a step that you already have, you need no YAML:

1. Open the workflow and select the step in the graph. Select **Open step**, then **Form**, then **Settings**.
2. Under **Where it runs**, choose **In a sandbox**.
3. Give it a **Name** to keep the sandbox and share it. Without a name, it lasts for one run.
4. Select **Start**, then **Save & Run**.

<div style="max-width: 400px">

![The section Where it runs in the form of a step: in a sandbox with the name dev, the default image, and only two network destinations](/sandbox/ui-form.png)

</div>

The form has the image, a [setup script](./tools), the [network](./network), and under **More settings** the [excluded folders](./files#exclude) and the [CPUs, memory, and disk](./resources). It writes the `sandbox` field of the step, so you can switch to **YAML** at any time. For a step that cannot run in a sandbox, it says why.

To put every step of a workflow in one sandbox, write `sandbox` at the top of the YAML, as in the example above.

## The Same on the Command Line

Save the YAML above as `try-sandbox.yaml`, then:

```bash
dagu sandbox check          # can this host run a sandbox?
dagu start try-sandbox.yaml
dagu sandbox ls
dagu sandbox shell dev
dagu sandbox rm dev
```

## Next Steps

- [Run a coding agent](./agents) in a sandbox, and [commit what it changes](./git).
- [Install the tools](./tools) that your steps need.
- [Limit the network](./network) to the hosts that a step needs.
- [Read the security model](./security) before you give an agent a secret.
