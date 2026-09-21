.PHONY: up down logs test clean

up:
	docker compose up --build -d

down:
	docker compose down

logs:
	docker compose logs -f

test:
	cd services/auth-service && npm test

clean:
	docker compose down -v

