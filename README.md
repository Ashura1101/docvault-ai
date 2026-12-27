# DocVault AI

**DocVault AI** es una aplicación web full-stack orientada a producción que combina **extracción multi-formato con 0 tokens de IA** (PDF, DOCX, XLSX, PPTX → Markdown limpio), **optimización cuantificada de tokens (`tiktoken`)** y un **asistente RAG privado multi-tenant** sobre PostgreSQL + `pgvector` (Supabase), con énfasis estricto en **arquitectura de base de datos, seguridad de aplicaciones y eficiencia en IA**.

---

## Live Demo (Producción)

| Servicio | URL | Stack |
| :--- | :--- | :--- |
| **Frontend (Vercel)** | https://docvault-ai-five.vercel.app | Next.js 15 + React 19 + TypeScript + Tailwind CSS |
| **Backend API (Render)** | https://docvault-ai-api.onrender.com ([Swagger `/docs`](https://docvault-ai-api.onrender.com/docs)) | Python 3.11 + FastAPI + Docker |
| **Base de Datos** | Supabase PostgreSQL | `pgvector` + Row Level Security (RLS) |

> *Nota:* El backend en Render utiliza el plan gratuito, por lo que la primera petición tras un periodo de inactividad puede tardar ~30–50 segundos mientras el contenedor despierta (*cold start*).

---

## Arquitectura del Sistema

```mermaid
flowchart LR
    UI["Next.js App Router + Tailwind"] -->|JWT Bearer| API["FastAPI Backend"]
    API --> VAL["File Validator (Magic Bytes, <=10MB, Anti-Macro)"]
    VAL --> EXT["0-Token Extractor (PyMuPDF, python-docx, openpyxl, python-pptx)"]
    EXT --> TOK["Token Savings Calculator (tiktoken)"]
    EXT --> DB[("Supabase PostgreSQL + pgvector + RLS")]
    API --> RAG["RAG Service (Chunker ~400t + PII Redactor + Anti-Injection)"]
    RAG -->|Top-4 Cosine Similarity scoped by user_id| DB
    RAG -->|Strategy Pattern| AI["LLM & Embeddings (Gemini / Groq / Local E5)"]
```

---

## Controles de Seguridad Implementados

| Área | Implementación |
| :--- | :--- |
| **Aislamiento Multi-Tenant** | Filtros estrictos por `user_id` en SQLAlchemy **+** `ENABLE` / `FORCE ROW LEVEL SECURITY` en `documents`, `document_chunks` y `chat_messages` usando `set_config('app.current_user_id', :uid, true)` por transacción. |
| **Validación Real de Archivos** | Verificación binaria de *magic bytes* (`%PDF-` y contenedores ZIP `PK\x03\x04` + XML interno `word/document.xml`, `xl/workbook.xml`, `ppt/presentation.xml`), tope de 10 MB, límite anti zip-bomb, rechazo de PDFs con scripts (`/JavaScript`, `/JS`, `/Launch`) y bloqueo de macros VBA (`vbaProject.bin`, `.docm`, `.xlsm`, `.pptm`). |
| **Privacidad (PII Redaction)** | Opción activable por el usuario (`pii_redactor.py`) que enmascara correos, teléfonos, tarjetas de pago e identificaciones (`[REDACTED_*]`) antes de enviar texto o fragmentos a APIs externas. |
| **Anti-Prompt Injection** | Delimitación explícita `<retrieved_context>...</retrieved_context>` en el `SYSTEM_PROMPT`, instruyendo al LLM a tratar todo contenido recuperado únicamente como datos no confiables y exigir citas verificables. |
| **Auth, Rate Limiting & Secretos** | Hashing `bcrypt`, tokens `PyJWT`, ventana deslizante por IP/usuario en `/api/auth/*`, `/api/documents/extract` (`429`), `/api/documents/{id}/index` (`429`) y `/api/chat` (`429`). Cero credenciales en el código fuente. |

---

## Estructura del Proyecto

```text
ContextLite/
├── .env.example
├── .gitignore
├── docker-compose.yml                      # PostgreSQL 16 + pgvector local
├── render.yaml                             # Blueprint de deploy para Render (Backend Docker)
├── .github/workflows/ci.yml                # CI automático: pytest + tsc + next build
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml
│   ├── requirements.txt
│   ├── migrations/
│   │   └── 001_initial_schema_rls.sql      # Tablas, índice HNSW pgvector y políticas RLS
│   ├── app/
│   │   ├── main.py                         # FastAPI app, CORS y routers
│   │   ├── core/
│   │   │   ├── config.py                   # Pydantic Settings (.env)
│   │   │   ├── database.py                 # Pool SQLAlchemy + apply_rls_context()
│   │   │   ├── security.py                 # bcrypt + PyJWT
│   │   │   └── rate_limit.py               # Sliding-window rate limiter
│   │   ├── models/                         # User, Document, DocumentChunk, ChatMessage
│   │   ├── schemas/                        # Auth, Document, Chat schemas
│   │   ├── services/
│   │   │   ├── file_validator.py           # Magic bytes, tamaño, integridad y anti-macro
│   │   │   ├── extractor.py                # Conversión 0-tokens a Markdown + ahorro tiktoken
│   │   │   ├── chunker.py                  # Chunking ~400 tokens / 50 overlap por encabezados
│   │   │   ├── pii_redactor.py             # Regex PII masking
│   │   │   ├── rag.py                      # Indexación, búsqueda pgvector top-4 y chat grounded
│   │   │   └── ai/                         # Patrón Strategy/Adapter (Gemini, Groq, Local E5)
│   │   └── api/
│   │       ├── deps.py                     # Validación JWT + activación RLS
│   │       └── routes/                     # health.py, auth.py, documents.py, chat.py
│   └── tests/
│       ├── conftest.py
│       ├── test_phase1_extraction.py       # 8 pruebas: auth, extracción, magic bytes, macros, RLS API
│       └── test_phase2_rag_security.py     # 6 pruebas: chunking, PII, aislamiento RAG, rate limit
└── frontend/
    ├── .env.example
    ├── src/app/                            # Dashboard, /login, /register
    ├── src/components/                     # FileDropzone, TokenStatsCards, MarkdownPreview,
    │                                       # DocumentHistory, RagChatPanel, AuthForm, Navbar
    └── src/lib/                            # Cliente HTTP tipado y modelos TS
```

---

## API Endpoints

| Método | Ruta | Descripción | Auth / Protección |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Estado del servicio | Público |
| `POST` | `/api/auth/register` | Registro de usuario | Rate Limit |
| `POST` | `/api/auth/login` | Inicio de sesión (JWT) | Rate Limit |
| `POST` | `/api/auth/refresh` | Renovar sesión deslizante (hasta 3 días de inactividad) | JWT + Rate Limit |
| `GET` | `/api/auth/me` | Perfil autenticado | JWT |
| `POST` | `/api/documents/extract` | Validar, extraer Markdown 0-tokens y auto-indexar | JWT + RLS + Rate Limit |
| `POST` | `/api/documents/{id}/index` | Generar/regenerar chunks + embeddings `pgvector` | JWT + RLS + Rate Limit |
| `GET` | `/api/documents` | Listar historial privado con conteo de fragmentos | JWT + RLS |
| `GET` | `/api/documents/{id}` | Obtener detalle y Markdown extraído | JWT + RLS |
| `DELETE` | `/api/documents/{id}` | Eliminar documento y sus vectores (cascada) | JWT + RLS |
| `POST` | `/api/chat` | RAG Top-4 privado, filtro PII opcional, citas y tokens | JWT + RLS + Rate Limit |
| `GET` | `/api/chat/history` | Historial de conversación del usuario | JWT + RLS |
| `DELETE` | `/api/chat/history` | Limpiar historial del usuario | JWT + RLS |

---

## Setup Local (Supabase o Docker)

### 1. Base de Datos (Supabase PostgreSQL + `pgvector`)
1. En **Supabase → SQL Editor**, ejecuta [`backend/migrations/001_initial_schema_rls.sql`](backend/migrations/001_initial_schema_rls.sql).
2. Copia la **Connection String** en **Connect → URI → Transaction pooler** (puerto `6543`).

*(Alternativa local con Docker: `docker compose up -d` levanta `pgvector/pgvector:pg16` con la migración aplicada).*

### 2. Variables de Entorno
1. Copia [`.env.example`](.env.example) a `.env` en la raíz y completa:
   - `DATABASE_URL` (Connection String de Supabase).
   - `JWT_SECRET_KEY` (`python -c "import secrets; print(secrets.token_urlsafe(48))"`).
   - `GEMINI_API_KEY` (Google AI Studio) o `GROQ_API_KEY` según `LLM_PROVIDER` / `EMBEDDING_PROVIDER`.
2. Copia [`frontend/.env.example`](frontend/.env.example) a `frontend/.env.local`.

### 3. Arranque Local

```powershell
# Terminal 1 — Backend (FastAPI)
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

```powershell
# Terminal 2 — Frontend (Next.js)
cd frontend
npm install
npm run dev
```

Abre `http://localhost:3000`.

---

## Uso Local Offline (PDFs > 10 MB, sin servidor)

Si necesitas extraer Markdown limpio de documentos pesados en tu PC sin depender de Render/Supabase ni del tope web de 10 MB:

- **Opción rápida (Windows):** haz doble clic en [`tools/Extraer_Markdown_Local.bat`](tools/Extraer_Markdown_Local.bat) para elegir tus archivos, o arrastra un PDF/DOCX/XLSX/PPTX encima del `.bat`. Generará el `.md` en la misma carpeta y, si es un solo archivo, lo copiará automáticamente al portapapeles.
- **Por consola:**

```powershell
.\backend\.venv\Scripts\python.exe tools\extract_local.py "ruta\a\tu_documento.pdf"
```

---

## Pruebas Automatizadas (15/15)

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

- **Fase 1 (`test_phase1_extraction.py` — 8 tests):** registro/login, extracción válida de PDF/DOCX/XLSX/PPTX, rechazo de `.txt` renombrado a `.pdf`, rechazo de ZIP falso y PDF corrupto, bloqueo de macros `.docm`/`vbaProject.bin`, rechazo `> 10 MB` (`413`), aislamiento multi-tenant entre usuarios (`404`) y rate limiting (`429`).
- **Fase 2 (`test_phase2_rag_security.py` — 6 tests):** chunking Markdown con solapamiento, enmascarado PII (correos, teléfonos, tarjetas, IDs), **aislamiento RAG multi-tenant** (Usuario B no puede acceder a fragmentos del Usuario A ni forzando `document_id` ni buscando en todos los documentos), citas y conteo exacto de tokens, redacción PII previa al LLM y rate limiting en `/api/chat` (`429`).

---

## Deploy en Producción (Render + Vercel)

1. **Supabase Hardening:** Para aplicar RLS incluso a nivel de conexión en producción, crea el rol sin `BYPASSRLS` documentado al final de [`001_initial_schema_rls.sql`](backend/migrations/001_initial_schema_rls.sql) (`docvault_app`) y úsalo en `DATABASE_URL`.
2. **Backend (Render):** Conecta el repositorio usando [`render.yaml`](render.yaml) (construye [`backend/Dockerfile`](backend/Dockerfile)) y configura las variables privadas (`DATABASE_URL`, `JWT_SECRET_KEY`, `GEMINI_API_KEY`, `CORS_ORIGINS=https://tu-app.vercel.app`).
3. **Frontend (Vercel):** Configura Root Directory en `frontend` y define `NEXT_PUBLIC_API_URL=https://tu-backend.onrender.com`.
