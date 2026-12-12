---
description: How the GPL applies to a program that imports Dagu's Go package, and to programs that run Dagu as a separate process.
---

# Licensing

Dagu's source code is licensed under the GNU General Public License version 3 or later (`GPL-3.0-or-later`). The repository's [`LICENSE`](https://github.com/dagucloud/dagu/blob/main/LICENSE) file holds the full terms.

How the GPL applies depends on how your program uses Dagu:

| How you use Dagu | What the GPL asks |
| --- | --- |
| Run the `dagu` CLI or server as a separate program | GPL for Dagu itself. Your workflows and the programs Dagu starts are separate programs |
| Import the [Go API](/embedding/go-api) in a program you run only in your organization | Nothing to publish |
| Distribute a program that imports the Go API | License the whole program under the GPL and provide its corresponding source |

## Embedded Go API

The Go package `github.com/dagucloud/dagu/v2` exposes an experimental embedded API. A program that imports it forms a combined work with Dagu. When you convey that program to others, you license the whole work under the GPL (GPLv3 section 5) and provide its corresponding source (GPLv3 section 6).

Running the program in your own organization, modified or not, is not conveying, and nothing has to be published (GPLv3 section 2).

## Related Pages

- [Go API](/embedding/go-api)
- [Licensing FAQ](/overview/licensing-faq)
