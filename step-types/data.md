---
description: Convert small values between JSON, YAML, CSV, TSV, and text, pick one value by path, and filter rows with data.convert, data.pick, and data.filter.
---

# Data

The data actions convert, select, and filter small structured values without a shell or an external tool. Each writes its result to stdout.

| Action | Does | Required fields |
| --- | --- | --- |
| `data.convert` | Convert between JSON, YAML, CSV, TSV, and text | `from`, `to`, `data` or `input` |
| `data.pick` | Write one value selected by a path | `from`, `select`, `data` or `input` |
| `data.filter` | Keep the rows that meet conditions, then sort and limit them | `from`, `where`, `data` or `input` |

Use [`jq.filter`](/step-types/jq) for jq programs that return several results or reshape data, and [`js.run`](/step-types/js) for custom logic. For large CSV files, use `postgres.import`, `sqlite.import`, or the [`duckdb@v1` action](/step-types/sql/duckdb).

## Basic Usage

```yaml
steps:
  - id: users_json
    action: data.convert
    with:
      from: csv
      to: json
      data: |
        name,age
        Alice,30
        Bob,25
```

stdout:

```json
[
  {
    "age": "30",
    "name": "Alice"
  },
  {
    "age": "25",
    "name": "Bob"
  }
]
```

CSV cells are always strings. Object keys are written in sorted order.

## Read Input

`data` holds the value inline: a YAML value, or a string in the `from` format. `input` reads a file instead; a relative path resolves against the step working directory. Set one of them.

To read what an earlier step printed, pass its stdout file:

```yaml
steps:
  - id: users_json
    action: data.convert
    with:
      from: csv
      to: json
      data: |
        name,age
        Alice,30

  - id: first_user
    depends: users_json
    action: data.pick
    with:
      from: json
      input: ${users_json.stdout}
      select: .[0].name
      raw: true
```

`first_user` writes `Alice`.

## Convert CSV and TSV

A header row becomes object keys. For headerless input, name the columns, or get an array of arrays:

```yaml
steps:
  - id: users
    action: data.convert
    with:
      from: csv
      to: json
      has_header: false
      columns: [name, age]
      data: |
        Alice,30
        Bob,25
```

For CSV or TSV output, the input must be a list of objects or a list of arrays. `columns` sets the column order; without it, columns are sorted by name:

```yaml
steps:
  - id: report
    action: data.convert
    with:
      from: yaml
      to: csv
      columns: [name, role]
      data:
        - {name: Alice, role: admin}
        - {name: Bob, role: viewer}
```

```csv
name,role
Alice,admin
Bob,viewer
```

`delimiter` replaces the default `,` (CSV) or tab (TSV) with another single character, for input and output. `headers: false` leaves the header row out of the output.

With `text`, strings pass through unchanged, null becomes empty, and other values are written as JSON. Text output adds no trailing newline.

## Pick a Value

`select` is a jq path such as `.spec.containers[0].image`. With `raw: true`, a string is written without quotes:

```yaml
steps:
  - id: image
    action: data.pick
    with:
      from: yaml
      select: .spec.containers[0].image
      raw: true
      data:
        spec:
          containers:
            - image: nginx:1.27
    output: IMAGE
```

The step writes `nginx:1.27`, and `output: IMAGE` stores it for later steps as `$IMAGE`.

- Without `raw`, the value is written as JSON, or in `to`. `raw` and `to` cannot be combined.
- With `raw`, a null result writes an empty line; objects and lists are written as JSON.
- `select` accepts any jq expression, but only its first result is written. Use [`jq.filter`](/step-types/jq) for expressions that return several results.

## Filter Rows {#filtering-rows}

`data.filter` keeps the rows of a list that meet your conditions. It finds the number or date inside a text, so `$1,850 per month` counts as 1850 and needs no parsing code. Rows can come from a CSV file, an API, or a [browser](/step-types/browser) or [computer](/step-types/computer) step that reads a page:

```yaml
params:
  - MAX_RENT: 2000
  - AREAS: ""

steps:
  - id: keep
    action: data.filter
    with:
      from: json
      data:
        - {name: Oak Street, rent: "$1,850 per month", listed: "2026-11-12", area: North}
        - {name: Mill Road, rent: "$2,400 per month", listed: "2026-11-20", area: North}
        - {name: Hill Lane, rent: "$1,600 per month", listed: "2026-08-03", area: South}
        - {name: Park Row, rent: "On request", listed: "2026-12-01", area: North}
      where:
        rent: {max: "${params.MAX_RENT}"}
        listed: {from: "2026-10"}
        area: {any: "${params.AREAS}"}
      sort: -rent
      limit: 20
```

Only `Oak Street` is kept. `Mill Road` costs too much, `Hill Lane` was listed before October 2026, and `Park Row` has no rent that reads as a number. `AREAS` is empty, so `area` has no condition until the parameter is set. stderr shows:

```text
data.filter: kept 1 of 4 rows
data.filter: left out 1 rows whose rent did not read as a number, such as "On request"
```

### Conditions

Each field takes one kind of condition. A row passes when every field's condition holds.

| Condition | The value reads as | Holds when |
| --- | --- | --- |
| `min`, `max` | The first number in it. Commas are dropped, full-width digits count as normal ones, and the Japanese units 千 (thousand), 万 (ten thousand), and 億 (hundred million) multiply it: `4,280万円` reads as `42800000`, and `徒歩4分` as `4`. | The number is within the bounds, inclusive. |
| `from`, `to` | The first date in it: `2026/11/12`, `2026-11-12`, `1983年5月`, a Japanese era date such as `昭和58年5月`, or a year. | The date is within the bounds, inclusive at the precision written. `to: 2025-03` runs to the end of March. |
| `within` | A date, as for `from` and `to`. | The date is at most that many days before the day the step runs: `7d`, `2w`, or `7`. |
| `is` | Text. Full-width letters and digits count as normal ones. | The text equals the value. |
| `any` | Text, as for `is`. | The text contains one of the words. |
| `none` | Text, as for `is`. | The text contains none of the words. |

- A row is left out when its value cannot be read as the number or date that the condition needs. stderr gives the count for each field, with one example value.
- A bound is the value after `min:`, `any:`, and so on. A bound that is empty, null, or an empty list sets no limit. A field whose bounds are all empty has no condition, so a parameter that defaults to `""` filters nothing until it is set.
- `any` and `none` take a list, or a text whose commas (`,` or `、`) separate the words: `北区,中央区` matches either.
- `select` picks the list of rows from an object input, such as `.items`.
- `sort` compares each field as its condition reads it, or else as the kind most of its values read as. Values that do not read as that kind come last in either direction.

## Configuration

| Field | Actions | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `from` | All | Yes | | Input format: `json`, `yaml`, `csv`, `tsv`, or `text`. |
| `to` | All | `convert` | `json` | Output format, same choices as `from`. |
| `data` | All | One of `data`, `input` | | Inline value. |
| `input` | All | One of `data`, `input` | | File to read. |
| `select` | `pick`, `filter` | `pick` | | jq path to the value (`pick`) or to the list of rows (`filter`). |
| `raw` | `pick` | No | `false` | Write a scalar without quotes or encoding. |
| `where` | `filter` | Yes | | Map of row field to its [condition](#conditions). |
| `sort` | `filter` | No | Input order | Field or list of fields. `-` before a field sorts it descending. |
| `limit` | `filter` | No | `0` | Most rows to keep after sorting. `0` keeps every row. |
| `has_header` | All | No | `true` | CSV or TSV input starts with a header row. |
| `columns` | All | No | | Column names for headerless input, or column order for CSV and TSV output. |
| `headers` | All | No | `true` | Write a header row in CSV or TSV output. |
| `delimiter` | All | No | `,` or tab | One character that separates CSV or TSV fields. |

`data`, `input`, `select`, `where`, `sort`, and `columns` accept references such as `${params.name}` and `${steps.id.outputs.name}`. Write the other fields as literal values; a reference there fails validation.

## Output

- **stdout**: the result in the output format. JSON is indented and ends with a newline; text adds none.
- **stderr**: `data.filter` writes its row counts. The other actions write nothing.
- Capture the result with `output: NAME`, or publish fields from it with [object-form `output`](/writing-workflows/outputs#object-form).

## Errors

Validation rejects the step before the run starts when:

- `from` is missing or unsupported, `to` is missing for `data.convert`, or a format is unsupported.
- Both or neither of `data` and `input` are set.
- `data.pick` has no `select`, or sets both `raw` and `to`.
- `delimiter` is not one character, or `with` has an unknown field.
- `data.filter` has no `where`, an unknown condition, a field with conditions of more than one kind, a bound that does not read as its kind, or a negative `limit`. The error names the field.

These fail when the step runs:

- Input that does not decode in the `from` format, such as malformed JSON, or an `input` file that cannot be read.
- CSV or TSV output from a value that is not a list of objects or arrays.
- A `data.pick` expression that is invalid or returns no result.
- `data.filter` input that is not a list of objects, or a `select` that matches nothing. A bound from a reference that does not read as its kind fails here too.
