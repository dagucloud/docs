---
title: Credits
description: The people who built Dagu and what each of them gave, in code, feedback, issue triage, and security research.
outline: [2, 3]
---

# Credits

Dagu is built by its community. This page names the people behind it and what each of them gave: code, feedback, reports, issue triage, and security research. Release notes credit each release; this page keeps the record across releases. Within each section, names are in alphabetical order.

If someone is missing or an entry is wrong, open an issue or a pull request in the [docs repository](https://github.com/dagucloud/docs).

## Special Thanks

### Arky

[@arky](https://github.com/arky)

Arky has helped Dagu since early 2025 with feedback, issue reports, and issue triage, and with 55 merged pull requests. Arky wrote the contribution guide and its commit standards ([#844](https://github.com/dagucloud/dagu/pull/844)), updated the code of conduct ([#843](https://github.com/dagucloud/dagu/pull/843)), and added spec and conformance coverage for most built-in actions, among them `docker.run`, `ssh.run`, `http.request`, `mail.send`, and the database steps ([#2667](https://github.com/dagucloud/dagu/pull/2667), [#2691](https://github.com/dagucloud/dagu/pull/2691), [#2704](https://github.com/dagucloud/dagu/pull/2704), [#2703](https://github.com/dagucloud/dagu/pull/2703), [#2705](https://github.com/dagucloud/dagu/pull/2705)).

### Ghansham

[@ghansham](https://github.com/ghansham), Space Applications Centre, ISRO

Ghansham has shaped Dagu through feedback more than code: 11 issues, and comments on 126 issues and pull requests since 2024. Ghansham gave much of the feedback on the queue and its dashboard, and asked for the running and failed steps list of the DAG runs page ([#1401](https://github.com/dagucloud/dagu/issues/1401), built in [#1420](https://github.com/dagucloud/dagu/pull/1420)), global queue capacity on retries ([#1673](https://github.com/dagucloud/dagu/issues/1673), built in [#1676](https://github.com/dagucloud/dagu/pull/1676)), run history limits ([#1069](https://github.com/dagucloud/dagu/issues/1069)), and dynamic params ([#1677](https://github.com/dagucloud/dagu/issues/1677)). The notes of 14 releases, from v1.17.0-beta.1 to v2.6.3, credit Ghansham for reviews, requests, and feedback.

### Kriyanshi

[@kriyanshii](https://github.com/kriyanshii), Space Applications Centre, ISRO

Kriyanshi has contributed since 2024, with 29 merged pull requests, and co-authored the queue feature ([#940](https://github.com/dagucloud/dagu/pull/940)). Kriyanshi added clearing a queue ([#1299](https://github.com/dagucloud/dagu/pull/1299)), queue overrides on enqueue ([#1240](https://github.com/dagucloud/dagu/pull/1240)), global queue capacity on retries ([#1676](https://github.com/dagucloud/dagu/pull/1676)), enqueuing a DAG run from a spec ([#1375](https://github.com/dagucloud/dagu/pull/1375)), the running and failed steps list ([#1420](https://github.com/dagucloud/dagu/pull/1420)), the Helm chart ([#1613](https://github.com/dagucloud/dagu/pull/1613)), `dagu ps`, `dagu rm`, and `dagu ls` ([#2454](https://github.com/dagucloud/dagu/pull/2454), [#2455](https://github.com/dagucloud/dagu/pull/2455), [#2456](https://github.com/dagucloud/dagu/pull/2456)), retrying a step with its downstream steps ([#2582](https://github.com/dagucloud/dagu/pull/2582)), and the local command notification channel ([#3157](https://github.com/dagucloud/dagu/pull/3157)). The notes of 21 releases, from v1.16.1 to v2.22.0, credit Kriyanshi, and v2.0.2 thanks Kriyanshi and Ghansham together for their feedback and ideas across the v2.0.0 cycle.

### SCcagg5

[@SCcagg5](https://github.com/SCcagg5)

SCcagg5 designed and built the UI of v2.25: the workflow workspace with its canvas, visual editor, step inspector, and Activity dock ([#3386](https://github.com/dagucloud/dagu/pull/3386) to [#3411](https://github.com/dagucloud/dagu/pull/3411)), on top of step samples and selected-step runs ([#3381](https://github.com/dagucloud/dagu/pull/3381) to [#3384](https://github.com/dagucloud/dagu/pull/3384)). SCcagg5 also built the external authorization hook with gateway identity tokens and AuthZEN ([#3217](https://github.com/dagucloud/dagu/pull/3217)), the DAG `restart_policy` ([#3156](https://github.com/dagucloud/dagu/pull/3156)), `clickhouse.query` ([#3160](https://github.com/dagucloud/dagu/pull/3160)), and server secrets from `*_file` keys ([#3214](https://github.com/dagucloud/dagu/pull/3214)), and co-authored the specs and much of the work behind agent tools, model connections, the model gateway, MCP servers, and skills (Specs 090 to 096; [#4313](https://github.com/dagucloud/dagu/pull/4313), [#4523](https://github.com/dagucloud/dagu/pull/4523), [#4667](https://github.com/dagucloud/dagu/pull/4667), [#4882](https://github.com/dagucloud/dagu/pull/4882)). SCcagg5 also built the run history of service DAGs ([#4009](https://github.com/dagucloud/dagu/pull/4009), [#4020](https://github.com/dagucloud/dagu/pull/4020)). That is 49 merged pull requests and 80 co-authored commits.

### Tom Brandenburg

[@tbrandenburg](https://github.com/tbrandenburg)

Tom Brandenburg brought A2A to Dagu: the `a2a.send` and `a2a.get_task` actions ([#3972](https://github.com/dagucloud/dagu/pull/3972)), outbound message options ([#4225](https://github.com/dagucloud/dagu/pull/4225)), publishing DAGs as A2A agents with an inbound server and task lifecycle ([#4746](https://github.com/dagucloud/dagu/pull/4746), [#4747](https://github.com/dagucloud/dagu/pull/4747)), and AI Catalog discovery ([#4880](https://github.com/dagucloud/dagu/pull/4880)). Tom also added the `mcp.call` action ([#3919](https://github.com/dagucloud/dagu/pull/3919)), parameter overrides per schedule entry ([#3800](https://github.com/dagucloud/dagu/pull/3800), [#3978](https://github.com/dagucloud/dagu/pull/3978)), DAG-level outputs ([#4201](https://github.com/dagucloud/dagu/pull/4201)), skills and prompt files for `harness.run` ([#4648](https://github.com/dagucloud/dagu/pull/4648), [#4649](https://github.com/dagucloud/dagu/pull/4649)), and link display hints for step outputs ([#4801](https://github.com/dagucloud/dagu/pull/4801)).

## Code

People with a shipped feature, five or more merged pull requests, or a credit in a release's notes.

- [@100apps](https://github.com/100apps): ACP agents over stdio and WebSocket for `harness.run` ([#3256](https://github.com/dagucloud/dagu/pull/3256)), and a local registry for DAG tools ([#3268](https://github.com/dagucloud/dagu/pull/3268)).
- [@AniketR10](https://github.com/AniketR10): `dagu config` output with the source of each setting ([#3252](https://github.com/dagucloud/dagu/pull/3252)), a correction of unusable model answers in computer and xlsx steps ([#3341](https://github.com/dagucloud/dagu/pull/3341)), and failing bound runs whose worker is gone ([#4363](https://github.com/dagucloud/dagu/pull/4363)).
- [@aramidefemi](https://github.com/aramidefemi): Backfills that advance when one of their runs ends ([#4496](https://github.com/dagucloud/dagu/pull/4496)), sign-in before forwarding to a remote node ([#4494](https://github.com/dagucloud/dagu/pull/4494)), and the steps of a long run that need attention ([#4346](https://github.com/dagucloud/dagu/pull/4346)).
- [@ArseniySavin](https://github.com/ArseniySavin): A cron expression generator link in the scheduler ([#507](https://github.com/dagucloud/dagu/pull/507)).
- [@artikell](https://github.com/artikell): IPv6 addresses for the coordinator ([#1947](https://github.com/dagucloud/dagu/pull/1947)).
- [@Arvintian](https://github.com/Arvintian): The executor interface ([#227](https://github.com/dagucloud/dagu/pull/227)), DAG change watching in the scheduler ([#268](https://github.com/dagucloud/dagu/pull/268)), params from the start button ([#315](https://github.com/dagucloud/dagu/pull/315)), armv7 releases ([#323](https://github.com/dagucloud/dagu/pull/323)), and OIDC sign-in ([#1107](https://github.com/dagucloud/dagu/pull/1107)).
- [@AsLY4](https://github.com/AsLY4): The French locale ([#4195](https://github.com/dagucloud/dagu/pull/4195)).
- [@chrishoage](https://github.com/chrishoage): A configurable base path for the server ([#714](https://github.com/dagucloud/dagu/pull/714)).
- [@CJstate](https://github.com/CJstate): Number formats per column in xlsx writes ([#3522](https://github.com/dagucloud/dagu/pull/3522)), HTTP status codes as step exit codes ([#3553](https://github.com/dagucloud/dagu/pull/3553)), the zero-based repeat index ([#3596](https://github.com/dagucloud/dagu/pull/3596)), `repeat_policy.on_limit` ([#3651](https://github.com/dagucloud/dagu/pull/3651)), `dag_discovery.skip_directories` ([#3524](https://github.com/dagucloud/dagu/pull/3524)), and refusal of unknown `with` keys across the executors ([#3558](https://github.com/dagucloud/dagu/pull/3558), [#3570](https://github.com/dagucloud/dagu/pull/3570), [#3574](https://github.com/dagucloud/dagu/pull/3574)).
- [@dagomez137](https://github.com/dagomez137): Nix support ([#3284](https://github.com/dagucloud/dagu/pull/3284)), and SSH to virtual machines over vsock ([#5701](https://github.com/dagucloud/dagu/pull/5701)).
- [@DivyamTalwar](https://github.com/DivyamTalwar): Aliased input keys in xlsx `update_rows` ([#3286](https://github.com/dagucloud/dagu/pull/3286)).
- [@dodyirawan85](https://github.com/dodyirawan85): A fallback image pull policy ([#2401](https://github.com/dagucloud/dagu/pull/2401)), Telegram forum topics ([#2405](https://github.com/dagucloud/dagu/pull/2405)), and custom TLS certificates for the Vault client ([#2460](https://github.com/dagucloud/dagu/pull/2460)).
- [@dohq](https://github.com/dohq): The HashiCorp Vault secret provider ([#1757](https://github.com/dagucloud/dagu/pull/1757)).
- [@Ehsan-hash](https://github.com/Ehsan-hash): Retries of partially succeeded steps ([#3183](https://github.com/dagucloud/dagu/pull/3183)), XLSX workbooks from standard input ([#3184](https://github.com/dagucloud/dagu/pull/3184)), Gemini thinking settings ([#3139](https://github.com/dagucloud/dagu/pull/3139)), and concurrent workbook row updates ([#3097](https://github.com/dagucloud/dagu/pull/3097)).
- [@fishnux](https://github.com/fishnux): The DAG JSON schema ([#464](https://github.com/dagucloud/dagu/pull/464)).
- [@four-bytes-robby](https://github.com/four-bytes-robby): An RPC fallback for DAG definitions missing on a worker ([#2271](https://github.com/dagucloud/dagu/pull/2271)), the configured time zone for every schedule ([#2313](https://github.com/dagucloud/dagu/pull/2313)), a bounded scan of queued runs ([#2673](https://github.com/dagucloud/dagu/pull/2673)), and an index of each day's finished runs ([#2675](https://github.com/dagucloud/dagu/pull/2675)).
- [@garunitule](https://github.com/garunitule): User-defined functions and the `call` field ([#444](https://github.com/dagucloud/dagu/pull/444)).
- [@Giebisch](https://github.com/Giebisch): Variable substitution in `worker_selector` keys ([#2417](https://github.com/dagucloud/dagu/pull/2417)).
- [@hirosassa](https://github.com/hirosassa): The `version` subcommand ([#127](https://github.com/dagucloud/dagu/pull/127)).
- [@iandvt](https://github.com/iandvt): Docker and Podman runtime selection ([#2293](https://github.com/dagucloud/dagu/pull/2293)), and the containerized harness work thanked in v2.8.2.
- [@imadeddinedz](https://github.com/imadeddinedz): Fixes to command substitution in eval ([#4694](https://github.com/dagucloud/dagu/pull/4694)), the scheduler lock ([#4738](https://github.com/dagucloud/dagu/pull/4738)), and DAG writes under Git sync ([#4740](https://github.com/dagucloud/dagu/pull/4740)).
- [@ItsAxware](https://github.com/ItsAxware): Redaction of remote DAG env values by the local caller's role ([#4944](https://github.com/dagucloud/dagu/pull/4944)), TAR hard links ([#4933](https://github.com/dagucloud/dagu/pull/4933)), and large integers in parallel items ([#4881](https://github.com/dagucloud/dagu/pull/4881)).
- [@jerry-yuan](https://github.com/jerry-yuan): Smaller Docker images, split into three base images ([#895](https://github.com/dagucloud/dagu/pull/895)).
- [@JohnMastodon](https://github.com/JohnMastodon): `priorityClassName` in the Helm chart ([#2737](https://github.com/dagucloud/dagu/pull/2737)).
- [@jonnochoo](https://github.com/jonnochoo): `CRON_TZ` and server time zone fixes ([#696](https://github.com/dagucloud/dagu/pull/696), [#707](https://github.com/dagucloud/dagu/pull/707), [#716](https://github.com/dagucloud/dagu/pull/716)), a devcontainer ([#728](https://github.com/dagucloud/dagu/pull/728)), and a default page setting ([#729](https://github.com/dagucloud/dagu/pull/729)).
- [@Kiyo510](https://github.com/Kiyo510): Timeouts for DAG steps ([#660](https://github.com/dagucloud/dagu/pull/660), [#662](https://github.com/dagucloud/dagu/pull/662)).
- [@lat0z](https://github.com/lat0z): The first Dockerfile ([#172](https://github.com/dagucloud/dagu/pull/172)).
- [@liooooo29](https://github.com/liooooo29): Built-in execution context variables ([#654](https://github.com/dagucloud/dagu/pull/654)), SSH password login ([#655](https://github.com/dagucloud/dagu/pull/655)), and pagination for the DAG list API ([#664](https://github.com/dagucloud/dagu/pull/664)).
- [@LouisDeconinck](https://github.com/LouisDeconinck): 57 merged pull requests: the Windows installer ([#2743](https://github.com/dagucloud/dagu/pull/2743)), live step output after a start ([#2752](https://github.com/dagucloud/dagu/pull/2752)), step logs as ZIP ([#2781](https://github.com/dagucloud/dagu/pull/2781)), `pass_env` for sub-DAGs ([#2783](https://github.com/dagucloud/dagu/pull/2783)), `retry --bypass-preconditions` ([#2785](https://github.com/dagucloud/dagu/pull/2785)), step `stdin` ([#2786](https://github.com/dagucloud/dagu/pull/2786)), cron descriptors such as `@daily` ([#2876](https://github.com/dagucloud/dagu/pull/2876)), container `env_file` ([#2881](https://github.com/dagucloud/dagu/pull/2881)), signal propagation to running DAGs ([#2885](https://github.com/dagucloud/dagu/pull/2885)), `prune-artifacts` ([#2900](https://github.com/dagucloud/dagu/pull/2900)), and many hardening fixes ([#2930](https://github.com/dagucloud/dagu/pull/2930)).
- [@mackraal](https://github.com/mackraal): The localization foundation of the UI ([#2669](https://github.com/dagucloud/dagu/pull/2669)).
- [@mbprabhoo](https://github.com/mbprabhoo): JSON Schema validation for step outputs ([#1867](https://github.com/dagucloud/dagu/pull/1867)) and inline schemas for params ([#1887](https://github.com/dagucloud/dagu/pull/1887)).
- [@mingfang](https://github.com/mingfang): Runtime params in distributed queue dispatch ([#2238](https://github.com/dagucloud/dagu/pull/2238)) and container env in run status ([#2231](https://github.com/dagucloud/dagu/pull/2231)).
- [@mv2sa](https://github.com/mv2sa): `dagu status --format json` ([#4901](https://github.com/dagucloud/dagu/pull/4901)).
- [@mvanhorn](https://github.com/mvanhorn): A response format option for `http` ([#1826](https://github.com/dagucloud/dagu/pull/1826)), an immediate answer from the retry endpoint ([#1786](https://github.com/dagucloud/dagu/pull/1786)), and a log directory per `foreach` item ([#3032](https://github.com/dagucloud/dagu/pull/3032)).
- [@nikkeitk](https://github.com/nikkeitk): History in execution order ([#1859](https://github.com/dagucloud/dagu/pull/1859)).
- [@papa-aus-rastatt](https://github.com/papa-aus-rastatt): The German locale ([#4107](https://github.com/dagucloud/dagu/pull/4107)).
- [@pcbeingused33](https://github.com/pcbeingused33): 33 merged pull requests: fixes across the OpenAI, Anthropic, and Gemini providers, the API, backfills, the CLI, mail, Redis, and the Wiki editor ([#4628](https://github.com/dagucloud/dagu/pull/4628), [#4678](https://github.com/dagucloud/dagu/pull/4678), [#4879](https://github.com/dagucloud/dagu/pull/4879)).
- [@pdoronila](https://github.com/pdoronila): The first Windows support ([#1066](https://github.com/dagucloud/dagu/pull/1066)).
- [@philo-x](https://github.com/philo-x): Managed OpenCode v2.1.4 ([#3367](https://github.com/dagucloud/dagu/pull/3367)).
- [@pirm-in](https://github.com/pirm-in): Worker reconnects after a heartbeat timeout ([#2408](https://github.com/dagucloud/dagu/pull/2408)).
- [@reachyogeshp-afk](https://github.com/reachyogeshp-afk): History retention by run count ([#2053](https://github.com/dagucloud/dagu/pull/2053)).
- [@reneleonhardt](https://github.com/reneleonhardt): Dependency and Node upgrades ([#1127](https://github.com/dagucloud/dagu/pull/1127), [#1150](https://github.com/dagucloud/dagu/pull/1150)).
- [@Ruri-0818](https://github.com/Ruri-0818): Variable expansion in the `queue` field ([#4697](https://github.com/dagucloud/dagu/pull/4697)).
- [@RyoKusnadi](https://github.com/RyoKusnadi): The JUnit XML report of `dagu test` ([#4336](https://github.com/dagucloud/dagu/pull/4336)), Activity runs as duration bars ([#3219](https://github.com/dagucloud/dagu/pull/3219)), mail certificate pinning ([#3503](https://github.com/dagucloud/dagu/pull/3503)), run outputs in MCP reads ([#3676](https://github.com/dagucloud/dagu/pull/3676)), and stale lock takeover by one contender ([#3185](https://github.com/dagucloud/dagu/pull/3185)).
- [@sahalbelam](https://github.com/sahalbelam): The `singleton` option of the enqueue API ([#1672](https://github.com/dagucloud/dagu/pull/1672)) and the aborted count ([#1721](https://github.com/dagucloud/dagu/pull/1721)).
- [@Sarvesh-11](https://github.com/Sarvesh-11): Exponential backoff for retries ([#1093](https://github.com/dagucloud/dagu/pull/1093)).
- [@SergioChan](https://github.com/SergioChan): Step names up to 255 characters ([#1753](https://github.com/dagucloud/dagu/pull/1753)) and the `onAbort` label of lifecycle hooks ([#1760](https://github.com/dagucloud/dagu/pull/1760)).
- [@ShianMike](https://github.com/ShianMike): Queued runs that wake on a distributed lease release ([#4942](https://github.com/dagucloud/dagu/pull/4942)), and parked queues that are no longer polled ([#4946](https://github.com/dagucloud/dagu/pull/4946)).
- [@SMAbbasHussain](https://github.com/SMAbbasHussain): Fixes to queue admission after a retry hand-off ([#4704](https://github.com/dagucloud/dagu/pull/4704)) and to automatic retries after an unsettled step ([#4904](https://github.com/dagucloud/dagu/pull/4904)).
- [@sohamsshah](https://github.com/sohamsshah): Repeat policy child runs on the timeline ([#2550](https://github.com/dagucloud/dagu/pull/2550)).
- [@TahirAIi](https://github.com/TahirAIi): The `env` field of steps ([#378](https://github.com/dagucloud/dagu/pull/378)).
- [@thefishhat](https://github.com/thefishhat): `repeat_policy` conditions, `while`, and `until` ([#953](https://github.com/dagucloud/dagu/pull/953), [#1050](https://github.com/dagucloud/dagu/pull/1050)), the Partial Success status ([#1011](https://github.com/dagucloud/dagu/pull/1011)), step reruns ([#1030](https://github.com/dagucloud/dagu/pull/1030)), the scheduler directory lock ([#1092](https://github.com/dagucloud/dagu/pull/1092)), and JSON Schema validation for params ([#1273](https://github.com/dagucloud/dagu/pull/1273)).
- [@triole](https://github.com/triole): Logs attached to report mail ([#495](https://github.com/dagucloud/dagu/pull/495)).
- [@tushar5526](https://github.com/tushar5526): Raw `jq` output for large numbers ([#1754](https://github.com/dagucloud/dagu/pull/1754)).
- [@vnghia](https://github.com/vnghia): Container names and image platforms ([#898](https://github.com/dagucloud/dagu/pull/898)).
- [@waewoo](https://github.com/waewoo): The Kilo Code provider ([#2823](https://github.com/dagucloud/dagu/pull/2823)) and run artifacts on human tasks ([#2824](https://github.com/dagucloud/dagu/pull/2824)).
- [@x4204](https://github.com/x4204): An option to skip the Docker image pull ([#609](https://github.com/dagucloud/dagu/pull/609)).
- [@yarikoptic](https://github.com/yarikoptic): Codespell checks ([#531](https://github.com/dagucloud/dagu/pull/531)).
- [@yoyooyooo](https://github.com/yoyooyooo): Distributed-run fixes in the coordinator ([#2879](https://github.com/dagucloud/dagu/pull/2879), [#2895](https://github.com/dagucloud/dagu/pull/2895), [#2943](https://github.com/dagucloud/dagu/pull/2943)).
- [@zen-xu](https://github.com/zen-xu): The DAG list on the workflow canvas ([#4922](https://github.com/dagucloud/dagu/pull/4922)), the retry of a failed step while its run goes on ([#5446](https://github.com/dagucloud/dagu/pull/5446)), and fixes to the project picker, the first OIDC login, and the Activity panel ([#4766](https://github.com/dagucloud/dagu/pull/4766), [#5076](https://github.com/dagucloud/dagu/pull/5076)).
- [@zph](https://github.com/zph): Homebrew formula publishing ([#597](https://github.com/dagucloud/dagu/pull/597), [#599](https://github.com/dagucloud/dagu/pull/599)), params and logs in the UI ([#596](https://github.com/dagucloud/dagu/pull/596), [#600](https://github.com/dagucloud/dagu/pull/600)), and long socket paths ([#593](https://github.com/dagucloud/dagu/pull/593)).

## Feedback and Reports

People whose reports or requests the release notes credit, besides those above: [@bbqi](https://github.com/bbqi), [@bellackn](https://github.com/bellackn), [@gek1980](https://github.com/gek1980), [@helmut72](https://github.com/helmut72), [@insanity54](https://github.com/insanity54), [@jeremydelattre59](https://github.com/jeremydelattre59), [@jonathonc](https://github.com/jonathonc), [@Kaiden0001](https://github.com/Kaiden0001), [@nightly-brew](https://github.com/nightly-brew), [@pommetjehorlepiep](https://github.com/pommetjehorlepiep), [@Popo8701](https://github.com/Popo8701), [@struffel](https://github.com/struffel), [@tetedange13](https://github.com/tetedange13).

## Security Researchers

People who reported vulnerabilities privately, through [security advisories](https://github.com/dagucloud/dagu/security/advisories).

- [@0xkakash1](https://github.com/0xkakash1): [GHSA-9wmw-9wph-2vwp](https://github.com/dagucloud/dagu/security/advisories/GHSA-9wmw-9wph-2vwp)
- [@arpitjain099](https://github.com/arpitjain099): [GHSA-5m6c-38r8-5w76](https://github.com/dagucloud/dagu/security/advisories/GHSA-5m6c-38r8-5w76)
- [@ByamB4](https://github.com/ByamB4): [GHSA-6qr9-g2xw-cw92](https://github.com/dagucloud/dagu/security/advisories/GHSA-6qr9-g2xw-cw92)
- [@NucleiAv](https://github.com/NucleiAv): [GHSA-m4q3-457p-hh2x](https://github.com/dagucloud/dagu/security/advisories/GHSA-m4q3-457p-hh2x)
- Offensive360 ([@joemax-o360](https://github.com/joemax-o360)): [GHSA-28hg-273p-2gg4](https://github.com/dagucloud/dagu/security/advisories/GHSA-28hg-273p-2gg4), [GHSA-xw6c-m7x3-fpv2](https://github.com/dagucloud/dagu/security/advisories/GHSA-xw6c-m7x3-fpv2)
- [@q1uf3ng](https://github.com/q1uf3ng): [GHSA-6v48-fcq6-ff23](https://github.com/dagucloud/dagu/security/advisories/GHSA-6v48-fcq6-ff23)
- [@vnykmshr](https://github.com/vnykmshr): [GHSA-ph8x-4jfv-v9v8](https://github.com/dagucloud/dagu/security/advisories/GHSA-ph8x-4jfv-v9v8)

## Sponsors

Sponsors fund the time that goes into Dagu. They are listed in the [README](https://github.com/dagucloud/dagu#acknowledgements), and you can join them through [GitHub Sponsors](https://github.com/sponsors/dagucloud).

## Everyone Else

More than 140 people have merged pull requests into Dagu, and many more have reported issues, answered questions, and reviewed changes. The [contributors graph](https://github.com/dagucloud/dagu/graphs/contributors) lists everyone with a commit.
