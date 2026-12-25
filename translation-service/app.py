"""Private, self-hosted English <-> Bengali model inference service."""
from __future__ import annotations

import os
import threading
from functools import lru_cache

import torch
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer, MarianMTModel, MarianTokenizer

APP_TOKEN = os.environ.get("TRANSLATION_INTERNAL_TOKEN", "")
MAX_TEXT_LENGTH = 2_000
MAX_BATCH = 100
MICRO_BATCH = 16
MAX_INPUT_TOKENS = 256
MODELS = {
    ("en", "bn"): ("udgamlabs/Paar-en-bn", MarianTokenizer, MarianMTModel),
    ("bn", "en"): ("Helsinki-NLP/opus-mt-bn-en", AutoTokenizer, AutoModelForSeq2SeqLM),
}
load_lock = threading.Lock()
model_lock = threading.Lock()

app = FastAPI(title="RCPDL Local Translation Service", docs_url=None, redoc_url=None)


class TranslationRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=MAX_BATCH)
    source: str
    target: str

    @field_validator("texts")
    @classmethod
    def validate_texts(cls, texts: list[str]) -> list[str]:
        if any(not text.strip() or len(text) > MAX_TEXT_LENGTH for text in texts):
            raise ValueError(f"Each text must be 1-{MAX_TEXT_LENGTH} characters")
        return texts


def authorize(token: str | None) -> None:
    if not APP_TOKEN or token != APP_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")


@lru_cache(maxsize=2)
def _load_model(source: str, target: str):
    try:
        name, tokenizer_class, model_class = MODELS[(source, target)]
    except KeyError as error:
        raise HTTPException(status_code=400, detail="Only English and Bengali are supported") from error
    tokenizer = tokenizer_class.from_pretrained(name)
    model = model_class.from_pretrained(name)
    model.eval()
    return name, tokenizer, model


def get_model(source: str, target: str):
    with load_lock:
        return _load_model(source, target)


def translate(texts: list[str], source: str, target: str) -> tuple[str, list[str]]:
    name, tokenizer, model = get_model(source, target)
    unique_texts = list(dict.fromkeys(texts))
    # Group similar-length strings together to avoid wasting compute on padding.
    ordered = sorted(unique_texts, key=len)
    results: dict[str, str] = {}
    with model_lock, torch.inference_mode():
        for offset in range(0, len(ordered), MICRO_BATCH):
            chunk = ordered[offset:offset + MICRO_BATCH]
            encoded = tokenizer(
                chunk,
                return_tensors="pt",
                padding=True,
                truncation=True,
                max_length=MAX_INPUT_TOKENS,
            )
            max_new = min(256, max(24, int(encoded["input_ids"].shape[1]) * 2 + 12))
            generated = model.generate(**encoded, num_beams=1, max_new_tokens=max_new)
            decoded = tokenizer.batch_decode(generated, skip_special_tokens=True)
            for src, dst in zip(chunk, decoded):
                results[src] = dst
    return name, [results[text] for text in texts]


@app.get("/health")
def health():
    return {"ok": True, "modelsLoaded": _load_model.cache_info().currsize}


@app.post("/warm")
def warm_model(x_translation_internal_token: str | None = Header(default=None)):
    authorize(x_translation_internal_token)
    # Load in the background so the website's initial page remains fast.
    threading.Thread(target=lambda: get_model("en", "bn"), daemon=True).start()
    return {"ok": True}


@app.post("/translate")
def translate_route(payload: TranslationRequest, x_translation_internal_token: str | None = Header(default=None)):
    authorize(x_translation_internal_token)
    if (payload.source, payload.target) not in MODELS:
        raise HTTPException(status_code=400, detail="source and target must be en/bn or bn/en")
    model, translations = translate(payload.texts, payload.source, payload.target)
    return {"translations": translations, "source": payload.source, "target": payload.target, "model": model}
