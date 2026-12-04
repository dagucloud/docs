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

`data.filter` reads values as a page wrote them, such as rows a [browser](/step-types/browser) or [computer](/step-types/computer) extract returns, so conditions need no parsing code:

```yaml
params:
  - MAX_PRICE: 70000000
  - AREAS: ""

steps:
  - id: keep
    action: data.filter
    with:
      from: json
      data:
        - {name: Tenma, price: "4,280万円", built: "1983年5月", address: 大阪市北区}
        - {name: Umeda, price: "1億2,000万円", built: "2008年1月", address: 大阪市北区}
        - {name: Juso, price: "3,200万円", built: "1979年3月", address: 大阪市淀川区}
        - {name: Tenroku, price: "価格未定", built: "昭和60年4月", address: 大阪市北区}
      where:
        price: {max: "${params.MAX_PRICE}"}
        built: {from: "1981-06"}
        address: {any: "${params.AREAS}"}
      sort: -price
      limit: 20
```

Only `Tenma` is kept: `Umeda` is over the price, `Juso` was built before June 1981, and `Tenroku` has no price that reads as a number. `AREAS` is empty, so `address` has no condition until the parameter is set. stderr shows:

```text
data.filter: kept 1 of 4 rows
data.filter: left out 1 rows whose price did not read as a number, such as "価格未定"
```

### Conditions

Each field takes one kind of condition. A row passes when every field's condition holds.

| Condition | The value reads as | Holds when |
| --- | --- | --- |
| `min`, `max` | The first number in it, with 万 and 億 applied, commas dropped, and full-width digits folded. `4,280万円` reads as `42800000`, and `徒歩4分` as `4`. | The number is within the bounds, inclusive. |
| `from`, `to` | The first date in it: `2026/11/12`, `2026-11-12`, `1983年5月`, a Japanese era date such as `昭和58年5月`, or a year. | The date is within the bounds, inclusive at the precision written. `to: 2025-03` runs to the end of March. |
| `within` | A date, as for `from` and `to`. | The date is at most that many days before the day the step runs: `7d`, `2w`, or `7`. |
| `is` | Text, with full-width letters and digits folded. | The text equals the value. |
| `any` | Text, as for `is`. | The text contains one of the words. |
| `none` | Text, as for `is`. | The text contains none of the words. |

- A row whose value does not read as its condition's kind is left out, and stderr reports how many such rows each field left out, with one example value.
- A bound that is empty, null, or an empty list sets no limit. A field whose bounds are all empty has no condition, so a parameter that defaults to `""` filters nothing until it is set.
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

Every field accepts references such as `${params.name}` and `${steps.id.outputs.name}`.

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
