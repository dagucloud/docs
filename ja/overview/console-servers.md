---
description: Dagu Console に接続したサーバーの名前の設定、コンテナの再起動後の識別情報の維持、チェックイン、切断とスロットの解放を説明します。
---

# サーバーの管理 {#manage-servers}

[Dagu Console](https://console.dagu.sh) の **サーバー** (**Servers**) ページには、接続したすべてのサーバーが状態、Dagu のバージョン、最後の報告とともに表示されます。

接続したサーバーは、それぞれワークスペースの 1 スロットを使います。スロットの数は、プランが対象にする台数分です。トライアル中や無料の監視では 3 つです。サーバーを追加するには、[サーバーの接続](/ja/overview/console-connect)を参照してください。

::: info 画面の表示言語
Dagu Console は、ブラウザの言語設定に合わせて日本語で表示されます。このページでは、Dagu Console のラベルを日本語表示で、Dagu の UI のラベルを既定の英語表示で記載します。UI を日本語表示にした場合、**Plan & features** は **プランと機能** と表示されます。
:::

## サーバーの名前 {#name-servers}

Dagu Console には、各サーバーが報告する名前が表示されます。報告される名前は `license.server_name`、設定がなければホスト名です。Docker や Kubernetes ではホスト名がランダムなコンテナ ID になることが多いため、名前を設定してください。

```yaml
license:
  server_name: prod-eu-1
```

または `DAGU_LICENSE_SERVER_NAME=prod-eu-1` を設定します。サーバーはチェックインのたびにこの名前を送るため、変更は 1 時間以内に Dagu Console に反映されます。

手動で名前を変えるには、Dagu Console のサーバーの **設定** (**Settings**) タブにある **サーバー名** (**Server name**)、または Dagu の **Plan & features** で **Server** の横にある **Rename** を使います。どちらも同じ名前を設定し、Dagu Console と Dagu では報告された名前の代わりにその名前が表示されます。名前を消すと、報告された名前の表示に戻ります。

## サーバーの識別情報の維持 {#keep-the-server-s-identity}

Dagu は、サーバーの ID とライセンスをデータディレクトリ (`paths.data_dir`) の `license` フォルダに保存します。コンテナでは、このディレクトリを永続化してください。永続化しないと、再起動のたびに新しいサーバーとして登録されて別のスロットを使い、やがてワークスペースのスロットが足りなくなります。

## チェックインと切断 {#check-ins-and-disconnecting}

接続したサーバーは、1 時間ごとに Dagu Console にチェックインします。**Plan & features** の **Check now** ですぐにチェックインできます。Dagu Console から **Plan & features** に戻ったときにもチェックインします。

| 切断する場所 | 操作 | 結果 |
| --- | --- | --- |
| サーバー | **Plan & features** の **Disconnect**、または `dagu license deactivate` | スロットがすぐに解放されます |
| Dagu Console | サーバーの **設定** タブの **サーバーの接続を解除** (**Disconnect server**)、または報告が止まったサーバーに対する **サーバー** ページの **接続を解除** (**Disconnect**) | サーバーは次回のチェックイン時にライセンスの使用を停止します |

- ライセンスを `DAGU_LICENSE` または `DAGU_LICENSE_KEY` で指定したサーバーは、自分では切断できません。変数を削除して Dagu を再起動してください。
- サーバーキーが残っているサーバーは、再起動すると再び接続します。これを防ぐには、キーを再発行します。
- スロットが自動で解放されることはありません。撤去したサーバーは、切断するまでスロットを使い続けます。

## 関連ページ {#related-pages}

- [サーバーの接続](/ja/overview/console-connect)
- [Monitoring](/overview/console-monitoring) (英語): 接続したサーバーが報告する内容
- [プランとライセンス](/ja/overview/self-host-license): プランごとのサーバーの台数
