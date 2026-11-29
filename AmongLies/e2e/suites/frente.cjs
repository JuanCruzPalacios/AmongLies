// En la frente de punta a punta (modo palabra y modo edad): el admin en el navegador + 3 bots.
const { suite, launch, newPage, bot, waitFor, visible, createRoom, sleep } = require('../common.cjs');

const { log, check, out, done } = suite('frente');

let cardLeaked = false;

function player(name, code) {
  return bot(name, code, {
    onState(v, b) {
      if (v.gameId !== 'forehead') return;
      const act = (type, payload) => b.s.emit('game:action', { type, payload });
      const mine = v.guesserId === b.id;
      if (mine && v.phase !== 'reveal' && v.card !== null) cardLeaked = true;
      if (v.phase === 'answering' && !mine && v.myAnswer === null) setTimeout(() => act('answer', 'yes'), 200);
      if (v.phase === 'asking' && mine) {
        const key = `${v.round}-${v.turnNumber}-${v.history.length}-${v.wrongGuesses.length}`;
        if (b.last === key) return;
        b.last = key;
        // Hace una pregunta y después arriesga cualquier cosa.
        if (v.history.length === 0) setTimeout(() => act('ask', '¿Se puede comer?'), 300);
        else setTimeout(() => act('guess', v.settings.mode === 'age' ? 50 : 'zzzzzz'), 300);
      }
      if (v.phase === 'round-end' && !v.continueVotes.includes(b.id)) act('continue');
    },
  });
}

async function play(browser, mode) {
  const page = await newPage(browser);
  let pageErrors = 0;
  page.on('pageerror', () => pageErrors++);
  const code = await createRoom(page, 'Admin');
  log(mode, 'sala', code);
  const bots = ['Sofi', 'Lucas', 'Vale'].map((n) => player(n, code));
  await waitFor(() => bots.every((b) => b.id));

  await page.getByText('En la frente', { exact: true }).click();
  await sleep(500);
  if (mode === 'age') {
    await page.getByRole('button', { name: 'Una edad', exact: true }).click();
    await sleep(500);
  }
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();
  check(`[${mode}] empieza el primer turno`, await visible(page.getByText(/Turno 1 de 4/), 15000));
  await waitFor(() => bots.every((b) => b.view && b.view.gameId), 15000);

  let asGuesser = false;
  let answered = false;
  let sawReveal = false;
  let guessedRight = false;
  const deadline = Date.now() + 4 * 60_000;
  while (Date.now() < deadline) {
    const v = bots[0].view;
    if (v.phase === 'round-end' || v.phase === 'game-end') break;
    const ask = page.getByLabel('Pregunta', { exact: true });
    if (v.phase === 'asking' && (await ask.isVisible().catch(() => false))) {
      const watcher = bots.find((b) => b.view.guesserId !== b.id);
      const card = watcher.view.card;
      if (!asGuesser) {
        asGuesser = true;
        check(`[${mode}] el que tiene la carta no la ve`, (await page.getByTestId('forehead-card').innerText()).includes('❓'));
        await ask.fill(mode === 'age' ? '¿Puedo votar?' : '¿Soy un animal?');
        await page.getByRole('button', { name: 'Preguntar' }).click();
        await waitFor(() => bots[0].view.history.length === 1 || bots[0].view.phase !== 'answering', 20000);
        check(`[${mode}] queda la respuesta de la mayoría`, await visible(page.getByText('Sí', { exact: true }).first(), 10000));
        await sleep(600);
        await page.screenshot({ path: out(`${mode}-preguntas.png`), fullPage: true });
        // Arriesga bien: en minúsculas y sin tildes en el modo palabra; la edad exacta en el modo edad.
        const answer = mode === 'age' ? card : card.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
        await page.getByLabel('Tu respuesta', { exact: true }).fill(answer);
        await page.getByRole('button', { name: 'Arriesgar' }).click();
        guessedRight = await visible(page.getByText('¡Adivinó!'), 10000);
        await sleep(800);
        await page.screenshot({ path: out(`${mode}-acerto.png`), fullPage: true });
      }
    }
    const yes = page.getByRole('button', { name: 'Sí', exact: true });
    if (v.phase === 'answering' && (await yes.isEnabled().catch(() => false))) {
      if (!answered) {
        answered = true;
        check(`[${mode}] los demás ven la carta`, !(await page.getByTestId('forehead-card').innerText()).includes('❓'));
        await sleep(400);
        await page.screenshot({ path: out(`${mode}-responder.png`), fullPage: true });
      }
      await yes.click().catch(() => {});
    }
    if (v.phase === 'reveal') sawReveal = true;
    await sleep(300);
  }
  check(`[${mode}] al admin le tocó la carta`, asGuesser);
  check(`[${mode}] adivinó con la respuesta normalizada`, guessedRight);
  check(`[${mode}] el admin respondió preguntas`, answered);
  check(`[${mode}] se revelan las cartas`, sawReveal);
  check(`[${mode}] termina la ronda con puntos`, await visible(page.getByText('Puntaje', { exact: true }), 30000));
  check(`[${mode}] el admin sumó puntos`, (bots[0].view.roundPoints[bots[0].view.scores && Object.keys(bots[0].view.scores).find((id) => !bots.some((b) => b.id === id))] ?? 0) > 0);
  await page.getByRole('button', { name: 'Ver resultado final' }).click();
  check(`[${mode}] termina el juego con un ganador`, await visible(page.getByText(/¡Ganó .+!/), 15000));
  check(`[${mode}] ningún bot recibió errores`, bots.every((b) => b.errors.length === 0));
  check(`[${mode}] sin errores en la página`, pageErrors === 0);
  bots.forEach((b) => b.s.close());
  await page.close();
}

(async () => {
  const browser = await launch();
  await play(browser, 'word');
  await play(browser, 'age');
  check('la carta nunca le llegó al que la tenía', !cardLeaked);
  await browser.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
