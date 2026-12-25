---
description: Check your host, run a first sandboxed step, try to break out of it, and clean up.
---

# Sandbox Quickstart

Run a step in a [sandbox](./), and then try to get out of it.

## 1. Check the Host

```bash
dagu sandbox check
```

It prints `This host can run sandboxes.`, or what is missing and the commands that add it. On Ubuntu 23.10 and later, that is an AppArmor profile. See [Platforms and Compatibility](./compatibility) for the hosts that work.

## 2. Run a Step

Save this as `probe.yaml`, in a folder of its own:

```yaml
working_dir: .
sandbox: { name: probe }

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

```bash
dagu start probe.yaml
```

The first run downloads the default image, `node:26`, which is about 400 MB. Later runs do not download it again.

## 3. Read What Happened

`inside` runs on Linux as `root`, also on a Mac. `ls -A ..` lists the parent of your folder, and shows only the folder itself: whatever else is there on the host does not exist in the sandbox. The last command lists the variables: those of the image and of the run, and none of yours.

`network` reaches the Internet, but neither the metadata service of a cloud nor a private address:

```text
http://169.254.169.254/ 000
http://10.0.0.5/ 000
https://example.com/ 200
```

The step's log says why:

```text
The sandbox refused a connection to 169.254.169.254:80: it leads to this
host, or to a loopback, link-local, multicast, or cloud metadata address
The sandbox refused a connection to 10.0.0.5:80: it leads to an address that
is not public, which only an entry of network that names the host exactly allows
```

`outside` runs on the host. It finds `result.txt`, and the file belongs to you and not to `root`.

## 4. Look Around

The sandbox is still there, with everything that a step installed in it. Open a shell:

```bash
dagu sandbox ls
dagu sandbox shell probe
```

You can also open it on the [Sandboxes page](./manage#web-ui) of the UI. When you are done, delete it:

```bash
dagu sandbox rm probe
```

## Next Steps

- [Run a coding agent](./agents) in a sandbox.
- [Limit the network](./network) to the hosts that a step needs.
- [Read the security model](./security) before you give an agent a secret.
