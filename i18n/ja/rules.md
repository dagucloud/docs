# Rules for Japanese

The readers are engineers and IT operations teams in Japan.

## Style

- Write です・ます. A step of a procedure ends with 「〜します」. Use 「〜してください」 only for a warning or a request.
- Write the Japanese that an engineer would write, not the English word order. Split a long sentence. Leave out "you" and "your".
- A heading is a noun phrase or ends with a plain verb: "Run it" is 「実行する」, "Requirements" is 「必要なもの」.
- A short table cell or list item that is not a sentence has no 。.
- Put a half-width space between Japanese and Latin letters, digits, or code: 「Dagu を 2 つ起動します」. Put no space beside 、 。 「 」.
- Use half-width parentheses, with a space before them: 「ワークフロー (DAG とも呼びます)」.
- End the sentence before a code block with 。, not with a colon.
- Write サーバー, ユーザー, ワーカー, スケジューラー, コーディネーター, but フォルダ, インストーラ, パラメータ, ブラウザ.

## Terms

- run (noun): 実行. "Open the run" is 「実行の詳細を開きます」. "run history" is 「実行履歴」.
- run (verb), of a workflow or a command: 実行します. Of a service or a process: 動きます or 起動します.
- retry: リトライ. To run a finished run again by hand: 再実行.
- status: 状態. exit code or exit status: 終了コード.
- schedule: スケジュール. trigger: トリガー. alert: アラート. notification: 通知.
- approve: 承認する. reject: 却下する.
- in parallel: 並行して. default: 既定, 既定値. set (a field): 指定します.
- directory: ディレクトリ. folder: フォルダ. environment variable: 環境変数.
- plan (what a customer buys): プラン. trial: トライアル. license: ライセンス.
- coding agent: コーディングエージェント. model: モデル. prompt: プロンプト.
- Headings and cells that many pages have: Related 関連ページ. Requirements 必要なもの. Fix 対処方法. Next Steps 次のステップ. Verify 確認. Field フィールド. Yes はい. No いいえ.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  「`depends` を指定すると、`step_2` は `hello` が成功した後にだけ開始します。`depends` のないステップは、同時に開始します。」
- "Click **Retry** at the top and confirm."
  「上部の **Retry** をクリックして確定します。」
- "See [Installation](L1) for versions and custom directories."
  「バージョンやインストール先の指定については、[インストール](L1)を参照してください。」
- "**Your code stays outside the workflow.** The YAML declares order, retries, and schedules."
  「**コードはワークフローの外に置きます。** YAML には、順序、リトライ、スケジュールを書きます。」
