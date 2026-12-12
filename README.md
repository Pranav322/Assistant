# Contextly - RAG Chatbot Platform 
  
Welcome to **Contextly**, a production-ready RAG (Retrieval-Augmented Generation) chatbot platform designed to be powerful, scalable, and easy to deploy.
 
## Overview

Contextly allows you to create custom chatbots trained on your own data. It features a robust backend for processing and vector search, a modern dashboard for management, and a lightweight widget for embedding chats on any website.  

### Key Features
- **Hybrid Search**: Combines vector semantic search with keyword search for optimal retrieval.
- **Semantic Chunking**: Intelligently splits documents to preserve context.
- **Async Processing**: Heavy lifting (ingestion, embedding) is handled in the background by Dramatiq workers.
- **Widget Integration**: Easily embeddable chat widget for semantic search on your site. 

---
 
## Project Structure

The repository is organized into three main components:

- **Backend** (`/backend`): The core logic, API, and background workers. Built with **FastAPI**, **PostgreSQL** (`pgvector`), and **Redis**.
- **Frontend** (`/frontend`): The user dashboard and widget UI. Built with **Next.js**, **React**, and **TailwindCSS**.
- **Contextly Widget** (`/contextly-widget`): A framework-agnostic NPM package for embedding the chatbot.
 
---

## Quick Start (local)

Prerequisites: Docker (or OrbStack), [uv](https://docs.astral.sh/uv/), Node with pnpm.

```bash
make dev-setup     # first time only: creates backend/.env and frontend/.env.local from the templates
# fill in the blanks (Azure OpenAI keys, Firebase service-account path, Firebase web keys)
make dev-up        # Postgres (pgvector), Redis and S3-compatible storage in Docker, plus DB setup
make dev-api       # API on http://localhost:8001      (own terminal)
make dev-worker    # background worker                  (own terminal)
make dev-web       # frontend on http://localhost:3000  (own terminal)
```

Other commands: `make dev-test` (backend tests on a separate `chatbot_test` database), `make dev-logs`,
`make dev-down` (stop, keep data), `make dev-reset` (stop and delete local data). Run `make help` for the list.

Local ports: Postgres 15432, Redis 16379, storage 18333. Sign-in uses the real Firebase project and AI uses
your real Azure OpenAI resource; the database and file storage are local and throwaway. The `.env` files are
gitignored. Production runs from `backend/docker-compose.yml` (see `AGENTS.md`).

---

## Backend Documentation

Located in `/backend`. **[Read the Backend Guide](backend/README.md)**

### Core Stack
- **API**: FastAPI
- **Database**: PostgreSQL with `pgvector`
- **Queue**: Redis + Dramatiq
- **LLM**: Azure OpenAI (extensible to others)

### Configuration
Create a `.env` file in the `backend/` directory. See `backend/.env.example` for a template.

**Key Environment Variables:**
- `DATABASE_URL`: Connection string for PostgreSQL.
- `REDIS_URL`: Connection string for Redis.
- `AZURE_OPENAI_API_KEY`: Your LLM provider key.
- `JWT_SECRET`: Secret for signing auth tokens.

For a full list of configuration options, please refer to `backend/README.md`.

---

## Frontend Documentation

Located in `/frontend`. **[Read the Frontend Guide](frontend/README.md)**

### Routes
- `/` - Marketing Landing Page
- `/projects` - Main Dashboard
- `/auth/*` - Authentication logic
- `/widget` - The iframe rendering the chat interface

### Commands
- `npm run dev`: Start development server.
- `npm run build`: Build for production.

---

## Widget Package

The `contextly-widget` is available as an NPM package for easy integration. **[Read the Widget Guide](contextly-widget/README.md)**

```bash
npm install contextly-widget
```

It allows you to inject the chat bubble into any website with a simple script tag or import, keeping your host site's styles clean by using an iframe/shadow DOM.

---

## Deployment

### Docker
The backend is fully containerized. To deploy updates:
1. Ensure your `.env` and Firebase credentials are in the `backend/` directory on your server.
2. The GitHub Action (`.github/workflows/deploy.yml`) will automatically build and deploy changes pushed to `main` (specifically for changes in `backend/`).

### Frontend
The frontend is a standard Next.js application, deployable to Vercel or any container service.

---

*Built with ❤️ by me , Antigravity , chatgpt , grok.ai , deepseek , claude , gemini*
