# SARINA Vision AI — Qwen3-VL

## Status

The SARINA central conversation handler already contains an OpenAI-compatible vision-provider adapter. It routes image-bearing farmer messages to a separately hosted Qwen service and keeps ordinary text conversations on the existing Groq text model.

- Model family: `Qwen3-VL`
- Initial model: `Qwen/Qwen3-VL-2B-Instruct`
- SARINA model alias: `sarina-qwen3-vl-2b`
- Provider mode: self-hosted; no per-request model API fee
- User-facing image attachment: intentionally disabled until the inference service is deployed and verified
- Image persistence: the image data URL is forwarded for inference only; it is not written to chat history or Supabase Storage by this adapter

## Runtime contract

Deploy a private inference server that exposes an OpenAI-compatible endpoint:

`POST https://<private-host>/v1/chat/completions`

The service must support:

1. Chat Completions messages with text plus `image_url` content.
2. Base64 JPEG data URLs in `image_url.url`.
3. JSON-object response format for farmer conversations.
4. Bearer-token authentication.
5. A bounded request size and request timeout.

The SARINA Edge Function validates the configured base URL and sends images only to this dedicated endpoint. Do not expose the inference server directly to the public internet.

## Environment variables

Set these as Supabase Edge Function secrets only after the inference server is deployed and protected:

- `SARINA_QWEN_VISION_BASE_URL`: HTTPS origin ending in `/v1`, for example `https://vision.internal.example/v1`
- `SARINA_QWEN_VISION_API_KEY`: a long random bearer token accepted by the inference gateway
- `SARINA_QWEN_VISION_MODEL`: `sarina-qwen3-vl-2b` (must match the server's served model name)

Never put the bearer token in frontend code, repository files, or client-visible environment variables.

## GPU-backed deployment (recommended for the future production host)

The official Qwen model card documents vLLM serving for Qwen3-VL. On a GPU host with a compatible CUDA/vLLM environment, start the server with a stable SARINA model alias:

```bash
pip install vllm
vllm serve Qwen/Qwen3-VL-2B-Instruct \
  --served-model-name sarina-qwen3-vl-2b \
  --host 127.0.0.1 \
  --port 8000
```

Place an authenticated HTTPS reverse proxy in front of the loopback-bound service. Configure the proxy to enforce a small body limit, rate limits, and an inference timeout. The proxy must forward the bearer token expected by the model service or enforce the token itself.

## Lower-resource evaluation

For a CPU/edge evaluation, the official Qwen GGUF model card documents a quantized Q4_K_M path using llama.cpp:

```bash
llama serve -hf Qwen/Qwen3-VL-2B-Instruct-GGUF:Q4_K_M
```

Before connecting this runtime to SARINA, verify that the exact llama.cpp build supports the required multimodal image data URL format and JSON-object response format. Do not assume compatibility solely because the server exposes an OpenAI-compatible text endpoint.

## Safety and budget controls

- The image path uses the shared SARINA request/rate guard.
- Self-hosted inference is settled at zero external API tokens; it does not consume the existing $10/month external API allowance.
- This does not mean compute is free: server, electricity, bandwidth, and operations still have costs.
- Keep image upload disabled in the farmer UI until endpoint authentication, image handling, JSON output, timeouts, rate limiting, and real-farm photo quality have passed tests.
- Images must not be stored by default. If persistent image records are introduced later, require explicit user consent, private storage, retention controls, and deletion support.
- The model may describe visible evidence and possible explanations, but must not claim a definitive crop diagnosis from one image or recommend pesticides/risky treatments without expert and contextual verification.

## Release checklist

1. Deploy Qwen3-VL on a private host.
2. Verify the served model name is exactly `sarina-qwen3-vl-2b`.
3. Configure the three Supabase secrets above.
4. Test text + base64 JPEG through the Edge Function with an authorized farmer account.
5. Verify the response is valid SARINA farmer JSON (`answer` and optional `farm_registration`).
6. Verify no image bytes or data URL are persisted in `ai_messages`, logs, or analytics.
7. Test a representative set of leaf, trunk, fruit, soil-surface, and irrigation-equipment photos; compare observations with an agricultural specialist.
8. Only after passing the above, enable `CHAT_IMAGE_ATTACHMENTS_ENABLED` in the frontend and publish the main deployment.

## References

- [Official Qwen3-VL-2B-Instruct model card](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct)
- [Official Qwen3-VL-2B-Instruct-GGUF model card](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF)
