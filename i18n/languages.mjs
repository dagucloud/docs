// The languages of the site besides English. Each one has a directory here
// with its rules, its terms, and its saved translations.
const japanese = "[\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Han}ー]";

// The labels of the menu are saved like the texts of a page with this name.
export const MENU = "_menu";

export const languages = {
  ja: {
    name: "Japanese",
    label: "日本語",
    description:
      "YAML で書くローカルファーストのワークフローエンジン。スケジュール、リトライ、ヒューマンタスク、ログ、UI を 1 つのバイナリで提供します。データベースもフレームワークも必要ありません。",
    script: new RegExp(japanese, "u"),
    // The length of a translation, compared with the English.
    length: [0.2, 1.3],
    avoid: [
      [/あなた/, 'Leave out "あなた".'],
      [/[（）]/, "Use half-width parentheses."],
      [/[０-９Ａ-Ｚａ-ｚ]/, "Use half-width letters and digits."],
      [/(です|ます|ません|ください)[：:]$/, "End with 。 instead of a colon."],
    ],
    // Japanese and Latin text are separated by a space.
    tidy: (text) =>
      text
        .replace(new RegExp(`(${japanese})([A-Za-z0-9\`])`, "gu"), "$1 $2")
        .replace(new RegExp(`([A-Za-z0-9\`%])(${japanese})`, "gu"), "$1 $2"),
    theme: {
      outline: { level: [2, 3], label: "このページの内容" },
      docFooter: { prev: "前のページ", next: "次のページ" },
      lastUpdated: {
        text: "最終更新",
        formatOptions: { dateStyle: "medium", timeStyle: "short" },
      },
      returnToTopLabel: "ページの先頭へ",
      sidebarMenuLabel: "メニュー",
      darkModeSwitchLabel: "表示モード",
      langMenuLabel: "言語を変更",
    },
    editText: "GitHub でこのページを編集",
    search: {
      button: { buttonText: "検索", buttonAriaLabel: "検索" },
      modal: {
        displayDetails: "詳細を表示",
        resetButtonTitle: "検索をリセット",
        backButtonTitle: "検索を閉じる",
        noResultsText: "見つかりませんでした:",
        footer: { selectText: "選択", navigateText: "移動", closeText: "閉じる" },
      },
    },
    // Pages that exist only in this language, from its pages directory.
    ownTab: {
      text: "導入資料",
      link: "/ja/enterprise/",
      items: [
        { text: "導入資料の一覧", link: "/ja/enterprise/" },
        { text: "目的別の入口", link: "/ja/enterprise/guide" },
        { text: "非機能要求グレード対応表", link: "/ja/enterprise/non-functional-requirements" },
        { text: "構成例", link: "/ja/enterprise/architectures" },
        { text: "パラメータシート", link: "/ja/enterprise/parameter-sheet" },
        { text: "運用手順書テンプレート", link: "/ja/enterprise/runbook-template" },
        { text: "セキュリティチェックシート回答例", link: "/ja/enterprise/security-checksheet" },
        { text: "PoC 手順", link: "/ja/enterprise/poc" },
      ],
    },
  },
};
