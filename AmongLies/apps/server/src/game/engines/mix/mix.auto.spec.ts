import {
  GAME_DRAWING,
  GAME_FOREHEAD,
  GAME_IMPOSTOR,
  GAME_RANKING,
  GAME_TRUTHS,
  MIX_GAMES,
  autoMixSettings,
  maxImpostorsFor,
  mixManualSettings,
  recommendedImpostors,
  resolveMixGameSettings,
} from '@amonglies/shared';

describe('impostores recomendados', () => {
  it('uno hasta 6 jugadores, dos de 7 a 10, tres de 11 a 14 y cuatro desde 15', () => {
    const table = [3, 4, 5, 6, 7, 10, 11, 14, 15, 30].map((n) => [
      n,
      recommendedImpostors(n),
    ]);
    expect(table).toEqual([
      [3, 1],
      [4, 1],
      [5, 1],
      [6, 1],
      [7, 2],
      [10, 2],
      [11, 3],
      [14, 3],
      [15, 4],
      [30, 4],
    ]);
  });

  it('siempre hay más inocentes que impostores', () => {
    for (let n = 3; n <= 40; n++)
      expect(recommendedImpostors(n)).toBeLessThanOrEqual(
        Math.max(1, maxImpostorsFor(n)),
      );
  });
});

describe('ajuste automático del modo aleatorio', () => {
  it('los de impostor se juegan como una partida con una ronda por impostor más una', () => {
    expect(autoMixSettings(GAME_IMPOSTOR, 4)).toMatchObject({
      partidas: 1,
      impostorCount: 1,
      maxRoundsPerPartida: 2,
    });
    expect(autoMixSettings(GAME_IMPOSTOR, 10)).toMatchObject({
      partidas: 1,
      impostorCount: 2,
      maxRoundsPerPartida: 3,
    });
  });

  it('con más jugadores hay más tiempo para discutir y votar', () => {
    const small = autoMixSettings(GAME_IMPOSTOR, 4);
    const big = autoMixSettings(GAME_IMPOSTOR, 12);
    expect(big.discussionTimeSeconds as number).toBeGreaterThan(
      small.discussionTimeSeconds as number,
    );
    expect(big.votingTimeSeconds as number).toBeGreaterThan(
      small.votingTimeSeconds as number,
    );
  });

  it('en el Dibujo con pocos jugadores cada uno dibuja dos veces', () => {
    expect(autoMixSettings(GAME_DRAWING, 4).turnsPerRound).toBe(2);
    expect(autoMixSettings(GAME_DRAWING, 8).turnsPerRound).toBe(1);
  });

  it('más palabras para ordenar, más tiempo (con tope)', () => {
    expect(autoMixSettings(GAME_RANKING, 4).orderTimeSeconds).toBe(72);
    expect(autoMixSettings(GAME_RANKING, 20).orderTimeSeconds).toBe(180);
  });

  it('en los grupos grandes juegan tres turnos en vez de dos', () => {
    expect(autoMixSettings(GAME_TRUTHS, 5).presentersPerRound).toBe(2);
    expect(autoMixSettings(GAME_TRUTHS, 9).presentersPerRound).toBe(3);
    expect(autoMixSettings(GAME_FOREHEAD, 9).guessersPerRound).toBe(3);
  });

  it('todos los juegos dan una sola ronda y valores dentro del rango de su schema', () => {
    for (const game of MIX_GAMES)
      for (const n of [3, 4, 7, 12, 40]) {
        const settings = autoMixSettings(game, n);
        expect(settings.partidas ?? settings.rounds).toBe(1);
        for (const schema of game.settingsSchema) {
          const v = settings[schema.key];
          if (schema.type !== 'number') continue;
          expect(v).toBeGreaterThanOrEqual(schema.min ?? -Infinity);
          expect(v).toBeLessThanOrEqual(schema.max ?? Infinity);
        }
      }
  });

  it('los ajustes manuales se leen sólo del juego pedido y los fijos no se pisan', () => {
    const mix = {
      'impostor.impostorCount': 3,
      'time.impostorCount': 2,
      'impostor.partidas': 4,
      games: 5,
    };
    expect(mixManualSettings('impostor', mix)).toEqual({ impostorCount: 3 });
    expect(resolveMixGameSettings(GAME_IMPOSTOR, mix, 10)).toMatchObject({
      impostorCount: 3,
      partidas: 1,
    });
  });

  it('un ajuste manual de impostores se recorta si después se van jugadores', () => {
    expect(
      resolveMixGameSettings(GAME_IMPOSTOR, { 'impostor.impostorCount': 4 }, 6)
        .impostorCount,
    ).toBe(2);
  });
});
