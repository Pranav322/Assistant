# Local development. Run `make help`.
DEV_COMPOSE = docker compose -f backend/docker-compose.dev.yml

.PHONY: help dev-setup dev-up dev-down dev-reset dev-logs dev-api dev-worker dev-web dev-test

help:
	@echo "make dev-setup   copy the env templates (first time only)"
	@echo "make dev-up      start Postgres, Redis and local S3, and prepare the database"
	@echo "make dev-api     run the API on http://localhost:8001   (own terminal)"
	@echo "make dev-worker  run the background worker             (own terminal)"
	@echo "make dev-web     run the frontend on http://localhost:3000 (own terminal)"
	@echo "make dev-test    run the backend tests against the local database"
	@echo "make dev-logs    follow container logs"
	@echo "make dev-down    stop containers, keep data"
	@echo "make dev-reset   stop containers and DELETE local data"

dev-setup:
	@test -f backend/.env || (cp backend/.env.local.example backend/.env && echo "created backend/.env, fill in the blanks")
	@test -f frontend/.env.local || (cp frontend/.env.local.example frontend/.env.local && echo "created frontend/.env.local, fill in the blanks")

dev-up:
	$(DEV_COMPOSE) up -d --wait postgres redis storage
	$(DEV_COMPOSE) run --rm storage-init
	# The database is built from schema.sql, so tell Alembic it is already at the latest revision.
	cd backend && uv run alembic stamp head

dev-down:
	$(DEV_COMPOSE) down

dev-reset:
	$(DEV_COMPOSE) down -v

dev-logs:
	$(DEV_COMPOSE) logs -f

dev-api:
	cd backend && uv run uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload

dev-worker:
	cd backend && uv run dramatiq app.worker app.worker.tasks --processes 1 --threads 4

dev-web:
	cd frontend && pnpm install && pnpm dev

# Uses a separate chatbot_test database on the dev Postgres, plus fake AI keys (the suite mocks external calls).
dev-test:
	@$(DEV_COMPOSE) exec -T postgres psql -U chatbot -d chatbot -tAc "SELECT 1 FROM pg_database WHERE datname='chatbot_test'" | grep -q 1 \
		|| $(DEV_COMPOSE) exec -T postgres createdb -U chatbot chatbot_test
	cd backend && DATABASE_URL=postgresql+asyncpg://chatbot:chatbot@localhost:15432/chatbot_test \
	REDIS_URL=redis://localhost:16379/0 ENVIRONMENT=test JWT_SECRET=test_secret_key \
	AZURE_OPENAI_API_KEY=mock_key AZURE_OPENAI_ENDPOINT=https://mock.openai.azure.com/ \
	AZURE_DEPLOYMENT_NAME=mock_deployment AZURE_EMBEDDING_DEPLOYMENT_NAME=mock_embedding_deployment \
	uv run pytest tests/ -q
