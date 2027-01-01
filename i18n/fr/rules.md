# Rules for French

The readers are engineers and IT operations teams.

## Style

- Write short, direct technical French. Address the reader with "vous".
- A step of a procedure is an imperative: « Cliquez », « Ouvrez », « Définissez ».
- A heading is an infinitive or a noun phrase, with a capital only on the first word: "Run it" is « Exécuter le workflow », "Requirements" is « Prérequis ».
- Use the apostrophe ’ and « » for quotation marks. Put a no-break space before : ; ? ! and inside « ».

## Terms

- workflow: workflow. step: étape. run (noun): exécution. run history: historique des exécutions. worker: worker.
- run (verb): exécuter. scheduler: planificateur. schedule: planification. queue: file d’attente. trigger: déclencheur, déclencher.
- retry: nouvelle tentative, relancer. approval: approbation. approve: approuver. reject: rejeter. human task: tâche humaine.
- secret: secret. status: statut. exit code: code de sortie. log: journal, journaux. output: sortie. artifact: artefact.
- default: par défaut. directory: répertoire. folder: dossier. environment variable: variable d’environnement. binary: binaire.
- alert: alerte. notification: notification. plan (what a customer buys): offre. license: licence.
- coding agent: agent de code. model: modèle. prompt: prompt.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  "Avec `depends`, `step_2` ne démarre qu’après la réussite de `hello`. Les étapes sans `depends` démarrent en même temps."
- "Click **Retry** at the top and confirm."
  "Cliquez sur **Retry** en haut, puis confirmez."
- "See [Installation](L1) for versions and custom directories."
  "Consultez [Installation](L1) pour les versions et les répertoires personnalisés."
- "Open the run to read the log of each step."
  "Ouvrez l’exécution pour lire le journal de chaque étape."
