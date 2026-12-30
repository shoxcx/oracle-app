import React, { useState } from 'react';
import {
  Search, Play, Video, ArrowRight, Lightbulb, X, ExternalLink, Clock, Sparkles
} from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { CategoryCustomIcon, TutorialCustomIcon } from './components/TutorialIcons';

function cn(...inputs) { return twMerge(clsx(inputs)); }

const CATEGORIES = [
  { id: 'basics', label: 'Bases & Économie', color: 'from-amber-500 to-orange-600' },
  { id: 'objectives', label: 'Objectifs & Carte', color: 'from-emerald-500 to-teal-600' },
  { id: 'mechanics', label: 'Mécaniques & Macro', color: 'from-sky-500 to-indigo-600' },
  { id: 'roles', label: 'Rôles & Statistiques', color: 'from-purple-500 to-pink-600' },
  { id: 'equipment', label: 'Spécial : Objets & Sorts', color: 'from-rose-500 to-red-600' },
  { id: 'strategy', label: 'Draft, Teamfight & Endgame', color: 'from-cyan-500 to-blue-600' }
];

const TUTORIAL_CONTENT = {
  basics: [
    {
      id: 'cs',
      title: "Farm & CS (Creep Score)",
      background: "from-yellow-500/25 to-orange-500/10",
      desc: "L'art de donner le coup de grâce aux sbires pour obtenir de l'or. La source de revenus principale du jeu.",
      tags: ["Or", "Phase de Lane"],
      video: {
        id: '21pdNJt4I2I',
        title: '9 conseils pour mieux farm (et ne plus rater de creeps)',
        author: 'Sididi',
        duration: '12:11'
      },
      details: [
        { type: "p", text: "Le terme CS représente le nombre total de sbires et monstres neutres que vous avez achevés (Last Hit). L'essentiel de votre or provient de cette action, plus que des éliminations ! " },
        { type: "p", text: "Tuer environ 15 sbires rapporte autant d'or qu'un kill sur un champion adverse (300 pièces d'or). Un bon farm garantit que vous aurez plus d'objets que vos adversaires." },
        { type: "tip", text: "Visez 7 à 9 CS par minute en moyenne. Entraînez-vous dans l'Outil d'entraînement à porter le coup final au dernier moment possible (quand la barre de vie du sbire est minuscule)." }
      ]
    },
    {
      id: 'kda',
      title: "KDA & Impact",
      background: "from-red-500/25 to-rose-500/10",
      desc: "Ratio d'éliminations, assistances et morts. Un mauvais KDA ne signifie pas toujours une mauvaise partie.",
      tags: ["Statistiques", "Score"],
      video: {
        id: 'svwvyQdtmK8',
        title: 'Prendre les bonnes décisions et avoir un vrai impact en game',
        author: 'Kazewalol',
        duration: '20:12'
      },
      details: [
        { type: "p", text: "Le KDA se calcule : (Kills + Assists) / Deaths. Si vous avez 5 kills, 5 assists et 2 morts, votre KDA est de 5.0." },
        { type: "p", text: "League of Legends est un jeu de destruction d'objectifs, pas de match à mort. Un joueur avec peu de kills mais qui détruit 4 tours aura souvent plus d'impact sur la victoire qu'un assassin avec 20 kills qui ne frappe jamais les tours." },
        { type: "tip", text: "Évitez de mourir inutilement. Chaque mort donne 300 Or à l'adversaire ET lui permet de farmer gratuitement sur la carte. Ne poursuivez pas un ennemi bas en vie dans sa propre jungle aveuglément." }
      ]
    },
    {
      id: 'xp',
      title: "L'Expérience (XP) & Niveaux",
      background: "from-emerald-500/25 to-green-500/10",
      desc: "Gagner des niveaux augmente vos statistiques de base exponentiellement par rapport à l'Or.",
      tags: ["Ressources", "Puissance"],
      video: {
        id: 'QaJeF1M4MjM',
        title: 'Le guide ultime sur la gestion de wave & niveaux en lane',
        author: 'Sididi',
        duration: '16:26'
      },
      details: [
        { type: "p", text: "Rester à proximité des sbires ennemis lorsqu'ils meurent (même sans les tuer soi-même) octroie de l'XP. Obtenir un niveau d'avance sur votre adversaire de ligne équivaut à plus de 500 Pièces d'or en statistiques bonus (Vie, Dégâts, Armure) !" },
        { type: "p", text: "C'est pourquoi être forcé à rentrer à la base (Recall) et rater une vague entière de sbires écrasée sous votre tour est punitif : vous perdez de l'Or, mais surtout de l'Expérience." },
        { type: "tip", text: "Le cap du niveau 2 est crucial ! Sur la Top/Midlane, il s'obtient après 1 vague entière + 1 sbire de la mêlée. Sur la Botlane (à deux), il s'obtient après 1 vague + 3 sbires de la mêlée. Engager un combat au niveau 2 contre des ennemis de niveau 1 est la méthode la plus classique pour obtenir le Premier Sang (First Blood)." }
      ]
    },
    {
      id: 'scaling',
      title: "Le Scaling",
      background: "from-purple-500/25 to-fuchsia-500/10",
      desc: "La capacité d'un champion à devenir de plus en plus surpuissant à mesure que la partie avance en durée (Late Game).",
      tags: ["Concept", "Late Game"],
      video: {
        id: 'gnZsg2aPm3k',
        title: "Comprendre l'Early / Mid / Late Game",
        author: 'Dadou',
        duration: '17:28'
      },
      details: [
        { type: "p", text: "Certains champions (comme Lee Sin, Panthéon, ou Renekton) sont extrêmement forts en début de partie (Early Game). On dit qu'ils tombent (Fall off) par la suite." },
        { type: "p", text: "D'autres (comme Kayle, Kassadin, ou Vayne) sont faibles au début, mais deviennent des monstres inarrêtables avec 4 ou 5 objets. Ils ont un excellent 'Scaling'." },
        { type: "tip", text: "Si votre équipe possède 3 champions qui 'Scale' (ex: Viktor Mid, Jinx ADC, Ornn Top), ne tentez rien de risqué en début de partie (pas de combats épiques pour un simple Dragon). Contentez-vous de défendre vos tours et de farmer. Après 30 minutes, votre victoire est mathématiquement quasiment assurée." }
      ]
    },
    {
      id: 'tempo_recall',
      title: "Tempo & Timing de Recall (Back)",
      background: "from-sky-500/25 to-indigo-500/10",
      desc: "Savoir exactement quand rentrer à la base sans perdre d'or ni d'expérience sur votre lane.",
      tags: ["Tempo", "Gestion de Vague"],
      video: {
        id: 'S2qIBehdJ9E',
        title: 'Guide Tempo — Maîtriser les resets et déplacements',
        author: 'Chreak',
        duration: '15:20'
      },
      details: [
        { type: "p", text: "Rentrer à la base au mauvais moment (quand une grosse vague ennemie arrive sous votre tour) vous coûte deux vagues d'XP et des plaques de tourelle — soit parfois l'équivalent d'un kill donné gratuitement." },
        { type: "p", text: "La règle d'or : poussez d'abord votre vague jusqu'à ce qu'elle tape la tour ennemie (Crash), idéalement juste avant l'arrivée d'une vague canon, puis cliquez immédiatement sur B (Recall)." },
        { type: "tip", text: "Le Cheater Recall consiste à pousser lentement les vagues 1 et 2 puis à tout nettoyer vite sur la vague 3 (canon). Vous rentrez acheter un petit objet (Épée longue / Sceau noir / Bottes) et revenez à pied sans rater aucun sbire !" }
      ]
    },
    {
      id: 'gold_efficiency',
      title: "Power Spikes & Seuil d'Objets",
      background: "from-amber-500/25 to-yellow-500/10",
      desc: "Identifier vos pics de puissance (niveaux clés et objets terminés) pour choisir le bon moment pour engager.",
      tags: ["Items", "Combat"],
      video: {
        id: 'jX2Slzdg0XI',
        title: 'La Base : Jouer autour de ses Power Spikes',
        author: 'KiKi',
        duration: '12:25'
      },
      details: [
        { type: "p", text: "Un champion ne gagne pas sa puissance de manière linéaire : il bondit d'un coup à certains seuils précis — niveau 2, niveau 3, niveau 6 (Ultime), puis à chaque objet complété (1er et 2e item) ainsi qu'aux niveaux 11 et 16." },
        { type: "p", text: "Combattre avec 1500 pièces d'or dans votre poche contre un adversaire qui vient de back et de terminer son premier objet légendaire revient à vous battre avec un handicap massif." },
        { type: "tip", text: "Avant de disputer un Dragon ou une escarmouche importante, reculez pour dépenser votre or 45 secondes avant l'apparition de l'objectif afin d'arriver en pleine possession de votre Power Spike." }
      ]
    },
    {
      id: 'plates_bounties',
      title: "Plaques & Primes (Shutdowns)",
      background: "from-orange-500/25 to-red-500/10",
      desc: "Optimiser les 14 premières minutes grâce aux plaques de tourelle et éviter de rendre votre prime d'élimination.",
      tags: ["Économie", "Snowball"],
      video: {
        id: 'hfjIBR9kbQ4',
        title: 'Comprendre le système de Bounties & Primes (Shutdowns)',
        author: 'Coach Rogue',
        duration: '11:17'
      },
      details: [
        { type: "p", text: "Jusqu'à 14:00, chaque tourelle extérieure possède 5 plaques rapportant 125 pièces d'or chacune (partagées à proximité). Attention : plus une tourelle perd de plaques, plus elle gagne temporairement d'armure et de résistance magique." },
        { type: "p", text: "Lorsque vous dominez ou farmez beaucoup mieux que la moyenne, le jeu place une prime (Bounty) sur votre tête pouvant monter jusqu'à 1000 PO au total si l'ennemi vous tue." },
        { type: "tip", text: "Avec une prime de 500 PO ou plus sur vous, ne jouez jamais de duels 1v2 risqués sur une sidelane sans vision : donner cette prime à un carry adverse relance instantanément toute son équipe." }
      ]
    }
  ],
  objectives: [
    {
      id: 'baron',
      title: "Baron Nashor",
      background: "from-fuchsia-900/60 to-purple-900/30",
      desc: "L'objectif ultime, la créature de la rivière Haute. Son buff est la clé pour terminer une partie en détruisant la base ennemie.",
      tags: ["Épique", "Fin de partie"],
      video: {
        id: 'rVFkzqixi_c',
        title: 'Le Baron Nashor — Quand et comment le sécuriser',
        author: 'Dadamx',
        duration: '12:11'
      },
      details: [
        { type: "p", text: "A partir de 20:00, le Baron remplace le Héraut. C'est le boss le plus meurtrier de la Faille. Tuer le Baron Nashor confère la 'Main du Baron' à tous les membres en vie de l'équipe." },
        { type: "p", text: "Ce buff réduit drastiquement le temps de retour à la base (Recall 4 secondes) et insuffle une aura qui renforce massivement tous les sbires alliés à proximité (ils deviennent plus gros, tapent plus fort et résistent aux tours)." },
        { type: "tip", text: "Un buff Baron dure 3 minutes. Le gâcher en farmant sa propre jungle est une erreur de débutant gravissime. Dispersez-vous sur les 3 voies idéalement (1-3-1) pour enfoncer simultanément toutes les tourelles de ligne adverse !" }
      ]
    },
    {
      id: 'dragons',
      title: "Dragons Élémentaires & Âme",
      background: "from-orange-900/60 to-red-900/30",
      desc: "Chaque Drake offre un bonus passif aux statistiques. La première équipe à en accumuler 4 obtient l'Âme.",
      tags: ["Neutral", "Buff Permanent"],
      video: {
        id: 't2yQ4LWJ2X4',
        title: 'Dragons dans LoL : Effets, Âme et impacts sur la carte',
        author: 'lolpourlesnoobs',
        duration: '2:43'
      },
      details: [
        { type: "p", text: "Infernal (Augmente AD/AP), Océan (Régénération PV perdus), Montagne (Bonus Armure/Résistance magique), Nuage (Vitesse de déplacement et résist. ralentissements), Hextech (Vitesse d'attaque), Chimtech (Ténacité)." },
        { type: "p", text: "Sécuriser l'Âme (4ème Dragon pour la même équipe) cimente souvent la victoire de cette équipe, car le pouvoir supplémentaire est monumental." },
        { type: "tip", text: "La Fosse du Dragon (Botlane) est le théâtre n°1 des premiers combats du jeu. Votre Jungler ne pourra jamais abattre un Dragon tout seul sans l'aide (Priorité) du Mid et de la Botlane. Ne l'y forcez pas s'ils n'ont pas repoussé leurs lignes d'abord." }
      ]
    },
    {
      id: 'elder',
      title: "Dragon Ancestral (Elder)",
      background: "from-teal-900/60 to-blue-900/30",
      desc: "Objectif unique qui naît seulement APRES l'obtention d'une Âme du Dragon. Son buff garantit l'exécution des ennemis.",
      tags: ["Ultime", "Exécution"],
      video: {
        id: 'oUgqk5E5Rs0',
        title: 'Comment vraiment bien utiliser un Dragon Ancestral',
        author: 'Legends Path',
        duration: '1:19'
      },
      details: [
        { type: "p", text: "Une flamme ardente accompagne ce buff. Non seulement vos coups brûlent, mais dès que les PV d'un ennemi descendent sous les 20%, un souffle divin s'abat sur lui et l'exécute instantanément en ignorant la plupart des boucliers." },
        { type: "tip", text: "Si l'adversaire obtient l'Ancestral, battez tous en retraite totale. Défendez depuis les lignes arrières de vos tours et laissez les 2 minutes 30 du buff expirer." }
      ]
    },
    {
      id: 'herald',
      title: "Héraut de la Faille",
      background: "from-indigo-900/60 to-violet-900/30",
      desc: "Bête redoutable de mi-partie (15:00). On le ramasse après l'avoir tué pour l'invoquer en tant que machine de siège.",
      tags: ["Siège", "15 Min"],
      video: {
        id: 'ZcC8MDJIzdI',
        title: "Tutoriel d'utilisation du Héraut de la Faille",
        author: 'Wax-Tyu',
        duration: '2:15'
      },
      details: [
        { type: "p", text: "Une fois invoqué sur une voie, le Héraut charge tête baissée contre la tourelle la plus proche pour lui infliger d'énormes dégâts directs et accélérer la prise de T1/T2." },
        { type: "p", text: "Vous pouvez 'monter' sur le Héraut juste avant sa charge en cliquant sur lui et le piloter ! Percuter une tourelle ou des ennemis tout en le contrôlant maximise l'impact du crash." },
        { type: "tip", text: "Son point faible est l'œil géant situé dans son dos. Frappez-le lorsqu'il s'ouvre pour infliger des dégâts bruts massifs." }
      ]
    },
    {
      id: 'grubs',
      title: "Larves du Néant (Grubs)",
      background: "from-purple-900/60 to-fuchsia-900/30",
      desc: "Apparaissent une seule fois dans la fosse haute à 8:00 (3 Larves). Offrent un énorme bonus de dégâts contre les structures.",
      tags: ["8 Min", "Structures"],
      video: {
        id: 'Fny2Ts2n5B0',
        title: 'La Jungle et les Voidgrubs (Larves du Néant) : les bases',
        author: 'Whïte - Coaching lol',
        duration: '5:15'
      },
      details: [
        { type: "p", text: "En Saison 16, les 3 Larves du Néant apparaissent en une seule vague à 8:00 (avant le Héraut de 15:00). Chaque larve donne à l'équipe un buff permanent empilable de dégâts d'usure sur les tourelles." },
        { type: "p", text: "Si votre équipe sécurise les 3 Larves, vos attaques sur une tour invoquent également des Mites du Néant pour accélérer sa destruction !" },
        { type: "tip", text: "Le Jungler doit contester ce camp dès 8:00 ou échanger contre le Dragon côté bot : même voler 1 Larve prive l'adversaire de l'invocation complète des Mites." }
      ]
    },
    {
      id: 'scuttle',
      title: "Carapateur (Scuttle Crab)",
      background: "from-cyan-900/60 to-blue-900/30",
      desc: "Le monstre lâche, qui ne riposte pas. Crucial pour garantir la vision sur les objectifs majeurs.",
      tags: ["Rivière", "Vision"],
      video: {
        id: 'WPMWUr-favI',
        title: 'Vision du Carapateur : astuces avancées',
        author: 'MrOvergryph',
        duration: '4:59'
      },
      details: [
        { type: "p", text: "Se déplace constamment dans les rivières. A sa mort, il place un sanctuaire inamovible devant l'antre du Dragon (ou du Nashor) offrant la vision parfaite de la zone sans qu'elle puisse être détruite." },
        { type: "p", text: "Il donne aussi une forte dose d'Or et d'expérience et rend la vie agréable aux joueurs passant sur le sanctuaire (boost de vitesse de déplacement dans la rivière)." },
        { type: "tip", text: "Le Carapateur perd son énorme bouclier si vous lui appliquez un contrôle magique strict (Stun, Paralysie). Toujours le bloquer pour l'abattre immédiatement en 2 coups." }
      ]
    },
    {
      id: 'atakhan',
      title: "Atakhan & Pétales de Sang",
      background: "from-rose-500/25 to-red-500/10",
      desc: "Le monstre épique de mi-partie apparaissant à 20:00 du côté où la carte a été la plus sanglante.",
      tags: ["Objectif Épique", "Saison 2025+"],
      video: {
        id: 'jgT_8xf22Gw',
        title: '3 Minute Atakhan (Epic Monster) Guide',
        author: '3 Minute LoL',
        duration: '3:00'
      },
      details: [
        { type: "p", text: "Atakhan apparaît à 20 minutes dans l'arène située en bordure de carte, du côté (Top ou Bot) ayant cumulé le plus de kills et de dégâts aux champions. Sa présence fait pousser des Roses de Sang autour des combats pour gagner de l'XP et des stats adaptatives." },
        { type: "p", text: "Sa forme Vorace (partie sanglante) confère une protection anti-mort unique qui vous ramène à la base au lieu de mourir, tandis que sa forme Ruineuse (partie calme) renforce tous vos buffs de monstres épiques." },
        { type: "tip", text: "Dès 19:00, repérez son icône de spawn sur la minimap, nettoyez la vision de sa rivière et préparez votre vague adjacente pour prendre la priorité sur l'arène." }
      ]
    },
    {
      id: 'objective_setup',
      title: "Préparer un Objectif (45s avant)",
      background: "from-teal-500/25 to-emerald-500/10",
      desc: "Comment sécuriser un Dragon ou un Baron proprement avant même son apparition sans jouer au pile ou face.",
      tags: ["Setup", "Macro"],
      video: {
        id: 'svwvyQdtmK8',
        title: 'Maîtriser la macro et la prise d’objectifs',
        author: 'Kazewalol',
        duration: '20:12'
      },
      details: [
        { type: "p", text: "Un objectif ne se gagne pas au Smite à la seconde zéro : il se gagne 45 à 60 secondes avant grâce au Tempo de back, à la poussée des lanes voisines (Prio) et à la prise de contrôle de la vision." },
        { type: "p", text: "Posez des balises profondes dans les accès ennemis (Raptors, Blue Buff, Tri-bush) et utilisez votre brouilleur (Sweeper) pour rendre l'enclos totalement aveugle aux adversaires." },
        { type: "tip", text: "Si vous êtes devant au score, ne forcez pas forcément le Dragon tout de suite à 5 : cachez-vous en embuscade (Trap) dans les buissons d'accès pour attraper le Support ou le Jungler adverse qui vient remettre de la vision." }
      ]
    },
    {
      id: 'inhibitors',
      title: "Inhibiteurs & Super-Sbires",
      background: "from-purple-500/25 to-indigo-500/10",
      desc: "Exploiter la pression automatique des super-sbires sur la carte sans nourrir l'adversaire d'or gratuit.",
      tags: ["Endgame", "Pression"],
      video: {
        id: 'ho8tRxriWS8',
        title: 'Comment finir efficacement une partie avec les avantages',
        author: 'pricks',
        duration: '6:27'
      },
      details: [
        { type: "p", text: "Détruire un inhibiteur génère de puissants super-sbires sur cette voie pendant 5 minutes et renforce aussi les sbires des autres lanes. Cela force au moins un joueur ennemi à rester défendre sa base." },
        { type: "p", text: "Attention au piège : casser un inhibiteur trop tôt (avant 20 minutes) offre une vague qui pousse toute seule dans la base ennemie, permettant aux adversaires de farmer sans risque." },
        { type: "tip", text: "Une fois un inhibiteur tombé (par exemple Bot), ne vous entêtez plus à push la même lane : regroupez-vous à l'opposé (Top / Baron) pour forcer l'ennemi à choisir entre perdre son Nexus ou perdre le Nashor." }
      ]
    }
  ],
  mechanics: [
    {
      id: 'kiting',
      title: "Kite / Orbwalking",
      background: "from-red-500/25 to-orange-500/10",
      desc: "L'art d'attaquer tout en se déplaçant entre chaque animation pour échapper aux ennemis ou les poursuivre sans interruption.",
      tags: ["Micro", "Tireur"],
      video: {
        id: 'ngF7S7bT57w',
        title: 'Comment Kiter comme un Pro (Guide Q-Click)',
        author: 'Maxma',
        duration: '10:21'
      },
      details: [
        { type: "p", text: "La mécanique reine de League of Legends. Plutôt que de rester fixe sur place lors d'un affrontement, vous attaquez la cible, et pendant le léger temps mort (~1 seconde ou moins) où la prochaine attaque se recharge, vous cliquez sur le sol pour vous déplacer, puis ré-attaquez." },
        { type: "p", text: "Cela vous maintient insaisissable contre les champions de mêlée comme Garen ou Udyr. On appelle cela le Hit & Run." },
        { type: "tip", text: "Configurez l'Option 'Q' (Attaque-Déplacement du Joueur) dans les paramètres du jeu. En utilisant la touche Q suivie d'un Clic, le jeu ciblera automatiquement l'ennemi le plus proche, vous empêchant de ruiner l'action en cliquant à côté (et ainsi de courir dans les bras de l'ennemi)." }
      ]
    },
    {
      id: 'freeze',
      title: "Freeze, Push, Crash & Bounce",
      background: "from-sky-500/25 to-blue-500/10",
      desc: "La sainte Trinité fondamentale de la gestion des Vagues de Sbires (Wave Management). Le facteur différenciant les amateurs des pro.",
      tags: ["Macro", "Avancé"],
      video: {
        id: 'Fcb6lbPuclA',
        title: 'Guide Gestion de Wave (Freeze, Slow Push, Crash)',
        author: 'Chreak',
        duration: '30:49'
      },
      details: [
        { type: "p", text: "FREEZE: Le but ultime de la dominance de Ligne. On équilibre miraculeusement la rencontre des sbires exactement devant notre tour (sans qu'elle les touche). Pour ça, la vague ennemie doit comporter 3 sbires pleins de plus que la nôtre. L'ennemi est pétrifié et obligé de s'étendre sur votre territoire pour récupérer l'Or, le livrant en pâture à votre Jungler." },
        { type: "p", text: "SLOW PUSH: Tuer lentement les sbires mages adverses (et laisser la nature faire le reste) pour que votre vague accumule 10-15 sbires en boule avant d'arriver à la tour ennemie. Vous garantit un abri monstrueux contre les assauts." },
        { type: "p", text: "CRASH: Pousser agressivement au maximum pour verrouiller tous les sbires sous la tour ennemie. C'est le signal de départ pour rentrer librement à la base (Recall) s'acheter de l'équipement !" },
        { type: "tip", text: "BOUNCE: Une fois votre grosse vague (Slow Push) bien écrasée (Crash) sous l'édifice ennemi, la ligne va mécaniquement 'bondir en arrière' (Bounce) et va se mettre à pousser lentement vers VOUS, ouvrant un chemin de Freeze de retour gratuit." }
      ]
    },
    {
      id: 'prio',
      title: "La Priorité de Lane (Prio)",
      background: "from-amber-500/25 to-orange-500/10",
      desc: "Le concept dictant qui domine l'avancée de sa ligne et qui a la permission légitime d'aller se balader.",
      tags: ["Macro", "Rotation"],
      video: {
        id: '0F0AzrWKgXk',
        title: 'Comment bien gérer sa Prio en phase de lane',
        author: 'Wakz',
        duration: '12:23'
      },
      details: [
        { type: "p", text: "Avoir la priorité absolue, c'est réussir à forcer la position des sbires contre la tour de l'ennemi. Puisque l'adversaire est retenu 'en otage' sous sa fondation à ramasser l'or, vous êtes libéré de toute préoccupation sur la carte." },
        { type: "p", text: "Le Jungler a BESOIN que vous ayez la Prio. Si vous êtes emprisonnés à la tour, c'est suicidaire pour le Jungler d'aller envahir l'adversaire : le champion ennemi face à vous rejoindra le conflit des secondes avant vous." },
        { type: "tip", text: "On dit alors qu'il est illégal (suicidaire) d'entamer le Dragon ou le Héraut si son équipe ne possède pas les Priorités Radiales alentours." }
      ]
    },
    {
      id: 'peel',
      title: "Peeling & Positioning",
      background: "from-blue-500/25 to-cyan-500/10",
      desc: "Sacrifier ses pulsions offensives pour préserver vos alliés de très grande valeur d'une mort certaine.",
      tags: ["Combat", "Teamfight"],
      video: {
        id: 'iygalcE5QLA',
        title: 'Comment Teamfight et bien se positionner',
        author: 'Sididi',
        duration: '29:04'
      },
      details: [
        { type: "p", text: "Le terme vient de l'idée d'« éplucher » l'ennemi loin de la peau de votre Carry ADC ou Mage. Cela signifie qu'au lieu de chercher avec Janna ou Maokai à tuer le tireur adverse, on bloque scrupuleusement le Zed ennemi sur le flanc pour qu'il ne détruise pas votre tireur." },
        { type: "tip", text: "La Backline (les tireurs derrière l'équipe) ne gagneront que si la Frontline (Tanks devant l'équipe) effectue le Peel sur l'Assassin ou le Combattant ennemi !" }
      ]
    },
    {
      id: 'trading',
      title: "Trading Stance (La Posture)",
      background: "from-red-500/25 to-rose-500/10",
      desc: "Se placer de façon agressive quand votre adversaire commet la faute d'aller attaquer un sbire magique.",
      tags: ["Duel", "Pression"],
      video: {
        id: 'YrTzS0huSE8',
        title: 'Les différents types de Trade en lane',
        author: 'FatRatz',
        duration: '7:49'
      },
      details: [
        { type: "p", text: "Chaque coup porté au sol (vers les sbires) rend un joueur vulnérable durant l'animation. Si votre ennemi veut achever son Canon pour gagner 60 PO, il s'immobilise pour tirer." },
        { type: "p", text: "Adoptez la Trading Stance juste en étant immobile et à portée. Au moment précis de l'impact, lancez TOUS vos sortilèges combinés (Poke) sur la tête de votre ennemi sans qu'il ne puisse riposter." },
        { type: "tip", text: "Les meilleurs joueurs punissent TOUJOURS le sbire charette adverse avec un combo garanti sans riposte." }
      ]
    },
    {
      id: 'slowpush',
      title: "Slowpush & Empilement de Vagues",
      background: "from-amber-500/25 to-yellow-500/10",
      desc: "Construire une armée de 12 à 18 sbires pour protéger un dive, détruire une tourelle ou sécuriser un objectif.",
      tags: ["Wave Management", "Pression"],
      video: {
        id: 'Fcb6lbPuclA',
        title: 'Maîtriser Slow Push, Crash et Rebond de vague',
        author: 'Chreak',
        duration: '30:49'
      },
      details: [
        { type: "p", text: "Pour déclencher un Slowpush, prenez un léger avantage numérique (tuez 1 à 3 sbires mages ennemis) puis contentez-vous uniquement des derniers coups (Last Hits) sur deux à trois vagues successives." },
        { type: "p", text: "Votre vague va gonfler progressivement. Si l'adversaire tente de vous engager à l'intérieur de votre grosse vague en début de partie, vos sbires lui infligeront plus de dégâts que ses propres sorts !" },
        { type: "tip", text: "Quand votre énorme vague s'écrase enfin sous la tour adverse, vous disposez d'une fenêtre royale de 25 secondes pour plonger (Dive), prendre des plaques, deep-ward ou roamer avec votre Jungler." }
      ]
    },
    {
      id: 'spacing',
      title: "Spacing & Tethering",
      background: "from-cyan-500/25 to-sky-500/10",
      desc: "Danser à la limite exacte de portée de l'adversaire pour appâter ses sorts clés dans le vide.",
      tags: ["Micro", "Esquive"],
      video: {
        id: 'xTxp1f6ioyQ',
        title: "Tout savoir sur l'Hit & Run, le Kiting et le Spacing",
        author: 'Dadamx',
        duration: '12:49'
      },
      details: [
        { type: "p", text: "Le Spacing consiste à rester pile à la frontière de votre portée maximale d'attaque ou juste hors de celle du sort le plus dangereux de votre adversaire (comme le E de Darius ou le Q de Morgana)." },
        { type: "p", text: "Faites de petits allers-retours rapides vers l'avant puis immédiatement vers l'arrière : l'ennemi va souvent anticiper votre pas en avant et gaspiller son sort dans le vide." },
        { type: "tip", text: "Dès que le sort clé ennemi part dans le vide, foncez vers l'avant pendant toute la durée de son délai (Cooldown) pour gagner un échange à sens unique." }
      ]
    },
    {
      id: 'tower_dive',
      title: "Tower Dive & Gestion d'Aggro",
      background: "from-red-500/25 to-rose-500/10",
      desc: "Tuer un ennemi retranché sous sa tourelle tout en survivant grâce au partage de l'aggro.",
      tags: ["Agressivité", "Exécution"],
      video: {
        id: 'LrHu8Qg1qbo',
        title: 'Comment Dive et réussir ses setups sous tour',
        author: 'FatRatz',
        duration: '9:38'
      },
      details: [
        { type: "p", text: "Un dive réussi demande toujours une vague de sbires entrant sous la tourelle ennemie : si vos sbires meurent avant votre attaque, la tour inflige des dégâts croissants catastrophiques." },
        { type: "p", text: "Le premier joueur qui blesse le champion ennemi attire l'aggro de la tour. S'il est bas en vie, il doit sortir de la portée de la tour (ou utiliser Zhonya / untargetable comme le E de Fizz ou l'ultime de Volibear) pour transférer l'aggro sur un allié plein de PV." },
        { type: "tip", text: "Vérifiez toujours les sorts d'invocateur ennemis (Barrière, Soin, Flash, Purge) et ses contrôles avant de plonger sous tour : vous faire bloquer 2 secondes sous la tour adverse retourne instantanément l'action." }
      ]
    },
    {
      id: 'jungle_tracking',
      title: "Tracker le Jungler Ennemi",
      background: "from-emerald-500/25 to-teal-500/10",
      desc: "Deviner la position exacte du jungler adverse sans même le voir pour ne jamais mourir sur un gank précoce.",
      tags: ["Conscience Carte", "Survie"],
      video: {
        id: 'CYlNAFXv-No',
        title: 'Guide Jungle Tracking — Comment monter Challenger',
        author: 'Chreak',
        duration: '40:29'
      },
      details: [
        { type: "p", text: "Observez quelle lane ennemie arrive légèrement en retard ou avec un peu de mana manquant à 1:35 : sauf cas particulier, le jungler a commencé de ce côté et progresse vers le côté opposé." },
        { type: "p", text: "À 3:15–3:30, presque tous les junglers finissent leur premier clear complet et arrivent au niveau 4 dans l'autre rivière (gank Top/Bot ou Carapateur). De plus, chaque camp vaut 4 CS : appuyer sur Tab révèle sa route." },
        { type: "tip", text: "Placez une balise dans l'herbe de rivière vers 2:45–3:00 si vous poussez la vague, ou reculez vers votre tour pendant la fenêtre critique de 3:15 à 3:45." }
      ]
    },
    {
      id: 'splitpush_macro',
      title: "Splitpush & Jeu en 1-3-1 / 1-4",
      background: "from-orange-500/25 to-amber-500/10",
      desc: "Mettre une pression constante sur une voie latérale pour diviser l'équipe ennemie en deux.",
      tags: ["Sidelane", "Téléportation"],
      video: {
        id: 'M2yMVRiH5SE',
        title: 'Comment Split Push de manière efficace',
        author: 'RBC Riven',
        duration: '13:16'
      },
      details: [
        { type: "p", text: "En tant que Toplaner ou Assassin mobile muni de la Téléportation, vous poussez une lane éloignée de l'objectif principal (Bot si Baron est vivant, Top si Dragon est vivant)." },
        { type: "p", text: "Le secret du Splitpush n'est pas de mourir 1v3 sous la tour tier-2 : c'est d'attirer deux ennemis sur vous, de reculer dans le brouillard de guerre tant qu'ils ne sont pas visibles ailleurs, et de laisser vos 4 alliés gagner un objectif en supériorité numérique (4v3)." },
        { type: "tip", text: "Regardez votre équipe avant d'avancer au-delà de la rivière : si vos alliés viennent de back à la base et que personne n'exerce de pression ailleurs sur la carte, n'avancez JAMAIS seul." }
      ]
    }
  ],
  roles: [
    {
      id: 'top',
      title: "Toplane : Le Continent Mêlée",
      background: "from-orange-500/25 to-red-500/10",
      desc: "Tanks infatigables et Bruisers terrifiants se disputant le premier sang en solitaire.",
      tags: ["Combattant", "Dueliste"],
      video: {
        id: 'WBdi6BPcNwk',
        title: 'Guide complet pour monter en Toplane',
        author: 'Gaëthan',
        duration: '27:00'
      },
      details: [
        { type: "p", text: "Le top est une ligne colossale, cruelle et sans véritable retour en lisière. Faire une faute équivaut à un 'Freeze de Vague' inarrêtable qui détruit entièrement votre expérience pour 10 bonnes minutes. La force d'un toplaner se définit via le contrôle chirurgical de cette ligne." },
        { type: "tip", text: "On dit que 'TP est la magie du Top'. Elle ne sert pas à revenir 5 secondes plus vite sur sa ligne, elle sert à débarquer instantanément dans un combat de mêlée (Teamfight) se déroulant à la Botlane afin de balayer totalement l'équipe ennemie avec la furie d'un colosse (Flank TP)." }
      ]
    },
    {
      id: 'jungle',
      title: "Le Jungler : Variable d'Ajustement",
      background: "from-emerald-500/25 to-teal-500/10",
      desc: "Se nourrit des loups pour survenir des buissons à l'improviste sur la carte globale.",
      tags: ["Impact Global", "Objectifs"],
      video: {
        id: 'OLwJnsvnqy0',
        title: 'Mon Guide Jungle Ultime (Pathing, Ganks & Objectifs)',
        author: 'Blanquette',
        duration: '20:02'
      },
      details: [
        { type: "p", text: "Il dirige les tambours de la partie. Au lieu de ramasser de l'Or via les vagues ennuyeuses, le jungler parcourt l'échiquier et planifie des ganks (guet-apens avec infériorité numérique) imprévisibles contre les lignards." },
        { type: "p", text: "Le 'Smite' (Châtiment) est le sort d'invocateur le plus déterminant de tous. Il peut exécuter un monstre avec force brute de dégâts bruts (selon le niveau) rendant le jungler absolument vital pour abattre sans appel le Baron Nashor final." },
        { type: "tip", text: "Un bon Jungler ne joue JAMAIS selon son intuition au hasard. Il lit la ligne à 'Gank', scrute qui a brûlé son sort Flash. Si le Top n'a plus Flash, c'est lui la cible idéale pour revenir ganker efficacement." }
      ]
    },
    {
      id: 'mid',
      title: "Midlane : Pivot de la Carte",
      background: "from-purple-500/25 to-indigo-500/10",
      desc: "Cœur de la symétrie. Des Mages aux Dégâts explosifs (Burst) ou des Assassins aux couteaux dissimulés.",
      tags: ["Burst", "Roam", "Assassin"],
      video: {
        id: 'nLev85BLMSE',
        title: 'Maîtriser la Midlane : Vague, Roam et Impact carte',
        author: 'iReaz',
        duration: '57:43'
      },
      details: [
        { type: "p", text: "La ligne est exceptionnellement courte. Protégée par des parois étroites, c'est l'apanage des joueurs requérant de l'XP colossal sans se compromettre sur la distance géographique (Zed, Yasuo, Ahri, Syndra)." },
        { type: "p", text: "L'attente magistrale de cette position est de devenir le 'Roamer' : Pousser prestement (Crash) ses sbires vers l'adversaire, puis marcher dans la rivière vers une sidelane ou un objectif avec votre Jungler." },
        { type: "tip", text: "La plus grosse erreur du midlaner n'est pas de mal faire le duel... C'est de rester collé sous sa tour et refuser d'aider son Jungler en rivière !" }
      ]
    },
    {
      id: 'adc',
      title: "ADC : L'Artillerie de Survie",
      background: "from-yellow-500/25 to-amber-500/10",
      desc: "Fragilité folle couplée à des Dégâts par Seconde continus. Focus exclusif sur un farm millimétré.",
      tags: ["DPS", "Positionnement"],
      video: {
        id: 'LWmOiRb3C8E',
        title: 'Guide Ultime Macro ADC & Positionnement',
        author: 'Sididi',
        duration: '15:53'
      },
      details: [
        { type: "p", text: "Si les Burst (Dégâts instantanés Midlaners) sont bons pendant les affrontements sporadiques, c'est véritablement l'ADC (comme Jinx ou Vayne) qui fendra un énorme Ornn niveau 18 en fin de partie." },
        { type: "tip", text: "Votre plus grande discipline comme ADC est la survie. Tenez-vous reculé derrière votre Frontline. Tapez la cible la plus proche qui soit sans danger, même si c'est le Tank adverse !" }
      ]
    },
    {
      id: 'support',
      title: "Support : Vision et Contrôle",
      background: "from-cyan-500/25 to-sky-500/10",
      desc: "L'œil du faucon de l'équipe. Son rôle va bien au-delà de la botlane : il contrôle la carte entière.",
      tags: ["Vision", "Control", "Peel"],
      video: {
        id: '8vDPqonq4-I',
        title: 'Devenir le Support Parfait — Vision, Roam et Peel',
        author: 'Dadamx',
        duration: '14:42'
      },
      details: [
        { type: "p", text: "Il ne s'intéresse jamais au dernier tapage des sbires, ce qui lui donne la liberté entière de perturber le duel et d'éclairer la carte." },
        { type: "p", text: "Maître de la vision via les balises de contrôle (Pink Wards) et le brouilleur : en contrôlant le brouillard de guerre, il crée des embuscades décisives autour des objectifs." },
        { type: "tip", text: "Détachez-vous dès que votre vague bot est sécurisée ou que votre ADC back pour roamer au Mid ou aux Larves du Néant avec votre Jungler !" }
      ]
    },
    {
      id: 'vision',
      title: "Vision et Brouillard de Guerre",
      background: "from-emerald-500/25 to-teal-500/10",
      desc: "Le Brouillard (Fog of War) cache les mouvements ennemis. La vision dicte qui gagne la partie.",
      tags: ["Info", "Wards"],
      video: {
        id: 'umH_-YnUQnM',
        title: 'Tout savoir sur la Vision et le placement de Wards',
        author: 'Hyuwasuto',
        duration: '13:20'
      },
      details: [
        { type: "p", text: "Si vous ne voyez pas les ennemis, partez du principe qu'ils sont en train d'avancer vers vous. C'est la règle d'or." },
        { type: "p", text: "Acheter une Balise de Contrôle (Pink Ward, 75 PO) révèle les pièges et désactive les balises adverses. Ne sortez jamais de la base sans une s'il vous reste de la place !" },
        { type: "tip", text: "Placez toujours vos balises (Wards) de manière asymétrique : au lieu de warder juste devant vous (buisson latéral), placez une balise loin dans la rivière ou dans la jungle ennemie pour repérer le danger 10 secondes plus tôt." }
      ]
    },
    {
      id: 'cc',
      title: "Contrôles de Foule (CC)",
      background: "from-indigo-500/25 to-blue-500/10",
      desc: "Étourdissements, Ralentissements, Immobilisations... Les CC (Crowd Control) gagnent les Teamfights.",
      tags: ["Combat", "Types"],
      video: {
        id: '8A0j3jvu7oM',
        title: 'Prends le contrôle du Teamfight grâce aux CC',
        author: 'Tetration',
        duration: '5:26'
      },
      details: [
        { type: "p", text: "Il existe des CC légers (Ralentissements) et des CC absolus (Étourdissement/Stun, Projection en l'air, Suppression). Si vous êtes frappé par un CC absolu, vous ne pouvez utiliser aucun sort (sauf la Purge)." },
        { type: "p", text: "La statistique 'Ténacité' réduit fortement la durée de presque TOUS les contrôles (sauf les projections et suppressions)." },
        { type: "tip", text: "Dans la sélection des champions, veillez toujours à ce que votre équipe possède au moins un solide CC d'engagement (ex: l'Ultime d'Amumu ou de Leona). Une équipe composée à 100% de dégâts purs perdra toujours contre une équipe qui peut paralyser ses ennemis." }
      ]
    },
    {
      id: 'roaming',
      title: "Roaming & Décalages Efficaces",
      background: "from-sky-500/25 to-blue-500/10",
      desc: "Quitter votre lane au moment optimal pour faire basculer les autres voies ou aider votre Jungler.",
      tags: ["Mid / Support", "Impact"],
      video: {
        id: 'JirSnbrtmOo',
        title: 'Guide Roaming — Quand et comment décaler',
        author: 'EXYT',
        duration: '7:05'
      },
      details: [
        { type: "p", text: "Un bon Roam commence toujours par la vague : poussez rapidement vos sbires sous la tour ennemie avant de bouger. Ainsi, votre adversaire perd des vagues s'il tente de vous suivre." },
        { type: "p", text: "Ne forcez pas un décalage sur une lane dont l'ennemi a déjà 100% PV sous sa propre tour : profitez plutôt du trajet pour poser une balise profonde ou envahir un camp de jungle ennemi avec votre Jungler." },
        { type: "tip", text: "Faites semblant de disparaître dans le brouillard de guerre vers le Bot, même juste 4 secondes : cette simple disparition oblige souvent les ennemis à reculer par peur." }
      ]
    },
    {
      id: 'invade_lvl1',
      title: "Invade Niveau 1 & Contrôle d'Entrée",
      background: "from-lime-500/25 to-emerald-500/10",
      desc: "Bien se placer à 0:15 (5-point cover) et savoir quand envahir la jungle adverse dès le niveau 1.",
      tags: ["Early Game", "Jungle"],
      video: {
        id: 'n2GLUGGor-Y',
        title: 'Voici comment Invader au niveau 1',
        author: 'More PerryJG',
        duration: '25:58'
      },
      details: [
        { type: "p", text: "Ne restez jamais AFK sous votre tourelle pendant la première minute : placez votre équipe aux 5 entrées de votre jungle pour détecter toute invasion adverse avant qu'elle ne vous surprenne." },
        { type: "p", text: "Une Invade à 5 est rentable uniquement si vous avez de solides contrôles au niveau 1 (Blitzcrank, Thresh, Nautilus, Morgana, Braum) — et même sans kill, voler le buff ou forcer des Flashs donne un avantage majeur." },
        { type: "tip", text: "Contre un jungler ennemi plus faible au duel au niveau 2-3, poser une balise profonde sur son côté opposé avant de revenir sur votre lane expose entièrement son premier trajet." }
      ]
    },
    {
      id: 'stats_penetration',
      title: "Létalité, Pénétration & Dégâts Bruts",
      background: "from-orange-500/25 to-red-500/10",
      desc: "Comprendre la différence entre la pénétration fixe (Assassins/Mages burst) et le pourcentage (Anti-Tank).",
      tags: ["Statistiques", "Calcul"],
      video: {
        id: 'a7aHgR3QReM',
        title: 'Armure, Résistance Magique et Pénétration : les bases',
        author: 'Whïte - Coaching lol',
        duration: '6:55'
      },
      details: [
        { type: "p", text: "La Létalité et la Pénétration Magique fixe retirent un montant plat d'armure ou de résistance magique (très fort contre un ADC ou un Mage ayant ~40–70 d'armure). Contre un Malphite à 350 d'armure, la létalité n'effleure presque rien." },
        { type: "p", text: "La Pénétration en pourcentage (Dernier Souffle / Rancune de Serylda / Bâton du Vide / Fleur de Crypte) ignore 30% à 40% de TOUTE l'armure ou RM ennemie, ce qui devient indispensable dès que deux adversaires accumulent des résistances." },
        { type: "tip", text: "Les Dégâts Bruts (Vayne, Camille, Darius R, Garen R, Twitch, Smite) ignorent totalement armure et résistance magique : seuls les points de vie bruts et les boucliers permettent de les encaisser." }
      ]
    }
  ],
  equipment: [
    {
      id: 'summoners',
      title: "Sorts d'Invocateur (Summoners)",
      background: "from-yellow-500/25 to-amber-500/10",
      desc: "Flash, Ignite, TP... Éléments vitaux pour tout duel.",
      tags: ["Magie", "Essentiel"],
      video: {
        id: 'pGpoItlYtow',
        title: 'Les Sorts d’Invocateur (Flash, TP, Ignite, Smite...)',
        author: 'Nonox',
        duration: '30:45'
      },
      details: [
        { type: "p", text: "Le Flash (Saut Éclair) est le sort le plus vital, utilisé par 99% des joueurs. Outil offensif comme défensif, un joueur sans Flash est une proie facile. Ne le gâchez jamais pour fuir si votre mort est déjà 100% inévitable." },
        { type: "p", text: "Le Châtiment (Smite) inflige des dégâts purs incroyables aux monstres et soigne son lanceur : il est le seul sort strict et obligatoire pour un Jungler afin de voler/garantir le Nashor. Ne jouez pas sans ! Le Fantôme (Ghost) offre une fuite ou un rush inarrêtable à travers les unités pour les champions massifs comme Darius ou Hecarim." },
        { type: "p", text: "L'Embrasement (Ignite) ajoute de terrifiants dégâts purs avec le temps sur un ennemi, tout en divisant ses soins reçus par deux (Hémorragie). La Téléportation (TP) permet de rejoindre instantanément une structure ou une balise alliée pour renverser un combat à 5 contre 4 ou de contrer un Freeze." },
        { type: "p", text: "La Fatigue (Exhaust) paralyse littéralement un dangereux assassin ennemi explosif (Katarina, Zed), en réduisant drastiquement sa vitesse de déplacement et ses dégâts pendant 3 grosses secondes. Le Soin (Heal), la Barrière (Barrier) et la Purge (Cleanse) sont d'excellents outils de survie pour les cibles de l'arrière-garde (Tireurs)." },
        { type: "tip", text: "Si l'adversaire principal en face de vous 'claque' (utilise) son Flash défensivement, écrivez 'mid f' dans le chat ou signalez-le (Ping) en cliquant dessus ! Votre Jungler dispose maintenant d'exactement 5 minutes libres (300 secondes de récupération) pour venir camper l'ennemi en toute facilité." }
      ]
    },
    {
      id: 'anti_tank',
      title: "L'Armurerie Anti-Tank (Perce-Armure)",
      background: "from-orange-500/25 to-red-500/10",
      desc: "Prendre d'assaut un colosse à 5000 PV nécessite des mathématiques de base, pas des dégâts plats.",
      tags: ["Létalité", "Pénétration"],
      video: {
        id: 'r-FIz2pYZ6c',
        title: 'Comment tuer un Tank ? Pénétration & Build',
        author: 'Nonox',
        duration: '3:10'
      },
      details: [
        { type: "p", text: "Pour infliger des réels dégâts à un Tank en fin de partie, vous DEVEZ acheter des objets infligeant des dégâts en 'Pourcentage de PV Max' (comme la Lame du Roi Déchu ou Tourment de Liandry)." },
        { type: "p", text: "Face aux Tanks, un objet avec 'Pénétration en Pourcentage' (Dominik, Bâton du Vide = 30%) ignorera un immense bloc d'armure. À l'inverse, la 'Létalité' ignore un montant fixe, la rendant ridicule contre eux, mais dévastatrice et obligatoire face aux Mages/Tireurs fragiles." },
        { type: "tip", text: "N'achetez JAMAIS le Percepteur (Collector) face à 3 énormes Tanks avec de l'armure (Sion, Sejuani, Braum) : c'est un très mauvais calcul d'investir 3000 Or dans de la statistique de létalité contre des blocs de Titane. Optez toujours pour l'Anti-Armure pure pourcentage." }
      ]
    },
    {
      id: 'anti_heal',
      title: "Contrer le Vol de Vie (Anti-Soin)",
      background: "from-fuchsia-500/25 to-pink-500/10",
      desc: "L'Hémorragie (Grievous Wounds) est absolue pour abattre Soraka, Sylas, Aatrox ou Briar.",
      tags: ["Adaptation", "Survie"],
      video: {
        id: 'aW4URCTMNG8',
        title: 'Hémorragie & Guide Anti-Heal',
        author: 'Nonox',
        duration: '2:44'
      },
      details: [
        { type: "p", text: "Dès votre premier retour (Recall), si vous jouez contre un champion qui vampirise et régénère sans arrêt comme un monstre, achetez instantanément l'Orbe de l'Oubli (Mages) ou la Marque du Bourreau (AD) à seulement 800 Or." },
        { type: "p", text: "Ces petits composants appliquent l'Hémorragie, réduisant TOUS les soins subséquents de la cible de 40%. C'est mathématiquement le meilleur investissement et l'item incontournable du jeu face à eux." },
        { type: "tip", text: "Ne finissez PAS le gros objet Anti-Heal en cours de duel (comme construire complétement le Morellonomicon ou la Cotte Épineuse). Achetez juste le petit composant à 800 Or requis le plus tôt possible, et reprenez la création de votre premier Objet Core." }
      ]
    },
    {
      id: 'demolish',
      title: "Le Siège & Destruction",
      background: "from-cyan-500/25 to-blue-500/10",
      desc: "Fendre l'architecture. Comment effondrer le béton adverse très rapidement sur sa ligne.",
      tags: ["Splitpush", "Tour"],
      video: {
        id: '0G0tuOdcbJk',
        title: 'Toplane Ultime : Wave, Splitpush, Proxy & Tours',
        author: 'Tavaa',
        duration: '23:10'
      },
      details: [
        { type: "p", text: "Certaines classes de champions orientent tout leur but en Solo-Q pour détruire les structures (Splitpush). Tryndamere, Yorick, Trundle ou Jax détruisent des immenses tours en quelques millisecondes s'ils sont laissés isolés." },
        { type: "p", text: "Des items comme le 'Brise-coques' (Hullbreaker) ou la célèbre 'Brillance' (Force de la Trinité) ajoutent des multiplicateurs de fracas bonus qui s'abattent lourdement sur la barre de PV des Tours Ennemies de façon exclusive." },
        { type: "tip", text: "La Rune mineure 'Démolition' dans l'arbre Volonté exige que vous approchiez du socle d'une tour ennemie. Combinée au buff des 3 Larves du Néant, vous ferez fondre une tourelle affaiblie en quelques secondes." }
      ]
    },
    {
      id: 'tenacity_cc',
      title: "Ténacité, Purge & Ceinture de Mercure",
      background: "from-violet-500/25 to-indigo-500/10",
      desc: "Savoir réduire les étourdissements ou briser les contrôles absolus comme l'ultime de Malzahar ou Mordekaiser.",
      tags: ["Défense", "Counterplay"],
      details: [
        { type: "p", text: "La Ténacité (Sandales de Mercure, Au bout du rouleau ou élixir de fer) réduit la durée des étourdissements, charmes, peurs et enracinements — mais elle n'a AUCUN effet sur les projections en l'air (Yasuo/Malphite) ni les suppressions (Malzahar/Warwick/Skarner)." },
        { type: "p", text: "Le sort d'invocateur Purge (Cleanse) libère des étourdissements, charmes, fatigues et embrasements, mais pas des suppressions. Pour une suppression, seule la Ceinture de Mercure (QSS) fonctionne (ou l'Orbe de Mikael par un allié sur les CC standards)." },
        { type: "tip", text: "Contre une composition lourde en CC magiques, prenez les Sandales de Mercure dès votre premier grand back ; contre une équipe full AD avec beaucoup d'auto-attaques, privilégiez les Coques en acier même face à un stun." }
      ]
    },
    {
      id: 'anti_ap_mr',
      title: "Survie Anti-Burst & Défense Magique",
      background: "from-blue-500/25 to-cyan-500/10",
      desc: "Choisir le bon objet défensif selon votre classe face aux assassins et mages à gros burst.",
      tags: ["Survie", "Build"],
      video: {
        id: 'mVKH11kA0jw',
        title: 'Bien choisir son stuff et ses items situationnels',
        author: 'Tetration',
        duration: '8:08'
      },
      details: [
        { type: "p", text: "Pour les mages, le Sablier de Zhonya (contre Zed, Talon, Rengar, Karthus) ou le Voile de la Banshee (contre Blitzcrank, LeBlanc, Syndra) vous empêche d'être effacé avant même d'avoir pu lancer vos sorts." },
        { type: "p", text: "Pour les combattants et tireurs AD face à beaucoup de dégâts magiques, la Gueule de Malmortius (Hexdrinker dès la lane) offre un énorme bouclier anti-magie qui déclenche de l'omnivampirisme. Côté Tanks, la Rookern kaénique annule littéralement les mages Poke." },
        { type: "tip", text: "Un seul composant défensif à 1100–1300 Or (Armure du chercheur, Hexdrinker ou Cape de néant) acheté après votre 1er objet suffit souvent à rendre impossible tout all-in adverse." }
      ]
    },
    {
      id: 'boots_choice',
      title: "Choisir ses Bottes en Début de Partie",
      background: "from-yellow-500/25 to-amber-500/10",
      desc: "Adapter vos bottes tier-2 à la partie plutôt que de copier aveuglément un build fixe.",
      tags: ["Adaptation", "Vitesse"],
      video: {
        id: '_5-mcoTKKqI',
        title: 'Comment bien choisir ses Bottes sans jamais se tromper',
        author: 'Sixen',
        duration: '26:50'
      },
      details: [
        { type: "p", text: "Chaque paire de bottes répond à une menace précise : Coques en acier contre 3+ auto-attaqueurs (Jinx, Yasuo, Tryndamere) ; Sandales de Mercure contre gros CC + AP ; Bottes de Lucidité pour spammer ses sorts + Flash sur les mages/supports ; Bottes de Célérité pour contrer les ralentissements (Ashe, Zilean) et roamer vite." },
        { type: "p", text: "Pour les tireurs et combattants dépendant de la vitesse d'attaque, les Jambières du berzerker offrent un énorme pic de dégâts dès les 10 premières minutes." },
        { type: "tip", text: "Face à des champions à gros skillshots linéaires (Lux, Morgana, Blitzcrank, Xerath), terminer des bottes tôt (avant même le 1er objet sur certains champions) facilite énormément chaque esquive." }
      ]
    }
  ],
  strategy: [
    {
      id: 'draft_comp',
      title: "Comprendre les Compositions (Draft)",
      background: "from-cyan-500/25 to-blue-500/10",
      desc: "Identifier la condition de victoire de votre équipe : Front-to-Back, Dive, Poke ou Catch.",
      tags: ["Draft", "Condition de Victoire"],
      video: {
        id: 'uvVs9KBqVPs',
        title: 'Comment les coachs draftent sur LoL en 20 minutes',
        author: 'Zaboutine',
        duration: '20:35'
      },
      details: [
        { type: "p", text: "Toutes les équipes ne jouent pas de la même façon : une composition Front-to-Back (ex: Ornn + Sejuani + Orianna + Jinx + Lulu) veut se regrouper et protéger son ADC ; une composition Dive (Camille + Jarvan + Galio + Kai'Sa) veut sauter directement sur le carry adverse." },
        { type: "p", text: "Une composition Poke (Jayce + Xerath + Ezreal) doit harceler de très loin avant le combat sans JAMAIS laisser l'ennemi engager de près, tandis qu'une équipe Catch / Pick (Ahri + Vi + Blitzcrank) mise sur le contrôle de vision pour isoler un joueur avant l'objectif." },
        { type: "tip", text: "Avant même la 15e minute, identifiez le point fort de votre composition : si vous jouez Poke, évitez d'entrer à l'aveugle dans des couloirs étroits où une Frontline ennemie vous attend." }
      ]
    },
    {
      id: 'teamfight_roles',
      title: "Rôles en Teamfight : Frontline vs Backline",
      background: "from-amber-500/25 to-orange-500/10",
      desc: "Savoir qui cibler, quand attendre les sorts ennemis et où se positionner en 5 contre 5.",
      tags: ["Teamfight", "Positionnement"],
      video: {
        id: 'iygalcE5QLA',
        title: 'Comment Teamfight et se positionner efficacement',
        author: 'Sididi',
        duration: '29:04'
      },
      details: [
        { type: "p", text: "En tant qu'ADC ou Mage fragile, vous devez taper la cible la plus proche qui soit sûre (même le Tank ennemi !) sans traverser la ligne de front pour chasser un carry adverse à portée de ses assassins." },
        { type: "p", text: "En tant qu'Assassin ou Bruiser de flanc (Flanker), n'engagez pas de front contre la frontline ennemie : contournez par le brouillard de guerre, attendez que le Support et le Tank ennemis dépensent leurs CC, puis entrez sur la Backline." },
        { type: "tip", text: "Posez toujours la question : 'Quel sort ennemi peut me tuer dans ce fight ?' (Malphite R, Vi R, Zed R). Gardez votre Flash ou votre Zhonya uniquement pour cette menace." }
      ]
    },
    {
      id: 'clutch_endgame',
      title: "Finir la Partie (Close Out & Timers)",
      background: "from-emerald-500/25 to-green-500/10",
      desc: "Éviter les défaites retournées après 30 minutes en transformant chaque Ace ou Baron en victoire nette.",
      tags: ["Endgame", "Décision"],
      video: {
        id: 'ho8tRxriWS8',
        title: 'Comment finir rapidement une game dans League of Legends',
        author: 'pricks',
        duration: '6:27'
      },
      details: [
        { type: "p", text: "Passé 30 minutes, les délais de réapparition dépassent 45 à 60 secondes : une seule erreur devant la base ennemie sans vos sbires peut retourner une avance de 10 000 pièces d'or." },
        { type: "p", text: "Après un combat gagné en fin de partie, regardez immédiatement les timers de mort ennemis : avec 35+ secondes devant vous et une vague proche de leur tour tier-2 ou tier-3, vous pouvez souvent finir directement la partie plutôt que de gaspiller le temps sur les loups ou un Dragon non décisif." },
        { type: "tip", text: "Si les ennemis réapparaissent dans moins de 8 secondes sous leurs tours du Nexus, frappez les tours jusqu'au bout ou reculez ensemble sans rester avec 20% de PV — ne mourrez jamais un par un à leur fontaine !" }
      ]
    },
    {
      id: 'mental_consistency',
      title: "Régularité, Pings & Climb en SoloQ",
      background: "from-purple-500/25 to-pink-500/10",
      desc: "Gagner plus de parties sur la durée grâce à une routine simple : champion pool restreint et communication claire.",
      tags: ["SoloQ", "Progression"],
      video: {
        id: 'hAR25QhEepY',
        title: 'Avoir le meilleur mental pour monter en SoloQ',
        author: 'Vallheim',
        duration: '25:06'
      },
      details: [
        { type: "p", text: "Jouer 2 à 3 champions maximum sur votre rôle principal accélère radicalement votre montée en rang : quand vous n'avez plus besoin de réfléchir à vos sorts, tout votre cerveau se libère pour regarder la minimap et le Tempo." },
        { type: "p", text: "Communiquez par Pings courts et positifs (Danger, On My Way, Push) plutôt que d'écrire dans le chat pendant la partie. Perdre 5 secondes à taper un message coûte souvent un sort raté ou un mauvais placement." },
        { type: "tip", text: "Après une défaite frustrante ou deux défaites d'affilée, faites une pause de 10 minutes ou revoyez vos 3 premières morts en replay : corriger vos 10 premières minutes à chaque partie suffit à monter de division." }
      ]
    }
  ]
};

function getHeroImage(id) {
  const map = {
    cs: 'Sivir_0', kda: 'Jhin_0', xp: 'Zilean_0', scaling: 'Kayle_0',
    baron: 'Belveth_0', dragons: 'Shyvana_0', elder: 'AurelionSol_0', herald: 'RekSai_0', grubs: 'KogMaw_0', scuttle: 'TahmKench_0',
    kiting: 'Ashe_0', freeze: 'Lissandra_0', prio: 'Talon_0', peel: 'Janna_0', trading: 'Fiora_0',
    vision: 'Teemo_0', cc: 'Leona_0',
    top: 'Darius_0', jungle: 'LeeSin_0', mid: 'Ahri_0', adc: 'Jinx_0', support: 'Thresh_0',
    summoners: 'Ryze_0', anti_tank: 'Vayne_0', anti_heal: 'Vladimir_0', demolish: 'Yorick_0',
    tempo_recall: 'TwistedFate_0', gold_efficiency: 'Ornn_0', plates_bounties: 'Tristana_0',
    atakhan: 'Mordekaiser_0', objective_setup: 'Nidalee_0', inhibitors: 'Azir_0',
    slowpush: 'Sett_0', spacing: 'Caitlyn_0', tower_dive: 'Volibear_0', jungle_tracking: 'Evelynn_0', splitpush_macro: 'Jax_0',
    roaming: 'Pyke_0', invade_lvl1: 'Blitzcrank_0', stats_penetration: 'Zed_0',
    tenacity_cc: 'Garen_0', anti_ap_mr: 'Galio_0', boots_choice: 'Hecarim_0',
    draft_comp: 'JarvanIV_0', teamfight_roles: 'Kaisa_0', clutch_endgame: 'Ekko_0', mental_consistency: 'Bard_0'
  };
  const champ = map[id] || 'Garen_0';
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champ}.jpg`;
}

function TutorialEmblem({ item, size = 'card' }) {
  const isModal = size === 'modal';
  return (
    <TutorialCustomIcon
      key={item.id}
      id={item.id}
      size={size}
      className={isModal ? 'shadow-lg' : 'group-hover:scale-105'}
    />
  );
}

// Modal Component for Content Details + Interactive Video Player
function DetailModal({ item, autoPlayVideo, onClose }) {
  const [isPlayingVideo, setIsPlayingVideo] = useState(Boolean(autoPlayVideo && item?.video));

  if (!item) return null;

  const isElectron = typeof window !== 'undefined'
    && Boolean(window.process?.versions?.electron || /Electron/i.test(navigator?.userAgent || ''));
  const embedUrl = item.video
    ? `https://www.youtube-nocookie.com/embed/${item.video.id}?autoplay=1&rel=0`
    : '';
  const watchUrl = item.video ? `https://www.youtube.com/watch?v=${item.video.id}` : '';

  return (
    <div className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-md flex items-center justify-center py-8 px-4 sm:px-10 animate-in fade-in duration-300">
      <div className="absolute inset-0 z-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-[960px] h-[860px] max-h-full bg-[#0f0f13] border border-white/20 shadow-[0_0_80px_rgba(0,0,0,0.9)] rounded-3xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">

        {/* Header Hero Area */}
        <div className="relative h-60 md:h-72 flex flex-col items-center justify-end overflow-hidden shrink-0 pb-6 rounded-t-3xl border-b border-white/5">
          <div
            className="absolute inset-0 bg-cover bg-top bg-no-repeat opacity-60 mix-blend-luminosity"
            style={{ backgroundImage: `url(${getHeroImage(item.id)})` }}
          />
          <div className={cn("absolute inset-0 bg-gradient-to-br opacity-50 mix-blend-color", item.background || "from-blue-500 to-purple-500")} />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f13] via-[#0f0f13]/60 to-transparent z-0" />

          <button
            onClick={onClose}
            className="absolute top-6 right-6 z-50 p-2.5 bg-black/40 hover:bg-black/80 text-white rounded-full transition-colors border border-white/10 group backdrop-blur-md cursor-pointer"
          >
            <span className="sr-only">Retour</span>
            <X className="w-5 h-5 md:w-6 md:h-6 group-hover:rotate-90 transition-transform" />
          </button>

          <div className="relative z-10 flex flex-col items-center mt-auto translate-y-2">
            <div className="mb-3">
              <TutorialEmblem item={item} size="modal" />
            </div>
            <h2 className="text-2xl md:text-4xl font-black text-white text-center italic tracking-tighter mx-4 drop-shadow-[0_5px_15px_rgba(0,0,0,1)] leading-tight">
              {item.title}
            </h2>
          </div>
        </div>

        {/* Detail Content Body */}
        <div className="p-6 md:px-8 pb-16 overflow-y-auto flex-1 min-h-0 bg-[#0f0f13] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6 border-b border-white/5 pb-5">
            <div className="flex flex-wrap items-center gap-2">
              {item.tags?.map(tag => (
                <span key={tag} className="text-xs font-black uppercase tracking-widest text-[#a3a3a3] border-white/10 px-3 py-1 rounded-lg border">
                  {tag}
                </span>
              ))}
            </div>
            {item.video && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-lg bg-accent-primary/15 border border-accent-primary/30 text-accent-primary">
                <Video size={13} />
                <span>Vidéo incluse • {item.video.duration}</span>
              </span>
            )}
          </div>

          {/* Video Demonstration Section */}
          {item.video && (
            <div className="mb-7 rounded-2xl overflow-hidden border border-white/10 bg-[#090b10] shadow-xl">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-white/[0.03] border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-xs font-bold text-white truncate">{item.video.title}</span>
                  <span className="text-[11px] text-gray-400 shrink-0">par {item.video.author}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-mono text-gray-400 inline-flex items-center gap-1">
                    <Clock size={11} />
                    {item.video.duration}
                  </span>
                  <a
                    href={watchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-accent-primary hover:underline px-2 py-0.5 rounded bg-white/5"
                  >
                    <span>YouTube</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>

              <div className="relative aspect-video w-full bg-black">
                {isPlayingVideo ? (
                  isElectron ? (
                    <webview
                      src={embedUrl}
                      httpreferrer="https://www.youtube.com/"
                      allowpopups="true"
                      className="w-full h-full"
                    />
                  ) : (
                    <iframe
                      src={embedUrl}
                      title={item.video.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsPlayingVideo(true)}
                    className="group relative w-full h-full flex flex-col items-center justify-center cursor-pointer overflow-hidden"
                  >
                    <img
                      src={`https://i.ytimg.com/vi/${item.video.id}/hqdefault.jpg`}
                      alt={item.video.title}
                      className="absolute inset-0 w-full h-full object-cover opacity-75 group-hover:scale-105 group-hover:opacity-55 transition-all duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/40" />
                    <div className="relative z-10 w-16 h-16 rounded-full bg-accent-primary/90 group-hover:bg-accent-primary text-white flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.65)] group-hover:scale-110 transition-all">
                      <Play size={28} className="fill-current ml-1" />
                    </div>
                    <span className="relative z-10 mt-3 px-4 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-xs font-bold text-white tracking-wide">
                      Lancer la vidéo explicative ({item.video.duration})
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-6 pb-12">
            {item.details?.map((det, i) => {
              if (det.type === 'p') {
                return <p key={i} className="text-gray-300 text-[15px] md:text-base leading-relaxed font-medium">{det.text}</p>;
              }
              if (det.type === 'tip') {
                return (
                  <div key={i} className="bg-accent-primary/[0.08] border border-accent-primary/20 rounded-2xl p-6 md:p-8 relative overflow-hidden mt-8">
                    <div className="absolute right-4 bottom-4 opacity-10 pointer-events-none">
                      <Lightbulb size={80} />
                    </div>
                    <div className="flex items-center gap-3 mb-4 relative z-10">
                      <div className="bg-accent-primary rounded-full p-1.5 text-black">
                        <Lightbulb size={20} className="stroke-[2.5]" />
                      </div>
                      <span className="font-extrabold text-accent-primary text-sm uppercase tracking-widest">Conseil de Pro</span>
                    </div>
                    <p className="text-white text-base md:text-lg italic leading-relaxed relative z-10">{det.text}</p>
                  </div>
                );
              }
              return null;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TutorialView({ panelClass }) {
  const [activeCat, setActiveCat] = useState('basics');
  const [search, setSearch] = useState('');
  const [modalState, setModalState] = useState({ item: null, autoPlayVideo: false });

  const q = search.trim().toLowerCase();
  const pool = q ? Object.values(TUTORIAL_CONTENT).flat() : (TUTORIAL_CONTENT[activeCat] || []);
  const currentContent = pool.filter(item =>
    !q
    || item.title.toLowerCase().includes(q)
    || item.desc.toLowerCase().includes(q)
    || (item.tags || []).some(tag => tag.toLowerCase().includes(q))
  );

  return (
    <div className={cn(panelClass, "absolute inset-0 flex flex-col p-6 lg:p-10 overflow-hidden")}>

      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 w-full border-b border-white/5 pb-8 relative shrink-0">
        <div className="z-10">
          <h1 className="text-3xl font-bold text-white tracking-tight mb-2">
            Tutoriel
          </h1>
          <p className="text-gray-400 text-sm md:text-base max-w-xl font-medium leading-relaxed">
            Guides tactiques complets et vidéos commentées pour maîtriser le jargon, la macro et les mécaniques avancées de League of Legends.
          </p>
        </div>

        <div className="relative w-full md:w-72 z-10 shrink-0">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Rechercher (ex: Freeze...)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#1e1e24] border border-white/10 rounded-2xl py-3 pl-11 pr-4 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-accent-primary/50 focus:ring-1 focus:ring-accent-primary/30 transition-shadow"
          />
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 flex-1 min-h-0">

        {/* Sidebar Nav */}
        <div className="w-full lg:w-64 shrink-0 flex flex-col gap-2 pb-4 pr-2 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-white/10 hover:[&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent">
          {CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => { setActiveCat(cat.id); setSearch(''); }}
              className={cn(
                "w-full flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all duration-300 group relative overflow-hidden cursor-pointer",
                activeCat === cat.id
                  ? "bg-white/[0.05] border-white/15 shadow-[0_4px_20px_rgba(0,0,0,0.25)]"
                  : "bg-transparent border-transparent hover:bg-white/[0.03]"
              )}
            >
              <div className={cn(
                "w-9 h-9 rounded-xl flex items-center justify-center border transition-all relative z-10 shrink-0",
                activeCat === cat.id
                  ? `bg-gradient-to-br ${cat.color} border-white/25 shadow-md scale-105`
                  : "border-white/10 bg-white/[0.04] group-hover:bg-white/[0.08]"
              )}>
                <CategoryCustomIcon id={cat.id} active={activeCat === cat.id} />
              </div>
              <span className={cn(
                "font-bold text-sm transition-colors relative z-10",
                activeCat === cat.id ? "text-white tracking-wide" : "text-gray-400 group-hover:text-gray-200"
              )}>
                {cat.label}
              </span>

              {activeCat === cat.id && (
                <div className={cn(`absolute inset-y-0 right-0 w-32 bg-gradient-to-l opacity-20 ${cat.color}`, "blur-xl")} />
              )}
            </button>
          ))}

          <div className="mt-auto pt-6 border-t border-white/5 relative">
            <div className="bg-[#121216] border border-white/5 rounded-2xl p-5 relative overflow-hidden group cursor-default">
              <div className="flex items-center gap-2 mb-2 relative z-10">
                <Sparkles size={15} className="text-amber-400" />
                <span className="font-bold text-sm text-gray-200">Tips &amp; Vidéos</span>
              </div>
              <p className="text-xs text-gray-500 font-medium leading-relaxed relative z-10">
                Cliquez sur une fiche pour lire les explications de Pro et lancer la vidéo explicative associée.
              </p>
            </div>
          </div>
        </div>

        {/* Content Section */}
        <div className="flex-1 min-w-0 rounded-3xl pr-4 pb-20 overflow-y-auto [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:bg-white/10 hover:[&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {currentContent.map((item) => (
              <div
                key={item.id}
                onClick={() => setModalState({ item, autoPlayVideo: false })}
                className="bg-[#0a0a0c]/85 cursor-pointer backdrop-blur-md border border-white/[0.07] hover:border-white/15 transition-all rounded-[2rem] p-6 flex flex-col group relative overflow-hidden shadow-sm hover:shadow-[0_12px_36px_rgba(0,0,0,0.35)] hover:-translate-y-1"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white/[0.03] to-transparent pointer-events-none group-hover:from-white/[0.06] transition-colors" />

                <div className="flex items-start gap-5 relative z-10">
                  <TutorialEmblem item={item} size="card" />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {item.tags?.map(tag => (
                          <span key={tag} className="text-[10px] font-black uppercase tracking-widest text-[#a3a3a3] group-hover:text-white px-2 py-0.5 rounded-lg border border-white/5 group-hover:bg-accent-primary/20 group-hover:border-accent-primary/40 transition-colors">
                            {tag}
                          </span>
                        ))}
                      </div>

                      {item.video ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalState({ item, autoPlayVideo: true });
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/30 text-[10px] font-black uppercase tracking-wider transition-all shrink-0 cursor-pointer"
                          title={`Voir la vidéo (${item.video.author})`}
                        >
                          <Play size={10} className="fill-current" />
                          <span>{item.video.duration}</span>
                        </button>
                      ) : (
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center w-7 h-7 rounded-full bg-white/10 text-white shrink-0">
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>

                    <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight mb-1.5 group-hover:text-accent-primary transition-colors line-clamp-1">
                      {item.title}
                    </h3>
                    <p className="text-gray-400 text-xs sm:text-sm leading-relaxed font-medium line-clamp-2">
                      {item.desc}
                    </p>

                    {item.video && (
                      <div className="mt-2.5 flex items-center gap-2 text-[11px] text-gray-500 group-hover:text-gray-300 transition-colors truncate">
                        <Video size={12} className="text-rose-400 shrink-0" />
                        <span className="truncate">{item.video.author} — {item.video.title}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {currentContent.length === 0 && (
              <div className="col-span-full py-20 flex flex-col items-center justify-center text-gray-500">
                <Search size={48} className="mb-4 opacity-20" />
                <h3 className="text-lg font-bold text-gray-400 mb-2">Aucun Résultat</h3>
                <p className="text-sm">Aucun tutoriel ne correspond à &quot;{search}&quot;.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detail + Video Modal Overlay */}
      <DetailModal
        key={modalState.item ? `${modalState.item.id}-${modalState.autoPlayVideo}` : 'closed'}
        item={modalState.item}
        autoPlayVideo={modalState.autoPlayVideo}
        onClose={() => setModalState({ item: null, autoPlayVideo: false })}
      />
    </div>
  );
}
