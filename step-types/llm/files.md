---
title: Files for the LLM API
description: Give a model PDF, Word, Excel, text, and image files with the prompt of a chat.completion step.
---

# Files

`files` gives the model documents and images together with the prompt. This step reads the total from an invoice:

```yaml
steps:
  - id: read_invoice
    action: chat.completion
    with:
      provider: anthropic
      model: claude-sonnet-5
      prompt: Read the invoice and give its number, date, and total.
      files: ~/Downloads/invoice-*.pdf
    output_schema:
      type: object
      properties:
        number: {type: string}
        date: {type: string}
        total: {type: number}
      required: [number]
```

## Name the Files

`files` takes one of these:

- a path, or a pattern such as `invoices/*.pdf`
- several paths or patterns, as a list or one per line
- a list from an earlier step, such as the output `messages` of a [`mail.search`](/step-types/mailbox#attachments) step that saved attachments

A path that starts with `~` is in the home directory. A relative path starts at the working directory of the step.

A step that sets `files` [ignores the `llm` block](/step-types/llm/providers#dag-level-defaults) of the DAG, except a `connection` there. Without one, it needs its own `provider` and `model`. The block itself cannot have `files` or `max_file_chars`.

## What the Model Gets

| File type | Sent as |
|-----------|---------|
| `.txt`, `.md`, `.csv`, `.tsv`, `.json`, `.jsonl`, `.yaml`, `.yml`, `.xml`, `.html`, `.htm`, `.log` | Text. UTF-8 or Shift_JIS; other encodings fail the step. |
| `.docx`, `.xlsx`, `.xlsm` | Text, one paragraph or row per line |
| `.pdf` | Text page by page. A page without text, such as a scan, becomes an image. |
| PNG, JPEG, GIF, WebP | Image, scaled to a long edge of 1568 pixels when larger |

If a file is an image or a scan, choose a model that accepts images.

The model gets the files before the text of the last user message, with their names, so the prompt can refer to `receipt.png` or `invoice-1042.pdf`. The text of each file is in a `<file name="…">` block, and a line such as `[Image 1 is receipt.png.]` names each image.

A later step that [continues the conversation](/step-types/llm/messages#sessions) still sees the text of the files, but not the images.

## Limits

Dagu reads every file before it sends the first request. In these cases, the step fails without a request:

- A file does not exist, or a pattern matches nothing.
- The type of a file is not supported.
- A file is over 50 MB.
- The files hold more than 50 images.
- The files hold more text than `max_file_chars`. The default is 1,000,000 characters, about 250,000 tokens of English.

Text within this limit can still be too long for the model. The provider then refuses the request, the error ends with `; the files held N characters of text`, and Dagu does not repeat the request.
