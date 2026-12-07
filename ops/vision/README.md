# SARINA Vision Engine — Qwen3-VL

This is a separate, self-hosted vision service. It does not replace the existing Groq text model and it does not require a paid inference API. Compute, hosting, bandwidth and operations still have infrastructure costs.

## Selected model

- Model: `Qwen/Qwen3-VL-2B-Instruct`
- SARINA model alias: `sarina-qwen3-vl-2b`
- License: Apache 2.0 (verify the model card and license again when upgrading).
- Official model card: https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct
- Official serving guidance: https://docs.vllm.ai/projects/recipes/en/stable/Qwen/Qwen3-VL.html

The 2B model is an initial quality/latency experiment, not a promise of production-grade agronomic diagnosis. Keep expert review and the existing safety rules.

## Serving contract already implemented in SARINA

The Edge Function `sarina-central-intelligence` sends image requests to an OpenAI-compatible `/v1/chat/completions` endpoint. Configure these Edge Function secrets only after the inference host is secured:

- `SARINA_QWEN_VISION_BASE_URL`: HTTPS origin plus `/v1`, for example `https://vision.example.net/v1` (no trailing path beyond `/v1`).
- `SARINA_QWEN_VISION_API_KEY`: a long random service credential accepted by the inference gateway.
- `SARINA_QWEN_VISION_MODEL`: `sarina-qwen3-vl-2b`.

Set them with the Supabase CLI from a trusted operator environment; never put the key in Vite variables, the browser, Git, chat, or logs:

```sh
supabase secrets set \
  SARINA_QWEN_VISION_BASE_URL='https://vision.example.net/v1' \
  SARINA_QWEN_VISION_API_KEY='REPLACE_WITH_A_LONG_RANDOM_SECRET' \
  SARINA_QWEN_VISION_MODEL='sarina-qwen3-vl-2b'
```

## Initial GPU host (vLLM)

Use a separate Linux host with a supported NVIDIA GPU and enough VRAM for model weights plus image processing and KV cache. The BF16 model weights alone are approximately 4.3 GB; 8 GB VRAM should be treated as an experiment, not a guaranteed production minimum. A larger GPU gives more room for concurrency and context.

Install a current vLLM release with Qwen3-VL support (vLLM 0.11.0 or newer per the Qwen serving guide), then start the OpenAI-compatible server:

```sh
python -m venv .venv
. .venv/bin/activate
pip install --upgrade 'vllm>=0.11.0'
export SARINA_QWEN_VISION_API_KEY='USE_THE_SAME_LONG_RANDOM_SECRET_AS_SUPABASE'
vllm serve Qwen/Qwen3-VL-2B-Instruct \
  --served-model-name sarina-qwen3-vl-2b \
  --host 0.0.0.0 \
  --port 8000 \
  --api-key "$SARINA_QWEN_VISION_API_KEY" \
  --max-model-len 8192
```

Do not expose port 8000 directly to the public internet. Put it behind an HTTPS reverse proxy or a private authenticated gateway, enforce request-size and rate limits, allow only the required traffic, and keep the API key out of access logs. The public HTTPS gateway URL is what goes into `SARINA_QWEN_VISION_BASE_URL`.

## Smoke test

From a trusted machine that can reach the secured gateway:

```sh
curl --fail-with-body \
  -H "Authorization: Bearer $SARINA_QWEN_VISION_API_KEY" \
  "$SARINA_QWEN_VISION_BASE_URL/models"
```

Then send one non-sensitive test image through the OpenAI-compatible chat-completions API and verify that the response contains `choices[0].message.content`. Test Persian answers, blurry images, multiple visible symptoms, invalid image data, timeout behavior, and refusal to make a definitive diagnosis from a photo alone.

## SARINA safety and cost boundaries

- Image attachments remain hidden in the farmer UI until the host is deployed, the endpoint smoke test passes, and an end-to-end production test is approved.
- The Edge Function accepts only compressed JPEG data URLs up to its existing size limit; images are not stored in chat history or Supabase Storage.
- Vision requests use the shared authenticated request/rate guard but settle zero external API tokens because inference is self-hosted. Server compute and bandwidth are still real costs and must be monitored.
- Text conversations continue to use the existing Groq model and the existing $10/month external API hard limit.
- Qwen output is advisory. It must distinguish visible observations from hypotheses, request a better photo when needed, and never prescribe pesticides or risky treatments from an image alone.
- Do not enable public farmer uploads until a human has reviewed a representative evaluation set of real agricultural photos and the privacy, load, and failure paths have been checked.

## Current rollout state

The code path is prepared in `supabase/functions/sarina-central-intelligence/_shared/public-conversation.ts`. The farmer attachment UI is intentionally feature-gated off in `src/SarinaCompanion.tsx` until the self-hosted endpoint is available and verified. No inference host, secret, paid API, database migration, or public image feature is created by this document.
