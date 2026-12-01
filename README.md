<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0d1117,100:00e5ff&height=170&section=header&text=Aqelion%20Tech%20API&fontSize=50&fontColor=ffffff&fontAlignY=38&desc=Microservicios%20%C2%B7%20JWT%20%C2%B7%20API%20Gateway&descAlignY=60&descSize=18" width="100%" alt="Aqelion Tech Store API" />

![Node.js](https://img.shields.io/badge/Node.js-0d1117?style=for-the-badge&logo=nodedotjs&logoColor=00e5ff)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-0d1117?style=for-the-badge&logo=postgresql&logoColor=00e5ff)
![Docker](https://img.shields.io/badge/Docker-0d1117?style=for-the-badge&logo=docker&logoColor=00e5ff)
![Caddy](https://img.shields.io/badge/Caddy-0d1117?style=for-the-badge&logo=caddy&logoColor=00e5ff)
![JWT](https://img.shields.io/badge/JWT-0d1117?style=for-the-badge&logo=jsonwebtokens&logoColor=00e5ff)
![OpenAPI](https://img.shields.io/badge/OpenAPI-0d1117?style=for-the-badge&logo=openapiinitiative&logoColor=00e5ff)

</div>

API de ejemplo para una tienda tecnológica, construida con microservicios, PostgreSQL, Docker, Caddy y autenticación JWT.

## Arquitectura

```mermaid
flowchart TD
    C[Cliente web o móvil] --> G[Caddy API Gateway :3000]
    G --> A[Auth Service :3001]
    G --> P[Catalog Service :3002]
    A --> AD[(auth_db)]
    P --> PD[(catalog_db)]
```

| Componente | Responsabilidad | Acceso |
|---|---|---|
| Caddy API Gateway | Entrada única, proxy inverso, compresión y cabeceras de seguridad | Público, puerto 8080 |
| Auth Service | Registro, login, JWT y perfil | Solo red interna |
| Catalog Service | Catálogo y autorización por rol | Solo red interna |
| PostgreSQL | Una base lógica por microservicio | Solo red interna |

Aunque ambas bases están en una misma instancia de PostgreSQL para simplificar el entorno local, ningún servicio accede a las tablas del otro. En producción pueden moverse a instancias separadas sin cambiar el contrato de la API.

## Requisitos

- Docker Desktop con Docker Compose.
- Puertos locales 3000 y 5432 disponibles. PostgreSQL no se publica fuera de la red de Docker.

## ¿Por qué Caddy?

Caddy funciona como API Gateway y proxy inverso. Es el único componente expuesto al cliente; conserva las rutas originales y las dirige así:

| Ruta pública | Destino interno |
|---|---|
| `/api/auth/*` | `auth-service:3001` |
| `/api/products*` | `catalog-service:3002` |
| `/health` | Respuesta directa de Caddy |

El archivo principal está en `infra/caddy/Caddyfile`. También se incluye `Caddyfile.production.example`, preparado para obtener y renovar certificados HTTPS automáticamente cuando se configure un dominio real.

## Inicio rápido

1. Copie las variables de entorno:

   ```bash
   cp .env.example .env
   ```

2. Reemplace `POSTGRES_PASSWORD` y `JWT_SECRET` en `.env`. El secreto JWT debe ser aleatorio y tener al menos 32 caracteres.

3. Construya e inicie la solución:

   ```bash
   docker compose up --build -d
   ```

4. Compruebe el estado:

   ```bash
   curl http://localhost:8080/health
   docker compose ps
   ```

También puede ejecutar `make up`, `make logs`, `make down` y `make clean` en sistemas que tengan `make`.

## Flujo de autenticación

### 1. Registrar un cliente

```bash
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Jean Mendoza","email":"jean@example.com","password":"Seguro2026"}'
```

Devuelve HTTP `201`, el usuario público y un `accessToken`. Los usuarios nuevos reciben el rol `CUSTOMER`; el cliente nunca puede asignarse a sí mismo el rol `ADMIN`.

### 2. Iniciar sesión

```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"jean@example.com","password":"Seguro2026"}'
```

### 3. Consultar el perfil

```bash
curl http://localhost:8080/api/auth/me \
  -H "Authorization: Bearer REEMPLACE_CON_EL_TOKEN"
```

### 4. Consultar productos

```bash
curl "http://localhost:8080/api/products?page=1&size=20" \
  -H "Authorization: Bearer REEMPLACE_CON_EL_TOKEN"
```

## Endpoints

| Método | Ruta | Autorización | Resultado |
|---|---|---|---|
| GET | `/health` | Pública | Estado del Gateway |
| POST | `/api/auth/register` | Pública | Registra cliente y entrega JWT |
| POST | `/api/auth/login` | Pública | Valida credenciales y entrega JWT |
| GET | `/api/auth/me` | Bearer | Perfil del usuario autenticado |
| GET | `/api/products` | Bearer | Catálogo paginado |
| POST | `/api/products` | Bearer + ADMIN | Crea un producto |

El archivo `requests.http` permite ejecutar todos los ejemplos directamente desde IntelliJ IDEA o VS Code con una extensión compatible.

## Probar el rol administrador

El registro público siempre crea clientes. Para una demostración local, después de registrar un usuario, promuévalo explícitamente desde la administración de la base:

```bash
docker compose exec postgres psql -U aqelion -d auth_db \
  -c "UPDATE users SET role='ADMIN' WHERE email='jean@example.com';"
```

Vuelva a iniciar sesión para obtener un token que incluya el nuevo rol y cree un producto:

```bash
curl -X POST http://localhost:8080/api/products \
  -H "Authorization: Bearer REEMPLACE_CON_EL_TOKEN_ADMIN" \
  -H "Content-Type: application/json" \
  -d '{"sku":"KEY-001","name":"Teclado mecánico","description":"Switch azul","price":59.90,"stock":20}'
```

## Seguridad incluida

- Contraseñas hasheadas con bcrypt, costo 12; nunca se guardan ni devuelven en texto plano.
- JWT firmado, con vencimiento, emisor, audiencia e identificador único.
- Validación de correo, nombre y complejidad de contraseña.
- Consultas SQL parametrizadas contra inyección SQL.
- Roles y respuesta `403` para operaciones administrativas.
- Cabeceras seguras tanto en Caddy como en Helmet, compresión de respuestas y límite JSON de 32 KB.
- Registro de accesos de Caddy en formato JSON.
- Servicios internos y PostgreSQL sin puertos publicados.
- Errores públicos sin trazas ni datos sensibles.

## Pruebas y diagnóstico

Pruebas unitarias de validación:

```bash
cd services/auth-service
npm install
npm test
```

Logs de todos los servicios:

```bash
docker compose logs -f
```

Recrear todo, incluyendo los datos locales:

```bash
docker compose down -v
docker compose up --build -d
```

> `down -v` elimina la base local. No debe usarse si necesita conservar esos datos.

## Decisiones de diseño y próximos pasos

Esta versión usa autenticación JWT sin estado, adecuada para separar servicios. Para producción conviene añadir rotación mediante refresh tokens revocables, migraciones versionadas, un gestor de secretos, HTTPS en un proxy perimetral, OpenTelemetry, copias de seguridad, CI/CD y pruebas de integración. Si el sistema crece, los eventos de negocio pueden comunicarse mediante RabbitMQ o Kafka, evitando dependencias síncronas innecesarias.

## Autor

**Jeanderli Mendoza** — [@Jeanderli](https://github.com/Jeanderli)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:00e5ff,100:0d1117&height=90&section=footer" width="100%" alt="" />
