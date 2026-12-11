'use strict';

const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  ThreadAutoArchiveDuration,
} = require('discord.js');

const CONFIG = {
  CHANNEL_ID: '1036926819930214440', //  1036926819930214440 ATL - 1449463364106584354 BATLS
  COMMAND_ROLE_ID: '1574477430725542059', // 1574477430725542059 ATL - 1574463581225746713 BATLS
  TIMEZONE: 'Europe/Paris',
  POST_HOUR: 7,
  REVEAL_HOUR: 20,
  GARES_RECIPIENT_ID: '843009938661048331',
  GARES_INTERVAL_MS: 23 * 60 * 60 * 1000,
  START_NUMBER: 1,
  BUTTON_CHOICES: 5,
  SELECT_CHOICES: 10,
  TICK_MS: 30 * 1000,
  RETRY_MS: 5 * 60 * 1000,
  MENTIONS_PER_MESSAGE: 50,
};

const DATA_DIR = path.join(__dirname, 'data');
const GARES_FILE = path.join(DATA_DIR, 'gares.json');
const IMAGES_DIR = path.join(__dirname, 'images');
const STATE_FILE = path.join(DATA_DIR, 'gts_state.json');
const PING_FILE = path.join(DATA_DIR, 'ping.json');
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const CHOICE_EMOJIS = [
  { name: 'nerd', id: '1574446953654263930' },
  { name: 'nugget', id: '1574446951745724426' },
  { name: 'omg', id: '1574446949879521352' },
  { name: 'jadore', id: '1574446947702677607' },
  { name: 'keskiraconte', id: '1574446945651392907' },
  { name: 'superhomme', id: '1574446943843647558' },
  { name: 'ouioui', id: '1574446941985701948' },
  { name: 'hehe', id: '1574446939997470850' },
  { name: 'rage', id: '1574446937917358181' },
  { name: 'heureux', id: '1574446935836860416' },
  { name: 'okman', id: '1574446933236252712' },
  { name: 'passerieux', id: '1574446930514280538' },
  { name: 'wow', id: '1574446928018673664' },
  { name: 'peter', id: '1574446925758070875' },
  { name: 'baget', id: '1574446923350413423' },
  { name: 'cuisine', id: '1574446920653480086' },
];
const DIFFICULTY_LABELS = {
  ez: '<:vlV:1574445814615384064> Simple',
  md: '<a:avJCLI:1574445802309296359> Moyen',
  df: '<a:semRCLI:1574445809330692247> Dure',
};

const V2 = MessageFlags.IsComponentsV2;
const EPHEMERAL = MessageFlags.Ephemeral;

let client = null;


function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[GTS] Fichier d\'état illisible, nouvel état créé :', err);
    return {
      counter: CONFIG.START_NUMBER - 1,
      usedIds: [],
      lastPostDate: null,
      lastGaresSentAt: null,
      current: null,
      stats: { games: [], players: {} },
    };
  }
}

function saveState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

let state = loadState();

function getChoiceCount() {
  return state.choiceMode === 'select' ? CONFIG.SELECT_CHOICES : CONFIG.BUTTON_CHOICES;
}

function loadPingUsers() {
  let users;
  try {
    users = JSON.parse(fs.readFileSync(PING_FILE, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }

  if (!Array.isArray(users) || users.some((id) => typeof id !== 'string' || !/^\d{17,20}$/.test(id))) {
    throw new Error('ping.json doit contenir un tableau d’identifiants Discord valides.');
  }
  return [...new Set(users)];
}

function savePingUsers(users) {
  const tmp = `${PING_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2));
  fs.renameSync(tmp, PING_FILE);
}


const txt = (content) => new TextDisplayBuilder().setContent(content);
const plural = (n, mot, pluriel = `${mot}s`) => `${n} ${n > 1 ? pluriel : mot}`;
const percent = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const userMentions = (ids) => ids.map((id) => `<@${id}>`).join(' ');
const formatDifficulty = (code) =>
  code == null || code === ''
    ? 'Non renseignée'
    : Object.prototype.hasOwnProperty.call(DIFFICULTY_LABELS, code)
      ? DIFFICULTY_LABELS[code]
      : `⚠️ Valeur inconnue (\`${code}\`)`;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}


function parisNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CONFIG.TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date());
  const o = {};
  for (const p of parts) o[p.type] = p.value;
  return { date: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour), minute: Number(o.minute) };
}


function parisOffsetMs(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CONFIG.TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const o = {};
  for (const p of parts) o[p.type] = p.value;
  const asUtc = Date.UTC(o.year, Number(o.month) - 1, o.day, o.hour, o.minute, o.second);
  return asUtc - date.getTime();
}

function parisTimeToDate(dateStr, hour) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, hour, 0, 0);
  return new Date(guess - parisOffsetMs(new Date(guess)));
}


function ensureStats() {
  if (!state.choiceMode) state.choiceMode = 'buttons';
  if (!state.stats || typeof state.stats !== 'object') state.stats = {};
  if (!Array.isArray(state.stats.games)) state.stats.games = [];
  if (!state.stats.players || typeof state.stats.players !== 'object') state.stats.players = {};

  const game = state.current;
  if (game && game.revealed && !state.stats.games.some((g) => g.number === game.number)) {
    recordGameStats(game);
    saveState();
  }
}

function recordGameStats(game) {
  const stats = state.stats;
  if (stats.games.some((g) => g.number === game.number)) return;

  const entries = Object.entries(game.answers);
  const wrongCounts = new Map();
  let correct = 0;

  for (const [userId, choiceId] of entries) {
    const isCorrect = choiceId === game.station.id;
    const player = (stats.players[userId] ??= {
      answers: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      lastCorrectNumber: null,
    });

    player.answers++;
    if (isCorrect) {
      correct++;
      player.correct++;
      player.streak = player.lastCorrectNumber === game.number - 1 ? player.streak + 1 : 1;
      player.bestStreak = Math.max(player.bestStreak, player.streak);
      player.lastCorrectNumber = game.number;
    } else {
      wrongCounts.set(choiceId, (wrongCounts.get(choiceId) || 0) + 1);
    }
  }

  const maxWrong = Math.max(0, ...wrongCounts.values());
  const topWrong = [...wrongCounts]
    .filter(([, n]) => n === maxWrong)
    .map(([id]) => game.choices.find((c) => c.id === id)?.nom ?? id);

  stats.games.push({
    number: game.number,
    date: game.date,
    stationId: game.station.id,
    nom: game.station.nom,
    region: game.station.region,
    difficulte: game.station.difficulte ?? null,
    total: entries.length,
    correct,
    topWrong: { noms: topWrong, count: maxWrong },
  });
}

function loadGares() {
  const raw = JSON.parse(fs.readFileSync(GARES_FILE, 'utf8'));
  return raw.filter((g) => g && g.id && g.nom && g.region);
}

function resolveImage(gare) {
  if (gare.image) {
    if (/^https?:\/\//i.test(gare.image)) return { type: 'url', url: gare.image };
    const p = path.resolve(IMAGES_DIR, gare.image);
    return fs.existsSync(p) ? { type: 'file', path: p } : null;
  }
  for (const ext of IMAGE_EXTS) {
    const p = path.join(IMAGES_DIR, `${gare.id}.${ext}`);
    if (fs.existsSync(p)) return { type: 'file', path: p };
  }
  return null;
}

function pickGame() {
  const gares = loadGares();
  const choiceCount = getChoiceCount();
  if (gares.length < choiceCount) {
    throw new Error(`gares.json doit contenir au moins ${choiceCount} gares.`);
  }

  const jouables = gares.filter((g) => resolveImage(g));
  if (!jouables.length) throw new Error('Aucune gare avec une image disponible (dossier ./images).');

  let pool = jouables.filter((g) => !state.usedIds.includes(g.id));
  if (!pool.length) {
    state.usedIds = [];
    pool = jouables;
  }

  const answer = pool[Math.floor(Math.random() * pool.length)];
  const memeRegion = shuffle(gares.filter((g) => g.id !== answer.id && g.region === answer.region));
  const autres = shuffle(gares.filter((g) => g.id !== answer.id && g.region !== answer.region));
  const leurres = [...memeRegion, ...autres].slice(0, choiceCount - 1);

  return { answer, choices: shuffle([answer, ...leurres]) };
}

function buildMainComponents(game, { ended = false, pingIds = [] } = {}) {
  const container = new ContainerBuilder();

  if (game.image) {
    const url = game.image.type === 'url' ? game.image.url : `attachment://${game.image.name}`;
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(url)),
    );
  }

  const ts = Math.floor(game.revealAt / 1000);
  const note = game.note || 'Si vous voyez ceci, cela signifie que lampadaire a oublié d\'ajouter une note pour cette gare...';
  const difficultyCode =
    game.station.difficulte ??
    loadGares().find((gare) => gare.id === game.station.id)?.difficulte;
  const finLigne = ended
    ? '🏁 La partie est terminée, la réponse a été dévoilée !'
    : `La réponse sera dévoilée à <t:${ts}:t> (<t:${ts}:R>).`;

  container.addTextDisplayComponents(
    txt(`# <:sncf:1574445812254248970> Devine la gare #${game.number}\n${userMentions(pingIds)}`),
    txt(`> 📍 Région :\n||${game.station.region}||`),
    txt(`> Difficulté :\n${formatDifficulty(difficultyCode)}`),
    txt(`> <:carreM:1574445959197499583> Note :\n\`${note}\``),
    txt(
      '> <:lampadaire:1574446585939496991> **Comment jouer ?**\n' +
        'Chaque jour à **7h**, à partir d\'une capture d\'écran, tu dois retrouver la gare. ' +
        'Tu as la réponse ? Clique sur le bouton ci-dessous !\n' +
        finLigne,
    ),
  );

  container.addActionRowComponents(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('gts_answer')
        .setLabel(ended ? 'Terminé' : 'Répondre')
        .setEmoji('📝')
        .setStyle(ButtonStyle.Success)
        .setDisabled(ended),
      new ButtonBuilder()
        .setCustomId('gts_role')
        .setLabel('Notifications')
        .setEmoji('🔔')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('gts_stats')
        .setLabel('Statistiques')
        .setEmoji('📊')
        .setStyle(ButtonStyle.Secondary),
    ),
  );

  return [container];
}

function buildChoicesComponents(game) {
  const existingEmojiIds = new Set(
    game.choices.map((choice) => choice.emoji?.id).filter(Boolean),
  );
  const missingEmojis = shuffle(CHOICE_EMOJIS.filter((emoji) => !existingEmojiIds.has(emoji.id)));
  let updated = false;
  for (const choice of game.choices) {
    if (!choice.emoji) {
      choice.emoji = missingEmojis.pop();
      updated = true;
    }
  }
  if (updated) saveState();

  const row = new ActionRowBuilder().addComponents(
    state.choiceMode === 'select'
      ? new StringSelectMenuBuilder()
          .setCustomId(`gts_pick_select:${game.number}`)
          .setPlaceholder('Choisis la gare')
          .addOptions(
            game.choices.map((c, i) => ({
              label: c.nom.slice(0, 100),
              value: String(i),
              emoji: c.emoji,
            })),
          )
      : game.choices.map((c, i) =>
          new ButtonBuilder()
            .setCustomId(`gts_pick:${game.number}:${i}`)
            .setLabel(c.nom.slice(0, 80))
            .setEmoji(c.emoji)
            .setStyle(ButtonStyle.Secondary),
        ),
  );

  return [
    new ContainerBuilder()
      .addTextDisplayComponents(
        txt(
          `### 🚉 Quelle est cette gare ? (#${game.number})\n` +
            `> 📍 Région : \`${game.station.region}\`\n` +
            'Choisis ta réponse ci-dessous.\n' +
            '⚠️ Tu n\'as droit qu\'à **une seule réponse**, réfléchis bien !',
        ),
      )
      .addActionRowComponents(row),
  ];
}

const simpleContainer = (content) => [new ContainerBuilder().addTextDisplayComponents(txt(content))];

function buildStatsComponents(viewerId) {
  const { games, players } = state.stats;
  const totalAnswers = games.reduce((sum, g) => sum + g.total, 0);
  const totalCorrect = games.reduce((sum, g) => sum + g.correct, 0);
  const totalWrong = totalAnswers - totalCorrect;
  const lastNumber = games.reduce((max, g) => Math.max(max, g.number), 0);

  const ranking = Object.entries(players)
    .map(([id, p]) => ({ id, ...p }))
    .sort(
      (a, b) =>
        b.correct - a.correct ||
        b.correct / b.answers - a.correct / a.answers ||
        b.bestStreak - a.bestStreak,
    );
  const leaderboard = ranking.filter((p) => p.correct > 0).slice(0, 10);
  const medals = ['🥇', '🥈', '🥉'];

  const bestPlayer = leaderboard[0];
  const bestStreakPlayer = [...ranking].sort(
    (a, b) => b.bestStreak - a.bestStreak || b.correct - a.correct,
  )[0];
  const played = games.filter((g) => g.total > 0);
  const byRate = [...played].sort(
    (a, b) => b.correct / b.total - a.correct / a.total || b.total - a.total,
  );
  const easiest = byRate[0];
  const hardest = byRate.length > 1 ? byRate[byRate.length - 1] : null;
  const busiest = played.reduce((best, g) => (!best || g.total > best.total ? g : best), null);
  const gameLine = (g) =>
    `#${g.number} **${g.nom}** (${percent(g.correct, g.total)} % • ${plural(g.total, 'joueur')})`;


  let gares = [];
  try {
    gares = loadGares();
  } catch (err) {
    console.error('[GTS] Lecture de gares.json impossible pour les statistiques :', err);
  }
  const jouables = gares.filter((g) => resolveImage(g));
  const restantes = jouables.filter((g) => !state.usedIds.includes(g.id)).length;
  const regions = new Set(gares.map((g) => g.region)).size;

  const difficultyKey = (code) =>
    code == null || code === ''
      ? 'aucune'
      : Object.prototype.hasOwnProperty.call(DIFFICULTY_LABELS, code)
        ? code
        : 'inconnue';
  const diffLabel = (key) =>
    key === 'aucune' ? 'Non renseignée' : key === 'inconnue' ? '⚠️ Valeur inconnue' : DIFFICULTY_LABELS[key];
  const diff = {};
  const bucket = (key) => (diff[key] ??= { stations: 0, correct: 0, total: 0 });
  for (const g of gares) bucket(difficultyKey(g.difficulte)).stations++;
  for (const g of games) {
    const b = bucket(difficultyKey(g.difficulte));
    b.correct += g.correct;
    b.total += g.total;
  }
  const diffLines = ['ez', 'md', 'df', 'aucune', 'inconnue']
    .filter((key) => diff[key])
    .map((key) => {
      const d = diff[key];
      return `${diffLabel(key)} : **${plural(d.stations, 'gare')}**` +
        (d.total ? ` • ${percent(d.correct, d.total)} % de réussite` : '');
    });

  const current = state.current && !state.current.revealed ? state.current : null;


  const me = players[viewerId];
  let meText;
  if (me) {
    const rank = ranking.findIndex((p) => p.id === viewerId) + 1;
    const streak = lastNumber && me.lastCorrectNumber === lastNumber ? me.streak : 0;
    meText =
      '## <:lampadaire:1574446585939496991> **Tes statistiques**\n' +
      `> - \`${me.correct}\` / \`${me.answers}\` bonnes réponses (${percent(me.correct, me.answers)} %)\n` +
      `> - 🏅 Classement : **#${rank}** sur ${plural(ranking.length, 'joueur')}\n` +
      `> - 🔥 Série en cours : **${streak}** • meilleure série : **${me.bestStreak}**`;
  } else {
    meText =
      '## <:lampadaire:1574446585939496991> Tes statistiques\n' +
      '> - Tu n\'as pas encore de partie terminée. Réponds à la gare du jour pour apparaître ici !';
  }

  const sep = () => new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);

  const answersText =
    '## 📝 Réponses\n' +
    `**${totalAnswers}** réponses envoyées sur **${plural(games.length, 'partie')} terminée${games.length > 1 ? 's' : ''}**\n` +
    `> <a:yes:1574445794105495572> Bonnes : \`${totalCorrect}\` (${percent(totalCorrect, totalAnswers)} %)\n` +
    `> <:no:1574445798060597278> Mauvaises : \`${totalWrong}\` (${percent(totalWrong, totalAnswers)} %)\n` +
    `> 👥 **${plural(Object.keys(players).length, 'joueur')}** au total` +
    (games.length ? ` • moyenne de \`${(totalAnswers / games.length).toFixed(1).replace('.', ',')}\` par partie` : '');

  const recordsLines = ['## 🏆 Records'];
  if (bestPlayer) {
    recordsLines.push(
      `> - 👑 Meilleur joueur : <@${bestPlayer.id}> - **${plural(bestPlayer.correct, 'bonne réponse', 'bonnes réponses')}**`,
    );
  }
  if (bestStreakPlayer?.bestStreak > 0) {
    recordsLines.push(`> - 🔥 Plus longue série : <@${bestStreakPlayer.id}> - **${bestStreakPlayer.bestStreak}** d'affilée`);
  }
  if (easiest) recordsLines.push(`>   - <:okman:1574446933236252712> Gare la plus devinée : ${gameLine(easiest)}`);
  if (hardest) recordsLines.push(`>   - <:rage:1574446937917358181> Gare la plus difficile : ${gameLine(hardest)}`);
  if (busiest) recordsLines.push(`>   - <:baget:1574446923350413423> Plus forte participation : ${gameLine(busiest)}`);
  if (recordsLines.length === 1) recordsLines.push('Pas encore de record, la première partie n\'est pas terminée.');

  const stationsText =
    '## 🚉 Stations enregistrées\n' +
    `**${plural(gares.length, 'gare')}** dans ${plural(regions, 'région')}\n` +
    (diffLines.length ? `${diffLines.join('\n')}` : 'N/A, envoi un DM à deadslights asap.');

  const leaderboardText =
    '## 🏅 Classement Top 10\n' +
    (leaderboard.length
      ? leaderboard
          .map(
            (p, i) =>
              `${medals[i] ?? `**${i + 1}.**`} <@${p.id}> — **${p.correct}** / ${p.answers} ` +
              `(${percent(p.correct, p.answers)} %) • 🔥 ${p.bestStreak}`,
          )
          .join('\n')
      : 'Personne n\'est encore classé.');

  const footerParts = [
    `<:carreM:1574445959197499583> Nouvelle partie chaque jour à \`${CONFIG.POST_HOUR}h\`, réponse à \`${CONFIG.REVEAL_HOUR}h\``,
  ];
  if (current) {
    footerParts.push(
      `🎮 Partie \`#${current.number}\` en cours : ${plural(Object.keys(current.answers).length, 'participant')}`,
    );
  }

  return [
    new ContainerBuilder()
      .addTextDisplayComponents(
        txt('# <:sncf:1574445812254248970> Stats - Devine la gare\n-# Seules les parties terminées sont comptabilisées. Pour plus d\'info, contacte le lampadaire.'),
      )
      .addSeparatorComponents(sep())
      .addTextDisplayComponents(txt(answersText), txt(recordsLines.join('\n')))
      .addSeparatorComponents(sep())
      .addTextDisplayComponents(txt(stationsText))
      .addSeparatorComponents(sep())
      .addTextDisplayComponents(txt(leaderboardText))
      .addSeparatorComponents(sep())
      .addTextDisplayComponents(txt(meText), txt(`-# ${footerParts.join(' • ')}`)),
  ];
}

async function postDaily(date = parisNow().date) {
  if (state.current && !state.current.revealed) {
    throw new Error('Une partie est déjà en cours (non révélée).');
  }

  const channel = await client.channels.fetch(CONFIG.CHANNEL_ID);
  if (!channel || !channel.isTextBased()) throw new Error('Salon introuvable ou non textuel.');

  const { answer, choices } = pickGame();
  const number = state.counter + 1;
  const img = resolveImage(answer);
  const choiceEmojis = shuffle(CHOICE_EMOJIS).slice(0, choices.length);
  const pingUserIds = loadPingUsers();

  let revealAt = parisTimeToDate(date, CONFIG.REVEAL_HOUR).getTime();
  if (revealAt <= Date.now() + 60 * 1000) revealAt = Date.now() + 60 * 60 * 1000;

  const imageRef = { type: 'file', name: `${number}gts_image.jpeg` };

  const game = {
    number,
    date,
    revealAt,
    channelId: channel.id,
    messageId: null,
    threadId: null,
    station: {
      id: answer.id,
      nom: answer.nom,
      region: answer.region,
      difficulte: answer.difficulte,
    },
    choices: choices.map((c, i) => ({ id: c.id, nom: c.nom, emoji: choiceEmojis[i] })),
    pingUserIds,
    note: answer.note || null,
    image: imageRef,
    answers: {},
    revealed: false,
  };

  const imageSource = img.type === 'url' ? img.url : img.path;
  const files = [new AttachmentBuilder(imageSource, { name: imageRef.name })];

  const message = await channel.send({
    components: buildMainComponents(game, { pingIds: pingUserIds.slice(0, CONFIG.MENTIONS_PER_MESSAGE) }),
    files,
    flags: V2,
    allowedMentions: {
      parse: [],
      users: pingUserIds.slice(0, CONFIG.MENTIONS_PER_MESSAGE),
    },
  });

  game.messageId = message.id;
  state.counter = number;
  state.usedIds.push(answer.id);
  state.lastPostDate = date;
  state.current = game;
  saveState();
  console.log(`[GTS] Partie #${number} publiée (${answer.nom}).`);


  try {
    const thread = await message.startThread({
      name: `Devine la station #${number}`,
      autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
      reason: `Devine la station #${number}`,
    });
    game.threadId = thread.id;
    saveState();
  } catch (err) {
    console.error('[GTS] Impossible de créer le fil :', err);
  }

  for (let i = CONFIG.MENTIONS_PER_MESSAGE; i < pingUserIds.length; i += CONFIG.MENTIONS_PER_MESSAGE) {
    const chunk = pingUserIds.slice(i, i + CONFIG.MENTIONS_PER_MESSAGE);
    try {
      await channel.send({
        components: simpleContainer(`> 🔔 Nouvelle partie #${number} :\n${userMentions(chunk)}`),
        flags: V2,
        allowedMentions: { parse: [], users: chunk },
      });
    } catch (err) {
      console.error('[GTS] Erreur lors de l’envoi des notifications supplémentaires :', err);
    }
  }

  return game;
}

function getCurrentImageUrl() {
  const game = state.current;
  if (!game) throw new Error('Il n’y a pas de partie en cours à actualiser.');

  const station = loadGares().find((gare) => gare.id === game.station.id);
  if (!station) throw new Error('La gare de la partie en cours est introuvable.');

  const image = resolveImage(station);
  if (!image) throw new Error('Aucune image disponible pour cette gare.');
  if (image.type !== 'url') {
    throw new Error('Cette gare utilise une image locale, aucun lien public n’est disponible.');
  }

  return image.url;
}


async function revealCurrent() {
  const game = state.current;
  if (!game || game.revealed) return;

  const channel = await client.channels.fetch(game.channelId);
  if (!channel || !channel.isTextBased()) throw new Error('Salon introuvable pour la révélation.');

  const entries = Object.entries(game.answers);
  const total = entries.length;
  const winners = entries.filter(([, c]) => c === game.station.id).map(([u]) => u);
  const pct = total ? Math.round((winners.length / total) * 100) : 0;


  const wrongCounts = new Map();
  for (const [, c] of entries) {
    if (c !== game.station.id) wrongCounts.set(c, (wrongCounts.get(c) || 0) + 1);
  }
  const maxWrong = Math.max(0, ...wrongCounts.values());
  const topWrong = [...wrongCounts]
    .filter(([, n]) => n === maxWrong)
    .map(([id]) => game.choices.find((c) => c.id === id)?.nom ?? id);

  let wrongText;
  if (!total) wrongText = '<:lampadaire:1574446585939496991> Personne n\'a participé aujourd\'hui…';
  else if (!wrongCounts.size) wrongText = '<a:boom:1575157002416562267> Aucune mauvaise réponse, bravo à tous !';
  else wrongText = `${topWrong.map((n) => `\`${n}\``).join(', ')} — ${plural(maxWrong, 'joueur')}`;

  const chunks = [];
  for (let i = 0; i < winners.length; i += CONFIG.MENTIONS_PER_MESSAGE) {
    chunks.push(winners.slice(i, i + CONFIG.MENTIONS_PER_MESSAGE));
  }
  const mentions = (ids) => ids.map((id) => `<@${id}>`).join(' ');

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      txt(`# 🏁 Réponse — Devine la station #${game.number}`),
      txt(`> 🚉 La gare était :\n**${game.station.nom}** (${game.station.region})`),
      txt(`> <:no:1574445798060597278> Mauvaise réponse la plus choisie :\n${wrongText}`),
      txt(
        `> 📊 Participation :\n${plural(total, 'joueur')} • ` +
          `${plural(winners.length, 'bonne réponse', 'bonnes réponses')} (${pct} %)`,
      ),
    )
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(
      txt(
        winners.length
          ? `> <a:yes:1574445794105495572> Bravo à ceux qui ont trouvé :\n${mentions(chunks[0])}`
          : '> 😢 Personne n\'a trouvé la bonne réponse…',
      ),
    );

  const first = await channel.send({
    components: [container],
    flags: V2,
    reply: { messageReference: game.messageId, failIfNotExists: false },
    allowedMentions: { parse: [], users: chunks[0] ?? [], repliedUser: false },
  });

  game.revealed = true;
  game.revealMessageId = first.id;
  recordGameStats(game);
  saveState();
  console.log(`[GTS] Partie #${game.number} révélée (${winners.length}/${total} bonnes réponses).`);


  for (let i = 1; i < chunks.length; i++) {
    try {
      await channel.send({
        components: simpleContainer(`> <a:yes:1574445794105495572> Bravo (suite) :\n${mentions(chunks[i])}`),
        flags: V2,
        allowedMentions: { parse: [], users: chunks[i] },
      });
    } catch (err) {
      console.error('[GTS] Erreur lors de l\'envoi de la suite des pings :', err);
    }
  }


  try {
    const original = await channel.messages.fetch(game.messageId);
    await original.edit({
      components: buildMainComponents(game, {
        ended: true,
        pingIds: (game.pingUserIds || []).slice(0, CONFIG.MENTIONS_PER_MESSAGE),
      }),
      flags: V2,
      allowedMentions: { parse: [] },
    });
  } catch (err) {
    console.error('[GTS] Impossible de modifier le message principal :', err);
  }
}

const isOpen = (game) => game && !game.revealed && Date.now() < game.revealAt;

async function handleRole(interaction) {
  await interaction.deferReply({ flags: EPHEMERAL });
  const userId = interaction.user.id;
  const users = loadPingUsers();
  const isSubscribed = users.includes(userId);
  const updatedUsers = isSubscribed
    ? users.filter((id) => id !== userId)
    : [...users, userId];
  savePingUsers(updatedUsers);

  return interaction.editReply({
    content: isSubscribed
      ? '> 🔕 Tu ne seras plus notifié des prochaines parties.'
      : '> 🔔 Tu seras notifié à chaque nouvelle partie.',
    allowedMentions: { parse: [] },
  });
}

async function handleStats(interaction) {
  return interaction.reply({
    components: buildStatsComponents(interaction.user.id),
    flags: EPHEMERAL | V2,
    allowedMentions: { parse: [] },
  });
}

async function handleAnswer(interaction) {
  const game = state.current;

  if (!isOpen(game) || interaction.message.id !== game.messageId) {
    return interaction.reply({
      components: simpleContainer('> <:lampadaire:1574446585939496991> Cette partie est terminée. Rendez-vous demain à 8h pour la suivante !'),
      flags: EPHEMERAL | V2,
    });
  }

  const deja = game.answers[interaction.user.id];
  if (deja) {
    const nom = game.choices.find((c) => c.id === deja)?.nom ?? deja;
    return interaction.reply({
      components: simpleContainer(
        `> <a:yes:1574445794105495572> Tu as déjà répondu : **${nom}**.\nLe résultat sera dévoilé <t:${Math.floor(game.revealAt / 1000)}:R>.`,
      ),
      flags: EPHEMERAL | V2,
    });
  }

  return interaction.reply({ components: buildChoicesComponents(game), flags: EPHEMERAL | V2 });
}

async function handlePick(interaction) {
  const [, num, idx] = interaction.customId.split(':');
  const selectedIndex = interaction.isStringSelectMenu() ? interaction.values[0] : idx;
  const game = state.current;

  if (!isOpen(game) || Number(num) !== game.number) {
    return interaction.update({
      components: simpleContainer('> <a:semRCLI:1574445809330692247> Cette partie est terminée, ta réponse n\'a pas été prise en compte.'),
      flags: V2,
    });
  }

  const choice = game.choices[Number(selectedIndex)];
  if (!choice) return;


  const deja = game.answers[interaction.user.id];
  if (!deja) {
    game.answers[interaction.user.id] = choice.id;
    saveState();
  }

  const nom = deja ? game.choices.find((c) => c.id === deja)?.nom ?? deja : choice.nom;
  const ts = Math.floor(game.revealAt / 1000);

  return interaction.update({
    components: simpleContainer(
      deja
        ? `<a:yes:1574445794105495572> Tu avais déjà répondu : **${nom}**.\nLe résultat sera dévoilé <t:${ts}:R>.`
        : `### <a:yes:1574445794105495572> Réponse enregistrée\nTu as choisi : **${nom}**\n` +
            `Le résultat sera dévoilé à <t:${ts}:t> (<t:${ts}:R>) dans <#${game.channelId}>.`,
    ),
    flags: V2,
  });
}

function resizeCurrentChoices(mode) {
  const game = state.current;
  if (!game || game.revealed) throw new Error('Il n’y a pas de partie en cours à modifier.');

  const count = mode === 'select' ? CONFIG.SELECT_CHOICES : CONFIG.BUTTON_CHOICES;
  const answeredIds = new Set(Object.values(game.answers));
  const gares = loadGares();
  const answer = gares.find((gare) => gare.id === game.station.id);
  if (!answer) throw new Error('La gare de la partie en cours est introuvable.');

  if (
    mode === 'buttons' &&
    (answeredIds.size > count || (answeredIds.size === count && !answeredIds.has(answer.id)))
  ) {
    throw new Error('Impossible de revenir aux 5 boutons sans perdre une réponse enregistrée.');
  }

  const existingIds = new Set(game.choices.map((choice) => choice.id));
  const available = shuffle(
    gares.filter((gare) => gare.id !== answer.id && !existingIds.has(gare.id)),
  );
  const choices = [...game.choices];

  if (mode === 'select') {
    for (const gare of available) {
      if (choices.length >= count) break;
      choices.push({ id: gare.id, nom: gare.nom });
    }
  } else {
    const keptAnswers = choices.filter((choice) => answeredIds.has(choice.id));
    const remaining = shuffle(choices.filter((choice) => !answeredIds.has(choice.id)));
    const selected = [...keptAnswers, ...remaining].slice(0, count);
    if (!selected.some((choice) => choice.id === answer.id)) {
      selected.pop();
      selected.push(choices.find((choice) => choice.id === answer.id));
    }
    choices.splice(0, choices.length, ...shuffle(selected));
  }

  if (choices.length !== count) {
    throw new Error(`Impossible de préparer ${count} choix pour cette partie.`);
  }

  game.choices = choices;
  state.choiceMode = mode;
  saveState();
}

async function handleCommand(interaction) {
  if (interaction.commandName === 'data') {
    if (interaction.user.id !== CONFIG.GARES_RECIPIENT_ID) {
      return interaction.reply({
        content: '> <:no:1574445798060597278> Tu n’es pas autorisé à utiliser cette commande.',
        flags: EPHEMERAL,
      });
    }

    await interaction.deferReply({ flags: EPHEMERAL });
    try {
      await sendGaresFile();
      return await interaction.editReply('> <a:yes:1574445794105495572> `gts_state.json` a été envoyé en message privé.');
    } catch (err) {
      console.error('[GTS] Erreur lors de l’envoi manuel de gts_state.json :', err);
      return await interaction.editReply(`> <:no:1574445798060597278> ${err.message}`);
    }
  }

  if (!interaction.inGuild()) {
    return interaction.reply({
      content: '> <:no:1574445798060597278> Cette commande est uniquement disponible sur le serveur.',
      flags: EPHEMERAL,
    });
  }

  const member = await interaction.guild.members.fetch(interaction.user.id);
  if (!member.roles.cache.has(CONFIG.COMMAND_ROLE_ID)) {
    return interaction.reply({
      content: '> <:no:1574445798060597278> Tu n’as pas le rôle autorisé à utiliser cette commande.',
      flags: EPHEMERAL,
    });
  }

  if (interaction.commandName === 'lampadaire') {
    const text = interaction.options.getString('texte', true);
    await interaction.deferReply({ flags: EPHEMERAL });
    try {
      await interaction.channel.send({
        content: text,
        flags: MessageFlags.SuppressNotifications,
      });
      return await interaction.editReply('> <a:yes:1574445794105495572> Message envoyé en @silent 🤫🤫🤫🤫🤫🤫🤫🤫🤫🤫🤫🤫🤫🤫.');
    } catch (err) {
      console.error('[GTS] Erreur lors de l’envoi du message silencieux :', err);
      return await interaction.editReply(`> <:no:1574445798060597278> ${err.message}`);
    }
  }

  if (interaction.commandName === 'public') {
    await interaction.deferReply({ flags: EPHEMERAL });
    if (busy) {
      return interaction.editReply('> <:no:1574445798060597278> Une publication ou révélation est déjà en cours.');
    }

    busy = true;
    try {
      const game = await postDaily();
      return await interaction.editReply(`> <a:yes:1574445794105495572> La partie #${game.number} a été publiée dans <#${game.channelId}>.`);
    } catch (err) {
      console.error('[GTS] Erreur de publication manuelle :', err);
      return await interaction.editReply(`> <:no:1574445798060597278> ${err.message}`);
    } finally {
      busy = false;
    }
  }

  if (interaction.commandName === 'end') {
    await interaction.deferReply({ flags: EPHEMERAL });
    const game = state.current;
    if (!game || game.revealed) {
      return interaction.editReply('> <:no:1574445798060597278> Il n’y a pas de partie en cours à terminer.');
    }
    if (busy) {
      return interaction.editReply('> <:no:1574445798060597278> Une publication ou révélation est déjà en cours.');
    }

    busy = true;
    try {
      await revealCurrent();
      return await interaction.editReply(`> <a:yes:1574445794105495572> La partie #${game.number} est terminée.`);
    } catch (err) {
      console.error('[GTS] Erreur de fin manuelle :', err);
      return await interaction.editReply(`> <:no:1574445798060597278> ${err.message}`);
    } finally {
      busy = false;
    }
  }

  if (interaction.commandName === 'refresh') {
    await interaction.deferReply({ flags: EPHEMERAL });
    if (busy) {
      return interaction.editReply('> <:no:1574445798060597278> Une publication ou révélation est déjà en cours.');
    }

    busy = true;
    try {
      const imageUrl = getCurrentImageUrl();
      return await interaction.editReply(
        `> <a:yes:1574445794105495572> **Lien de l’image :**\n${imageUrl}`,
      );
    } catch (err) {
      console.error('[GTS] Erreur de rechargement manuel de l’image :', err);
      return await interaction.editReply(`> <:no:1574445798060597278> ${err.message}`);
    } finally {
      busy = false;
    }
  }

  if (interaction.commandName === 'switch') {
    await interaction.deferReply({ flags: EPHEMERAL });
    if (busy) {
      return interaction.editReply('> <:no:1574445798060597278> Une publication ou révélation est déjà en cours.');
    }

    try {
      const mode = state.choiceMode === 'select' ? 'buttons' : 'select';
      resizeCurrentChoices(mode);
      return await interaction.editReply(
        mode === 'select'
          ? '> <a:yes:1574445794105495572> Les réponses utilisent maintenant une liste déroulante à 10 choix.'
          : '> <a:yes:1574445794105495572> Les réponses utilisent maintenant 5 boutons.',
      );
    } catch (err) {
      console.error('[GTS] Erreur de changement du mode de réponse :', err);
      return await interaction.editReply(`> <:no:1574445798060597278> ${err.message}`);
    }
  }

}

let busy = false;
let retryAfter = 0;
let garesBusy = false;
let garesRetryAfter = 0;

async function sendGaresFile() {
  if (garesBusy) throw new Error('Un envoi de gts_state.json est déjà en cours...');

  garesBusy = true;
  try {
    const user = await client.users.fetch(CONFIG.GARES_RECIPIENT_ID);
    await user.send({
      content: 'COUCOU',
      files: [new AttachmentBuilder(STATE_FILE, { name: 'gts_state.json' })],
    });
    state.lastGaresSentAt = Date.now();
    saveState();
    console.log('[GTS] Fichier gts_state.json envoyé.');
  } finally {
    garesBusy = false;
  }
}

async function tickGares() {
  if (garesBusy || Date.now() < garesRetryAfter) return;
  if (
    Number.isFinite(state.lastGaresSentAt) &&
    Date.now() - state.lastGaresSentAt < CONFIG.GARES_INTERVAL_MS
  ) return;

  try {
    await sendGaresFile();
    garesRetryAfter = 0;
  } catch (err) {
    console.error('[GTS] Erreur du planificateur d’envoi de gts_state.json :', err);
    garesRetryAfter = Date.now() + CONFIG.RETRY_MS;
  }
}

async function tick() {
  if (busy || Date.now() < retryAfter) return;
  busy = true;

  try {
    const now = parisNow();
    const game = state.current;

    if (game && !game.revealed && Date.now() >= game.revealAt) {
      await revealCurrent();
    }

    const enCours = state.current && !state.current.revealed;
    if (
      !enCours &&
      state.lastPostDate !== now.date &&
      now.hour >= CONFIG.POST_HOUR &&
      now.hour < CONFIG.REVEAL_HOUR
    ) {
      await postDaily(now.date);
    }
  } catch (err) {
    console.error('[GTS] Erreur du planificateur :', err);
    retryAfter = Date.now() + CONFIG.RETRY_MS;
  } finally {
    busy = false;
  }
}

module.exports = function initGts(c) {
  client = c;
  ensureStats();

  client.on('interactionCreate', async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) return await handleCommand(interaction);
      if (
        (!interaction.isButton() && !interaction.isStringSelectMenu()) ||
        !interaction.customId.startsWith('gts_')
      ) return;

      if (interaction.customId === 'gts_role') return await handleRole(interaction);
      if (interaction.customId === 'gts_stats') return await handleStats(interaction);
      if (interaction.customId === 'gts_answer') return await handleAnswer(interaction);
      if (interaction.customId.startsWith('gts_pick:')) return await handlePick(interaction);
      if (interaction.customId.startsWith('gts_pick_select:')) return await handlePick(interaction);
    } catch (err) {
      console.error('[GTS] Erreur d\'interaction :', err);
      if (interaction.isAutocomplete()) {
        if (!interaction.responded) {
          await interaction.respond([]).catch((replyErr) => {
            console.error('[GTS] Impossible de répondre à l\'autocomplete :', replyErr);
          });
        }
      } else if (interaction.deferred) {
        await interaction.editReply({
          content: '<:no:1574445798060597278> Une erreur est survenue, réessaie dans un instant.',
        }).catch((replyErr) => {
          console.error('[GTS] Impossible de modifier la réponse :', replyErr);
        });
      } else if (!interaction.replied) {
        await interaction.reply({
          content: '<:no:1574445798060597278> Une erreur est survenue, réessaie dans un instant.',
          flags: EPHEMERAL,
        }).catch((replyErr) => {
          console.error('[GTS] Impossible de répondre à l\'interaction :', replyErr);
        });
      }
    }
  });

  client.once('clientReady', () => {
    tick();
    tickGares();
    setInterval(tick, CONFIG.TICK_MS);
    setInterval(tickGares, CONFIG.TICK_MS);
    console.log('[GTS] Planificateur démarré.');
  });
  return { postDaily, revealCurrent };
};
