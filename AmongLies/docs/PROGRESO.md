# Progreso de la versión final — estado y decisiones

Documento de traspaso entre sesiones de desarrollo. **Si sos una sesión nueva de Claude,
leé esto primero**, junto con `docs/TESTING.md`. Acá están las decisiones que Juan ya
tomó: no hace falta volver a preguntarlas.

## Cómo trabajar con Juan
- Español rioplatense, respuestas cortas. Preguntar antes de decidir cosas de producto o diseño.
- Commits directo a `main`, **a nombre de Juan** (`git config user.name "JuanCruzPalacios"`,
  `user.email "jpalacios@alumno.huergo.edu.ar"`), **sin** `Co-Authored-By` ni menciones a Claude.
- Hacer **sólo lo necesario**: nada de complejidad extra.
- Cada fase se verifica con build, lint, tests y una prueba en el navegador antes de commitear.
- El hook pre-commit corre secretos, lint y tests: no saltearlo.

## Fases

| Fase | Estado |
|---|---|
| 0 — Base: bugs, `GameEngine` + registry, validación, tests, guardrails | ✅ hecha |
| 1 — Identidad y conexión (cuentas, invitado con token, reconexión con pausa) | ✅ hecha |
| 2 — Reglas configurables y puntaje | ✅ hecha |
| 3 — Juego Tiempo | ✅ hecha |
| 4 — Juego Dibujo | ✅ hecha |
| 5 — Social: amigos, invitaciones, notificaciones, presencia | ✅ hecha |
| 6 — Workshop (listas de palabras y presets de reglas) | ✅ hecha |
| 7 — Ajustes, salas públicas, moderación con panel de admin, i18n, sonido, responsive | ✅ hecha |
| 8 — Tests, deploy, actualizar la documentación del TP | ✅ hecha |
| 9 — Juegos de fiesta y modo aleatorio (después de la entrega) | ✅ hecha |

## Decisiones de producto (definitivas)

**Partidas y rondas**
- Un juego tiene N partidas. Los impostores se eligen al empezar cada partida y siguen en todas sus rondas.
- La partida termina cuando se eliminan todos los impostores (ganan los inocentes) o cuando
  impostores ≥ inocentes (ganan los impostores).
- "Rondas por partida" es un **tope opcional**, por defecto **sin límite**. Si hay tope y se llega a él, ganan los impostores. *(Hecho en la Fase 0.)*
- Empate de votos: nadie sale (manejo configurable en la Fase 2).

**Puntaje (Fase 2)**: inocente que vota a un impostor +2; inocente cuyo equipo gana la
partida +1; impostor que sobrevive la ronda +2; impostor cuyo equipo gana la partida +3;
impostor expulsado 0. Todo en una config compartida y ajustable.

**Juegos**
- Mínimo 4 jugadores en los tres, leído de `GameDefinition.minPlayers`. Sin máximo.
- **Tiempo:** por turnos; el jugador toca **EMPEZAR** y después **PARAR** (sin cuenta 3-2-1),
  con tiempo máximo por turno. Su tiempo se revela a todos al parar. Los inocentes ven el
  objetivo; el impostor no. El objetivo se revela recién en los resultados.
- **Dibujo:** **una palabra, un lienzo y los mismos impostores por partida.** Cada ronda,
  cada jugador agrega un poco al mismo dibujo y se vota; si nadie gana, se sigue sobre el
  mismo dibujo. Límite de **tinta 100 % configurable**, por defecto **bajo** (más o menos
  una línea por turno). Pincel y color. **Sin deshacer.**

**Plataforma**
- Idiomas: **sólo español e inglés** (el portugués ya se eliminó).
- Estado de las partidas **en memoria**, una sola instancia: **sin Redis**.
- Social en tiempo real **por el socket del servidor** (no Supabase Realtime).
- "Todo personalizable" = **jugabilidad** (listas de palabras, reglas, presets), **no estética**.
  El workshop publica listas de palabras y presets de reglas.
- Salas públicas: el listado muestra juego, idioma, jugadores y estado, con filtros y cupo opcional.
- Moderación: filtro de insultos + reportes + **panel de admin**.
- Si el **admin se desconecta** durante la partida, decide el **jugador conectado más antiguo**; si el admin vuelve, recupera el rol.
- La documentación del TP3 (`AmongLies_TP3_Documentacion_Final.docx`) describe otros juegos
  (Dibujá y Adiviná, Teléfono Descompuesto), Redis y pt: **manda el prompt maestro**. La
  documentación se actualiza en la Fase 8.

## Supabase
- Proyecto `pyamkqingktpeexkgryb` (región sa-east-1), en la organización "Figuritate".
  **No tocar** el otro proyecto de esa organización (`hgrmkmmoydyvhegdbtjd`).
- Claves JWT **ECC**: el servidor verifica los tokens con el JWKS público
  (`https://pyamkqingktpeexkgryb.supabase.co/auth/v1/.well-known/jwks.json`), sin secreto JWT.
- `SUPABASE_SECRET_KEY` va como variable de entorno (environment de la sesión y Railway), nunca en el repo.
- Migraciones en `supabase/migrations/`; se aplican con el conector MCP (`apply_migration`)
  y después se corre `get_advisors`.
  - `20261007230102_create_profiles`: tabla `profiles` (username citext único `^[A-Za-z0-9_]{3,20}$`,
    avatar_id, locale es/en) con RLS (lectura pública, cada uno edita el suyo) y un trigger que
    crea el perfil al registrarse con `raw_user_meta_data` (`username`, `avatar_id`, `locale`).
    Advisors en 0. Probada con un usuario de prueba dentro de una transacción revertida.

## Fase 1 — qué quedó hecho
- **Base:** tabla `profiles` (username 3–16, avatar, idioma) con RLS y trigger de alta.
  Migraciones en `supabase/migrations/`.
- **Identidad:** el cliente manda en el handshake `{ sessionToken, accessToken? }`.
  El token de invitado vive en `sessionStorage` (cada pestaña es un jugador y sobrevive a
  recargar) y nunca se difunde; el `playerId` público lo genera el servidor. Con cuenta, la
  identidad es el `user.id` del JWT, verificado con el JWKS público (`jose` v5, que trae build
  CommonJS) y una segunda pestaña reemplaza a la primera (`session:replaced`).
- **Reconexión:** `session:ready` restaura la sala y el estado al volver. Al desconectarse,
  `player:disconnected` y la partida se pausa (`PausableTimers`). En el lobby, si no vuelve en
  30 s, sale. En partida se espera hasta que vuelva o hasta que quien decide (`getDecider`:
  admin, o el conectado más antiguo) toque "Seguir sin esperar" (`game:continue-without`).
- **Cuentas:** `/login`, `/registro` (con el apodo y avatar del invitado), `/recuperar` y
  `/nueva-contrasena`. Header con la cuenta (oculto dentro de las salas).
- **Probado:** 115 tests unitarios; reconexión contra el servidor real (15 checks); recarga a
  mitad de partida y "Seguir sin esperar" en el navegador (8); login real contra Supabase
  con un usuario de prueba creado y borrado con la clave secreta (10 + 2).

### Nota para probar en el contenedor de Claude Code
La red del contenedor sale por un proxy. Para que el **servidor** llegue al JWKS de Supabase
hay que levantarlo con `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`, y
Chromium con `--proxy-server=https=<host:puerto de HTTPS_PROXY>`. En Railway no hace falta.

## Fase 2 — qué quedó hecho
- **Ajustes nuevos del Impostor:** pista de categoría para el impostor, voto secreto (en los
  resultados sólo se ven los conteos), permitir votar "saltear" y empate: nadie sale / re-votar
  una sola vez entre los empatados / al azar. ("Nadie sale" y "seguir a la próxima ronda" del
  prompt original son lo mismo, quedó una sola opción.)
- **Puntaje** (`SCORING` en shared): inocente que vota a un impostor +2, impostor que sobrevive
  la ronda +2, bonus de partida +1 a cada inocente o +3 a cada impostor del equipo ganador.
  **Los puntos se revelan al terminar cada partida**, no por ronda: mostrarlos antes delataría
  al impostor. Ranking en el fin de partida y podio en el fin del juego.
- **Estadísticas** por cuenta y juego en `player_stats` (lectura pública; sólo el servidor
  escribe, vía `record_game_stats` con la clave secreta). Página `/perfil` con juegos,
  partidas, victorias por rol, % de votos acertados y puntos.
- **Probado:** 143 tests; partida de punta a punta con cuenta + bots (11 checks) verificando
  la fila guardada en Supabase; las suites de las fases 0 y 1 siguen en verde.

## Fase 3 — qué quedó hecho
- **Familia Impostor:** `DeductionEngine` (en `engines/deduction/`) tiene todo lo común —
  partidas, rondas, turnos, votación, desempates, puntaje, estadísticas, pausa — y cada juego
  sólo define su actividad de la ronda. El Impostor clásico pasó a usarlo sin cambiar reglas.
  En la web, las pantallas comunes están en `components/deduction/`.
- **Impostor por tiempo** (`gameId: 'time'`): cada ronda hay un tiempo objetivo (décimas de
  segundo, entre el mínimo y el máximo configurables) que sólo ven los inocentes. En su turno
  cada uno toca EMPEZAR y PARAR sin ver el reloj; el tiempo se revela a todos apenas para.
  Se mide en el navegador (`performance.now()`) y el servidor no acepta más de lo que pasó
  realmente. Si no arranca o no para antes del máximo por turno, queda "se le pasó". Pausar
  con el reloj en marcha reinicia ese turno. No usa listas de palabras.
- **Probado:** 173 tests; partida de Tiempo de punta a punta con el admin en el navegador y
  3 bots (10 checks); las suites de las fases 0, 1 y 2 siguen en verde. Se encontró y arregló
  el bug #22 (ver TESTING.md).

## Fase 4 — qué quedó hecho
- **Impostor dibujo** (`gameId: 'drawing'`): por partida hay **una palabra y un lienzo**; cada
  ronda todos agregan un poco y se vota; si nadie gana, se sigue sobre el mismo dibujo. La
  palabra no aparece en los resultados hasta que termina la partida (si no, el impostor la
  vería al expulsar a un cómplice).
- **Tinta** medida en anchos de lienzo (100 % = una línea de lado a lado). El navegador y el
  servidor usan la misma función (`clipToInk` en shared): el servidor corta lo que se pasa y,
  al acabarse la tinta, pasa el turno. Tinta mínima para tocar "Listo" y timer de seguridad.
- Configurable: tinta por turno (por defecto 100 %), tinta mínima (20 %), veces que dibuja
  cada uno por ronda (1), tiempo máximo por turno (30 s), colores libres o uno fijo por
  jugador, pista de categoría. Pincel de 3 grosores y 10 colores. **Sin deshacer.**
- Coordenadas normalizadas (0–1) en un lienzo 4:3, `touch-action: none` para dibujar con el
  dedo. Los trazos van en vivo por `game:draw` (no se reenvía todo el estado); quien dibuja ve
  los suyos al instante y el estado del servidor manda al terminar cada turno.
- Las listas de palabras tienen la marca `drawable`; el Dibujo sólo ofrece y acepta las
  dibujables (animales, comida, deportes, profesiones, objetos).
- El perfil ahora muestra estadísticas de cada juego jugado.
- **Probado:** 210 tests; partida de Dibujo de punta a punta con el admin dibujando con el
  mouse + 3 bots, en escritorio y en celular (17 checks: trazos en vivo, tinta cortada por el
  servidor, mismo lienzo en la ronda 2, palabra al final); las suites anteriores en verde.

## Fase 5 — qué quedó hecho
- **Decisiones de Juan:** se agrega por **solicitud que el otro acepta**; **sólo los amigos**
  te pueden invitar; los amigos ven **estado + sala** (desconectado / en línea / en una sala
  con "Unirme" / jugando); **las solicitudes quedan guardadas**, las invitaciones son sólo en
  vivo y vencen a los 5 minutos.
- Tabla `friendships` (migración `20261008130000_create_friendships`): una fila por par
  (índice único sin importar quién pidió), RLS con lectura sólo para los dos involucrados;
  escribe sólo el servidor. Advisors de seguridad en 0.
- Todo va por el socket del juego (`social:*`): el servidor conoce la presencia porque ya
  sabe quién está conectado y en qué sala; cada 2 s avisa a los amigos de los cambios.
  Si los dos se mandan solicitud, quedan amigos. Invitar al mismo amigo: una vez cada 10 s.
- Web: página `/amigos` (buscar por @usuario, solicitudes, amigos con presencia, Unirme,
  eliminar), "Amigos" en el header con contador de solicitudes, avisos en vivo abajo a la
  derecha (solicitud → Ver; invitación → Unirme) y panel "Invitar amigos" en el lobby.
- Los invitados no tienen amigos (la página les pide crear una cuenta).
- **Probado:** 234 tests; dos cuentas reales en dos navegadores (16 checks: buscar, pedir,
  aviso en vivo, aceptar, presencia, invitar desde el lobby, entrar por la invitación,
  eliminar); las suites anteriores en verde. Usuarios de prueba creados y borrados.

## Fase 6 — qué quedó hecho
- **Decisiones de Juan:** publica **cualquier cuenta** (la moderación llega en la Fase 7);
  descargar guarda **una copia editable** que **avisa si el autor sacó una versión nueva** y se
  puede actualizar (si la editaste, avisa que se pisan tus cambios); un preset es **juego +
  todos sus ajustes** (sin listas); explorar con **más likes / más nuevos, filtros por tipo,
  idioma, juego y categoría, y búsqueda por nombre**.
- Tablas `workshop_items` (listas y presets, con `version`, `source_id`/`source_version` para
  las copias y `modified`) y `workshop_likes` (contador por trigger), migración
  `20261008140000_create_workshop`. RLS: lo publicado lo lee cualquiera, lo propio sólo su
  dueño; escribe sólo el servidor. Advisors de seguridad en 0.
- Las lecturas van directo a Supabase; las escrituras por el socket (`workshop:*`) y el
  servidor valida todo (10 a 300 palabras de hasta 30 letras, sin repetidas; los ajustes del
  preset pasan por el mismo validador que el lobby).
- **En el lobby:** el admin ve "Tus listas del workshop" (del idioma de la sala; para el Dibujo
  sólo las dibujables). Al elegirla, el servidor la trae de Supabase y la guarda en la sala: los
  demás reciben el nombre y la cantidad, **no las palabras**. "Guardar como preset" y aplicar
  un preset propio. Al empezar, el motor recibe las listas ya resueltas (juego + workshop).
- Arreglado: volver a elegir el juego ya elegido reiniciaba los ajustes (bug #24).
- **Probado:** 266 tests; e2e con dos cuentas, un invitado y bots (23 checks: crear, publicar,
  filtros, like, copia, versión nueva y actualizar, copia editada, lista propia en el lobby,
  presets, la palabra sale de la lista). Las suites anteriores en verde.

## Fase 7 — qué quedó hecho
**Moderación (hecha):**
- Decisiones de Juan: admins con una marca en la base (`profiles.is_admin`, arranca @Pipita;
  desde el panel se nombran otros); se reportan jugadores y contenido del workshop; el admin
  oculta/borra del workshop y suspende cuentas (días o permanente); el filtro de insultos
  **censura con *** en el chat y en las pistas** y **no deja guardar** apodos, usuarios ni
  títulos/palabras del workshop con insultos.
- Migración `20261008220000_moderation_and_privacy`: `is_admin`, `suspended_until`,
  `suspension_reason`, `appear_offline`, `allow_invites` en perfiles; **cada usuario sólo puede
  cambiar avatar, idioma y privacidad** (antes podía cambiar cualquier columna, bug #26);
  tabla `reports` sólo para el servidor.
- Reportes: ⚑ en la lista de jugadores del lobby, "Reportar" durante la partida y en el
  workshop; se guardan los últimos 20 mensajes del chat como evidencia; máximo 5 cada 10 min.
- Panel `/admin` (link en el header sólo para admins): reportes abiertos/resueltos/descartados
  con la evidencia, suspender, ocultar/borrar del workshop, resolver/descartar; usuarios:
  buscar, suspender/levantar, hacer o quitar admin. El servidor verifica en la base que seas
  admin en cada acción.
- Suspendido: se lo saca de su sala con un aviso y no puede crear/entrar a salas ni publicar.
- Privacidad (la usa el servidor; la pantalla de ajustes llega en esta misma fase): aparecer
  desconectado y no aceptar invitaciones.
**Salas públicas (hecha):** privadas por defecto; en el lobby el admin las hace públicas, pone
cupo e idioma. La home lista las públicas (`GET /rooms/public`, cada 5 s) con juego, idioma,
creador, jugadores/cupo y estado; filtros por juego, idioma y "sólo las que se pueden unir".
Arreglado de paso el bug #28. e2e: 10 checks.

**Ajustes (hecha):** página `/ajustes` (⚙️ en el header): idioma; efectos y música con volumen;
avisos en pantalla; privacidad (aparecer desconectado, aceptar invitaciones); cuenta: cambiar
email y contraseña, cerrar sesión y **borrar la cuenta** (hay que escribir el usuario; la borra
el servidor con la clave secreta y todo lo suyo se borra en cascada). Sonido y avisos se
guardan en el navegador; privacidad, en la cuenta. e2e: 12 checks.

**Sonido (hecho):** todo sintetizado con Web Audio, sin archivos: efectos (tu turno, mensaje,
alguien entra, invitación, votación, revelación, victoria, derrota, expulsado) y música de fondo
suave (acordes y arpegio). Se desbloquea en la primera interacción (regla de los navegadores).

**Idiomas y responsive (hecho):** todos los textos de la interfaz pasan por el traductor
(es rioplatense / en; quedaban muchos fijos en castellano en las pantallas de juego, chat y
resultados). En el celular el header va en un menú ☰ y el selector de idioma se abre tocando
(antes era con hover); en el lobby, "Iniciar juego" queda arriba. Ninguna página tiene scroll
horizontal a 360 px. El chat corta los mensajes largos (también palabras o links sin espacios)
en vez de scrollear de costado. e2e: 11 checks (chat en escritorio y celular, menú, inglés).

- **Probado:** 288 tests; e2e de moderación con dos cuentas y un invitado (15 checks), y con el
  token de un usuario común: no puede hacerse admin ni leer reportes. Suites anteriores en verde.

## Fase 8 — qué quedó hecho
- **Pruebas de punta a punta en el repo** (`e2e/`, ver `e2e/README.md`): 17 suites con un runner
  (`node e2e/run.cjs`). Las de invitados corren en el CI (job `e2e`, en `ubuntu-24.04` porque
  Playwright 1.56 todavía no soporta `ubuntu-latest`) contra el build recién compilado; las de
  cuentas crean y borran cuentas temporales en Supabase. Todas en verde (≈201 checks).
- **Dependencias:** `npm audit` frenó el CI por avisos nuevos (Next ≤ 16.4.0 crítica, multer,
  body-parser): Next 16.4.3, `overrides` de multer 2.5.0 y `npm audit fix`. Producción en 0.
- **Textos:** acentos y voseo que faltaban ("Ingresá tu apodo", "Código de sala", "¡Sos el
  impostor!", "Países y Ciudades", "Películas y Series").
- **Deploy documentado:** `render.yaml` en la raíz describe los dos servicios de Render tal
  como están; `.env.example` y README actualizados (el README describe el producto final).
- **Documentación del TP (v3.0):** `docs/AmongLies_TP3_Documentacion_Final.docx` (y su PDF):
  describe el producto terminado (tres juegos de la familia Impostor, sin Redis, Render, amigos,
  workshop, moderación, ajustes, testing), con 17 diagramas Mermaid actualizados (fuentes en
  `docs/diagramas/`) y más de 60 capturas reales tomadas jugando con 4 navegadores. Se generó
  editando el .docx original (mismo formato); 17 ADRs, índice con páginas.
- **Documentación v3.1 (26/10):** se agregó la **Parte III — Catálogo de ventanas por tipo de
  usuario** (43 fichas V-01…V-43: quién la ve, cómo se llega, captura real y tabla de componentes
  con la interacción de invitado / registrado / admin / anfitrión / jugador; matriz ventanas ×
  usuarios y mapa de navegación `d18`), las decisiones de diseño de la interfaz justificadas
  (§8.12, DD-01…DD-16), ADR-18…ADR-23 y la trazabilidad requerimiento → código → prueba (§10.3).
  155 páginas, 124 figuras, 92 tablas.
- **Documentación dividida (05/11), según las correcciones de Juan:** dos documentos
  independientes, cada uno con portada e índice: `docs/AmongLies_TP3_Documentacion_Arquitectura`
  (46 págs.) y `docs/AmongLies_TP3_Manual_de_Usuario` (93 págs.), en .docx y PDF. El catálogo de
  ventanas pasó a ser el capítulo M18 del manual; se quitaron "Cómo leer este documento", la
  estructura arc42 + C4, el anexo con las fuentes Mermaid (siguen en `docs/diagramas/`) y todo
  el historial de versiones y correcciones de entregas anteriores.
- **Arreglos al sacar las capturas:** el jugador expulsado volvía al inicio sin explicación;
  ahora ve "El anfitrión te sacó de la sala." (suite e2e `expulsado`). El `<html lang>` decía
  `en` y ahora sigue al idioma elegido.
- **Supabase pausó el proyecto** por inactividad (plan gratis: 7 días sin uso) y se restauró
  el 24/10. Mientras está pausado, en producción no andan las cuentas (los invitados sí).

## Entrega final (2.° parcial, 18/11)
Revisión contra la consigna del 2.° parcial y lo que faltaba:
- **Manual técnico de testing y seguridad** (PDF nuevo, 11 págs.): niveles de prueba, matriz
  TC-001…TC-015 y seguridad delegada vs. propia (auth y sesiones, autorización, secretos,
  validación, errores).
- **Arquitectura:** diccionario de datos por columna (§8.2.4) y contrato de API (§8.3.1–8.3.4:
  endpoints HTTP, conexión por socket, eventos con ejemplos y códigos de error con su
  equivalente HTTP). 52 págs.
- **Tests de integración** (`apps/server/test/integration.e2e-spec.ts`, 13 pruebas, en el CI)
  en lugar del spec de la plantilla de NestJS.
- **Datos de demostración** (`supabase/seed/demo.sql`): cuentas AdminDemo, JugadorDemo y
  AmigaDemo (contraseña `AmongLies2026`) más contenido.
- Workflow `mantener-activo.yml`: consulta Supabase todos los días, con un login (el proyecto se
  pausó dos veces).
- `docs/ENTREGA.md` (cómo probar: link, cuentas y dónde está cada punto de la consigna) y
  `docs/DEVOLUCIONES.md` (observaciones de las entregas anteriores y dónde se resolvieron).
- Limpieza: fuera `vercel.json`, `railway.*.json`, `PLAN_MVP.md` y el README de la plantilla
  de NestJS.

- **Producción en Render** (plan gratis, Virginia, auto-deploy desde `main`):
  web https://amonglies-web.onrender.com · server https://amonglies-server.onrender.com.
  Probado con una partida completa de 4 navegadores reales contra producción.
- **Plan gratis de Render:** el servidor se duerme a los 15 min sin tráfico HTTP (tarda ~1 min
  en despertar) y al despertar **se pierden las salas** (viven en memoria). Mitigado en código
  (bug #25): los clientes en una sala hacen `GET /health` cada 4 min, la sala perdida se avisa,
  y al crear/unirse se espera al servidor con un aviso. Si se quiere evitar del todo, el plan
  pago de Render (Starter) no duerme: decisión de Juan.
- Railway quedó configurado en el repo (`railway.*.json`) pero la cuenta tiene la prueba
  vencida: no se usa.

## Fase 9 — juegos de fiesta y modo aleatorio (después de la entrega)
El profe ya había corregido y aprobado: se trabajó directo sobre `main` (una rama `feat/…` por
juego, mergeada con `--no-ff`). Ideas y reglas de partida en la rama `ideas/juegos`.
- **Decisión:** todos los juegos nuevos son de **puntaje individual**, sin equipos ni modos
  cooperativos, para que el modo aleatorio pueda mezclarlos con los de deducción.
- **Base común:** `PartyEngine` (rondas, timer por fase con pausa, pantalla de puntos con
  "Seguir", salida de jugadores, estadísticas). Las estadísticas usan las columnas genéricas de
  `player_stats` (partidas = rondas jugadas, puntos): **sin migración**. En la web, `PartyGame`
  (encabezado, reporte, pausa, chat, puntos de la ronda y final) y `GameChat` separado.
- **Ranking secreto:** número secreto del 1 al 100, palabra sin números ni pistas como "cien",
  cada uno ordena las palabras (arrastrando o con ↑↓). Puntos por pares bien ordenados (sobre
  10) y por cuántos ubicaron bien la propia. 40 temas por idioma.
- **Dos verdades y una mentira:** tres frases (5 a 120 caracteres, insultos censurados),
  interrogatorio opcional por el chat, votación. +1 por adivinar; el autor +1 por cada uno que
  no la adivinó y +2 si nadie la adivinó.
- **Onda:** escala con dos extremos (40 por idioma), punto secreto entre 5 y 95, pista sin
  números. Dial: 4 puntos a ≤4 de distancia, 3 a ≤9, 2 a ≤19; el psíquico suma el promedio
  de los demás. Si no da la pista a tiempo, se saltea su turno.
- **En la frente:** 60 cartas por idioma con sinónimos; preguntas de sí/no respondidas con
  botones (mayoría; empate = "no sé"); se acepta la respuesta sin tildes, artículos ni plural y
  con un error de tipeo en palabras largas. Hasta 3 intentos; puntos 6 a 2 según las preguntas
  usadas, y +1 a cada uno que respondió si acertó. **Modo edad:** edad de 5 a 90, un intento,
  3 puntos exacta, 2 a ≤5 años, 1 a ≤10.
- **Modo aleatorio:** `MixEngine` sortea entre los juegos elegidos (interruptor por juego),
  sin repetir el anterior, con ajustes rápidos (deducción: 1 partida de hasta 2 rondas; fiesta:
  1 ronda, y cada juego puede achicarse con `mixOverrides`, p. ej. 2 psíquicos en Onda).
  Muestra el final de cada juego 8 s y un intermedio con el marcador general.
- **Modo aleatorio, segunda versión** (pedido de Juan): va primero en el lobby, con borde de
  color y el distintivo "Todos los juegos"; con él elegido, los juegos sueltos se muestran
  compactos. **Ajuste inteligente** (`packages/shared/src/mix/auto.ts`): los ajustes de cada
  juego se calculan según cuántos jugadores hay — impostores `recommendedImpostors` (4–6 → 1,
  7–10 → 2, 11–14 → 3, 15+ → 4, siempre menos que los inocentes), tope de rondas = impostores + 1,
  discusión 40 + 6·n s y votación 15 + 2·n s (con topes), en el Dibujo dos pasadas con ≤5
  jugadores, en Ranking 40 + 8·n s para ordenar, y 3 turnos en vez de 2 en Dos verdades, Onda y
  En la frente desde 8 jugadores. Se recalcula en cada juego con los que quedan (si se va
  alguien a mitad del modo aleatorio, el siguiente juego ya se adapta). **Ajuste manual por
  juego:** cada ajuste se puede cambiar y se guarda como `<juego>.<ajuste>` en los ajustes del
  modo aleatorio; el servidor lo valida con el schema de ese juego, `null` vuelve a automático y
  `partidas`/`rounds` quedan fijos en 1. En el lobby cada juego muestra un resumen ("2
  impostores · hasta 3 rondas · 100 s de discusión"), "Auto" o "Personalizado (n)" y un editor.
  Los impostores nunca pasan el máximo para los jugadores que hay. Sin cambios en la base.
- **Ajuste inteligente en todos los juegos y configuración recordada por cuenta** (pedido de
  Juan): `smartGameSettings` (`packages/shared/src/settings/smart.ts`) da los valores por
  defecto de cada juego según los jugadores — con 4 quedan los de siempre; impostores
  recomendados, discusión 120 + 10 s por jugador arriba de 6 (tope 240), votación 30 + 3 s por
  jugador arriba de 8 (tope 60), más tiempo para ordenar en Ranking y para votar en Dos
  verdades. Los ajustes de la sala salen de tres capas (`settings/layers.ts`): inteligente ›
  lo que el admin usó la última vez con ese juego y esa cantidad de jugadores › lo cambiado en
  el lobby (`null` = volver al inteligente, ignorando lo recordado). El servidor
  (`LobbySettings` en `apps/server/src/game/lobby-settings.ts`) recalcula al elegir juego, al
  entrar o salir alguien, al cambiar el admin o el idioma, y al volver al lobby; manda
  `room.gameSettingsMeta` para que el lobby marque cada ajuste como "auto", "como la última
  vez" o "cambiado". **Al empezar un juego** guarda en `game_setting_memories` (tabla nueva,
  migración `20261130150000`, RLS: cada uno ve lo suyo, escribe sólo el servidor, se borra con
  la cuenta) lo que difiere del ajuste inteligente para esa cantidad de jugadores; si no
  difiere nada, borra la fila. Las listas de palabras no se recuerdan. Lo recordado se vuelve a
  validar con el schema al leerlo. Los invitados tienen el ajuste inteligente pero no memoria
  (el lobby les sugiere iniciar sesión). Con un juego elegido, la lista de juegos va compacta.
- Se arregló de paso un bug viejo: los errores de las acciones del juego no se mostraban en
  la pantalla de juego (ahora aparece el aviso).
- **Probado:** 396 tests unitarios; suites nuevas `ranking`, `verdades`, `onda`, `frente`
  (modo palabra y modo edad) y `aleatorio`, más la regresión de las suites de invitados.

## Pendientes de Juan (no los puede hacer Claude)
- [ ] En Supabase, *Authentication → Sign In / Providers → Email*: desactivar **Confirm email**
  (pedido en la Fase 7) y, si querés, activar **Leaked password protection**.
- [ ] Evitar que Supabase vuelva a pausar el proyecto: entrar al panel al menos una vez por
  semana, jugar con una cuenta, o pasar al plan pago.
- [ ] Habilitar `pyamkqingktpeexkgryb.supabase.co` en *Network access → Allowed domains* del
  environment de Claude Code (dejando "Allow package managers") y cargar `SUPABASE_SECRET_KEY`
  como variable de entorno. Aplica a sesiones nuevas.
- [x] Variables cargadas en Render (incluida `SUPABASE_SECRET_KEY` en `amonglies-server`).
  Si rotás la clave, actualizala ahí.
- [ ] **Rotar la clave secreta** (quedó en el historial del chat): *Project Settings → API Keys*.
- [ ] En Supabase, *Authentication → URL Configuration*: Site URL `https://amonglies-web.onrender.com`
  y redirect URLs `https://amonglies-web.onrender.com/**` y `http://localhost:3000/**`
  (sin esto los links de confirmación y de recuperación de contraseña no vuelven a la app).
- [ ] Activar la protección de `main` en GitHub: *Settings → Branches → Require status checks* → `verificar` y `e2e`.
- [ ] Definir dominio propio (hoy: subdominios de onrender.com).
- [ ] Borrar desde el dashboard de Railway los proyectos viejos `magnificent-integrity`,
  `carefree-smile` y `sparkling-forgiveness` (el conector no puede borrar proyectos).
- [ ] Decidir si se transfiere el proyecto de Supabase a una organización propia `amonglies`.
