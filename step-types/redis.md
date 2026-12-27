---
description: Run Redis commands, pipelines, transactions, and Lua scripts from workflow steps with redis.<command> actions, against standalone, Sentinel, or Cluster deployments.
---

# Redis

A `redis.<command>` action runs one Redis command, such as `redis.get` or `redis.hset`, and writes the result to stdout. A step can also run a pipeline, a transaction, or a Lua script.

For a command not listed in [Commands](#commands), run `redis-cli` in a [shell step](/step-types/shell).

## Basic Usage

```yaml
secrets:
  - name: REDIS_PASSWORD
    ref: redis/password

redis:
  host: redis.internal
  password: ${env.REDIS_PASSWORD}

steps:
  - id: save_version
    action: redis.set
    with:
      key: app:version
      value: v1.4.2
      ttl: 3600

  - id: read_version
    depends: save_version
    action: redis.get
    with:
      key: app:version
      output_format: raw
    output: VERSION
```

`save_version` writes `"OK"`. `read_version` writes `v1.4.2`, which `output: VERSION` captures. Each step also writes one line of timing JSON to stderr, such as `{"command":"GET","key":"app:version",...,"duration_ms":1,"status":"success"}`.

The DAG-level `redis` block gives every Redis step its connection. A step's `with` overrides it field by field.

::: warning
With a DAG-level `redis` block, a step with no `action`, such as a `run:` step, is also treated as a Redis step, and it fails. In a DAG that mixes shell and Redis steps, set the connection in each Redis step's `with` instead.
:::

## Connect

::: code-group

```yaml [URL]
steps:
  - id: ping
    action: redis.ping
    with:
      url: redis://default:${env.REDIS_PASSWORD}@redis.internal:6379/0
```

```yaml [TLS]
steps:
  - id: ping
    action: redis.ping
    with:
      host: redis.example.com
      port: 6380
      tls: true
      tls_ca: /etc/ssl/redis/ca.crt
      tls_cert: /etc/ssl/redis/client.crt
      tls_key: /etc/ssl/redis/client.key
```

```yaml [Sentinel]
steps:
  - id: ping
    action: redis.ping
    with:
      mode: sentinel
      sentinel_master: mymaster
      sentinel_addrs:
        - sentinel-1:26379
        - sentinel-2:26379
        - sentinel-3:26379
```

```yaml [Cluster]
steps:
  - id: ping
    action: redis.ping
    with:
      mode: cluster
      cluster_addrs:
        - node-1:6379
        - node-2:6379
        - node-3:6379
```

:::

- `url` replaces `host`, `port`, and `mode`. A user, password, or database number in the URL replaces `username`, `password`, or `db`. `rediss://` turns on TLS.
- `tls_ca`, `tls_cert`, and `tls_key` go in a step's `with` only. A relative path resolves from the step's `working_dir`.
- A step makes its own connection and closes it when it finishes. An unreachable server is retried 30 times, with a delay that grows from 0.5 to 2 seconds, so the step fails after about a minute.

## Read the Result

The default `output_format`, `json`, writes indented JSON. A string comes out quoted, so use `raw` to capture a plain value. A hash becomes a JSON object, and a later step reads its fields:

```yaml
steps:
  - id: get_config
    action: redis.hgetall
    with:
      host: redis.internal
      key: app:config
    output: CONFIG

  - id: use_config
    depends: get_config
    run: echo "Database host is ${CONFIG.host}"
```

| `output_format` | String | List or set | Hash |
| --- | --- | --- | --- |
| `json` | `"value"` | JSON array | JSON object |
| `jsonl` | `"value"` | One JSON value per line | One `{"field": "value"}` per line |
| `raw` | `value` | One item per line | `field: value` per line |
| `csv` | `value` | One row | One `field,value` row per field |

- A missing key, such as `redis.get` of a key that does not exist, writes nothing, so the captured variable is empty.
- In `raw` and `csv`, a missing entry inside a result, such as one key of `redis.mget`, is written as `null_value`, `null` by default.
- `with_scores` results are `{"member": ..., "score": ...}` objects. Stream entries are `{"id": ..., "values": {...}}` objects.
- A result larger than `max_result_size`, 10 MiB by default, fails the step and writes nothing. `0` removes the limit.

## Queue Work Items

```yaml
steps:
  - id: enqueue
    action: redis.rpush
    with:
      host: redis.internal
      key: queue:images
      values:
        - '{"image": "a.png"}'
        - '{"image": "b.png"}'

  - id: next_item
    depends: enqueue
    action: redis.lpop
    with:
      host: redis.internal
      key: queue:images
      output_format: raw
    output: ITEM

  - id: process
    depends: next_item
    run: echo "Processing ${ITEM.image}"
```

`redis.lpop` takes one item. On an empty list it writes nothing, so `ITEM` is empty.

## Pipelines and Transactions

`pipeline` sends several commands in one round trip. With `pipeline`, the action's own command is not run, so use `redis.command`:

```yaml
steps:
  - id: place_order
    action: redis.command
    with:
      host: redis.internal
      multi: true
      pipeline:
        - command: DECR
          key: stock:sku-123
        - command: RPUSH
          key: orders
          values: [sku-123]
```

- **Commands:** `GET`, `SET`, `MGET`, `MSET`, `INCR`, `DECR`, `DEL`, `EXISTS`, `EXPIRE`, `TTL`, `HGET`, `HSET`, `HGETALL`, `HDEL`, `LPUSH`, `RPUSH`, `LPOP`, `RPOP`, `LRANGE`, `LLEN`, `SADD`, `SREM`, `SMEMBERS`, `SCARD`, `ZADD`, `ZREM`, `ZRANGE`, `ZCARD`, `PUBLISH`.
- **Fields of each entry:** `command`, `key`, `keys`, `value`, `values`, `field`, `fields`, `ttl`, `nx`, `xx`, `score`. Other fields are ignored. `LRANGE` and `ZRANGE` return the whole list or set, and `PUBLISH` sends `value` to the channel named in `key`.
- **Result:** a JSON array with one entry per command, in order.
- **`multi: true`** wraps the commands in `MULTI`/`EXEC`, so they apply together.
- **`watch`** lists keys to `WATCH`. The commands then run as a transaction that fails the step if another client changes a watched key first. Add a [`retry_policy`](/writing-workflows/durable-execution#step-retry-policy) to try again.

## Lua Scripts

```yaml
params:
  - name: USER_ID
    required: true

steps:
  - id: rate_limit
    action: redis.eval
    with:
      host: redis.internal
      script: |
        local current = redis.call('INCR', KEYS[1])
        if current == 1 then
          redis.call('EXPIRE', KEYS[1], ARGV[2])
        end
        if current > tonumber(ARGV[1]) then
          return 0
        end
        return 1
      script_keys:
        - ratelimit:${params.USER_ID}
      script_args:
        - 100
        - 60
      output_format: raw
    output: ALLOWED
```

- `script_file` reads the script from a file instead. A relative path resolves from the step's `working_dir`.
- Dagu sends `EVALSHA` first and falls back to `EVAL` when the server does not have the script cached.
- `script_sha` runs a script already loaded on the server, but only together with `script` or `script_file` as the fallback. Alone, the step fails with `unsupported command`.

## Locks

`lock` takes a lock in Redis before the step's command, pipeline, or script, and releases it afterward:

```yaml
steps:
  - id: rebuild_index
    action: redis.command
    with:
      host: redis.internal
      lock: search-index
      lock_timeout: 60
      pipeline:
        - command: DEL
          key: search:index
        - command: SADD
          key: search:index
          values: [doc-1, doc-2, doc-3]
```

- The lock is the key `dagu:lock:<lock>`, set only if absent, with a random value and an expiry of `lock_timeout` seconds.
- Another step or client that uses the same key waits: Dagu tries `lock_retry` times, `lock_wait` milliseconds apart, then fails the step.
- The lock is not extended. Keep `lock_timeout` above the time the work takes.
- Dagu deletes the key only while it still holds the lock.

## Commands

The action name selects the command: write `get` in the tables as `action: redis.get`. Names with a space, such as `XGROUP CREATE`, use an underscore: `redis.xgroup_create`. **Fields** lists the `with` fields that the command reads.

### Strings {#string-commands}

| Action | Fields |
| --- | --- |
| `get`, `incr`, `decr`, `strlen` | `key` |
| `set` | `key`, `value`, `ttl` (seconds), `nx` or `xx`, `keep_ttl` |
| `setnx`, `setex` | `key`, `value`, `ttl` |
| `getset`, `append` | `key`, `value` |
| `incrby`, `decrby`, `incrbyfloat` | `key`, `value` (the amount) |
| `mget` | `keys` |
| `mset` | `values`: key, value, key, value, and so on |

### Keys {#key-commands}

| Action | Fields |
| --- | --- |
| `del`, `exists` | `key` or `keys` |
| `expire` | `key`, `ttl` |
| `expireat` | `key`, `value` (Unix seconds) |
| `ttl`, `pttl`, `persist`, `type` | `key` |
| `rename`, `renamenx` | `key`, `keys` (the new name first) |
| `keys` | `match`, default `*` |
| `scan` | `match`, `count` (keys per page, default 100). Returns at most 100,000 keys. |

### Hashes {#hash-commands}

| Action | Fields |
| --- | --- |
| `hget`, `hexists` | `key`, `field` |
| `hset` | `key`, and `field` with `value`, or `fields` |
| `hsetnx` | `key`, `field`, `value` |
| `hmset` | `key`, `fields` |
| `hmget`, `hdel` | `key`, `field` or `keys` (field names) |
| `hincrby`, `hincrbyfloat` | `key`, `field`, `value` (the amount) |
| `hgetall`, `hkeys`, `hvals`, `hlen` | `key` |

### Lists {#list-commands}

| Action | Fields |
| --- | --- |
| `lpush`, `rpush` | `key`, `values` |
| `lpop`, `rpop`, `llen` | `key` |
| `blpop`, `brpop` | `key`, `block` (milliseconds, default `timeout`) |
| `lrange`, `ltrim` | `key`, `start`, `stop`. Set `stop: -1` for the end. |
| `lindex` | `key`, `value` (the index) |
| `lset` | `key`, `start` (the index), `value` |
| `linsert` | `key`, `position` (`BEFORE` or `AFTER`), `pivot`, `value` |
| `lrem` | `key`, `value` (the count), `values` (the element, first item) |
| `lmove` | `key` (source), `keys` (destination first), `position` (source side, default `LEFT`). The destination side is `LEFT` unless `fields` sets `destPosition: RIGHT`. |

### Sets {#set-commands}

| Action | Fields |
| --- | --- |
| `sadd`, `srem` | `key`, `values` |
| `smembers`, `scard`, `spop` | `key` |
| `sismember` | `key`, `value` |
| `srandmember` | `key`, `count` (default 1) |
| `sdiff`, `sinter`, `sunion` | `keys` |

### Sorted Sets {#sorted-set-commands}

| Action | Fields |
| --- | --- |
| `zadd` | `key`, `value` (the member), `score` |
| `zrem` | `key`, `values` |
| `zrange`, `zrevrange` | `key`, `start`, `stop`, `with_scores` |
| `zrangebyscore` | `key`, `min`, `max`, `count`, `with_scores` |
| `zcount` | `key`, `min`, `max` |
| `zscore`, `zrank`, `zrevrank` | `key`, `value` (the member) |
| `zincrby` | `key`, `value` (the member), `score` (the amount) |
| `zcard` | `key` |
| `zpopmin`, `zpopmax` | `key`, `count` (default 1) |

### Streams {#stream-commands}

| Action | Fields |
| --- | --- |
| `xadd` | `stream`, `stream_fields`, `stream_id` (default `*`), `max_len` |
| `xread` | `stream`, `stream_id`, `count`, `block` |
| `xreadgroup` | `stream`, `group`, `consumer`, `stream_id` (`>` for new entries), `count`, `block`, `no_ack` |
| `xack` | `stream`, `group`, `keys` (entry IDs) |
| `xrange`, `xrevrange` | `stream`, `min` (default `-`), `max` (default `+`) |
| `xlen`, `xinfo_stream`, `xinfo_groups` | `stream` |
| `xgroup_create` | `stream`, `group`, `stream_id` (default `$`) |
| `xgroup_destroy`, `xpending` | `stream`, `group` |
| `xgroup_delconsumer` | `stream`, `group`, `consumer` |

### Pub/Sub {#pub-sub-commands}

| Action | Fields |
| --- | --- |
| `publish` | `channel`, `message` |

### Server {#server-commands}

| Action | Fields |
| --- | --- |
| `ping`, `dbsize`, `time`, `flushdb`, `flushall`, `client_id`, `client_list` | None |
| `echo` | `value` |
| `info` | `value` (a section, optional) |

## Configuration

### Connection Fields

These go in the DAG-level `redis` block or in a step's `with`, except where noted.

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `url` | No | | `redis://[user:password@]host:port/db`, or `rediss://` for TLS. |
| `host` | No | `localhost` | Server host. |
| `port` | No | `6379` | Server port. |
| `username` | No | | ACL user. |
| `password` | No | | Password. Read it from [secrets](/writing-workflows/secrets). |
| `db` | No | `0` | Database number, `0` to `15`. Not used in cluster mode. |
| `tls` | No | `false` | Connect with TLS 1.2 or later. |
| `tls_skip_verify` | No | `false` | Accept any server certificate. Use only against a test server. |
| `tls_ca` | No | System roots | CA certificate file. Step `with` only. |
| `tls_cert`, `tls_key` | No | | Client certificate and key files, set together. Step `with` only. |
| `mode` | No | `standalone` | `standalone`, `sentinel`, or `cluster`. |
| `sentinel_master` | In sentinel mode | | Name of the monitored master. |
| `sentinel_addrs` | In sentinel mode | | Sentinel `host:port` addresses. |
| `cluster_addrs` | In cluster mode | | Cluster node `host:port` addresses. |
| `max_retries` | No | `3` | Retries of a command after a retryable error, such as a dropped connection. `-1` turns retries off. |

### Step Fields

Command fields, such as `key` and `values`, are listed in [Commands](#commands). A step's `with` also takes:

| Field | Required | Default | Description |
| --- | --- | --- | --- |
| `pipeline` | No | | Commands to send in one round trip. See [Pipelines and Transactions](#pipelines-and-transactions). |
| `multi` | No | `false` | Run `pipeline` as a `MULTI`/`EXEC` transaction. |
| `watch` | No | | Keys to `WATCH` before the `pipeline` transaction. |
| `script` | No | | Lua script. |
| `script_file` | No | | Lua script file. |
| `script_sha` | No | | SHA1 of a loaded script. Needs `script` or `script_file`. |
| `script_keys` | No | | `KEYS` for the script. |
| `script_args` | No | | `ARGV` for the script. |
| `lock` | No | | Lock name. See [Locks](#locks). |
| `lock_timeout` | No | `30` | Lock expiry in seconds. |
| `lock_retry` | No | `10` | Attempts to take the lock. |
| `lock_wait` | No | `100` | Milliseconds between attempts. |
| `output_format` | No | `json` | `json`, `jsonl`, `raw`, or `csv`. |
| `null_value` | No | `null` | Text for a missing entry in `raw` and `csv`. |
| `max_result_size` | No | `10485760` | Largest result in bytes. `0` means no limit. |
| `timeout` | No | `30` | Seconds for taking the lock and running the command. `0` means no limit. |

## Errors and Limits

- `dagu validate` rejects an unknown field, naming a likely misspelling, a `with.command` that differs from the action name, and a value outside the allowed set or range, such as `mode` or `db`. It does not contact Redis.
- Sentinel or cluster mode without its addresses, and `tls_cert` without `tls_key`, fail the step before it connects.
- An action name that is not in [Commands](#commands) passes validation and fails when the step runs, with `unsupported command`.
- `lrange`, `ltrim`, `zrange`, and `zrevrange` default to `start: 0` and `stop: 0`, which selects only the first element.
- `xread` and `xreadgroup` without `block` wait for a new entry until `timeout` ends the step.
- A Redis error, such as `WRONGTYPE`, fails the step with the server's message.
