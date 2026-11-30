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

  // El modo aleatorio va primero y destacado, antes que los juegos sueltos.
  const mixCard = page.getByTestId('mix-card');
  check('el modo aleatorio aparece destacado arriba de los demás juegos', await visible(mixCard) && (await mixCard.boundingBox()).y < (await page.getByText('El Impostor', { exact: true }).first().boundingBox()).y);
  check('con el distintivo "Todos los juegos"', await mixCard.getByText('Todos los juegos').isVisible());
  await mixCard.click();
  await visible(page.getByText('Cantidad de juegos'));
  check('muestra el ajuste inteligente para 4 jugadores', await visible(page.getByText('Ajuste inteligente para 4 jugadores')));
  check('con 4 jugadores el Impostor va con 1 impostor y hasta 2 rondas', await visible(page.getByText(/1 impostor · hasta 2 rondas/).first()));

  // Entran 6 más: el ajuste se recalcula solo (10 jugadores → 2 impostores).
  const extra = ['Ana', 'Beto', 'Caro', 'Dani', 'Eze', 'Fede'].map((n) => bot(n, code));
  await waitFor(() => extra.every((b) => b.id));
  check('con 10 jugadores pasa a 2 impostores y hasta 3 rondas', await visible(page.getByText(/2 impostores · hasta 3 rondas/).first(), 8000));
  check('y Dos verdades pasa a 3 presentaciones', await visible(page.getByText(/presentan 3/), 5000));
  await sleep(600);
  await page.screenshot({ path: out('lobby-10.png'), fullPage: true });
  extra.forEach((b) => b.s.emit('room:leave'));
  check('cuando se van vuelve solo a 1 impostor', await visible(page.getByText(/1 impostor · hasta 2 rondas/).first(), 8000));
  extra.forEach((b) => b.s.close());

  // 2 juegos (el mínimo) y sólo El Impostor y Ranking secreto: se apagan los demás.
  await page.getByLabel('Cantidad de juegos').focus();
  await page.keyboard.press('Home');
  for (const name of [/Impostor por tiempo/, /Impostor dibujo/, /Dos verdades/, /Onda/, /En la frente/]) {
    await page.getByRole('switch', { name }).click();
    await sleep(300);
  }

  // Ajuste manual de un juego: 5 minutos de discusión en El Impostor.
  await page.getByRole('button', { name: 'Ajustar El Impostor' }).click();
  const discussion = page.getByLabel('El Impostor: Tiempo de discusión (seg)');
  await discussion.focus();
  await page.keyboard.press('End');
  check('al cambiar un ajuste el juego queda "Personalizado"', await visible(page.getByText('Personalizado (1)')));
  await sleep(500);
  await page.screenshot({ path: out('lobby.png'), fullPage: true });
  // Y se puede volver a automático, ajuste por ajuste.
  // El de la discusión (el de "Cantidad de juegos", que también se cambió, va primero).
  await page.getByRole('button', { name: 'Volver a automático' }).last().click();
  check('"Volver a automático" borra el ajuste manual', await waitFor(() => !('impostor.discussionTimeSeconds' in bots[0].room.gameSettings), 5000));
  await page.getByText('Personalizado (1)').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  await discussion.focus();
  await page.keyboard.press('End');
  await waitFor(() => bots[0].room.gameSettings['impostor.discussionTimeSeconds'] === 300, 5000);
  const settings = bots[0].room.gameSettings;
  check('quedan 2 juegos con Impostor y Ranking en el sorteo', settings.games === 2 && settings.include_impostor && !settings.include_time && !settings.include_drawing && settings.include_ranking && !settings.include_truths && !settings.include_wave && !settings.include_forehead);
  check('el ajuste manual queda guardado en la sala', settings['impostor.discussionTimeSeconds'] === 300);
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();

  check('aparece el cartel del modo aleatorio con el juego 1', await visible(page.getByText(/Modo aleatorio · Juego 1\/2/), 15000));
  await waitFor(() => bots.every((b) => b.view && b.view.gameId), 15000);
  const first = bots[0].view?.currentGameId;
  log('primer juego:', first);

  // El admin juega lo que toque hasta que termine el modo aleatorio.
  let clue = 0;
  let wroteFor = 0;
  const seenGames = new Set();
  let impostorDiscussion = null;
  let sawIntermission = false;
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const mix = bots[0].view;
    if (mix?.currentGameId) seenGames.add(mix.currentGameId);
    if (mix?.current?.gameId === 'impostor') impostorDiscussion = mix.current.settings.discussionTimeSeconds;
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
  check('El Impostor se jugó con el ajuste manual (300 s de discusión)', impostorDiscussion === 300);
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
