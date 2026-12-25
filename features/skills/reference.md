---
title: Skills Reference
description: Errors and warnings that Dagu reports for a skill, and the size and count limits.
---

# Skills Reference

## Errors and Warnings

Each problem names its file and its rule, such as `SKILL.md: the description has 15 characters (description-short)`.

- **An error** makes Dagu refuse the skill. The list marks it **Refused**, `dagu validate` rejects a workflow that names it, and a step that names it fails when it starts.
- **A warning** is advice. The skill still works.

These are the warnings:

| Rule | Cause |
| --- | --- |
| `description-short` | The description has fewer than 20 characters. |
| `body-lines` | The instructions in `SKILL.md` have more than 500 lines. |
| `body-tokens` | The instructions in `SKILL.md` are longer than about 5,000 tokens. |
| `reference-depth` | A file under `references/` is more than one folder deep. |
| `file-too-large-to-read` | A text file under `references/` or `scripts/` is larger than 256 KiB, so a `chat.completion` model cannot read it. |

Every other rule is an error. The common ones:

| Rule | Cause |
| --- | --- |
| `name-folder` | `name` differs from the folder name. |
| `name-charset` | `name` has a character other than lower case letters, digits, and hyphens. |
| `description-missing` | The front matter has no `description`. |
| `front-matter-key` | The front matter has a key that the format does not define. |
| `root-entry` | The folder holds something other than `SKILL.md`, `references/`, `assets/`, and `scripts/`. |
| `not-utf8` | A file in `SKILL.md`, `references/`, or `scripts/` is not UTF-8 text. Binary files belong in `assets/`. |
| `symlink`, `hidden-file` | The folder holds a symbolic link, or a file whose name starts with `.`, other than `.gitkeep`. |

## Limits

| Limit | Value |
| --- | --- |
| Name | 64 characters |
| Description | 1,024 characters |
| Instructions in `SKILL.md` | 64 KiB |
| One file | 4 MiB |
| One skill | 256 files, 16 MiB in total |
| One import | 100 skills, 256 MiB in total |
| One download | 100 skills |
| Skills per step | 20 |
| Skills on the page | The first 1,000 are listed |
