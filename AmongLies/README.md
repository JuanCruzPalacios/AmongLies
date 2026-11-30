# AmongLies

Plataforma de minijuegos sociales en tiempo real, para jugar con amigos desde el navegador
(escritorio o celular). Hay juegos de **deducción**, con uno o más impostores escondidos que el
grupo tiene que descubrir votando, y juegos **de fiesta** con puntaje individual. El **modo
aleatorio** juega una ronda de cada uno, sorteados, con un marcador general.

- **Jugar:** https://amonglies-web.onrender.com
- Servidor: https://amonglies-server.onrender.com (plan gratis de Render: si estuvo un rato sin
  uso, tarda alrededor de un minuto en despertar)

---

## Juegos

| Juego | Cómo se juega |
|---|---|
| **El Impostor** | Los inocentes ven una palabra secreta; el impostor no. Por turnos, cada uno escribe una palabra relacionada; después se discute y se vota a quién expulsar. |
| **Impostor por tiempo** | Cada ronda hay un tiempo objetivo que sólo ven los inocentes. En su turno, cada uno toca EMPEZAR y PARAR sin ver el reloj; el impostor tiene que adivinar cuánto esperar. |
| **Impostor dibujo** | Todos dibujan la misma palabra en un lienzo compartido, con poca tinta por turno; el impostor no conoce la palabra y tiene que disimular. Se puede dibujar con el dedo. |
| **Ranking secreto** | Hay un tema con dos extremos y cada uno recibe un número secreto del 1 al 100. Cada uno escribe una palabra que lo represente (sin números) y después ordena, por su cuenta, las palabras de todos. Suma por acertar el orden y porque los demás entiendan la suya. |
| **Dos verdades y una mentira** | Cada uno escribe tres frases sobre sí mismo y marca la mentira. En su presentación, los demás preguntan por el chat y votan cuál es la falsa. |
| **Onda** | Por turnos, un psíquico ve un punto secreto en una escala (p. ej. Frío ↔ Caliente) y da una pista. Cada uno marca en su dial dónde cree que está; suma según qué tan cerca quedó. |
| **En la frente** | Por turnos, uno tiene una carta que ven todos menos él. Hace preguntas de sí o no, los demás responden con botones (gana la mayoría) y arriesga. En el **modo edad** la carta es una edad y se adivina con un número. |
| 🎲 **Modo aleatorio** | Reúne a todos los juegos (va primero y destacado en el lobby). Se sortea un juego por vez, sin repetir el anterior, se juega una ronda corta y los puntos van a un marcador general. Los ajustes de cada juego **se adaptan solos a la cantidad de jugadores** (p. ej. 10 jugadores → 2 impostores y una ronda más para encontrarlos; más tiempo de discusión y de ordenar en grupos grandes) y el admin puede cambiar cualquiera, juego por juego, o volver a automático. |

Los tres juegos de deducción comparten las reglas de deducción: un juego tiene varias **partidas**; en cada partida
se eligen los impostores, que siguen en todas sus **rondas**. La partida termina cuando se expulsa
a todos los impostores (ganan los inocentes) o cuando quedan tantos impostores como inocentes.
Mínimo 4 jugadores, sin máximo. Los juegos de fiesta se juegan por rondas, cada uno suma sus
propios puntos (no hay equipos) y entre ronda y ronda se muestra el puntaje.

**Ajuste inteligente y configuración recordada:** los ajustes de cada juego se adaptan solos a
la cantidad de jugadores (p. ej. 10 jugadores → 2 impostores y más tiempo de discusión) y se
recalculan cuando entra o sale alguien. Si el admin tiene cuenta, al empezar se guarda cómo
configuró ese juego para esa cantidad de jugadores, y la próxima vez que sea admin con ese juego
y esa cantidad se configura solo igual. Prioridad: lo que se cambia en el lobby › lo de la última
vez › el ajuste inteligente; "Volver a automático" vuelve al inteligente.

**Reglas configurables por el admin de la sala:** cantidad de partidas e impostores, tope de
rondas, tiempos de turno, discusión y votación, pista de categoría para el impostor, voto
secreto, voto "saltear", desempate (nadie sale / re-votar / al azar), listas de palabras y los
ajustes propios de cada juego (tinta, colores, rango de tiempos…).

**Puntaje:** inocente que vota a un impostor +2, impostor que sobrevive la ronda +2, y al
terminar cada partida +1 a cada inocente o +3 a cada impostor del equipo ganador.

## Funcionalidades

- **Salas:** código de 6 caracteres o link; privadas por defecto, o **públicas** con cupo e
  idioma (la home lista las públicas con filtros). Chat con censura de insultos.
- **Reconexión:** si alguien se desconecta, la partida se pausa y al volver recupera su lugar
  (también al recargar la página). Si el admin se va, decide el jugador conectado más antiguo.
- **Cuentas (opcionales):** registro con usuario, login, recuperar contraseña. Sin cuenta se
  juega como invitado.
- **Perfil y estadísticas** por juego: partidas, victorias por rol, votos acertados y puntos.
- **Amigos:** solicitudes, presencia en vivo (en línea / en una sala / jugando), invitaciones a
  la sala y avisos en pantalla.
- **Workshop:** listas de palabras y presets de reglas creados por los usuarios. Se publican, se
  filtran (tipo, idioma, juego, categoría, nombre), se les da like y se guardan como copia
  editable que avisa cuando el autor saca una versión nueva. Se usan desde el lobby.
- **Moderación:** filtro de insultos, reportes de jugadores y de contenido del workshop, y panel
  de admin para resolver reportes, ocultar o borrar contenido y suspender cuentas.
- **Ajustes:** idioma, efectos y música (sintetizados con Web Audio), avisos, privacidad
  (aparecer desconectado, aceptar invitaciones), cambio de email y contraseña, borrar la cuenta.
- **Idiomas:** español (rioplatense) e inglés; las listas de palabras siguen el idioma de la sala.
- **Responsive:** pensado también para celular (menú ☰, chat flotante, dibujo táctil).

---

## Arquitectura

Monorepo **Turborepo**:

```
AmongLies/
├── apps/
│   ├── web/        # Frontend — Next.js 16 (App Router), React 19, Tailwind 4, Zustand
│   └── server/     # Backend  — NestJS 11 + Socket.io (estado de las partidas en memoria)
├── packages/
│   └── shared/     # Tipos, constantes, listas de palabras y utilidades compartidas
├── supabase/
│   └── migrations/ # Esquema de la base (Postgres con RLS)
└── e2e/            # Pruebas de punta a punta (Playwright + bots por socket)
```

- **Tiempo real:** toda la lógica de sala, juego, chat, amigos y workshop va por **Socket.io**.
  HTTP sólo para `GET /health` y `GET /rooms/public`.
- **El servidor manda:** valida cada acción (turnos, votos, tinta, ajustes) y le envía a cada
  jugador sólo lo que puede ver (el impostor nunca recibe la palabra).
- **Motores de juego:** `DeductionEngine` tiene todo lo común (partidas, rondas, votación,
  desempates, puntaje, pausa) y `ImpostorEngine`, `TimeEngine` y `DrawingEngine` sólo definen
  la actividad de cada ronda. `PartyEngine` hace lo mismo para los juegos de fiesta (rondas,
  timers con pausa, pantalla de puntos, salida de jugadores) y `MixEngine` arma el modo
  aleatorio envolviendo a los otros motores. Todos se registran en un registry de juegos.
- **Supabase:** autenticación (el servidor verifica los JWT con el JWKS público) y base de datos
  — `profiles`, `player_stats`, `friendships`, `workshop_items`, `workshop_likes`, `reports`,
  `game_setting_memories` —
  con **RLS en todas las tablas**. El navegador sólo lee lo público o lo propio; escribe el
  servidor con la clave secreta. Sin Redis: una sola instancia.

---

## Desarrollo local

Requisitos: **Node.js ≥ 20.9** (recomendado 22) y **npm ≥ 10**. Dependencias en
[`requirements.txt`](./requirements.txt).

```bash
npm install                     # también activa el hook pre-commit
cp apps/web/.env.example    apps/web/.env.local
cp apps/server/.env.example apps/server/.env    # completar SUPABASE_SECRET_KEY
npm run dev:all                 # web en :3000, servidor en :3001
```

Sin `SUPABASE_SECRET_KEY` el servidor funciona igual para invitados (sin cuentas, amigos,
workshop ni estadísticas).

**Datos de demostración:** `supabase/seed/demo.sql` crea cinco cuentas (contraseña
`AmongLies2026`) con estadísticas, amigos, contenido del workshop y reportes. Se corre en el
editor SQL de Supabase; es idempotente.

| Archivo | Variables |
|---|---|
| `apps/web/.env.local` | `NEXT_PUBLIC_SERVER_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (públicas por diseño) |
| `apps/server/.env` | `PORT`, `CLIENT_URL` (CORS), `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (nunca se commitea) |

---

## Calidad: tests, hook pre-commit y CI

```bash
npm test                 # tests unitarios del servidor (Jest)
npm run test:integration # integración: HTTP + Socket.io contra el servidor real
npm run lint             # ESLint en web y server, tsc en shared
npm run check-secrets    # busca credenciales en los archivos versionados
node e2e/run.cjs         # pruebas de punta a punta (ver e2e/README.md)
```

- **Tests unitarios** de las reglas de los siete juegos y el modo aleatorio, sala, validación, amigos, workshop y
  moderación, con umbral mínimo de cobertura de ramas.
- **Tests de integración:** el servidor completo levantado en un puerto libre, usado por HTTP y
  Socket.io como lo usa el navegador.
- **Pruebas de punta a punta:** partidas reales en Chromium con bots, en escritorio y celular,
  más cuentas temporales para amigos, workshop, moderación y ajustes.
- **Hook pre-commit:** secretos, lint y tests; si algo falla, el commit se aborta.
- **CI** (GitHub Actions): secretos, lint, build, tests con cobertura, tests de integración,
  `npm audit` y las pruebas de punta a punta de invitados contra el build recién compilado.

Detalle del ciclo TDD, los casos borde y los bugs encontrados: [`docs/TESTING.md`](docs/TESTING.md).

---

## Deploy

**Producción en Render** (plan gratis, región Virginia, auto-deploy desde `main`). Los dos
servicios están descritos en [`render.yaml`](../render.yaml) en la raíz del repositorio:

| Servicio | Build | Start |
|---|---|---|
| `amonglies-server` | `cd AmongLies && npm ci && npx turbo run build --filter=@amonglies/server...` | `cd AmongLies && node apps/server/dist/main` |
| `amonglies-web` | `cd AmongLies && npm ci && npx turbo run build --filter=@amonglies/web...` + copiar `public` y `.next/static` al build standalone | `cd AmongLies && node apps/web/.next/standalone/apps/web/server.js` |

Las variables `NEXT_PUBLIC_*` se fijan en el build del web. `SUPABASE_SECRET_KEY` se carga a
mano en el dashboard de Render.

En el plan gratis el servidor se duerme a los 15 minutos sin tráfico y al despertar se pierden
las salas (viven en memoria). Para que no pase en medio de una partida, los clientes que están en
una sala hacen `GET /health` cada 4 minutos; si igual se pierde, la app lo avisa, y al crear o
unirse espera a que el servidor despierte.

---

## Documentación

- [`docs/ENTREGA.md`](docs/ENTREGA.md): **cómo probar la entrega** — link, cuentas de prueba y dónde está cada punto de la consigna.
- [Documentación de arquitectura](docs/AmongLies_TP3_Documentacion_Arquitectura.pdf) ([.docx](docs/AmongLies_TP3_Documentacion_Arquitectura.docx)): arc42 + C4, diccionario de datos, contrato de API y decisiones.
- [Manual de usuario](docs/AmongLies_TP3_Manual_de_Usuario.pdf) ([.docx](docs/AmongLies_TP3_Manual_de_Usuario.docx)): cómo se juega y catálogo de ventanas por tipo de usuario.
- [Manual técnico de testing y seguridad](docs/AmongLies_TP3_Manual_Tecnico_Testing_y_Seguridad.pdf) ([.docx](docs/AmongLies_TP3_Manual_Tecnico_Testing_y_Seguridad.docx)): niveles de prueba, matriz de casos y medidas de seguridad.
- [`docs/DEVOLUCIONES.md`](docs/DEVOLUCIONES.md): observaciones de las entregas anteriores y dónde se resolvió cada una.
- [`docs/TESTING.md`](docs/TESTING.md): TDD, suites, guardrails y bugs encontrados.
- [`docs/PROGRESO.md`](docs/PROGRESO.md): fases del desarrollo y decisiones de producto.
- [`docs/diagramas/`](docs/diagramas): fuentes Mermaid de los diagramas.
