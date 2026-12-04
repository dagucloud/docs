---
description: The license terms for embedding Dagu's Go package in another application, and how to get a commercial embedding license for a non-GPL product.
---

# Licensing

Dagu's source code is distributed under the GNU General Public License version 3 or later (`GPL-3.0-or-later`). The repository's [`LICENSE`](https://github.com/dagucloud/dagu/blob/main/LICENSE) file is the public license for the source code.

How the GPL applies depends on how your product uses Dagu:

| How you use Dagu | License |
| --- | --- |
| Run the `dagu` CLI or server as a separate program | GPL for Dagu itself. Your workflows and the programs Dagu starts are separate programs |
| Import the [Go API](/embedding/go-api) and distribute the resulting binary under the GPL | GPL obligations apply to the combined work |
| Import the Go API in a proprietary product you distribute | Needs a separate commercial embedding license |

## Embedded Go API

The Go package `github.com/dagucloud/dagu/v2` exposes an experimental embedded API. An application that imports or links this package and distributes the resulting binary should evaluate GPL obligations for the combined work.

## Commercial Embedding License

For a proprietary product that distributes Dagu as part of a non-GPL application, contact `company@descarty.com` to discuss a separate commercial embedding license.

Commercial embedding rights are not granted by the public repository, this page, or the public GPL license. They require a separate written agreement with the copyright holder or an authorized licensor.

## Public GPL Use

Under the public GPL license, anyone may use, modify, and distribute Dagu under the GPL terms. The GPL permits commercial activity, including selling copies or services, but distribution must comply with GPL obligations.

This page does not relicense any source file. Files that carry `SPDX-License-Identifier: GPL-3.0-or-later` remain GPL-licensed unless a separate written agreement says otherwise.

## Related Pages

- [Go API](/embedding/go-api)
- [Licensing FAQ](/overview/licensing-faq)
