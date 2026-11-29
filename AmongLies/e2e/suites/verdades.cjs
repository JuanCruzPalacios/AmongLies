// Dos verdades y una mentira de punta a punta: el admin en el navegador + 3 bots.
const { suite, launch, newPage, bot, waitFor, visible, createRoom, sleep } = require('../common.cjs');

const { log, check, out, done } = suite('verdades');

function player(name, code) {
  return bot(name, code, {
    onState(v, b) {
      if (v.gameId !== 'truths') return;
      const act = (type, payload) => b.s.emit('game:action', { type, payload });
      if (v.phase === 'writing' && !v.myStatements && !b.wrote) {
        b.wrote = true;
        act('submit-statements', { statements: [`${name} tiene un perro`, `${name} vivió en Japón`, `${name} toca la guitarra`], lieIndex: 1 });
      }
      if (v.phase === 'questioning' && v.presenterId === b.id) setTimeout(() => act('end-questions'), 300);
      if (v.phase === 'voting' && v.presenterId !== b.id && v.myVote === null) setTimeout(() => act('vote', 0), 200);
      if (v.phase === 'round-end' && !v.continueVotes.includes(b.id)) act('continue');
    },
  });
}

(async () => {
  const browser = await launch();
  const page = await newPage(browser);
  let pageErrors = 0;
  page.on('pageerror', () => pageErrors++);

  const code = await createRoom(page, 'Admin');
  log('sala', code);
  const bots = ['Sofi', 'Lucas', 'Vale'].map((n) => player(n, code));
  await waitFor(() => bots.every((b) => b.id));

  await page.getByText('Dos verdades y una mentira', { exact: true }).click();
  await sleep(500);
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();

  check('aparece el formulario de las tres frases', await visible(page.getByText('Escribí tres frases sobre vos'), 15000));
  check('no deja enviar sin marcar la mentira', await page.getByRole('button', { name: 'Enviar frases' }).isDisabled());
  await page.getByLabel('Frase 1').fill('Tengo dos gatos');
  await page.getByLabel('Frase 2').fill('Corrí una maratón');
  await page.getByLabel('Frase 3').fill('Nací en Córdoba');
  await page.getByRole('radio').nth(1).click();
  await sleep(500);
  await page.screenshot({ path: out('escribir.png'), fullPage: true });
  await page.getByRole('button', { name: 'Enviar frases' }).click();

  check('empiezan las presentaciones', await visible(page.getByText(/Presentación 1 de 4/), 15000));
  check('las frases del que presenta llegan sin la mentira marcada', bots[0].view.reveal === null && bots[0].view.statements.length === 3);

  // El admin juega hasta que termina la ronda: si presenta, pasa a votar; si no, vota.
  let sawReveal = false;
  const deadline = Date.now() + 3 * 60_000;
  while (Date.now() < deadline) {
    const v = bots[0].view;
    if (v.phase === 'round-end' || v.phase === 'game-end') break;
    if (v.phase === 'reveal' && !sawReveal) {
      sawReveal = true;
      await sleep(600);
      await page.screenshot({ path: out('revelacion.png'), fullPage: true });
    }
    const toVote = page.getByRole('button', { name: 'Listo, a votar' });
    if (await toVote.isVisible().catch(() => false)) await toVote.click().catch(() => {});
    const option = page.locator('ol button:not([disabled])').first();
    if (await option.isVisible().catch(() => false)) await option.click().catch(() => {});
    await sleep(300);
  }
  check('se revela la mentira con quién votó qué', sawReveal);
  check('presentaron los 4', bots[0].view.totalPresentations === 4);
  check('termina la ronda con los puntos de cada uno', await visible(page.getByText('Puntaje', { exact: true }), 30000));
  const points = bots[0].view.roundPoints;
  check('cada jugador tiene puntos de la ronda', Object.keys(points).length === 4);
  await page.getByRole('button', { name: 'Ver resultado final' }).click();
  check('termina el juego con un ganador', await visible(page.getByText(/¡Ganó .+!/), 15000));
  check('ningún bot recibió errores', bots.every((b) => b.errors.length === 0));
  check('sin errores en la página', pageErrors === 0);

  bots.forEach((b) => b.s.close());
  await browser.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
