---
description: Docker または Docker Compose で Dagu を実行し、ワークフローと履歴をボリュームに保存します。コンテナステップ用にホストの Docker デーモンを使う方法も説明します。
---

# Docker でのインストール {#install-with-docker}

`ghcr.io/dagucloud/dagu` イメージは `dagu start-all` を実行し、UI、スケジューラ、コーディネーターを 1 つのコンテナで動かします。ワークフロー、履歴、ログを再起動後も残すには、`/var/lib/dagu` にボリュームをマウントします。

## 要件 {#requirements}

- Docker Engine または Docker Desktop。イメージは `linux/amd64`、`linux/arm64`、`linux/arm/v7` 向けに公開しています。
- ホストのポート 8080 が空いていること

## インストール {#install}

::: code-group

```bash [docker run]
docker run -d --name dagu \
  -p 8080:8080 \
  -e DAGU_TZ=Asia/Tokyo \
  -v ~/.dagu:/var/lib/dagu \
  ghcr.io/dagucloud/dagu:latest
```

```yaml [compose.yaml]
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    ports:
      - "8080:8080"
    environment:
      - DAGU_TZ=Asia/Tokyo
    volumes:
      - dagu:/var/lib/dagu
volumes:
  dagu: {}
```

:::

`DAGU_TZ` にはタイムゾーンを指定します。指定しないと、02:00 のスケジュールは UTC の 02:00 に起動します。

Compose の場合は `docker compose up -d` で起動します。<http://localhost:8080> を開き、初回アクセス時に管理者アカウントを作成します。ワークフローのファイルは、ボリューム内の `dags/` (上の `docker run` の例では `~/.dagu/dags/`) に置くか、UI で作成します。

イメージには次の既定値が設定されています。

| 変数 | 既定値 | 用途 |
| --- | --- | --- |
| `DAGU_HOME` | `/var/lib/dagu` | ワークフロー、履歴、ログ。ボリュームはここにマウントします |
| `DAGU_HOST`、`DAGU_PORT` | `0.0.0.0`、`8080` | コンテナ内の UI のアドレス |
| `DAGU_TZ` | `Etc/UTC` | スケジュールとタイムスタンプのタイムゾーン |
| `PUID`、`PGID` | `1000`、`1000` | `DAGU_HOME` のファイルを所有するユーザーとグループ |

## 確認 {#verify}

```bash
docker exec dagu dagu version
```

```text
2.28.1
```

その他の CLI コマンドは、作成されるファイルの所有者が正しくなるよう、イメージの `dagu` ユーザーで実行します (例: `docker exec -u dagu dagu dagu start hello`)。手元のマシンからサーバーを操作するには、[リモートコンテキスト](/getting-started/cli#remote-contexts) (英語) として登録します。

## Dagu を Docker で実行するときにコンテナステップを実行する {#run-container-steps-when-dagu-runs-in-docker}

`container:`、`action: docker.run`、コンテナ化された `harness.run` を使うステップには、Docker デーモンが必要です。ホストのソケットをマウントすると、Dagu はホストのエンジンを通じて兄弟コンテナを作成します。

::: code-group

```bash [docker run]
docker run -d --name dagu \
  -p 8080:8080 \
  -e DAGU_TZ=Asia/Tokyo \
  -v dagu-data:/var/lib/dagu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --user 0:0 \
  --entrypoint /usr/local/bin/tini \
  ghcr.io/dagucloud/dagu:latest \
  -g -- dagu start-all
```

```yaml [compose.yaml]
services:
  dagu:
    image: ghcr.io/dagucloud/dagu:latest
    ports:
      - "8080:8080"
    environment:
      - DAGU_TZ=Asia/Tokyo
    volumes:
      - dagu-data:/var/lib/dagu
      - /var/run/docker.sock:/var/run/docker.sock
    entrypoint: ["/usr/local/bin/tini", "-g", "--"]
    command: ["dagu", "start-all"]
    user: "0:0"
volumes:
  dagu-data: {}
```

:::

どちらの例もイメージの `/entrypoint.sh` を経由せず、Dagu を root で実行します。そのため、ソケットの所有グループにかかわらずソケットを使えます。`tini` は PID 1 のまま、シグナルの転送とプロセスの回収を行います。名前付きボリュームを使うと、ホストのディレクトリに root 所有のファイルが作られません。既存のインストールをこの構成に変える場合は、既存のデータのマウントをそのまま使ってください。

リモートのデーモンを使う場合は、ソケットをマウントせず、コンテナに `DOCKER_HOST` (と必要な Docker の TLS 変数) を設定します。分散構成では、コンテナステップを実行する各ワーカーにデーモンへのアクセスを用意します。詳細は [Docker と Podman](/writing-workflows/container-runtime) (英語) を参照してください。

::: warning セキュリティ
`/var/run/docker.sock` をマウントすると、ワークフローはホストの Docker デーモンを操作できます。ホストのファイルのマウントや特権コンテナの起動も含みます。認証を有効にしたサーバーで、信頼できるワークフローにだけ使ってください。
:::

## イメージタグ {#image-tags}

| タグ | 内容 |
| --- | --- |
| `latest`、`<version>` | Ubuntu ベースのイメージ。最新版、または `2.28.1` などの特定のリリース |
| `alpine`、`<version>-alpine` | Alpine ベースのイメージ |
| `dev`、`<version>-dev` | コンパイラ、SDK、一般的な CLI ツール、[ブラウザステップ](/step-types/browser)用の Chromium を追加したイメージ |

すべてのタグと実行オプションは [Docker イメージ](/server-admin/deployment/docker-images) (英語) を参照してください。

## 次のステップ {#next-step}

[クイックスタート](/ja/getting-started/quickstart)で最初のワークフローを実行します。本番用の Compose ファイルは [Docker Compose](/server-admin/deployment/docker-compose) (英語) を参照してください。
