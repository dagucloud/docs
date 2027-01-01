# Rules for Russian

The readers are engineers and IT operations teams.

## Style

- Write short, direct technical Russian. Address the reader with «вы» in lower case, or use an impersonal form.
- A step of a procedure is an imperative: «Нажмите», «Откройте», «Укажите».
- A heading is a noun phrase or an infinitive without a period: "Run it" is «Запуск», "Create a workflow" is «Создание рабочего процесса».
- Use «ёлочки» for quotation marks and an em dash with spaces where Russian grammar needs it.
- Decline translated terms as Russian grammar needs. Do not decline code or product names.

## Terms

- workflow: рабочий процесс. step: шаг. run (noun): запуск. run history: история запусков. worker: воркер.
- run (verb): запускать, выполнять. scheduler: планировщик. schedule: расписание. queue: очередь. trigger: триггер.
- retry: повтор, повторная попытка. approval: одобрение. approve: одобрить. reject: отклонить. human task: задача для человека.
- secret: секрет. status: статус. exit code: код завершения. log: лог. output: вывод, and выходные данные for the outputs of a step. artifact: артефакт.
- default: по умолчанию. directory: каталог. folder: папка. environment variable: переменная окружения. binary: бинарный файл.
- alert: оповещение. notification: уведомление. plan (what a customer buys): тариф. license: лицензия.
- coding agent: агент для программирования. model: модель. prompt: промпт.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  "С `depends` шаг `step_2` запускается только после успешного завершения `hello`. Шаги без `depends` запускаются одновременно."
- "Click **Retry** at the top and confirm."
  "Нажмите **Retry** вверху и подтвердите."
- "See [Installation](L1) for versions and custom directories."
  "О версиях и выборе каталогов см. раздел [Установка](L1)."
- "Open the run to read the log of each step."
  "Откройте запуск, чтобы прочитать лог каждого шага."
