"""Local sentence-transformers embedding adapter (zero external API calls during indexing)."""

from functools import lru_cache

from app.services.ai.base import AIProviderError, EmbeddingProvider, l2_normalize


@lru_cache(maxsize=2)
def _load_sentence_transformer(model_name: str):
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError as exc:
        raise AIProviderError(
            "Local embeddings require 'sentence-transformers' installed in the backend environment.",
            status_code=503,
        ) from exc

    return SentenceTransformer(model_name)


class LocalEmbeddingProvider(EmbeddingProvider):
    """Embedding adapter running locally via sentence-transformers."""

    provider_name = "local"

    def __init__(
        self,
        model_name: str = "intfloat/multilingual-e5-base",
        dimensions: int = 768,
    ) -> None:
        self.model_name = model_name
        self.dimensions = dimensions

    async def embed_texts(self, texts: list[str], task_type: str = "document") -> list[list[float]]:
        if not texts:
            return []

        model = _load_sentence_transformer(self.model_name)
        formatted = texts
        if "e5" in self.model_name.lower():
            prefix = "query: " if task_type == "query" else "passage: "
            formatted = [f"{prefix}{t}" for t in texts]

        raw_vectors = model.encode(formatted, normalize_embeddings=True)
        vectors: list[list[float]] = []
        for vec in raw_vectors:
            values = [float(x) for x in vec.tolist()]
            if len(values) != self.dimensions:
                raise AIProviderError(
                    f"Local model '{self.model_name}' produced {len(values)} dims, expected {self.dimensions}."
                )
            vectors.append(l2_normalize(values))
        return vectors
