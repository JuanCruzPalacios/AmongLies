import {
  dealNumbers,
  orderScore,
  scoreRankingRound,
  validateRankingWord,
} from './ranking.rules';

describe('dealNumbers', () => {
  it('reparte números del 1 al 100 sin repetir y separados por al menos 5', () => {
    for (let run = 0; run < 50; run++) {
      const numbers = dealNumbers(8);
      expect(numbers).toHaveLength(8);
      expect(numbers.every((n) => n >= 1 && n <= 100)).toBe(true);
      const sorted = [...numbers].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++)
        expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(5);
    }
  });

  it('con muchos jugadores achica la separación, pero nunca repite', () => {
    const numbers = dealNumbers(40);
    expect(new Set(numbers).size).toBe(40);
  });

  it('no puede repartir más de 100 números', () => {
    expect(() => dealNumbers(101)).toThrow();
  });
});

describe('validateRankingWord', () => {
  it('acepta una palabra o frase corta y recorta espacios', () => {
    expect(validateRankingWord('  un   tiburón ')).toEqual({
      ok: true,
      word: 'un tiburón',
    });
  });

  it('rechaza lo que no es texto, muy corto o muy largo', () => {
    expect(validateRankingWord(42)).toEqual({
      ok: false,
      error: 'word_invalid',
    });
    expect(validateRankingWord('a')).toEqual({
      ok: false,
      error: 'word_invalid',
    });
    expect(validateRankingWord('x'.repeat(41))).toEqual({
      ok: false,
      error: 'word_invalid',
    });
  });

  it('rechaza números y palabras que delatan el número', () => {
    expect(validateRankingWord('un 90')).toEqual({
      ok: false,
      error: 'word_has_number',
    });
    expect(validateRankingWord('casi cien')).toEqual({
      ok: false,
      error: 'word_has_number',
    });
    expect(validateRankingWord('el MÁXIMO')).toEqual({
      ok: false,
      error: 'word_has_number',
    });
    expect(validateRankingWord('one hundred')).toEqual({
      ok: false,
      error: 'word_has_number',
    });
  });

  it('compara palabras completas: "unos" no es la pista "uno"', () => {
    expect(validateRankingWord('unos zapatos')).toEqual({
      ok: true,
      word: 'unos zapatos',
    });
  });

  it('rechaza insultos', () => {
    expect(validateRankingWord('pelotudo')).toEqual({
      ok: false,
      error: 'word_not_allowed',
    });
  });
});

describe('orderScore', () => {
  const real = ['a', 'b', 'c', 'd'];

  it('orden perfecto: 10 puntos', () => {
    expect(orderScore(['a', 'b', 'c', 'd'], real)).toBe(10);
  });

  it('orden invertido: 0 puntos', () => {
    expect(orderScore(['d', 'c', 'b', 'a'], real)).toBe(0);
  });

  it('un solo intercambio de vecinos pierde sólo ese par (5 de 6 pares → 8)', () => {
    expect(orderScore(['a', 'c', 'b', 'd'], real)).toBe(8);
  });

  it('ignora cartas que ya no existen (alguien se fue)', () => {
    expect(orderScore(['a', 'x', 'b'], ['a', 'b'])).toBe(10);
  });

  it('con menos de dos cartas no hay pares: 0', () => {
    expect(orderScore(['a'], ['a'])).toBe(0);
  });
});

describe('scoreRankingRound', () => {
  // Números reales: c1 (de p1) < c2 (de p2) < c3 (de p3) < c4 (de p4)
  const real = ['c1', 'c2', 'c3', 'c4'];
  const authorOf = { c1: 'p1', c2: 'p2', c3: 'p3', c4: 'p4' };
  const players = ['p1', 'p2', 'p3', 'p4'];

  it('suma por ordenar y, a cada autor, por cada otro jugador que ubicó su carta exacta', () => {
    const scores = scoreRankingRound(
      real,
      {
        p1: ['c1', 'c2', 'c3', 'c4'],
        p2: ['c1', 'c3', 'c2', 'c4'],
        p3: ['c1', 'c2', 'c3', 'c4'],
        p4: null,
      },
      authorOf,
      players,
    );
    expect(scores.p1).toEqual({ orderPoints: 10, communicatePoints: 2 }); // p2 y p3 ubicaron c1
    expect(scores.p2).toEqual({ orderPoints: 8, communicatePoints: 2 }); // p1 y p3 ubicaron c2
    expect(scores.p3).toEqual({ orderPoints: 10, communicatePoints: 1 }); // p1 ubicó c3
    expect(scores.p4).toEqual({ orderPoints: 0, communicatePoints: 3 }); // no ordenó; los 3 ubicaron c4
  });

  it('ubicar bien tu propia carta no te suma por comunicar', () => {
    const scores = scoreRankingRound(
      real,
      { p1: ['c1', 'c2', 'c3', 'c4'] },
      authorOf,
      players,
    );
    expect(scores.p1.communicatePoints).toBe(0);
  });
});
