// Ajuste inteligente según la cantidad de jugadores y configuración recordada por cuenta.
// Parte 1 (invitado): los ajustes de El Impostor se adaptan solos al entrar y salir jugadores.
// Parte 2 (cuenta): lo que el admin usó con 4 jugadores se pone solo en una sala nueva con 4,
// no con 5, y si vuelve a jugar con el ajuste inteligente se olvida.
// La parte 2 usa una cuenta temporal (con SUPABASE_SECRET_KEY) o una existente
// (E2E_ACCOUNT_EMAIL y E2E_ACCOUNT_PASSWORD, p. ej. una cuenta demo contra producción).
const { suite, launch, newPage, bot, waitFor, visible, createRoom, sleep, hasAccounts, withAccounts, selectRows, login } = require('../common.cjs');

const { log, check, out, done } = suite('ajustes-inteligentes');

const value = async (page, label) => Number(await page.getByLabel(label, { exact: true }).inputValue());

async function selectImpostor(page) {
  await page.getByText('El Impostor', { exact: true }).first().click();
  await visible(page.getByTestId('smart-settings'));
  await sleep(500);
}

async function setSlider(page, label, key) {
  await page.getByLabel(label, { exact: true }).focus();
  await page.keyboard.press(key);
  await sleep(400);
}

async function guestPart(browser) {
  const page = await newPage(browser);
  const code = await createRoom(page, 'Admin');
  log('invitado, sala', code);
  const bots = ['Sofi', 'Lucas', 'Vale'].map((n) => bot(n, code));
  await waitFor(() => bots.every((b) => b.id));
  await selectImpostor(page);
  check('muestra el ajuste inteligente para 4 jugadores', await visible(page.getByText('Ajuste inteligente para 4 jugadores')));
  check('con 4 jugadores: 1 impostor y 120 s de discusión', (await value(page, 'Cantidad de impostores')) === 1 && (await value(page, 'Tiempo de discusión (seg)')) === 120);
  check('a un invitado le sugiere iniciar sesión para recordar', await page.getByText(/Iniciá sesión para que se recuerde/).isVisible());

  const extra = ['Ana', 'Beto', 'Caro', 'Dani', 'Eze', 'Fede'].map((n) => bot(n, code));
  await waitFor(() => extra.every((b) => b.id));
  await visible(page.getByText('Ajuste inteligente para 10 jugadores'));
  await sleep(500);
  check('con 10 jugadores pasa solo a 2 impostores y 160 s de discusión', (await value(page, 'Cantidad de impostores')) === 2 && (await value(page, 'Tiempo de discusión (seg)')) === 160);

  await setSlider(page, 'Cantidad de impostores', 'ArrowRight');
  check('un ajuste cambiado a mano queda marcado', await visible(page.getByText('cambiado', { exact: true })));
  await page.screenshot({ path: out('10-jugadores.png'), fullPage: true });
  extra.forEach((b) => b.s.emit('room:leave'));
  await visible(page.getByText('Ajuste inteligente para 4 jugadores'), 8000);
  await sleep(500);
  check('al irse vuelve a 120 s de discusión, pero lo cambiado a mano se respeta (3 impostores)', (await value(page, 'Tiempo de discusión (seg)')) === 120 && (await value(page, 'Cantidad de impostores')) === 3);
  await page.getByRole('button', { name: 'Volver a automático' }).click();
  await sleep(600);
  check('"Volver a automático" vuelve a 1 impostor', (await value(page, 'Cantidad de impostores')) === 1);
  check('ningún bot recibió errores', [...bots, ...extra].every((b) => b.errors.length === 0));
  [...bots, ...extra].forEach((b) => b.s.close());
  await page.close();
}

/** Crea una sala con la sesión iniciada, suma bots hasta `players` y elige El Impostor. */
async function roomWith(page, players) {
  const code = await createRoom(page);
  const bots = Array.from({ length: players - 1 }, (_, i) => bot(`Bot${i + 1}`, code));
  await waitFor(() => bots.every((b) => b.id), 15000);
  await selectImpostor(page);
  return { code, bots };
}

async function start(page, bots) {
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();
  return waitFor(() => bots[0].room?.state === 'playing', 15000);
}

async function accountPart(browser, account) {
  const page = await login(browser, account);
  // 1. Primera sala con 4: se cambia a mano y se juega.
  let { bots } = await roomWith(page, 4);
  check('con cuenta avisa que se va a recordar', await page.getByText(/se guarda en tu cuenta/).isVisible());
  await setSlider(page, 'Partidas', 'Home');
  await setSlider(page, 'Tiempo de discusión (seg)', 'Home');
  check('quedan 1 partida y 0 s de discusión', (await value(page, 'Partidas')) === 1 && (await value(page, 'Tiempo de discusión (seg)')) === 0);
  check('arranca el juego', await start(page, bots));
  bots.forEach((b) => b.s.close());
  await sleep(2000); // se guarda en segundo plano

  // 2. Sala nueva con 4: se configura sola como la última vez.
  ({ bots } = await roomWith(page, 4));
  check('en una sala nueva con 4 vuelve solo: 1 partida y 0 s de discusión', (await visible(page.getByText(/Como la última vez que fueron 4/), 10000)) && (await value(page, 'Partidas')) === 1 && (await value(page, 'Tiempo de discusión (seg)')) === 0);
  check('marca esos ajustes como "como la última vez"', (await page.getByText('🕘 como la última vez', { exact: true }).count()) === 2);
  await page.screenshot({ path: out('como-la-ultima-vez.png'), fullPage: true });

  // 3. Con 5 no se usa (es otra cantidad de jugadores); al volver a 4, sí.
  const fifth = bot('Bot5', bots[0].room.code);
  await waitFor(() => fifth.id);
  await visible(page.getByText('Ajuste inteligente para 5 jugadores'), 8000);
  await sleep(500);
  check('con 5 jugadores usa el ajuste inteligente (3 partidas, 120 s)', (await value(page, 'Partidas')) === 3 && (await value(page, 'Tiempo de discusión (seg)')) === 120);
  fifth.s.emit('room:leave');
  await visible(page.getByText(/Como la última vez que fueron 4/), 8000);
  await sleep(500);
  check('al volver a 4 vuelve lo recordado', (await value(page, 'Partidas')) === 1);

  // 4. Todo a automático y se juega así: la próxima vez ya no hay nada recordado.
  await page.getByRole('button', { name: 'Volver todo a automático' }).click();
  await sleep(600);
  check('"Volver todo a automático" deja 3 partidas', (await value(page, 'Partidas')) === 3);
  check('arranca el juego con el ajuste inteligente', await start(page, bots));
  bots.forEach((b) => b.s.close());
  await sleep(2000);
  ({ bots } = await roomWith(page, 4));
  await sleep(1500);
  check('jugar con el ajuste inteligente olvida lo anterior', (await value(page, 'Partidas')) === 3 && (await page.getByText(/Como la última vez/).count()) === 0);
  if (account.id && hasAccounts) {
    const rows = await selectRows('game_setting_memories', `user_id=eq.${account.id}&select=game_id`);
    check('en la base no quedó nada guardado de esa cuenta', rows.length === 0);
  }
  bots.forEach((b) => b.s.close());
  await page.close();
}

(async () => {
  const browser = await launch();
  await guestPart(browser);
  if (process.env.E2E_ACCOUNT_EMAIL && process.env.E2E_ACCOUNT_PASSWORD) {
    await accountPart(browser, { email: process.env.E2E_ACCOUNT_EMAIL, password: process.env.E2E_ACCOUNT_PASSWORD });
  } else if (hasAccounts) {
    await withAccounts([{ username: 'Recuerda' }], ([account]) => accountPart(browser, account));
  } else {
    log('sin cuenta para probar lo recordado (falta SUPABASE_SECRET_KEY o E2E_ACCOUNT_EMAIL): se prueba sólo el ajuste inteligente');
  }
  await browser.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
