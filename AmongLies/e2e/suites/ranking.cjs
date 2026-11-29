// Ranking secreto de punta a punta: el admin en el navegador + 3 bots.
const { suite, launch, newPage, bot, waitFor, visible, createRoom, sleep } = require('../common.cjs');

const { log, check, out, done } = suite('ranking');

(async () => {
  const browser = await launch();
  const page = await newPage(browser);
  let pageErrors = 0;
  page.on('pageerror', () => pageErrors++);

  const code = await createRoom(page, 'Admin');
  log('sala', code);

  const words = { Sofi: 'una mariposa', Lucas: 'el dentista', Vale: 'un examen' };
  const bots = ['Sofi', 'Lucas', 'Vale'].map((name) =>
    bot(name, code, {
      onState: (v, b) => {
        if (v.gameId !== 'ranking') return;
        if (v.phase === 'writing' && !v.myWord && !b.sentWord) {
          b.sentWord = true;
          b.s.emit('game:action', { type: 'submit-word', payload: words[name] });
        }
        if (v.phase === 'ordering' && !v.myOrder && v.cards.length > 0 && !b.sentOrder) {
          b.sentOrder = true;
          b.s.emit('game:action', { type: 'submit-order', payload: v.cards.map((c) => c.id) });
        }
        if (v.phase === 'round-end' && !v.continueVotes.includes(b.id)) b.s.emit('game:action', { type: 'continue' });
      },
    }),
  );
  await waitFor(() => bots.every((b) => b.id));

  await page.getByText('Ranking secreto', { exact: true }).click();
  // Una sola ronda: el primer control es "Rondas" (mínimo 1).
  await page.locator('input[type=range]').first().focus();
  await page.keyboard.press('Home');
  await sleep(500);
  await page.getByRole('button', { name: /Iniciar Juego/i }).click();

  check('aparece el tema con su escala', await visible(page.getByText('Tema', { exact: true }), 15000) && await visible(page.getByText(/^1$/).first()));
  check('el admin ve su número secreto', /^\d{1,3}$/.test((await page.getByLabel('Tu número secreto').textContent()) ?? ''));
  await sleep(800);
  await page.screenshot({ path: out('escribir.png'), fullPage: true });

  await page.getByLabel(/Escribí algo del tema/).fill('casi cien');
  await page.getByRole('button', { name: 'Enviar palabra' }).click();
  check('rechaza una palabra que delata el número', await visible(page.getByText(/No vale escribir números/)));

  await page.getByLabel(/Escribí algo del tema/).fill('un tiburón');
  await page.getByRole('button', { name: 'Enviar palabra' }).click();

  check('pasa a ordenar con las 4 palabras', await visible(page.getByText(/Ordená las palabras de menor a mayor/), 15000));
  const cards = page.locator('li[style], li').filter({ hasText: /mariposa|dentista|examen|tiburón/ });
  check('se ven las 4 palabras para ordenar', (await cards.count()) === 4);
  const ordering = bots[0].view;
  check('las palabras llegan sin número ni autor', ordering.cards.every((c) => !('number' in c) && c.authorId === null));
  check('la propia palabra está marcada', await visible(page.getByText('(la tuya)')));
  await page.getByRole('button', { name: /^Bajar / }).first().click();
  await sleep(800);
  await page.screenshot({ path: out('ordenar.png'), fullPage: true });
  await page.getByRole('button', { name: 'Confirmar orden' }).click();

  check('al ordenar todos, se revela el orden real', await visible(page.getByText('Orden real, de menor a mayor'), 15000));
  const view = bots[0].view;
  check('el resultado trae las 4 cartas ordenadas por número', view.lastResult?.cards.length === 4 && view.lastResult.cards.every((c, i, a) => i === 0 || a[i - 1].number < c.number));
  check('cada jugador tiene su puntaje (ordenar + comunicar)', Object.values(view.lastResult?.players ?? {}).length === 4 && Object.values(view.roundPoints).every((p) => p >= 0));
  check('se muestran los puntos de la ronda', await visible(page.getByText(/Sumaste \d+ por ordenar/)));
  await sleep(800);
  await page.screenshot({ path: out('resultado.png'), fullPage: true });

  await page.getByRole('button', { name: 'Ver resultado final' }).click();
  check('termina el juego con un ganador', await visible(page.getByText(/¡Ganó .+!/), 15000));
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
