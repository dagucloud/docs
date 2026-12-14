---
description: What the GPL asks of teams that run Dagu internally, deliver it to customers, or embed its Go package in a product. General information, not legal advice.
---

# Licensing FAQ

Dagu's source code is licensed under `GPL-3.0-or-later`, except for the API specification, JSON Schemas, and examples, which are under the [MIT License](#api-specification-schemas-and-examples). A paid license turns on product features under the [Terms of Service](https://dagu.sh/terms); it does not change anyone's obligations under the GPL.

This page is general information for teams that run Dagu themselves or deliver it to customers. It is not legal advice. Ask your own counsel about your situation.

## At a Glance

| You | What the license asks |
| --- | --- |
| Run Dagu in your organization, modified or not | Nothing to publish |
| Have a contractor operate Dagu for you | Nothing to publish, on the terms in [GPLv3 section 2](#can-a-contractor-operate-dagu-for-us) |
| Deliver an unmodified Dagu to a customer | Include the GPL and the corresponding source |
| Deliver a modified Dagu to a customer | The same, under the GPL, with notices of your changes |
| Distribute a product that imports Dagu's Go package | GPL for the whole product, with its corresponding source |
| Generate a client from the API specification, or copy the schemas or examples | Keep the MIT [copyright and license notice](#can-we-use-the-api-specification-schemas-and-examples-in-proprietary-code) with the copies |

## Running It in Your Organization {#running-dagu-in-your-organization}

### Do you have to publish anything if you only run Dagu internally? {#do-we-have-to-publish-anything-if-we-only-run-dagu-internally}

No. The GPL's source-code obligations apply when you convey copies to others. Running Dagu yourself, including a modified version, is not conveying (GPLv3 section 2).

### Do your workflows and scripts become GPL? {#do-our-workflows-and-scripts-become-gpl}

Workflow YAML, scripts, and programs that Dagu starts are separate programs that run as separate processes. Having Dagu run them does not by itself place them under the GPL.

### Can a contractor operate Dagu for you? {#can-a-contractor-operate-dagu-for-us}

Yes. GPLv3 section 2 lets you convey copies to others for the sole purpose of having them run the software for you or modify it exclusively for you. They must work on your behalf, under your direction and control, on terms that prohibit copies outside that relationship.

## Delivering to a Customer {#delivering-dagu-to-a-customer}

### Can you sell a system or service that includes Dagu? {#can-we-sell-a-system-or-service-that-includes-dagu}

Yes. The GPL permits charging for copies and for services.

### What must you hand over with an unmodified Dagu? {#what-must-we-hand-over-with-an-unmodified-dagu}

- A copy of the GPL, which is the `LICENSE` file in the release.
- The corresponding source for the exact version you deliver, by one of the methods in GPLv3 section 6.

The simplest method is to include the source archive of that release tag in the delivery. If you point to a server instead, you are responsible for keeping that source available for as long as section 6 requires.

### What if you modified Dagu? {#what-if-we-modified-dagu}

The modified version must be licensed under the GPL to the customer you deliver it to, must carry notices that you changed it and when, and must come with its corresponding source (GPLv3 sections 5 and 6). You do not have to publish it to anyone else.

### Can your contract stop the customer from redistributing Dagu? {#can-our-contract-stop-the-customer-from-redistributing-dagu}

No. You cannot impose further restrictions on the rights the GPL grants (GPLv3 section 10). Your contract can cover your own separate software and services.

### Does delivering your own batch jobs alongside Dagu put them under the GPL? {#does-delivering-our-own-batch-jobs-alongside-dagu-put-them-under-the-gpl}

Separate programs delivered together on the same medium are an aggregate, and the GPL does not extend to the other parts (GPLv3 section 5). This changes if your code is combined with Dagu into one program.

## Embedding in a Product {#embedding-dagu-in-a-product}

### Can you import Dagu's Go package into a proprietary product you distribute? {#can-we-import-dagu-s-go-package-into-a-proprietary-product-we-distribute}

No. An application that imports the package forms a combined work with Dagu, and distributing it means licensing the whole work under the GPL (GPLv3 section 5). To keep your product proprietary, run Dagu as a separate program and use its CLI or REST API. Delivered together, the two form an [aggregate](#does-delivering-our-own-batch-jobs-alongside-dagu-put-them-under-the-gpl). See [Embedding Licensing](/embedding/licensing).

## API Specification, Schemas, and Examples {#api-specification-schemas-and-examples}

### Can you use the API specification, schemas, and examples in proprietary code? {#can-we-use-the-api-specification-schemas-and-examples-in-proprietary-code}

Yes. The OpenAPI specification (`api/v1/api.yaml`), the JSON Schemas (`schemas/`), and the examples (`examples/`) are under the MIT License. You can generate a client from the specification, bundle the schemas in a tool, or copy an example into code under any license, as long as the copyright and license notice stays with the copies. The example programs in `examples/embedded/` import Dagu's Go package, so a program built from them is still a [combined work under the GPL](#can-we-import-dagu-s-go-package-into-a-proprietary-product-we-distribute). [LICENSING.md](https://github.com/dagucloud/dagu/blob/main/LICENSING.md) lists the MIT-licensed files.

## Questions

Write to `company@descarty.com` about paid licenses.
