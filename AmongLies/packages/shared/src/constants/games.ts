import type { GameDefinition, GameSettingSchema } from '../types/game';

/** Ajustes de la familia Impostor que van al principio (cantidad de partidas e impostores). */
const COMMON_FIRST: GameSettingSchema[] = [
  {
    key: 'partidas',
    label: { es: 'Partidas', en: 'Games' },
    type: 'number',
    default: 3,
    min: 1,
    max: 10,
  },
  {
    key: 'maxRoundsPerPartida',
    label: { es: 'Tope de rondas por partida', en: 'Round limit per game' },
    type: 'number',
    default: 0,
    min: 0,
    max: 20,
    zeroLabel: { es: 'Sin límite', en: 'No limit' },
  },
  {
    key: 'impostorCount',
    label: { es: 'Cantidad de impostores', en: 'Number of impostors' },
    type: 'number',
    default: 1,
    min: 1,
    max: 5,
  },
];

/** Ajustes comunes de discusión y votación (van después de los propios del juego). */
const COMMON_LAST: GameSettingSchema[] = [
  {
    key: 'discussionTimeSeconds',
    label: { es: 'Tiempo de discusión (seg)', en: 'Discussion time (sec)' },
    type: 'number',
    default: 120,
    min: 0,
    max: 300,
  },
  {
    key: 'votingTimeSeconds',
    label: { es: 'Tiempo de votación (seg)', en: 'Voting time (sec)' },
    type: 'number',
    default: 30,
    min: 10,
    max: 120,
  },
  {
    key: 'secretVote',
    label: { es: 'Voto secreto', en: 'Secret vote' },
    type: 'boolean',
    default: false,
  },
  {
    key: 'allowSkipVote',
    label: { es: 'Permitir votar "saltear"', en: 'Allow "skip" vote' },
    type: 'boolean',
    default: true,
  },
  {
    key: 'tieBreak',
    label: { es: 'Si hay empate', en: 'On a tie' },
    type: 'select',
    default: 'none',
    options: [
      { value: 'none', label: { es: 'Nadie sale', en: 'Nobody is out' } },
      { value: 'revote', label: { es: 'Re-votar', en: 'Vote again' } },
      { value: 'random', label: { es: 'Al azar', en: 'Random' } },
    ],
  },
];

function deductionSchema(own: GameSettingSchema[]): GameSettingSchema[] {
  return [...COMMON_FIRST, ...own, ...COMMON_LAST];
}

export const GAME_IMPOSTOR: GameDefinition = {
  id: 'impostor',
  kind: 'deduction',
  emoji: '🎭',
  name: {
    es: 'El Impostor',
    en: 'The Impostor',
  },
  description: {
    es: 'Descubrí quién no conoce la palabra secreta. El impostor tiene que pasar desapercibido.',
    en: 'Find out who doesn\'t know the secret word. The impostor must blend in.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: true,
  settingsSchema: deductionSchema([
    {
      key: 'turnTimeSeconds',
      label: { es: 'Tiempo por turno (seg)', en: 'Time per turn (sec)' },
      type: 'number',
      default: 30,
      min: 10,
      max: 120,
    },
    {
      key: 'wordRevealTimeSeconds',
      label: { es: 'Tiempo para ver la palabra (seg)', en: 'Word reveal time (sec)' },
      type: 'number',
      default: 10,
      min: 5,
      max: 30,
    },
    {
      key: 'impostorCategoryHint',
      label: { es: 'El impostor ve la categoría', en: 'Impostor sees the category' },
      type: 'boolean',
      default: false,
    },
    {
      key: 'communicationMode',
      label: { es: 'Modo de comunicación', en: 'Communication mode' },
      type: 'select',
      default: 'chat',
      options: [
        { value: 'chat', label: { es: 'Chat (texto)', en: 'Chat (text)' } },
        { value: 'voice', label: { es: 'Verbal (voz)', en: 'Verbal (voice)' } },
      ],
    },
  ]),
};

export const GAME_TIME: GameDefinition = {
  id: 'time',
  kind: 'deduction',
  emoji: '⏱️',
  name: {
    es: 'Impostor por tiempo',
    en: 'Time Impostor',
  },
  description: {
    es: 'Cada uno para un reloj oculto en el tiempo secreto. El impostor no lo sabe: tiene que deducirlo de los demás.',
    en: 'Everyone stops a hidden clock at the secret time. The impostor doesn\'t know it and must guess from the others.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: false,
  settingsSchema: deductionSchema([
    {
      key: 'targetMinSeconds',
      label: { es: 'Tiempo objetivo mínimo (seg)', en: 'Minimum target time (sec)' },
      type: 'number',
      default: 5,
      min: 2,
      max: 30,
    },
    {
      key: 'targetMaxSeconds',
      label: { es: 'Tiempo objetivo máximo (seg)', en: 'Maximum target time (sec)' },
      type: 'number',
      default: 20,
      min: 3,
      max: 60,
    },
    {
      key: 'maxTurnSeconds',
      label: { es: 'Tiempo máximo por turno (seg)', en: 'Max time per turn (sec)' },
      type: 'number',
      default: 30,
      min: 10,
      max: 120,
    },
    {
      key: 'roleRevealTimeSeconds',
      label: { es: 'Tiempo para ver tu rol (seg)', en: 'Role reveal time (sec)' },
      type: 'number',
      default: 8,
      min: 3,
      max: 30,
    },
  ]),
};

export const GAME_DRAWING: GameDefinition = {
  id: 'drawing',
  kind: 'deduction',
  emoji: '🎨',
  name: {
    es: 'Impostor dibujo',
    en: 'Drawing Impostor',
  },
  description: {
    es: 'Entre todos dibujan la palabra secreta, de a poquito. El impostor no la sabe: tiene que dibujar sin delatarse.',
    en: 'Everyone draws the secret word, a little at a time. The impostor doesn\'t know it and must draw without giving themselves away.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: true,
  drawableWordsOnly: true,
  settingsSchema: deductionSchema([
    {
      key: 'wordRevealTimeSeconds',
      label: { es: 'Tiempo para ver la palabra (seg)', en: 'Word reveal time (sec)' },
      type: 'number',
      default: 8,
      min: 3,
      max: 30,
    },
    {
      key: 'impostorCategoryHint',
      label: { es: 'El impostor ve la categoría', en: 'Impostor sees the category' },
      type: 'boolean',
      default: false,
    },
    {
      key: 'turnsPerRound',
      label: { es: 'Veces que dibuja cada uno por ronda', en: 'Turns per player each round' },
      type: 'number',
      default: 1,
      min: 1,
      max: 3,
    },
    {
      key: 'inkPerTurn',
      label: { es: 'Tinta por turno (% del ancho del lienzo)', en: 'Ink per turn (% of canvas width)' },
      type: 'number',
      default: 100,
      min: 20,
      max: 1000,
    },
    {
      key: 'minInkPercent',
      label: { es: 'Tinta mínima para terminar el turno (%)', en: 'Minimum ink to end the turn (%)' },
      type: 'number',
      default: 20,
      min: 0,
      max: 100,
    },
    {
      key: 'turnTimeSeconds',
      label: { es: 'Tiempo máximo por turno (seg)', en: 'Max time per turn (sec)' },
      type: 'number',
      default: 30,
      min: 10,
      max: 120,
    },
    {
      key: 'colorMode',
      label: { es: 'Colores', en: 'Colors' },
      type: 'select',
      default: 'free',
      options: [
        { value: 'free', label: { es: 'Cada uno elige', en: 'Free choice' } },
        { value: 'per-player', label: { es: 'Uno fijo por jugador', en: 'One per player' } },
      ],
    },
  ]),
};

/** Cantidad de rondas de los juegos de rondas (en el modo aleatorio se juega una). */
const PARTY_ROUNDS: GameSettingSchema = {
  key: 'rounds',
  label: { es: 'Rondas', en: 'Rounds' },
  type: 'number',
  default: 3,
  min: 1,
  max: 10,
};

export const GAME_RANKING: GameDefinition = {
  id: 'ranking',
  kind: 'party',
  emoji: '📊',
  name: {
    es: 'Ranking secreto',
    en: 'Secret Ranking',
  },
  description: {
    es: 'Cada uno tiene un número secreto del 1 al 100 y lo describe con una palabra. Después, ordená las palabras de todos de menor a mayor.',
    en: 'Everyone gets a secret number from 1 to 100 and describes it with a word. Then sort everyone\'s words from lowest to highest.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: false,
  settingsSchema: [
    PARTY_ROUNDS,
    {
      key: 'writeTimeSeconds',
      label: { es: 'Tiempo para escribir (seg)', en: 'Time to write (sec)' },
      type: 'number',
      default: 45,
      min: 20,
      max: 120,
    },
    {
      key: 'orderTimeSeconds',
      label: { es: 'Tiempo para ordenar (seg)', en: 'Time to sort (sec)' },
      type: 'number',
      default: 90,
      min: 30,
      max: 180,
    },
    {
      key: 'showAuthors',
      label: { es: 'Mostrar quién escribió cada palabra', en: 'Show who wrote each word' },
      type: 'boolean',
      default: false,
    },
  ],
};

export const GAME_TRUTHS: GameDefinition = {
  id: 'truths',
  kind: 'party',
  emoji: '🤥',
  name: {
    es: 'Dos verdades y una mentira',
    en: 'Two Truths and a Lie',
  },
  description: {
    es: 'Escribí tres frases sobre vos: dos verdaderas y una falsa. Los demás te interrogan y votan cuál es la mentira.',
    en: 'Write three statements about yourself: two true and one false. The others question you and vote for the lie.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: false,
  mixOverrides: { presentersPerRound: 2 },
  settingsSchema: [
    { ...PARTY_ROUNDS, default: 1, max: 5 },
    {
      key: 'writeTimeSeconds',
      label: { es: 'Tiempo para escribir (seg)', en: 'Time to write (sec)' },
      type: 'number',
      default: 90,
      min: 30,
      max: 180,
    },
    {
      key: 'questionTimeSeconds',
      label: { es: 'Tiempo de interrogatorio (seg)', en: 'Questioning time (sec)' },
      type: 'number',
      default: 45,
      min: 0,
      max: 120,
      zeroLabel: { es: 'Sin interrogatorio', en: 'No questioning' },
    },
    {
      key: 'voteTimeSeconds',
      label: { es: 'Tiempo para votar (seg)', en: 'Time to vote (sec)' },
      type: 'number',
      default: 20,
      min: 10,
      max: 60,
    },
    {
      key: 'presentersPerRound',
      label: { es: 'Presentan por ronda', en: 'Presenters per round' },
      type: 'number',
      default: 0,
      min: 0,
      max: 10,
      zeroLabel: { es: 'Todos', en: 'Everyone' },
    },
  ],
};

export const GAME_WAVE: GameDefinition = {
  id: 'wave',
  kind: 'party',
  emoji: '📡',
  name: {
    es: 'Onda',
    en: 'Wavelength',
  },
  description: {
    es: 'El psíquico ve un punto secreto en una escala y da una pista. Cada uno marca en su dial dónde cree que está.',
    en: 'The psychic sees a secret point on a scale and gives a clue. Everyone marks on their dial where they think it is.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: false,
  mixOverrides: { psychicsPerRound: 2 },
  settingsSchema: [
    { ...PARTY_ROUNDS, default: 1, max: 5 },
    {
      key: 'clueTimeSeconds',
      label: { es: 'Tiempo para dar la pista (seg)', en: 'Time to give the clue (sec)' },
      type: 'number',
      default: 40,
      min: 15,
      max: 120,
    },
    {
      key: 'guessTimeSeconds',
      label: { es: 'Tiempo para marcar el dial (seg)', en: 'Time to set the dial (sec)' },
      type: 'number',
      default: 30,
      min: 10,
      max: 90,
    },
    {
      key: 'psychicsPerRound',
      label: { es: 'Psíquicos por ronda', en: 'Psychics per round' },
      type: 'number',
      default: 0,
      min: 0,
      max: 10,
      zeroLabel: { es: 'Todos', en: 'Everyone' },
    },
  ],
};

export const GAME_FOREHEAD: GameDefinition = {
  id: 'forehead',
  kind: 'party',
  emoji: '🤔',
  name: {
    es: 'En la frente',
    en: 'On your forehead',
  },
  description: {
    es: 'Todos ven tu carta menos vos. Hacé preguntas de sí o no y adiviná qué sos. En el modo edad, adiviná tu edad.',
    en: 'Everyone sees your card except you. Ask yes/no questions and guess what you are. In age mode, guess your age.',
  },
  minPlayers: 3,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: false,
  mixOverrides: { guessersPerRound: 2, questions: 5 },
  settingsSchema: [
    { ...PARTY_ROUNDS, default: 1, max: 5 },
    {
      key: 'mode',
      label: { es: 'Qué se adivina', en: 'What you guess' },
      type: 'select',
      default: 'word',
      options: [
        { value: 'word', label: { es: 'Una palabra', en: 'A word' } },
        { value: 'age', label: { es: 'Una edad', en: 'An age' } },
      ],
    },
    {
      key: 'questions',
      label: { es: 'Preguntas por turno', en: 'Questions per turn' },
      type: 'number',
      default: 8,
      min: 3,
      max: 20,
    },
    {
      key: 'askTimeSeconds',
      label: { es: 'Tiempo para preguntar (seg)', en: 'Time to ask (sec)' },
      type: 'number',
      default: 40,
      min: 15,
      max: 120,
    },
    {
      key: 'guessersPerRound',
      label: { es: 'Jugadores con carta por ronda', en: 'Players with a card per round' },
      type: 'number',
      default: 0,
      min: 0,
      max: 10,
      zeroLabel: { es: 'Todos', en: 'Everyone' },
    },
  ],
};

/** Los juegos que pueden salir en el modo aleatorio. */
export const MIX_GAMES: GameDefinition[] = [GAME_IMPOSTOR, GAME_TIME, GAME_DRAWING, GAME_RANKING, GAME_TRUTHS, GAME_WAVE, GAME_FOREHEAD];

/** Clave del ajuste del modo aleatorio que incluye (o no) un juego en el sorteo. */
export const mixIncludeKey = (gameId: string) => `include_${gameId}`;

export const GAME_MIX: GameDefinition = {
  id: 'mix',
  kind: 'mix',
  emoji: '🎲',
  name: {
    es: 'Modo aleatorio',
    en: 'Random mode',
  },
  description: {
    es: 'Un juego distinto en cada ronda, sorteado entre los que elijas. Los puntos se suman en un marcador general.',
    en: 'A different game every round, drawn from the ones you choose. Points add up on one scoreboard.',
  },
  minPlayers: 4,
  maxPlayers: null,
  supportedModes: ['chat', 'voice'],
  availableLocales: ['es', 'en'],
  usesWordLists: false,
  settingsSchema: [
    {
      key: 'games',
      label: { es: 'Cantidad de juegos', en: 'Number of games' },
      type: 'number',
      default: 5,
      min: 2,
      max: 15,
    },
    ...MIX_GAMES.map(
      (game): GameSettingSchema => ({
        key: mixIncludeKey(game.id),
        label: { es: `${game.emoji} ${game.name.es}`, en: `${game.emoji} ${game.name.en}` },
        type: 'boolean',
        default: true,
      }),
    ),
  ],
};

export const ALL_GAMES: GameDefinition[] = [...MIX_GAMES, GAME_MIX];

export function getGameDefinition(id: string): GameDefinition | undefined {
  return ALL_GAMES.find((game) => game.id === id);
}
