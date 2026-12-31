---
description: Dagu のプレリリースを、インストーラ、apt、dnf、npm、Docker でインストールし、後で安定版に移る方法です。
---

# プレリリースを試す {#try-a-pre-release}

安定版より先に新機能を使います。先に[データをバックアップ](/ja/server-admin/backup-restore)してください。

## プレリリースをインストールする {#install-a-pre-release}

::: code-group

```bash [インストーラ / アーカイブ]
dagu upgrade --pre-release
```

```bash [apt]
echo "deb [signed-by=/etc/apt/keyrings/dagu.asc] https://pkg.dagu.sh/apt preview main" | \
  sudo tee -a /etc/apt/sources.list.d/dagu.list
sudo apt update
sudo apt install --only-upgrade dagu
```

```bash [dnf]
sudo dnf upgrade --enablerepo=dagu-preview dagu
```

```bash [npm]
npm install -g --ignore-scripts=false @dagucloud/dagu@beta
```

:::

Docker では、バージョンをイメージのタグに指定します。`latest` などのタグは、常に安定版を指します。

## 安定版に移る {#move-to-the-stable-release}

いつもどおりアップグレードを続けます。安定版が出るまでは新しいプレリリースが、出た後は安定版がインストールされます。npm では `@dagucloud/dagu@latest` をインストールします。
