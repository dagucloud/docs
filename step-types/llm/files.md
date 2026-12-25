---
title: Files for LLM Steps
description: Give a model PDF, Word, Excel, text, and image files with the prompt of a chat.completion step.
---

# Files

`files` gives the model documents and images with the prompt: one path or glob, a list, one per line, or a list an earlier step published, such as the `messages` of a [`mail.search`](/step-types/mailbox#attachments) step that saved attachments.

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

| File type | Sent as |
|-----------|---------|
| `.txt`, `.md`, `.csv`, `.tsv`, `.json`, `.jsonl`, `.yaml`, `.yml`, `.xml`, `.html`, `.htm`, `.log` | Text. UTF-8 or Shift_JIS; other encodings fail the step. |
| `.docx`, `.xlsx`, `.xlsm` | Text, one paragraph or row per line |
| `.pdf` | Text page by page. A page without text, such as a scan, becomes an image. |
| PNG, JPEG, GIF, WebP | Image, scaled to a long edge of 1568 pixels when larger |

- A leading `~` is the home directory, and a relative path resolves under the step working directory. Every file is read before the first request.
- The text goes ahead of the last user message, each file in a `<file name="…">` block. Images go with that message, and the text names each one, such as `[Image 1 is receipt.png.]`. Choose a model that accepts images when a file is an image or a scan.
- The files may hold up to `max_file_chars` characters of text (1,000,000 by default, about 250K tokens of English) and 50 images. More fails the step before any request.
- A file over 50 MB, an unsupported type, a missing file, or a pattern that matches nothing fails the step before any request.
- When the provider refuses the request for its length, the error ends with `; the files held N characters of text`, and the step does not retry.
- A later chat step in the same [session](/step-types/llm/messages#sessions) still sees the text, but not the images.

A step that sets `files` needs its own `provider` and `model`, as any `with` field does. The DAG-level `llm` block rejects `files` and `max_file_chars`.
