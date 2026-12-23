# npm Package Facts

Get the latest version, license, dependency count and last release date of any npm package, in bulk.

## Input

```json
{ "packages": ["express", "@types/node"] }
```

## Output

| Field | Meaning |
| --- | --- |
| `package` | Package name you asked for |
| `latestVersion` | Version tagged `latest` |
| `license` | License of that version |
| `dependencies` | Number of direct runtime dependencies |
| `lastPublishedAt` | When that version was published |
| `error` | Why a lookup failed. Failed lookups are free. |

## Price

You pay per package found. Set a maximum cost per run and the Actor stops when it reaches it.
