---
description: Choose between the standard, Alpine, dev, and desktop Dagu container images, build your own, and know what the entrypoint does before you change how the container starts.
---

# Docker Images

Dagu publishes its images to `ghcr.io/dagucloud/dagu`. The standard, `alpine`, and `dev` images run `dagu start-all`, listen on port `8080`, and differ only in the tools installed beside Dagu. The `desktop` image runs a worker. Every image keeps its data in `/var/lib/dagu`.

## Tags

| Tags | Base | Tools beside Dagu | Use for |
| --- | --- | --- | --- |
| `latest`, `<version>` | Ubuntu 26.04 | curl, git, jq, OpenSSH client, sudo, Tini, tzdata, unzip, CA certificates | Most deployments |
| `alpine`, `<version>-alpine` | Alpine 3.24 | bash, jq, sudo, Tini, tzdata | The smallest image |
| `dev`, `<version>-dev` | Ubuntu 24.04 | build-essential, Python 3 and pip, OpenJDK 17, Node.js and npm, git, curl, wget, zip, unzip, jq, tzdata, Chromium | Compilers, language runtimes, and [browser steps](/step-types/browser) |
| `desktop`, `<version>-desktop` | Ubuntu 26.04 | Those of the standard image, a virtual display, and a window manager | Workers for [computer steps](/step-types/computer#setting-up-a-desktop-host) |

- `<version>` is the release without the `v`, such as `ghcr.io/dagucloud/dagu:2.32.0`. Pin it in production so a restart never changes the version.
- `latest`, `alpine`, `dev`, and `desktop` follow the newest stable release. A prerelease gets only its version tag.
- Every tag is built for `linux/amd64`, `linux/arm64`, and `linux/arm/v7`.
- Every version tag carries a build provenance attestation. See [Verify Releases](/server-admin/verify-releases#container-images).

```bash
docker run -d -p 127.0.0.1:8080:8080 \
  -v dagu-data:/var/lib/dagu \
  ghcr.io/dagucloud/dagu:2.32.0
```

## Custom Images

Build on a Dagu image to add the tools your workflows call. Packages come from the image's [base](#tags):

```dockerfile
FROM ghcr.io/dagucloud/dagu:2.32.0

RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    perl \
    && rm -rf /var/lib/apt/lists/*

RUN pip3 install --break-system-packages requests pandas
```

```bash
docker build -t my-dagu .
docker run -d -p 127.0.0.1:8080:8080 -v dagu-data:/var/lib/dagu my-dagu
```

To build from the Dagu source instead, every Dockerfile accepts these arguments:

| Argument | Default | Description |
| --- | --- | --- |
| `USER` | `dagu` | Name of the user in the container |
| `USER_UID` | `1000` | UID of that user, and the default `PUID` |
| `USER_GID` | `USER_UID` | GID of that user, and the default `PGID` |
| `DAGU_HOME` | `/var/lib/dagu` | Data directory created in the image, and the default `DAGU_HOME` |

Match `USER_UID` and `USER_GID` to your host user so bind-mounted files get the right owner:

```bash
docker build \
  --build-arg USER_UID="$(id -u)" \
  --build-arg USER_GID="$(id -g)" \
  -t my-dagu .
```

## Browser Steps

Only the `dev` image includes a browser: Playwright's Chromium on `amd64` and `arm64`. The `arm/v7` `dev` image has none.

Chromium keeps its sandbox, which Docker's default seccomp profile blocks. The image carries a profile that allows it, and the Compose file in [`deploy/docker/browser`](https://github.com/dagucloud/dagu/tree/main/deploy/docker/browser) applies it with a 1 GB `/dev/shm`:

```bash
mkdir dagu-browser && cd dagu-browser
curl -fsSLO https://raw.githubusercontent.com/dagucloud/dagu/main/deploy/docker/browser/compose.yaml
docker run --rm ghcr.io/dagucloud/dagu:dev cat /usr/share/dagu/seccomp-chromium.json > seccomp-chromium.json
docker compose up -d
```

With `docker run`, pass the same two options:

```bash
docker run -d -p 127.0.0.1:8080:8080 -v dagu-data:/var/lib/dagu \
  --security-opt seccomp=./seccomp-chromium.json --shm-size=1g \
  ghcr.io/dagucloud/dagu:dev
```

Both listen on `localhost` only, because the first visitor creates the admin account. Open `http://localhost:8080` and create it.

- The profile is Docker's default profile plus the `clone`, `setns`, and `unshare` calls the sandbox needs. It applies to every process in the container, so use it only when you trust the DAG steps there.
- Do not add `apparmor=unconfined`. On hosts that restrict unprivileged user namespaces, such as Ubuntu 24.04, it stops the sandbox from starting.
- Without the profile, a browser step fails at launch. Where a custom profile is not allowed, `DAGU_BROWSER_SANDBOX=false` turns the sandbox off; see [Browser requirements](/step-types/browser-reference#chrome-sandbox).

## How the Container Starts {#entrypoint-and-process-reaping}

Read this before you change the command or entrypoint of the container, or the user that Dagu runs as.

Every image starts with [Tini](https://github.com/krallin/tini) as its first process. Tini runs `/entrypoint.sh`, which prepares the user and the data directory and then runs the command:

```mermaid
flowchart LR
  T["tini (PID 1)"] --> E["/entrypoint.sh"]
  E --> D["the command, as PUID"]
```

`/entrypoint.sh` does this before it starts Dagu:

1. Sets the `dagu` user's UID and GID to `PUID` and `PGID`.
2. When `DOCKER_GID` is set, creates a `docker` group with that GID for the mounted Docker socket.
3. Creates `DAGU_HOME`, `/var/lib/dagu` unless you set another path.
4. Makes `PUID` and `PGID` the owner of `DAGU_HOME`, but only when it is empty and owned by root, as when Docker creates a missing bind-mount source.
5. Runs every executable file in `/etc/custom-init.d`, as root, in name order.
6. Starts the command as `PUID`, with `DOCKER_GID` or `PGID` as its group.

A container that you start as a non-root user, such as with `docker run --user`, skips these steps and runs the command as that user.

### Change the Command

Keep Tini when you change what the container runs, and keep `/entrypoint.sh` except in root mode. Tini forwards stop signals to Dagu and cleans up processes that a step leaves behind. Without it, a step that starts a background process can leave zombie processes in the container.

| Where | Change the command with | Avoid |
| --- | --- | --- |
| Docker Compose | `command: ["dagu", "..."]` | `entrypoint: []` or `entrypoint: ["dagu", ...]` |
| Kubernetes | `args: ["dagu", "..."]` | `command:`, unless the new command keeps an init process |
| Root mode for the Docker socket | `entrypoint: ["/usr/local/bin/tini", "-g", "--"]` | Dropping Tini along with `/entrypoint.sh` |

For container steps, follow [Run container steps when Dagu runs in Docker](/getting-started/installation/docker#run-container-steps-when-dagu-runs-in-docker). It keeps Tini and explains the host-level access the socket grants.

### Variables the Entrypoint Reads

| Variable | Default | Effect |
| --- | --- | --- |
| `PUID` | `1000` | UID that runs Dagu and its steps |
| `PGID` | `1000` | GID that runs Dagu and its steps |
| `DOCKER_GID` | `-1` (off) | GID of a mounted Docker socket. Dagu runs with a `docker` group of this GID instead of `PGID`. |
| `DAGU_HOME` | `/var/lib/dagu` | Data directory. Mount a volume here that `PUID` and `PGID` can write. |

A root-owned volume that already holds files, such as a `lost+found` directory, keeps its owner, and Dagu cannot write to it. Set `PUID=0`, or change the owner with an init script in `/etc/custom-init.d`.
