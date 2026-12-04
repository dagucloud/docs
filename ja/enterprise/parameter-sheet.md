---
title: パラメータシート
description: Dagu の主要な設定項目と既定値をまとめた Excel 形式のパラメータシートです。設計書の下書きとして使えます。
---

# パラメータシート

Dagu の主要な設定項目と既定値をまとめた Excel ファイルです。設計書の下書きとして使えます。

[パラメータシートをダウンロード (xlsx)](/ja/enterprise/dagu-parameter-sheet.xlsx){target="_blank"}

## シートの構成

| シート | 内容 |
| --- | --- |
| 使い方 | 記入の方法と注意事項 |
| パラメータ | 設定キー、環境変数、適用先、既定値、説明、二重化構成での推奨値。「設定値」の列に記入します。 |
| ホスト一覧 | ホスト名、役割、OS、データディレクトリ、マウントオプションなど |

## 記入の方法

1. 「パラメータ」シートの「設定値」の列に、環境での値を記入します。既定のままの項目は空欄で構いません。
2. 「ホスト一覧」シートに、Dagu を動かすホストを記入します。
3. 記入した値を、「適用先」の列に従って `config.yaml`、`base.yaml`、または環境変数に設定します。
4. 設定後、`dagu config --values` で各項目の値と設定元 (`default`、`file`、`env:<NAME>`) を確認します。

設定するときの注意:

- 環境変数名は項目ごとに決まっており、設定キーと一致しないものがあります (例: `auth.builtin.token.ttl` は `DAGU_AUTH_TOKEN_TTL`)。シートの「環境変数」の列の名前を使います。
- `config.yaml` の中の `${VAR}` は展開されません。パスワードなどの認証情報は、`_file` で終わるキーでファイルから読み込みます。[Secrets From Files](/server-admin/configuration#secrets-from-files) (英語) を参照してください。

すべての設定項目は [Configuration Reference](/server-admin/reference) (英語) にあります。
