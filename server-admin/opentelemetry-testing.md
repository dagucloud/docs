---
description: Check Dagu's OpenTelemetry tracing on your machine with Jaeger, read the trace of a run with a sub-DAG, and fix the common reasons traces do not appear.
---

# Test OpenTelemetry Locally

Run Jaeger on your machine, point a DAG at it, and check that the trace has the spans you expect. Do this before you send traces to a shared backend. [OpenTelemetry Tracing](/server-admin/opentelemetry) describes the configuration.

You need Docker and the `dagu` binary.

## Steps

1. Start Jaeger. It accepts OTLP on port 4317 (gRPC) and 4318 (HTTP), and serves its UI on 16686:

   ```bash
   docker run --rm --name jaeger \
     -p 16686:16686 -p 4317:4317 -p 4318:4318 \
     jaegertracing/all-in-one:latest
   ```

2. Save this as `otel-check.yaml`. It has a step that calls a sub-DAG, defined in the same file after `---`:

   ```yaml
   otel:
     enabled: true
     endpoint: localhost:4317
     insecure: true            # Jaeger listens without TLS

   steps:
     - id: extract
       run: sleep 1
     - id: load
       depends: extract
       action: dag.run
       with:
         dag: load-warehouse

   ---
   name: load-warehouse
   otel:
     enabled: true
     endpoint: localhost:4317
     insecure: true

   steps:
     - id: copy
       run: sleep 1
   ```

3. Run it:

   ```bash
   dagu start otel-check.yaml
   ```

4. Open http://localhost:16686, choose the service `dagu`, and select **Find Traces**. The newest trace has this shape:

   ```text
   DAG: otel-check
   ├── Step: extract
   └── Step: load
       └── DAG: load-warehouse
           └── Step: copy
   ```

   Select a span to see its attributes, such as `dag.run_id`, `dag.status`, and `step.status`.

To test OTLP over HTTP instead, set `endpoint: http://localhost:4318/v1/traces` in both documents.

## When No Trace Appears

| Symptom | Cause | Fix |
| --- | --- | --- |
| The run log has `Failed to initialize OpenTelemetry tracer` | `endpoint` is empty, or a URL has a scheme other than `http` or `https`. | Fix `endpoint`. The run itself is unaffected. |
| No trace, and Jaeger is running | The exporter uses TLS, and the collector listens without it. | Set `insecure: true`, or use an `http://` URL. |
| No trace with an HTTP endpoint | The endpoint does not end with `/v1/traces`, so Dagu sends gRPC to the HTTP port. | Add `/v1/traces`. |
| The sub-DAG run is missing from the trace | The sub-DAG does not enable `otel`. | Enable it in the sub-DAG, or in `base.yaml` for every DAG of a namespace. |
| The service name is not `dagu` | `resource` sets `service.name`. | Choose that name in Jaeger. |

The `DAG:` span is exported when the run ends, so the complete trace appears only after the run finishes.
