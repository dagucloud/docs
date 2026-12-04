---
description: Linux で Dagu を systemd サービスとして動かし、起動時に開始し、障害時に再起動し、再起動をまたいで実行を継続させる手順です。
---

# Linux の systemd サービス {#linux-systemd-service}

`dagu start-all` を systemd のユニットとして動かし、起動時に開始して障害時に再起動させます。[スクリプトインストーラー](/ja/getting-started/installation/linux#choose-the-service-scope)の `--service yes --service-scope system` でもこのユニットを作成できます。このページは、ユニットを自分で管理する場合に手で書く手順です。

## 前提条件 {#prerequisites}

- systemd と `sudo` が使える Linux ホスト。

## インストール {#install-dagu}

1. インストーラー自身のサービスを作らずに、バイナリを `/usr/local/bin` にインストールします。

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
   # Stop only Dagu, so runs in progress keep going across restarts
   KillMode=process

   Environment="DAGU_HOME=/var/lib/dagu"
   Environment="DAGU_HOST=0.0.0.0"
   Environment="DAGU_PORT=8080"
   Environment="PATH=/usr/local/bin:/usr/bin:/bin"

   [Install]
   WantedBy=multi-user.target
   ```

4. 起動し、ブート時に自動で開始するよう設定します。

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now dagu
   ```

5. `http://<server>:8080` を開き、最初の管理者アカウントを作成します。作成するまでは、ポートに到達できる誰もがアカウントを作成できます。

## 確認 {#verify}

```bash
systemctl status dagu
curl -fsS http://127.0.0.1:8080/api/v1/health
```

`systemctl status` に `active (running)` と表示され、ヘルスチェックが `{"status":"healthy",...}` を返せば成功です。

## ユニットの設定の意味 {#what-the-unit-settings-do}

- **`KillMode=process`** は Dagu のプロセスだけを停止します。これがないと、ユニットの停止や再起動で進行中の実行もすべて終了します。[再起動しても実行を続ける](/ja/server-admin/upgrades#keep-runs-across-restarts)を参照してください。
- **`PATH`** は、ワークフローのステップから見える検索パスです。systemd はシェルのプロファイルを読み込まないため、ステップが呼び出すツールのディレクトリを追加するか、絶対パスで呼び出します。
- **`DAGU_HOST=0.0.0.0`** はすべてのインターフェースで待ち受けます。TLS を終端するリバースプロキシの背後では `127.0.0.1` にします。[TLS/HTTPS](/server-admin/authentication/tls) (英語) を参照してください。

## サービスの管理 {#manage-the-service}

```bash
sudo systemctl restart dagu     # Apply configuration changes
sudo journalctl -u dagu -f      # Follow logs
sudo systemctl disable --now dagu
```

アップグレードするには、`/usr/local/bin/dagu` を置き換えてユニットを再起動します。[アップグレード](/ja/server-admin/upgrades)を参照してください。2 台目のホストでスタンバイのスケジューラを動かす場合は、[高可用性](/ja/server-admin/deployment/high-availability#set-up-with-systemd)を参照してください。
