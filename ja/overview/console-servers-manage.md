---
description: Dagu Console に接続したサーバーの名前の設定、コンテナの再起動後の識別情報の維持、チェックイン、切断とサーバー枠の解放を説明します。
---

# サーバーの管理 {#manage-servers}

[Dagu Console](https://console.dagu.sh) の **サーバー** (**Servers**) ページに表示される名前を設定する方法、再起動しても同じサーバーとして扱われるようにする方法、使わなくなったサーバーを切断する方法を説明します。

::: info 画面の表示言語
Dagu Console は、ブラウザの言語設定に合わせて日本語で表示されます。このページでは、Dagu Console のラベルを日本語表示で、Dagu の UI のラベルを既定の英語表示で記載します。UI を日本語表示にした場合、**Administration** › **Plan & features** は **管理** › **プランと機能** と表示されます。
:::

## サーバーの名前 {#name-servers}

Dagu Console には、各サーバーが報告する名前が表示されます。`license.server_name` を設定していればその名前、設定していなければホスト名です。Docker や Kubernetes ではホスト名がランダムなコンテナ ID になることが多いため、名前を設定してください。

```yaml
license:
  server_name: prod-eu-1
```

または `DAGU_LICENSE_SERVER_NAME=prod-eu-1` を設定します。サーバーはチェックインのたびにこの名前を送るため、変更は 1 時間以内に Dagu Console に反映されます。

画面で名前を変えるには、次のどちらかを使います。

- **Dagu Console:** サーバーの **設定** (**Settings**) タブの **サーバー名** (**Server name**)
- **Dagu:** **Administration** › **Plan & features** の **Server** の横にある **Rename**

どちらで設定しても結果は同じです。Dagu Console と Dagu には、報告された名前の代わりにこの名前が表示されます。名前を消すと、報告された名前の表示に戻ります。

## サーバーの識別情報の維持 {#keep-the-server-s-identity}

Dagu は、サーバーの ID とライセンスをデータディレクトリ (`paths.data_dir`) の `license` フォルダに保存します。コンテナでは、このディレクトリを永続化してください。永続化しないと、再起動のたびに新しいサーバーとして登録され、別のサーバー枠を使います。やがて、ワークスペースのサーバー枠が足りなくなります。

## チェックインと切断 {#check-ins-and-disconnecting}

接続したサーバーは、1 時間ごとに Dagu Console にチェックインします。**Plan & features** の **Check now** ですぐにチェックインできます。Dagu Console から **Plan & features** に戻ったときにもチェックインします。

| 切断する場所 | 操作 | 結果 |
| --- | --- | --- |
| サーバー | **Plan & features** の **Disconnect**、または `dagu license deactivate` | サーバー枠がすぐに解放されます |
| Dagu Console | サーバーの **設定** タブの **サーバーの接続を解除** (**Disconnect server**)、または報告が止まったサーバーに対する **サーバー** ページの **接続を解除** (**Disconnect**) | サーバーは次回のチェックイン時にライセンスの使用を停止します |

- ライセンスを `DAGU_LICENSE` または `DAGU_LICENSE_KEY` で指定したサーバーは、自分では切断できません。変数を削除して Dagu を再起動してください。
- サーバーキーが残っているサーバーは、再起動すると再び接続します。これを防ぐには、[サーバーキーを置き換えます](/ja/overview/console-connect#with-a-server-key)。
- サーバー枠が自動で解放されることはありません。撤去したサーバーは、切断するまで枠を使い続けます。

## 関連ページ {#related-pages}

- [サーバーの概要](/ja/overview/console-servers): 接続の仕組みとサーバー枠
- [サーバーの接続](/ja/overview/console-connect)
- [Monitoring](/overview/console-monitoring) (英語): 接続したサーバーが報告する内容
- [プランとライセンス](/ja/overview/self-host-license): プランごとのサーバーの台数
