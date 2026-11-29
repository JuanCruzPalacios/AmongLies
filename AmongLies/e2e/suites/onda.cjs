// Onda de punta a punta: el admin en el navegador + 3 bots.
const { suite, launch, newPage, bot, waitFor, visible, createRoom, sleep } = require('../common.cjs');

const { log, check, out, done } = suite('onda');

let targetLeaked = false;

function player(name, code) {
  return bot(name, code, {
    onState(v, b) {
      if (v.gameId !== 'wave') return;
      const act = (type, payload) => b.s.emit('game:action', { type, payload });
      const psychic = v.psychicId === b.id;
      if (!psychic && v.phase !== 'reveal' && v.target !== null) targetLeaked = true;
      if (v.phase === 'clue' && psychic) setTimeout(() => act('give-clue', 'sopa'), 200);
      if (v.phase === 'guessing' && !psychic && v.myGuess === null) setTimeout(() => act('set-guess', 40 + Math.floor(Math.random() * 20)), 300);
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

  await page.getByText('Onda', { exact: true }).click();
  await sleep(500);
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();

  check('empieza el primer turno', await visible(page.getByText(/Turno 1 de 4/), 15000));
  await waitFor(() => bots.every((b) => b.view && b.view.gameId), 15000);

  let sawPsychic = false;
  let sawGuess = false;
  let sawReveal = false;
  let rejectedNumber = false;
  const deadline = Date.now() + 4 * 60_000;
  while (Date.now() < deadline) {
    const v = bots[0].view;
    if (v.phase === 'round-end' || v.phase === 'game-end') break;
    const clueBox = page.getByLabel('Pista');
    if (await clueBox.isVisible().catch(() => false)) {
      if (!sawPsychic) {
        sawPsychic = true;
        check('el psíquico ve el punto secreto', await page.getByTestId('wave-target').isVisible());
        await clueBox.fill('un 70');
        await page.getByRole('button', { name: 'Enviar pista' }).click();
        rejectedNumber = await visible(page.getByText(/No vale escribir números/), 5000);
        await sleep(500);
        await page.screenshot({ path: out('psiquico.png'), fullPage: true });
      }
      await clueBox.fill('helado');
      await page.getByRole('button', { name: 'Enviar pista' }).click().catch(() => {});
    }
    const confirm = page.getByRole('button', { name: 'Confirmar' });
    if (await confirm.isVisible().catch(() => false)) {
      if (!sawGuess) {
        sawGuess = true;
        check('quien adivina no ve el punto', (await page.getByTestId('wave-target').count()) === 0);
        await page.getByLabel('Tu dial').fill('65');
        await sleep(500);
        await page.screenshot({ path: out('dial.png'), fullPage: true });
      }
      await confirm.click().catch(() => {});
    }
    if (v.phase === 'reveal' && !sawReveal) {
      sawReveal = true;
      await sleep(800);
      await page.screenshot({ path: out('revelacion.png'), fullPage: true });
    }
    await sleep(300);
  }
  check('al admin le tocó ser psíquico', sawPsychic);
  check('rechaza pistas con números', rejectedNumber);
  check('el admin marcó su dial', sawGuess);
  check('se revela el punto con los diales de todos', sawReveal);
  check('el punto nunca le llegó a quien no era psíquico', !targetLeaked);
  check('termina la ronda con los puntos de cada uno', await visible(page.getByText('Puntaje', { exact: true }), 30000));
  check('cada jugador tiene puntos de la ronda', Object.keys(bots[0].view.roundPoints).length === 4);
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
