# SARINA self-hosted vision service (Qwen3-VL)

This service is the optional, self-hosted image-understanding engine for SARINA. It does not replace the existing Groq text model. The Supabase Edge Function sends farmer images to this service through an authenticated OpenAI-compatible endpoint.

## Model

- Model: `Qwen/Qwen3-VL-2B-Instruct-GGUF`
- Quantization: `Q4_K_M`
- Runtime: `llama.cpp` server
- API model alias: `sarina-qwen3-vl-2b`
- License shown by the official GGUF repository: Apache-2.0
- Model file: about 1.11 GB; Q8 vision projector: about 445 MB

Official model files and usage: https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF

## Prepare the model files

Install the Hugging Face CLI and download the two required files:

```bash
python -m pip install -U huggingface_hub
mkdir -p models
hf download Qwen/Qwen3-VL-2B-Instruct-GGUF \
  Qwen3VL-2B-Instruct-Q4_K_M.gguf \
  mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf \
  --local-dir ./models
```

## Run with Docker

Copy `.env.example` to `.env` and replace the placeholder with a long random secret. Keep this secret private; it must match the Supabase Edge Function secret.

```bash
cp .env.example .env
docker compose up -d
docker compose logs -f qwen-vision
```

The service listens on port 8080 inside the server. Do not expose this port directly to the public internet. Put it behind an HTTPS reverse proxy, require the same API key, and restrict inbound traffic with a firewall. The Supabase function expects a base URL ending in `/v1`.

## Connect Supabase

Set these Edge Function secrets for the SARINA project:

```bash
supabase secrets set \
  SARINA_QWEN_VISION_BASE_URL="https://YOUR-VISION-HOST.example/v1" \
  SARINA_QWEN_VISION_API_KEY="YOUR_LONG_RANDOM_SECRET" \
  SARINA_QWEN_VISION_MODEL="sarina-qwen3-vl-2b"
```

The code validates HTTPS for non-local endpoints and sends images only to this authenticated endpoint. Image data is sent for inference only; SARINA does not store the image in its chat database or Supabase Storage. Only the farmer's accompanying text and SARINA's reply are persisted.

## Resource notes

The quantized model is deliberately small for an initial evaluation, but free model weights do not make compute free. CPU-only inference may be slow. Measure memory, response latency, and thermal/CPU load on the actual host before enabling farmer uploads. A GPU can accelerate inference; the CUDA llama.cpp image and GPU layer settings should be selected only after the target server is known.

Start with one image per request, the application's existing 1280-pixel image resize, and a short answer. Do not use this model as the sole basis for a definitive disease diagnosis or pesticide prescription.

## Activation gate

The chat image attachment control remains disabled in the frontend until all of the following are true:

1. The model service is running and protected by HTTPS plus an API key.
2. The three Supabase secrets above are configured.
3. A real authenticated test confirms image input, Persian output, JSON extraction, and acceptable latency.
4. The frontend image control is enabled in a separate reviewed change and the production build is verified.
