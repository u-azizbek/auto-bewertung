COMPOSE      = docker compose
COMPOSE_PROD = docker compose -f docker-compose.yml -f docker-compose.prod.yml

.PHONY: env up down logs ps migrate migration seed user test lint eval shell-api prod-up prod-down

env:            ## create .env from the template (with a fresh encryption key)
	@test -f .env || (cp .env.example .env && \
	  sed -i.bak "s|^TOKEN_ENCRYPTION_KEY=.*|TOKEN_ENCRYPTION_KEY=$$(docker run --rm python:3.12-slim python -c 'import base64,os;print(base64.urlsafe_b64encode(os.urandom(32)).decode())')|" .env && rm .env.bak && echo ".env created")

up: env         ## start the dev stack with hot reload
	$(COMPOSE) up --build -d

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps

migrate:
	$(COMPOSE) run --rm migrate

migration:      ## make migration m="add foo"
	$(COMPOSE) run --rm api alembic revision --autogenerate -m "$(m)"

seed:          ## demo organization, two locations and a demo login (password printed once)
	$(COMPOSE) exec api python -m app.seed

user:          ## create a login or reset its password: make user email=anna@example.com
	$(COMPOSE) exec api python -m app.create_user $(email)

test:
	$(COMPOSE) run --rm --no-deps api pytest -q

lint:
	$(COMPOSE) run --rm --no-deps api ruff check .
	$(COMPOSE) run --rm --no-deps web npm run lint

eval:           ## offline eval against the golden dataset (calls the LLM; costs money)
	$(COMPOSE) run --rm --no-deps api python -m evals.run_eval

shell-api:
	$(COMPOSE) exec api bash

prod-up:
	$(COMPOSE_PROD) up -d --build

prod-down:
	$(COMPOSE_PROD) down
