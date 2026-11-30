import {
  GAME_IMPOSTOR,
  GAME_MIX,
  GAME_RANKING,
  GAME_WAVE,
  settingsToRemember,
  smartGameSettings,
} from '@amonglies/shared';
import { LobbySettings } from './lobby-settings.js';

describe('ajuste inteligente de los juegos sueltos', () => {
  it('con 4 jugadores quedan los valores de siempre', () => {
    expect(smartGameSettings(GAME_IMPOSTOR, 4)).toMatchObject({
      impostorCount: 1,
      discussionTimeSeconds: 120,
      votingTimeSeconds: 30,
      partidas: 3,
    });
  });

  it('con 10 jugadores: 2 impostores y más tiempo para discutir y votar', () => {
    expect(smartGameSettings(GAME_IMPOSTOR, 10)).toMatchObject({
      impostorCount: 2,
      discussionTimeSeconds: 160,
      votingTimeSeconds: 36,
    });
  });

  it('en Ranking, más palabras para ordenar = más tiempo', () => {
    expect(smartGameSettings(GAME_RANKING, 4).orderTimeSeconds).toBe(90);
    expect(smartGameSettings(GAME_RANKING, 12).orderTimeSeconds).toBe(136);
  });
});

describe('LobbySettings', () => {
  it('sin cambios ni recuerdos usa el ajuste inteligente y se adapta a los jugadores', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    expect(lobby.resolve(4, 'es').values.impostorCount).toBe(1);
    const { values, meta } = lobby.resolve(10, 'es');
    expect(values.impostorCount).toBe(2);
    expect(meta).toEqual({ players: 10, manual: [], remembered: [] });
    expect((values.selectedWordLists as string[]).length).toBeGreaterThan(0);
  });

  it('usa lo que el admin eligió la última vez con esa misma cantidad de jugadores', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    lobby.setMemories('u:impostor', { 10: { impostorCount: 3 } });
    const ten = lobby.resolve(10, 'es');
    expect(ten.values.impostorCount).toBe(3);
    expect(ten.meta.remembered).toEqual(['impostorCount']);
    // Con otra cantidad no se usa: vuelve el inteligente.
    expect(lobby.resolve(8, 'es').values.impostorCount).toBe(2);
  });

  it('lo cambiado en el lobby gana sobre lo recordado', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    lobby.setMemories('u:impostor', { 10: { impostorCount: 3 } });
    lobby.applyInput({ impostorCount: 1 }, 'es', []);
    const { values, meta } = lobby.resolve(10, 'es');
    expect(values.impostorCount).toBe(1);
    expect(meta.manual).toEqual(['impostorCount']);
    expect(meta.remembered).toEqual([]);
  });

  it('null vuelve al inteligente aunque haya algo recordado', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    lobby.setMemories('u:impostor', { 10: { impostorCount: 3, partidas: 5 } });
    lobby.applyInput({ impostorCount: null }, 'es', []);
    const { values, meta } = lobby.resolve(10, 'es');
    expect(values.impostorCount).toBe(2);
    expect(values.partidas).toBe(5);
    expect(meta.manual).toEqual([]);
    expect(meta.remembered).toEqual(['partidas']);
  });

  it('lo guardado se vuelve a validar (valores fuera de rango, claves que ya no existen)', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    lobby.setMemories('u:impostor', {
      6: { impostorCount: 99, velocidad: 3, tieBreak: 'tirar una moneda' },
    });
    const { values } = lobby.resolve(6, 'es');
    expect(values.impostorCount).toBe(5);
    expect(values).not.toHaveProperty('velocidad');
    expect(values.tieBreak).toBe('none');
  });

  it('elegir otro juego borra los cambios y los recuerdos del anterior', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    lobby.setMemories('u:impostor', { 4: { partidas: 7 } });
    lobby.applyInput({ discussionTimeSeconds: 30 }, 'es', []);
    lobby.select(GAME_WAVE);
    expect(lobby.needsMemory('u:wave')).toBe(true);
    const { values, meta } = lobby.resolve(4, 'es');
    expect(values).not.toHaveProperty('discussionTimeSeconds');
    expect(meta.manual).toEqual([]);
  });

  it('al cambiar el idioma las listas de palabras vuelven a las del idioma nuevo', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    const es = lobby.resolve(4, 'es').values.selectedWordLists as string[];
    lobby.applyInput({ selectedWordLists: [es[0]] }, 'es', []);
    expect(lobby.resolve(4, 'es').values.selectedWordLists).toEqual([es[0]]);
    lobby.resetWordLists();
    const en = lobby.resolve(4, 'en').values.selectedWordLists as string[];
    expect(en.length).toBeGreaterThan(1);
    expect(en).not.toContain(es[0]);
  });

  it('remember actualiza lo recordado de esa cantidad (vacío = se olvida)', () => {
    const lobby = new LobbySettings(GAME_IMPOSTOR);
    lobby.remember(10, { impostorCount: 3 });
    expect(lobby.resolve(10, 'es').values.impostorCount).toBe(3);
    lobby.remember(10, {});
    expect(lobby.resolve(10, 'es').values.impostorCount).toBe(2);
  });

  it('modo aleatorio: los ajustes por juego recordados vuelven, y null los saca', () => {
    const lobby = new LobbySettings(GAME_MIX);
    lobby.setMemories('u:mix', {
      10: { 'impostor.impostorCount': 3, games: 7 },
    });
    const { values, meta } = lobby.resolve(10, 'es');
    expect(values['impostor.impostorCount']).toBe(3);
    expect(values.games).toBe(7);
    expect(meta.remembered.sort()).toEqual(['games', 'impostor.impostorCount']);
    lobby.applyInput({ 'impostor.impostorCount': null }, 'es', []);
    expect(lobby.resolve(10, 'es').values).not.toHaveProperty(
      'impostor.impostorCount',
    );
  });
});

describe('qué se recuerda', () => {
  it('sólo lo que difiere del ajuste inteligente, sin las listas de palabras', () => {
    const values = {
      ...smartGameSettings(GAME_IMPOSTOR, 10),
      impostorCount: 3,
      selectedWordLists: ['es-animales'],
    };
    expect(settingsToRemember(GAME_IMPOSTOR, 10, values)).toEqual({
      impostorCount: 3,
    });
  });

  it('jugar con el ajuste inteligente no deja nada para recordar', () => {
    expect(
      settingsToRemember(GAME_WAVE, 6, smartGameSettings(GAME_WAVE, 6)),
    ).toEqual({});
  });

  it('en el modo aleatorio guarda los ajustes por juego', () => {
    const values = { games: 5, 'wave.guessTimeSeconds': 60 };
    expect(settingsToRemember(GAME_MIX, 8, values)).toEqual({
      'wave.guessTimeSeconds': 60,
    });
  });
});
