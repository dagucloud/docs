---
description: Read, write, validate, and convert .xlsx workbooks with the xlsx actions, and write each row's result back to its row, with no Excel installed.
---

# XLSX

The `xlsx.*` actions read and write Excel workbooks. They work on any platform and need no Excel and no script. A typical use is a sheet that works as a to-do list: read the rows that are not done, act on each one, and write the result back to its row.

Use them for workbooks that people open and edit. For CSV, JSON, or YAML data, use [Data](/step-types/data). To copy or move a workbook as a file, use [File](/step-types/file).

| Action | Does |
| --- | --- |
| `xlsx.read` | Read the rows of a sheet, range, named range, or table as typed objects. |
| `xlsx.info` | Describe a workbook: its sheets, columns, tables, and named ranges. |
| `xlsx.list_sheets` | List the sheet names in order. |
| `xlsx.write` | Create a workbook, or replace or extend a sheet, from rows or a file. |
| `xlsx.append` | Add rows below the last used row. |
| `xlsx.update_rows` | Write columns back to rows found by a key column or row number. |
| `xlsx.validate` | Check a sheet against rules and publish every problem. |
| `xlsx.write_cells` | Fill named cells of a template. |
| `xlsx.sheet` | Add, copy, rename, or delete a sheet. |
| `xlsx.convert` | Export a sheet to CSV, JSON, or JSON Lines. |
| `xlsx.extract` | Read single fields from a form, such as a quote. A model finds the cells. |

## Basic Usage

This step reads the orders that have no status yet:

```yaml
working_dir: /data/orders

steps:
  - id: read
    action: xlsx.read
    with:
      path: orders.xlsx
      sheet: Orders
      where: {Status: ""}
```

The step log shows `Read 3 rows from orders.xlsx Orders!A1:C5`, and `${steps.read.outputs.rows}` holds the rows whose `Status` is empty:

```json
[
  {"Status": null, "_row": 2, "item": "Pen", "order_id": "A-1"},
  {"Status": null, "_row": 4, "item": "Pad", "order_id": "A-3"},
  {"Status": null, "_row": 5, "item": "Tape", "order_id": "A-4"}
]
```

Each row is an object with the headers as keys. `_row` is the number of the row in the sheet.

## Process Rows and Write Back {#quick-start}

Submit each order that has no status yet, then mark the rows that succeeded:

```mermaid
flowchart LR
  R["xlsx.read<br/>rows with empty Status"] --> F["foreach row<br/>http.request"]
  F -->|"results of items<br/>that succeeded"| U["xlsx.update_rows<br/>by order_id"]
  U -.->|"next run reads<br/>only unmarked rows"| R
```

```yaml
steps:
  - id: read
    action: xlsx.read
    with:
      path: ~/Inbox/orders.xlsx
      sheet: Orders
      where: {Status: ""}

  - id: each
    depends: read
    foreach:
      items: ${steps.read.outputs.rows}
      key: ${foreach.item.order_id}
      steps:
        - id: submit
          action: http.request
          with:
            method: POST
            url: https://erp.example.com/orders
            body: ${foreach.item}
            format: json
          output:
            status_code:
              from: stdout
              decode: json
              select: .status_code
      collect:
        order_id: ${foreach.item.order_id}
        status: ${steps.submit.outputs.status_code}
    output: RESULTS

  - id: mark
    depends: each
    action: xlsx.update_rows
    with:
      path: ~/Inbox/orders.xlsx
      sheet: Orders
      key: order_id
      rows: ${RESULTS}
      set:
        Status: status
      wait_for_unlock: 5m
```

- **`read`** gets the rows without a status.
- **`each`** sends one request for each row. `output` on `submit` takes the `status_code` from the JSON that `http.request` prints. `collect` builds an object with the order ID and this code for each row that succeeded, and `output: RESULTS` saves [the result of the `foreach`](/writing-workflows/control-flow#foreach).
- **`mark`** finds the row of each collected object by its `order_id`, and writes the code into the **Status** column. `wait_for_unlock` keeps trying while someone has the workbook open in Excel.

When one request fails, `each` is partially succeeded and `mark` still runs. The run then ends as partially succeeded too. The row of the failed request keeps an empty status, so the next run submits only that row.

In the run, select `each` and **View items** to see each row's result:

![Foreach items: A-3 failed with HTTP 500, A-1 and A-4 succeeded](/xlsx-foreach-items.png)

## Rules for Every Action

- **File type.** The workbook must be an `.xlsx` or `.xlsm` file. Save an older `.xls` file as `.xlsx` first.
- **Path.** A relative path starts at the working directory of the step. Each run has a new, empty one unless you set `working_dir`. An absolute path is used as written, and `~` is the home directory.
- **Password.** `password` opens a protected workbook.
- **What stays.** Saving keeps the charts, images, formatting, and formulas that the action does not change.
- **Outputs.** Each action has fixed outputs, which a later step reads as `${steps.<id>.outputs.<name>}`. [Output](#output) lists them. An xlsx step with its own `output:` or `outputs:` fails validation.

## Inspect a Workbook {#looking-at-a-workbook-first}

Before writing a workflow, check the sheets, headers, column types, and values:

```bash
dagu xlsx inspect orders.xlsx
dagu xlsx read orders.xlsx --sheet Orders --columns "Invoice No,Amount" --format json
```

`inspect` prints the outputs of `xlsx.info` and a few rows of each sheet. `read` prints the outputs of `xlsx.read`. Neither creates a run. Pass `-` as the path to read the workbook from stdin, up to 64 MiB. See the [CLI reference](/getting-started/cli#xlsx-inspect). MCP clients use the `dagu_read` tool's [`workbook` target](/mcp/tools#inspect-a-workbook).

After each column name, `inspect` prints a profile, a summary of its values:

```text
Columns: 状態 (string: 済, 未; 40 blank), 数量 (number; 1..250; 1 odd: D300 "未定")
```

Use the profile to write a [filter](#filtering-and-limits) with the exact text, such as `{状態: ""}` for rows that are not done. It also names the odd cells. They do not fit the type of their column, and fail a read that sets this type in `types`.

::: details Sheet and column profile fields
Each entry of `sheets` has `name`, `used_range`, `range`, `header_row`, `headers`, `types`, `row_count`, `columns`, `profile_truncated`, and `tables`, plus `hidden` for a hidden sheet and `hidden_rows` when data rows are hidden.

`types` and `columns` come from up to 5000 data rows; `profile_truncated` is `true` when the table has more. A column's type is the kind most of its cells hold: integers mixed with decimals are `number`, dates mixed with datetimes are `datetime`, and an empty column is `string`.

| Field | Meaning |
| --- | --- |
| `name`, `type` | The header and its entry in `types`. |
| `filled`, `blank` | Cells with a value, and cells that are empty or only white space. |
| `distinct` | Distinct values compared as trimmed text, counted up to 1000. |
| `values` | The distinct values in order of first appearance, when there are 12 or fewer and one repeats. Values over 40 characters are cut and end in `…`. |
| `min`, `max` | Lowest and highest number or date, for `integer`, `number`, `date`, and `datetime` columns. |
| `odd` | Cells the column's type cannot read, such as `未定` in a number column. |
| `odd_cells` | The first three odd cells as `{cell, text}`. |

Fields with nothing to report are absent. Each sheet lists its first 20 read warnings, such as `Sheet1: Sheet1!B3: error cell #N/A`, then a count of the rest.
:::

## Read Rows {#reading-rows}

### Where the Data Is

| Field | Description |
| --- | --- |
| `sheet` | The sheet; the first by default. Upper and lower case can differ from the name in the workbook, if only one sheet matches then. |
| `range` | The cells to read, in one of the forms below. |
| `header` | `true` (default): the first row of the range names the columns. `false`: columns are `A`, `B`, `C`. A row number, such as `3`, or a list, such as `[3, 4]`: these rows of the sheet name the columns, with the cells of several rows joined by a space. |
| `columns` | Columns to keep, in order. `{Invoice No: invoice_no}` renames. A name that matches no header fails the step and lists the headers. |
| `merged` | `fill` (default) repeats a merged value into every cell it covers. `first` keeps it in the top-left cell. |

`range` takes one of these forms:

- `A2:F200`, or a single cell
- `A2:F` or `A:F`, which reads down to the last used row
- `Sheet1!A2:F` or `'My Sheet'!A2:F`, which reads this sheet in place of `sheet`
- the name of a table, or a name that the workbook defines for a range

Without `range`, Dagu finds the block of data:

- Leading empty rows and columns are skipped.
- The header is the first row with two or more non-empty cells.
- The block extends to the last non-empty row and column.

Header text is trimmed and line breaks become spaces. An empty header becomes its column letter, and a duplicate gets a `_2` suffix, each with a warning.

### How Cells Become Values

| Cell | Value |
| --- | --- |
| Number | A JSON number. Whole numbers up to 2^53 are integers. |
| Date or time format | ISO 8601 text: `2026-10-01`, `15:04:05`, or `2026-10-01T14:30:00`. Custom formats such as `yyyy"年"m"月"d"日"` count; elapsed time such as `[h]:mm` stays a number. |
| Text | A string, so leading zeros survive. `trim: true` removes surrounding white space, including full-width spaces. |
| Boolean | `true` or `false`. |
| Formula | Its cached value, which is the last result that the workbook stores. `formulas: text` returns the formula; `formulas: calculate` evaluates it. |
| Error such as `#N/A` | `null`, with a warning naming the cell. |
| Empty | `null`. Trailing empty rows are dropped unless `keep_empty_rows: true`. |

`types` sets the type of a column: `string`, `number`, `integer`, `boolean`, `date`, or `datetime`. A cell that does not convert to this type fails the step, as in `orders.xlsx Orders!D17: expected number, found "N/A"`. `on_type_error` changes that:

- `warn`, also spelled `null`: the cell becomes `null`, with a warning.
- `keep`: the cell keeps the value it was read as, with a warning.

::: details Text that converts to a type set in `types`
- Amounts: full-width digits, `￥123,000`, `123,000円`, `¥123,000-`, `▲1,000`, `(1,000)`, `10%`, `税込1,000`, `1,000（税込）`, `12万3,500円`, `1.5億`, `金壱拾弐万参千円也`.
- Dates: `2026年10月3日`, `二〇二六年十月三日`, `2026.10.3`, `令和8年10月3日`, `R8.10.3`, `㋿8.10.3`. A month alone (`2026年10月`) is its first day. A month and day (`10月3日`) uses the host's current year. A weekday mark is dropped, and a time such as `14:30`, `14時30分`, or `午後2時30分` may follow.
- Booleans: `はい`/`いいえ`, `有`/`無`, `済`/`未`, `可`/`否`, `○`/`×`, check marks and boxes, and a dash for none.

Text in any other form fails the type, quoting the text.
:::

::: details Formulas without a current cached value
A formula with no cached value, such as one [a write cleared](#formulas-after-a-write), is evaluated. One warning names up to five such cells.

A workbook saved by a script without recalculating can hold stale results. A cached read evaluates the formulas of the cells it returns. When a result differs from the cache, it still returns the cached value, with a warning such as `Orders!D2, Orders!D3: cached formula value is stale; set formulas: calculate to read current values`. `xlsx.info`, `xlsx.validate`, `xlsx.convert`, and `xlsx.extract` warn the same way.
:::

### Filter Rows {#filtering-and-limits}

```yaml
with:
  path: orders.xlsx
  where:
    Status: {ne: Done}
    Region: {in: [East, West]}
```

- In `where`, a single value, such as `Status: Open`, matches equal values, `""` matches empty cells, `{ne: v}` excludes a value, and `{in: [a, b]}` matches a list.
- Numbers compare as numbers, and everything else as trimmed text. Keys can be the header, a loose match of it, or a `columns` alias.
- `stop_at_blank: true` stops at the first empty row. `skip_hidden: true` leaves out hidden rows, which are read by default.
- `max_rows` (default `5000`) limits the rows read. When more rows remain, or when the rows are too large for a step output, the output `truncated` is `true`, and the step adds a warning. Use [`xlsx.convert`](#exporting-a-sheet) to write every row of a larger sheet to a file.

## Write Rows {#writing-rows}

`xlsx.write` takes `rows`, a list or JSON array of objects or arrays, or `input`, a `.json`, `.jsonl`, or `.csv` file. It creates a missing workbook or sheet. An existing sheet is replaced (`mode: replace`, the default) or extended (`mode: append`).

```yaml
working_dir: /data/reports

steps:
  - id: totals
    action: postgres.query
    with:
      dsn: ${env.REPORTING_DSN}
      query: select customer, sum(amount) as total from orders group by customer
      output_format: json
    output: TOTALS

  - id: report
    depends: totals
    action: xlsx.write
    with:
      path: totals.xlsx
      sheet: Totals
      rows: ${TOTALS}
      columns: [customer, total]
      types: {total: number}
      artifact: true
```

- **Column order.** Rows from a step output, such as `${steps.<id>.outputs.rows}`, rows that you write in the YAML, and the JSON of a SQL query get their columns in alphabetical order. Set `columns` to choose the order in a new or replaced sheet. Rows from `input`, or from other JSON text, keep the order of their fields. `columns: ${steps.<id>.outputs.headers}` keeps the order of a sheet that was read. `_row` is never written.
- **Types.** Numbers, booleans, and ISO date strings are written as such; other strings as text. `types` sets the type of a column.
- **Style.** `style: table` (default) adds a bold header, frozen panes, fitted widths, and number formats by kind. `style: none` writes bare cells. `formats` sets a column's number format, such as `{Total: "#,##0", Rate: "0.0%"}`.
- **Other sheets** keep their content, widths, styles, and defined names. Formulas that refer to a replaced sheet stay valid.

### Append Rows

`xlsx.append`, and `xlsx.write` with `mode: append`, write below the last used row. Each new cell copies the style of the cell above it.

- Fields go under the header cell of the same exact name, so key order does not matter. A field the header lacks adds a column at the right. A name that differs only in case or spacing fails with `did you mean "Amount"?`.
- An append that starts an empty sheet writes the header first.
- `header: false` writes rows by position, as do array rows.
- `xlsx.append` with `output` writes the result to that workbook and leaves `path` unchanged. An existing `output` is replaced, so in a `foreach` a fixed `output` keeps only the last item's rows. `xlsx.write` takes no `output`.

### Import a CSV File

```yaml
steps:
  - id: import
    action: xlsx.write
    with:
      path: /data/orders/orders.xlsx
      sheet: Imported
      input: /data/exports/orders.csv
      delimiter: ";"
```

`encoding` is `utf-8`, `utf-8-bom`, or `shift_jis`. Without it, a file that is valid UTF-8 is read as UTF-8 and any other file as Shift_JIS, the encoding Excel on Japanese Windows uses. A file that decodes as neither fails the step. `encoding` and `delimiter` require a CSV `input`.

## Write Results Back {#writing-results-back}

`xlsx.update_rows` writes columns into existing rows:

```yaml
with:
  path: orders.xlsx
  key: order_id
  rows: ${RESULTS}
  set:
    Status: status                       # a field of each row
    Reviewed: {value: "yes"}             # the same literal for every row
    Code: {value: "007", type: string}   # text, so the zeros stay
```

- **Finding rows.** A row is found by its `_row` when present, else by the `key` column, comparing trimmed text so `7` and `"7"` match. `key: _row` uses row numbers alone. A key found twice is an error.
- **Missing keys.** `missing` decides: `fail` (default), `skip` with a warning, or `append` below the last used row.
- **What changes.** Only the columns in `set`. Without `set`, every field except the key and `_row` goes to the column of the same name. A row without a mapped field leaves that cell alone; an explicit `null` empties it. A column the sheet lacks is added at the right.
- **Literals.** A literal that looks like a plain number, such as `"100"`, is written as a number. Set `type` to change this.
- **Inputs.** `rows` takes a list of objects or the result of a `foreach`. An empty `rows` succeeds and changes nothing.
- **Copy.** With `output`, the result goes to that file and `path` is left unchanged.

When the rows name the key differently from the sheet, such as after a read with `columns: [{注文番号: order_id}]`, set `key` to the sheet column and `key_field` to the row field:

```yaml
with:
  path: orders.xlsx
  key: 注文番号
  key_field: order_id
  rows: ${RESULTS}
  set:
    状態: status
```

`key_field` defaults to `key`. A row without the `key_field` field fails the step before anything is saved.

Two checks run before any cell is written. If either fails, the workbook is left untouched:

1. The key column and every existing `set` column must still be in the header row by exact name. A near miss reports `did you mean "Status"?`.
2. A row with `_row` must still hold its key at that row. A sheet sorted since it was read fails with `expected key "INV-17", found "INV-18"; the sheet changed since it was read`.

## Validate a Workbook {#validating-a-workbook}

`xlsx.validate` checks a sheet before a workflow acts on it. It reads the sheet like `xlsx.read` and applies at least one rule to every non-empty row:

| Rule | Checks that |
| --- | --- |
| `required: [Invoice No, Amount]` | The header row has these columns. |
| `not_blank: [Customer]` | No row leaves these columns empty. |
| `unique: [Invoice No]` | Values do not repeat. Empty cells are skipped. |
| `types: {Amount: number, Due: date}` | Every cell converts to the type. |
| `allowed: {Status: [Open, Done]}` | Cells hold a listed value. Empty cells are skipped. |

Each failed check is a problem with `code`, `sheet`, `cell`, `row`, `column`, and `message`:

```json
{"cell": "D17", "code": "type", "column": "Amount", "message": "expected number, found \"N/A\"", "row": 17, "sheet": "Orders"}
```

| `code` | Example message |
| --- | --- |
| `missing_column` | `column "Due" not found; headers present: Invoice No, Amount, Status`. The rule is skipped. |
| `blank` | `Customer is blank` |
| `type` | `expected number, found "N/A"` |
| `duplicate` | `duplicate value "INV-1"; first at row 5` |
| `not_allowed` | `value "Pending" is not one of Open, Done` |

The output `problems` lists up to `max_problems` problems, `1000` by default. `count` is the number of all problems, `ok` is `true` when there are none, and `rows` is the number of rows checked. The step log lists each problem as `problem: Orders!D17: expected number, found "N/A"`.

By default the step succeeds with the problems published (`on_problem: warn`). `on_problem: fail` fails it with `2 problems found in orders.xlsx Orders`, and a failed step publishes no outputs.

To stop for a person when there are problems, gate a [human task](/writing-workflows/human-tasks) on `count`:

```yaml
working_dir: /data/orders

steps:
  - id: check
    action: xlsx.validate
    with:
      path: orders.xlsx
      required: [Invoice No, Amount]
      not_blank: [Customer]
      allowed: {Status: [Open, Done]}

  - id: review
    depends: check
    action: human.task
    preconditions:
      - condition: "${steps.check.outputs.count}"
        expected: "num:>0"
    continue_on:
      skipped: true
    with:
      prompt: Fix the problems in orders.xlsx and continue

  - id: process
    depends: review
    action: xlsx.read
    with:
      path: orders.xlsx
```

With no problems, the task is skipped and the run continues. With problems, the run waits until someone completes the task.

## Fill a Template {#filling-a-template}

`xlsx.write_cells` writes into cells of an existing workbook. `cells` maps addresses to values:

```yaml
with:
  path: templates/invoice.xlsx
  output: out/invoice-1042.xlsx
  cells:
    Customer: Acme                               # a defined name for one cell
    B2: 2026-10-01                               # an ISO date becomes a date
    Sheet1!B7: 1250
    "'Notes'!A1": {value: "007", type: string}   # stays text
    B9: {formula: "=B7*1.1"}
    B10: null                                    # empties the cell and its formula
```

- An address is `B2`, `Sheet1!B2`, `'My Sheet'!B2`, or a defined name for one cell. Without a sheet, `sheet` applies, the first sheet by default. Ranges, tables, and two addresses for the same cell are refused.
- Text that looks like a plain number, such as `100` or `-12.5`, is written as a number. The value of `${foreach.item.amount}` therefore becomes a number. `007`, `1,234`, and `1e3` stay text.
- Cells keep their style. A date written into a plain cell gets a date format.
- The workbook must exist. With `output`, the result goes to that file, which must be a different `.xlsx` or `.xlsm` file, and `path` is left unchanged. Missing parent folders of `output` are created.

Fill one invoice per order and keep the copies with the run:

```yaml
working_dir: /data/billing

steps:
  - id: orders
    action: xlsx.read
    with:
      path: orders.xlsx
      columns: [{Invoice No: invoice}, {Customer: customer}, {Amount: amount}]

  - id: each
    depends: orders
    foreach:
      items: ${steps.orders.outputs.rows}
      key: ${foreach.item.invoice}
      steps:
        - id: fill
          action: xlsx.write_cells
          with:
            path: templates/invoice.xlsx
            output: out/invoice-${foreach.item.invoice}.xlsx
            cells:
              Customer: ${foreach.item.customer}
              B7: ${foreach.item.amount}
              B9: {formula: "=B7*1.1"}
            artifact: true
```

`merge: [A1:D1]` merges ranges before the cells are written, so a title can span columns. An address inside a merged range writes its top-left cell. A range already merged is left as is. A range that overlaps another merged region, or covers a filled cell other than its top-left, fails the step.

## Manage Sheets {#managing-sheets}

`xlsx.sheet` runs one `operation` on an existing workbook:

| `operation` | Effect | Fields |
| --- | --- | --- |
| `add` | Create an empty sheet named `sheet`. | `if_exists`, `position` |
| `copy` | Copy `sheet` to `to`, placed after the source by default. | `to`, `if_exists`, `missing`, `position` |
| `rename` | Rename `sheet` to `to`. | `to`, `if_exists`, `missing` |
| `delete` | Remove `sheet`. The only sheet cannot be deleted. | `missing` |

These fields decide what happens in special cases, such as a second run:

- `if_exists` applies when the sheet to create exists: `fail` (default), `skip` with a warning, or `replace`.
- `missing` applies when the source sheet is missing: `fail` (default) or `skip` with a warning.
- `position` is the 1-based place of a new sheet.

Start a month's sheet from a template sheet, safe to run twice:

```yaml
working_dir: /data/reports

params:
  - month: "2026-11"

steps:
  - id: expenses
    action: postgres.query
    with:
      dsn: ${env.REPORTING_DSN}
      query: select item, amount from expenses where month = :month
      params:
        month: ${params.month}
      output_format: json
    output: EXPENSES

  - id: month_sheet
    action: xlsx.sheet
    with:
      path: report.xlsx
      operation: copy
      sheet: Template
      to: ${params.month}
      if_exists: skip

  - id: fill
    depends: [expenses, month_sheet]
    action: xlsx.write
    with:
      path: report.xlsx
      sheet: ${params.month}
      mode: append
      rows: ${EXPENSES}
```

Check these effects on the rest of the workbook:

- A rename does not update formulas on other sheets that name the sheet. Defined names follow it.
- A delete does not update these formulas either, so they refer to a missing sheet. It also removes the names that belong to the sheet.
- A copy carries cells, styles, widths, merged regions, and validations, but not tables, images, charts, or page setup.

## Export a Sheet {#exporting-a-sheet}

`xlsx.convert` writes every row of a sheet to `output`, as CSV, JSON, or JSON Lines by extension (`.csv`, `.json`, `.jsonl`, `.ndjson`) or `format`:

```yaml
steps:
  - id: export
    action: xlsx.convert
    with:
      path: /data/orders/orders.xlsx
      sheet: Orders
      output: /data/exports/orders.csv
      encoding: shift_jis
      columns: [品名, 数量, 金額]
```

- It reads like `xlsx.read`, but every row. A cell that does not convert to its type in `types` fails the step.
- Columns follow the header order or `columns`. `_row` is not written.
- CSV cells are text as displayed, with ISO dates. JSON keeps typed values.
- CSV `encoding` is `utf-8-bom` (default, so Excel opens it as UTF-8), `utf-8`, or `shift_jis` (code page 932; `cp932`, `windows-31j`, `sjis`, and `ms932` are accepted). `delimiter` is one character, a comma by default.
- The step writes a temporary file and renames it, so `output` is never half-written. `atomic: false` turns this off.
- `artifact: true` also stores a copy with the [artifacts](/writing-workflows/artifacts) of the run.

To load a file into a workbook, use [`xlsx.write` with `input`](#import-a-csv-file).

## Extract Fields From a Form {#extracting-fields-from-a-form}

`xlsx.extract` reads single fields from a sheet that is laid out as a form, such as a supplier's quote. Use it when the layout differs from file to file.

You describe the fields in `instruction` and `schema`. A language model answers which cell holds each field, and the step reads the value from that cell. The model never gives a value itself, so every value comes from the workbook.

```mermaid
flowchart LR
  S["Non-empty cells<br/>B3 [text,bold]: 見積番号"] --> M["Model<br/>answers a cell address per field"]
  M --> V["Step reads the typed value<br/>from each named cell"]
  M -.->|"answers cached<br/>by sheet layout"| C[("Layout cache")]
```

```yaml
working_dir: /data/quotes

llm:
  provider: anthropic
  model: claude-sonnet-5
  api_key_name: ANTHROPIC_API_KEY

params:
  - file: quote.xlsx

steps:
  - id: fields
    action: xlsx.extract
    with:
      path: inbox/${params.file}
      instruction: A supplier's quote. Find the quote number, the delivery date, and the total amount.
      schema:
        type: object
        properties:
          quote_no: {type: string, description: 見積番号}
          delivery: {type: string, format: date, description: 納期}
          total: {type: number, description: 合計金額}

  - id: record
    depends: fields
    action: xlsx.append
    with:
      path: quotes.xlsx
      sheet: Quotes
      rows: '[{"quote_no": "${steps.fields.outputs.quote_no}", "delivery": "${steps.fields.outputs.delivery}", "total": ${steps.fields.outputs.total}}]'
```

The model comes from the DAG-level `llm` block, or from `with.llm`, which replaces it, as for [browser steps](/step-types/browser).

### Fields and Outputs

Each property of `schema` is a field, and the step publishes it as an output with the same name. An empty cell, or a field that the sheet does not have, is `null`.

- `type` sets how the cell is read, such as `number`.
- `description` helps the model find the field. Write it in the language of the sheet.

The step also publishes `cells`, which maps each field to its cell, `sheet`, `warnings`, and `source`. `source` is `model`, or `cache` when the step used a [cached answer](#extract-cache).

### What the Model Gets

The model gets the instruction, the names and descriptions of the fields, the name and range of the sheet, and its non-empty cells. For each cell, it gets the address, the kind of value, whether the cell is bold or filled, and up to 200 characters of text. It gets no variables and no screenshots.

- To keep numbers and dates on the host, set `send_values: false`. The model then gets only the kind of a cell that holds no text, such as `B7 [number]`.
- Dagu masks the values of secrets in the cells. An instruction or a `description` that contains a secret fails the step.
- A sheet can have at most 2000 non-empty cells, and Dagu sends at most 200 KB for them. A larger sheet fails before any request. Set `range` to the area of the form.

### Cached Answers {#extract-cache}

Dagu caches which cells the model named. When another sheet has the same layout and labels, the step reads the same cells and does not ask the model. This also works when an optional box is blank.

Dagu asks the model again when a label moves or changes, or when you change `instruction` or `schema`. With `cache: false`, it asks on every run. [`dagu xlsx cache clear`](/getting-started/cli#xlsx-cache-clear) deletes the cached answers.

### Unusable Answers

When an answer is not valid JSON, Dagu tells the model why and asks it once more. When the answer is still unusable, or names something other than one cell of the sheet or `range`, Dagu asks the next model of `llm`. The step fails when no model gives a usable answer.

## Save Safely {#saving-safely}

The writers are the actions that change a workbook: `write`, `append`, `update_rows`, `write_cells`, and `sheet`. These fields control how they save:

| Field | Effect |
| --- | --- |
| `dry_run` | `true` saves nothing, and reports the [changes](#changes) that the step would make. |
| `atomic` | `true` (default) writes a temporary file and renames it over the workbook, so a crash never leaves a half-written file. `false` saves in place. |
| `wait_for_unlock` | How long to retry a workbook another program holds open, such as `5m`. Retries start at two seconds and double up to one minute. Without it, the step fails at once. |
| `artifact` | `true` stores a copy of the saved file under `xlsx/<step id>/` in the run's [artifacts](/writing-workflows/artifacts) and publishes its path as `artifact`. A failed copy is a warning, so a retry does not repeat the write. |

### What a Write Changed {#changes}

The output `changes` of a writer summarizes the write:

```json
{"cells_changed": 4, "columns_added": 0, "range": "2026-11!A4:B5", "rows_appended": 2, "rows_updated": 0, "sheet": "2026-11"}
```

For `write_cells`, it also has `merged`, the number of ranges that the step merged.

### A Workbook That Is Open in Excel

A write fails with `orders.xlsx is open in another program; close it and retry` when Dagu finds the workbook open. What it can find out depends on the system:

- **Windows:** The write fails while Excel, or another program that locks the file, has the workbook open.
- **macOS:** The write fails when Dagu sees that Excel has the workbook open. Dagu does not see it when Excel has loaded the workbook without keeping the file open, or when the check takes longer than two seconds. Other programs that read the workbook do not block the write.
- **Linux:** Dagu cannot see whether the workbook is open, and writes it.

Excel marks an open workbook with a lock file next to it, `~$orders.xlsx`. When there is such a file but Dagu sees no program that uses it, for example after a crash, the step writes the workbook and adds a warning.

### Formulas After a Write

A workbook stores the last result of each formula. When a step changes cells, Dagu removes the stored results that depend on them, so that no total shows an old value. Excel, or another spreadsheet application, calculates them again when someone opens the workbook. Formulas, styles, and calculation settings stay as they are.

- **`xlsx.sheet`.** Every cell of an added, replaced, renamed, or deleted sheet counts as changed.
- **Formulas with hidden references.** Some formulas do not show which cells they read, such as formulas that call `INDIRECT`, `OFFSET`, or a user-defined function. Every change removes their results.
- **Reading the workbook later.** `xlsx.read` calculates a formula without a stored result. A formula that it cannot calculate is `null`, with a warning. When Dagu removed the result of an array formula, the cells that it fills read as empty until a spreadsheet application calculates it.
- **No change.** A dry run, or a write that changes nothing, removes no results.

## Check a Workflow Before It Runs {#checking-a-workflow-before-it-runs}

`dagu validate` rejects an xlsx step whose fields do not fit its action, such as a missing `path`, both `rows` and `input`, a validation without rules, or a field of another action, such as `range` on `xlsx.info`.

[`dagu dry`](/getting-started/cli#dry) also warns, without failing, when a step would fail on this host:

- The workbook to read or change does not exist.
- The sheet named is not in it.
- A column named in `columns`, `types`, `where`, a rule, `key`, or `set` is not in the header row.
- The `input` file is missing.

```text
Dry run: step may fail on this host
  field 'with.sheet': orders.xlsx: sheet "Order" not found; sheets present: Orders, Summary
```

The check uses the values of parameters and environment variables. It skips a field that refers to the output of a step, because no step has run.

## Configuration {#fields}

| Field | Actions | Default | Description |
| --- | --- | --- | --- |
| `path` | All | | Workbook. Required. |
| `password` | All | | Password of a protected workbook. |
| `sheet` | All but `info`, `list_sheets` | First sheet | Sheet to use. For `sheet`, the sheet operated on. |
| `range` | `read`, `validate`, `convert`, `extract` | Detected | Cells to read. See [Where the Data Is](#where-the-data-is). |
| `header` | `read`, `write`, `append`, `update_rows`, `validate`, `convert` | `true` | `true`, `false`, a row number, or a list of rows. On append, `false` writes by position. |
| `columns` | `read`, `write`, `append`, `validate`, `convert` | All | Columns to keep, in order, with optional `{name: alias}` renames. |
| `merged` | `read`, `validate`, `convert` | `fill` | `fill` or `first`. |
| `trim` | `read`, `validate`, `convert`, `extract` | `false` | Trim text cells. |
| `formulas` | `read`, `validate`, `convert`, `extract` | `cached` | `cached`, `text`, or `calculate`. |
| `types` | `read`, `write`, `append`, `validate`, `convert` | | Column types: `string`, `number`, `integer`, `boolean`, `date`, `datetime`. |
| `on_type_error` | `read` | `fail` | `fail`, `warn` (or `null`), or `keep`. |
| `where` | `read` | | Row filter. |
| `max_rows` | `read` | `5000` | Most rows to read. |
| `stop_at_blank` | `read` | `false` | Stop at the first empty row. |
| `keep_empty_rows` | `read` | `false` | Keep trailing empty rows. |
| `skip_hidden` | `read`, `validate`, `convert` | `false` | Leave out hidden rows. |
| `rows` | `write`, `append`, `update_rows` | | Rows to write; for `update_rows`, also the result of a `foreach`. |
| `input` | `write`, `append` | | `.json`, `.jsonl`, or `.csv` file to write instead of `rows`. |
| `format` | `write`, `append`, `convert` | From extension | File format. |
| `encoding` | `write`, `append`, `convert` | Detected; `utf-8-bom` for `convert` | CSV encoding. |
| `delimiter` | `write`, `append`, `convert` | `,` | CSV delimiter, one character. |
| `mode` | `write` | `replace` | `replace` or `append`. |
| `style` | `write` | `table` | `table` or `none`. |
| `formats` | `write`, `append` | | Number format per column, such as `{Total: "#,##0"}`. |
| `key` | `update_rows` | | Column that identifies a row, or `_row`. Required. |
| `key_field` | `update_rows` | `key` | Row field that carries the key. |
| `set` | `update_rows` | All fields | Columns to write, from row fields or `{value, type}` literals. |
| `missing` | `update_rows`, `sheet` | `fail` | `fail`, `skip`, or `append` (`update_rows` only). |
| `required`, `not_blank`, `unique`, `allowed` | `validate` | | Rules. See [Validate a Workbook](#validating-a-workbook). |
| `on_problem` | `validate` | `warn` | `warn` or `fail`. |
| `max_problems` | `validate` | `1000` | Problems kept in `problems`. |
| `cells` | `write_cells` | | Addresses and values. Required. |
| `merge` | `write_cells` | | Ranges to merge first, such as `[A1:D1]`. |
| `output` | `write_cells`, `update_rows`, `append`, `convert` | | File to write. Required for `convert`; for the others, `path` is left unchanged. |
| `operation` | `sheet` | | `add`, `copy`, `rename`, or `delete`. Required. |
| `to` | `sheet` | | New name for `copy` and `rename`. |
| `if_exists` | `sheet` | `fail` | `fail`, `skip`, or `replace`. |
| `position` | `sheet` | | 1-based place of the new sheet. |
| `atomic` | Writers, `convert` | `true` | Save through a temporary file. |
| `dry_run` | Writers | `false` | Report changes and save nothing. |
| `wait_for_unlock` | Writers | | How long to retry a locked workbook. |
| `artifact` | Writers, `convert` | `false` | Keep a copy with the run. |
| `instruction` | `extract` | | What to find. Required. |
| `schema` | `extract` | | JSON Schema with `type: object`; its properties are the fields. Required. |
| `send_values` | `extract` | `true` | `false` sends labels and kinds only. |
| `cache` | `extract` | `true` | Reuse answers by sheet layout. |
| `llm` | `extract` | DAG `llm` | The model to ask. |

## Output

Each action prints a one-line summary to stdout, such as `Updated 2 rows in orders.xlsx Orders`, and publishes these outputs:

| Action | Outputs |
| --- | --- |
| `read` | `rows`, `count`, `headers`, `sheet`, `range`, `warnings`, `truncated` |
| `info` | `path`, `date_system`, `sheets`, `named_ranges`, `warnings` |
| `list_sheets` | `sheets`, `count` |
| `write`, `append`, `update_rows`, `write_cells` | `path`, `sheet`, `changes`, `dry_run`, `warnings`, and `artifact` when set |
| `sheet` | `path`, `sheet`, `changes`, `dry_run`, `warnings`, `artifact` when set, and `sheets`, the names of all sheets afterwards |
| `validate` | `ok`, `problems`, `count`, `rows`, `headers`, `sheet`, `range`, `warnings`, `truncated` |
| `convert` | `path`, `format`, `count`, `sheet`, `range`, `warnings`, and `artifact` when set |
| `extract` | One per schema property, `cells`, `sheet`, `warnings`, `source` |

Lists and objects are published as JSON. With `output`, `path` names the file written.

## Errors {#troubleshooting}

| Error | Fix |
| --- | --- |
| `only .xlsx and .xlsm workbooks are supported; save as .xlsx` | Save the file as `.xlsx`. For CSV, use `xlsx.write` with `input`. |
| `orders.xlsx: workbook not found` | Check the path and `working_dir`. Only `write` and `append` create workbooks. |
| `sheet "Order" not found; sheets present: Orders, Summary` | Use a listed name. |
| `column "Nope" not found; headers present: ...` | Use the header as written, or the `columns` alias. |
| `orders.xlsx Orders!D17: expected number, found "N/A"` | Fix the cell, remove the type, or set `on_type_error` on a read. |
| `key column "Invoice" not found in header row 1; did you mean "Invoice No"?` | `update_rows` matches the key and `set` columns by exact name. |
| `column "amount" not found in header row 1; did you mean "Amount"?` | Use the exact header in the row fields, or rename them with `columns`. |
| `no header row found; use header: false to append rows by position` | Set `header: false`. |
| `Orders!A17: expected key "INV-17", found "INV-18"; the sheet changed since it was read` | Rows moved after the read. Run again from the read. |
| `key "INV-99" not found` | Set `missing: skip` or `missing: append`. |
| `orders.xlsx is open in another program; close it and retry` | Close the workbook, or set `wait_for_unlock`. |
| `2 problems found in orders.xlsx Orders` | Read the problems in the step log, or keep `on_problem: warn` to act on them. |
| `template.xlsx: "A1:B2" is not a single cell` | Address one cell in `cells`. |
| `report.xlsx: sheet "October" already exists` | Set `if_exists: skip` or `replace`. |
| `report.xlsx: cannot delete the only sheet "Sheet1"` | Add the replacement sheet first. |
| `output must be a different file from path` | Name another file, or omit `output` to change the workbook in place. |
| `with.output is not valid for xlsx.write` | Use `xlsx.append` with `output`. |
| `xlsx actions have fixed outputs` | Remove `output:` or `outputs:` from the step. |
| `artifact requires artifact storage` | Enable `artifacts` in the DAG, or drop `artifact`. |
| `xlsx.extract needs a model: set llm at the DAG level or with.llm on the step` | Configure a model. |
| `... cells in Sheet1!A1:H600 is more than 2000; set range ...`, or `... is 412 KB, more than 200 KB ...` | Set `range` to the area of the form. |
| `merge A1:D1 overlaps merged cell Sheet1!B1:E1` | Merge a range beside it, or unmerge the region first. |
| `merge B10:D10 would discard the value of Sheet1!C10; clear it first` | Clear the cell in an earlier step (`C10: null`). |
| `model answered field "total" with "H40", which is outside Sheet1!A1:D20` | Widen `range`, or improve the instruction and descriptions. |
