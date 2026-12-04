---
description: 修正が提供される Dagu のバージョン、プランごとの問い合わせ先、不具合報告に含める情報、脆弱性の非公開での報告方法です。
---

# サポートポリシー {#support-policy}

セキュリティ修正を含むすべての修正は、最新の安定版リリース系列と `main` ブランチに入ります。修正を受け取るには、最新の安定版リリースにアップグレードしてください。

## サポート対象のバージョン {#supported-versions}

| バージョン | 修正の提供 |
| --- | --- |
| 最新の安定版リリース系列 | あり |
| `main` | あり |
| それより古いリリース | なし |

古いリリースで問題を報告した場合、先に最新の安定版リリースで再現するか確認をお願いすることがあります。移行の手順は[アップグレード](/ja/server-admin/upgrades)にあります。

長期サポート (LTS) リリースが必要な場合は、[リクエストしてください](https://github.com/dagucloud/dagu/issues)。

## 問い合わせ先 {#where-to-get-help}

| プラン | 窓口 | 対応 |
| --- | --- | --- |
| Community、Team、Pro | [GitHub Issues](https://github.com/dagucloud/dagu/issues) と [Discord](https://discord.gg/gpahPUjGRk) | メンテナーとコミュニティが回答 |
| Enterprise | 契約に定めた窓口 | [SLA ページ](https://dagu.sh/sla)に記載の初回応答目標 |

Team と Pro のライセンスは、対象のサーバーで製品の機能を有効にするものです。初回応答目標のあるサポートが必要な場合は、Enterprise 契約について [Dagu チームにお問い合わせ](https://dagu.sh/contact)ください。

## 不具合の報告 {#report-a-problem}

次の情報があると、報告への対応が早くなります。

- `dagu version` の出力と、インストール方法 (スクリプトインストーラー、Windows インストーラー、Homebrew、Docker、Helm など)
- オペレーティングシステムと、`DAGU_HOME` を置いたストレージの種類 (ローカルディスク、NFS など)
- 問題を再現できる最小限まで減らしたワークフローの YAML
- サーバーログと実行ログの関連する行 (シークレットは除去)

よくある問題と、これらの情報を集めるコマンドは[トラブルシューティング](/ja/server-admin/troubleshooting)にあります。

## セキュリティの報告 {#security-reports}

脆弱性が疑われる場合は、公開の Issue を作成しないでください。`company@descarty.com` に、件名を `Security report: Dagu` などとして非公開で報告してください。リポジトリで GitHub の非公開の脆弱性報告が使える場合は、それも利用できます。

- 新しい報告には 5 営業日以内に受領を連絡し、対応中は少なくとも 7 日ごとに状況を連絡することを目標としています。
- 修正した脆弱性は [GitHub のセキュリティアドバイザリ](https://github.com/dagucloud/dagu/security/advisories)として公開します。各アドバイザリには、最初に修正されたバージョンを記載します。

報告に含める内容は[セキュリティポリシー](https://github.com/dagucloud/dagu/blob/main/SECURITY.md)にあります。
