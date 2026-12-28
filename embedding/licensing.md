---
description: How the GPL applies to a program that imports Dagu's Go package, and to programs that run Dagu as a separate process.
---

# Licensing

Dagu's source code is licensed under the GNU General Public License version 3 or later (`GPL-3.0-or-later`). The repository's [`LICENSE`](https://github.com/dagucloud/dagu/blob/main/LICENSE) file holds the full terms. The API specification, JSON Schemas, and examples are under the MIT License; [`LICENSING.md`](https://github.com/dagucloud/dagu/blob/main/LICENSING.md) lists them.

How the GPL applies depends on how your program uses Dagu:

| How you use Dagu | What the GPL asks |
| --- | --- |
| Run the `dagu` CLI or server as a separate program | GPL for Dagu itself. Your workflows and the programs Dagu starts are separate programs |
| Import the [Go API](/embedding/go-api) in a program you run only in your organization, modified or not | Nothing to publish. This is not conveying (GPLv3 section 2) |
| Give others a program that imports the Go API | License the whole program under the GPL (GPLv3 section 5), and provide its corresponding source (GPLv3 section 6) |

The last row applies because a program that imports the Go package `github.com/dagucloud/dagu/v3` forms one combined work with Dagu. Conveying is the GPL's word for giving others a copy, or letting them make one.

## Example Programs {#embedded-go-api}

The example programs in `examples/embedded/` are under the MIT License, so their code can be copied into any program. A program built from them still imports the Go API and is a combined work under the GPL.

## Related Pages

- [Go API](/embedding/go-api)
- [Licensing FAQ](/overview/licensing-faq)
