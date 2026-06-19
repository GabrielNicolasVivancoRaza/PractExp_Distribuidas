# Práctica Calificada: Autenticación Stateless y Simulación de Microservicios con JWT

## Descripción

Sistema de autenticación basada en JSON Web Tokens (JWT) con firma asimétrica RS256, que simula un entorno de microservicios distribuidos donde cada servicio verifica la identidad del usuario de forma autónoma usando únicamente la llave pública.

---

## Requisitos

- Node.js v18+
- OpenSSL (disponible en Git Bash o WSL en Windows)

---

## Instalación y configuración

```bash
# 1. Instalar dependencias
npm install

# 2. Generar par de llaves RSA (PKCS#8)
bash keypair.sh

# 3. Copiar y configurar variables de entorno
cp .env.example .env
```

El archivo `.env` debe contener:

```
PORT=3000
JWT_SECRET=mi_secreto_super_seguro
JWT_ALGORITHM=RS256
PRIVATE_KEY_PATH=./private.pem
PUBLIC_KEY_PATH=./public.pem
```

---

## Ejecución

```bash
node index.js
```

---

## Endpoints

### `POST /auth/token` — Generar token

**Body:**
```json
{ "username": "admin", "password": "admin123" }
```

**Respuesta exitosa (200):**
```json
{
  "access_token": "<JWT>",
  "token_type": "Bearer",
  "expires_in": 60
}
```

---

### `GET /v1/service-alpha/private` — Microservicio Alpha (protegido)

**Header:**
```
Authorization: Bearer <JWT>
```

**Respuesta exitosa (200):**
```json
{
  "service": "service-alpha",
  "message": "Acceso concedido al Microservicio Alpha",
  "user": { "id": 1, "name": "Administrador del Sistema" },
  "timestamp": "..."
}
```

---

### `GET /v1/service-beta/private` — Microservicio Beta (protegido)

Mismo esquema que Alpha. Ambos servicios validan el token de forma independiente usando únicamente la llave pública, sin consultar ningún estado centralizado.

---

## Credenciales de prueba

| Usuario | Contraseña |
|---------|-----------|
| admin   | admin123  |
| gabo    | gabo123   |

---

## Arquitectura

```
┌─────────────────────────────────────────────────────────┐
│                    Cliente (Postman)                     │
└──────────────────────────┬──────────────────────────────┘
                           │
           POST /auth/token │ GET /v1/service-*/private
                           │
┌──────────────────────────▼──────────────────────────────┐
│                     Express Server                       │
│                                                          │
│  ┌──────────────┐   ┌──────────────┐   ┌────────────┐  │
│  │AuthController│   │authMiddleware│   │ResourceCtrl│  │
│  │  (firma con  │   │(verifica con │   │  (responde │  │
│  │ private.pem) │   │ public.pem)  │   │  req.user) │  │
│  └──────┬───────┘   └──────┬───────┘   └────────────┘  │
│         │                  │                             │
│  ┌──────▼──────────────────▼──────────────────────────┐ │
│  │              JwtService (RS256 / HS256)             │ │
│  └─────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

---

## Investigación Teórica: Integración de Refresh Tokens

### 1. ¿Cómo un Refresh Token soluciona la experiencia de usuario sin comprometer la seguridad?

En nuestra práctica, el Access Token tiene una vigencia de **60 segundos**. Sin ningún mecanismo adicional, el usuario debería autenticarse de nuevo cada minuto, lo cual es inviable en producción.

La solución arquitectónica es introducir **dos tokens con responsabilidades distintas**:

| Token             | Propósito                                              | Vigencia típica |
|-------------------|--------------------------------------------------------|-----------------|
| **Access Token**  | Autorizar acceso a recursos protegidos                 | 5–15 minutos    |
| **Refresh Token** | Obtener un nuevo Access Token sin re-autenticarse      | 7–30 días       |

El flujo funciona de la siguiente manera:

1. El cliente envía credenciales a `/auth/token` y recibe **ambos tokens**.
2. El cliente usa el Access Token en cada petición a los microservicios.
3. Cuando el microservicio responde `401 Token expirado`, el cliente —de forma **automática y transparente para el usuario**— envía el Refresh Token a un endpoint dedicado (ej. `POST /auth/refresh`).
4. El servidor valida el Refresh Token, genera un **nuevo Access Token** (y opcionalmente un nuevo Refresh Token para rotación) y lo retorna.
5. El cliente reintenta la petición original con el nuevo Access Token.

**¿Por qué esto no compromete la seguridad de los microservicios?**

Los microservicios (`service-alpha`, `service-beta`) **nunca ven ni procesan el Refresh Token**. Ellos solo conocen la llave pública para verificar Access Tokens. El Refresh Token únicamente es procesado por el servidor de identidad (el componente que firmó los tokens originales), que es el único punto que necesita acceso a la llave privada. Esto mantiene el principio de **responsabilidad única (SRP)** en la arquitectura distribuida: los servicios de recursos son ciegos a la gestión del ciclo de vida de las sesiones.

Además, la vida corta del Access Token limita el impacto de una posible interceptación: aunque un atacante capture un Access Token, este expirará en minutos. El Refresh Token, con vida más larga, se transmite por un canal separado y con menor frecuencia, reduciendo su superficie de ataque.

---

### 2. ¿Dónde se debe almacenar y gestionar el ciclo de vida del Refresh Token?

Según las mejores prácticas de seguridad en aplicaciones web, el Refresh Token **debe residir en el servidor (backend)** y transmitirse al cliente únicamente a través de una **HttpOnly cookie** con los atributos de seguridad adecuados.

#### Atributos recomendados para la cookie:

```
Set-Cookie: refresh_token=<valor>;
  HttpOnly;           # JavaScript del navegador no puede leerla → previene XSS
  Secure;             # Solo se transmite por HTTPS → previene sniffing
  SameSite=Strict;    # No se envía en peticiones cross-site → previene CSRF
  Path=/auth/refresh; # Solo se envía al endpoint de renovación
  Max-Age=604800      # 7 días
```

#### ¿Por qué NO almacenarlo en `localStorage` o `sessionStorage`?

| Almacenamiento      | Riesgo                                                         |
|---------------------|----------------------------------------------------------------|
| `localStorage`      | Accesible por cualquier script JS → vulnerable a ataques XSS  |
| `sessionStorage`    | Mismo riesgo que localStorage, además se borra al cerrar pestaña |
| **HttpOnly Cookie** | Inaccesible para JS → el vector XSS queda eliminado           |

#### Gestión del ciclo de vida en el servidor

El servidor de identidad debe mantener un **almacén persistente** (Redis, base de datos) de Refresh Tokens válidos. Esto introduce un estado mínimo y controlado en el sistema, pero solo en el servidor de identidad, **no en los microservicios de recursos**. Este almacén permite:

- **Revocación inmediata**: si el usuario cierra sesión o se detecta actividad sospechosa, el token se invalida antes de que expire naturalmente.
- **Rotación de tokens**: cada uso del Refresh Token genera uno nuevo y anula el anterior (*Refresh Token Rotation*), mitigando el riesgo de tokens robados.
- **Detección de reutilización**: si un Refresh Token ya rotado es usado de nuevo, el sistema puede detectar una posible brecha y revocar toda la familia de tokens de esa sesión.

#### Diagrama del flujo completo con Refresh Token

```
Cliente               Servidor de Identidad         Microservicio
   │                          │                           │
   │── POST /auth/token ──────▶│                           │
   │                          │ Firma Access Token (1min)  │
   │                          │ Genera Refresh Token (7d)  │
   │◀── access_token (body) ──│                           │
   │◀── refresh_token (cookie)│                           │
   │                          │                           │
   │── GET /v1/service-alpha ─────────────────────────────▶│
   │   Authorization: Bearer <access_token>                │
   │                          │     Verifica con public.pem│
   │◀── 200 OK ───────────────────────────────────────────│
   │                          │                           │
   │  [60 segundos después...]                            │
   │                          │                           │
   │── GET /v1/service-alpha ─────────────────────────────▶│
   │◀── 401 Token expirado ───────────────────────────────│
   │                          │                           │
   │── POST /auth/refresh ────▶│ (cookie HttpOnly auto)    │
   │                          │ Valida Refresh Token en BD │
   │                          │ Emite nuevo Access Token   │
   │◀── nuevo access_token ───│                           │
   │                          │                           │
   │── GET /v1/service-alpha ─────────────────────────────▶│
   │   Authorization: Bearer <nuevo_access_token>          │
   │◀── 200 OK ───────────────────────────────────────────│
```

Este patrón garantiza que el usuario nunca perciba interrupciones, mientras que los microservicios permanecen completamente **stateless** y desacoplados de la gestión de sesiones.

---

## Historial de commits semánticos

```
chore: inicializar entorno, dependencias y par de llaves criptograficas
feat: implementar capa de servicio para firmado asimetrico RS256
feat: implementar middleware de verificacion automatica y control de expiracion
feat: simular endpoints independientes para service-alpha y service-beta
fix: correccion de manejo de excepciones por algoritmo invalido o ausencia de token
```
