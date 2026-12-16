from app.providers import providers as setting
from app.providers.base import Provider, ProviderError, StreamEvent
from app.providers.anthropic_provider import AnthropicProvider
from app.providers.openai_compatible import OpenAICompatibleProvider

PROVIDERS: dict[str, Provider] = {"anthropic": AnthropicProvider()}
_custom: dict[str, OpenAICompatibleProvider] = {}


def entries() -> list[dict]:
    return [e for e in setting.load()["list"] if e["id"] not in PROVIDERS]


def custom() -> list[OpenAICompatibleProvider]:
    out = []
    for e in entries():
        known = _custom.get(e["id"])
        if known is None or known.entry != e:
            known = _custom[e["id"]] = OpenAICompatibleProvider(e)
        out.append(known)
    return out


def get(name: str = "anthropic") -> Provider:
    if name in PROVIDERS:
        return PROVIDERS[name]
    for p in custom():
        if p.name == name:
            return p
    raise ProviderError(f"No provider {name}; Format has {', '.join([*PROVIDERS, *(p.name for p in custom())])}")


def provider_of(model_id: str) -> str:
    head = model_id.split("/", 1)[0] if "/" in model_id else ""
    return head if head and any(p.name == head for p in custom()) else "anthropic"


__all__ = ["Provider", "ProviderError", "StreamEvent", "PROVIDERS", "get", "custom", "entries", "provider_of", "setting"]
