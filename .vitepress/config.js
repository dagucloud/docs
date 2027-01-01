import { defineConfig } from "vitepress";
import postcssRTLCSS from "postcss-rtlcss";
import { withMermaid } from "vitepress-plugin-mermaid";
import { issueLinksPlugin } from "./theme/plugins/issueLinks.js";
import { themedImagesPlugin } from "./theme/plugins/themedImages.js";
import { markdownPages, markdownUrl } from "./markdownPages.js";
import { liveLanguages } from "../i18n/languages.mjs";
import { buildSites, languageWatcher, savedLabels, withAlternates, writeLanguages } from "../i18n/site.mjs";
import { menuLabels } from "./menu.js";

const siteUrl = "https://docs.dagu.sh";
const socialImage = `${siteUrl}/og-a736f269.png`;
const siteDescription =
  "Local-first workflow orchestration in declarative YAML. One open-source binary with schedules, retries, human tasks, logs, and a built-in UI. No external database, no framework.";

function canonicalUrl(pageData) {
  let relativePath = pageData.relativePath;
  if (relativePath === "[page].md" && pageData.params?.page) {
    relativePath = `${pageData.params.page}.md`;
  }

  const route = relativePath
    .replace(/(^|\/)index\.md$/, "$1")
    .replace(/\.md$/, "");
  return new URL(`/${route}`, siteUrl).href;
}

function socialTitle(pageData) {
  const title = pageData.frontmatter.title || pageData.title;
  return title ? `${title} | Dagu Documentation` : "Dagu Documentation";
}

const llmItems = [
  { text: "Overview", link: "/step-types/llm/" },
  { text: "Messages and Sessions", link: "/step-types/llm/messages" },
  { text: "Structured Output", link: "/step-types/llm/output" },
  { text: "Files", link: "/step-types/llm/files" },
  { text: "Tool Calling", link: "/features/chat/tool-calling" },
  { text: "Providers & Endpoints", link: "/step-types/llm/providers" },
  { text: "Local Models", link: "/step-types/llm/local-models" },
  { text: "Reasoning & Web Search", link: "/step-types/llm/reasoning-web-search" },
  { text: "Reliability", link: "/step-types/llm/reliability" },
  { text: "Reference", link: "/step-types/llm/reference" },
];

const harnessItems = [
  { text: "Overview", link: "/step-types/harness/" },
  { text: "Prompts and Options", link: "/step-types/harness/options" },
  { text: "Use the Reply", link: "/step-types/harness/output" },
  { text: "Fallbacks and Loops", link: "/step-types/harness/retries" },
  { text: "Model Connections", link: "/step-types/harness/connections" },
  { text: "Skills", link: "/step-types/harness/skills" },
  {
    text: "Agents",
    collapsed: true,
    items: [
      { text: "Claude Code", link: "/step-types/harness/claude" },
      { text: "Codex", link: "/step-types/harness/codex" },
      { text: "Copilot", link: "/step-types/harness/copilot" },
      { text: "Hermes Agent", link: "/step-types/harness/hermes" },
      { text: "OpenCode", link: "/step-types/harness/opencode" },
      { text: "Pi", link: "/step-types/harness/pi" },
      { text: "ACP Agents", link: "/step-types/harness/acp" },
      { text: "Custom Harness", link: "/step-types/harness/custom" },
    ],
  },
  { text: "Limit the Agent", link: "/step-types/harness/agent-run" },
  { text: "Run in a Sandbox", link: "/writing-workflows/sandbox/agents" },
  {
    text: "Run in a Container",
    link: "/step-types/harness/container/",
    collapsed: true,
    items: [
      { text: "Overview", link: "/step-types/harness/container/" },
      { text: "Images", link: "/step-types/harness/container/images" },
      { text: "Credentials", link: "/step-types/harness/container/credentials" },
    ],
  },
  { text: "Docker Sandboxes (sbx)", link: "/step-types/harness/docker-sandboxes" },
  { text: "Reference", link: "/step-types/harness/reference" },
];

const mcpItems = [
  { text: "Overview", link: "/mcp/" },
  {
    text: "Your Server",
    collapsed: true,
    items: [
      { text: "Quickstart", link: "/mcp/quickstart" },
      {
        text: "Clients",
        link: "/mcp/clients/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/mcp/clients/" },
          { text: "Claude Code", link: "/mcp/clients/claude-code" },
          { text: "Codex", link: "/mcp/clients/codex" },
          { text: "Cursor", link: "/mcp/clients/cursor" },
          { text: "VS Code", link: "/mcp/clients/vscode" },
          { text: "Gemini CLI", link: "/mcp/clients/gemini-cli" },
          { text: "OpenCode", link: "/mcp/clients/opencode" },
          { text: "Zed", link: "/mcp/clients/zed" },
          { text: "Cline", link: "/mcp/clients/cline" },
          { text: "Windsurf (Devin Desktop)", link: "/mcp/clients/windsurf" },
          { text: "Claude Desktop & Web", link: "/mcp/clients/claude-apps" },
          { text: "Other Clients", link: "/mcp/clients/other-clients" },
          { text: "Team Setup", link: "/mcp/clients/team-setup" },
        ],
      },
      { text: "Authentication", link: "/mcp/authentication" },
      { text: "Tools", link: "/mcp/tools" },
      { text: "Resources", link: "/mcp/resources" },
      { text: "Audit Log", link: "/mcp/auditability" },
      { text: "Architecture", link: "/mcp/architecture" },
    ],
  },
  {
    text: "Remote MCP",
    collapsed: true,
    items: [
      { text: "Overview", link: "/mcp/dagu-cloud" },
      { text: "Turn It On", link: "/overview/cloud-remote-access" },
      { text: "Connect a Client", link: "/mcp/dagu-cloud-clients" },
      { text: "Access and Security", link: "/mcp/dagu-cloud-access" },
      { text: "Tools", link: "/mcp/dagu-cloud-tools" },
    ],
  },
  { text: "Skill for Coding Tools", link: "/ai/skills" },
];

// Define the complete sidebar structure
const fullSidebar = [
  {
    text: "Quickstart",
    items: [
      { text: "Overview", link: "/overview/" },
      { text: "Quickstart", link: "/getting-started/quickstart" },
      { text: "Core Concepts", link: "/getting-started/concepts" },
      { text: "Architecture", link: "/overview/architecture" },
      { text: "Deployment Models", link: "/overview/deployment-models" },
      { text: "Security and Data Flow", link: "/overview/security" },
      { text: "Security Questionnaire Answers", link: "/server-admin/security-questionnaire" },
      { text: "CLI Reference", link: "/getting-started/cli" },
      {
        text: "Migration",
        collapsed: true,
        items: [
          { text: "From Cron", link: "/migration/from-cron" },
          { text: "From Rundeck", link: "/migration/from-rundeck" },
          { text: "From JP1/AJS3", link: "/migration/from-jp1" },
        ],
      },
    ],
  },
  {
    text: "Installation",
    items: [
      { text: "Overview", link: "/getting-started/installation/" },
      { text: "System Requirements", link: "/server-admin/system-requirements" },
      { text: "Desktop (Beta)", link: "/getting-started/installation/desktop" },
      { text: "macOS", link: "/getting-started/installation/macos" },
      { text: "Linux", link: "/getting-started/installation/linux" },
      { text: "Windows", link: "/getting-started/installation/windows" },
      { text: "Docker", link: "/getting-started/installation/docker" },
      { text: "Kubernetes", link: "/getting-started/installation/kubernetes" },
      { text: "npm", link: "/getting-started/installation/npm" },
      { text: "GitHub Actions", link: "/getting-started/installation/github-actions" },
      { text: "Build from source", link: "/getting-started/installation/source" },
      {
        text: "Deployment",
        link: "/server-admin/deployment/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/server-admin/deployment/" },
          { text: "Linux Systemd", link: "/server-admin/deployment/systemd" },
          { text: "macOS Service", link: "/server-admin/deployment/macos" },
          { text: "Windows Service", link: "/server-admin/deployment/windows" },
          { text: "Docker", link: "/server-admin/deployment/docker" },
          { text: "Docker Compose", link: "/server-admin/deployment/docker-compose" },
          { text: "Docker Images", link: "/server-admin/deployment/docker-images" },
          { text: "Kubernetes (Helm)", link: "/server-admin/deployment/kubernetes" },
          { text: "Closed Networks", link: "/server-admin/deployment/closed-network" },
        ],
      },
      {
        text: "Cloud",
        link: "/server-admin/deployment/cloud/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/server-admin/deployment/cloud/" },
          { text: "AWS", link: "/server-admin/deployment/cloud/aws" },
          { text: "Azure", link: "/server-admin/deployment/cloud/azure" },
          { text: "Google Cloud", link: "/server-admin/deployment/cloud/google-cloud" },
          { text: "DigitalOcean", link: "/server-admin/deployment/cloud/digitalocean" },
          { text: "Railway", link: "/server-admin/deployment/cloud/railway" },
          { text: "Render", link: "/server-admin/deployment/cloud/render" },
          { text: "Fly.io", link: "/server-admin/deployment/cloud/fly-io" },
          { text: "exe.dev", link: "/server-admin/deployment/cloud/exe-dev" },
          { text: "Private HTTPS", link: "/server-admin/deployment/cloud/tailscale-vm" },
        ],
      },
      { text: "HTTPS", link: "/server-admin/authentication/tls" },
      { text: "Tunnel (Tailscale)", link: "/server-admin/tunnel" },
      { text: "Uninstall", link: "/getting-started/installation/uninstall" },
    ],
  },
  {
    text: "UI",
    items: [
      { text: "Overview", link: "/overview/web-ui" },
      {
        text: "Runs",
        collapsed: false,
        items: [
          { text: "Executions", link: "/web-ui/executions" },
          { text: "Cockpit", link: "/web-ui/cockpit" },
          { text: "Fix a Failed Run", link: "/web-ui/fix-a-failed-run" },
          { text: "Hold a Step", link: "/web-ui/hold-a-step" },
          { text: "Backfill", link: "/writing-workflows/backfill" },
        ],
      },
      {
        text: "Shared Resources",
        collapsed: true,
        items: [
          { text: "Wiki", link: "/web-ui/wiki" },
          { text: "Skills", link: "/features/skills/manage" },
          { text: "Files", link: "/web-ui/files" },
          { text: "Namespace Reference", link: "/web-ui/namespaces" },
          { text: "Profiles", link: "/web-ui/profiles" },
          { text: "Secrets", link: "/web-ui/secrets" },
        ],
      },
      {
        text: "Alerts and Audit",
        collapsed: true,
        items: [
          { text: "Notifications", link: "/web-ui/notifications" },
          { text: "Incident Routing", link: "/web-ui/incidents" },
          { text: "Events and Audit Logs", link: "/web-ui/events" },
        ],
      },
      { text: "REST API", link: "/web-ui/api" },
    ],
  },
  {
    text: "MCP",
    items: mcpItems,
  },
  {
    text: "Workflows",
    items: [
      {
        text: "Fundamentals",
        collapsed: false,
        items: [
          { text: "Introduction", link: "/writing-workflows/" },
          { text: "Workflow Basics", link: "/writing-workflows/basics" },
          { text: "Parameters", link: "/writing-workflows/parameters" },
          { text: "Sub-DAGs", link: "/writing-workflows/sub-dags" },
          { text: "Environment Variables", link: "/writing-workflows/environment-variables" },
          { text: "Labels", link: "/writing-workflows/labels" },
          { text: "Tags", link: "/writing-workflows/tags" },
          {
            text: "Workflow Tests",
            link: "/writing-workflows/workflow-tests",
            collapsed: true,
            items: [
              { text: "Overview", link: "/writing-workflows/workflow-tests" },
              { text: "Reference", link: "/writing-workflows/workflow-test-reference" },
            ],
          },
        ],
      },
      {
        text: "Variables & Runtime",
        collapsed: true,
        items: [
          { text: "Runtime Profiles", link: "/writing-workflows/runtime-profiles" },
          { text: "Runtime Variables", link: "/writing-workflows/runtime-variables" },
          { text: "Variables Reference", link: "/writing-workflows/template-variables" },
          { text: "Quoting & Escaping", link: "/writing-workflows/quoting-and-escaping" },
          { text: "Data & Variables", link: "/writing-workflows/data-variables" },
          { text: "Tools", link: "/writing-workflows/tools" },
        ],
      },
      {
        text: "Data Flow",
        collapsed: true,
        items: [
          { text: "Data Flow", link: "/writing-workflows/data-flow" },
          { text: "File Dependencies", link: "/writing-workflows/file-dependencies" },
          { text: "Build Workflows", link: "/writing-workflows/incremental-workflows" },
          { text: "Outputs", link: "/writing-workflows/outputs" },
          { text: "Persistent State", link: "/writing-workflows/persistent-state" },
          { text: "Artifacts", link: "/writing-workflows/artifacts" },
        ],
      },
      {
        text: "Control",
        collapsed: true,
        items: [
          { text: "Control Flow", link: "/writing-workflows/control-flow" },
          { text: "Scheduling", link: "/writing-workflows/scheduling" },
          { text: "Schedule Dates", link: "/writing-workflows/schedule-dates" },
          { text: "Webhooks", link: "/server-admin/authentication/webhooks" },
          { text: "Public Webhook URLs", link: "/server-admin/authentication/public-webhook-urls" },
          { text: "Services", link: "/writing-workflows/services" },
          { text: "Business Calendars", link: "/writing-workflows/business-calendars" },
          { text: "Watched Folders", link: "/writing-workflows/watched-folders" },
          { text: "Execution Control", link: "/writing-workflows/execution-control" },
          { text: "Queue Assignment", link: "/writing-workflows/queues" },
          {
            text: "Agent DAGs",
            link: "/writing-workflows/agent",
            collapsed: true,
            items: [
              { text: "Overview", link: "/writing-workflows/agent" },
              { text: "Internals", link: "/writing-workflows/agent-internals" },
            ],
          },
        ],
      },
      {
        text: "Human-in-the-Loop",
        collapsed: true,
        items: [
          { text: "Overview", link: "/writing-workflows/human-in-the-loop" },
          { text: "Human Tasks", link: "/writing-workflows/human-tasks" },
          { text: "Approval Gates", link: "/writing-workflows/approval" },
          { text: "Chat Steps", link: "/writing-workflows/chat-steps" },
        ],
      },
      {
        text: "Reliability",
        collapsed: true,
        items: [
          { text: "Error Handling", link: "/writing-workflows/error-handling" },
          { text: "Continue On", link: "/writing-workflows/continue-on" },
          { text: "Automatic Retries", link: "/writing-workflows/durable-execution" },
          { text: "Wait Before Each Attempt", link: "/writing-workflows/wait-for" },
          { text: "Lifecycle Handlers", link: "/writing-workflows/lifecycle-handlers" },
          { text: "Email Notifications", link: "/writing-workflows/email-notifications" },
        ],
      },
      {
        text: "Execution Settings",
        collapsed: true,
        items: [
          { text: "Step Defaults", link: "/writing-workflows/step-defaults" },
          { text: "Resource Limits", link: "/writing-workflows/resource-limits" },
          { text: "DAG Run Resource Limits", link: "/writing-workflows/dag-run-resource-limits" },
          { text: "Container", link: "/writing-workflows/container" },
          { text: "Docker and Podman", link: "/writing-workflows/container-runtime" },
        ],
      },
      {
        text: "Nodes",
        collapsed: true,
        items: [
          { text: "Node Inventory", link: "/writing-workflows/node-inventory" },
          { text: "Node Targeting", link: "/writing-workflows/node-targeting" },
        ],
      },
      {
        text: "Secrets",
        link: "/writing-workflows/secrets",
        collapsed: true,
        items: [
          { text: "Overview", link: "/writing-workflows/secrets" },
          { text: "Dotenv Loading", link: "/writing-workflows/secrets/dotenv" },
          { text: "Env Provider", link: "/writing-workflows/secrets/env-provider" },
          { text: "File Provider", link: "/writing-workflows/secrets/file-provider" },
          { text: "Vault Provider", link: "/writing-workflows/secrets/vault-provider" },
          { text: "Kubernetes Provider", link: "/writing-workflows/secrets/kubernetes-provider" },
          { text: "AWS Provider", link: "/writing-workflows/secrets/aws-provider" },
          { text: "GCP Provider", link: "/writing-workflows/secrets/gcp-provider" },
          { text: "Azure Provider", link: "/writing-workflows/secrets/azure-provider" },
          { text: "Alibaba Provider", link: "/writing-workflows/secrets/alibaba-provider" },
        ],
      },
      {
        text: "Connections",
        link: "/features/connections/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/features/connections/" },
          { text: "OAuth 2.0 Servers", link: "/features/connections/oauth2" },
          { text: "MCP Servers", link: "/features/connections/mcp-servers" },
          { text: "Model Connections", link: "/features/connections/models" },
          { text: "Use in Steps", link: "/features/connections/steps" },
          { text: "Mail and Notifications", link: "/features/connections/mail" },
          { text: "Move From oauth Blocks", link: "/features/connections/import" },
          { text: "Author DAGs", link: "/features/connections/authoring" },
          { text: "Security and Workers", link: "/features/connections/security" },
        ],
      },
      {
        text: "Reference",
        collapsed: true,
        items: [
          { text: "YAML Specification", link: "/writing-workflows/yaml-specification" },
        ],
      },
    ],
  },
  {
    text: "Examples",
    items: [
      { text: "Overview", link: "/writing-workflows/examples" },
      { text: "Building Blocks", link: "/writing-workflows/examples/basic" },
      { text: "Control Flow", link: "/writing-workflows/examples/control-flow" },
      { text: "Reliability", link: "/writing-workflows/examples/reliability" },
      { text: "Data & Variables", link: "/writing-workflows/examples/data-variables" },
      { text: "Scripts & Runtime", link: "/writing-workflows/examples/scripts-runtime" },
      { text: "Actions & Integrations", link: "/writing-workflows/examples/actions-integrations" },
      { text: "Scheduling & Queues", link: "/writing-workflows/examples/scheduling-queues" },
      { text: "Operations", link: "/writing-workflows/examples/operations" },
      { text: "Testing", link: "/writing-workflows/examples/testing" },
      {
        text: "AI Examples",
        link: "/writing-workflows/examples/ai",
        collapsed: true,
        items: [
          { text: "Agent DAG", link: "/writing-workflows/examples/agent" },
          { text: "Chat & LLM", link: "/writing-workflows/examples/ai" },
          { text: "Harness Run", link: "/writing-workflows/examples/harness-run" },
        ],
      },
    ],
  },
  {
    text: "Actions",
    items: [
      { text: "Overview", link: "/step-types/" },
      {
        text: "Built-in Actions",
        collapsed: false,
        items: [
          {
            text: "Execution",
            collapsed: true,
            items: [
              { text: "Shell", link: "/step-types/shell" },
              { text: "Shell (macOS / Linux)", link: "/step-types/shell-unix" },
              { text: "Shell (Windows)", link: "/step-types/shell-windows" },
              { text: "Docker", link: "/step-types/docker" },
              { text: "Kubernetes", link: "/step-types/kubernetes" },
              { text: "Wait", link: "/step-types/wait" },
              { text: "Human Task", link: "/writing-workflows/human-tasks" },
              { text: "Router", link: "/step-types/router" },
              { text: "Decision", link: "/step-types/decision" },
              { text: "Log", link: "/step-types/log" },
            ],
          },
          {
            text: "Data & Files",
            collapsed: true,
            items: [
              { text: "Data", link: "/step-types/data" },
              { text: "JavaScript", link: "/step-types/js" },
              { text: "Outputs", link: "/step-types/outputs" },
              { text: "Artifact", link: "/step-types/artifact" },
              { text: "File", link: "/step-types/file" },
              { text: "Archive", link: "/step-types/archive" },
              { text: "XLSX", link: "/step-types/xlsx" },
              { text: "Template", link: "/step-types/template" },
            ],
          },
          {
            text: "Integrations",
            collapsed: true,
            items: [
              { text: "HTTP", link: "/step-types/http" },
              { text: "MCP Call", link: "/step-types/mcp" },
              { text: "A2A", link: "/step-types/a2a" },
              { text: "Mail", link: "/step-types/mail" },
              { text: "Mailbox", link: "/step-types/mailbox" },
              { text: "SSH", link: "/step-types/ssh" },
              { text: "SFTP", link: "/step-types/sftp" },
              { text: "Git", link: "/step-types/git" },
              { text: "S3", link: "/step-types/s3" },
              { text: "Redis", link: "/step-types/redis" },
              { text: "JQ", link: "/step-types/jq" },
            ],
          },
          { text: "Coding Agents", link: "/step-types/harness/" },
          { text: "LLM API", link: "/step-types/llm/" },
          {
            text: "Browser",
            link: "/step-types/browser",
            collapsed: true,
            items: [
              { text: "Overview", link: "/step-types/browser" },
              { text: "Reference", link: "/step-types/browser-reference" },
            ],
          },
          {
            text: "Computer",
            link: "/step-types/computer",
            collapsed: true,
            items: [
              { text: "Overview", link: "/step-types/computer" },
              { text: "Reference", link: "/step-types/computer-reference" },
            ],
          },
          {
            text: "SQL",
            link: "/step-types/sql/",
            collapsed: true,
            items: [
              { text: "Overview", link: "/step-types/sql/" },
              { text: "PostgreSQL", link: "/step-types/sql/postgresql" },
              { text: "SQLite", link: "/step-types/sql/sqlite" },
              { text: "DuckDB", link: "/step-types/sql/duckdb" },
              { text: "ClickHouse", link: "/step-types/sql/clickhouse" },
            ],
          },
        ],
      },
      {
        text: "Reusable Actions",
        link: "/dagu-actions/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/dagu-actions/" },
          {
            text: "Official Actions",
            link: "/dagu-actions/official",
            collapsed: true,
            items: [
              { text: "Overview", link: "/dagu-actions/official" },
              { text: "Node Script", link: "/dagu-actions/official/node-script" },
              { text: "Python Script", link: "/dagu-actions/official/python-script" },
              { text: "dbt", link: "/dagu-actions/official/dbt" },
              { text: "DuckDB", link: "/dagu-actions/official/duckdb" },
              { text: "FFmpeg", link: "/dagu-actions/official/ffmpeg" },
              { text: "GitHub CLI", link: "/dagu-actions/official/github-cli" },
              { text: "Rclone", link: "/dagu-actions/official/rclone" },
            ],
          },
          { text: "Third-Party Actions", link: "/dagu-actions/third-party" },
          { text: "Custom Actions", link: "/dagu-actions/custom" },
          { text: "Action Package Execution", link: "/dagu-actions/execution-model" },
        ],
      },
    ],
  },
  {
    text: "Operations",
    items: [
      { text: "Overview", link: "/server-admin/" },
        {
        text: "Configuration",
        link: "/server-admin/configuration",
        collapsed: true,
        items: [
          { text: "Overview", link: "/server-admin/configuration" },
          { text: "Server", link: "/server-admin/server" },
          { text: "Base Configuration", link: "/server-admin/base-config" },
          { text: "Queues", link: "/server-admin/queues" },
          { text: "Git Sync", link: "/server-admin/git-sync" },
          { text: "Reference", link: "/server-admin/reference" },
        ],
      },
      { text: "Backup and Restore", link: "/server-admin/backup-restore" },
      { text: "Delete Old Runs", link: "/server-admin/delete-old-runs" },
      {
        text: "Upgrade",
        link: "/server-admin/upgrades",
        collapsed: true,
        items: [
          { text: "Overview", link: "/server-admin/upgrades" },
          { text: "Upgrade to v3.0", link: "/server-admin/upgrade-to-v3" },
          { text: "From the UI", link: "/server-admin/upgrade-from-ui" },
          { text: "Pre-Releases", link: "/server-admin/upgrade-pre-releases" },
          { text: "Roll Back", link: "/server-admin/upgrade-roll-back" },
        ],
      },
      { text: "High Availability", link: "/server-admin/deployment/high-availability" },
      { text: "Multi-Environment", link: "/server-admin/deployment/multi-environment" },
      {
        text: "Remote Nodes",
        link: "/server-admin/remote-nodes",
        collapsed: true,
        items: [
          { text: "Overview", link: "/server-admin/remote-nodes" },
          { text: "Authentication", link: "/server-admin/authentication/remote-nodes" },
        ],
      },
      { text: "Verify Releases", link: "/server-admin/verify-releases" },
      { text: "Troubleshooting", link: "/server-admin/troubleshooting" },
    ],
  },
  {
    text: "Distributed Execution",
    items: [
      { text: "Overview", link: "/server-admin/distributed/" },
      { text: "Add and Remove Workers", link: "/server-admin/distributed/workers/add-and-remove" },
      { text: "Worker Labels", link: "/server-admin/distributed/worker-labels" },
      { text: "Worker Health", link: "/server-admin/distributed/workers/" },
      { text: "Docker and Kubernetes Workers", link: "/server-admin/distributed/workers/shared-nothing" },
      { text: "Network Setup", link: "/server-admin/distributed/networking" },
      { text: "Transport Security", link: "/server-admin/distributed/transport-security" },
      { text: "Certificates", link: "/server-admin/distributed/certificates" },
      { text: "Fix Worker Connections", link: "/server-admin/distributed/troubleshooting" },
    ],
  },
  {
    text: "Observability",
    items: [
      { text: "Overview", link: "/server-admin/observability" },
      { text: "Logs", link: "/server-admin/logs" },
      { text: "Metrics (Prometheus)", link: "/server-admin/prometheus-metrics" },
      { text: "Traces (OpenTelemetry)", link: "/server-admin/opentelemetry" },
      { text: "Test Traces Locally", link: "/server-admin/opentelemetry-testing" },
    ],
  },
  {
    text: "Users and Access",
    items: [
      { text: "Overview", link: "/server-admin/authentication/" },
      { text: "Users and Roles", link: "/server-admin/authentication/builtin" },
      { text: "User Management", link: "/server-admin/authentication/user-management" },
      { text: "API Keys", link: "/server-admin/authentication/api-keys" },
      { text: "Service Accounts", link: "/server-admin/authentication/service-accounts" },
      {
        text: "Single Sign-On",
        link: "/server-admin/authentication/oidc",
        collapsed: true,
        items: [
          { text: "OIDC", link: "/server-admin/authentication/oidc" },
          { text: "Google", link: "/server-admin/authentication/oidc-google" },
          { text: "Auth0", link: "/server-admin/authentication/oidc-auth0" },
          { text: "Okta", link: "/server-admin/authentication/oidc-okta" },
          { text: "Entra ID", link: "/server-admin/authentication/oidc-entra" },
          { text: "Keycloak", link: "/server-admin/authentication/oidc-keycloak" },
          { text: "Namespace Access", link: "/server-admin/authentication/oidc-workspace-access" },
          { text: "Test Namespace Access", link: "/server-admin/authentication/oidc-workspace-access-keycloak" },
          { text: "Proxy", link: "/server-admin/authentication/proxy" },
        ],
      },
      { text: "Basic Auth", link: "/server-admin/authentication/basic" },
      { text: "External Authorization", link: "/server-admin/authentication/external-authorization" },
      {
        text: "Multi-Tenancy",
        link: "/server-admin/multi-tenancy/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/server-admin/multi-tenancy/" },
          { text: "Namespaces", link: "/server-admin/namespaces" },
          { text: "Teams", link: "/server-admin/multi-tenancy/teams" },
          { text: "Run-Only Tenants", link: "/server-admin/multi-tenancy/run-only" },
          { text: "A Server per Customer", link: "/server-admin/multi-tenancy/customers" },
          { text: "Model Accounts", link: "/server-admin/multi-tenancy/model-accounts" },
          { text: "Isolation", link: "/server-admin/multi-tenancy/isolation" },
        ],
      },
    ],
  },
  {
    text: "AI",
    items: [
      { text: "Overview", link: "/ai/" },
      { text: "Quickstart", link: "/getting-started/quickstart-ai" },
      {
        text: "Coding Agents",
        link: "/step-types/harness/",
        collapsed: true,
        items: harnessItems,
      },
      {
        text: "LLM API",
        link: "/step-types/llm/",
        collapsed: true,
        items: llmItems,
      },
      {
        text: "Sandbox",
        link: "/writing-workflows/sandbox/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/writing-workflows/sandbox/" },
          { text: "Quickstart", link: "/writing-workflows/sandbox/quickstart" },
          {
            text: "Use",
            items: [
              { text: "Agents in a Sandbox", link: "/writing-workflows/sandbox/agents" },
              { text: "Git", link: "/writing-workflows/sandbox/git" },
              { text: "Images", link: "/writing-workflows/sandbox/images" },
              { text: "Install Tools", link: "/writing-workflows/sandbox/tools" },
              { text: "Share and Reuse", link: "/writing-workflows/sandbox/reuse" },
              { text: "Files", link: "/writing-workflows/sandbox/files" },
              { text: "Network", link: "/writing-workflows/sandbox/network" },
              { text: "CPU, Memory, and Disk", link: "/writing-workflows/sandbox/resources" },
            ],
          },
          {
            text: "Understand",
            items: [
              { text: "Architecture", link: "/writing-workflows/sandbox/architecture" },
              { text: "Security Model", link: "/writing-workflows/sandbox/security" },
              { text: "Platforms and Compatibility", link: "/writing-workflows/sandbox/compatibility" },
            ],
          },
          {
            text: "Operate",
            items: [
              { text: "Sandboxes on Workers", link: "/writing-workflows/sandbox/workers" },
              { text: "Manage Sandboxes", link: "/writing-workflows/sandbox/manage" },
            ],
          },
          { text: "Reference", link: "/writing-workflows/sandbox/reference" },
        ],
      },
      {
        text: "Skills",
        link: "/features/skills/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/features/skills/" },
          { text: "Write a Skill", link: "/features/skills/write" },
          { text: "Add and Manage", link: "/features/skills/manage" },
          { text: "Use in Steps", link: "/features/skills/use" },
          { text: "Reference", link: "/features/skills/reference" },
        ],
      },
      {
        text: "A2A",
        link: "/ai/a2a/",
        collapsed: true,
        items: [
          { text: "Overview", link: "/ai/a2a/" },
          { text: "Publish a Workflow", link: "/ai/a2a/publish" },
          { text: "Messages and Tasks", link: "/ai/a2a/tasks" },
          { text: "Call From Another Server", link: "/ai/a2a/call" },
          { text: "Manage Agents", link: "/ai/a2a/manage" },
          { text: "Reference", link: "/ai/a2a/reference" },
        ],
      },
      {
        text: "Design Patterns",
        link: "/ai/loops/",
        collapsed: false,
        items: [
          { text: "Agent Loops", link: "/ai/loops/" },
          { text: "Open Loops", link: "/ai/loops/open-loop" },
          { text: "Closed Loops", link: "/ai/loops/closed-loop" },
          { text: "Inner Loops", link: "/ai/loops/inner-loop" },
          { text: "Outer Loops", link: "/ai/loops/outer-loop" },
          { text: "Background Loops", link: "/ai/loops/background-loop" },
        ],
      },
    ],
  },
  {
    text: "Dagu Cloud",
    items: [
      { text: "Overview", link: "/overview/dagu-cloud" },
      {
        text: "Servers",
        link: "/overview/console-servers",
        collapsed: true,
        items: [
          { text: "Overview", link: "/overview/console-servers" },
          { text: "Connect", link: "/overview/console-connect" },
          { text: "Manage", link: "/overview/console-servers-manage" },
        ],
      },
      {
        text: "Monitoring",
        link: "/overview/console-monitoring",
        collapsed: true,
        items: [
          { text: "Overview", link: "/overview/console-monitoring" },
          { text: "Alerts and Email", link: "/overview/console-monitoring-alerts" },
          { text: "Console Pages", link: "/overview/console-monitoring-pages" },
          { text: "Job Runs", link: "/overview/console-job-runs" },
        ],
      },
      { text: "Remote MCP", link: "/mcp/dagu-cloud" },
      { text: "Manage Runs", link: "/overview/console-manage-runs" },
      {
        text: "Workload Identity (Beta)",
        link: "/features/identity/",
        collapsed: true,
        items: [
          {
            text: "Get Started",
            items: [
              { text: "Overview", link: "/features/identity/" },
              { text: "Web UI", link: "/features/identity/web-ui" },
              { text: "AWS", link: "/features/identity/aws" },
              { text: "Google Cloud", link: "/features/identity/google-cloud" },
              { text: "Azure", link: "/features/identity/azure" },
              { text: "HashiCorp Vault", link: "/features/identity/vault" },
              { text: "Other OIDC Services", link: "/features/identity/oidc" },
              { text: "Replace Access Keys", link: "/features/identity/access-keys" },
            ],
          },
          {
            text: "Approve",
            items: [
              { text: "Security Model", link: "/features/identity/security" },
              { text: "Architecture", link: "/features/identity/architecture" },
              { text: "Trust Policies", link: "/features/identity/trust-policies" },
              { text: "Verify a Token", link: "/features/identity/verify" },
            ],
          },
          {
            text: "Operate",
            items: [
              { text: "Runbooks", link: "/features/identity/operate" },
              { text: "Troubleshooting", link: "/features/identity/troubleshooting" },
            ],
          },
          { text: "Reference", link: "/features/identity/reference" },
        ],
      },
      { text: "Members", link: "/overview/console-members" },
      { text: "Audit Logs", link: "/overview/console-audit-logs" },
      { text: "Account", link: "/overview/console-account" },
      { text: "Plans and Licenses", link: "/overview/self-host-license" },
      { text: "Licensing FAQ", link: "/overview/licensing-faq" },
    ],
  },
  {
    text: "Embedding",
    items: [
      { text: "Go API", link: "/embedding/go-api" },
      { text: "Licensing", link: "/embedding/licensing" },
    ],
  },
  {
    text: "Community",
    items: [
      { text: "Contributing", link: "/overview/contributing" },
      { text: "Credits", link: "/overview/credits" },
      { text: "Changelog", link: "/overview/changelog" },
      { text: "Support Policy", link: "/server-admin/support-policy" },
    ],
  },
];

// "Kiln" code theme — phosphor amber keys, signal-green strings, violet
// functions on an ink panel. Used for both light and dark modes.
const kilnCodeTheme = {
  name: "kiln-ink",
  type: "dark",
  colors: {
    "editor.background": "#08090e",
    "editor.foreground": "#dddcd4",
  },
  settings: [
    { settings: { background: "#08090e", foreground: "#dddcd4" } },
    {
      scope: ["comment", "punctuation.definition.comment"],
      settings: { foreground: "#62656f" },
    },
    {
      scope: [
        "string",
        "string.quoted",
        "punctuation.definition.string",
        "markup.inline.raw",
      ],
      settings: { foreground: "#8fd9a8" },
    },
    {
      scope: [
        "keyword",
        "storage.type",
        "storage.modifier",
        "entity.name.tag",
        "support.type.property-name",
        "keyword.operator.assignment",
      ],
      settings: { foreground: "#e2a566" },
    },
    {
      scope: [
        "constant.numeric",
        "constant.language",
        "constant.character.escape",
        "keyword.other.unit",
      ],
      settings: { foreground: "#d8b4fe" },
    },
    {
      scope: [
        "entity.name.function",
        "support.function",
        "meta.function-call.generic",
      ],
      settings: { foreground: "#a89ff8" },
    },
    {
      scope: ["variable", "variable.other", "variable.parameter"],
      settings: { foreground: "#dddcd4" },
    },
    {
      scope: ["variable.other.readwrite", "punctuation"],
      settings: { foreground: "#dddcd4" },
    },
    {
      scope: ["entity.name.type", "support.class", "support.type"],
      settings: { foreground: "#948af7" },
    },
    {
      scope: ["markup.heading"],
      settings: { foreground: "#e2a566" },
    },
    {
      scope: ["markup.bold"],
      settings: { fontStyle: "bold" },
    },
    {
      scope: ["markup.italic"],
      settings: { fontStyle: "italic" },
    },
  ],
};

// The tabs of the top bar. The side menu of a page lists only the sections of
// its tab. Every section of `fullSidebar` belongs to one tab.
const menuTabs = [
  {
    text: "Get Started",
    link: "/getting-started/quickstart",
    sections: ["Quickstart", "Installation", "Community"],
  },
  { text: "UI", link: "/overview/web-ui", sections: ["UI"] },
  {
    text: "Workflows",
    link: "/writing-workflows/",
    sections: ["Workflows", "Embedding"],
  },
  { text: "Actions", link: "/step-types/", sections: ["Actions"] },
  {
    text: "Examples",
    link: "/writing-workflows/examples",
    sections: ["Examples"],
  },
  { text: "AI", link: "/ai/", sections: ["AI", "MCP"] },
  {
    text: "Operations",
    link: "/server-admin/",
    sections: [
      "Operations",
      "Distributed Execution",
      "Observability",
      "Users and Access",
    ],
  },
  {
    text: "Dagu Cloud",
    link: "/overview/dagu-cloud",
    sections: ["Dagu Cloud"],
  },
];

// The theme builds the top bar and the side menus from this.
export const menu = buildMenu(menuTabs, fullSidebar);

// buildMenu returns the top bar, the side menus, and the menu of each path. A
// directory goes to the tab that lists most of its pages, and each page that
// only another tab lists gets a key of its own.
function buildMenu(tabs, sections) {
  const menus = tabs.map((tab) =>
    tab.sections.map((name) => {
      const section = sections.find((s) => s.text === name);
      if (!section) throw new Error(`Unknown menu section: ${name}`);
      // With several sections in a tab, only the one being read is open.
      return tab.sections.length > 1 ? { ...section, collapsed: true } : section;
    })
  );
  for (const { text } of sections) {
    if (!tabs.some((tab) => tab.sections.includes(text))) {
      throw new Error(`Menu section without a tab: ${text}`);
    }
  }

  const pageTabs = new Map();
  menus.forEach((menu, tab) => {
    for (const link of menu.flatMap(menuLinks)) {
      pageTabs.set(link, (pageTabs.get(link) ?? new Set()).add(tab));
    }
  });

  const counts = new Map();
  for (const [link, owners] of pageTabs) {
    const dir = link.replace(/[^/]*$/, "");
    const count = counts.get(dir) ?? tabs.map(() => 0);
    for (const tab of owners) count[tab]++;
    counts.set(dir, count);
  }

  // The first tab also serves pages that no section lists.
  const keyTabs = new Map([["/", 0]]);
  for (const [dir, count] of counts) {
    keyTabs.set(dir, count.indexOf(Math.max(...count)));
  }
  for (const [link, owners] of pageTabs) {
    if (owners.has(keyTabs.get(link.replace(/[^/]*$/, "")))) continue;
    keyTabs.set(link.replace(/\/$/, "/index") + ".md", [...owners][0]);
  }

  // VitePress takes the first matching key among those of the same depth, so
  // the longer key has to come first.
  const keys = [...keyTabs.keys()].sort((a, b) => b.length - a.length);

  // The path of a page as `activeMatch` sees it: no extension, no "index".
  const pattern = (key) =>
    key.endsWith(".md") ? key.slice(0, -3).replace(/\/index$/, "/") + "$" : key;

  // No section lists the home page, so its first section is opened here.
  const [first, ...rest] = menus[0];
  const home = [{ ...first, collapsed: false }, ...rest];

  return {
    menus: [...menus, home],
    keys: keys.map((key) => [key, key === "/" ? menus.length : keyTabs.get(key)]),
    nav: tabs.map(({ text, link }, tab) => ({
      text,
      link,
      activeMatch: keys
        .filter((key) => keyTabs.get(key) === tab)
        .map((key) => {
          const others = keys.filter(
            (k) => k !== key && k.startsWith(key) && keyTabs.get(k) !== tab
          );
          const except = others.map((k) => pattern(k).slice(key.length));
          return `^${pattern(key)}${except.length ? `(?!${except.join("|")})` : ""}`;
        })
        .join("|"),
    })),
  };
}

function menuLinks({ link, items = [] }) {
  const own = link?.startsWith("/") ? [link.replace(/#.*/, "")] : [];
  return [...own, ...items.flatMap(menuLinks)];
}

// Set while i18n/build-site.mjs builds one of the other languages.
const buildsLanguage = Boolean(process.env.DOCS_LANGUAGE);
// VitePress sets this for a build, and not for the dev server.
const buildsEnglish = process.env.NODE_ENV === "production" && !buildsLanguage;

if (!buildsLanguage) writeLanguages();

const locales = Object.fromEntries(
  Object.entries(liveLanguages).map(([code, { label, dir, description, text, ownTab }]) => {
    return [
      code,
      {
        label,
        lang: code,
        dir,
        link: `/${code}/`,
        description,
        themeConfig: {
          labels: savedLabels(code, menuLabels(menu)),
          ownTab,
          logoLink: `/${code}/`,
          outline: { level: [2, 3], label: text.onThisPage },
          docFooter: { prev: text.previous, next: text.next },
          lastUpdated: {
            text: text.updated,
            formatOptions: { dateStyle: "medium", timeStyle: "short" },
          },
          returnToTopLabel: text.top,
          sidebarMenuLabel: text.menu,
          darkModeSwitchLabel: text.appearance,
          langMenuLabel: text.language,
          copyMarkdown: text.copy,
          // These pages are generated, so the link opens what they come from.
          editLink: {
            pattern: ({ filePath }) => {
              const [, language, page] = filePath.match(/^([^/]+)\/(.*)\.md$/);
              const source = page.startsWith("enterprise/")
                ? `pages/${page}.md`
                : `texts/${page === "overview/index" ? "index" : page}.json`;
              return `https://github.com/dagucloud/docs/edit/main/i18n/${language}/${source}`;
            },
            text: text.edit,
          },
        },
      },
    ];
  })
);

const markdown = markdownPages({
  siteUrl,
  title: "Dagu",
  description: siteDescription,
  groups: [
    ...menuTabs.flatMap((tab) =>
      tab.sections.map((name) => ({
        title: name,
        links: menuLinks(fullSidebar.find((s) => s.text === name)),
      }))
    ),
    ...Object.values(liveLanguages)
      .filter(({ ownTab }) => ownTab)
      .map(({ ownTab, label }) => ({
        title: `${ownTab.text} (${label})`,
        links: ownTab.items.flatMap(menuLinks),
      })),
  ],
});

export default withMermaid(
  defineConfig({
    title: "Dagu",
    description: siteDescription,
    lang: "en-US",
    locales: {
      root: { label: "English", lang: "en-US" },
      ...locales,
    },
    lastUpdated: true,
    cleanUrls: true,
    // Headings stop below both header rows.
    scrollOffset: { selector: [".NavTabs", ".VPLocalNav"], padding: 70 },
    srcExclude: ["README.md", "i18n/**", "feature-request-*.md", "superpowers/**"]
      .concat(buildsEnglish ? Object.keys(liveLanguages).map((code) => `${code}/**`) : []),
    sitemap: {
      hostname: siteUrl,
      transformItems: withAlternates,
    },
    async buildEnd(config) {
      await markdown.buildEnd(config);
      if (buildsEnglish) await buildSites(config);
    },
    // The menus of every language would otherwise be part of every page.
    metaChunk: true,
    vite: {
      plugins: [markdown.vitePlugin, languageWatcher],
      // Adds mirrored rules for languages that read from right to left, and
      // leaves the other rules as they are.
      css: {
        postcss: {
          plugins: [postcssRTLCSS({ mode: "override", rtlPrefix: ':where([dir="rtl"])' })],
        },
      },
    },
    transformHead({ pageData }) {
      const url = canonicalUrl(pageData);
      const title = socialTitle(pageData);
      const description = pageData.frontmatter.description || siteDescription;
      return [
        ["link", { rel: "canonical", href: url }],
        ["link", { rel: "alternate", type: "text/markdown", href: markdownUrl(siteUrl, url) }],
        ["meta", { name: "description", content: description }],
        ["meta", { property: "og:title", content: title }],
        ["meta", { property: "og:description", content: description }],
        ["meta", { property: "og:type", content: "website" }],
        ["meta", { property: "og:url", content: url }],
        ["meta", { property: "og:site_name", content: "Dagu Documentation" }],
        ["meta", { property: "og:image", content: socialImage }],
        ["meta", { property: "og:image:secure_url", content: socialImage }],
        ["meta", { property: "og:image:type", content: "image/png" }],
        ["meta", { property: "og:image:width", content: "1200" }],
        ["meta", { property: "og:image:height", content: "630" }],
        ["meta", { property: "og:image:alt", content: "Dagu: built for teams whose main work is not orchestration" }],
        ["meta", { name: "twitter:card", content: "summary_large_image" }],
        ["meta", { name: "twitter:title", content: title }],
        ["meta", { name: "twitter:description", content: description }],
        ["meta", { name: "twitter:image", content: socialImage }],
        ["meta", { name: "twitter:image:alt", content: "Dagu: built for teams whose main work is not orchestration" }],
      ];
    },

    head: [
      ["link", { rel: "icon", type: "image/x-icon", href: "/favicon.ico" }],
      ["link", { rel: "shortcut icon", href: "/favicon.ico" }],
      ["link", { rel: "preconnect", href: "https://fonts.googleapis.com" }],
      [
        "link",
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossorigin: "",
        },
      ],
      [
        "link",
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap",
        },
      ],
      [
        "script",
        {},
        `
          // Set dark mode as default
          ;(function() {
            const userMode = localStorage.getItem('vitepress-theme-appearance')
            if (!userMode || userMode === 'auto') {
              localStorage.setItem('vitepress-theme-appearance', 'dark')
              document.documentElement.classList.add('dark')
            }
          })()
        `,
      ],
      [
        "script",
        {},
        `
          !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="capture identify alias people.set people.set_once set_config register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset isFeatureEnabled onFeatureFlags getFeatureFlag getFeatureFlagPayload reloadFeatureFlags group updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures getActiveMatchingSurveys getSurveys getNextSurveyStep onSessionId".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
          posthog.init('phc_MqwcYt09eiG9BYkwCMLbYwL4yqgtDoyZqYnLRb5IZuT', {
            api_host:'https://us.i.posthog.com',
            defaults: '2025-11-30'
          })
        `,
      ],
    ],

    themeConfig: {
      logo: { light: "/logo-light.png", dark: "/logo-dark.png" },
      siteTitle: "Dagu",
      logoLink: "https://docs.dagu.sh/",

      appearance: {
        defaultTheme: "dark",
      },

      outline: {
        level: [2, 3],
        label: "On this page",
      },

      menu,

      socialLinks: [
        { icon: "github", link: "https://github.com/dagucloud/dagu" },
        { icon: "x", link: "https://x.com/dagu_sh", ariaLabel: "X" },
      ],

      footer: {
        message: "Dagu is open source under the GNU General Public License v3.0.",
        copyright: "Copyright © 2024 Dagu Contributors",
      },

      search: {
        provider: "local",
        options: {
          locales: Object.fromEntries(
            Object.entries(liveLanguages).map(([code, { text }]) => [
              code,
              {
                translations: {
                  button: { buttonText: text.search, buttonAriaLabel: text.search },
                  modal: {
                    displayDetails: text.details,
                    resetButtonTitle: text.reset,
                    backButtonTitle: text.close,
                    noResultsText: text.none,
                    footer: { selectText: text.select, navigateText: text.navigate, closeText: text.close },
                  },
                },
              },
            ])
          ),
          miniSearch: {
            options: {
              // Japanese and Chinese have no spaces between words: a word is a
              // run of one script, and Chinese characters are paired.
              tokenize: (text) =>
                text.split(/[\n\r\p{Z}\p{P}]+/u).flatMap((word) =>
                  (word.match(/[\p{Script=Katakana}ー]+|\p{Script=Hiragana}+|\p{Script=Han}+|[^\p{Script=Katakana}ー\p{Script=Hiragana}\p{Script=Han}]+/gu) ?? [word]).flatMap((part) =>
                    /^\p{Script=Han}{3,}$/u.test(part)
                      ? Array.from({ length: part.length - 1 }, (_, i) => part.slice(i, i + 2))
                      : [part]
                  )
                ),
            },
            searchOptions: {
              // A page about the search term comes before sections of other
              // pages, and the many short sections of the API and CLI
              // references come last.
              boostDocument: (id, _term, section) => {
                if (section.titles.length === 0) return 3;
                return /^(\/[a-z]{2})?\/(web-ui\/api|getting-started\/cli)#/.test(id) ? 0.7 : 1;
              },
              // In a short word, tolerating a typo finds other words: "ssh"
              // for "sso".
              fuzzy: (term) => (term.length > 4 ? 0.2 : false),
            },
          },
        },
      },

      editLink: {
        pattern: "https://github.com/dagucloud/docs/edit/main/:path",
        text: "Edit this page on GitHub",
      },

      lastUpdated: {
        text: "Last updated",
        formatOptions: {
          dateStyle: "medium",
          timeStyle: "short",
        },
      },
    },

    markdown: {
      // Code is an ink panel in both modes — same warm token set on an
      // ink background, so light mode renders dark code blocks too.
      theme: {
        light: kilnCodeTheme,
        dark: kilnCodeTheme,
      },
      lineNumbers: true,
      config: (md) => {
        // Add issue links plugin
        md.use(issueLinksPlugin);
        md.use(themedImagesPlugin);

        // Commands and plain output are copied or skimmed, not read by line,
        // so they get no line numbers. A block can opt back in with
        // `:line-numbers`.
        const unnumberedLangs =
          /^(bash|sh|shell|zsh|console|powershell|pwsh|ps1|cmd|bat|text|txt|plaintext)?(\s|$)/;
        md.core.ruler.push("unnumbered_fences", (state) => {
          for (const token of state.tokens) {
            if (
              token.type === "fence" &&
              unnumberedLangs.test(token.info) &&
              !/:(no-)?line-numbers/.test(token.info)
            ) {
              token.info = token.info.trim()
                ? token.info.replace(/^(\S+)/, "$1:no-line-numbers")
                : "txt:no-line-numbers";
            }
          }
        });

        // Add custom link renderer to open external links in new tab
        const defaultLinkRender =
          md.renderer.rules.link_open ||
          function (tokens, idx, options, _env, self) {
            return self.renderToken(tokens, idx, options);
          };

        md.renderer.rules.link_open = function (
          tokens,
          idx,
          options,
          _env,
          self
        ) {
          const token = tokens[idx];
          const hrefIndex = token.attrIndex("href");
          if (hrefIndex >= 0) {
            const href = token.attrs[hrefIndex][1];
            if (
              href &&
              (href.startsWith("http://") || href.startsWith("https://"))
            ) {
              token.attrSet("target", "_blank");
              token.attrSet("rel", "noopener noreferrer");
            }
          }
          return defaultLinkRender(tokens, idx, options, _env, self);
        };
      },
    },

    // Mermaid plugin configuration
    mermaid: {
      theme: "base",
      // Measure labels with the same font the theme CSS applies to the
      // rendered SVG; a mismatch makes node boxes clip their text.
      fontFamily:
        '"Hanken Grotesk", ui-sans-serif, system-ui, sans-serif',
    },
    mermaidPlugin: {
      class: "mermaid my-class", // set additional css classes for parent container
    },
  })
);
