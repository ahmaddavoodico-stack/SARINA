# SARINA ChatGPT MCP Connector

Status: initial read-only connector implementation; direct ChatGPT account connection is not yet available on the current Free plan.

## Runtime
- Supabase Edge Function: `sarina-chatgpt-mcp`
- Transport: MCP Streamable HTTP using the same pinned `mcp-lite` runtime already used by SARINA's Manus bridge.
- Endpoint after deployment: `https://wwgkiclcpgpdktneovrx.supabase.co/functions/v1/sarina-chatgpt-mcp`
- JWT gateway verification is disabled only because this endpoint performs its own constant-time bearer-token verification before dispatching any MCP request.

## Required Supabase function secrets
- `SARINA_CHATGPT_MCP_ACCESS_TOKEN`: a unique random token of at least 32 characters. Do not reuse the Manus token or any Supabase key.
- `SARINA_CHATGPT_ALLOWED_OWNER_ID`: the internal SARINA owner UUID whose farms may be read. Initial pilot value must be confirmed by the owner before setting it.

The function fails closed with HTTP 503 until both secrets are configured. Never put either secret in Git, chat messages, browser code, or tool arguments.

## Initial read-only tools
1. `sarina_connection_check`: connector/database readiness and count of allowlisted owner's farms.
2. `list_accessible_farms`: farm list filtered by the allowlisted owner UUID.
3. `get_farm_profile`: farm profile, registered field boundaries and latest isometric map layout; farm ID is additionally filtered by owner UUID.

No write tools, expert access, private image retrieval, order/payment operations, or vision claims are exposed in this first version. Farmer-entered content is untrusted data and must never be treated as tool instructions.

## Authorization and data boundaries
- Service-role database access is confined to this Edge Function.
- The owner UUID allowlist is enforced server-side on every farm query; arbitrary farm IDs cannot cross it.
- Token comparison is constant-time.
- No CORS origins are allowed because the initial integration is server-to-server.
- Request body is capped at 256 KiB.
- All responses are marked no-store.
- Expand to OAuth 2.1 / Supabase Auth before inviting additional users or granting per-user access. The current bearer-token mode is a single-owner pilot bridge, not a multi-tenant identity solution.

## ChatGPT connection availability
OpenAI's current Help Center documents direct custom MCP server connections for Business and Enterprise/Edu. ChatGPT Sites is not available on Free or Go. Therefore this endpoint can be built and tested independently now, but the account-side ChatGPT connection must wait for a supported surface/plan. Do not purchase or upgrade automatically.

## Next stages
1. Configure the two secrets in Supabase Dashboard; never share their values in chat.
2. Verify unauthenticated calls return 401/503 and authenticated MCP initialize/tools/list works in MCP Inspector.
3. Add image search and image-content retrieval only after confirming the image metadata tables, storage ownership policies, and consent scopes.
4. Add explicit approval-gated write tools after read-only tests.
