// The languages of the site besides English. Each one has a directory here
// with its rules, its terms, and its saved translations.
const KANA_KANJI = "[\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Han}ー]";
const HAN = "\\p{Script=Han}";

// The labels of the menu are saved like the texts of a page with this name.
export const MENU = "_menu";

const FULL_WIDTH = [/[０-９Ａ-Ｚａ-ｚ]/, "Use half-width letters and digits."];

export const languages = {
  ja: {
    live: true,
    name: "Japanese",
    label: "日本語",
    description:
      "YAML で書くローカルファーストのワークフローエンジン。スケジュール、リトライ、ヒューマンタスク、ログ、UI を 1 つのバイナリで提供します。データベースもフレームワークも必要ありません。",
    script: new RegExp(KANA_KANJI, "u"),
    length: [0.2, 1.3],
    avoid: [
      [/あなた/, 'Leave out "あなた".'],
      [/[（）]/, "Use half-width parentheses."],
      FULL_WIDTH,
      [/(です|ます|ません|ください)[：:]$/, "End with 。 instead of a colon."],
    ],
    tidy: spaced(KANA_KANJI),
    text: {
      onThisPage: "このページの内容",
      previous: "前のページ",
      next: "次のページ",
      updated: "最終更新",
      top: "ページの先頭へ",
      menu: "メニュー",
      appearance: "表示モード",
      language: "言語を変更",
      edit: "GitHub でこのページを編集",
      copy: ["Markdown でコピー", "コピーしました", "コピーできませんでした"],
      search: "検索",
      details: "詳細を表示",
      reset: "検索をリセット",
      none: "見つかりませんでした:",
      select: "選択",
      navigate: "移動",
      close: "閉じる",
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
  zh: {
    live: true,
    name: "Simplified Chinese",
    label: "简体中文",
    description:
      "用 YAML 编写的本地优先工作流引擎。一个开源二进制文件即可提供调度、重试、人工任务、日志和内置 UI，无需外部数据库，也无需框架。",
    script: new RegExp(HAN, "u"),
    length: [0.12, 1],
    avoid: [[/您/, "Write 你, or leave it out."], FULL_WIDTH],
    tidy: spaced(HAN),
    text: {
      onThisPage: "本页内容",
      previous: "上一页",
      next: "下一页",
      updated: "最后更新",
      top: "返回顶部",
      menu: "菜单",
      appearance: "外观",
      language: "切换语言",
      edit: "在 GitHub 上编辑此页",
      copy: ["复制为 Markdown", "已复制", "复制失败"],
      search: "搜索",
      details: "显示详细列表",
      reset: "清除搜索",
      none: "没有找到结果：",
      select: "选择",
      navigate: "切换",
      close: "关闭",
    },
  },
  ru: {
    live: true,
    name: "Russian",
    label: "Русский",
    description:
      "Локальный движок рабочих процессов на YAML. Один открытый бинарный файл с расписаниями, повторами, задачами для человека, логами и встроенным UI. Без внешней базы данных и фреймворка.",
    script: /\p{Script=Cyrillic}/u,
    length: [0.5, 1.9],
    text: {
      onThisPage: "На этой странице",
      previous: "Предыдущая страница",
      next: "Следующая страница",
      updated: "Обновлено",
      top: "Наверх",
      menu: "Меню",
      appearance: "Оформление",
      language: "Сменить язык",
      edit: "Редактировать страницу на GitHub",
      copy: ["Копировать как Markdown", "Скопировано", "Не удалось скопировать"],
      search: "Поиск",
      details: "Показать подробности",
      reset: "Сбросить поиск",
      none: "Ничего не найдено:",
      select: "выбрать",
      navigate: "перейти",
      close: "закрыть",
    },
  },
  fr: {
    live: true,
    name: "French",
    label: "Français",
    description:
      "Un moteur de workflows local d’abord, en YAML. Un seul binaire open source avec planifications, relances, tâches humaines, journaux et UI intégrée. Sans base de données externe ni framework.",
    length: [0.6, 2],
    text: {
      onThisPage: "Sur cette page",
      previous: "Page précédente",
      next: "Page suivante",
      updated: "Dernière mise à jour",
      top: "Retour en haut",
      menu: "Menu",
      appearance: "Apparence",
      language: "Changer de langue",
      edit: "Modifier cette page sur GitHub",
      copy: ["Copier en Markdown", "Copié", "Échec de la copie"],
      search: "Rechercher",
      details: "Afficher les détails",
      reset: "Effacer la recherche",
      none: "Aucun résultat pour",
      select: "sélectionner",
      navigate: "naviguer",
      close: "fermer",
    },
  },
  pt: {
    live: true,
    name: "Brazilian Portuguese",
    label: "Português",
    description:
      "Um motor de workflows local em YAML. Um único binário open source com agendamentos, novas tentativas, tarefas humanas, logs e UI integrada. Sem banco de dados externo nem framework.",
    length: [0.6, 1.9],
    text: {
      onThisPage: "Nesta página",
      previous: "Página anterior",
      next: "Próxima página",
      updated: "Última atualização",
      top: "Voltar ao topo",
      menu: "Menu",
      appearance: "Aparência",
      language: "Mudar idioma",
      edit: "Editar esta página no GitHub",
      copy: ["Copiar como Markdown", "Copiado", "Não foi possível copiar"],
      search: "Pesquisar",
      details: "Mostrar detalhes",
      reset: "Limpar pesquisa",
      none: "Nenhum resultado para",
      select: "selecionar",
      navigate: "navegar",
      close: "fechar",
    },
  },
  de: {
    live: true,
    name: "German",
    label: "Deutsch",
    description:
      "Eine lokale Workflow-Engine mit YAML. Eine einzige Open-Source-Binärdatei mit Zeitplänen, Wiederholungen, menschlichen Aufgaben, Logs und eingebauter UI. Ohne externe Datenbank und ohne Framework.",
    length: [0.6, 2],
    avoid: [[/\b([Dd]u|[Dd]ein(e|en|em|er|es)?|[Dd]ich|[Dd]ir)\b/, 'Address the reader with "Sie".']],
    text: {
      onThisPage: "Auf dieser Seite",
      previous: "Vorherige Seite",
      next: "Nächste Seite",
      updated: "Zuletzt aktualisiert",
      top: "Nach oben",
      menu: "Menü",
      appearance: "Darstellung",
      language: "Sprache wechseln",
      edit: "Diese Seite auf GitHub bearbeiten",
      copy: ["Als Markdown kopieren", "Kopiert", "Kopieren fehlgeschlagen"],
      search: "Suchen",
      details: "Details anzeigen",
      reset: "Suche zurücksetzen",
      none: "Keine Ergebnisse für",
      select: "auswählen",
      navigate: "navigieren",
      close: "schließen",
    },
  },
  es: {
    live: true,
    name: "Spanish",
    label: "Español",
    description:
      "Un motor de workflows local en YAML. Un único binario de código abierto con programaciones, reintentos, tareas humanas, registros y UI integrada. Sin base de datos externa ni framework.",
    length: [0.6, 1.9],
    avoid: [[/\b[Uu]sted(es)?\b/, 'Address the reader with "tú".']],
    text: {
      onThisPage: "En esta página",
      previous: "Página anterior",
      next: "Página siguiente",
      updated: "Última actualización",
      top: "Volver arriba",
      menu: "Menú",
      appearance: "Apariencia",
      language: "Cambiar idioma",
      edit: "Editar esta página en GitHub",
      copy: ["Copiar como Markdown", "Copiado", "No se pudo copiar"],
      search: "Buscar",
      details: "Mostrar detalles",
      reset: "Borrar búsqueda",
      none: "Sin resultados para",
      select: "seleccionar",
      navigate: "navegar",
      close: "cerrar",
    },
  },
  hi: {
    live: true,
    name: "Hindi",
    label: "हिन्दी",
    description:
      "YAML में लिखा जाने वाला local-first वर्कफ़्लो इंजन। एक open-source बाइनरी में शेड्यूल, दोबारा प्रयास, मानव कार्य, लॉग और UI। न बाहरी डेटाबेस, न फ़्रेमवर्क।",
    script: /\p{Script=Devanagari}/u,
    length: [0.5, 2],
    avoid: [[/[०-९]/, "Use the digits 0-9."], [/(^|\s)(तुम|तुम्हारा|तुम्हारे)(\s|$)/, 'Address the reader with "आप".']],
    text: {
      onThisPage: "इस पेज पर",
      previous: "पिछला पेज",
      next: "अगला पेज",
      updated: "पिछला अपडेट",
      top: "ऊपर जाएँ",
      menu: "मेन्यू",
      appearance: "दिखावट",
      language: "भाषा बदलें",
      edit: "इस पेज को GitHub पर संपादित करें",
      copy: ["Markdown के रूप में कॉपी करें", "कॉपी हो गया", "कॉपी नहीं हो सका"],
      search: "खोजें",
      details: "विवरण दिखाएँ",
      reset: "खोज साफ़ करें",
      none: "कोई परिणाम नहीं मिला:",
      select: "चुनें",
      navigate: "आगे बढ़ें",
      close: "बंद करें",
    },
  },
  ar: {
    live: true,
    name: "Modern Standard Arabic",
    label: "العربية",
    dir: "rtl",
    description:
      "محرك سير عمل محلي أولًا بلغة YAML. ملف تنفيذي واحد مفتوح المصدر يضم الجدولة وإعادة المحاولة والمهام البشرية والسجلات وواجهة مدمجة، من دون قاعدة بيانات خارجية أو إطار عمل.",
    script: /\p{Script=Arabic}/u,
    length: [0.4, 1.7],
    avoid: [[/[٠-٩۰-۹]/, "Use the digits 0-9."]],
    text: {
      onThisPage: "في هذه الصفحة",
      previous: "الصفحة السابقة",
      next: "الصفحة التالية",
      updated: "آخر تحديث",
      top: "العودة إلى الأعلى",
      menu: "القائمة",
      appearance: "المظهر",
      language: "تغيير اللغة",
      edit: "تعديل هذه الصفحة على GitHub",
      copy: ["نسخ بصيغة Markdown", "تم النسخ", "تعذّر النسخ"],
      search: "بحث",
      details: "عرض التفاصيل",
      reset: "مسح البحث",
      none: "لا توجد نتائج لـ",
      select: "اختيار",
      navigate: "تنقّل",
      close: "إغلاق",
    },
  },
};

// liveLanguages are on the site. The others are still being translated.
export const liveLanguages = Object.fromEntries(
  Object.entries(languages).filter(([, { live }]) => live)
);

// A space separates a script without spaces from Latin letters and digits, but
// not inside code.
function spaced(script) {
  const before = new RegExp(`(${script})([A-Za-z0-9\`])`, "gu");
  const after = new RegExp(`([A-Za-z0-9\`%])(${script})`, "gu");
  return (text) => {
    const codes = [];
    return text
      .replace(/`[^`]*`/g, (code) => `\`${codes.push(code) - 1}\``)
      .replace(before, "$1 $2")
      .replace(after, "$1 $2")
      // A web address would go on into the punctuation after it.
      .replace(/(https?:\/\/[!-~]+)(?=[^ -~])/g, "$1 ")
      // Markdown does not end bold text between a punctuation mark and a letter.
      .replace(/\*\*[^*]+\*\*(?=(.?))/gu, (bold, next) =>
        /\p{P}\*\*$/u.test(bold) && /[\p{L}\p{N}]/u.test(next) ? `${bold} ` : bold
      )
      .replace(/`(\d+)`/g, (_, index) => codes[index]);
  };
}
