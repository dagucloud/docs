---
description: Render Go text/template text from structured data with template.render, writing config files, reports, or messages to stdout or a file.
---

# Template

`action: template.render` renders a Go [`text/template`](https://pkg.go.dev/text/template) with structured data and writes the result to stdout or a file. Use it to generate configuration files, reports, and messages without a shell or a separate templating tool.

For one line of text with a few references, [`log.write`](/step-types/log) or a `run:` step is simpler.

```mermaid
flowchart LR
  D["with.data<br/>references resolved"] --> E["Go text/template"]
  T["with.template<br/>used as written"] --> E
  E --> O["stdout, or<br/>with.output file"]
```

<div v-pre>

## Basic Usage

```yaml
steps:
  - id: render
    action: template.render
    with:
      template: |
        Hello, {{ .name }}!
        You have {{ .count }} new reports.
      data:
        name: Ada
        count: 3
```

stdout:

```text
Hello, Ada!
You have 3 new reports.
```

Data is addressed through the dot: `{{ .name }}`. A bare `{{ name }}` is a function call, and `dagu validate` adds a hint when the name is a `data` key.

## Pass Workflow Values

Dagu resolves references in `data`, but never in the template text. Put workflow values in `data` and read them in the template:

```yaml
env:
  - REGION: eu-west-1

steps:
  - id: version
    run: printf 'version=%s\n' 1.4.2 >> "$DAGU_OUTPUT_FILE"
    outputs:
      - name: version

  - id: render
    action: template.render
    with:
      template: "Deploying {{ .version }} to {{ .region }}"
      data:
        version: ${steps.version.outputs.version}
        region: ${env.REGION}
```

Because the template is used as written, it can emit `${...}`, `$VAR`, and backticks as plain text, for example to generate a shell script or another workflow:

```yaml
steps:
  - id: script
    action: template.render
    with:
      template: |
        export TARGET=${TARGET:-{{ .default_target }}}
        echo "deploying to $TARGET"
      data:
        default_target: staging
```

The output keeps `${TARGET:-staging}` for the shell to expand later. The template has no access to the environment: `{{ env "NAME" }}` is not available.

## Write to a File

```yaml
steps:
  - id: render_config
    action: template.render
    working_dir: /opt/app
    with:
      template: |
        listen: {{ .port }}
        upstreams:
        {{- range .upstreams }}
          - {{ . }}
        {{- end }}
      data:
        port: 8080
        upstreams: [10.0.0.11, 10.0.0.12]
      output: config/app.yaml
```

The step writes `/opt/app/config/app.yaml` and nothing to stdout.

- A relative `output` resolves against the step working directory. Missing parent directories are created.
- The file is replaced through a temporary file with mode `0600`. An existing file is overwritten.
- `with.output` is a file path. The step-level `output: NAME` captures stdout into a variable and has nothing to capture here.

## Load the Template at Run Time

`template_ref` takes the template text from one reference, such as a parameter, an environment variable, or an earlier output:

```yaml
params:
  - template: "Hello, {{ .name }}!"

steps:
  - id: render
    action: template.render
    with:
      template_ref: ${params.template}
      data:
        name: Alice
```

- The value must be exactly one reference, such as `${params.template}` or `${steps.fetch.outputs.body}`. Mixed text is rejected.
- The reference resolves once. `${env.OTHER}` inside the loaded text stays literal.
- The loaded text is parsed when the step runs, so its syntax errors fail the step instead of validation.

## Optional Keys and Defaults

Templates run with `missingkey=error`: a key that is not in `data` fails the step with `map has no entry for key`. `default` cannot help, because `{{ .name }}` fails before `default` runs. Read optional keys with `get`:

```yaml
steps:
  - id: render
    action: template.render
    with:
      template: |
        app={{ .app.name | lower | replace " " "-" }}
        owner={{ get .app "owner" | default "unknown" }}
        domains={{ .app.domains | uniq | sortAlpha | join "," }}
      data:
        app:
          name: My Service
          domains: [api.example.com, api.example.com, app.example.com]
```

stdout:

```text
app=my-service
owner=unknown
domains=api.example.com,app.example.com
```

## Template Functions

Templates have the Go built-ins (`if`, `range`, `with`, `printf`, `index`, `len`, and others), the functions below, and most of [slim-sprig](https://go-task.github.io/slim-sprig/). Functions that read the environment or the clock, use the network, or generate random values or keys are removed, so the same data always renders the same text.

These functions take the pipeline value as their last argument:

| Function | Call | Result |
| --- | --- | --- |
| `split` | `split sep s` | `s` split on `sep`, as a list of strings. |
| `join` | `join sep list` | The items of any list joined with `sep`. |
| `count` | `count v` | Length of a list, map, or string. |
| `add` | `add b a` | Integer `a + b`. `{{ 5 \| add 3 }}` is `8`. |
| `empty` | `empty v` | `true` for nil, `""`, or an empty list or map. |
| `upper`, `lower`, `trim` | `upper s` | Changed case, or surrounding whitespace removed. |
| `default` | `default def val` | `def` when `val` is empty, nil, or zero; otherwise `val`. |

```yaml
steps:
  - id: count_items
    action: template.render
    with:
      template: '{{ .csv | split "," | count }} items: {{ .csv | split "," | join "; " }}'
      data:
        csv: "x,y,z"
```

This prints `3 items: x; y; z`.

<a id="selected-slim-sprig-functions"></a>

::: details slim-sprig functions
These work as documented by [slim-sprig](https://go-task.github.io/slim-sprig/):

- Strings: `adler32sum`, `cat`, `contains`, `hasPrefix`, `hasSuffix`, `indent`, `nindent`, `plural`, `quote`, `repeat`, `replace`, `sha1sum`, `sha256sum`, `splitList`, `splitn`, `squote`, `substr`, `title`, `toString`, `toStrings`, `trimAll`, `trimPrefix`, `trimSuffix`, `trimall`, `trunc`, `hello`
- Numbers and conversion: `add1`, `atoi`, `biggest`, `ceil`, `div`, `float64`, `floor`, `int`, `int64`, `max`, `maxf`, `min`, `minf`, `mod`, `mul`, `round`, `seq`, `sub`, `toDecimal`, `until`, `untilStep`
- Defaults and JSON: `all`, `any`, `coalesce`, `compact`, `fromJson`, `mustCompact`, `mustFromJson`, `mustToJson`, `mustToPrettyJson`, `mustToRawJson`, `ternary`, `toJson`, `toPrettyJson`, `toRawJson`
- Reflection: `deepEqual`, `kindIs`, `kindOf`, `typeIs`, `typeIsLike`, `typeOf`
- Paths: `base`, `clean`, `dir`, `ext`, `isAbs`, `osBase`, `osClean`, `osDir`, `osExt`, `osIsAbs`
- Encoding: `b32dec`, `b32enc`, `b64dec`, `b64enc`
- Lists and dictionaries: `append`, `chunk`, `concat`, `dict`, `dig`, `first`, `get`, `has`, `hasKey`, `initial`, `keys`, `last`, `list`, `mustAppend`, `mustChunk`, `mustFirst`, `mustHas`, `mustInitial`, `mustLast`, `mustPrepend`, `mustPush`, `mustRest`, `mustReverse`, `mustSlice`, `mustUniq`, `mustWithout`, `omit`, `pick`, `pluck`, `prepend`, `push`, `rest`, `reverse`, `set`, `slice`, `sortAlpha`, `tuple`, `uniq`, `unset`, `values`, `without`
- Flow control: `fail`
- Regular expressions: `mustRegexFind`, `mustRegexFindAll`, `mustRegexMatch`, `mustRegexReplaceAll`, `mustRegexReplaceAllLiteral`, `mustRegexSplit`, `regexFind`, `regexFindAll`, `regexMatch`, `regexQuoteMeta`, `regexReplaceAll`, `regexReplaceAllLiteral`, `regexSplit`
- URLs: `urlJoin`, `urlParse`

slim-sprig's `split`, `join`, `add`, `empty`, `lower`, `upper`, `trim`, and `default` are replaced by the versions in the table above.
:::

::: details Removed functions
Using one of these is a template parse error:

- Environment: `env`, `expandenv`
- Network: `getHostByName`
- Time: `ago`, `date`, `dateInZone`, `dateModify`, `date_in_zone`, `date_modify`, `duration`, `durationRound`, `htmlDate`, `htmlDateInZone`, `mustDateModify`, `mustToDate`, `must_date_modify`, `now`, `toDate`, `unixEpoch`
- Keys and certificates: `buildCustomCert`, `derivePassword`, `genCA`, `genPrivateKey`, `genSelfSignedCert`, `genSignedCert`
- Random values: `randAlpha`, `randAlphaNum`, `randAscii`, `randBytes`, `randInt`, `randNumeric`, `randString`, `uuidv4`

To put a date in the output, pass it through `data`, for example from `${context.run.scheduled_at}`.
:::

## Configuration

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `template` | One of `template`, `template_ref` | | Template text, used as written. |
| `template_ref` | One of `template`, `template_ref` | | One reference whose value is the template text. |
| `data` | No | Empty | Values available as `{{ .key }}`. Strings, numbers, lists, and nested maps. References resolve first. |
| `output` | No | stdout | File to write instead of stdout. |

## Output

- **stdout**: the rendered text, exactly as the template produces it, unless `output` is set.
- **File**: with `output`, the rendered text, and nothing on stdout.
- A parse or missing-key error writes nothing.

## Errors

Validation rejects the step before the run starts when:

- Neither or both of `template` and `template_ref` are set: `requires exactly one of with.template or with.template_ref`.
- `template_ref` is not one complete reference: `must be one complete scoped value reference`.
- `template` has invalid syntax or uses a removed function: `template: parse error`.
- `with` has an unknown field, with a suggestion such as `did you mean "data" instead of "datas"?`.

These fail when the step runs:

- A key missing from `data`: `map has no entry for key`.
- A `template_ref` text with invalid syntax: `template: parse error`.
- A `template_ref` that resolves to an empty string, or an `output` file that cannot be written.

</div>
