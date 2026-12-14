---
description: Dagu を社内で運用する場合、顧客に納品する場合、Go パッケージを製品に組み込む場合に、GPL が求めることをまとめます。一般的な情報であり、法的助言ではありません。
---

# ライセンスに関する FAQ {#licensing-faq}

Dagu のソースコードのライセンスは `GPL-3.0-or-later` です。ただし、API 仕様、JSON Schema、サンプルは [MIT License](#api-specification-schemas-and-examples) です。有料ライセンスは[利用規約](https://dagu.sh/ja/terms)に基づいて製品の機能を有効にするものであり、GPL に基づく誰の義務も変えません。

このページは、Dagu を自社で運用するチームや顧客に納品するチーム向けの一般的な情報です。法的助言ではありません。個別の状況については、ご自身の法律顧問にご相談ください。

## 概要 {#at-a-glance}

| 利用の形態 | ライセンスが求めること |
| --- | --- |
| 組織内で Dagu を運用する (改変の有無を問わない) | 公開するものはありません |
| 委託先に Dagu の運用を任せる | [GPLv3 第 2 条](#can-a-contractor-operate-dagu-for-us)の条件のもとで、公開するものはありません |
| 改変していない Dagu を顧客に納品する | GPL の写しと対応するソースを添付します |
| 改変した Dagu を顧客に納品する | 同じく GPL のもとで提供し、改変した旨を告知します |
| Dagu の Go パッケージをインポートした製品を配布する | 製品全体を GPL で提供し、対応するソースを添付します |
| API 仕様からクライアントを生成する、スキーマやサンプルを複製する | 複製物に MIT の[著作権表示と許諾表示](#can-we-use-the-api-specification-schemas-and-examples-in-proprietary-code)を残します |

## 組織内での運用 {#running-dagu-in-your-organization}

### 社内で実行するだけでも、何かを公開する必要がありますか? {#do-we-have-to-publish-anything-if-we-only-run-dagu-internally}

いいえ。GPL のソースコードに関する義務は、複製物を他者に伝達 (convey) する場合に適用されます。改変版を含め、Dagu を自身で実行することは伝達に当たりません (GPLv3 第 2 条)。

### 自社のワークフローやスクリプトは GPL の対象になりますか? {#do-our-workflows-and-scripts-become-gpl}

ワークフローの YAML、スクリプト、Dagu が起動するプログラムは、別々のプロセスとして動作する別個のプログラムです。Dagu に実行させるだけで、それらが GPL の対象になることはありません。

### 委託先に Dagu の運用を任せられますか? {#can-a-contractor-operate-dagu-for-us}

はい。GPLv3 第 2 条により、自社のためにソフトウェアを実行させる、または自社専用に改変させることだけを目的として、他者に複製物を伝達できます。委託先は、自社に代わり、自社の指示と管理のもとで作業し、その関係の外で複製物を作らないことを定めた条件に従う必要があります。

## 顧客への納品 {#delivering-dagu-to-a-customer}

### Dagu を含むシステムやサービスを販売できますか? {#can-we-sell-a-system-or-service-that-includes-dagu}

はい。GPL は、複製物とサービスに料金を請求することを認めています。

### 改変していない Dagu を納品する場合、何を引き渡しますか? {#what-must-we-hand-over-with-an-unmodified-dagu}

- GPL の写し。リリースに含まれる `LICENSE` ファイルです。
- 納品するバージョンに対応するソース。GPLv3 第 6 条に定められた方法のいずれかで提供します。

最も簡単な方法は、そのリリースタグのソースアーカイブを納品物に含めることです。代わりにサーバーを案内する場合は、第 6 条が求める期間中、そのソースを入手できる状態に保つ責任を負います。

### Dagu を改変した場合はどうなりますか? {#what-if-we-modified-dagu}

改変版は、納品先の顧客に対して GPL のもとでライセンスし、改変した旨とその時期を告知し、対応するソースとともに提供する必要があります (GPLv3 第 5 条、第 6 条)。それ以外の第三者に公開する必要はありません。

### 契約で顧客による Dagu の再配布を禁止できますか? {#can-our-contract-stop-the-customer-from-redistributing-dagu}

いいえ。GPL が与える権利に追加の制限を課すことはできません (GPLv3 第 10 条)。契約では、自社の別個のソフトウェアやサービスについて定めることができます。

### 自社のバッチジョブを Dagu と一緒に納品すると、GPL の対象になりますか? {#does-delivering-our-own-batch-jobs-alongside-dagu-put-them-under-the-gpl}

同じ媒体でまとめて納品される別個のプログラムは集合物であり、GPL はその他の部分には及びません (GPLv3 第 5 条)。自社のコードを Dagu と結合して 1 つのプログラムにする場合は、この限りではありません。

## 製品への組み込み {#embedding-dagu-in-a-product}

### 配布するプロプライエタリ製品に Dagu の Go パッケージをインポートできますか? {#can-we-import-dagu-s-go-package-into-a-proprietary-product-we-distribute}

いいえ。パッケージをインポートしたアプリケーションは Dagu との結合著作物であり、配布する場合は全体を GPL でライセンスする必要があります (GPLv3 第 5 条)。製品をプロプライエタリのまま配布するには、Dagu を別個のプログラムとして実行し、CLI または REST API で利用します。一緒に納品する場合、両者は[集合物](#does-delivering-our-own-batch-jobs-alongside-dagu-put-them-under-the-gpl)になります。[Embedding Licensing](/embedding/licensing) (英語) を参照してください。

## API 仕様、スキーマ、サンプル {#api-specification-schemas-and-examples}

### API 仕様、スキーマ、サンプルをプロプライエタリなコードで使えますか? {#can-we-use-the-api-specification-schemas-and-examples-in-proprietary-code}

はい。OpenAPI 仕様 (`api/v1/api.yaml`)、JSON Schema (`schemas/`)、サンプル (`examples/`) は MIT License です。仕様からクライアントを生成する、スキーマをツールに同梱する、サンプルを任意のライセンスのコードに複製することができます。その際は、複製物に著作権表示と許諾表示を残します。`examples/embedded/` のサンプルプログラムは Dagu の Go パッケージをインポートしているため、それをもとに作ったプログラムは[GPL の結合著作物](#can-we-import-dagu-s-go-package-into-a-proprietary-product-we-distribute)になります。MIT License のファイルの一覧は [LICENSING.md](https://github.com/dagucloud/dagu/blob/main/LICENSING.md) にあります。

## お問い合わせ {#questions}

有料ライセンスについては `company@descarty.com` までお問い合わせください。
