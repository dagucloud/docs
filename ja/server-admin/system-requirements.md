---
description: 対応する OS とアーキテクチャ、Dagu が待ち受けるネットワークポート、ストレージの要件、メモリ、CPU、ディスクの見積もりの目安です。
---

# システム要件 {#system-requirements}

Dagu は 1 つのバイナリです。データベース、メッセージブローカー、言語ランタイムは必要ありません。状態は `DAGU_HOME` の下のファイルに保存します。

## プラットフォーム {#platforms}

リリースのバイナリは、同じソースから次のプラットフォーム向けにビルドされます。main ブランチにマージされるすべての変更について、Linux と Windows の amd64 で全テストを実行しています。

| オペレーティングシステム | ビルド | マージごとのテスト |
| --- | --- | --- |
| Linux | amd64, 386, arm64, armv6, armv7, ppc64le, s390x | amd64 |
| Windows | amd64, 386, arm64 | amd64 |
| macOS | amd64, arm64 | なし |

| 実行方法 | 対応バージョン |
| --- | --- |
| コンテナイメージ | `linux/amd64`、`linux/arm64`、`linux/arm/v7`。[Docker Images](/server-admin/deployment/docker-images) (英語) を参照してください。 |
| Kubernetes (Helm チャート) | Kubernetes 1.19 以降 |

ステップタイプによっては、別のソフトウェアが必要です。たとえば Docker ステップには Docker デーモン、Python スクリプトを実行するステップには Python が必要です。

## ネットワークポート {#network-ports}

```mermaid
flowchart LR
    B[ブラウザと<br/>API クライアント] -- 8080 --> S[dagu server<br/>または start-all]
    P[ヘルスチェック] -- 8090 --> H[dagu scheduler]
    W[分散ワーカー] -- 50055 --> C[コーディネーター]
```

すべてのポートは変更でき、すべて Dagu ホストへのインバウンドです。

| ポート | 用途 | 必要な場合 |
| --- | --- | --- |
| 8080 | Web UI と REST API | `dagu server` と `dagu start-all` では常に必要 |
| 8090 | スケジューラのヘルスエンドポイント | 単独の `dagu scheduler` を監視する場合 |
| 50055 | コーディネーター | [分散ワーカー](/server-admin/distributed/)を使う場合 |

ワークフローのスケジュールと実行に、アウトバウンド接続は必要ありません。Dagu Console との接続など、機能ごとのアウトバウンド接続は[ファイアウォールの表](/ja/overview/security#firewall)を参照してください。

## ストレージ {#storage}

ローカルファイルシステムを使用します。[スタンバイのスケジューラ](/ja/server-admin/deployment/high-availability#requirements)には、NFS などの共有ファイルシステムが必要です。

Dagu は小さなファイルを多数保存します。実行ごとに複数のステータスファイルとログファイルを書き込むため、容量だけでなく inode の使用量も見積もってください。ネットワークストレージではすべてのファイル操作が遅くなるため、`hist_retention_days` で実行履歴の保持期間を短くします。

## サイジング {#sizing}

以下は 1 台のマシン (14 コア、メモリ 48 GB の Apple シリコン搭載 Mac) で、2.26.0 より後の Dagu のビルドを使って測定した値です。出発点として使い、サイズを確定する前に実際のワークロードで測定してください。

| 測定項目 | 結果 |
| --- | --- |
| アイドル時の `dagu start-all` | メモリ約 90〜110 MB (RSS) |
| 25 件の実行がアクティブな間の `dagu start-all` | 91 MB |
| 実行中の DAG 実行 1 件 (独立したプロセス) | 約 78 MB (RSS) |
| 実行 1 件あたりのディスク (ステップ 2 つ、各 1 行の出力) | 約 42 KB、7 ファイル |

RSS にはプロセス間で共有するメモリが含まれるため、実行ごとの値を合計すると実際より大きくなります。

これらの値から次のように見積もります。

- **メモリ:** 150 MB + ピーク時の同時 DAG 実行数 × 80 MB + ステップが使うメモリ。
- **CPU:** Dagu 自体がボトルネックになることはまれです。ステップに合わせて見積もります。
- **ディスク:** `hist_retention_days` の期間分のステップ出力 + アーティファクト + 保持する実行 1 件につき約 7 ファイル。

同時実行数を制限するには[キュー](/server-admin/queues)を使います。履歴が増え続けないようにするには [Log Cleanup](/server-admin/operations#log-cleanup) (英語) を参照してください。
