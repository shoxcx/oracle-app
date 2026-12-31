const fs = require('fs');
const path = require('path');

function getVoiceQaDiskCachePath() {
    try {
        const { app } = require('electron');
        if (app && typeof app.getPath === 'function') {
            return path.join(app.getPath('userData'), 'voice_qa_ddragon_cache.json');
        }
    } catch { }
    return path.join(__dirname, 'voice_qa_ddragon_cache.json');
}

function readVoiceQaDiskCache() {
    try {
        const p = getVoiceQaDiskCachePath();
        if (fs.existsSync(p)) {
            return JSON.parse(fs.readFileSync(p, 'utf8'));
        }
    } catch { }
    return null;
}

function writeVoiceQaDiskCache(partial) {
    try {
        const p = getVoiceQaDiskCachePath();
        const prev = readVoiceQaDiskCache() || {};
        fs.writeFileSync(p, JSON.stringify({ ...prev, ...partial, updatedAt: Date.now() }), 'utf8');
    } catch { }
}

function resolveDDragonVersion(scraper) {
    return scraper?.ddVersion || scraper?.version || '16.23.1';
}

async function fetchJsonUrl(url, timeoutMs = 8000) {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
    return await res.json();
}

async function fetchLiveGameSafe(liveApi, timeoutMs = 280) {
    if (!liveApi || typeof liveApi.getAllGameData !== 'function') return null;
    try {
        return await Promise.race([
            liveApi.getAllGameData().catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
        ]);
    } catch {
        return null;
    }
}

let championFullCache = null;
let championFullFetchedAt = 0;
let frItemMapCache = null;
let frRuneMapCache = null;
let frDictFetchedAt = 0;

function stripHtml(str) {
    return String(str || '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&rsquo;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function normText(str) {
    return String(str || '')
        .replace(/[œŒ]/g, 'oe')
        .replace(/[æÆ]/g, 'ae')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const LOL_KEYWORDS = new Set([
    'lol', 'league', 'league of legends', 'champion', 'champions', 'perso', 'persos', 'personnage', 'personnages',
    'skillshot', 'skillshots', 'skill shot', 'skill shots', 'skill shoot', 'skilshot', 'skilshots', 'skill chotte', 'skill chaude', 'ce qu il chotte',
    'skill', 'skills', 'spell', 'spells', 'ability', 'abilities',
    'sort', 'sorts', 'sorte', 'sortes', 'attaque', 'attaques', 'coup', 'coups', 'pouvoir', 'pouvoirs', 'competence', 'competences', 'capacite', 'capacites', 'kit', 'combo', 'combos', 'projectile', 'projectiles',
    'passif', 'passifs', 'passive', 'passives', 'pacif', 'pasif', 'pacifique', 'ulti', 'ultime', 'new team', 'ul time', 'all time', 'cooldown', 'cd',
    'delai', 'portee', 'range', 'degat', 'degats', 'brut', 'bruts', 'true damage', 'ratio', 'mana', 'energie', 'aoe', 'zone', 'dot',
    'esquiver', 'esquive', 'dodge', 'dash', 'blink', 'saut', 'cc', 'stun', 'etourdi', 'etourdissement', 'enracine', 'enracinement', 'root', 'slow',
    'ralentit', 'charme', 'charm', 'fear', 'peur', 'taunt', 'provocation', 'knockup', 'projection', 'suppression', 'silence',
    'bouclier', 'shield', 'soin', 'heal', 'antiheal', 'anti heal', 'anti soin', 'hemorragie', 'blessure grave',
    'letalite', 'l etalite', 'etalite', 'l italite', 'italite', 'lethality', 'penetration', 'armure', 'resistance magique', 'rm', 'tenacite', 'cdr', 'hate de competence', 'haste',
    'vol de vie', 'lifesteal', 'omnivampirisme', 'omnivamp', 'vampirisme', 'critique', 'crit', 'vitesse d attaque',
    'poke', 'poker', 'burst', 'engage', 'disengage', 'peel', 'piler', 'waveclear', 'wave clear', 'depush', 'scaling', 'scale', 'early', 'midgame', 'lategame', 'earlygame', 'powerspike', 'power spike', 'spike', 'snowball',
    'kite', 'kiter', 'kiting', 'caite', 'caiter', 'orbwalk', 'spacing', 'specing', 'tethering', 'zoning', 'zoner', 'all in', 'trade', 'trader',
    'build', 'builds', 'bille', 'bild', 'bilde', 'stuff', 'stuf', 'objet', 'objets', 'item', 'items', 'botte', 'bottes',
    'rune', 'runes', 'maitrise', 'keystone', 'summoner', 'invocateur', 'flash', 'saut eclair', 'smite', 'chatiment', 'ignite',
    'embrasement', 'tp', 'teleport', 'teleportation', 'purge', 'cleanse', 'barriere', 'barrier', 'fatigue', 'exhaust', 'fantome', 'ghost',
    'matchup', 'match up', 'synergie', 'counter', 'counterpick', 'blind pick', 'contrer', 'contre', 'comptez', 'compter', 'countez', 'conter', 'contez', 'canter', 'kunter', 'kounter', 'cunter', 'contraher', 'faiblesse', 'faiblesses', 'lane', 'laine', 'lame', 'lan', 'top', 'toplaner', 'jungle', 'jungler', 'jgl', 'mid', 'midlaner', 'adc', 'tireur', 'marksman', 'carry',
    'bot', 'botlaner', 'support', 'sup', 'tank', 'bruiser', 'combattant', 'mage', 'assassin', 'enchanteur',
    'drake', 'dragon', 'ancestral', 'elder', 'ame', 'baron', 'nashor', 'nash', 'heraut', 'herald',
    'larves', 'larve', 'voidgrub', 'voidgrubs', 'grubs', 'atakhan', 'atakan', 'attaquant', 'carapateur', 'scuttle', 'gromp',
    'krugs', 'raptors', 'wolves', 'loups', 'bleu', 'rouge', 'buff', 'nerf', 'patch', 'meta', 'invade', 'leash', 'counter jungle',
    'sbire', 'sbires', 'sbire canon', 'vague canon', 'minion', 'minions', 'creep', 'creeps',
    'cs', 'last hit', 'lasthit', 'farm', 'farmer', 'wave', 'vague', 'freeze', 'freezer', 'frise', 'friser', 'geler', 'slowpush', 'slow push', 'slowpus', 'fastpush', 'fast push', 'splitpush', 'split push', 'split', 'shove', 'crash', 'bounce', 'rebond', 'push', 'proxy', 'cheater recall', 'cheater back', 'chiter vocal',
    'prio', 'priore', 'priorite', 'recall', 'back', 'reset', 'tempo', 'tower', 'tour', 'tourelle', 'dive', 'tower dive', 'tower deev', 'plonger', 'plaque', 'plaques',
    'ward', 'deward', 'balise', 'vision', 'pink', 'control ward', 'brouilleur', 'trinket', 'sweeper', 'facecheck', 'face check', 'fash cheque', 'fastheque', 'fasteche',
    'gank', 'roam', 'roaming', 'decaler', 'flank', 'front to back', 'macro', 'micro', 'teamfight', 'team fight', 'penta', 'pentakill', 'quadra', 'ace', 'first blood', 'premier sang', 'shutdown', 'bounty',
    'kda', 'lp', 'elo', 'mmr', 'rank', 'ranked', 'soloq', 'flex', 'draft', 'ban', 'bannir', 'pick', 'autofill', 'remake', 'ff', 'surrender', 'classe', 'classee', 'aram', 'faille', 'nexus', 'inhib', 'inhibiteur'
]);

const CHAMP_ALIASES = {
    mf: 'MissFortune',
    'miss fortune': 'MissFortune',
    fortune: 'MissFortune',
    gp: 'Gangplank',
    tf: 'TwistedFate',
    tk: 'TahmKench',
    ww: 'Warwick',
    yi: 'MasterYi',
    'maitre yi': 'MasterYi',
    'lee sin': 'LeeSin',
    'li sin': 'LeeSin',
    'xin zhao': 'XinZhao',
    'sine zao': 'XinZhao',
    jarvan: 'JarvanIV',
    j4: 'JarvanIV',
    mundo: 'DrMundo',
    'dr mundo': 'DrMundo',
    as: 'AurelionSol',
    aurelion: 'AurelionSol',
    ksante: 'KSante',
    'k sante': 'KSante',
    khazix: 'Khazix',
    'kha zix': 'Khazix',
    kaisa: 'Kaisa',
    'kai sa': 'Kaisa',
    velkoz: 'Velkoz',
    'cho gath': 'Chogath',
    chogath: 'Chogath',
    'kog maw': 'KogMaw',
    'rek sai': 'RekSai',
    'bel veth': 'Belveth',
    nunu: 'Nunu',
    renata: 'Renata',
    wukong: 'MonkeyKing',
    eve: 'Evelynn',
    eveline: 'Evelynn',
    evelyn: 'Evelynn',
    morg: 'Morgana',
    morgane: 'Morgana',
    morganna: 'Morgana',
    blitz: 'Blitzcrank',
    cait: 'Caitlyn',
    caitlin: 'Caitlyn',
    kateline: 'Caitlyn',
    ez: 'Ezreal',
    ezreel: 'Ezreal',
    isreal: 'Ezreal',
    kass: 'Kassadin',
    kata: 'Katarina',
    lb: 'Leblanc',
    'le blanc': 'Leblanc',
    morde: 'Mordekaiser',
    malph: 'Malphite',
    malfite: 'Malphite',
    naut: 'Nautilus',
    panth: 'Pantheon',
    renek: 'Renekton',
    sej: 'Sejuani',
    trist: 'Tristana',
    vlad: 'Vladimir',
    voli: 'Volibear',
    yas: 'Yasuo',
    yasouo: 'Yasuo',
    yassuo: 'Yasuo',
    yassus: 'Yasuo',
    yasio: 'Yasuo',
    yasi: 'Yasuo',
    surviao: 'Yasuo',
    yazure: 'Yasuo',
    zilean: 'Zilean',
    jacks: 'Jax',
    jackson: 'Jax',
    jacson: 'Jax',
    jacques: 'Jax',
    jacque: 'Jax',
    jaxe: 'Jax',
    jaks: 'Jax',
    jak: 'Jax',
    djacques: 'Jax',
    djax: 'Jax',
    ari: 'Ahri',
    arri: 'Ahri',
    arie: 'Ahri',
    ary: 'Ahri',
    arhi: 'Ahri',
    ahris: 'Ahri',
    har: 'Ahri',
    harr: 'Ahri',
    harry: 'Ahri',
    hary: 'Ahri',
    hari: 'Ahri',
    dehari: 'Ahri',
    darie: 'Ahri',
    'd ahri': 'Ahri',
    'd arri': 'Ahri',
    'd arie': 'Ahri',
    'd ari': 'Ahri',
    'd harry': 'Ahri',
    'd hari': 'Ahri',
    'a ri': 'Ahri',
    'a rie': 'Ahri',
    zede: 'Zed',
    zedd: 'Zed',
    kane: 'Kayn',
    cain: 'Kayn',
    kain: 'Kayn',
    vie: 'Vi',
    gin: 'Jhin',
    jine: 'Jhin',
    djin: 'Jhin',
    djinn: 'Jhin',
    jinxe: 'Jinx',
    djinx: 'Jinx',
    luxe: 'Lux',
    timo: 'Teemo',
    chaco: 'Shaco',
    orne: 'Ornn',
    brome: 'Braum',
    caille: 'Kayle',
    treche: 'Thresh',
    tresh: 'Thresh',
    garenne: 'Garen',
    garene: 'Garen',
    acali: 'Akali',
    akalie: 'Akali',
    echo: 'Ekko',
    hache: 'Ashe',
    cindra: 'Syndra',
    fize: 'Fizz',
    yonne: 'Yone',
    darus: 'Darius',
    daryus: 'Darius',
    silas: 'Sylas',
    viego: 'Viego',
    yumi: 'Yuumi',
    soraca: 'Soraka',
    payke: 'Pyke',
    pique: 'Pyke',
    atrox: 'Aatrox',
    smoldeur: 'Smolder',
    orora: 'Aurora',
    ambesa: 'Ambessa',
    set: 'Sett',
    quiana: 'Qiyana',
    kiyana: 'Qiyana',
    kiana: 'Qiyana',
    qiana: 'Qiyana',
    houei: 'Hwei',
    hway: 'Hwei',
    way: 'Hwei',
    brie: 'Briar',
    bryar: 'Briar',
    briard: 'Briar',
    nafiri: 'Naafiri',
    nafir: 'Naafiri',
    caissa: 'Kaisa',
    kaissa: 'Kaisa',
    aurelione: 'AurelionSol',
    sejouani: 'Sejuani',
    sejuany: 'Sejuani',
    xaya: 'Xayah',
    zaya: 'Xayah',
    zeri: 'Zeri',
    zery: 'Zeri',
    vaygar: 'Veigar',
    vegar: 'Veigar',
    sila: 'Sylas',
    cila: 'Sylas',
    mordekayser: 'Mordekaiser',
    mordecaiser: 'Mordekaiser',
    taresh: 'Thresh',
    trech: 'Thresh',
    nautiluce: 'Nautilus',
    nidali: 'Nidalee',
    nidaly: 'Nidalee',
    cassiopea: 'Cassiopeia',
    oriana: 'Orianna',
    orianne: 'Orianna',
    fidelsticks: 'Fiddlesticks',
    fidel: 'Fiddlesticks',
    maokai: 'Maokai',
    maocai: 'Maokai',
    aphelios: 'Aphelios',
    afelios: 'Aphelios',
    hecarime: 'Hecarim',
    hecarym: 'Hecarim',
    camile: 'Camille',
    camil: 'Camille',
    irelya: 'Irelia',
    yrelia: 'Irelia',
    rivene: 'Riven',
    dravenne: 'Draven',
    lucianne: 'Lucian',
    lucienne: 'Lucian',
    samira: 'Samira',
    triche: 'Thresh',
    tresh: 'Thresh',
    jaques: 'Jax',
    jaxe: 'Jax',
    leona: 'Leona',
    vayne: 'Vayne',
    veine: 'Vayne',
    vaine: 'Vayne',
    zaira: 'Zyra',
    zira: 'Zyra',
    yunara: 'Yunara',
    melle: 'Mel'
};

const BEGINNER_GLOSSARY = [
    // Stats & Combat
    {
        patterns: [/\b(letalite|l etalite|etalite|l italite|italite|lethality|armure fixe)\b/],
        answer: "La létalité ignore un montant fixe d'armure ennemie. Elle est ultra efficace contre les champions fragiles comme les mages et les ADC, mais bien moins utile contre les gros tanks."
    },
    {
        patterns: [/\b(penetration d armure|pene armure|percer l? ?armure|dernier souffle|serylda|dominik)\b/],
        answer: "La pénétration d'armure retire un pourcentage de l'armure totale ou bonus de l'ennemi. Achète-la quand l'équipe adverse stack de l'armure ou a plusieurs tanks."
    },
    {
        patterns: [/\b(penetration magique|pene magique|pene ap|baton du vide)\b/],
        answer: "La pénétration magique réduit la résistance magique des adversaires pour que tes sorts AP frappent beaucoup plus fort, surtout contre ceux qui achètent de la RM."
    },
    {
        patterns: [/\b(degats? bruts?|true damage)\b/],
        answer: "Les dégâts bruts ignorent complètement l'armure, la résistance magique et la plupart des réductions de dégâts. Seuls les PV max et les boucliers permettent d'y survivre."
    },
    {
        patterns: [/\b(anti.?heal|anti.?soin|hemorragie|blessure grave)\b/],
        answer: "L'anti-heal applique Hémorragie et réduit de 40 % les soins et la régénération ennemis. Achète un composant à 800 PO tôt contre Soraka, Aatrox, Mundo ou Warwick."
    },
    {
        patterns: [/\b(tenacite|tenacity)\b/],
        answer: "La ténacité réduit la durée des étourdissements, ralentissements et enracinements subis, mais ne réduit pas les projections en l'air ni les suppressions."
    },
    {
        patterns: [/\b(hate de competence|ability haste|cdr|reduction de delai)\b/],
        answer: "La hâte de compétence réduit le temps de recharge de tes sorts pour pouvoir les lancer plus souvent, un peu comme l'ancien système de CDR."
    },
    {
        patterns: [/\b(vol de vie|life ?steal|omnivampirisme|omnivamp|vampirisme)\b/],
        answer: "Le vol de vie soigne uniquement sur tes attaques de base, tandis que l'omnivampirisme soigne sur tous tes dégâts, sorts et attaques inclus."
    },
    {
        patterns: [/\b(coup critique|chances? de crit|crit\b)\b/],
        answer: "Les coups critiques multiplient les dégâts de tes attaques de base. Chaque objet de critique apporte 25 % de chance, jusqu'à 100 % avec quatre objets."
    },
    {
        patterns: [/\b(vitesse d attaque|attack speed)\b/],
        answer: "La vitesse d'attaque accélère le nombre d'attaques de base par seconde, indispensable sur les tireurs et combattants à auto-attaques."
    },
    {
        patterns: [/\b(difference|c est quoi)\b.*\b(ad|ap|puissance|degats d attaque)\b/, /\b(ad et ap|ap et ad)\b/],
        answer: "L'AD augmente les dégâts de tes attaques de base et des sorts physiques. L'AP représente la puissance magique qui renforce surtout les sorts des mages et enchanteurs."
    },
    {
        patterns: [/\b(armure|resistance magique|\brm\b)\b/],
        answer: "L'armure réduit les dégâts physiques des attaques et tireurs, tandis que la résistance magique réduit les dégâts des sorts de mages et assassins AP."
    },
    {
        patterns: [/\b(cc|controle de foule|stun|etourdissement|enracinement|root|charme|silence|renversement|knockup)\b/],
        answer: "Le CC désigne tout contrôle de foule : le stun empêche toute action, le root bloque uniquement le déplacement, et la projection en l'air ne peut pas être réduite par la ténacité."
    },
    {
        patterns: [/\b(kite|kiter|kiting|caite|caiter|kait|orb\s*walk|hit\s*and\s*run|bien quitter)\b/],
        answer: "Kiter consiste à reculer ou à se repositionner entre chaque attaque de base pour garder tes distances face à un adversaire qui essaie de te foncer dessus."
    },
    {
        patterns: [/\b(spacing|specing|espacement|tethering)\b/],
        answer: "Le spacing consiste à rester pile à la limite maximale de ta portée ou de celle de l'ennemi pour placer tes sorts sans te faire toucher en retour."
    },

    // Wave management, Farm, Vision & Macro
    {
        patterns: [/\b(slow\s*push|slo\s*push|slow\s*pus|slowpus|slob?\s*pu?che?|slow\s*pouche)\b/],
        answer: "Le slowpush consiste à tuer seulement les sbires nécessaires pour laisser une grosse vague alliée s'accumuler avant de toucher la tour ennemie, idéal pour prendre des plaques ou plonger."
    },
    {
        patterns: [/\b(freeze|freez|freezer|frise|friser|frize|friz|geler|gel de vague)\b/],
        answer: "Pour freeze une lane, garde trois ou quatre sbires ennemis en vie juste devant ta tour sans qu'elle les tape, et ne donne que le dernier coup aux sbires. Ça force ton adversaire à s'avancer pour farmer et l'expose aux ganks."
    },
    {
        patterns: [/\b(fast\s*push|hard\s*push|shove|chove|crash|crasher|pousser la vague|pousse la vague)\b/],
        answer: "Fastpush, shove ou crash veut dire nettoyer la vague ennemie le plus vite possible pour forcer tes sbires sous la tour adverse avant de rentrer à la base, roamer ou aider ton jungler."
    },
    {
        patterns: [/\b(bounce|rebond|rebondir)\b/],
        answer: "Un bounce arrive quand tu envoies ta vague s'écraser sous la tour ennemie : les vagues suivantes vont naturellement revenir vers ta propre tour, ce qui te permet de freeze."
    },
    {
        patterns: [/\b(cheater\s*recall|cheater\s*back|chite\s*(?:recall|rical|local)|chit(?:er|e)\s*(?:recall|rical|vocal|local))\b/],
        answer: "Un cheater recall consiste à pousser les trois premières vagues sous la tour adverse, souvent sur la vague canon, pour rentrer acheter un petit objet et revenir sans perdre de sbires."
    },
    {
        patterns: [/\b(split\s*push|split\s*pouche)\b/],
        answer: "Le splitpush consiste à pousser une lane latérale en solo pour menacer une tour et forcer au moins deux ennemis à venir défendre, ce qui libère les objectifs pour ton équipe."
    },
    {
        patterns: [/\b(proxy|proxying|proxi)\b/],
        answer: "Le proxy consiste à intercepter les vagues de sbires ennemis derrière la tour adverse pour farmer sans affronter directement ton vis-à-vis."
    },
    {
        patterns: [/\b(wave\s*management|gerer sa vague|gestion de vague)\b/],
        answer: "La gestion de vague se résume à trois choix : freeze près de ta tour pour punir l'ennemi, slowpush pour empiler une grosse vague, ou fastpush sous sa tour avant de rentrer."
    },
    {
        patterns: [/\b(vague canon|sbire canon|gros sbire)\b/],
        answer: "Le sbire canon apparaît toutes les trois vagues en début de partie et rapporte beaucoup d'or : assure toujours le dernier coup dessus et ne le rate jamais avant de back."
    },
    {
        patterns: [/\b(\bcs\b|last\s*hit|last\s*it|lasthit|farm|farmer)\b/],
        answer: "Le CS compte le nombre de sbires et monstres achevés. Donne le dernier coup pile au bon moment pour récolter l'or : environ quinze sbires rapportent autant qu'une élimination."
    },
    {
        patterns: [/\b(recall|rical|quand back|tempo de back|rentrer a la base|reset|tempo)\b/],
        answer: "Rentre à la base juste après avoir poussé ta vague sous la tour ennemie, idéalement avant ou sur une vague canon, pour perdre le moins d'expérience et d'or possible."
    },
    {
        patterns: [/\b(prio|priore|priorite)\b/],
        answer: "Avoir la prio signifie que tu as poussé ta vague en premier et que tu peux quitter ta lane avant ton adversaire pour aider sur un dragon, des larves ou une escarmouche."
    },
    {
        patterns: [/\b(gank|ganker|gang|ganguer|contre gank|counter gank)\b/],
        answer: "Un gank est une attaque surprise d'un allié, souvent le jungler, sur ta lane pour éliminer un ennemi trop avancé ou récupérer ses sorts d'invocateur."
    },
    {
        patterns: [/\b(invade|invader|inveid|avade|counter\s*jungle)\b/],
        answer: "Une invade consiste à entrer dans la jungle ennemie, souvent au niveau un ou pour voler des camps, afin de prendre un avantage rapide et retarder le jungler adverse."
    },
    {
        patterns: [/\b(leash|leach|lish|liche|aider le jungler)\b/],
        answer: "Leash consiste à mettre quelques coups sur le premier camp de ton jungler en début de partie sans prendre le dernier coup, puis de rejoindre vite ta lane."
    },
    {
        patterns: [/\b(face\s*check|facecheck|fast\s*check|fesse\s*check|fash\s*cheque|fasth?eque)\b/],
        answer: "Un facecheck est le fait d'entrer à pied dans un buisson sans vision préalable. Utilise plutôt un sort à distance ou une balise pour éviter une embuscade."
    },
    {
        patterns: [/\b(roam|roamer|roaming|rome|roumer|decaler)\b/],
        answer: "Roamer consiste à quitter ta lane après avoir poussé ta vague pour aller surprendre une autre voie ou assister ton jungler dans la rivière."
    },
    {
        patterns: [/\b(pink|balise de controle|brouilleur|sweeper|souipeur|deward|alteration|trinket)\b/],
        answer: "La balise de contrôle à 75 pièces d'or reste tant qu'elle n'est pas détruite et révèle les wards et camouflages ennemis. Prends le brouilleur rouge en support ou jungle pour nettoyer la vision."
    },
    {
        patterns: [/\b(ward|balise|vision)\b/],
        answer: "Pose tes balises dans les buissons de rivière ou aux entrées de jungle plutôt que sous tes pieds : cela te laisse assez d'avance pour reculer face à un gank."
    },
    {
        patterns: [/\b(plaque|plaques)\b/],
        answer: "Chaque tour extérieure possède cinq plaques jusqu'à quatorze minutes. Détruire une plaque rapporte 125 pièces d'or bonus à partager."
    },
    {
        patterns: [/\b(zoning|zoner|zone de danger)\b/],
        answer: "Zoner un ennemi consiste à te placer devant ses sbires quand tu as l'avantage pour l'empêcher de farmer et même de prendre de l'expérience."
    },
    {
        patterns: [/\b(all\s*in|oline)\b/],
        answer: "Un all-in consiste à engager un combat total en utilisant tous tes sorts, y compris ton ultime et tes sorts d'invocateur, pour chercher l'élimination."
    },
    {
        patterns: [/\b(trade|trader|treid|echange)\b/],
        answer: "Un trade est un court échange de coups en lane : lance tes sorts quand l'adversaire s'avance pour prendre un sbire ou quand ses sorts clés sont en recharge."
    },
    {
        patterns: [/\b(snow\s*ball|snowball|boule de neige)\b/],
        answer: "Snowball signifie transformer un petit avantage d'or ou d'expérience en une domination de plus en plus grande sur toute la carte."
    },
    {
        patterns: [/\b(power\s*spike|powerspike|pic de puissance|spike)\b/],
        answer: "Un powerspike est le moment précis où ton champion devient soudainement beaucoup plus fort, par exemple au niveau six ou dès qu'il termine un gros objet clé."
    },
    {
        patterns: [/\b(flank|flanker|flanc)\b/],
        answer: "Flanker consiste à contourner l'équipe ennemie sur un côté ou par l'arrière pour attaquer leurs carrys par surprise en début de teamfight."
    },
    {
        patterns: [/\b(front\s*to\s*back)\b/],
        answer: "Jouer front to back signifie que toute l'équipe reste groupée et élimine d'abord les tanks adverses qui s'avancent, pendant que le support protège le tireur."
    },
    {
        patterns: [/\b(macro|micro)\b/],
        answer: "La micro concerne la maîtrise mécanique de ton champion, ses sorts et l'esquive. La macro concerne les décisions stratégiques sur la carte : gestion de vagues, rotations et objectifs."
    },
    {
        patterns: [/\b(autofill|dodge|remake|\bff\b|surrender)\b/],
        answer: "L'autofill te place sur un rôle secondaire quand la file est longue. Le remake permet d'annuler une partie si un joueur est absent au début, et dodge consiste à quitter en sélection de champions."
    },
    {
        patterns: [/\b(shutdown|prime|bounty)\b/],
        answer: "Un shutdown est une prime d'or supplémentaire placée sur un joueur qui enchaîne les éliminations ou accumule beaucoup d'avance : l'éliminer relance ta propre équipe."
    },
    {
        patterns: [/\b(botte|bottes|coques|mercure)\b/],
        answer: "Prends Coques en acier contre beaucoup de dégâts d'attaque, Sandales de Mercure contre des contrôles ou mages, Berserker pour la vitesse d'attaque, ou Lucide pour lancer tes sorts plus vite."
    },

    // Summoners & Roles
    {
        patterns: [/\b(flash|saut eclair)\b/],
        answer: "Flash téléporte instantanément sur une courte distance et traverse les murs fins. Il a 5 minutes de délai, utilise-le pour esquiver une mort certaine ou sécuriser un kill décisif."
    },
    {
        patterns: [/\b(ignite|embrasement)\b/],
        answer: "Embrasement inflige des dégâts bruts sur 5 secondes et applique 40 % d'anti-heal. Idéal pour gagner les duels en début de partie contre des champions qui se soignent."
    },
    {
        patterns: [/\b(\btp\b|teleport|teleportation)\b/],
        answer: "Téléportation permet de rejoindre instantanément une tour, une ward ou un sbire allié pour ne pas rater d'expérience en lane ou flanquer un combat."
    },
    {
        patterns: [/\b(smite|chatiment)\b/],
        answer: "Châtiment inflige jusqu'à 1200 dégâts bruts aux monstres épiques et achève les dragons ou le Baron. Ne gaspille jamais tes deux charges juste avant un objectif."
    },
    {
        patterns: [/\b(cleanse|purge)\b/],
        answer: "Purge retire instantanément les stuns, enracinements, aveuglements et l'Embrasement ennemis, mais n'annule pas les suppressions ni les projections en l'air."
    },
    {
        patterns: [/\b(exhaust|fatigue)\b/],
        answer: "Fatigue ralentit un champion ennemi et réduit ses dégâts infligés de 35 % pendant 3 secondes, très fort contre les assassins et tireurs."
    },
    {
        patterns: [/\b(barriere|barrier)\b/],
        answer: "Barrière accorde un gros bouclier temporaire de 2,5 secondes pour absorber un burst ennemi en midlane ou en botlane."
    },
    {
        patterns: [/\b(fantome|ghost)\b/],
        answer: "Fantôme confère un fort bonus de vitesse de déplacement et permet de traverser les unités pour poursuivre un ennemi ou te repositionner en combat."
    },
    {
        patterns: [/\b(role de )?(support|\bsup\b)\b/],
        answer: "Le Support protège son tireur, contrôle la vision avec sa quête de balises et engage ou soigne son équipe sans avoir besoin de prendre les sbires."
    },
    {
        patterns: [/\b(role de )?(jungler?|jgl)\b/],
        answer: "Le Jungler farm les camps neutres, gank les lanes exposées et sécurise les objectifs majeurs grâce au Châtiment."
    },
    {
        patterns: [/\b(role de )?(\badc\b|tireur)\b/],
        answer: "L'ADC joue en botlane pour accumuler le maximum d'or via les sbires et infliger des dégâts continus énormes en fin de partie tout en restant bien protégé."
    },
    {
        patterns: [/\b(role de )?(toplaner?|top\b)\b/],
        answer: "Le Top est une lane longue en un contre un dédiée aux combattants et tanks capables de duel, de gérer la vague et de mettre de la pression en splitpush."
    },
    {
        patterns: [/\b(skill\s*shots?|skill\s*shoots?|skil\s*shots?|skill\s*chot+e?s?|skill\s*chaudes?|ce qu il chotte|qu il shott?e?)\b/],
        answer: "Un skillshot est un sort qu'il faut viser manuellement dans une direction ou une zone et que l'adversaire peut esquiver en bougeant ou avec un dash, comme le Charme d'Ahri ou le Grappin de Blitzcrank."
    },
    {
        patterns: [/\b(poke|pok|harceler)\b/],
        answer: "Le poke consiste à gratter les PV de l'adversaire à distance avec tes sorts ou attaques sans t'exposer à un combat complet."
    },
    {
        patterns: [/\b(burst|one\s*shot)\b/],
        answer: "Le burst désigne une énorme quantité de dégâts infligée en une fraction de seconde via un combo complet, typique des assassins et mages."
    },
    {
        patterns: [/\b(peel|piler|pilan\w*\s*(?:fight|fete)|pile\s+en\s+team\s*fight|proteger son carry)\b/],
        answer: "Peel consiste à protéger ton carry, souvent le tireur, en repoussant, étourdissant ou ralentissant les ennemis qui essaient de lui sauter dessus."
    },
    {
        patterns: [/\b(engage|engager|initier)\b/],
        answer: "Engage veut dire lancer le combat d'équipe en premier, généralement avec un contrôle de foule ou une charge sur une cible prioritaire."
    },
    {
        patterns: [/\b(wave\s*clear|depush|nettoyer la vague)\b/],
        answer: "Le waveclear désigne la capacité d'un champion à éliminer rapidement une vague de sbires avec ses sorts de zone."
    },
    {
        patterns: [/\b(scaling|scale|late\s*game)\b/],
        answer: "Le scaling mesure à quel point un champion devient fort avec l'or, les niveaux et le temps de jeu. Un champion qui scale fort domine souvent en fin de partie."
    },
    {
        patterns: [/\b(dive|daive|deev|diver|r\s*dive|tower\s*dive|tower\s*deev|plonger)\b/],
        answer: "Un dive consiste à attaquer et tuer un ennemi directement sous sa propre tourelle, idéalement après avoir empilé une grosse vague de sbires."
    },
    {
        patterns: [/\b(inhib|inhibiteur)\b/],
        answer: "Détruire un inhibiteur ennemi fait apparaître des super-sbires sur cette lane pendant 5 minutes, mettant une énorme pression sur leur Nexus."
    },
    {
        patterns: [/\b(nexus)\b/],
        answer: "Le Nexus est le cœur de chaque base : détruire le Nexus adverse fait gagner la partie instantanément."
    },
    {
        patterns: [/\b(penta|pentakill|quadra|ace)\b/],
        answer: "Un Pentakill signifie éliminer les 5 champions ennemis d'affilée. Un Ace arrive quand toute l'équipe adverse est morte en même temps, ouvrant la voie aux objectifs ou au Nexus."
    },
    {
        patterns: [/\b(first blood|premier sang)\b/],
        answer: "Le Premier Sang est la toute première élimination de la partie et rapporte 100 PO bonus en plus de la prime normale."
    },
    {
        patterns: [/\b(role de )?(midlaner?|\bmid\b)\b/],
        answer: "Le Mid occupe la voie la plus courte au centre de la carte avec des mages ou assassins capables de nettoyer vite les vagues pour roamer et aider leur jungler."
    }
];

async function getChampionFullData(scraper) {
    const now = Date.now();
    if (championFullCache && now - championFullFetchedAt < 3600 * 1000) {
        return championFullCache;
    }
    let ver = resolveDDragonVersion(scraper);
    let json = await fetchJsonUrl(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/championFull.json`, 8000).catch(() => null);
    if (!json?.data) {
        const versions = await fetchJsonUrl('https://ddragon.leagueoflegends.com/api/versions.json', 5000).catch(() => null);
        if (Array.isArray(versions) && versions[0] && versions[0] !== ver) {
            ver = versions[0];
            json = await fetchJsonUrl(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/championFull.json`, 8000).catch(() => null);
        }
    }
    if (json?.data) {
        championFullCache = json.data;
        championFullFetchedAt = now;
        writeVoiceQaDiskCache({ championFull: json.data });
    } else if (!championFullCache) {
        const disk = readVoiceQaDiskCache();
        if (disk?.championFull && Object.keys(disk.championFull).length > 0) {
            championFullCache = disk.championFull;
            championFullFetchedAt = now - 3000 * 1000;
        }
    }
    return championFullCache || {};
}

async function getFrenchItemAndRuneMaps(scraper) {
    const now = Date.now();
    if (frItemMapCache && frRuneMapCache && now - frDictFetchedAt < 3600 * 1000) {
        return { itemMap: frItemMapCache, runeMap: frRuneMapCache };
    }
    const ver = resolveDDragonVersion(scraper);
    const [itemsJson, runesJson] = await Promise.all([
        fetchJsonUrl(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/item.json`, 8000).catch(() => null),
        fetchJsonUrl(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/runesReforged.json`, 8000).catch(() => null)
    ]);

    const itemMap = {};
    const itemsData = itemsJson?.data || {};
    for (const [id, obj] of Object.entries(itemsData)) {
        if (obj?.name) itemMap[String(id)] = stripHtml(obj.name);
    }

    const runeMap = {};
    const trees = Array.isArray(runesJson) ? runesJson : [];
    for (const tree of trees) {
        if (tree?.id && tree?.name) runeMap[String(tree.id)] = stripHtml(tree.name);
        for (const slot of (tree?.slots || [])) {
            for (const rune of (slot?.runes || [])) {
                if (rune?.id && rune?.name) runeMap[String(rune.id)] = stripHtml(rune.name);
            }
        }
    }

    if (Object.keys(itemMap).length > 0) frItemMapCache = itemMap;
    if (Object.keys(runeMap).length > 0) frRuneMapCache = runeMap;
    if (Object.keys(itemMap).length > 0 || Object.keys(runeMap).length > 0) {
        writeVoiceQaDiskCache({ itemMap: frItemMapCache || {}, runeMap: frRuneMapCache || {} });
    } else if (!frItemMapCache || !frRuneMapCache) {
        const disk = readVoiceQaDiskCache();
        if (disk?.itemMap) frItemMapCache = disk.itemMap;
        if (disk?.runeMap) frRuneMapCache = disk.runeMap;
    }
    frDictFetchedAt = now;
    return { itemMap: frItemMapCache || {}, runeMap: frRuneMapCache || {} };
}

function editDistanceAtMostOne(a, b) {
    if (a === b) return true;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
        if (a[i] === b[j]) {
            i++; j++;
        } else {
            edits++;
            if (edits > 1) return false;
            if (la > lb) i++;
            else if (lb > la) j++;
            else { i++; j++; }
        }
    }
    if (i < la || j < lb) edits++;
    return edits <= 1;
}

function frenchPhoneticSkeleton(str) {
    return normText(str)
        .replace(/qu|ck|k|c(?=[aou])/g, 'k')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/ph/g, 'f')
        .replace(/ch/g, 'sh')
        .replace(/eau|au/g, 'o')
        .replace(/ou/g, 'u')
        .replace(/ai|ei/g, 'e')
        .replace(/y/g, 'i')
        .replace(/th/g, 't')
        .replace(/^h+/g, '')
        .replace(/([a-z])\1+/g, '$1')
        .replace(/\s+/g, '');
}

const STOP_TOKENS = new Set([
    'cest', 'quoi', 'quel', 'quels', 'quelle', 'quelles', 'comment', 'explique', 'skillshot', 'skillshots',
    'passif', 'passive', 'pasif', 'pacif', 'pacifique', 'build', 'oracle', 'contre', 'contrer', 'counter',
    'comptez', 'compter', 'compte', 'countez', 'counte', 'conter', 'contez', 'canter', 'avec', 'jouer', 'joue',
    'sorts', 'sortes', 'league', 'legends', 'faiblesse', 'faiblesses', 'ultime', 'letalite', 'tenacite', 'freeze',
    'pour', 'dans', 'sont', 'mais', 'plus', 'tout', 'tous', 'elle', 'vous', 'nous', 'leur', 'bien',
    'fait', 'faire', 'etre', 'sera', 'peut', 'doit', 'faut', 'jeux', 'game', 'mode', 'lane', 'poke', 'tank',
    'mage', 'sort', 'item', 'rune', 'ward', 'gank', 'roam', 'push', 'farm', 'kite', 'heal', 'slow', 'stun',
    'root', 'dash', 'buff', 'nerf', 'meta', 'gold', 'zone', 'aide', 'dire', 'voir', 'savoir', 'battre', 'matchup'
]);

function findAllChampionsInQuery(qNorm, champsById) {
    const entries = Object.values(champsById || {});
    const hits = [];

    const addHit = (champ, idx) => {
        if (!champ) return;
        const existing = hits.find(h => h.champ.id === champ.id);
        if (existing) {
            if (idx < existing.idx) existing.idx = idx;
            return;
        }
        hits.push({ champ, idx });
    };

    // 1. Exact champion names / IDs first
    const sorted = [...entries].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));
    for (const c of sorted) {
        const nName = normText(c.name);
        const nId = normText(c.id);
        if (nName.length >= 2) {
            const m = qNorm.match(new RegExp(`\\b${nName.replace(/\s+/g, '\\s+')}\\b`, 'i'));
            if (m) addHit(c, m.index ?? 0);
        }
        if (nId.length >= 2) {
            const m = qNorm.match(new RegExp(`\\b${nId}\\b`, 'i'));
            if (m) addHit(c, m.index ?? 0);
        }
    }

    // 2. Phonetic aliases
    for (const [alias, id] of Object.entries(CHAMP_ALIASES)) {
        if (!champsById[id]) continue;
        const m = qNorm.match(new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i'));
        if (m) addHit(champsById[id], m.index ?? 0);
    }

    // 3. Joined bigrams (e.g. "a ri" -> "ari", "lee sin" -> "leesin")
    const rawTokens = qNorm.split(' ').filter(Boolean);
    let cursor = 0;
    const tokenPositions = rawTokens.map(tok => {
        const pos = qNorm.indexOf(tok, cursor);
        cursor = pos + tok.length;
        return { tok, pos };
    });

    for (let i = 0; i < tokenPositions.length - 1; i++) {
        // Never join French possessives with a 1-letter spell key (e.g. "son a" -> "sona")
        if (tokenPositions[i + 1].tok.length <= 1) continue;
        const joined = tokenPositions[i].tok + tokenPositions[i + 1].tok;
        if (CHAMP_ALIASES[joined] && champsById[CHAMP_ALIASES[joined]]) {
            addHit(champsById[CHAMP_ALIASES[joined]], tokenPositions[i].pos);
        }
        for (const c of sorted) {
            if (joined === normText(c.name) || joined === normText(c.id)) {
                addHit(c, tokenPositions[i].pos);
            }
        }
    }

    // 4. Fuzzy 1-edit & French phonetic skeleton match on remaining tokens (>= 4 chars)
    for (const { tok, pos } of tokenPositions) {
        if (tok.length < 4 || STOP_TOKENS.has(tok)) continue;
        const tokPh = frenchPhoneticSkeleton(tok);
        let matched = false;
        for (const c of sorted) {
            const nName = normText(c.name);
            const nId = normText(c.id);
            if ((nName.length >= 4 && editDistanceAtMostOne(tok, nName))
                || (nId.length >= 4 && editDistanceAtMostOne(tok, nId))) {
                addHit(c, pos);
                matched = true;
                break;
            }
        }
        if (!matched && tokPh.length >= 4) {
            for (const c of sorted) {
                const phName = frenchPhoneticSkeleton(c.name);
                const phId = frenchPhoneticSkeleton(c.id);
                if ((phName.length >= 4 && editDistanceAtMostOne(tokPh, phName))
                    || (phId.length >= 4 && editDistanceAtMostOne(tokPh, phId))) {
                    addHit(c, pos);
                    break;
                }
            }
        }
    }

    hits.sort((a, b) => a.idx - b.idx);
    return hits;
}

function findChampionInQuery(qNorm, champsById) {
    const hits = findAllChampionsInQuery(qNorm, champsById);
    return hits[0]?.champ || null;
}

function parseMatchupQuery(qNorm, foundHits) {
    if (!Array.isArray(foundHits) || foundHits.length < 2) return null;
    const first = foundHits[0];
    const second = foundHits[1];
    const beforeFirst = qNorm.slice(Math.max(0, first.idx - 22), first.idx);
    const beforeSecond = qNorm.slice(Math.max(0, second.idx - 22), second.idx);

    const withRe = /\b(avec|en jouant|quand je joue|moi)\s*$/i;
    const againstRe = /\b(counter|contrer|comptez|compter|compte|countez|counte|conter|contez|canter|kunter|kounter|cunter|contraher|battre|contre|vs|versus|face a)\s*$/i;

    if (withRe.test(beforeSecond)) {
        return { myChamp: second.champ, targetChamp: first.champ };
    }
    if (withRe.test(beforeFirst)) {
        return { myChamp: first.champ, targetChamp: second.champ };
    }
    if (againstRe.test(beforeSecond)) {
        return { myChamp: first.champ, targetChamp: second.champ };
    }
    if (againstRe.test(beforeFirst)) {
        return { myChamp: second.champ, targetChamp: first.champ };
    }
    return { myChamp: first.champ, targetChamp: second.champ };
}

function classifySpellNature(spell) {
    const d = normText(spell.description);
    const rng = parseInt(String(spell.rangeBurn || '0').split('/')[0], 10) || 0;
    const isProjectileOrSkillshot =
        /\b(tire|lance|envoie|projette|ligne droite|premie?re? cible touche|dans une direction|zone ciblee|sur une zone|cercle|cone|beam|rayon|trajectoire|dechaine|fait tomber)\b/.test(d)
        && rng >= 350;
    const isDashOrLeap = /\b(bondi[rt]?|saut[er]?|rue[rt]?|fonc[er]?|se teleporte|teleporte|dash)\b/.test(d);
    const hasCC = /\b(etourdi[rt]?|enracin\w*|immobilis\w*|projette en l air|projet\w* en l air|renvers\w*|charm\w*|peur|terrif\w*|attir\w*|grappin|silenc\w*|ralent\w*|repouss\w*)\b/.test(d);
    return { isProjectileOrSkillshot, isDashOrLeap, hasCC, rng };
}

function cleanProseEnd(str, maxLen = 280) {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    // Allow slightly past maxLen (+45 chars) to finish a natural sentence cleanly instead of cutting mid-sentence
    const ext = clean.slice(0, maxLen + 45);
    const extSent = Math.max(ext.lastIndexOf('. '), ext.lastIndexOf('! '), ext.lastIndexOf('? '));
    if (extSent >= Math.floor(maxLen * 0.4)) {
        return ext.slice(0, extSent + 1).trim();
    }
    if (ext.length === clean.length && /[.!?]$/.test(ext)) {
        return ext;
    }
    const sub = clean.slice(0, maxLen);
    const lastClause = Math.max(sub.lastIndexOf(', '), sub.lastIndexOf('; '), sub.lastIndexOf(' : '));
    if (lastClause >= Math.floor(maxLen * 0.45)) {
        return `${sub.slice(0, lastClause).trim()}.`;
    }
    let words = sub.slice(0, Math.max(20, sub.lastIndexOf(' '))).trim().split(' ');
    const dangling = new Set(['de', 'du', 'des', 'd', 'a', 'au', 'aux', 'en', 'vers', 'pour', 'par', 'avec', 'sans', 'et', 'ou', 'le', 'la', 'les', 'l', 'un', 'une', 'son', 'sa', 'ses', 'qui', 'que']);
    while (words.length > 4 && dangling.has(normText(words[words.length - 1]))) {
        words.pop();
    }
    return `${words.join(' ')}.`;
}

function formatCooldownSpoken(burn) {
    const raw = String(burn || '').trim();
    if (!raw || raw === '0') return '';
    const parts = raw.split('/').map(s => s.trim()).filter(Boolean);
    if (parts.length <= 1) return `${raw} secondes`;
    const first = parts[0];
    const last = parts[parts.length - 1];
    if (first === last) return `${first} secondes`;
    return `${first} à ${last} secondes`;
}

function formatSpokenFrench(text) {
    return String(text || '')
        .replace(/(\d+(?:[.,]\d+)?)\s*%/g, (_, n) => `${Math.round(parseFloat(n.replace(',', '.')))} pour cent`)
        .replace(/\b(\d+)\s*PO\b/g, '$1 pièces d\'or')
        .replace(/\bPV\b/g, 'points de vie')
        .replace(/\bRM\b/g, 'résistance magique')
        .replace(/\s+/g, ' ')
        .trim();
}

function summarizeSpellFrench(keyLabel, spell, qNorm = '', partype = 'Mana') {
    const desc = formatSpokenFrench(stripHtml(spell.description));
    const sentences = desc.split(/(?<=[.!?])\s+/).filter(Boolean);
    const firstSentence = sentences[0] || desc;
    const cdText = formatCooldownSpoken(spell.cooldownBurn);
    const cd = cdText ? `${cdText} de délai` : '';
    const cost = spell.costBurn && spell.costBurn !== '0'
        ? `${String(spell.costBurn).split('/')[0]} points de ${(partype || 'mana').toLowerCase()}`
        : '';
    const rng = spell.rangeBurn && spell.rangeBurn !== '0'
        ? `${String(spell.rangeBurn).split('/')[0]} de portée`
        : '';

    const asksCd = /\b(delai|cooldown|cd|temps de recharge|recuperation|recharger)\b/.test(qNorm);
    const asksRange = /\b(portee|range|distance|loin)\b/.test(qNorm);
    const asksCost = /\b(mana|cout|coute|energie|ressource)\b/.test(qNorm);
    const asksDetails = /\b(detail|details|detaille|specifi|exactement|precisement|plus d info|comment marche|comment fonctionne|traverse|degat|degats|damage|ratio|effet|effets)\b/.test(qNorm);

    const stats = [];
    if (asksCd || (!asksRange && !asksCost)) {
        if (cd) stats.push(cd);
    }
    if (asksRange || asksDetails) {
        if (rng) stats.push(rng);
    }
    if (asksCost || asksDetails) {
        if (cost) stats.push(cost);
    }
    if (asksCd && !cd) stats.push('aucun délai notable');
    if (asksCost && !cost) stats.push('aucun coût');
    if (asksRange && !rng) stats.push('une portée sur soi ou de zone');

    const statStr = stats.length > 0 ? ` a ${stats.join(', ')}` : '';
    const body = asksDetails
        ? cleanProseEnd(desc, 270)
        : cleanProseEnd(firstSentence, 175);
    return `Son ${keyLabel}, ${spell.name},${statStr} : ${body}`;
}

async function answerChampionMatchup(myChamp, targetChamp, scraper) {
    const myKeys = ['A', 'Z', 'E', 'ultime'];
    const targetKeys = ['A', 'Z', 'E', 'ultime'];
    const mySpells = (myChamp.spells || []).map((sp, i) => ({ key: myKeys[i], sp, ...classifySpellNature(sp) }));
    const targetSpells = (targetChamp.spells || []).map((sp, i) => ({ key: targetKeys[i], sp, ...classifySpellNature(sp) }));

    let matchup = null;
    if (scraper && typeof scraper.getMatchupAnalysis === 'function') {
        try {
            // Fast check (only uses cache or <150ms response, never delays voice!)
            matchup = await Promise.race([
                scraper.getMatchupAnalysis(myChamp.name, targetChamp.name, '').catch(() => null),
                new Promise((resolve) => setTimeout(() => resolve(null), 150))
            ]);
        } catch {
            matchup = null;
        }
    }

    const myCC = mySpells.find(x => x.hasCC);
    const myDash = mySpells.find(x => x.isDashOrLeap);
    const targetDash = targetSpells.find(x => x.isDashOrLeap);
    const targetCC = targetSpells.find(x => x.hasCC);
    const targetThreat = targetCC || targetDash || targetSpells[0];

    let wrPhrase = '';
    if (matchup && !matchup.error && matchup.winRate) {
        const wrNum = parseFloat(String(matchup.winRate).replace('%', ''));
        if (Number.isFinite(wrNum)) {
            if (wrNum >= 52) wrPhrase = ', un matchup favorable pour toi';
            else if (wrNum <= 48) wrPhrase = ', un matchup plutôt difficile';
            else wrPhrase = ', un matchup équilibré';
        }
    }

    const parts = [`Avec ${myChamp.name} contre ${targetChamp.name}${wrPhrase},`];

    if (myCC && targetDash) {
        parts.push(`garde ton ${myCC.sp.name} pour stopper sa ${targetDash.sp.name} dès qu'il saute sur toi.`);
    } else if (myCC && targetThreat) {
        parts.push(`utilise ton ${myCC.sp.name} quand il s'avance pour punir son ${targetThreat.sp.name}.`);
    } else if (targetThreat) {
        const cd = formatCooldownSpoken(targetThreat.sp.cooldownBurn);
        const cdStr = cd ? `, qui a ${cd} de délai,` : '';
        parts.push(`respecte son ${targetThreat.sp.name}${cdStr} et échange dès qu'il est en recharge.`);
    }

    if (myDash && targetCC && targetCC !== targetDash) {
        parts.push(`Garde aussi ${myDash.sp.name} pour sortir de son ${targetCC.sp.name}.`);
    } else if (myDash) {
        parts.push(`Garde ${myDash.sp.name} pour te repositionner.`);
    }

    const myRanged = (myChamp.stats?.attackrange || 0) >= 400;
    const targetMelee = (targetChamp.stats?.attackrange || 0) < 300;
    if (myRanged && targetMelee) {
        parts.push(`Harcèle-le à distance en lane sans le laisser entrer au corps à corps.`);
    }

    return cleanProseEnd(parts.join(' '), 320);
}

function answerChampionCounter(champ) {
    const enemyTips = (champ.enemytips || []).map(s => formatSpokenFrench(stripHtml(s))).filter(Boolean);
    const spells = champ.spells || [];
    const keys = ['A', 'Z', 'E', 'ultime'];
    const ccSpells = spells
        .map((sp, i) => ({ key: keys[i], sp, ...classifySpellNature(sp) }))
        .filter(x => x.hasCC || x.isProjectileOrSkillshot);
    const healKit = /\b(soigne|regene|rend des pv|vol de vie|drain)\b/.test(
        normText((champ.passive?.description || '') + ' ' + spells.map(s => s.description).join(' '))
    );

    const parts = [];
    if (enemyTips.length > 0) {
        parts.push(`Pour contrer ${champ.name} : ${cleanProseEnd(enemyTips[0], 175)}`);
    } else {
        parts.push(`Pour contrer ${champ.name}, punis ses délais dès qu'il dépense ses sorts clés.`);
    }

    if (ccSpells.length > 0) {
        const watch = ccSpells[0];
        const cd = formatCooldownSpoken(watch.sp.cooldownBurn);
        const cdStr = cd ? `, avec ${cd} de délai` : '';
        parts.push(`Surveille surtout son ${watch.key}, ${watch.sp.name}${cdStr}.`);
    }
    if (healKit) {
        parts.push("Pense à prendre un objet anti-heal rapidement s'il se soigne trop.");
    }
    return cleanProseEnd(parts.join(' '), 320);
}

function answerChampionTips(champ) {
    const allyTips = (champ.allytips || []).map(s => formatSpokenFrench(stripHtml(s))).filter(Boolean);
    if (allyTips.length > 0) {
        return `Conseil sur ${champ.name} : ${cleanProseEnd(allyTips[0], 200)}`;
    }
    const spells = champ.spells || [];
    if (spells.length >= 4) {
        return `Pour jouer ${champ.name}, appuie-toi sur son passif ${champ.passive?.name} et enchaîne son A ${spells[0].name}, son Z ${spells[1].name} et son E ${spells[2].name} autour de son ultime ${spells[3].name}.`;
    }
    return `${champ.name} se joue autour de son passif ${champ.passive?.name}.`;
}

function answerChampionQuestion(qNorm, champ) {
    const spells = champ.spells || [];
    const keys = ['A', 'Z', 'E', 'ultime'];
    const wantsOnlySkillshots = /\b(skill\s*shots?|skill\s*shoots?|skil\s*shots?|skill\s*chot+e?s?|skill\s*chaudes?|ce qu il chotte|qu il shott?e?|projectiles?|esquiver|dodge)\b/.test(qNorm);
    const wantsAllSpells = /\b(tous les sorts|liste des sorts|ses sorts|ces sorts|les sorts|ses competences|ces competences|ses attaques|ces attaques|differentes attaques|differents sorts|ses pouvoirs|ces pouvoirs|kit)\b/.test(qNorm);

    if (/\b(passif|passifs|passive|passives|pacif|pasif|pacifique)\b/.test(qNorm)
        || (champ.passive?.name && qNorm.includes(normText(champ.passive.name)))) {
        const pDesc = formatSpokenFrench(stripHtml(champ.passive?.description || ''));
        return `Le passif de ${champ.name}, ${champ.passive?.name} : ${cleanProseEnd(pDesc, 260)}`;
    }

    let specificIdx = -1;
    // Match by spell name first (e.g. "Charme", "Orbe d'illusion")
    for (let i = 0; i < spells.length; i++) {
        const sNorm = normText(spells[i]?.name || '');
        if (sNorm.length >= 4 && new RegExp(`\\b${sNorm.replace(/\s+/g, '\\s+')}\\b`, 'i').test(qNorm)) {
            specificIdx = i;
            break;
        }
    }
    if (specificIdx < 0) {
        if (/\b(r|ulti|ultime|ultimate|new team|ul time|all time|quatrieme sort|4eme sort|4e sort|sort 4)\b/.test(qNorm)) specificIdx = 3;
        else if (/\b(q|kiou|premier sort|1er sort|sort 1|son a|le a|du a|au a|sort a|touche a|sur le a|sur son a)\b/.test(qNorm)) specificIdx = 0;
        else if (/\b(z|w|double v|deuxieme sort|2eme sort|2e sort|sort 2)\b/.test(qNorm)) specificIdx = 1;
        else if (/\b(e|eux|euh|oeuf|oeufs|noeud|sonneux|troisieme sort|3eme sort|3e sort|sort 3)\b/.test(qNorm)
            || (/\b(son|le|du|au)\s+(?:ame|age)\b/.test(qNorm) && !/\bdragon\b/.test(qNorm))) specificIdx = 2;
    }

    if (specificIdx >= 0 && spells[specificIdx]) {
        return summarizeSpellFrench(keys[specificIdx], spells[specificIdx], qNorm, champ.partype);
    }

    if (wantsAllSpells && !wantsOnlySkillshots && spells.length >= 4) {
        return `Les sorts de ${champ.name} sont : son A, ${spells[0].name} ; son Z, ${spells[1].name} ; son E, ${spells[2].name} ; et son ultime, ${spells[3].name}. Demande-moi lequel tu veux en détail.`;
    }

    if (wantsOnlySkillshots || /\bskill\s*shot/.test(qNorm)) {
        const tagged = spells.map((sp, i) => ({ key: keys[i], sp, ...classifySpellNature(sp) }));
        const realSkillshots = tagged.filter(x => x.isProjectileOrSkillshot);
        const ccOrDash = tagged.filter(x => !x.isProjectileOrSkillshot && (x.hasCC || x.isDashOrLeap));

        if (realSkillshots.length === 0) {
            const pick = ccOrDash[0] || tagged[0];
            if (pick) {
                return `${champ.name} n'a pas de skillshot classique à distance, ses sorts sont surtout ciblés ou autour de lui. ${summarizeSpellFrench(pick.key, pick.sp, qNorm, champ.partype)}`;
            }
        }
        const listStr = realSkillshots
            .slice(0, 3)
            .map(x => {
                const cd = formatCooldownSpoken(x.sp.cooldownBurn);
                return `son ${x.key}, ${x.sp.name}${cd ? `, avec ${cd} de délai` : ''}`;
            })
            .join(', et ');
        const mainSpell = realSkillshots.find(x => x.hasCC) || realSkillshots[0];
        const detailNote = mainSpell
            ? ` ${cleanProseEnd(formatSpokenFrench(stripHtml(mainSpell.sp.description)), 160)}`
            : '';
        return cleanProseEnd(`Les principaux skillshots de ${champ.name} sont ${listStr}.${detailNote}`, 330);
    }

    if (/\b(ap ou ad|ad ou ap|degats? magiques?|degats? physiques?|type de degats?|quel genre de degats?|fait mal|combo)\b/.test(qNorm)) {
        const atk = champ.info?.attack || 0;
        const mag = champ.info?.magic || 0;
        const dmgType = mag >= atk + 2 ? 'majoritairement magiques' : (atk >= mag + 2 ? 'majoritairement physiques' : 'mixtes');
        return `${champ.name} inflige des dégâts ${dmgType}. Ses sorts principaux sont ${spells.slice(0, 3).map((sp, i) => `son ${keys[i]} ${sp.name}`).join(', ')}, et son ultime ${spells[3]?.name || ''}.`;
    }

    if (spells.length >= 4) {
        return `${champ.name} a comme passif ${champ.passive?.name}, et ses sorts sont ${spells[0].name}, ${spells[1].name}, ${spells[2].name} et son ultime ${spells[3].name}. Demande un sort précis, ses skillshots, son build ou comment le contrer.`;
    }
    return `${champ.name} — Passif : ${champ.passive?.name}.`;
}

function answerObjectiveOrLiveTimers(qNorm, liveData) {
    const gt = liveData?.gameData?.gameTime || 0;
    const fmt = (rem) => {
        if (rem <= 0) return 'disponible maintenant';
        const m = Math.floor(rem / 60);
        const s = Math.floor(rem % 60);
        return `dans ${m} minute${m > 1 ? 's' : ''} ${s > 0 ? s + ' secondes' : ''}`.trim();
    };
    const asksEffect = /\b(donne|sert|servent|fait|effet|effets|bonus|pourquoi|c est quoi|quoi)\b/.test(qNorm);

    if (/\b(atakhan|atakan|attaquant|a ta corne)\b/.test(qNorm)) {
        const timerStr = gt > 0 && gt < 1200 ? ` Il apparaît ${fmt(1200 - gt)}.` : ' Il apparaît à vingt minutes de jeu du côté où il y a eu le plus d\'action.';
        return `Atakhan est un monstre épique qui offre soit une réanimation temporaire en combat, soit des bonus permanents sur vos monstres épiques et vos pétales de sang.${timerStr}`;
    }
    if (/\b(larve|larves|voidgrub|voidgrubs|horde)\b/.test(qNorm)) {
        const timerStr = gt > 0 ? ` Elles sont ${fmt(480 - gt)}.` : ' Elles apparaissent à 8 minutes de jeu.';
        if (asksEffect) {
            return `Les Larves du Néant donnent des dégâts bruts bonus contre les tours à toute l'équipe et invoquent des mites du Néant pour pousser plus vite.${gt > 0 ? ` En partie : ${fmt(480 - gt)}.` : ''}`;
        }
        return `Les Larves du Néant apparaissent en toplane et renforcent vos dégâts sur les tours.${timerStr}`;
    }
    if (/\b(ancestral|elder)\b/.test(qNorm)) {
        return "Le Dragon Ancestral accorde une brûlure massive sur tous vos sorts et attaques et exécute instantanément les ennemis qui tombent sous 20 % de PV.";
    }
    if (/\b(ame|soul)\b.*\b(drake|dragon)\b|\b(drake|dragon)\b.*\b(ame|soul)\b/.test(qNorm)) {
        return "L'Âme de Dragon se gagne au 4e dragon tué par une équipe : elle octroie un puissant bonus permanent selon l'élément de la carte pour finir la partie.";
    }
    if (/\b(drake|dragon)\b/.test(qNorm)) {
        const timerStr = gt > 0 ? ` Premier spawn ${gt < 300 ? fmt(300 - gt) : 'déjà passé'}.` : ' Il apparaît à 5 minutes, puis toutes les 5 minutes.';
        if (asksEffect) {
            return `Chaque Dragon élémentaire donne un bonus permanent à toute l'équipe (dégâts, résistances, vitesse ou hâte) et le 4e débloque l'Âme de Dragon.${timerStr}`;
        }
        return `Le Dragon offre des bonus permanents d'équipe puis l'Âme au 4e.${timerStr}`;
    }
    if (/\b(heraut|herald)\b/.test(qNorm)) {
        const timerStr = gt > 0 && gt < 900 ? ` Disponible ${fmt(900 - gt)}.` : ' Il apparaît à 15 minutes de jeu.';
        return `Le Héraut de la Faille permet de l'invoquer sur une lane pour charger les tours adverses et leur arracher énormément de PV.${timerStr}`;
    }
    if (/\b(baron|nashor)\b/.test(qNorm)) {
        const timerStr = gt > 0 && gt < 1200 ? ` Disponible ${fmt(1200 - gt)}.` : ' Il apparaît à 20 minutes de jeu.';
        if (asksEffect) {
            return `Le Baron Nashor booste fortement l'AD et l'AP de l'équipe, donne un recall rapide en 4 secondes et renforce les sbires proches pour détruire la base ennemie.${timerStr}`;
        }
        return `Le Baron Nashor renforce vos sbires et votre rappel pour assiéger la base ennemie.${timerStr}`;
    }
    if (/\b(carapateur|scuttle)\b/.test(qNorm)) {
        return "Le Carapateur apparaît en rivière à 2 minutes 55 : il donne de l'or, régénère un peu de vie et place un sanctuaire de vitesse et de vision gratuit devant les objectifs.";
    }
    if (/\b(buff bleu|buff rouge|\bbleu\b|\brouge\b)\b/.test(qNorm) && /\b(buff|jungle|monstre|quoi|sert|donne|apparait|spawn)\b/.test(qNorm)) {
        return "Les buffs Bleu et Rouge apparaissent à 0 minute 55 : le Rouge ralentit et brûle les cibles sur vos attaques, le Bleu redonne du mana et réduit les délais.";
    }
    return null;
}

function answerBeginnerGlossary(qNorm) {
    for (const entry of BEGINNER_GLOSSARY) {
        if (entry.patterns.some((re) => re.test(qNorm))) {
            return formatSpokenFrench(entry.answer);
        }
    }
    return null;
}

const conversationState = {
    lastChampId: null,
    lastAnswer: '',
    updatedAt: 0
};

function isFollowupContextQuestion(qNorm, lastChamp = null) {
    if (lastChamp?.spells?.some(sp => {
        const sNorm = normText(sp?.name || '');
        return sNorm.length >= 4 && new RegExp(`\\b${sNorm.replace(/\s+/g, '\\s+')}\\b`, 'i').test(qNorm);
    })) {
        return true;
    }
    return /\b(son|sa|ses|ces|cet|cette|il|elle|lui|passif|passive|pasif|pacif|pacifique|ultime|ulti|new team|ul time|all time|build|builds|stuff|objets?|items?|runes?|skillshots?|sorts?|spells?|attaques?|coups?|pouvoirs?|competences?|capacites?|delai|cooldown|cd|portee|range|mana|cout|coute|degats?|ratio|counter|contrer|comptez|compter|counte[rz]?|contre lui|contre elle|faiblesse|faiblesses|jouer contre|astuces?|conseils?|oeuf|sonneux|eux|ame)\b/.test(qNorm)
        || /\b(q|z|w|e|r|son a|du a|le a|au a|sort a|touche a)\b/.test(qNorm)
        || /\b(plus de details|detail|details|detaille|specifi|explique mieux|c est a dire|comment ca marche|comment il marche|comment elle marche)\b/.test(qNorm);
}

const TACTICAL_CONCEPT_WITH_CHAMP_RE = /\b(freeze|freez|freezer|frise|friser|frize|friz|geler|gel de vague|slow\s*push|slo\s*push|slob?\s*pu?che?|slow\s*pus|slowpus|slow\s*pouche|fast\s*push|hard\s*push|shove|chove|crash|crasher|pousser la vague|pousse la vague|bounce|rebond|rebondir|cheater\s*recall|cheater\s*back|chite\s*(?:recall|rical|local)|chit(?:er|e)\s*(?:recall|rical|vocal|local)|split\s*push|split\s*pouche|proxy|proxying|proxi|wave\s*management|gerer sa vague|gestion de vague|prio|priore|priorite|kite|kiter|kiting|caite|caiter|kait|orb\s*walk|hit\s*and\s*run|bien quitter|spacing|specing|espacement|tethering|zoning|zoner|zone de danger|dive|daive|deev|diver|r\s*dive|tower\s*dive|tower\s*deev|plonger|trade|trader|treid|echange|gank|ganker|gang|ganguer|contre gank|counter gank|roam|roamer|roaming|rome|roumer|decaler|invade|invader|inveid|avade|peel|piler|pilan\w*\s*(?:fight|fete)|pile\s+en\s+team\s*fight|proteger son carry|engage|engager|initier|all\s*in|oline|wave\s*clear|depush|nettoyer la vague|recall|rical|quand back|tempo de back|rentrer a la base|reset)\b/;

function combineGlossaryWithChampion(glossaryAnswer, targetChamp, myChamp, qNorm) {
    const firstSentence = String(glossaryAnswer || '').split(/(?<=[.!?])\s+/).filter(Boolean)[0] || glossaryAnswer;
    const keys = ['A', 'Z', 'E', 'ultime'];
    const targetSpells = (targetChamp?.spells || []).map((sp, i) => ({ key: keys[i], sp, ...classifySpellNature(sp) }));
    const basicTargetSpells = targetSpells.slice(0, 3);
    const ccSpell = basicTargetSpells.find(x => x.hasCC) || targetSpells.find(x => x.hasCC);
    const dashSpell = basicTargetSpells.find(x => x.isDashOrLeap) || targetSpells.find(x => x.isDashOrLeap);
    const projSpell = basicTargetSpells.find(x => x.isProjectileOrSkillshot) || targetSpells.find(x => x.isProjectileOrSkillshot);

    const explicitlyPlayingAs = /\b(avec|en jouant|quand je joue|pour)\s+/.test(qNorm) && !/\b(contre|face a|vs|versus)\b/.test(qNorm) && !myChamp;
    let champAdvice = '';

    if (myChamp && targetChamp) {
        const mySpells = (myChamp.spells || []).map((sp, i) => ({ key: keys[i], sp, ...classifySpellNature(sp) }));
        const myCC = mySpells.slice(0, 3).find(x => x.hasCC) || mySpells.find(x => x.hasCC);
        if (myCC && dashSpell) {
            champAdvice = `Avec ${myChamp.name} face à ${targetChamp.name}, garde ton ${myCC.key}, ${myCC.sp.name}, s'il tente de casser ça avec son ${dashSpell.key}, ${dashSpell.sp.name}.`;
        } else if (ccSpell) {
            champAdvice = `Avec ${myChamp.name} face à ${targetChamp.name}, surveille toujours son ${ccSpell.key}, ${ccSpell.sp.name}, avant de t'avancer.`;
        } else {
            champAdvice = `Avec ${myChamp.name} face à ${targetChamp.name}, gère la distance et punis dès qu'il utilise ses sorts clés.`;
        }
    } else if (explicitlyPlayingAs && targetChamp) {
        const isRanged = (targetChamp.stats?.attackrange || 0) >= 400;
        if (isRanged) {
            champAdvice = `Avec ${targetChamp.name}, profite de ta portée pour punir l'ennemi dès qu'il s'avance pour contester la vague.`;
        } else if (dashSpell || ccSpell) {
            const sp = ccSpell || dashSpell;
            champAdvice = `Avec ${targetChamp.name}, garde ton ${sp.key}, ${sp.sp.name}, prêt pour punir l'ennemi s'il s'approche trop.`;
        } else {
            champAdvice = `Avec ${targetChamp.name}, reste vigilant sur les délais de tes sorts pour imposer ton rythme sur la lane.`;
        }
    } else if (targetChamp) {
        if (/\b(dive|daive|deev|diver|r\s*dive|tower\s*dive|tower\s*deev|plonger)\b/.test(qNorm) && ccSpell) {
            champAdvice = `Avant de dive ${targetChamp.name}, attends absolument qu'il dépense son ${ccSpell.key}, ${ccSpell.sp.name}, sous peine de te faire bloquer sous sa tour.`;
        } else if (/\b(kite|kiter|kiting|caite|caiter|kait|orb\s*walk|hit\s*and\s*run|bien quitter|spacing|specing|espacement|tethering)\b/.test(qNorm) && (dashSpell || ccSpell)) {
            if (dashSpell && ccSpell && dashSpell !== ccSpell) {
                champAdvice = `Face à ${targetChamp.name}, garde tes distances pour ne pas subir son saut avec ${dashSpell.sp.name} ni l'effet de ${ccSpell.sp.name}.`;
            } else {
                const sp = dashSpell || ccSpell;
                champAdvice = `Face à ${targetChamp.name}, reste hors de portée de son ${sp.key}, ${sp.sp.name}, dès qu'il est disponible.`;
            }
        } else if (dashSpell && ccSpell && dashSpell !== ccSpell) {
            champAdvice = `Face à ${targetChamp.name}, surveille son saut avec son ${dashSpell.key}, ${dashSpell.sp.name}, et ne t'expose pas tant que son ${ccSpell.key}, ${ccSpell.sp.name}, est disponible.`;
        } else if (ccSpell) {
            champAdvice = `Face à ${targetChamp.name}, respecte la portée de son ${ccSpell.key}, ${ccSpell.sp.name}, et joue plus avancé dès qu'il l'a manqué.`;
        } else if (dashSpell) {
            champAdvice = `Face à ${targetChamp.name}, reste prêt à réagir s'il engage sur toi avec son ${dashSpell.key}, ${dashSpell.sp.name}.`;
        } else if (projSpell) {
            champAdvice = `Face à ${targetChamp.name}, utilise tes sbires ou décale latéralement pour esquiver son ${projSpell.key}, ${projSpell.sp.name}.`;
        } else {
            champAdvice = `Face à ${targetChamp.name}, attends qu'il dépense ses sorts principaux sur la vague avant de t'avancer.`;
        }
    }

    return cleanProseEnd(`${firstSentence} ${champAdvice}`.trim(), 360);
}

function splitCompoundQuestions(rawQ) {
    const clean = String(rawQ || '').replace(/\s+/g, ' ').trim();
    if (!clean || /\b(ad et ap|ap et ad|build.*et.*runes|runes.*et.*build)\b/i.test(clean)) return [clean];

    // Split multiple spoken questions in one turn across ?, ., !, pauses, and French question conjunctions
    const splitRe = /(?:[.!?]+\s+|,\s*(?:et\s+puis|et\s+aussi|puis|ensuite|sinon|d[' ]ailleurs)\s+|,\s*(?=(?:c[' ]est\s+quoi|qu[' ]est[- ]ce|quel(?:le)?s?\b|comment\b|combien\b|pourquoi\b|est[- ]ce\b|son\s+(?:a|z|e|r|q|w|passif|ultime|ulti)\b))|\s+(?:et\s+puis|et\s+aussi|puis|ensuite|sinon|d[' ]ailleurs)\s+|,?\s+et\s+(?=(?:(?:de|du|des|sur|pour|contre|face\s+a)\s+)?(?:c[' ]est|qu[' ]est|quel(?:le)?s?|comment|combien|pourquoi|quand|est[- ]ce|dis[- ]moi|explique|donne|parle|que\s+fait|son\s+(?:a|z|e|r|q|w|passif|ultime|ulti|delai|build|age|ame)|ses\s+(?:sorts|skillshots|attaques)|(?:un|une|le|la|l[' ]|les)\s+(?:freeze|slow\s*push|fast\s*push|split\s*push|crash|bounce|cheater|proxy|prio|kite|spacing|zoning|dive|trade|gank|roam|invade|peel|engage|poke|burst|dragon|drake|baron|nashor|heraut|larves|atakhan))))/i;
    const rawParts = clean.split(splitRe).map(p => p.replace(/^[?\s,;:.!-]+|[,\s;:.!-]+$/g, '').trim()).filter(Boolean);
    const valid = rawParts.filter(p => normText(p).replace(/[^a-z0-9\s]/g, '').trim().length >= 4);
    if (valid.length <= 1) return [clean];
    return valid.slice(0, 3);
}

async function askSingleLolQuestion({ question, scraper, liveApi, settings = {} }) {
    const rawQ = String(question || '').trim();
    const qNorm = normText(rawQ);
    if (!qNorm || qNorm.length < 2) {
        return { ok: false, inScope: false, answer: 'Je n\'ai pas bien entendu votre question sur League of Legends.' };
    }

    if (/^(merci( beaucoup)?( oracle)?|c est tout|c est bon( merci)?|parfait merci|au revoir|a plus|bonne game|nickel merci)[!.]*$/i.test(qNorm)) {
        return {
            ok: true,
            inScope: true,
            endConversation: true,
            answer: 'Avec plaisir ! Bonne partie, dis Oracle si tu as besoin d\'autre chose.'
        };
    }

    if (/\b(repete|repeter|redis|pas compris)\b/.test(qNorm) && conversationState.lastAnswer && (Date.now() - conversationState.updatedAt < 120000)) {
        return { ok: true, inScope: true, answer: conversationState.lastAnswer };
    }

    const needsLiveCheck = /\b(mon|ma|moi|je|actuel|partie|ennemi|ennemis|adverse|adversaire|face|drake|dragon|baron|nashor|heraut|herald|larves|voidgrub)\b/.test(qNorm);
    const [champsById, liveData] = await Promise.all([
        getChampionFullData(scraper).catch(() => ({})),
        needsLiveCheck ? fetchLiveGameSafe(liveApi, 220) : Promise.resolve(null)
    ]);

    const foundHits = findAllChampionsInQuery(qNorm, champsById);
    const matchupPair = parseMatchupQuery(qNorm, foundHits);
    const explicitChamp = foundHits[0]?.champ || null;
    const contextValid = conversationState.lastChampId && (Date.now() - conversationState.updatedAt < 120000);
    const lastChampObj = contextValid ? (champsById[conversationState.lastChampId] || null) : null;
    const contextChamp = (!explicitChamp && lastChampObj && isFollowupContextQuestion(qNorm, lastChampObj))
        ? lastChampObj
        : null;
    const champ = matchupPair?.targetChamp || explicitChamp || contextChamp;

    const objectiveAnswer = answerObjectiveOrLiveTimers(qNorm, liveData);
    const glossaryAnswer = answerBeginnerGlossary(qNorm);
    const hasAliasMention = Object.keys(CHAMP_ALIASES).some(alias => new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i').test(qNorm));
    const hasKeyword = Array.from(LOL_KEYWORDS).some(kw => new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'i').test(qNorm))
        || /\b(skill\s*shots?|skill\s*shoots?|skil\s*shots?|skill\s*chot+e?s?|skill\s*chaudes?|qu il shott?e?|wave\s*clear|tower\s*dive|tower\s*deev|r\s*dive|one\s*shot|slob?\s*pu?che?|slow\s*pus|face\s*check|fast\s*check|fash\s*cheque|fasth?eque|chite\s*(?:recall|local)|chit(?:er|e)\s*(?:vocal|local)|a\s+ta\s+corne|pilan\w*\s*(?:fight|fete)|pile\s+en\s+team\s*fight|bien\s+quitter)\b/i.test(qNorm);
    const hasLiveIntent = Boolean(liveData?.activePlayer?.championName && /\b(mon|ma|moi|je|actuel|partie|ennemi|ennemis|adverse|adversaire|face)\b/.test(qNorm));
    const inScope = Boolean(champ || hasAliasMention || objectiveAnswer || glossaryAnswer || hasKeyword || hasLiveIntent);

    if (!inScope) {
        return {
            ok: true,
            inScope: false,
            answer: 'Je réponds uniquement aux questions sur League of Legends.'
        };
    }

    // Optional Gemini Coach (when API key is provided in settings or env)
    const apiKey = settings?.geminiApiKey || process.env.GEMINI_API_KEY || '';
    if (apiKey) {
        try {
            const { GoogleGenerativeAI } = require('@google/generative-ai');
            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
            const champContext = champ
                ? `Champion ciblé (${champ.name}): Passif=${champ.passive?.name}; ` +
                (champ.spells || []).map((sp, i) => `${['Q', 'W', 'E', 'R'][i]}(${sp.name}, CD:${sp.cooldownBurn}, Portée:${sp.rangeBurn}): ${stripHtml(sp.description)}`).join(' | ')
                : '';
            const liveContext = liveData?.activePlayer
                ? `En partie live à ${Math.floor((liveData.gameData?.gameTime || 0) / 60)}m avec ${liveData.activePlayer.championName}. Ennemis: ${(liveData.allPlayers || []).filter(p => p.team !== liveData.allPlayers.find(x => x.championName === liveData.activePlayer.championName)?.team).map(p => p.championName).join(', ')}.`
                : '';
            const prompt = `Tu es Oracle, un coach vocal League of Legends intégré en jeu.\nRègles strictes: 1) Réponds UNIQUEMENT à propos de League of Legends. 2) 2 à 3 phrases courtes maximum, claires pour une lecture à voix haute, sans markdown ni astérisques.\n${champContext}\n${liveContext}\nQuestion: ${rawQ}`;
            const result = await model.generateContent(prompt);
            const txt = result?.response?.text?.()?.trim();
            if (txt) {
                const cleaned = stripHtml(txt).replace(/\*/g, '');
                if (champ) conversationState.lastChampId = champ.id;
                conversationState.lastAnswer = cleaned;
                conversationState.updatedAt = Date.now();
                return { ok: true, inScope: true, answer: cleaned };
            }
        } catch (e) {
            console.warn('[VoiceQA] Gemini fallback to local LoL engine:', e.message);
        }
    }

    const rememberAndReturn = (answerText, champUsed = null) => {
        if (champUsed?.id) conversationState.lastChampId = champUsed.id;
        conversationState.lastAnswer = answerText;
        conversationState.updatedAt = Date.now();
        return { ok: true, inScope: true, answer: answerText };
    };

    // Priority 1: Tactical LoL concept combined with explicit champion context (e.g. "comment freeze une lane face a Jax")
    const isBuildQuery = /\b(build|builds|bille|bild|bilde|stuff|stuf|item|objet|objets|rune|runes|anti.?heal)\b/.test(qNorm);
    const asksSpecificSpell = /\b(passif|passifs|passive|passives|pacif|pasif|pacifique|sort|sorts|sorte|sortes|competence|competences|skill\s*shots?|skill\s*shoots?|skil\s*shots?|skill\s*chot+e?s?|skill\s*chaudes?|qu il shott?e?|ultime|ulti|son a|son z|son e|son r|son q|delai|cooldown)\b/.test(qNorm);
    const activeChamp = (matchupPair && isBuildQuery) ? matchupPair.myChamp : champ;
    const hasTacticalChampRef = Boolean(explicitChamp || matchupPair || (contextChamp && /\b(lui|elle|contre lui|contre elle|face a lui|face a elle)\b/.test(qNorm)));
    if (glossaryAnswer && activeChamp && hasTacticalChampRef && !isBuildQuery && !asksSpecificSpell && TACTICAL_CONCEPT_WITH_CHAMP_RE.test(qNorm)) {
        const comboTarget = matchupPair?.targetChamp || activeChamp;
        const comboMine = matchupPair?.myChamp || null;
        return rememberAndReturn(combineGlossaryWithChampion(glossaryAnswer, comboTarget, comboMine, qNorm), comboTarget);
    }

    // Priority 2: Specific champion / 2-champion matchup question or follow-up
    if (matchupPair && !isBuildQuery) {
        const matchupReply = await answerChampionMatchup(matchupPair.myChamp, matchupPair.targetChamp, scraper);
        return rememberAndReturn(matchupReply, matchupPair.targetChamp);
    }

    if (activeChamp) {
        if (isBuildQuery) {
            try {
                if (scraper && typeof scraper.getChampionBuild === 'function') {
                    const [b, frMaps, ddMaps] = await Promise.all([
                        scraper.getChampionBuild(activeChamp.name, '', 'kr', 'emerald_plus'),
                        getFrenchItemAndRuneMaps(scraper).catch(() => ({ itemMap: {}, runeMap: {} })),
                        scraper.getDDragonMaps().catch(() => null)
                    ]);
                    if (b && !b.error) {
                        const resolveItem = (id) => frMaps.itemMap?.[String(id)] || `objet ${id}`;
                        const bestWr = b.items?.situationalBuilds?.find(x => x.key === 'best_wr');
                        const rawIds = bestWr?.coreIds?.length ? bestWr.coreIds : (b.items?.core || []);
                        const bestNames = rawIds.slice(0, 3).map(resolveItem).join(', ');
                        const primaryRuneId = String(b.runes?.active?.[0] || '');
                        const runeObj = ddMaps?.runeMap?.[primaryRuneId];
                        const primaryRune = frMaps.runeMap?.[primaryRuneId]
                            || (typeof runeObj === 'string' ? runeObj : runeObj?.name)
                            || 'la rune clé principale';
                        const wrNum = parseFloat(String(bestWr?.winRate || bestWr?.wr || '').replace('%', ''));
                        const wrPhrase = Number.isFinite(wrNum) ? `, avec environ ${Math.round(wrNum)} pour cent de victoire` : '';
                        return rememberAndReturn(`Le meilleur build pour ${activeChamp.name} passe par ${bestNames}, avec la rune ${primaryRune}${wrPhrase}.`, activeChamp);
                    }
                }
            } catch { }
            const atk = activeChamp.info?.attack || 0;
            const mag = activeChamp.info?.magic || 0;
            const style = mag >= atk + 2 ? 'de la puissance (AP) et hâte de compétence' : (atk >= mag + 2 ? 'des dégâts d\'attaque (AD)' : 'des dégâts mixtes');
            return rememberAndReturn(`Les stats live de build pour ${activeChamp.name} sont indisponibles à l'instant ; oriente ton build vers ${style}.`, activeChamp);
        }
        if (/\b(counter|contrer|comptez|compter|compte|countez|counte|conter|contez|canter|kunter|kounter|cunter|contraher|jouer contre|jouer face a|battre|faiblesse|faiblesses|point faible|astuce contre|comment gerer)\b/.test(qNorm)
            || /\b(contre|face a)\b/.test(qNorm) && !/\b(a quoi|comment ca marche)\b/.test(qNorm)) {
            return rememberAndReturn(answerChampionCounter(activeChamp), activeChamp);
        }
        if (/\b(comment jouer|conseil|conseils|astuce|astuces)\b/.test(qNorm)) {
            return rememberAndReturn(answerChampionTips(activeChamp), activeChamp);
        }
        return rememberAndReturn(answerChampionQuestion(qNorm, activeChamp), activeChamp);
    }

    // Priority 2: Objectives & live timers
    if (objectiveAnswer) {
        return rememberAndReturn(objectiveAnswer);
    }

    // Priority 3: Beginner LoL Glossary (stats, waves, vision, summoners, roles)
    if (glossaryAnswer) {
        return rememberAndReturn(glossaryAnswer);
    }

    // Priority 4: Live match player & enemy lookup
    if (liveData?.activePlayer?.championName && /\b(mon|ma|moi|je|actuel|partie|ennemi|ennemis|adverse|adversaire|face)\b/.test(qNorm)) {
        const myName = liveData.activePlayer.championName;
        const myPlayer = (liveData.allPlayers || []).find(x => x.championName === myName);
        if (/\b(ennemi|ennemis|adverse|adversaires|contre qui|en face)\b/.test(qNorm) && myPlayer) {
            const enemies = (liveData.allPlayers || []).filter(p => p.team !== myPlayer.team).map(p => p.championName);
            if (enemies.length > 0) {
                return rememberAndReturn(`Tes adversaires dans cette partie sont : ${enemies.join(', ')}. Demande-moi comment en counter un en particulier.`);
            }
        }
        const myChamp = findChampionInQuery(normText(myName), champsById);
        if (myChamp && /\b(sort|sorts|sorte|sortes|skillshot|skillshots|passif|passive|pasif|pacif|pacifique|ultime|ulti|conseil)\b/.test(qNorm)) {
            return rememberAndReturn(answerChampionQuestion(qNorm, myChamp), myChamp);
        }
        const mins = Math.floor((liveData.gameData?.gameTime || 0) / 60);
        return rememberAndReturn(
            `Vous jouez actuellement ${myName} à ${mins} minutes de jeu. Demandez-moi le build, comment counter un ennemi, un timer d'objectif ou un terme de jeu.`,
            myChamp
        );
    }

    return {
        ok: true,
        inScope: true,
        answer: 'Précisez un champion (sorts, build, counter), un objectif (dragon, baron, larves) ou un terme LoL comme freeze, létalité ou anti-heal.'
    };
}

async function askLolAssistant({ question, scraper, liveApi, settings = {} }) {
    const rawQ = String(question || '').trim();
    const parts = splitCompoundQuestions(rawQ);
    if (parts.length <= 1) {
        return await askSingleLolQuestion({ question: rawQ, scraper, liveApi, settings });
    }

    const answers = [];
    let endConversation = false;
    for (const part of parts) {
        const res = await askSingleLolQuestion({ question: part, scraper, liveApi, settings });
        if (res?.endConversation) endConversation = true;
        if (res?.ok && res?.inScope && res?.answer) {
            const clipped = cleanProseEnd(res.answer, 295);
            if (clipped && !answers.includes(clipped)) {
                answers.push(clipped);
            }
        }
    }

    if (answers.length === 0) {
        return {
            ok: true,
            inScope: false,
            answer: 'Je réponds uniquement aux questions sur League of Legends.'
        };
    }

    const combined = cleanProseEnd(
        answers.length > 1 ? `${answers[0]} Ensuite, ${answers.slice(1).join(' ')}` : answers[0],
        680
    );
    conversationState.lastAnswer = combined;
    conversationState.updatedAt = Date.now();
    return {
        ok: true,
        inScope: true,
        endConversation,
        answer: combined
    };
}

const { execFile } = require('child_process');

const persistentEdge = {
    client: null,
    voiceName: null,
    lastUsedAt: 0,
    warmedVoice: null,
    warmPromise: null
};

function resolveVoicePreset(settings = {}) {
    const rawPreset = String(settings?.voiceTtsPreset || 'edge:fr-FR-DeniseNeural');
    if (rawPreset === 'edge:fr-FR-HenriNeural' || rawPreset === 'edge:fr-FR-RemyMultilingualNeural') {
        return 'fr-FR-HenriNeural';
    }
    if (rawPreset === 'edge:fr-FR-EloiseNeural') {
        return 'fr-FR-EloiseNeural';
    }
    return 'fr-FR-DeniseNeural';
}

function resetPersistentEdgeClient(expectedClient = null) {
    if (persistentEdge.client && (!expectedClient || persistentEdge.client === expectedClient)) {
        try { persistentEdge.client.close(); } catch { }
        persistentEdge.client = null;
        persistentEdge.voiceName = null;
        persistentEdge.warmedVoice = null;
    }
}

async function getEdgeClient(voiceName, forceNew = false) {
    const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
    const stale = Date.now() - persistentEdge.lastUsedAt > 240000;
    const wsOpen = persistentEdge.client?._ws?.readyState === 1;
    if (forceNew || !persistentEdge.client || persistentEdge.voiceName !== voiceName || !wsOpen || stale) {
        resetPersistentEdgeClient();
        const client = new MsEdgeTTS({ connectionTimeoutMs: 4000, synthesisTimeoutMs: 7500 });
        await client.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
        persistentEdge.client = client;
        persistentEdge.voiceName = voiceName;
        persistentEdge.lastUsedAt = Date.now();
    }
    return persistentEdge.client;
}

async function streamWithEdgeClient(client, cleanText) {
    const { audioStream } = client.toStream(cleanText);
    const chunks = [];
    for await (const chunk of audioStream) {
        chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);
    if (buf.length < 128) throw new Error('Flux Edge TTS vide');
    persistentEdge.lastUsedAt = Date.now();
    persistentEdge.warmedVoice = persistentEdge.voiceName;
    return { ok: true, audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg' };
}

async function synthesizeEdgeNeuralMp3(cleanText, voiceName = 'fr-FR-DeniseNeural') {
    const hadCachedClient = Boolean(persistentEdge.client);
    let activeClient = null;
    try {
        activeClient = await getEdgeClient(voiceName, false);
        return await streamWithEdgeClient(activeClient, cleanText);
    } catch (err) {
        resetPersistentEdgeClient(activeClient);
        const isTimeout = /timed out/i.test(err?.message || '');
        if (!hadCachedClient || isTimeout) throw err;
        // One quick reconnect only when a previously open socket dropped fast
        const freshClient = await getEdgeClient(voiceName, true);
        return await streamWithEdgeClient(freshClient, cleanText);
    }
}

async function warmVoiceEngine(scraper, settings = {}) {
    const voiceName = resolveVoicePreset(settings);
    const alreadyWarm = persistentEdge.warmedVoice === voiceName
        && persistentEdge.client?._ws?.readyState === 1
        && (Date.now() - persistentEdge.lastUsedAt < 150000);
    if (alreadyWarm && championFullCache && frItemMapCache) return;
    if (persistentEdge.warmPromise) return persistentEdge.warmPromise;

    persistentEdge.warmPromise = (async () => {
        try {
            await Promise.all([
                getChampionFullData(scraper).catch(() => null),
                getFrenchItemAndRuneMaps(scraper).catch(() => null),
                alreadyWarm
                    ? Promise.resolve()
                    : synthesizeEdgeNeuralMp3('Prêt.', voiceName).catch(() => null)
            ]);
        } finally {
            persistentEdge.warmPromise = null;
        }
    })();
    return persistentEdge.warmPromise;
}

function synthesizeWinRtFallbackWav(clean, preferMale = false) {
    return new Promise((resolve) => {
        const textB64 = Buffer.from(clean, 'utf8').toString('base64');
        const targetGender = preferMale ? 'Male' : 'Female';
        const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
Function AwaitOp($op, $type) {
  $m = $asTaskGeneric.MakeGenericMethod($type)
  $t = $m.Invoke($null, @($op))
  $t.Wait(-1) | Out-Null
  return $t.Result
}
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType=WindowsRuntime] | Out-Null
$synth = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
$allVoices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
$fr = $allVoices | Where-Object { $_.Language -like 'fr*' -and $_.Gender -eq '${targetGender}' } | Select-Object -First 1
if (-not $fr) { $fr = $allVoices | Where-Object { $_.Language -like 'fr*' } | Select-Object -First 1 }
if ($fr) { $synth.Voice = $fr }
$txt = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:ORACLE_TTS_TEXT_B64))
$stream = AwaitOp ($synth.SynthesizeTextToStreamAsync($txt)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$size = [uint32]$stream.Size
$reader = [Windows.Storage.Streams.DataReader]::new($stream.GetInputStreamAt(0))
AwaitOp ($reader.LoadAsync($size)) ([uint32]) | Out-Null
$buf = New-Object byte[] $size
$reader.ReadBytes($buf)
[Console]::Write([Convert]::ToBase64String($buf))
`;
        const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
            env: { ...process.env, ORACLE_TTS_TEXT_B64: textB64 },
            timeout: 8000,
            maxBuffer: 8 * 1024 * 1024,
            windowsHide: true
        }, (err, stdout) => {
            if (err || !stdout || stdout.length < 32) {
                return resolve({ ok: false, error: err?.message || 'Synthèse TTS échouée' });
            }
            const b64 = stdout.trim();
            return resolve({ ok: true, audioBase64: b64, wavBase64: b64, mimeType: 'audio/wav' });
        });
    });
}

async function streamFrenchSpeechMp3(rawText, settings = {}, { onChunk, isCancelled } = {}) {
    const clean = formatSpokenFrench(stripHtml(rawText)).replace(/[\r\n]+/g, ' ').slice(0, 900).trim();
    if (!clean) return { ok: false, error: 'Texte vide' };
    const voiceName = resolveVoicePreset(settings);

    let activeClient = null;
    const runStream = async (forceNew) => {
        const client = await getEdgeClient(voiceName, forceNew);
        activeClient = client;
        const { audioStream } = client.toStream(clean);
        let total = 0;
        for await (const chunk of audioStream) {
            if (typeof isCancelled === 'function' && isCancelled()) return { ok: false, cancelled: true };
            const u8 = Buffer.isBuffer(chunk) ? new Uint8Array(chunk) : new Uint8Array(chunk);
            if (u8.byteLength > 0) {
                total += u8.byteLength;
                if (typeof onChunk === 'function') onChunk(u8);
            }
        }
        if (total < 128) throw new Error('Flux Edge TTS vide');
        persistentEdge.lastUsedAt = Date.now();
        persistentEdge.warmedVoice = persistentEdge.voiceName;
        return { ok: true };
    };

    const hadCached = Boolean(persistentEdge.client);
    try {
        return await runStream(false);
    } catch (err) {
        resetPersistentEdgeClient(activeClient);
        if (!hadCached || /timed out/i.test(err?.message || '')) throw err;
        return await runStream(true);
    }
}

async function synthesizeFrenchSpeechWav(rawText, settings = {}) {
    const clean = formatSpokenFrench(stripHtml(rawText)).replace(/[\r\n]+/g, ' ').slice(0, 900).trim();
    if (!clean) return { ok: false, error: 'Texte vide' };

    const voiceName = resolveVoicePreset(settings);
    const preferMale = voiceName === 'fr-FR-HenriNeural';

    try {
        return await synthesizeEdgeNeuralMp3(clean, voiceName);
    } catch (err) {
        console.warn('[VoiceTTS] Edge TTS failed, using WinRT fallback:', err?.message || err);
    }

    return await synthesizeWinRtFallbackWav(clean, preferMale);
}

async function getVoiceChampionNames(scraper) {
    const champs = await getChampionFullData(scraper).catch(() => ({}));
    return Object.values(champs || {}).map(c => c?.name).filter(Boolean);
}

module.exports = { askLolAssistant, synthesizeFrenchSpeechWav, streamFrenchSpeechMp3, warmVoiceEngine, getVoiceChampionNames };
