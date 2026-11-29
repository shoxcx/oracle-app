const axios = require('axios');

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
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const LOL_KEYWORDS = new Set([
    'lol', 'league', 'champion', 'perso', 'skillshot', 'skillshots', 'sort', 'sorts',
    'competence', 'competences', 'passif', 'passive', 'ulti', 'ultime', 'cooldown',
    'delai', 'portee', 'range', 'degat', 'degats', 'ratio', 'mana', 'energie',
    'esquiver', 'dodge', 'dash', 'cc', 'stun', 'etourdi', 'enracine', 'root', 'slow',
    'ralentit', 'bouclier', 'shield', 'soin', 'heal', 'antiheal', 'anti heal',
    'build', 'stuff', 'objet', 'objets', 'item', 'items', 'botte', 'bottes', 'rune',
    'runes', 'maitrise', 'summoner', 'flash', 'smite', 'chatiment', 'ignite',
    'embrasement', 'tp', 'teleport', 'purge', 'cleanse', 'barriere', 'fatigue',
    'matchup', 'counter', 'contre', 'lane', 'top', 'jungle', 'jgl', 'mid', 'adc',
    'bot', 'support', 'sup', 'drake', 'dragon', 'baron', 'nashor', 'heraut', 'herald',
    'larves', 'larve', 'voidgrub', 'voidgrubs', 'carapateur', 'scuttle', 'gromp',
    'krugs', 'raptors', 'wolves', 'loups', 'bleu', 'rouge', 'buff', 'sbire', 'sbires',
    'cs', 'wave', 'vague', 'freeze', 'slowpush', 'push', 'tower', 'tourelle', 'plaque',
    'plaques', 'ward', 'balise', 'vision', 'pink', 'gank', 'roam', 'teamfight', 'kda',
    'lp', 'elo', 'ranked', 'classe', 'classee', 'aram', 'nexus', 'inhibiteur'
]);

const CHAMP_ALIASES = {
    mf: 'MissFortune',
    gp: 'Gangplank',
    tf: 'TwistedFate',
    tk: 'TahmKench',
    ww: 'Warwick',
    yi: 'MasterYi',
    'maitre yi': 'MasterYi',
    'lee sin': 'LeeSin',
    'xin zhao': 'XinZhao',
    'jarvan': 'JarvanIV',
    'j4': 'JarvanIV',
    'mundo': 'DrMundo',
    'dr mundo': 'DrMundo',
    'as': 'AurelionSol',
    'aurelion': 'AurelionSol',
    'ksante': 'KSante',
    'k sante': 'KSante',
    'khazix': 'Khazix',
    'kha zix': 'Khazix',
    'kaisa': 'Kaisa',
    'kai sa': 'Kaisa',
    'velkoz': 'Velkoz',
    'cho gath': 'Chogath',
    'chogath': 'Chogath',
    'kog maw': 'KogMaw',
    'rek sai': 'RekSai',
    'bel veth': 'Belveth',
    'nunu': 'Nunu',
    'renata': 'Renata',
    'wukong': 'MonkeyKing',
    'eve': 'Evelynn',
    'morg': 'Morgana',
    'blitz': 'Blitzcrank',
    'cait': 'Caitlyn',
    'ez': 'Ezreal',
    'kass': 'Kassadin',
    'kata': 'Katarina',
    'lb': 'Leblanc',
    'morde': 'Mordekaiser',
    'malph': 'Malphite',
    'naut': 'Nautilus',
    'panth': 'Pantheon',
    'renek': 'Renekton',
    'sej': 'Sejuani',
    'trist': 'Tristana',
    'vlad': 'Vladimir',
    'voli': 'Volibear',
    'yas': 'Yasuo',
    'zilean': 'Zilean',
    'jacks': 'Jax'
};

async function getChampionFullData(scraper) {
    const now = Date.now();
    if (championFullCache && now - championFullFetchedAt < 3600 * 1000) {
        return championFullCache;
    }
    const patchInfo = await scraper.getLatestPatch().catch(() => ({ version: '16.23.1' }));
    const ver = patchInfo?.version || '16.23.1';
    const url = `https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/championFull.json`;
    const res = await axios.get(url, { timeout: 8000 });
    if (res?.data?.data) {
        championFullCache = res.data.data;
        championFullFetchedAt = now;
    }
    return championFullCache || {};
}

async function getFrenchItemAndRuneMaps(scraper) {
    const now = Date.now();
    if (frItemMapCache && frRuneMapCache && now - frDictFetchedAt < 3600 * 1000) {
        return { itemMap: frItemMapCache, runeMap: frRuneMapCache };
    }
    const patchInfo = await scraper.getLatestPatch().catch(() => ({ version: '16.23.1' }));
    const ver = patchInfo?.version || '16.23.1';
    const [itemsRes, runesRes] = await Promise.all([
        axios.get(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/item.json`, { timeout: 8000 }).catch(() => null),
        axios.get(`https://ddragon.leagueoflegends.com/cdn/${ver}/data/fr_FR/runesReforged.json`, { timeout: 8000 }).catch(() => null)
    ]);

    const itemMap = {};
    const itemsData = itemsRes?.data?.data || {};
    for (const [id, obj] of Object.entries(itemsData)) {
        if (obj?.name) itemMap[String(id)] = stripHtml(obj.name);
    }

    const runeMap = {};
    const trees = Array.isArray(runesRes?.data) ? runesRes.data : [];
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
    frDictFetchedAt = now;
    return { itemMap: frItemMapCache || {}, runeMap: frRuneMapCache || {} };
}

function findChampionInQuery(qNorm, champsById) {
    const entries = Object.values(champsById || {});
    for (const [alias, id] of Object.entries(CHAMP_ALIASES)) {
        const re = new RegExp(`\\b${alias.replace(/\s+/g, '\\s+')}\\b`, 'i');
        if (re.test(qNorm) && champsById[id]) return champsById[id];
    }
    // Sort longest names first so "Aurelion Sol" wins before shorter tokens
    const sorted = [...entries].sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));
    for (const c of sorted) {
        const nName = normText(c.name);
        const nId = normText(c.id);
        if (nName.length >= 2 && new RegExp(`\\b${nName.replace(/\s+/g, '\\s+')}\\b`, 'i').test(qNorm)) return c;
        if (nId.length >= 2 && new RegExp(`\\b${nId}\\b`, 'i').test(qNorm)) return c;
    }
    return null;
}

function classifySpellNature(spell) {
    const d = normText(spell.description);
    const rng = parseInt(String(spell.rangeBurn || '0').split('/')[0], 10) || 0;
    const isProjectileOrSkillshot =
        /\b(tire|lance|envoie|projette une|ligne droite|premie?re? cible touche|dans une direction|zone ciblee|sur une zone|cercle|cone|beam|rayon)\b/.test(d)
        && rng >= 350;
    const isDashOrLeap = /\b(bondit|saute|rue|fonce|se teleporte|dash)\b/.test(d);
    const hasCC = /\b(etourdit|enracine|immobilise|projette en l air|renverse|charme|peur|terrifie|attire|grappin|silence|ralentit|repousse)\b/.test(d);
    return { isProjectileOrSkillshot, isDashOrLeap, hasCC, rng };
}

function summarizeSpellFrench(keyLabel, spell) {
    const desc = stripHtml(spell.description);
    const firstSentence = desc.split(/(?<=[.!?])\s+/)[0] || desc;
    const cd = spell.cooldownBurn && spell.cooldownBurn !== '0' ? ` (délai ${spell.cooldownBurn} s)` : '';
    const trimmed = firstSentence.length > 155 ? `${firstSentence.slice(0, 152)}...` : firstSentence;
    return `${keyLabel} (${spell.name})${cd} : ${trimmed}`;
}

function answerChampionQuestion(qNorm, champ) {
    const spells = champ.spells || [];
    const keys = ['A (Q)', 'Z (W)', 'E', 'R (Ultime)'];
    const wantsSkillshots = /\b(skillshot|skillshots|esquiver|dodge|sort|sorts|touche|touches|competence|competences|kit)\b/.test(qNorm);

    // Specific spell requested (Q/A, Z/W, E, R/ulti)
    let specificIdx = -1;
    if (/\b(passif|passive)\b/.test(qNorm)) {
        const pDesc = stripHtml(champ.passive?.description || '');
        const pFirst = pDesc.split(/(?<=[.!?])\s+/)[0] || pDesc;
        return `Passif de ${champ.name} (${champ.passive?.name}) : ${pFirst}`;
    }
    if (/\b(r|ulti|ultime)\b/.test(qNorm)) specificIdx = 3;
    else if (/\b(a|q)\b/.test(qNorm) && !/\ba un\b/.test(qNorm)) specificIdx = 0;
    else if (/\b(z|w)\b/.test(qNorm)) specificIdx = 1;
    else if (/\be\b/.test(qNorm) && !/\b(de|le|ce|se|ne|me|te|que|en|et|est)\b/.test(qNorm)) specificIdx = 2;

    if (specificIdx >= 0 && spells[specificIdx] && !wantsSkillshots) {
        return summarizeSpellFrench(keys[specificIdx], spells[specificIdx]);
    }

    if (wantsSkillshots || /\bskill\s*shot/.test(qNorm)) {
        const tagged = spells.map((sp, i) => ({ key: keys[i], sp, ...classifySpellNature(sp) }));
        const realSkillshots = tagged.filter(x => x.isProjectileOrSkillshot);
        const ccOrDash = tagged.filter(x => !x.isProjectileOrSkillshot && (x.hasCC || x.isDashOrLeap));

        if (realSkillshots.length === 0) {
            const highlights = (ccOrDash.length > 0 ? ccOrDash : tagged.slice(0, 2))
                .map(x => summarizeSpellFrench(x.key, x.sp))
                .join(' ');
            return `${champ.name} n'a aucun skillshot de projectile classique à distance : ses sorts sont ciblés ou autour de lui. À surveiller en priorité : ${highlights}`;
        }
        const listStr = realSkillshots
            .map(x => {
                const cd = x.sp.cooldownBurn ? ` (${x.sp.cooldownBurn} s` + (x.rng > 0 ? `, portée ${x.rng}` : '') + ')' : '';
                const first = stripHtml(x.sp.description).split(/(?<=[.!?])\s+/)[0] || '';
                const shortDesc = first.length > 125 ? `${first.slice(0, 122)}...` : first;
                return `${x.key} ${x.sp.name}${cd} : ${shortDesc}`;
            })
            .slice(0, 3)
            .join(' ');
        return `Skillshots principaux de ${champ.name} : ${listStr}`;
    }

    const summary = spells.slice(0, 4).map((sp, i) => `${keys[i]} ${sp.name}`).join(', ');
    return `${champ.name} (${(champ.tags || []).join(' / ')}) — Passif : ${champ.passive?.name}. Sorts : ${summary}. Demandez un sort précis, ses skillshots, son build ou un matchup.`;
}

function answerObjectiveOrLiveTimers(qNorm, liveData) {
    const gt = liveData?.gameData?.gameTime || 0;
    const fmt = (rem) => {
        if (rem <= 0) return 'disponible maintenant';
        const m = Math.floor(rem / 60);
        const s = Math.floor(rem % 60);
        return `dans ${m} minute${m > 1 ? 's' : ''} ${s > 0 ? s + ' secondes' : ''}`;
    };

    if (/\b(larve|larves|voidgrub|voidgrubs)\b/.test(qNorm)) {
        if (gt > 0) return `Les Larves du Néant apparaissent à 8 minutes. Elles sont ${fmt(480 - gt)}.`;
        return 'Les Larves du Néant apparaissent à 8 minutes de jeu.';
    }
    if (/\b(drake|dragon)\b/.test(qNorm)) {
        if (gt > 0) return `Le premier Dragon apparaît à 5 minutes${gt < 300 ? `, soit ${fmt(300 - gt)}` : ' (déjà apparu)'}.`;
        return 'Le premier Dragon apparaît à 5 minutes, puis toutes les 5 minutes.';
    }
    if (/\b(heraut|herald)\b/.test(qNorm)) {
        if (gt > 0) return `Le Héraut de la Faille apparaît à 15 minutes${gt < 900 ? `, soit ${fmt(900 - gt)}` : ''}.`;
        return 'Le Héraut de la Faille apparaît à 15 minutes.';
    }
    if (/\b(baron|nashor)\b/.test(qNorm)) {
        if (gt > 0) return `Le Baron Nashor apparaît à 20 minutes${gt < 1200 ? `, soit ${fmt(1200 - gt)}` : ''}.`;
        return 'Le Baron Nashor apparaît à 20 minutes de jeu.';
    }
    if (/\b(buff|bleu|rouge|carapateur|scuttle)\b/.test(qNorm)) {
        return 'Les premiers buffs Bleu et Rouge apparaissent à 0 minute 55, et le Carapateur à 2 minutes 55.';
    }
    return null;
}

async function askLolAssistant({ question, scraper, liveApi, settings = {} }) {
    const rawQ = String(question || '').trim();
    const qNorm = normText(rawQ);
    if (!qNorm || qNorm.length < 2) {
        return { ok: false, inScope: false, answer: 'Je n\'ai pas bien entendu votre question sur League of Legends.' };
    }

    const [champsById, liveData] = await Promise.all([
        getChampionFullData(scraper).catch(() => ({})),
        liveApi ? liveApi.getAllGameData().catch(() => null) : Promise.resolve(null)
    ]);

    const champ = findChampionInQuery(qNorm, champsById);
    const hasKeyword = Array.from(LOL_KEYWORDS).some(kw => new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'i').test(qNorm));
    const inScope = Boolean(champ || hasKeyword);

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
                return { ok: true, inScope: true, answer: stripHtml(txt).replace(/\*/g, '') };
            }
        } catch (e) {
            console.warn('[VoiceQA] Gemini fallback to local LoL engine:', e.message);
        }
    }

    // Fast Built-in LoL Knowledge Engine (DDragon + Meta Scraper + Live API)
    const timerAnswer = answerObjectiveOrLiveTimers(qNorm, liveData);
    if (timerAnswer) {
        return { ok: true, inScope: true, answer: timerAnswer };
    }

    if (champ) {
        if (/\b(build|stuff|item|objet|objets|rune|runes|anti.?heal)\b/.test(qNorm)) {
            try {
                const [b, frMaps, ddMaps] = await Promise.all([
                    scraper.getChampionBuild(champ.name, '', 'kr', 'emerald_plus'),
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
                    const wrTag = (bestWr?.winRate || bestWr?.wr) ? ` (${bestWr.winRate || bestWr.wr} WR)` : '';
                    return {
                        ok: true,
                        inScope: true,
                        answer: `Build optimal pour ${champ.name}${wrTag} : objets clés ${bestNames}, avec la rune ${primaryRune}.`
                    };
                }
            } catch (e) { }
        }
        return { ok: true, inScope: true, answer: answerChampionQuestion(qNorm, champ) };
    }

    if (liveData?.activePlayer?.championName && /\b(mon|ma|moi|je|actuel|partie|ennemi|adverse)\b/.test(qNorm)) {
        const myName = liveData.activePlayer.championName;
        const myChamp = findChampionInQuery(normText(myName), champsById);
        if (myChamp && /\b(sort|sorts|skillshot|passif)\b/.test(qNorm)) {
            return { ok: true, inScope: true, answer: answerChampionQuestion(qNorm, myChamp) };
        }
        const mins = Math.floor((liveData.gameData?.gameTime || 0) / 60);
        return {
            ok: true,
            inScope: true,
            answer: `Vous jouez actuellement ${myName} à ${mins} minutes de jeu. Demandez-moi le build, un timer d'objectif ou les sorts d'un champion adverse.`
        };
    }

    return {
        ok: true,
        inScope: true,
        answer: 'Pour obtenir une réponse précise en partie, précisez le nom d\'un champion ou un sujet League of Legends comme les sorts, skillshots, builds ou timers d\'objectifs.'
    };
}

const { execFile } = require('child_process');

function synthesizeFrenchSpeechWav(rawText) {
    return new Promise((resolve) => {
        const clean = stripHtml(rawText).replace(/[\r\n]+/g, ' ').slice(0, 500).trim();
        if (!clean) return resolve({ ok: false, error: 'Texte vide' });

        const textB64 = Buffer.from(clean, 'utf8').toString('base64');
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
$fr = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like 'fr*' } | Select-Object -First 1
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
            return resolve({ ok: true, wavBase64: stdout.trim() });
        });
    });
}

module.exports = { askLolAssistant, synthesizeFrenchSpeechWav };
