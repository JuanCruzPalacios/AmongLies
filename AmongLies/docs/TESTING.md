# Testing y guardrails de AmongLies

Este documento junta lo que piden las clases de **TDD** y **Testing en la era Gen AI**:
el ciclo TDD aplicado a una función del proyecto, la suite de tests con sus casos borde,
la prueba de mutación manual, las pruebas de punta a punta, los guardrails automáticos
(hook pre-commit y CI) y la lista de bugs que encontramos en nuestro propio código.

```bash
npm test                                         # todos los tests (desde AmongLies/)
npm run test:cov --workspace @amonglies/server   # con cobertura y umbral de ramas
npm run test:integration                         # integración: HTTP + Socket.io
node e2e/run.cjs                                 # pruebas de punta a punta (ver e2e/README.md)
```

---

## 1. TDD — `resolveVotes`

**Requerimiento (en una frase):** el jugador con más votos es expulsado; si hay empate en
el máximo, o nadie votó, no se expulsa a nadie.

Archivo: `apps/server/src/game/engines/core/votes.ts` · Tests: `votes.spec.ts`.
Cada fase quedó como un commit separado en `main`:

| Ciclo | Fase | Commit | Qué pasó |
|---|---|---|---|
| 1 | 🔴 RED | `test(red): resolveVotes expulsa al jugador más votado` | Un solo test. Falla con `Cannot find module './votes.js'`: la función no existe. Es la falla correcta. |
| 1 | 🟢 GREEN | `feat(green): resolveVotes mínimo que pasa el primer test` | `return { votedOutId: 'vale' }`. Hardcodeado a propósito: es lo mínimo que pasa el único test. |
| 2 | 🔴 RED | `test(red): casos borde de resolveVotes (empates, sin votos, conteo)` | 7 tests nuevos de caja negra y caja blanca. **6 de 8 fallan** contra el valor fijo. |
| 2 | 🟢 GREEN + 🔵 REFACTOR | `feat(green): resolveVotes cuenta votos y detecta empates en el máximo` | Implementación real (contar, buscar el máximo, ver si hay un único líder). 8/8 en verde. |

Casos que cubre la suite (origen entre paréntesis):

| Entrada | Esperado | Origen |
|---|---|---|
| 2 votos a `vale`, 1 a `ana` | expulsa a `vale` | caja negra |
| otro jugador más votado | expulsa a ese jugador (rompe el hardcodeo) | caja negra |
| un único voto | expulsa al votado | límite (1 elemento) |
| sin votos `{}` | nadie | límite (colección vacía) |
| 1 a 1 | nadie (empate) | caja negra |
| líder con 3, dos empatados con 1 | expulsa al líder | caja blanca: el empate sólo importa en el máximo |
| el empatado aparece después del líder | nadie | caja blanca: orden de inserción |
| conteo `{ vale: 2, ana: 1 }` | cantidades exactas | caja negra |

## 2. Suite de tests

396 tests en `apps/server/src/**/*.spec.ts`. Todos verifican **valores concretos**
(nada de `toBeDefined()`), incluyen el camino de error y los bordes.

| Archivo | Qué prueba | Bordes destacados |
|---|---|---|
| `core/votes.spec.ts` | Conteo de votos y empates (TDD) | colección vacía, 1 elemento, empate en el máximo vs. debajo |
| `core/rules.spec.ts` | Condición de fin de partida y máximo de impostores | paridad exacta 1 vs 1, una ronda antes del tope, tope 0 = sin límite, eliminar al último impostor justo en la ronda tope, 0 a 7 jugadores |
| `game/settings.spec.ts` | Validación de ajustes contra el schema | mínimo/máximo exactos y ±1, decimales, `'3'`, `null`, `NaN`, `Infinity`, claves extra, payload que no es objeto, listas de otro idioma, ids repetidos |
| `room/room.validation.spec.ts` | Apodo, avatar, idioma y ajustes de sala | apodo de 1, 2, 16 y 17 caracteres, sólo espacios, acentos y emojis, avatar inexistente, idioma `pt` |
| `core/votes.spec.ts` (Fase 2) | `decideVoteOutcome`: "saltear", empate con re-voto, re-voto que vuelve a empatar, empate de un jugador con "saltear", desempate al azar | azar inyectado (`random: () => 0` / `0.99`) para que sea determinístico |
| `core/scoring.spec.ts` | Puntos por ronda y bonus de partida | impostor expulsado, impostor que vota a su cómplice, impostor eliminado en una ronda anterior, partida sin jugadores |
| `core/timers.spec.ts` | Timers pausables | pausar a los 600 de 1000 ms → faltan exactamente 400; timer creado durante la pausa; pausar dos veces |
| `auth/token-verifier.spec.ts` | Verificación del JWT de Supabase (claves ES256 generadas en el test) | firmado con otra clave, otro issuer, otra audience, vencido, modificado después de firmar, texto que no es JWT |
| `room/decider.spec.ts` | Quién decide si se sigue sin un desconectado | admin desconectado, el más antiguo también desconectado, nadie conectado |
| `impostor/impostor.engine.spec.ts` | El motor completo con timers simulados (`jest.useFakeTimers`), incluida la pausa y la salida de jugadores a mitad de partida | el impostor nunca recibe la palabra, votos ocultos durante la votación, empate → nueva ronda, tope de rondas, votos a uno mismo, a jugadores inexistentes o dobles, pistas que no son texto, eliminados sin voto ni chat, `advance` sólo del admin |
| `time/time.rules.spec.ts` (Fase 3) | Elegir el tiempo objetivo y aceptar el tiempo informado | mínimo = máximo, mínimo y máximo invertidos, décimas exactas, tiempo informado negativo, mayor al que pasó en el servidor, que no es número |
| `time/time.engine.spec.ts` (Fase 3) | El juego de Tiempo con timers simulados | el impostor nunca recibe el objetivo, sólo el de turno arranca/para, parar sin arrancar, turno vencido sin arrancar y con el reloj corriendo, pausa con el reloj en marcha, estado emitido al pasar de turno |
| `drawing/ink.spec.ts` (Fase 4) | Tinta del Dibujo (la usan el servidor y el navegador): validar puntos, medir y cortar en el presupuesto | lista impar, vacía, `NaN`, `Infinity`, texto; puntos fuera del lienzo; horizontal vs. vertical (lienzo 4:3); tinta justa, sin tinta, pasos diminutos repetidos |
| `drawing/drawing.engine.spec.ts` (Fase 4) | El juego de Dibujo con timers simulados | el impostor nunca recibe la palabra (tampoco en los resultados de la partida en curso), el lienzo sigue entre rondas y se vacía en la partida nueva, colores/grosores fuera de la paleta, color fijo por jugador, tinta entre varios trazos, tinta mínima 0 y 50 %, timer de seguridad, 2 vueltas por ronda, se va el que dibuja |
| `social/social.rules.spec.ts` (Fase 5) | Relación entre dos cuentas, presencia y búsqueda | amistad pedida por cualquiera de los dos, filas de terceros, desconectado dentro de una sala, sala en juego o terminada (no se pasa el código), búsqueda con `@`, `*`, `,` y `)` (no se cuelan en la consulta), 21 caracteres |
| `social/social.service.spec.ts` (Fase 5) | Solicitudes, aceptar/rechazar, eliminar y búsqueda, contra un repositorio en memoria | pedirse a uno mismo (sin importar mayúsculas), solicitud repetida, solicitudes cruzadas (quedan amigos), responder una solicitud propia, `accept` que no es `true`, cancelar una recibida, base caída → `unavailable` |
| `workshop/workshop.rules.spec.ts` (Fase 6) | Validar listas y presets del workshop | 9, 10, 300 y 301 palabras; repetidas con otras mayúsculas y vacías (no cuentan); palabra de 30 y 31 letras; título de 2/3/40/41; descripción de 200/201; idioma `pt`; categoría inventada → "other"; preset con valores fuera de rango, claves extra y listas de palabras (se descartan) |
| `workshop/workshop.service.spec.ts` (Fase 6) | Crear, editar, publicar, copiar, actualizar copias, likes y uso en salas, contra un repositorio en memoria | editar sólo el título no sube la versión; copiar algo privado de otro; copiar dos veces; copia editada → "modificada"; actualizar con el original despublicado; like doble; lista de otro idioma o privada de otro en una sala; un preset no sirve como lista; base caída |
| `moderation/profanity.spec.ts` (Fase 7) | Filtro de insultos (está en shared: lo usan el servidor y la web) | mayúsculas, acentos, letras estiradas, leetspeak (`p3l0tud0`, `$hit`), plurales, palabras pegadas conocidas; **no** marca "computadora", "disputa", "Scunthorpe", "class"; la censura respeta signos, emojis y el largo |
| `moderation/moderation.rules.spec.ts` (Fase 7) | Suspensiones, reportes y límite de reportes | 0/negativos/decimales/más de 365 días; permanente; suspensión vencida un segundo antes; motivo inventado; detalle de 400 → 300; ventana del límite |
| `room/room.store.spec.ts` (Fase 7) | Listado de salas públicas | privada por defecto; sólo campos públicos (sin chat ni ajustes); orden: lobby antes que en juego y más jugadores primero |
| `ranking/ranking.rules.spec.ts` y `ranking.engine.spec.ts` (Fase 9) | Ranking secreto: números, palabra válida, puntaje del orden | números con separación mínima, palabra con dígitos o "cien"/"máximo", orden con ids repetidos o faltantes, nadie ve el número ajeno ni el autor si está oculto |
| `truths/truths.engine.spec.ts` (Fase 9) | Dos verdades y una mentira | frases mezcladas sin la mentira marcada, el que presenta no vota, nadie adivina (+2), 2 presentaciones por ronda, quien no escribe no presenta, se va el que presenta sin saltear a nadie |
| `wave/wave.engine.spec.ts` (Fase 9) | Onda | distancias 4/5, 9/10, 19/20; sólo el psíquico ve el punto; pista con números; el psíquico no marca; pista vencida; se va el psíquico |
| `forehead/forehead.engine.spec.ts` (Fase 9) | En la frente y el modo edad | tildes, artículos, plural y un error de tipeo; palabras cortas sin tolerancia; empate = "no sé"; sin preguntas pero con intentos; edad exacta / a 5 / a 10 / a 11; el que tiene la carta nunca la recibe |
| `mix/mix.auto.spec.ts` (Fase 9) | Ajuste inteligente del modo aleatorio | impostores recomendados de 3 a 40 jugadores (nunca ≥ inocentes), todos los juegos con 3, 4, 7, 12 y 40 jugadores dentro del rango de su schema, ajustes manuales de otro juego o fijos (`partidas`), impostores manuales recortados si se van jugadores |
| `lobby-settings.spec.ts` (Fase 9) | Ajuste inteligente, configuración recordada y capas | con 4 jugadores quedan los valores de siempre; lo recordado sólo con la misma cantidad; lo cambiado gana a lo recordado; `null` vuelve al inteligente aunque haya algo recordado; lo guardado con valores fuera de rango o claves que ya no existen; elegir otro juego; cambiar el idioma; qué se guarda (sólo lo distinto, sin listas de palabras; en el modo aleatorio, los ajustes por juego) |
| `settings.spec.ts` (Fase 9) | Ajustes manuales por juego en el modo aleatorio | juego o ajuste inexistente, `rounds`/`partidas`, opción inválida de un select, texto en un número, clave sin juego, `null` vuelve a automático, las mismas claves en otro juego se ignoran |
| `mix/mix.engine.spec.ts` (Fase 9) | Modo aleatorio | sin juegos elegidos, ajustes rápidos (y los propios de cada juego), 10 jugadores → 2 impostores, ajustes manuales que pisan a los automáticos, impostores manuales de más recortados, final del juego → marcador → otro juego, "Seguir" sin esperar, pausa, estadísticas por juego |

Como los impostores se eligen al azar, la suite se corrió 5 veces seguidas para confirmar
que no hay tests que pasen "por casualidad".

### Cobertura de ramas

El CI exige un umbral de **cobertura de ramas** sólo en la lógica crítica (lo que decide
quién gana y qué datos se aceptan), no en todo el código:

| Módulo | Ramas cubiertas | Umbral del CI |
|---|---|---|
| `game/engines/core/` (votos y reglas) | 100 % | 100 % |
| `game/settings.ts` | 81 % | 80 % |
| `room/room.validation.ts` | 96 % | 90 % |

## 3. Prueba de mutación manual

Cambiamos un operador a propósito y corrimos la suite: si sigue en verde, falta un caso.
**Los 8 mutantes fueron detectados.**

| Archivo | Mutación | Tests que fallaron |
|---|---|---|
| `votes.ts` | `leaders.length === 1` → `>= 1` | 2 |
| `votes.ts` | `counts[id] === maxVotes` → `>= maxVotes - 1` | 2 |
| `votes.ts` | `(… ?? 0) + 1` → `+ 0` | 4 |
| `votes.ts` | `Math.max(0, …)` → `Math.min(Infinity, …)` | 3 |
| `rules.ts` | `impostores >= inocentes` → `>` | 1 |
| `rules.ts` | `round >= maxRounds` → `>` | 2 |
| `rules.ts` | `maxRounds > 0` → `>= 0` | 6 |
| `rules.ts` | `(jugadores - 1) / 2` → `jugadores / 2` | 5 |

## 4. Pruebas de integración (`apps/server/test/`)

`npm run test:integration` levanta el servidor completo (Nest + Socket.io) en un puerto libre y
lo usa como el navegador: pedidos HTTP con supertest y clientes de Socket.io. Son 13 pruebas
que corren en el CI, sin credenciales de Supabase:

- `GET /health`, `GET /rooms/public` (vacío y con una sala pública) y una ruta inexistente
  (404 sin trazas ni rutas internas).
- Crear sala; apodo inválido (`INVALID_IDENTITY`) o con insultos (`NICKNAME_NOT_ALLOWED`);
  código inexistente (`ROOM_NOT_FOUND`); sala llena (`ROOM_FULL`).
- Un jugador común no puede expulsar ni cambiar la configuración; el anfitrión sí expulsa.
- Empezar con menos de 4 jugadores (`not_enough_players`); el chat recorta y censura; un
  invitado no puede usar el panel de admin (`not_admin`).

Reemplazan el spec de la plantilla de NestJS, que probaba una ruta que no existía.

## 5. Pruebas de punta a punta (`e2e/`)

Los tests unitarios prueban las reglas sin red; estas pruebas juegan **partidas reales**:
Playwright maneja Chromium como un jugador (en escritorio y en un celular táctil) y el resto
de los jugadores son bots que se conectan por Socket.io, igual que un navegador. Cada suite
verifica valores concretos (fases recorridas, puntaje, lo que guardó la base) y termina con
`N/M checks OK`; `node e2e/run.cjs` corre todas y muestra un resumen.

| Grupo | Suites | Checks |
|---|---|---|
| Invitados (no tocan la base; **las corre el CI**) | `impostor`, `tiempo`, `dibujo`, `dibujo-celular`, `recarga`, `reconexion`, `servidor`, `salas-publicas`, `chat`, `carrera-al-entrar`, `sala-perdida`, `expulsado`, `ranking`, `verdades`, `onda`, `frente`, `aleatorio`, `ajustes-inteligentes` | ≈215 |
| Cuentas (crean cuentas temporales en Supabase y las borran al terminar) | `cuenta-y-estadisticas`, `amigos`, `workshop`, `moderacion`, `ajustes` | 81 |

- `servidor` le manda al servidor lo que un cliente modificado podría mandar (votar dos veces,
  jugar fuera de turno, ajustes fuera de rango, acciones de admin sin serlo) y verifica que
  lo rechace.
- `sala-perdida` apaga y prende el servidor de verdad (`E2E_SERVER_STOP` / `E2E_SERVER_START`)
  para probar el aviso de sala perdida y la espera mientras el servidor despierta.
- `moderacion` además usa la API de Supabase con el token de un usuario común: no puede
  hacerse admin, ni tocar su suspensión, ni leer reportes, y sí cambiar su avatar.
- Las cuentas de prueba se borran siempre (con reintentos); si una no se puede borrar, la
  suite falla. Después de cada corrida se verificó en la base que no quedaran usuarios de prueba.

Las 23 suites (≈296 checks: algunos dependen de a quién le toque ser impostor) pasan contra el build de producción local; las de invitados también
pasan con el servidor **sin** credenciales de Supabase, que es como corren en el CI.

## 6. Guardrails

### Análisis estático
- **ESLint** en web y server (el server incluye Prettier como regla). Al empezar había
  6 errores y 6 warnings en el web, y el server nunca se había formateado con su
  propio Prettier; hoy los dos están en 0.
- **TypeScript** en modo estricto en los tres paquetes; `npm run build` hace el type check.

### Hook pre-commit (`.githooks/pre-commit`)
Corre en ≈6 segundos: búsqueda de secretos en el diff → lint → tests unitarios.
Se activa solo al hacer `npm install` (script `prepare`, que ejecuta
`git config core.hooksPath .githooks`).

Comprobamos que **aborta el commit** en los tres casos:

| Prueba | Resultado |
|---|---|
| Variable sin usar agregada a `votes.ts` | ❌ commit abortado por `no-unused-vars` |
| Assert roto (mutación `=== 1` → `>= 1`) | ❌ commit abortado: 3 tests fallan |
| Una clave secreta de Supabase (`sb_secret_…`) asignada en un comentario | ❌ commit abortado: "posible credencial en el código" |

### Secretos (`scripts/check-secrets.sh`)
Busca claves secretas y `service_role` de Supabase, llaves privadas, tokens de GitHub y de
OpenAI, URLs de Postgres con contraseña y archivos `.env` versionados. Las claves
*publishable* / *anon* de Supabase son públicas por diseño y no se marcan.
`.env` está en `.gitignore`; sólo se commitean los `.env.example`.

### CI (`.github/workflows/ci.yml`)
En cada push a `main` y en cada pull request:
secretos → lint → type check + build → tests con umbral de ramas → tests de integración →
`npm audit` de producción
(job `verificar`), y después las **pruebas de punta a punta de invitados** contra el servidor
y la web recién compilados (job `e2e`; si fallan, sube las capturas y los logs).

> Para que el CI bloquee merges hay que activarlo en GitHub:
> *Settings → Branches → Add rule → Require status checks to pass before merging* → `verificar` y `e2e`.

Además, `.github/workflows/mantener-activo.yml` consulta Supabase todos los días (con un login): el plan gratis
pausa el proyecto después de 7 días sin actividad (pasó dos veces) y, mientras está pausado,
no andan las cuentas.

**Auditoría de dependencias:** al configurar el CI, `npm audit` encontró 30 vulnerabilidades
(2 críticas, entre ellas RCE en Next.js < 16.3.6). Se actualizó Next a 16.3.6 y se corrió
`npm audit fix`: **las dependencias de producción quedaron en 0**. Las que quedan están en
herramientas de desarrollo (el linter) y no tienen arreglo publicado, por eso el CI audita
con `--omit=dev`.

En la Fase 8 el mismo paso **frenó el CI** por avisos publicados después de la Fase 7: una
vulnerabilidad crítica en Next.js ≤ 16.4.0 (RCE) y dos altas en `multer` y `body-parser`
(dependencias de NestJS). Se pasó a Next 16.4.3, se forzó `multer` 2.5.0 con `overrides`
(NestJS lo fija en 2.4.0) y `npm audit fix` actualizó `body-parser`; producción volvió a 0 y
todas las suites (unitarias y de punta a punta) siguieron en verde.

## 7. Bugs encontrados en nuestro código

Todos estaban en el MVP; ninguno rompía la compilación del servidor.

| # | Bug | Cómo se encontró | Arreglo |
|---|---|---|---|
| 1 | El build del web fallaba (`room` posiblemente `null`) | `next build` | tipar el callback con `Room` |
| 2 | Los separadores "Partida X · Ronda Y" nunca llegaban al chat: el servidor emitía `room:chat` y el cliente escuchaba `chat:message` | review manual | emitir `chat:message` |
| 3 | Cualquier jugador podía mandar `game:back-to-lobby` y cortar la partida de todos | review manual | chequeo de admin + test e2e |
| 4 | En modo voz cualquier jugador podía saltear al que hablaba | review manual | `advance` sólo del admin + test |
| 5 | `room:update-settings` aceptaba cualquier cosa (`as any`) | linter + review | `sanitizeRoomSettings` + tests |
| 6 | Los ajustes del juego no se validaban (partidas = 999, strings, claves extra) | casos borde | `sanitizeGameSettings` contra el schema + tests |
| 7 | `chat:send` con un `message` que no es texto tiraba `TypeError` en el handler | casos borde (tipo incorrecto) | validar el tipo |
| 8 | `room:kick` / `room:transfer-admin` con payload `null` tiraban `TypeError` | casos borde (null) | validar el payload |
| 9 | Se podía votar a un jugador inexistente y el voto contaba | casos borde | validar que el votado esté activo + test |
| 10 | Los eliminados podían chatear (sólo se ocultaba el input en el cliente) | review manual | `canChat` validado en el servidor + test |
| 11 | La pantalla de fin de juego nunca se veía: la sala volvía al lobby y el cliente saltaba directo | prueba en el navegador | mostrarla mientras la fase sea `game-end` |
| 12 | Con 4 jugadores se podían configurar hasta 5 impostores → la partida empezaba ya ganada por paridad | caso borde de `maxImpostorsFor` | `validateStart` + test |
| 13 | El ajuste `rounds` tenía tres valores por defecto distintos (1, 3 y 1) y en realidad significaba "partidas" | review manual | un solo schema como fuente de verdad (`partidas`, default 3) |
| 14 | El lobby mandaba los ajustes por defecto cada vez que el admin abría la pantalla | review manual | el lobby muestra lo que guarda el servidor |
| 15 | 2 vulnerabilidades críticas y 22 altas en dependencias | `npm audit` en el CI | Next 16.3.6 + `npm audit fix` |

| 16 | Al desconectarse, el jugador salía de la sala al instante y no podía volver (la constante de gracia existía pero no se usaba) | review manual | identidad estable + reconexión con pausa (Fase 1) |
| 17 | Los `<label>` de los formularios no estaban asociados a su `<input>` (lectores de pantalla y clic en la etiqueta) | el test de login en el navegador no encontraba los campos por su etiqueta | `useId` + `htmlFor` en `Input` |
| 18 | Tests de salida de jugadores que fallaban 1 de cada 3 veces: si el jugador sacado era el único impostor, la partida terminaba y el test pasaba por otra rama | correr la suite varias veces seguidas | 2 impostores entre 6 jugadores: el caso es el mismo saque a quien saque (25/25 corridas en verde) |
| 19 | `jose` v6 sólo viene como ESM y el servidor compila a CommonJS: en Node 20 fallaría al arrancar | Jest no podía cargarlo | `jose` v5 (misma API, con build CommonJS) |
| 20 | El cliente sólo usaba WebSocket (`transports: ["websocket", "polling"]` no cae a polling si falla): en redes que bloquean WebSockets (colegios, empresas) no se podía jugar | prueba en producción desde una red con proxy | transporte por defecto de Socket.io (HTTP primero, después sube a WebSocket) |
| 21 | Al mover `RoomGateway` de módulo, el CORS de Socket.io pasó a depender del orden de los providers y el polling por HTTP quedó bloqueado | la prueba del navegador al cambiar el transporte | `GATEWAY_OPTIONS` compartido por los tres gateways |
| 22 | Al pasar de turno el motor emitía el estado **antes** de preparar el turno nuevo: en el Tiempo, el siguiente jugador recibía el reloj del anterior como "corriendo", no podía tocar EMPEZAR y se le vencía el turno | una partida sólo con bots (dos de cuatro quedaban en el máximo) | `nextTurn` prepara el turno y después emite; test que revisa el estado en el momento en que se emite (falla sin el arreglo) |
| 23 | El perfil sólo mostraba las estadísticas del Impostor: las del Tiempo se guardaban pero no se veían | revisando el perfil al agregar el Dibujo | el perfil muestra un bloque por cada juego jugado |
| 24 | Volver a tocar en el lobby el juego que ya estaba elegido reiniciaba todos sus ajustes (y las listas elegidas) | el e2e del workshop: después de aplicar un preset, la palabra salía de las listas del juego | elegir el mismo juego no hace nada |
| 25 | En producción "no se encuentra la sala" aunque el creador la ve: el plan gratis de Render duerme el servidor a los 15 min sin tráfico HTTP y al despertar se pierden las salas (viven en memoria); el creador quedaba en una sala fantasma y crear con el servidor dormido fallaba a los 10 s | reporte de Juan; los logs de Render mostraban el servidor arrancando sin deploy | `/health` que los clientes en una sala consultan cada 4 min; si al reconectar la sala ya no existe se avisa y se vuelve al inicio; al crear/unirse se espera hasta 70 s con el aviso "Despertando el servidor…" (e2e local apagando y prendiendo el servidor, 6 checks) |
| 26 | Los perfiles dejaban a cada usuario cambiar **cualquier** columna propia (incluido el nombre de usuario sin pasar por el filtro); con `is_admin` cualquiera se habría hecho admin | revisando los permisos antes de agregar la moderación | sólo se pueden cambiar avatar, idioma y privacidad (permiso por columna); probado con el token de un usuario: 403 al intentar `is_admin` |
| 27 | Un mensaje que llegaba al servidor justo después de conectar (antes de que termine de identificar la cuenta) se trataba como de un invitado ("Necesitás una cuenta" al guardar en el workshop recién abierta la página) | e2e de moderación | el servidor registra la identidad antes de leer las marcas de la cuenta y los chequeos de suspensión esperan esa lectura; la web espera `session:ready` antes de mandar acciones del workshop, del panel y de reportes |
| 28 | Al cambiar el idioma de la sala con el Dibujo elegido se marcaban todas las listas del idioma nuevo, también las que no se pueden dibujar | e2e de salas públicas | se eligen las listas que sirven para el juego (`getWordListsForGame`) |
| 29 | Un mensaje del chat (o "entró un jugador") que llegaba mientras el navegador iba a la sala después de unirse se perdía: los listeners vivían sólo en la página de la sala | prueba en producción (el mensaje no le llegó al que recién entraba) | los eventos de la sala se escuchan en un componente global (`RoomEvents` en el layout); test que manda el mensaje justo al entrar: 0/5 antes, 5/5 después |

**Observado y no reproducido:** en una corrida de la Fase 7, los avisos de "la sala ya no
existe" y "tu cuenta está suspendida" no aparecieron una vez cada uno. No volvió a pasar en 7
corridas posteriores ni en las corridas completas de la Fase 8 (suites `sala-perdida` y
`moderacion`, también en el CI).
