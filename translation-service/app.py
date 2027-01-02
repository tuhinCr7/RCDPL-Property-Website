# """Private, self-hosted English <-> Bengali model inference service."""
# from __future__ import annotations

# import hmac
# import logging
# import os
# import threading
# from functools import lru_cache

# import torch
# from fastapi import FastAPI, Header, HTTPException
# from pydantic import BaseModel, Field, field_validator
# from transformers import AutoModelForSeq2SeqLM, AutoTokenizer, MarianMTModel, MarianTokenizer

# logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
# logger = logging.getLogger("rcpdl.translation")

# APP_TOKEN = os.environ.get("TRANSLATION_INTERNAL_TOKEN", "")
# MAX_TEXT_LENGTH = 2_000
# MAX_BATCH = 100
# MICRO_BATCH = 16
# MAX_INPUT_TOKENS = 256
# MODELS = {
#     ("en", "bn"): ("udgamlabs/Paar-en-bn", MarianTokenizer, MarianMTModel),
#     ("bn", "en"): ("Helsinki-NLP/opus-mt-bn-en", AutoTokenizer, AutoModelForSeq2SeqLM),
# }
# load_lock = threading.Lock()
# model_lock = threading.Lock()
# status_lock = threading.Lock()
# model_status: dict[str, str] = {f"{src}->{tgt}": "not_loaded" for src, tgt in MODELS}
# model_errors: dict[str, str] = {}

# if not APP_TOKEN:
#     logger.warning(
#         "TRANSLATION_INTERNAL_TOKEN is not set; protected endpoints will return 401. "
#         "Start uvicorn with --env-file .env or export the token."
#     )

# app = FastAPI(title="RCPDL Local Translation Service", docs_url=None, redoc_url=None)


# class TranslationRequest(BaseModel):
#     texts: list[str] = Field(min_length=1, max_length=MAX_BATCH)
#     source: str
#     target: str

#     @field_validator("texts")
#     @classmethod
#     def validate_texts(cls, texts: list[str]) -> list[str]:
#         if any(not text.strip() or len(text) > MAX_TEXT_LENGTH for text in texts):
#             raise ValueError(f"Each text must be 1-{MAX_TEXT_LENGTH} characters")
#         return texts


# def authorize(token: str | None) -> None:
#     if not APP_TOKEN or not token or not hmac.compare_digest(token, APP_TOKEN):
#         raise HTTPException(status_code=401, detail="Unauthorized")


# @lru_cache(maxsize=2)
# def _load_model(source: str, target: str):
#     try:
#         name, tokenizer_class, model_class = MODELS[(source, target)]
#     except KeyError as error:
#         raise HTTPException(status_code=400, detail="Only English and Bengali are supported") from error
#     logger.info("Loading translation model %s (%s -> %s)", name, source, target)
#     tokenizer = tokenizer_class.from_pretrained(name)
#     model = model_class.from_pretrained(name)
#     model.eval()
#     logger.info("Loaded translation model %s (%s -> %s)", name, source, target)
#     return name, tokenizer, model


# def get_model(source: str, target: str):
#     pair = f"{source}->{target}"
#     with load_lock:
#         with status_lock:
#             if model_status.get(pair) != "loaded":
#                 model_status[pair] = "loading"
#                 model_errors.pop(pair, None)
#         try:
#             loaded = _load_model(source, target)
#         except Exception as error:
#             logger.exception("Failed to load model for %s", pair)
#             with status_lock:
#                 model_status[pair] = "error"
#                 model_errors[pair] = str(error)[:240]
#             raise
#         with status_lock:
#             model_status[pair] = "loaded"
#             model_errors.pop(pair, None)
#         return loaded


# def _warm_in_background(source: str, target: str) -> None:
#     pair = f"{source}->{target}"
#     with status_lock:
#         if model_status.get(pair) in ("loaded", "loading"):
#             return
#         model_status[pair] = "loading"

#     def run() -> None:
#         try:
#             get_model(source, target)
#         except Exception:
#             # Error is already recorded and logged inside get_model.
#             pass

#     threading.Thread(target=run, daemon=True).start()


# def translate(texts: list[str], source: str, target: str) -> tuple[str, list[str]]:
#     name, tokenizer, model = get_model(source, target)
#     unique_texts = list(dict.fromkeys(texts))
#     # Group similar-length strings together to avoid wasting compute on padding.
#     ordered = sorted(unique_texts, key=len)
#     results: dict[str, str] = {}
#     with model_lock, torch.inference_mode():
#         for offset in range(0, len(ordered), MICRO_BATCH):
#             chunk = ordered[offset:offset + MICRO_BATCH]
#             encoded = tokenizer(
#                 chunk,
#                 return_tensors="pt",
#                 padding=True,
#                 truncation=True,
#                 max_length=MAX_INPUT_TOKENS,
#             )
#             max_new = min(256, max(24, int(encoded["input_ids"].shape[1]) * 2 + 12))
#             generated = model.generate(**encoded, num_beams=1, max_new_tokens=max_new)
#             decoded = tokenizer.batch_decode(generated, skip_special_tokens=True)
#             for src, dst in zip(chunk, decoded):
#                 results[src] = dst
#     return name, [results[text] for text in texts]


# @app.get("/health")
# def health():
#     with status_lock:
#         models_snapshot = dict(model_status)
#         errors_snapshot = dict(model_errors)
#     return {
#         "ok": True,
#         "configured": bool(APP_TOKEN),
#         "modelsLoaded": _load_model.cache_info().currsize,
#         "models": models_snapshot,
#         "errors": errors_snapshot,
#     }


# @app.post("/warm")
# def warm_model(x_translation_internal_token: str | None = Header(default=None)):
#     authorize(x_translation_internal_token)
#     _warm_in_background("en", "bn")
#     return {"ok": True}


# @app.post("/translate")
# def translate_route(payload: TranslationRequest, x_translation_internal_token: str | None = Header(default=None)):
#     authorize(x_translation_internal_token)
#     if (payload.source, payload.target) not in MODELS:
#         raise HTTPException(status_code=400, detail="source and target must be en/bn or bn/en")
#     try:
#         model, translations = translate(payload.texts, payload.source, payload.target)
#     except HTTPException:
#         raise
#     except Exception as error:
#         logger.exception("Translation failed for %s -> %s", payload.source, payload.target)
#         raise HTTPException(status_code=503, detail=f"Translation inference failed: {error}") from error
#     return {"translations": translations, "source": payload.source, "target": payload.target, "model": model}
