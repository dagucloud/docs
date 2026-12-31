---
description: Linux で Dagu を systemd サービスとして動かす手順です。ホストの起動時に始まり、異常終了すると再起動し、サービスを再起動しても実行が続くように設定します。
---

# Linux の systemd サービス {#linux-systemd-service}

`dagu start-all` を systemd のユニットとして動かします。ホストの起動時に始まり、異常終了すると再起動します。[スクリプトインストーラ](/ja/getting-started/installation/linux#choose-the-service-scope)に `--service yes --service-scope system` を指定すると、このユニットを自動で作成できます。[apt と dnf のパッケージ](/ja/getting-started/installation/linux#apt-and-dnf)にもユニットが入っています。このページでは、ユニットを自分で管理する場合に、手で書く手順を説明します。

## 前提条件 {#prerequisites}

- systemd と `sudo` が使える Linux ホスト。

## インストール {#install-dagu}

1. バイナリを `/usr/local/bin` にインストールします。インストーラにはサービスを作成させません。

   ```bash
   curl -fsSL https://raw.githubusercontent.com/dagucloud/dagu/main/scripts/installer.sh | \
     bash -s -- --install-dir /usr/local/bin --service no --no-prompt
   ```

2. データディレクトリをホームとするシステムユーザーを作成します。

   ```bash
   sudo useradd --system --home-dir /var/lib/dagu --create-home --shell /usr/sbin/nologin dagu
   ```

3. `/etc/systemd/system/dagu.service` を作成します。

   ```ini
   [Unit]
   Description=Dagu Workflow Engine
   After=network-online.target
   Wants=network-online.target

   [Service]
   Type=simple
   User=dagu
   Group=dagu
   WorkingDirectory=/var/lib/dagu
   ExecStart=/usr/local/bin/dagu start-all
   Restart=always
   RestartSec=10
   # Dagu のプロセスだけを停止し、再起動しても進行中の実行を続ける
   KillMode=process

   Environment="DAGU_HOME=/var/lib/dagu"
   Environment="DAGU_HOST=0.0.0.0"
   Environment="DAGU_PORT=8080"
   Environment="PATH=/usr/local/bin:/usr/bin:/bin"

   [Install]
   WantedBy=multi-user.target
   ```

4. サービスを開始し、ホストの起動時に自動で始まるように設定します。

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now dagu
   ```

5. `http://<server>:8080` を開き、最初の管理者アカウントを作成します。作成するまでは、このポートに接続できる人なら誰でもアカウントを作成できます。

## 確認 {#verify}

```bash
systemctl status dagu
curl -fsS http://127.0.0.1:8080/api/v1/health
```

`systemctl status` に `active (running)` と表示され、ヘルスチェックが `{"status":"healthy",...}` を返せば成功です。

## ユニットの設定の意味 {#what-the-unit-settings-do}

- **`KillMode=process`** を設定すると、ユニットを停止しても、止まるのは Dagu のプロセスだけです。設定しないと、ユニットの停止や再起動で、進行中の実行もすべて終了します。
- **`PATH`** は、ワークフローのステップがコマンドを探す場所です。systemd はシェルのプロファイルを読み込みません。そのため、ステップが呼び出すツールのディレクトリを追加するか、ツールを絶対パスで呼び出します。
- **`DAGU_HOST=0.0.0.0`** はすべてのインターフェースで待ち受けます。TLS を終端するリバースプロキシの背後では `127.0.0.1` にします。[TLS/HTTPS](/server-admin/authentication/tls) (英語) を参照してください。

### 既存のユニットに KillMode を追加する {#change-an-existing-unit}

ユニットに `KillMode=process` がない場合は、ユニットファイルを編集せずに追加できます。

1. 上書きの設定を開きます。ユーザーサービスの場合は `systemctl --user edit dagu` を使います。

   ```bash
   sudo systemctl edit dagu
   ```

2. 次の内容を追加して保存します。

   ```ini
   [Service]
   KillMode=process
   ```

次の再起動から、実行が続くようになります。

## サービスの管理 {#manage-the-service}

```bash
sudo systemctl restart dagu     # 設定の変更を反映する
sudo journalctl -u dagu -f      # ログを表示し続ける
sudo systemctl disable --now dagu
```

`DAGU_HOME` を設定しているのはユニットだけです。そのため、シェルで実行する `dagu` コマンドは、別のデータディレクトリを読みます。CLI コマンドは、`dagu` ユーザーで、ユニットと同じ `DAGU_HOME` を指定して実行します。

```bash
sudo -u dagu env DAGU_HOME=/var/lib/dagu dagu worker invite --address <server-address>:50055
```

アップグレードするには、`/usr/local/bin/dagu` を置き換えてユニットを再起動します。[アップグレード](/ja/server-admin/upgrades)を参照してください。2 台目のホストでスタンバイのスケジューラーを動かす場合は、[高可用性](/ja/server-admin/deployment/high-availability#set-up-with-systemd)を参照してください。
