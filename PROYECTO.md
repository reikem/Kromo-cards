# FanCard Studio (Kromacard) — Documentación Técnica y Guía del Proyecto

> **Estudio interactivo de photocards 3D, estudio de tickets de conciertos, códigos QR imprimibles, trueques verificados en tiempo real y respaldo en Google Drive.**

---

## Tabla de Contenidos

1. [Visión General](#1-visión-general)
2. [Guía de Arquitectura y Comunicación Frontend ↔ API](#2-guía-de-arquitectura-y-comunicación-frontend--api)
3. [Funcionalidades Clave](#3-funcionalidades-clave)
4. [Instrucciones de Uso](#4-instrucciones-de-uso)
5. [Guía Paso a Paso para Desplegar en Entorno Local](#5-guía-paso-a-paso-para-desplegar-en-entorno-local)
6. [Resolución de Problemas Comunes](#6-resolución-de-problemas-comunes)
7. [Guía Rápida para Nuevos Desarrolladores](#7-guía-rápida-para-nuevos-desarrolladores)

---

## 1. Visión General

**FanCard Studio (Kromacard)** es una aplicación web progresiva (PWA) full-stack creada para comunidades de coleccionistas, fans de conciertos y diseñadores de tarjetas digitales y físicas. Combina un estudio de diseño 3D en el navegador con herramientas de verificación física mediante códigos QR, diseño e impresión de tickets de concierto, sincronización en la nube con **Google Drive**, comunicación en tiempo real por **WebSocket** y notificaciones **Web Push** en segundo plano.

### Objetivos del Proyecto
- Permitir a cualquier usuario diseñar photocards coleccionables de acabado profesional (holográfico, dorado, cromado, neón, polaroid, marcos animados y acabados metálicos de texto Oro, Plata y Holográfico).
- Unir el mundo digital y físico mediante reversos con códigos **QR únicos**, hojas de impresión **A4**, estudio de tickets imprimibles y un escáner con cámara o imagen.
- Facilitar un ecosistema seguro de intercambio (**trueques bilaterales y regalos directos**) con trazabilidad completa, estadísticas y exportación en **CSV**.
- Funcionar de forma resiliente tanto conectado al servidor Node.js/Express como en despliegues estáticos u offline mediante **IndexedDB** y **Service Workers**.

---

## 2. Guía de Arquitectura y Comunicación Frontend ↔ API

La aplicación sigue una arquitectura **Full-Stack monolítica unificada (React 19 + Express 4 + WebSocket en un mismo servidor HTTP)** con sincronización reactiva por eventos, respaldo automático offline en IndexedDB y comunicación directa cliente ↔ Google para OAuth/Drive.

### Diagrama General de Componentes y Flujos

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                         CLIENTE (React 19 + Vite 8 + PWA)                    │
│                                                                              │
│  ┌──────────────┐   ┌──────────────┐   ┌───────────────┐   ┌──────────────┐  │
│  │   App.tsx    │   │  StudioView  │   │TradeBazaarView│   │ ConcertsView │  │
│  │ Estado Global│   │ Card3D / SVG │   │ Chips / CSV   │   │Ticket Studio │  │
│  └──────┬───────┘   └──────────────┘   └───────────────┘   └──────────────┘  │
│         │                                                                    │
│  ┌──────┴──────────────┐    ┌────────────────────┐    ┌───────────────────┐  │
│  │ IndexedDB           │    │ Service Worker     │    │ Firebase Auth +   │  │
│  │ offlineDb.ts        │    │ Workbox + sw-push  │    │ Google Drive v3   │  │
│  │ (Snapshots / Favs)  │    │ (Cache + Web Push) │    │ (googleDriveAuth) │  │
│  └─────────────────────┘    └─────────┬──────────┘    └─────────┬─────────┘  │
└───────────────────────────────────────┼─────────────────────────┼────────────┘
                                        │                         │
                 1) REST JSON (/api/*)  │                         │ 4) OAuth2 / Drive
                 2) WebSocket (/ws)     │                         │    REST API v3
                 3) VAPID Web Push      │                         │    (Token en RAM)
                                        ▼                         ▼
┌─────────────────────────────────────────────────────┐  ┌─────────────────────┐
│             SERVIDOR (Node.js + server.ts)          │  │    Google Cloud     │
│                                                     │  │                     │
│  • HTTP Server (Puerto 3000)                        │  │ • Firebase Auth     │
│  • Express REST API (/api/*)                        │  │ • Drive API v3      │
│  • WebSocketServer (/ws) -> broadcast(event, data)  │  │   Carpeta:          │
│  • web-push (VAPID) -> Alertas en 2º plano          │  │   "FanCard Studio"  │
│  • Vite Middlewares (DEV) / express.static (PROD)   │  └─────────────────────┘
│  • Persistencia: data/store.json & vapid-keys.json  │
└─────────────────────────────────────────────────────┘
```

### Stack Tecnológico Principal

| Área | Tecnologías |
| :--- | :--- |
| **Interfaz y Estado** | React 19, TypeScript, Tailwind CSS v4, Motion, Lucide React |
| **Visualización de Datos** | Recharts 3 (`BarChart`, `AreaChart`, `PieChart`) |
| **Gráficos, QR y Audio** | HTML5 Canvas, `qrcode`, `jsqr`, Web Audio API (`soundEngine.ts`) |
| **Backend y Tiempo Real** | Express 4, HTTP Server nativo, `ws` (WebSockets), `tsx` |
| **Notificaciones y PWA** | `vite-plugin-pwa` (Workbox), `web-push` (VAPID), `pushManager` |
| **Identidad y Nube** | Firebase Authentication, Google Identity Services (GIS), Google Drive REST API |
| **Persistencia Offline** | IndexedDB (`src/utils/offlineDb.ts`) |

---

### 2.1 Ciclo de Arranque (`GET /api/bootstrap`) y Fallback Offline

Toda la hidratación inicial del estado en `src/App.tsx` sigue una secuencia determinista diseñada para evitar caídas cuando el backend no está disponible:

```text
App monta
  │
  ▼
fetch('/api/bootstrap')
  ├── [200 OK y JSON válido]
  │     ├── Fusiona los 31 filtros integrados (mergeBuiltinImageFilters)
  │     ├── Normaliza arrays (cards, albums, filters, stickers, trades, etc.)
  │     ├── setBackendOnline(true) -> habilita conexión WebSocket /ws y Push VAPID
  │     ├── Guarda copia en IndexedDB -> saveBootstrapSnapshot(payload)
  │     └── Resuelve enlaces profundos (?card=SERIAL o ?tab=bazaar)
  │
  └── [Error HTTP (404/500) o error de red]
        ├── setBackendOnline(false) -> NO intenta abrir WebSocket ni VAPID
        ├── Lee último snapshot en IndexedDB (loadBootstrapSnapshot) + favoritos (getAllFavorites)
        └── Si no existe snapshot previo, inicializa estado offline mínimo
            con DEFAULT_OFFLINE_USER + BUILTIN_IMAGE_FILTERS (31 filtros)
```

---

### 2.2 Contrato de Comunicación REST (`/api/*`)

Las operaciones de lectura puntual y todas las mutaciones desde React (`App.tsx`, `ScannerModal.tsx`, `pushNotifications.ts`, `googleDriveAuth.ts`) se comunican mediante `fetch('/api/...')` con cuerpos JSON. El servidor valida las entradas, actualiza `store` en memoria, persiste en `data/store.json` y emite el evento correspondiente por WebSocket.

| Grupo | Método y Ruta | Propósito | Evento WS emitido |
| :--- | :--- | :--- | :--- |
| **Arranque y QR** | `GET /api/bootstrap` | Descarga el estado inicial completo (`BootstrapPayload`). | — |
| | `GET /api/cards/lookup?code=...` | Busca una carta por `id`, `serialCode` o `ticketCode` al escanear QR. | — |
| **Cartas y Álbumes** | `POST /api/cards` | Crea una nueva photocard (valida imágenes/SVG con `isSafeImageSource`). | `card:created` |
| | `PUT /api/cards/:id` | Actualiza diseño, stickers, textos o concert data de una carta. | `card:updated` |
| | `DELETE /api/cards/:id` | Elimina una carta por su ID. | `card:deleted` |
| | `POST /api/albums` / `PUT /api/albums/:id` | Crea o actualiza álbumes de colección. | `album:created` / `album:updated` |
| **Recursos Creativos** | `POST /api/filters` | Publica o guarda una configuración de filtro personalizado. | `filter:created` |
| | `POST /api/stickers` | Registra un sticker de texto, emoji o imagen. | `sticker:created` |
| | `POST /api/textures` | Registra una textura holográfica reutilizable. | `texture:created` |
| | `POST /api/frames` | Guarda un marco personalizado (borde o overlay PNG/SVG). | `frame:created` |
| | `POST /api/backdrops` | Guarda un fondo temático reutilizable. | `backdrop:created` |
| | `POST /api/banners` | Publica un cartel o crónica de concierto. | `banner:created` |
| | `POST /api/assets/like` | Alterna o incrementa "Me gusta" en cartas, marcos, stickers, texturas, fondos o banners. | `asset:liked` |
| **Trueques y Social** | `POST /api/trades` | Crea una propuesta de trueque o regalo directo y notifica al destinatario. | `trade:created`, `notification:new` (+ Push) |
| | `POST /api/trades/:id/respond` | Acepta, rechaza o cancela un trueque; si se acepta, transfiere dueños atómicamente. | `trade:updated`, `card:updated`, `notification:new` (+ Push) |
| | `POST /api/friends/toggle` / `POST /api/follow/toggle` | Agrega/quita amigos mutuos o seguidores. | `users:updated`, `notification:new` |
| | `POST /api/chat` | Envía mensaje al chat general o mensaje directo (DM). | `chat:message`, `notification:new` (+ Push) |
| **Identidad** | `POST /api/auth/google` | Verifica `idToken` o `accessToken` contra Google, vincula o crea `CollectorUser` y su álbum. | `users:updated`, `album:created` |
| | `PUT /api/users/:id` | Actualiza perfil del coleccionista (`displayName`, `bio`, `avatarColor`, etc.). | `users:updated` |
| **Notificaciones y Push** | `POST /api/notifications/read` / `dismiss` | Marca como leídas o descarta notificaciones de la bandeja. | `notification:updated` |
| | `GET /api/push/vapid-public-key` | Entrega la clave pública VAPID para registrar `pushManager`. | — |
| | `POST /api/push/subscribe` | Guarda la suscripción Web Push de un usuario en `data/push-subscriptions.json`. | — |
| | `POST /api/push/test` | Programa una notificación push de prueba con retardo configurable. | — |

---

### 2.3 Canal en Tiempo Real (WebSocket `/ws`)

El servidor adjunta `WebSocketServer({ noServer: true })` al servidor HTTP nativo (`server.on('upgrade')`), interceptando únicamente las conexiones cuya ruta es `/ws` para no interferir con Vite ni con rutas estáticas.

1. **Conexión desde React**: En `src/App.tsx`, solo se abre `new WebSocket(\`${proto}//${window.location.host}/ws\`)` cuando `backendOnline === true`.
2. **Protocolo de mensajes**: Cada frame JSON tiene la forma `{ "event": "<nombre>", "payload": <datos> }`.
3. **Deduplicación reactiva**: El receptor en `App.tsx` comprueba si el elemento ya existe en el estado (`prev.cards.some(...)`, `prev.trades.some(...)`, `prev.chatMessages.some(...)`) antes de insertarlo, evitando duplicados cuando el autor recibe tanto la respuesta HTTP como el `broadcast` del WebSocket.
4. **Reconexión segura**: Si la conexión se cierra tras haberse abierto, reintenta cada `2500 ms`. Si falla antes de abrirse dos veces seguidas (`failedBeforeOpen >= 2`), detiene los reintentos para no saturar la consola en entornos sin soporte WS.
5. **Notificaciones en segundo plano**: Al llegar `notification:new` para `activeUserId`, si la pestaña está oculta y no hay suscripción Push activa en el servidor, el cliente dispara una notificación local mediante el Service Worker (`dispatchServiceWorkerTradeNotification`).

---

### 2.4 Flujo Desacoplado con Firebase Auth y Google Drive

La autenticación y el acceso a **Google Drive** no pasan tokens secretos ni client secrets por el backend:

1. **Autenticación en el cliente (`googleDriveAuth.ts`)**: `signInWithPopup` de Firebase Auth inicia sesión con Google (solicitando opcionalmente los scopes `drive.readonly` y `drive.file`).
2. **Sincronización con backend**: El cliente envía el `idToken` (y/o `accessToken`) a `POST /api/auth/google`. El backend valida el token ante Google y retorna el `CollectorUser` sincronizado.
3. **Almacenamiento seguro del token**: El `accessToken` de Drive se conserva **únicamente en memoria (`cachedAccessToken`)** — nunca en `localStorage` ni `sessionStorage` — y se utiliza directamente desde el navegador contra `https://www.googleapis.com/drive/v3` para leer imágenes o respaldar la carpeta dedicada `FanCard Studio`.

---

## 3. Funcionalidades Clave

### A. Motor 3D y Estudio Creativo (`Card3D`, `StudioView`)
- **Inclinación 3D Reactiva (`pointerTilt`)**: Calcula la posición del puntero o toque para rotar la carta en `X`/`Y` y desplazar los brillos holográficos y metálicos.
- **Marcos, Formas SVG y Animaciones (`src/utils/frameShapes.ts`, `src/index.css`)**:
  - 12 siluetas (`rectangulo`, `escudo`, `ticket`, `corazon`, `hexagono`, `polaroid`, `arco`, `estrella`, `octagono`, `nube`, `pergamino`, `visor`).
  - Marcos estándar y animados inspirados en cartas coleccionables (`fc-toty`, `fc-utoty`, `fc-icon`, `fc-record-breaker`, `fc-thunder`, `fc-plasma-fire`, `fireworks-gala`), además de efectos CSS multi-explosión de **fuegos artificiales**, rayos y aura de fuego.
- **Colores y Acabados de Texto**: Permite personalizar el color sólido de los textos (`título`, `subtítulo`, `lugar`, `fecha`, `edición`, `rating` y `categoría`) o aplicar los 3 acabados especiales **Oro**, **Plata** y **Holográfico**, replicados tanto en el render 3D como en la exportación PNG/Impresión.
- **31 Filtros de Imagen (`src/utils/imageFilters.ts`)**: Catálogo integrado disponible online y offline, más creación de filtros propios.
- **Stickers Libres por Capas (`over-text` / `under-text`)**: Cualquier sticker puede arrastrarse por toda la superficie frontal (`4%–96%`) y alternar su profundidad **Sobre el texto** o **Bajo el texto**.
- **Estudios Modulares**: `CustomFrameStudio.tsx`, `CustomTextureStudio.tsx` y `StickerCreatorView.tsx`.

### B. Estudio de Tickets y Crónicas de Conciertos (`ConcertsView`)
- Permite crear un **ticket de concierto personalizado** (gira, artista, recinto, fecha, zona, acceso/puerta, fila/asiento, código y QR/código de barras) o **subir un diseño de ticket propio**.
- Incluye guardado local, exportación en PNG de alta resolución y hoja de impresión (`#concert-ticket-print-sheet`) con selección de 1, 2 o 3 copias en A4.

### C. Ecosistema QR, Impresión A4 y Compartición (`ScannerModal`, `PrintSheetModal`, `SocialShareModal`)
- **Escáner Multi-Pasada (`jsQR`)**: Lee QR desde cámara en vivo, archivo de imagen o búsqueda manual por código serial (`GET /api/cards/lookup`).
- **Impresión A4**: Genera láminas frente/reverso con guías de corte listas para imprimir o guardar en PDF (disponible incluso sin sesión iniciada).
- **Compartir y Enviar**: Exportación 3D para redes (1:1, 9:16, 16:9) y envío directo por **WhatsApp**, **Correo electrónico**, **X**, **Facebook**, **Telegram**, descarga PNG y Web Share API.

### D. Mercado de Trueques, Historial, Estadísticas y CSV (`TradeBazaarView`)
- Intercambios atómicos con código de verificación `VER-XXXXXX` y regalos directos.
- Historial con filtros tipo chip (**Todos**, **Aceptados**, **Rechazados**, **Pendientes**), selector de rango de fechas por calendario, gráficos con **Recharts** y descarga segura en **CSV** (UTF-8 con BOM y protección contra inyección de fórmulas).

### E. Modo Eclipse y PWA / Web Push
- Botón global para activar el **Modo Eclipse** (`#000000` puro con alto contraste).
- Instalable como PWA (`vite-plugin-pwa`), persistencia offline en IndexedDB y alertas Web Push VAPID (`public/sw-push.js`).

---

## 4. Instrucciones de Uso

1. **Explorar la Bóveda**: Visualiza tus photocards en 3D, haz clic en cualquiera para abrir el **Inspector 3D**, girarla, escuchar su pista o marcarla como favorita.
2. **Diseñar en el Estudio**: En **Estudio**, carga una foto o importa desde Google Drive, selecciona forma, marco animado, filtro, acabado de texto (**Oro / Plata / Holográfico** o color personalizado), stickers (**Sobre** o **Bajo el texto**) y firma digital.
3. **Crear o Subir Tickets de Concierto**: En **Conciertos**, diseña un boleto desde cero o sube tu propio diseño para exportarlo en PNG o imprimirlo.
4. **Escanear, Imprimir o Compartir**: Usa **Escanear QR** para validar cartas físicas, **Imprimir A4** para generar láminas recortables o **Enviar / Compartir** para mandar tu carta por WhatsApp, correo o redes sociales.
5. **Gestionar Trueques y Conectar Google**: Al iniciar sesión con Google desde el perfil se desbloquean la biblioteca comunitaria, trueques, chat de amigos y el respaldo en la carpeta `FanCard Studio` de Google Drive.

---

## 5. Guía Paso a Paso para Desplegar en Entorno Local

### Prerrequisitos
- **Node.js** `v20` o superior (`node -v`).
- **npm** `v10` o superior (incluido con Node.js).
- Puerto `3000` libre (o un puerto alternativo configurado mediante `PORT`).
- *(Opcional)* Un proyecto de Firebase / Google Cloud si deseas probar el inicio de sesión con Google y la sincronización real con Google Drive en `localhost`.

### Paso 1: Clonar e Instalar Dependencias

```bash
# 1. Ubicarse en la carpeta del proyecto
cd kromacard

# 2. Instalar todas las dependencias definidas en package.json
npm install
```

### Paso 2: Configurar Variables de Entorno

Crea un archivo `.env` en la raíz partiendo de `.env.example`:

```bash
cp .env.example .env
```

Variables disponibles en `.env`:

| Variable | Obligatoria | Valor recomendado en local | Descripción |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `3000` | Puerto donde escuchará Express + Vite + WebSocket. |
| `APP_URL` | No | `http://localhost:3000` | URL base utilizada para enlaces internos y referencias de la app. |
| `VAPID_PUBLIC_KEY` | No | *(vacío en local)* | Clave pública VAPID para Web Push. Si se omite, `server.ts` genera y guarda un par válido automáticamente en `data/vapid-keys.json`. |
| `VAPID_PRIVATE_KEY` | No | *(vacío en local)* | Clave privada VAPID (solo servidor, nunca usar prefijo `VITE_`). |
| `VAPID_SUBJECT` | No | `mailto:notifications@kromacard.app` | Contacto del emisor requerido por el protocolo Web Push. |
| `GEMINI_API_KEY` | No | *(opcional)* | Clave para utilidades opcionales basadas en Gemini en servidor. |
| `DISABLE_HMR` | No | `false` *(o omitir)* | En local déjalo en `false` para tener Hot Module Replacement; ponlo en `true` detrás de proxies/iframes sin WS HMR. |

> **Nota sobre Google Sign-In y Drive en `localhost`**:  
> La configuración cliente de Firebase se lee desde `firebase-applet-config.json`. Para que el login de Google funcione en `http://localhost:3000`, verifica en **Firebase Console → Authentication → Settings → Authorized domains** que `localhost` esté autorizado, y en **Google Cloud Console → APIs y servicios → Credenciales** que tu OAuth Client ID tenga `http://localhost:3000` en *Orígenes autorizados de JavaScript* y la **Google Drive API** habilitada.

### Paso 3: Iniciar el Servidor en Modo Desarrollo

```bash
npm run dev
```

Este comando ejecuta `tsx server.ts`, que realiza todo en un único proceso:
1. Carga o crea `data/store.json` (con usuarios de demostración, cartas semilla y los 31 filtros integrados) y `data/vapid-keys.json`.
2. Levanta los endpoints REST (`/api/*`) y el servidor WebSocket (`/ws`).
3. Monta `vite.middlewares` en modo SPA con Tailwind CSS v4 y `VitePWA`.
4. Abre el navegador en **`http://localhost:3000`**.

### Paso 4: Verificar Compilación y Ejecutar en Modo Producción Local

Antes de desplegar o probar el bundle final optimizado:

```bash
# 1. Validar tipos TypeScript estrictos
npm run lint

# 2. Compilar frontend + PWA + Service Worker en dist/
npm run build

# 3. Levantar el servidor sirviendo los archivos estáticos de dist/ + API + WS
NODE_ENV=production npm start
```

*(En Windows PowerShell usa `$env:NODE_ENV="production"; npm start`)*

### Paso 5: Checklist Rápido de Verificación Local
- Abre `http://localhost:3000/api/bootstrap` en el navegador y confirma que devuelve JSON con `cards`, `filters` (31 elementos) y `users`.
- Abre dos pestañas en `http://localhost:3000`: crea o edita una carta en una pestaña y confirma que aparece automáticamente en la otra vía `/ws`.
- Verifica en **DevTools → Application → Service Workers** que el Service Worker esté activo en `localhost` (requerido para modo offline y pruebas de Web Push).

---

## 6. Resolución de Problemas Comunes

| Síntoma / Error | Causa raíz | Cómo solucionarlo |
| :--- | :--- | :--- |
| **`404` en `/api/push/vapid-public-key` o `/api/bootstrap` y fallo de `wss://.../ws`** | La app se desplegó como sitio puramente estático (ej. solo `dist/` en Vercel/Netlify) sin ejecutar `server.ts`, o el servidor Node no está corriendo. | Ejecuta `npm run dev` (o `NODE_ENV=production npm start`) para servir Express junto a `dist/`. En modo estático sin backend, la app cambia automáticamente a modo offline con IndexedDB; si ves este error tras un proxy, verifica que reenvíe `/api/*` y `/ws` al puerto `3000`. |
| **WebSocket `/ws` se desconecta inmediatamente detrás de Nginx / Caddy / Reverse Proxy** | El proxy HTTP no está enviando las cabeceras de actualización de protocolo WebSocket. | Configura `proxy_http_version 1.1;`, `proxy_set_header Upgrade $http_upgrade;` y `proxy_set_header Connection "upgrade";` para la ruta `/ws`. |
| **`Uncaught TypeError: Cannot read properties of undefined` al cargar datos antiguos** | Snapshot corrupto o incompleto guardado previamente en `IndexedDB` o `data/store.json` de una versión anterior. | En el navegador abre **DevTools → Application → Storage → Clear site data** para limpiar `IndexedDB`. Si persiste en local, detén el servidor, haz respaldo o elimina `data/store.json` para que se regenere con la estructura actual. |
| **Error de Google Login: `auth/unauthorized-domain` o `origin_mismatch`** | El dominio actual (`localhost`, `127.0.0.1` o URL de producción) no está listado en Firebase/Google Cloud. | Agrega el dominio exacto (sin barra final) en **Firebase Auth → Authorized domains** y en **Google Cloud OAuth Client → Orígenes autorizados de JavaScript**. Usa `http://localhost:3000` en lugar de `http://127.0.0.1:3000` o IPs privadas. |
| **Popup de Google bloqueado o Drive devuelve `403` / `access_denied`** | El navegador bloqueó la ventana emergente, faltan scopes de Drive o el usuario está en modo Testing sin estar añadido como *Test user*. | Permite popups para el sitio, verifica que la **Google Drive API** esté habilitada en Google Cloud y, si la pantalla de consentimiento está en *Testing*, agrega tu correo en **Test users**. |
| **La cámara del Escáner QR o las Notificaciones Push no funcionan en la red local (`http://192.168.x.x:3000`)** | Los navegadores bloquean `getUserMedia` (cámara), `ServiceWorker` y `PushManager` en orígenes HTTP que no sean `localhost`. | Accede mediante `http://localhost:3000` en el mismo equipo, o usa un túnel/proxy **HTTPS** si vas a probar desde un teléfono móvil en la red local. Alternativamente, usa **Subir imagen** o **Búsqueda manual** en el escáner. |
| **Errores de WebSocket HMR de Vite en la consola dentro de iframes o túneles** | El cliente HMR de Vite intenta conectarse por WS cuando el entorno bloquea sockets de desarrollo. | Ejecuta el servidor con `DISABLE_HMR=true npm run dev` (el bloque personalizado en `server.ts` y `vite.config.ts` desactiva el socket HMR sin afectar `/ws`). |
| **`Error: listen EADDRINUSE: address already in use :::3000`** | Ya existe otro proceso escuchando en el puerto `3000`. | Cierra el proceso previo (`lsof -i :3000` / `kill <PID>` en Linux/macOS) o define `PORT=3001` en tu `.env`. |
| **Una imagen o marco SVG externo devuelve `400` al guardar o no aparece en el PNG exportado** | `isSafeImageSource` bloqueó un SVG con etiquetas `<script>`/manejadores inseguros, o el servidor remoto de la imagen no envía cabeceras **CORS** para `<canvas>`. | Limpia el SVG o súbelo como PNG/JPG desde tu equipo o Google Drive. Para URLs remotas, usa hosts con `Access-Control-Allow-Origin: *`. |

---

## 7. Guía Rápida para Nuevos Desarrolladores

### Comandos Principales

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia `tsx server.ts` en puerto `3000` montando `vite.middlewares` y el servidor WebSocket `/ws`. |
| `npm run lint` | Ejecuta verificación estricta de tipos TypeScript (`tsc --noEmit`). |
| `npm run build` | Compila la aplicación cliente en `dist/` generando el Service Worker PWA y copiando `src/assets`. |
| `npm start` | Ejecuta `tsx server.ts` (combínalo con `NODE_ENV=production` para servir `dist/`). |

### Mapa Rápido del Código Fuente

```text
├── server.ts                         # API REST (/api/*), WebSocket (/ws), Web Push VAPID y store JSON
├── vite.config.ts                    # Configuración Vite, Tailwind v4, VitePWA + sw-push.js
├── public/sw-push.js                 # Listener de eventos push y notificationclick del Service Worker
├── src/
│   ├── App.tsx                       # Orquestador global, navegación por pestañas, sync WS y fallback offline
│   ├── index.css                     # Estilos Tailwind v4, acabados Oro/Plata/Holográfico, fuegos CSS e impresión
│   ├── types/kromacard.ts            # Interfaces centrales (Photocard, TradeOffer, CollectorUser, PlacedSticker)
│   ├── components/
│   │   ├── Card3D.tsx                # Motor visual 3D (tilt, acabados de texto, stickers por capa, fuegos/efectos)
│   │   ├── StudioView.tsx            # Editor principal de cartas y controles de texto/stickers/filtros
│   │   ├── ConcertsView.tsx          # Crónicas, carteles y Estudio de Tickets de Concierto imprimibles
│   │   ├── TradeBazaarView.tsx       # Bazar, trueques activos, historial con chips, stats Recharts y CSV
│   │   ├── ScannerModal.tsx          # Lector QR multi-pasada con jsQR
│   │   ├── PrintSheetModal.tsx       # Generador de láminas imprimibles A4
│   │   ├── SocialShareModal.tsx      # Exportación 3D y envío por correo, WhatsApp y redes sociales
│   │   ├── CommunityLibraryView.tsx  # Biblioteca pública de marcos, texturas, fondos y cartas
│   │   ├── FriendsChatView.tsx       # Chat general y DMs en tiempo real
│   │   └── FriendsProfileView.tsx    # Perfiles, Google Auth/Drive y FanStatsSection
│   └── utils/
│       ├── imageFilters.ts           # Catálogo de 31 filtros integrados y fusión segura online/offline
│       ├── googleDriveAuth.ts        # Firebase Auth + Drive API ("FanCard Studio")
│       ├── pushNotifications.ts      # Registro SW, fetch VAPID y suscripción pushManager
│       ├── offlineDb.ts              # Persistencia IndexedDB para modo offline
│       ├── cardExporter.ts           # Renderizado Canvas PNG (incl. Oro/Plata/Holográfico/stickers) y QR
│       ├── frameShapes.ts            # Geometrías SVG de marcos, categorías y efectos visuales
│       └── soundEngine.ts            # Sintetizador/reproductor Web Audio
```

### Flujo Recomendado para Añadir Funcionalidades
1. **Modelado de Datos**: Define o actualiza las interfaces en `src/types/kromacard.ts`.
2. **Backend y Tiempo Real**: Agrega el endpoint en `server.ts`, valida entradas (usa `isSafeImageSource` si se reciben URLs o dataURLs SVG/imagen), persiste con `saveStore()` y emite el evento correspondiente con `broadcast(...)`.
3. **Estado en Cliente**: Maneja la actualización optimista o suscripción WebSocket en `src/App.tsx` manteniendo sincronizado el snapshot de `offlineDb.ts`.
4. **Verificación**: Ejecuta siempre `npm run lint` y `npm run build` antes de confirmar cambios.

### Reglas de Seguridad Clave del Repositorio
- **Nunca** almacenes secretos privados (VAPID privada, claves de servidor) en archivos con prefijo `VITE_` ni en `localStorage`.
- **Valida** cualquier SVG o imagen en backend (`isSafeSvgDataUrl` / `isSafeImageSource`) para prevenir XSS almacenado.
- **Protege** cualquier exportación tabular (CSV) escapando celdas y neutralizando prefijos de fórmulas (`=`, `+`, `-`, `@`).
- **HMR en Preview**: Mantén la configuración de `DISABLE_HMR` en `vite.config.ts` y `server.ts` para entornos donde el HMR por WebSocket está deshabilitado.
