# Rules for Brazilian Portuguese

The readers are engineers and IT operations teams.

## Style

- Write short, direct technical Portuguese of Brazil. Address the reader with "você", or leave it out.
- A step of a procedure is an imperative: "Clique", "Abra", "Defina".
- A heading is an infinitive or a noun phrase, with a capital only on the first word: "Run it" is "Executar o workflow", "Requirements" is "Requisitos".
- Use the words of Brazil: arquivo, tela, usuário, registro, salvar.

## Terms

- workflow: workflow. step: etapa. run (noun): execução. run history: histórico de execuções. worker: worker.
- run (verb): executar. scheduler: agendador. schedule: agendamento. queue: fila. trigger: gatilho, acionar.
- retry: nova tentativa, tentar novamente. approval: aprovação. approve: aprovar. reject: rejeitar. human task: tarefa humana.
- secret: segredo. status: status. exit code: código de saída. log: log. output: saída. artifact: artefato.
- default: padrão, por padrão. directory: diretório. folder: pasta. environment variable: variável de ambiente. binary: binário.
- alert: alerta. notification: notificação. plan (what a customer buys): plano. license: licença.
- coding agent: agente de programação. model: modelo. prompt: prompt.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  "Com `depends`, `step_2` só começa depois que `hello` termina com sucesso. As etapas sem `depends` começam ao mesmo tempo."
- "Click **Retry** at the top and confirm."
  "Clique em **Retry** na parte superior e confirme."
- "See [Installation](L1) for versions and custom directories."
  "Consulte [Instalação](L1) para ver as versões e os diretórios personalizados."
- "Open the run to read the log of each step."
  "Abra a execução para ler o log de cada etapa."
