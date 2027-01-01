# Rules for Simplified Chinese

The readers are engineers and IT operations teams.

## Style

- Write short, direct technical Chinese. Use Simplified characters and the words of mainland China.
- Address the reader with 你, never 您, and leave it out where the sentence is clear without it.
- Use full-width punctuation in Chinese text: ，。：；（）. Use 、 between the items of a list.
- Put a half-width space between Chinese characters and Latin letters, digits, or code: "运行 `dagu start`", "3 台服务器".
- A heading is a short phrase without 。: "Run it" is "运行工作流", "Requirements" is "前提条件".
- A short table cell that is not a sentence has no 。.

## Terms

- workflow: 工作流. step: 步骤. run (noun and verb): 运行. run history: 运行历史. worker: Worker.
- scheduler: 调度器. schedule: 调度 for the feature, 计划 for one schedule. queue: 队列. trigger: 触发, 触发器.
- retry: 重试. approval: 审批. approve: 批准. reject: 拒绝. human task: 人工任务.
- secret: 机密. API key: API 密钥. status: 状态. exit code: 退出码. log: 日志. output: 输出. artifact: 产物.
- default: 默认, 默认值. set (a field): 设置. directory: 目录. folder: 文件夹. environment variable: 环境变量.
- alert: 告警. notification: 通知. plan (what a customer buys): 套餐. license: 许可证.
- coding agent: 编程智能体. agent (AI): 智能体. model: 模型. prompt: 提示词.

## Examples

- "`depends` makes `step_2` start only after `hello` succeeds. Steps without `depends` start at the same time."
  "设置 `depends` 后，`step_2` 只有在 `hello` 成功后才会启动。没有 `depends` 的步骤会同时启动。"
- "Click **Retry** at the top and confirm."
  "点击顶部的 **Retry** 并确认。"
- "See [Installation](L1) for versions and custom directories."
  "有关版本和自定义目录，请参阅[安装](L1)。"
- "Open the run to read the log of each step."
  "打开该次运行，即可查看每个步骤的日志。"
