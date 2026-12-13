# AI API configuration · v0.1.3

**Outcome** — A trusted operator supplies an API URL and port and Aurvenik detects how to reach the default model. This replaces the provider selection in v0.1.2.

| Task | Contract | Repetition and evidence |
| --- | --- | --- |
| API-001 | Check local model catalogs at `/model/info`, `/v1/models` and `/api/tags`. Show only supported results, available limits and the detected chat route. | Connection checks use bounded reads, never write a setting and never follow redirects. Reject remote destinations, credentials in URLs and unsupported paths. |
| API-002 | Ask for a bearer key on an authentication challenge. Try the key for this exact origin if already on file. | Store a new key only on Save. The host keeps a private file per origin. Never return a key in settings, diagnostics or receipt data. Switching URL or port clears an entered secret. |
| API-003 | Select `default`, including the native tag `default:latest` when applicable. Test with one sample question. | With no default, stop before inference. Never select another named model. Reject stale discovery results after edits. The sample test never reads sales. |
| API-004 | Save the connection for Ask AI. Existing operator-selected configurations remain readable. | Repeating Save leaves the same configuration. Only the validated sales intent may read the local figures. Manual checkout continues when the API is offline. |

Use `pnpm test` and `pnpm test:e2e` with simulated API replies. Confirm the result on the owner's server separately. Hardware, public internet endpoints, gateway administration and write operations are outside this change.
