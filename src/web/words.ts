import type { Chrome } from './model.js';

/** The words of one card; {a}, {b}, {n}, {why}, {text}, {emoji} and {month} come from the data. */
export interface CardWords { kicker: string; line: string }

export interface Words {
  chrome: Chrome;
  cards: Readonly<Record<string, CardWords>>;
  page: Readonly<Record<string, string>>;
}

export const ES: Words = {
  chrome: {
    locale: 'es-MX',
    footer: 'Recap 2026 · léelo antes de publicarlo',
    hiddenTitle: 'Esta tarjeta habla de ustedes',
    hiddenText: 'Tócala para verla',
  },
  cards: {
    year: { kicker: 'Su 2026', line: 'Más constantes que muchas relaciones.' },
    first: { kicker: 'El primer mensaje', line: 'Desde aquí no hubo vuelta atrás.' },
    streak: { kicker: 'La racha', line: 'Ni un día sin molestarse.' },
    silence: { kicker: 'La ley del hielo', line: '{a} lo rompió. Valiente.' },
    starts: { kicker: 'El intenso', line: '{a} siempre escribe primero.' },
    replies: { kicker: 'El fantasma', line: 'Tardan, pero contestan.' },
    length: { kicker: 'Testamento vs. "ok"', line: '{a} escribe biblias.' },
    nights: { kicker: 'Madrugadas', line: 'Dormir es de cobardes.' },
    deep: { kicker: 'La plática profunda', line: '{why}' },
    vocabulary: { kicker: 'Su vocabulario', line: 'Su emoji: {emoji}' },
    affection: { kicker: 'Cariñómetro', line: 'Más cursis de lo que admiten.' },
    plans: { kicker: 'Planes fantasma', line: '¿Y cuándo sí?' },
    gossip: { kicker: 'Zona de chisme', line: 'Lo que pasa en el chat, se queda en el chat.' },
    regret: { kicker: 'Se arrepintió', line: 'Los borrados se llevan su misterio.' },
    funniest: { kicker: 'Lo más chistoso', line: '{why}' },
    drama: { kicker: 'El drama de {month}', line: '{why}' },
    meter: { kicker: 'Medidor de interés', line: 'Es de broma. O no.' },
    verdict: { kicker: 'Veredicto', line: '{text}' },
    loudest: { kicker: 'El que no se calla', line: '{a} observa en silencio.' },
    killer: { kicker: 'El matachats', line: 'Después de su mensaje, silencio.' },
    reviver: { kicker: 'El resucitador', line: 'Cada vez que el grupo se muere, vuelve.' },
    ignored: { kicker: 'El ignorado', line: 'Dice algo y nadie contesta.' },
    duo: { kicker: 'El dúo sospechoso', line: '{n} veces contestándose al instante.' },
    owl: { kicker: 'El búho', line: 'Sus mejores ideas llegan de madrugada.' },
    door: { kicker: 'La puerta giratoria', line: 'Entran, salen, vuelven.' },
    names: { kicker: 'Crisis de identidad', line: 'El grupo no sabe quién es.' },
    awards: { kicker: 'El premio de cada quien', line: 'Sin derecho a réplica.' },
  },
  page: {
    back: '← Atrás',
    play: 'Reproducir',
    pause: 'Pausa',
    next: 'Siguiente →',
    download: 'Descargar imagen',
    remove: 'Quitar esta tarjeta',
    restore: 'Restaurar tarjetas quitadas',
    nicknames: 'Apodos',
    saveFailed: 'No se pudo guardar la imagen. Inténtalo otra vez.',
    loadFailed: 'No se pudieron cargar tus tarjetas. Corre el comando otra vez.',
    loading: 'Cargando tus tarjetas…',
    empty: 'No hay tarjetas que mostrar.',
    position: 'Tarjeta {n} de {total}',
    revealFirst: 'Tócala para verla antes de descargarla.',
    saved: 'Guardada: {name}',
    shared: 'Listo.',
    removed: 'Quitaste {n}.',
    nicknameFor: 'Apodo para {name}',
    nicknamesHelp: 'Cambia cómo sale cada nombre en las tarjetas.',
    check: 'Léelo antes de publicarlo y pregúntale a tu gente.',
  },
};
