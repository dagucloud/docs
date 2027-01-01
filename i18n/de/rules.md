# Rules for German

The readers are engineers and IT operations teams.

## Style

- Write short, direct technical German. Address the reader with "Sie", never "du".
- A step of a procedure is an imperative: "Klicken Sie", "Öffnen Sie", "Legen Sie … fest".
- A heading is a noun phrase or an infinitive: "Run it" is "Workflow ausführen", "Requirements" is "Voraussetzungen".
- Join compounds with a hyphen when one part is a product name, an abbreviation, or code: "Dagu-Server", "YAML-Datei", "`depends`-Feld".
- Use „ “ for quotation marks.

## Terms

- workflow: Workflow. step: Schritt. run (noun): Lauf, Läufe. run history: Laufhistorie. worker: Worker.
- run (verb): ausführen. scheduler: Scheduler. schedule: Zeitplan. queue: Warteschlange. trigger: Auslöser, auslösen.
- retry: Wiederholung, wiederholen. approval: Freigabe. approve: freigeben. reject: ablehnen. human task: menschliche Aufgabe.
- secret: Secret. status: Status. exit code: Exit-Code. log: Log. output: Ausgabe. artifact: Artefakt.
- default: Standard, standardmäßig. directory: Verzeichnis. folder: Ordner. environment variable: Umgebungsvariable. binary: Binärdatei.
- alert: Alert. notification: Benachrichtigung. plan (what a customer buys): Tarif. license: Lizenz.
- coding agent: Coding-Agent. model: Modell. prompt: Prompt.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  "Mit `depends` startet `step_2` erst, wenn `hello` erfolgreich war. Schritte ohne `depends` starten gleichzeitig."
- "Click **Retry** at the top and confirm."
  "Klicken Sie oben auf **Retry** und bestätigen Sie."
- "See [Installation](L1) for versions and custom directories."
  "Versionen und eigene Verzeichnisse beschreibt [Installation](L1)."
- "Open the run to read the log of each step."
  "Öffnen Sie den Lauf, um das Log jedes Schritts zu lesen."
