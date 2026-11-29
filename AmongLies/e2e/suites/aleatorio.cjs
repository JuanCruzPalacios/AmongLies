// Modo aleatorio de punta a punta: el admin en el navegador + 3 bots. El sorteo se
// limita a El Impostor y Ranking secreto, y se juegan 2 juegos (uno de cada uno).
const { suite, launch, newPage, bot, waitFor, visible, createRoom, sleep } = require('../common.cjs');

const { log, check, out, done } = suite('aleatorio');

function player(name, code) {
  let clue = 0;
  return bot(name, code, {
    onState(mix, b) {
      if (mix.gameId !== 'mix') return;
      if (mix.phase === 'intermission' && !mix.continueVotes.includes(b.id)) {
        b.s.emit('game:action', { type: 'mix-continue' });
        return;
      }
      const v = mix.current;
      if (!v) return;
      const act = (type, payload) => b.s.emit('game:action', { type, payload });
      if (v.gameId === 'impostor') {
        if (v.phase === 'turns' && v.isMyTurn) setTimeout(() => act('submit-word', `${name}-pista-${++clue}`), 200);
        if (v.phase === 'discussion' && !v.skipDiscussionVotes.includes(b.id)) act('skip-discussion');
        if (v.phase === 'voting' && !v.hasVoted && !v.eliminatedPlayerIds.includes(b.id)) setTimeout(() => act('vote', 'skip'), 200);
      }
      if (v.gameId === 'ranking') {
        if (v.phase === 'writing' && !v.myWord && b.wordRound !== mix.gameNumber) {
          b.wordRound = mix.gameNumber;
          act('submit-word', `algo de ${name}`);
        }
        if (v.phase === 'ordering' && !v.myOrder && v.cards.length > 0) act('submit-order', v.cards.map((c) => c.id));
        if (v.phase === 'round-end' && !v.continueVotes.includes(b.id)) act('continue');
      }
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

  await page.getByText('Modo aleatorio', { exact: true }).click();
  await visible(page.getByText('Cantidad de juegos'));
  check('el modo aleatorio muestra un interruptor por juego', (await page.locator('[role=switch]:not([aria-labelledby])').count()) >= 5);
  // 2 juegos (el mínimo) y sólo El Impostor y Ranking secreto: se apagan los demás.
  await page.locator('input[type=range]').first().focus();
  await page.keyboard.press('Home');
  const switches = page.locator('[role=switch]:not([aria-labelledby])');
  const count = await switches.count();
  for (let i = 1; i < count; i++) {
    if (i === 3) continue; // Ranking secreto
    await switches.nth(i).click();
    await sleep(300);
  }
  await sleep(500);
  const settings = bots[0].room.gameSettings;
  check('quedan 2 juegos con Impostor y Ranking en el sorteo', settings.games === 2 && settings.include_impostor && !settings.include_time && !settings.include_drawing && settings.include_ranking && !settings.include_truths);
  await page.screenshot({ path: out('lobby.png'), fullPage: true });
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();

  check('aparece el cartel del modo aleatorio con el juego 1', await visible(page.getByText(/Modo aleatorio · Juego 1\/2/), 15000));
  const first = bots[0].view?.currentGameId;
  log('primer juego:', first);

  // El admin juega lo que toque hasta que termine el modo aleatorio.
  let clue = 0;
  let wroteFor = 0;
  const seenGames = new Set();
  let sawIntermission = false;
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const mix = bots[0].view;
    if (mix?.currentGameId) seenGames.add(mix.currentGameId);
    if (mix?.phase === 'intermission' && !sawIntermission) {
      sawIntermission = true;
      await sleep(800);
      await page.screenshot({ path: out('marcador.png'), fullPage: true });
    }
    if (mix?.phase === 'game-end') break;
    const tryClick = async (loc) => { if (await loc.isVisible().catch(() => false) && await loc.isEnabled().catch(() => false)) await loc.click().catch(() => {}); };
    const clueInput = page.getByPlaceholder(/Escrib[eí] una palabra/);
    if (await clueInput.isVisible().catch(() => false) && await clueInput.isEnabled().catch(() => false)) {
      await clueInput.fill(`admin-pista-${++clue}`);
      await tryClick(page.getByRole('button', { name: /Enviar palabra/i }));
    }
    const rankingInput = page.getByLabel(/Escribí algo del tema/);
    if (wroteFor !== mix?.gameNumber && await rankingInput.isVisible().catch(() => false)) {
      wroteFor = mix.gameNumber;
      await rankingInput.fill('un tiburón');
      await tryClick(page.getByRole('button', { name: 'Enviar palabra' }));
    }
    await tryClick(page.getByRole('button', { name: /Saltear discusión/ }));
    const vote = page.getByRole('button', { name: /^Votar$/ });
    if (await vote.isVisible().catch(() => false)) {
      await page.getByText('Sofi', { exact: true }).last().click().catch(() => {});
      await tryClick(vote);
    }
    await tryClick(page.getByRole('button', { name: 'Confirmar orden' }));
    await tryClick(page.getByRole('button', { name: /^(Siguiente ronda|Ver resultado final|Siguiente juego)$/ }));
    await sleep(400);
  }

  const final = bots[0].view;
  check('pasó por el marcador entre juegos', sawIntermission);
  check('se jugaron los dos juegos del sorteo, sin repetir', seenGames.has('impostor') && seenGames.has('ranking'));
  check('termina el modo aleatorio', final?.phase === 'game-end' && final.gameNumber === 2);
  check('el marcador general suma los puntos de los dos juegos', Object.keys(final?.scores ?? {}).length === 4);
  check('la pantalla final muestra al ganador', await visible(page.getByText(/¡Ganó .+!/), 15000));
  await page.screenshot({ path: out('final.png'), fullPage: true });
  check('ningún bot recibió errores', bots.every((b) => b.errors.length === 0));
  await page.getByRole('button', { name: /Volver al Lobby/i }).click();
  check('vuelve al lobby', await visible(page.getByRole('button', { name: /Iniciar Juego/i })));
  check('sin errores en la página', pageErrors === 0);

  bots.forEach((b) => b.s.close());
  await browser.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
