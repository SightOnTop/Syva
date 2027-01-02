import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, BookOpen, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock, Code, Copy, Download, FileText, Gem, Globe, HardDrive,
  Image as ImageIcon, LayoutGrid, Menu, Mic, NotebookPen,
  PanelLeft, Play, Plus, RotateCcw, Search, Settings, SlidersHorizontal, Sparkles,
  Square, SquarePen, ThumbsUp, Trash2, Video, Volume2, WandSparkles, X, AlertCircle,
  Archive, ArchiveRestore, Star, Pin, MoreHorizontal, Pencil, LayoutList,
  Sun, Moon, Monitor, Presentation, Table, ClipboardList, FilePlus2, Shapes,
  ThumbsDown, Share2, Paperclip, Link2, WrapText, Keyboard,
  Folder, FolderOpen, FolderPlus, FolderInput,
} from 'lucide-react';
// @ts-ignore - supplied local asset
import logoUrl from './assets/966dc165eb0f105b-logo_ia_croissants_cutout.png';

type Role = 'user' | 'assistant';
type ActionKind = 'reflexion' | 'analyse' | 'code' | 'extraction' | 'image' | 'video' | 'recherche' | 'lecture';
/* Une version d’un message utilisateur : son texte et toute la suite de la
   conversation qui en découle. Éditer ne perd jamais l’ancienne version. */
type MsgVersion = { text: string; attachments?: string[]; tail: Msg[] };
type Msg = {
  role: Role; text: string; ts: number;
  reasoning?: string; thinkSeconds?: number; action?: ActionKind; fav?: boolean;
  attachments?: string[]; feedback?: 'up' | 'down'; interrupted?: boolean;
  /* Noms des pièces jointes mentionnées (seules « sources » réelles) */
  sources?: string[];
  versions?: MsgVersion[]; activeVersion?: number;
};
type Conv = {
  id: string; recordId?: string; title: string; messages: Msg[]; updatedAt: number;
  pinned?: boolean; archived?: boolean; trashed?: boolean; deletedAt?: number;
  /* Dossier Syva 9 : absent/null = hors dossier (anciennes données compatibles) */
  folderId?: string | null;
};
/* Dossier personnalisé, persisté dans sa propre collection plateforme */
type ConvFolder = {
  id: string; recordId?: string; name: string; createdAt: number;
};
type ModelId = 'auto' | 'flash' | 'pro' | 'creatif';
type ModeId = 'chat' | 'creatif' | 'analyse' | 'construction';
type LevelId = 'rapide' | 'standard' | 'approfondi' | 'expert';
type ThemeId = 'light' | 'dark' | 'system';
type Section = 'chat' | 'library' | 'images' | 'scheduled' | 'customize' | 'videos' | 'notebook' | 'create';
type Notebook = {
  id: string; recordId?: string; title: string; notes: string; updatedAt?: number;
  fav?: boolean; category?: string;
};
type RepeatId = 'none' | 'daily' | 'weekly' | 'monthly';
type Scheduled = {
  id: string; recordId?: string; text: string; when: string;
  desc?: string; date?: string; time?: string; enabled?: boolean;
  repeat?: RepeatId; tz?: string; history?: string[];
  /* Syva 11 : état explicite. « done » = marquée terminée manuellement,
     jamais exécutée automatiquement. Absent = anciennes données. */
  status?: 'pending' | 'done' | 'disabled';
};
function scheduledStatus(item: Scheduled): 'pending' | 'done' | 'disabled' {
  if (item.status === 'done') return 'done';
  if (item.enabled === false || item.status === 'disabled') return 'disabled';
  return 'pending';
}

const MODELS: { id: ModelId; name: string; short: string; desc: string; cat: string }[] = [
  { id: 'auto', name: 'Syva Auto', short: 'Auto', desc: 'Syva choisit le bon modèle selon votre demande', cat: 'Polyvalent' },
  { id: 'flash', name: 'Syva Flash', short: 'Flash', desc: 'Rapide et direct, pour le quotidien', cat: 'Rapide' },
  { id: 'pro', name: 'Syva Pro', short: 'Pro', desc: 'Réponses détaillées et structurées', cat: 'Approfondi' },
  { id: 'creatif', name: 'Syva Créatif', short: 'Créatif', desc: 'Imaginatif, pour écrire et inventer', cat: 'Créatif' },
];

const MODES: { id: ModeId; name: string; desc: string }[] = [
  { id: 'chat', name: 'Chat', desc: 'Conversation naturelle, réponses équilibrées' },
  { id: 'creatif', name: 'Créatif', desc: 'Idées originales, ton plus libre et imagé' },
  { id: 'analyse', name: 'Analyse', desc: 'Décomposition, comparaison, points de vigilance' },
  { id: 'construction', name: 'Construction', desc: 'Plans d’action étape par étape, livrables' },
];

const LEVELS: { id: LevelId; name: string; desc: string }[] = [
  { id: 'rapide', name: 'Rapide', desc: 'L’essentiel, en quelques lignes' },
  { id: 'standard', name: 'Standard', desc: 'Équilibre entre clarté et détail' },
  { id: 'approfondi', name: 'Approfondi', desc: 'Plus de contexte et d’exemples' },
  { id: 'expert', name: 'Expert', desc: 'Détail maximal, nuances et limites' },
];

const SUGGESTIONS = [
  { icon: WandSparkles, text: "Crée un fond d'écran pour mon téléphone" },
  { icon: HardDrive, text: 'Résous un problème de stockage' },
  { icon: Gem, text: 'Trouve des pépites près de chez moi' },
];

const PLUS_ACTIONS = [
  { label: 'Résumer un texte', prefix: 'Résume ce texte : ' },
  { label: 'Traduire en anglais', prefix: 'Traduis en anglais : ' },
  { label: 'Corriger mon texte', prefix: 'Corrige ce texte : ' },
  { label: 'Créer un plan', prefix: 'Crée un plan détaillé pour : ' },
];

const IMAGE_PROMPTS = [
  "Crée un fond d'écran pour mon téléphone : deux croissants de verre bleu-violet sur fond blanc",
  'Décris une image apaisante de bord de mer au lever du soleil, prête à générer',
  'Imagine un logo minimaliste pour une boulangerie artisanale',
];
const VIDEO_PROMPTS = [
  'Écris le scénario d’une vidéo de 30 secondes pour présenter un café de quartier',
  'Donne-moi 5 idées de vidéos courtes pour montrer les coulisses d’un atelier',
  'Prépare un plan de tournage simple pour un tutoriel cuisine',
];

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
function makeTitle(text: string) {
  let clean = text.replace(/\s+/g, ' ').trim()
    .replace(/^(peux-tu|pourrais-tu|est-ce que tu peux|dis-moi|s'il te plaît|stp)\s+/i, '')
    .replace(/\s*\(pièce jointe mentionnée[^)]*\)\s*$/i, '')
    .replace(/[?.!]+$/, '');
  if (clean) clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  return clean.length > 44 ? clean.slice(0, 44).trimEnd() + '…' : clean || 'Conversation';
}

/* Export local (aucun envoi réseau) : fichier texte généré dans le navigateur */
function downloadText(filename: string, content: string, type = 'text/plain') {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function convToText(conv: Conv, markdown: boolean): string {
  const head = markdown ? `# ${conv.title}` : conv.title;
  const lines = conv.messages.map((m) => {
    const who = m.role === 'user' ? 'Vous' : 'Syva (réponse simulée)';
    const atts = m.attachments?.length ? `\n[Pièce jointe mentionnée par son nom : ${m.attachments.join(', ')}]` : '';
    return markdown ? `## ${who}\n\n${m.text}${atts}` : `${who} : ${m.text}${atts}`;
  });
  return [head, '', ...lines].join('\n\n') + '\n';
}
function safeFileName(title: string): string {
  return (title || 'syva').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'syva';
}

async function api(action: string, args: Record<string, unknown>) {
  const res = await fetch('actions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, args }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.error) throw new Error((json && json.error) || `Erreur ${res.status}`);
  return json.data;
}

/* Lecture complète d’une collection : on suit les curseurs jusqu’au bout,
   sans plafond silencieux. Doublons de pagination dédupliqués par id ;
   un curseur qui se répète (boucle serveur) arrête la lecture et le
   signale via complete=false au lieu de tourner indéfiniment. */
async function listAll(collection: string): Promise<{ records: any[]; complete: boolean }> {
  const records: any[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: unknown;
  for (;;) {
    const data = await api('records.list', {
      collection, limit: 100, ...(cursor ? { cursor } : {}),
    });
    for (const record of (data && data.records) || []) {
      if (record && record.id) {
        if (seenIds.has(record.id)) continue;
        seenIds.add(record.id);
      }
      records.push(record);
    }
    cursor = data && data.next_cursor;
    if (!cursor) return { records, complete: true };
    const cursorKey = String(cursor);
    if (seenCursors.has(cursorKey)) return { records, complete: false };
    seenCursors.add(cursorKey);
  }
}

/* Si une création a réussi côté serveur mais que sa réponse s’est perdue,
   la clé d’idempotence rejette ensuite toute valeur différente : on retrouve
   l’enregistrement par son clientId au lieu d’échouer pour toujours. */
async function adoptByClientId(collection: string, clientId: string): Promise<string | null> {
  try {
    const { records } = await listAll(collection);
    const found = records.find((r: any) => r.value?.clientId === clientId);
    return found?.id || null;
  } catch {
    return null;
  }
}

/* ---------- Réponses simulées de SYVA (100 % locales) ---------- */

function generateReply(rawPrompt: string, model: ModelId, variant: number, mode: ModeId = 'chat', level: LevelId = 'standard', history: Msg[] = []): string {
  const p = rawPrompt.toLowerCase();
  /* Syva 11 : contexte réel de la conversation (messages précédents),
     utilisé pour les relances courtes et les références implicites. */
  const prevUsers = history.filter((m) => m.role === 'user' && m.text.trim());
  const prevAssistant = [...history].reverse().find((m) => m.role === 'assistant' && m.text.trim());
  const lastTopic = prevUsers.length ? makeTitle(prevUsers[prevUsers.length - 1].text).replace(/…$/, '') : '';
  const hash = [...rawPrompt].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const pick = <T,>(arr: T[]) => arr[(variant + hash) % arr.length];
  let body = '';
  const calc = p.replace(/,/g, '.').match(/(-?\d+(?:\.\d+)?)\s*([+\-*/x×])\s*(-?\d+(?:\.\d+)?)/);

  if (prevUsers.length && /(résume (notre|la) conversation|de quoi (on|nous) (parlait|avons parlé)|qu['’]avons-nous dit|rappelle-moi ce qu)/.test(p)) {
    const topics = prevUsers.slice(-5).map((m) => `- ${makeTitle(m.text).replace(/…$/, '')}`);
    body = ['Voici ce que vous m’avez demandé dans cette conversation :', '', ...topics, '',
      'Ce résumé ne reprend que vos messages visibles ci-dessus (réponse simulée, aucun modèle connecté). Lequel voulez-vous approfondir ?'].join('\n');
  } else if (prevAssistant && /^(non|pas ça|pas ca|tu te trompes|ce n['’]est pas|faux|incorrect)\b/.test(p) && p.length < 90) {
    body = `Vous avez raison de me corriger — ma réponse précédente sur **« ${lastTopic || 'ce sujet'} »** était simulée et peut être à côté. Dites-moi précisément ce qui ne va pas (un fait, le ton, le niveau de détail) et je reformule dans ce sens, sans répéter la même réponse.`;
  } else if (prevUsers.length && p.length < 70 && /^(et |aussi\b|sinon\b|alors\b|donc\b|pourquoi\b|comment ça|combien\b|lequel\b|laquelle\b|celui\b|celle\b|ça\b|cela\b|même chose|pareil\b|plus (court|long|simple|détaillé)|moins cher)/.test(p.trim())) {
    body = [
      `Dans le fil de **« ${lastTopic} »**, voici la suite logique :`,
      '',
      '- On garde le même objectif que votre message précédent, en ajustant uniquement le point que vous venez de soulever.',
      '- Si l’ajustement change le budget, le délai ou le public visé, dites-le-moi : ce sont les trois paramètres qui changent vraiment la réponse.',
      '',
      'Précisez l’élément visé par votre relance (par exemple le prix, un exemple ou une étape) et je vous réponds directement dessus plutôt qu’en général.',
    ].join('\n');
  } else if (/(avantages? et (les )?inconvénients|pour et contre|points forts et faibles)/.test(p)) {
    const subject = lastTopic || makeTitle(rawPrompt).replace(/…$/, '');
    body = ['## Pour et contre', '', `Sujet : **${subject}**`, '',
      '**Avantages**', '- Gain de temps ou de simplicité dans le cas le plus courant', '- Facile à essayer à petite échelle avant de s’engager', '',
      '**Inconvénients**', '- Moins adapté si vos contraintes sont particulières', '- Demande une vérification sur votre situation réelle', '',
      'Donnez-moi vos critères (budget, délai, niveau d’exigence) et je pondère chaque point pour votre cas.'].join('\n');
  } else if (/\b(prix|budget|combien ça coûte|combien ca coute|tarif)\b/.test(p) && !/\d/.test(p)) {
    body = `Je n’ai accès à aucun prix en direct (réponse simulée, aucune recherche connectée)${lastTopic ? `, y compris pour **« ${lastTopic} »**` : ''}. Pour estimer : fixez votre budget maximum, listez ce qui est indispensable et ce qui est optionnel, puis comparez 2 ou 3 offres réelles sur ces seuls critères. Donnez-moi votre fourchette et je vous aide à arbitrer.`;
  }

  /* Calcul simple et sûr (aucun eval) : « combien font 12 * 8 ? » */
  else if (calc && /(combien|calcul|font|vaut|=|\?)/.test(p) && p.length < 60) {
    const a = parseFloat(calc[1]); const b = parseFloat(calc[3]); const op = calc[2];
    if ((op === '/' ) && b === 0) {
      body = 'Division par zéro impossible : aucun nombre multiplié par 0 ne peut redonner le dividende.';
    } else {
      const r = op === '+' ? a + b : op === '-' ? a - b : op === '/' ? a / b : a * b;
      const fmt = (n: number) => String(Math.round(n * 1e10) / 1e10).replace('.', ',');
      body = `**${fmt(a)} ${op === 'x' || op === '×' ? '×' : op} ${fmt(b)} = ${fmt(r)}**\n\nUn autre calcul, ou le détail de la méthode ?`;
    }
  } else if (/^(merci|super merci|parfait merci|génial merci)\b/.test(p) && p.length < 40) {
    body = pick([
      'Avec plaisir ! Autre chose, ou on approfondit ce sujet ?',
      'De rien. Si vous voulez, je peux résumer ce qu’on vient de voir en quelques points.',
    ]);
  } else if (/(continue|reprends|poursuis|la suite)/.test(p) && p.length < 90) {
    body = [
      'Je reprends là où la réponse précédente s’était arrêtée :',
      '',
      '- **Le point suivant** : on passe de l’idée générale à son application concrète, avec un exemple.',
      '- **À surveiller** : le cas limite qui change souvent la conclusion.',
      '- **Pour conclure** : l’essentiel tient en une phrase — commencez petit, vérifiez, puis élargissez.',
      '',
      'Vous voulez que je développe l’exemple, ou qu’on passe à l’étape suivante ?',
    ].join('\n');
  } else if (/(plus court|résume en une phrase|en bref|trop long)/.test(p)) {
    body = 'En bref : l’essentiel est de partir de votre objectif, de choisir l’option la plus simple qui y répond, puis d’ajuster. Dites-moi le sujet précis et je vous le condense en une phrase.';
  } else if (/(donne(-moi)? un exemple|un exemple concret)/.test(p)) {
    body = [
      'Voici un exemple concret : imaginez que vous deviez l’appliquer demain matin, avec 30 minutes devant vous.',
      '',
      '1. Vous choisissez **un seul** premier pas, le plus visible.',
      '2. Vous le faites en version simple, sans chercher la perfection.',
      '3. Vous notez ce qui a marché, et c’est ce retour qui guide la suite.',
      '',
      'Donnez-moi votre situation réelle et je remplace cet exemple par le vôtre.',
    ].join('\n');
  } else if (/(quelle heure|quel jour|quelle date)/.test(p)) {
    const now = new Date();
    body = `D’après l’horloge de votre appareil, nous sommes le **${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}**, il est **${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}**.`;
  } else if (p.includes(' et aussi ') || p.includes(' ainsi que ') || (p.match(/\?/g) || []).length >= 2) {
    body = [
      'Votre demande comporte plusieurs points ; je les traite dans l’ordre :',
      '',
      '**1. Premier point** — je pars de ce que vous avez écrit et je vous donne l’essentiel, sans détour.',
      '**2. Deuxième point** — il dépend souvent du premier : une fois celui-ci tranché, la suite devient simple.',
      '',
      'Pour une réponse précise sur chacun, reformulez-les un par un ou précisez lequel compte le plus : je m’y attelle tout de suite.',
    ].join('\n');
  } else if (false) {
    body = '';
  }
  if (body) {
    /* Les ajustements mode/niveau/modèle ci-dessous s’appliquent aussi */
  } else

  if (p.includes("fond d'écran") || p.includes('fond d’écran') || p.includes('wallpaper')) {
    body = [
      'Voici un fond d’écran pensé pour votre téléphone, dans l’esprit Syva :',
      '',
      '- **Motif** : deux croissants de verre bleu-violet qui se font face, un **S** discret au centre',
      '- **Fond** : blanc cassé, avec un halo bleu très pâle derrière le motif',
      '- **Composition** : motif centré dans le tiers supérieur, pour laisser l’heure et les widgets lisibles',
      '- **Format conseillé** : 1290 × 2796 px (ou la résolution de votre écran)',
      '',
      'Vous voulez une variante sombre, plus colorée, ou avec un autre motif au centre ?',
    ].join('\n');
  } else if (p.includes('stockage')) {
    body = [
      'On libère de l’espace, dans l’ordre de ce qui rapporte le plus :',
      '',
      '1. **Vidéos et photos en double** : cherchez les rafales et les captures d’écran, ce sont souvent plusieurs gigas.',
      '2. **Applications inutilisées** : désinstallez celles que vous n’avez pas ouvertes depuis 3 mois.',
      '3. **Caches** : réseaux sociaux et messageries accumulent des fichiers temporaires ; videz leur cache dans les réglages.',
      '4. **Téléchargements** : le dossier Téléchargements garde souvent des PDF et installateurs oubliés.',
      '5. **Sauvegarde cloud** : activez la sauvegarde photo pour ne garder que des versions légères sur le téléphone.',
      '',
      'Dites-moi si vous êtes sur iPhone ou Android, et je vous guide écran par écran.',
    ].join('\n');
  } else if (p.includes('pépite') || p.includes('pepite') || p.includes('près de chez moi')) {
    body = [
      'Avec plaisir ! Pour dénicher de vraies pépites près de chez vous, dites-moi votre ville ou votre quartier, et ce qui vous fait envie :',
      '',
      '- **Manger** : la petite adresse que seuls les habitués connaissent',
      '- **Flâner** : ruelles, jardins cachés, points de vue',
      '- **Culture** : librairies, ateliers, expositions discrètes',
      '- **Nature** : un coin de verdure à moins de 15 minutes',
      '',
      'Donnez-moi le lieu et l’ambiance, je vous prépare une petite sélection.',
    ].join('\n');
  } else if (/\b(bonjour|salut|hello|coucou|bonsoir)\b/.test(p) && p.length < 40) {
    body = pick([
      'Bonjour ! Je peux vous aider à **écrire, comprendre, coder ou imaginer**. Par quoi commençons-nous ?',
      'Bonjour ! Dites-moi ce que vous avez en tête, même en vrac, je m’occupe de mettre de l’ordre.',
    ]);
  } else if (p.includes('qui es-tu') || p.includes('qui es tu') || p.includes('tu es qui') || p.includes('syva')) {
    body = [
      'Je suis **Syva**, une intelligence artificielle avec son propre symbole : deux croissants de verre bleu-violet qui se font face, et un **S** au centre.',
      '',
      'Je peux :',
      '- **Écrire** : e-mails, poèmes, histoires, résumés',
      '- **Expliquer** : des sujets compliqués, simplement',
      '- **Coder** : fonctions, débogage, idées d’apps',
      '- **Imaginer** : voyages, projets, brainstorming',
      '',
      'Essayez avec une vraie question !',
    ].join('\n');
  } else if (p.includes('poème') || p.includes('poeme') || p.includes('poésie')) {
    const theme = p.includes('lune') ? 'la lune' : p.includes('mer') ? 'la mer' : 'le ciel du soir';
    body = pick([
      `Voici un petit poème sur ${theme} :\n\n*Elle monte sans bruit sur les toits endormis,*\n*pose un verre de lumière au bord de la nuit,*\n*et les rêves, un instant, deviennent plus clairs —*\n*comme un S tracé dans l’air.*\n\nVous voulez une version plus longue, plus drôle, ou en alexandrins ?`,
      `Avec plaisir — quelques vers sur ${theme} :\n\n*Deux croissants de verre se regardent,*\n*bleu-violet, suspendus dans le noir,*\n*et entre eux, une lettre veille :*\n*c’est là que naissent les idées du soir.*\n\nJe peux continuer, changer le ton ou rimer sur un autre thème.`,
    ]);
  } else if (p.includes('vidéo') || p.includes('video') || p.includes('scénario') || p.includes('tournage')) {
    body = [
      'Voici un scénario court et efficace, pensé pour 30 secondes :',
      '',
      '**0–3 s — L’accroche** : un plan serré sur le geste signature (le café qui coule, la porte qui s’ouvre).',
      '**3–15 s — L’ambiance** : trois plans rapides du lieu, de l’équipe, d’un détail que les clients adorent.',
      '**15–25 s — La preuve** : un client qui sourit, un plat qui arrive, un avant/après.',
      '**25–30 s — L’invitation** : nom, adresse, et une phrase simple : « On vous attend. »',
      '',
      'Vous voulez que je l’adapte à votre sujet précis, avec les textes à l’écran ?',
    ].join('\n');
  } else if (p.includes('image') || p.includes('logo') || p.includes('dessin') || p.includes('illustration')) {
    body = [
      'Voici une description prête à utiliser pour générer votre image :',
      '',
      '« Illustration minimaliste, fond blanc, lumière douce, un seul sujet centré, couleurs bleu pâle et violet léger, beaucoup d’espace vide autour, style épuré et moderne. »',
      '',
      'Précisez-moi le sujet, l’ambiance (calme, joyeuse, mystérieuse) et le format, et je vous écris la description exacte.',
    ].join('\n');
  } else if (p.includes('code') || p.includes('fonction') || p.includes('javascript') || p.includes('typescript') || p.includes('python') || p.includes('programme') || p.includes('bug')) {
    if (p.includes('typescript')) {
      body = [
        'Voici une fonction TypeScript typée et lisible :',
        '',
        '```typescript',
        'interface NombreTrie {',
        '  valeurs: number[];',
        '  croissant: boolean;',
        '}',
        '',
        'function trierNombres(nombres: number[]): NombreTrie {',
        '  const valeurs = [...nombres].sort((a, b) => a - b);',
        '  return { valeurs, croissant: true };',
        '}',
        '',
        'console.log(trierNombres([5, 2, 9, 1]));',
        '// { valeurs: [1, 2, 5, 9], croissant: true }',
        '```',
        '',
        '**À retenir :** le type de retour `NombreTrie` documente la forme du résultat, et TypeScript vérifie chaque appel.',
        '',
        'Vous voulez la version générique, ou trier des objets typés (par exemple par âge) ?',
      ].join('\n');
    } else if (p.includes('python')) {
      body = [
        'Voici une fonction Python propre et commentée :',
        '',
        '```python',
        'def trier_nombres(nombres):',
        '    """Retourne une nouvelle liste triée, sans modifier l’originale."""',
        '    return sorted(nombres)',
        '',
        'print(trier_nombres([5, 2, 9, 1]))  # [1, 2, 5, 9]',
        '```',
        '',
        '**À retenir :** `sorted()` crée une copie triée, alors que `.sort()` modifie la liste en place.',
        '',
        'Vous voulez la version décroissante, ou trier des objets (par exemple par âge) ?',
      ].join('\n');
    } else {
      body = [
        'Voici une fonction JavaScript simple et fiable :',
        '',
        '```javascript',
        'function trierNombres(nombres) {',
        '  // [...nombres] copie le tableau pour ne pas modifier l’original',
        '  return [...nombres].sort((a, b) => a - b);',
        '}',
        '',
        'console.log(trierNombres([5, 2, 9, 1])); // [1, 2, 5, 9]',
        '```',
        '',
        '**Le piège classique :** sans `(a, b) => a - b`, JavaScript trie comme du texte — `10` passerait avant `2`.',
        '',
        'Vous voulez que je l’adapte : ordre décroissant, doublons retirés, ou tri d’objets ?',
      ].join('\n');
    }
  } else if (p.includes('recette') || p.includes('cuisine') || p.includes('pâtes') || p.includes('manger') || p.includes('plat')) {
    body = [
      'Voici une recette simple et rapide : **pâtes crémeuses à l’ail et au citron** (15 minutes).',
      '',
      '**Ingrédients (2 personnes)**',
      '- 200 g de pâtes',
      '- 2 gousses d’ail, 20 cl de crème, 1 citron',
      '- Parmesan, persil, huile d’olive, piment doux',
      '',
      '**Préparation**',
      '1. Faites cuire les pâtes, gardez une louche d’eau de cuisson.',
      '2. Dorez l’ail émincé 1 minute dans l’huile, sans le brûler.',
      '3. Ajoutez la crème, le zeste et le jus du citron, laissez frémir.',
      '4. Mélangez les pâtes avec un peu d’eau de cuisson : la sauce devient soyeuse.',
      '5. Parmesan, persil, un tour de moulin à poivre. C’est prêt.',
      '',
      'Vous voulez une variante végétarienne, épicée, ou avec ce qu’il vous reste dans le frigo ?',
    ].join('\n');
  } else if (p.includes('voyage') || p.includes('itinéraire') || p.includes('lisbonne') || p.includes('paris') || p.includes('vacances') || p.includes('visiter')) {
    const city = p.includes('lisbonne') ? 'Lisbonne' : p.includes('paris') ? 'Paris' : p.includes('tokyo') ? 'Tokyo' : 'votre destination';
    body = [
      `Voici un itinéraire de 3 jours à **${city}**, équilibré entre incontournables et coins plus calmes :`,
      '',
      '**Jour 1 — Découverte**',
      '- Matin : le centre historique à pied, café en terrasse',
      '- Après-midi : le quartier le plus emblématique, sans se presser',
      '- Soir : dîner dans une rue animée, spécialité locale',
      '',
      '**Jour 2 — Culture**',
      '- Matin : un grand musée ou monument, billets réservés à l’avance',
      '- Après-midi : marché local et boutiques d’artisans',
      '- Soir : point de vue au coucher du soleil',
      '',
      '**Jour 3 — Hors des sentiers**',
      '- Matin : quartier résidentiel, brunch tranquille',
      '- Après-midi : parc, librairie ou balade au bord de l’eau',
      '- Soir : votre adresse préférée du séjour, pour finir en beauté',
      '',
      'Dites-moi vos dates, votre budget et ce que vous aimez (food, musées, nature…), je vous fais une version sur mesure.',
    ].join('\n');
  } else if (p.includes('startup') || p.includes('idée') || p.includes('idee') || p.includes('brainstorm') || p.includes('anniversaire') || p.includes('nom pour')) {
    body = pick([
      [
        'Voici des pistes qui sortent du lot :',
        '',
        '- **Le fil rouge** : un thème unique décliné partout (couleur, musique, dress code) — simple, mais mémorable.',
        '- **La capsule temporelle** : chacun écrit un mot à ouvrir dans 5 ans.',
        '- **Le défi collectif** : un jeu d’équipes avec des épreuves courtes et drôles.',
        '- **Le souvenir vivant** : un mur photo instantané que les invités repartent avec.',
        '',
        'Dites-moi pour qui c’est, l’âge et le budget, et je vous construis le déroulé complet de la soirée.',
      ].join('\n'),
      [
        'Trois idées à creuser, du plus simple au plus ambitieux :',
        '',
        '1. **Un assistant de quartier** : entraide locale entre voisins (prêt d’outils, petits services), avec réputation de confiance.',
        '2. **La seconde main vérifiée** : revente d’objets avec contrôle qualité vidéo en direct.',
        '3. **Le coach d’habitudes doux** : micro-défis quotidiens, sans culpabilisation, pensés pour durer.',
        '',
        'Laquelle vous parle ? Je peux vous aider à la transformer en concept, nom et première version.',
      ].join('\n'),
    ]);
  } else if (p.includes('e-mail') || p.includes('email') || p.includes('mail') || p.includes('lettre') || p.includes('rendez-vous')) {
    body = [
      'Voici un modèle prêt à envoyer, poli et direct :',
      '',
      '---',
      '**Objet : Demande de rendez-vous**',
      '',
      'Bonjour,',
      '',
      'Je me permets de vous écrire afin de convenir d’un rendez-vous à votre convenance. Je suis disponible cette semaine, en matinée comme en fin de journée, et je m’adapterai volontiers à votre emploi du temps.',
      '',
      'Je vous remercie par avance pour votre retour, et vous souhaite une excellente journée.',
      '',
      'Bien cordialement,',
      '[Votre prénom et nom]',
      '---',
      '',
      'Vous voulez un ton plus chaleureux, plus formel, ou une version en anglais ?',
    ].join('\n');
  } else if (p.includes('résume') || p.includes('resume') || p.includes('résumer')) {
    const source = rawPrompt.replace(/^[^:]*:\s*/, '').trim();
    if (source.length > 60 && source !== rawPrompt.trim()) {
      const sentences = source.split(/(?<=[.!?])\s+/).filter(Boolean);
      const kept = sentences.slice(0, 3).join(' ');
      body = `Voici l’essentiel de votre texte :\n\n${kept}\n\n**En une phrase :** ${sentences[0] || source.slice(0, 140)}\n\nVous voulez un résumé encore plus court, ou en points clés ?`;
    } else {
      body = 'Bien sûr ! Collez-moi le texte à résumer (après les deux-points, par exemple), et je vous le rends en version courte, en points clés ou en une seule phrase.';
    }
  } else if (p.includes('traduis') || p.includes('traduire') || p.includes('en anglais')) {
    const source = rawPrompt.replace(/^[^:]*:\s*/, '').trim();
    body = source.length > 2 && source !== rawPrompt.trim()
      ? `Voici votre phrase : « ${source} ».\n\nPour une traduction juste, le contexte compte : ton formel, amical ou professionnel ? Donnez-moi la phrase complète et la situation, et je vous propose la version naturelle en anglais.`
      : 'Avec plaisir ! Écrivez la phrase à traduire après les deux-points, par exemple : « Traduis en anglais : je suis ravi de vous rencontrer ».';
  } else if (p.includes('corrige') || p.includes('corriger') || p.includes('faute')) {
    const source = rawPrompt.replace(/^[^:]*:\s*/, '').trim();
    body = source.length > 2 && source !== rawPrompt.trim()
      ? `Voici votre texte relu :\n\n« ${source.charAt(0).toUpperCase() + source.slice(1)} »\n\nJe peux aussi le rendre plus fluide, plus formel ou plus percutant — dites-moi le ton que vous visez.`
      : 'Collez-moi votre texte après les deux-points et je vous le rends corrigé, avec les principales retouches expliquées.';
  } else if (p.includes('photosynthèse') || p.includes('photosynthese')) {
    body = [
      'La photosynthèse, c’est la cuisine des plantes.',
      '',
      'Une plante prend trois ingrédients :',
      '- **la lumière** du soleil (l’énergie)',
      '- **l’eau** par ses racines',
      '- **le CO₂** de l’air par ses feuilles',
      '',
      'Avec ça, elle fabrique son sucre — sa nourriture — et rejette de l’**oxygène** en cadeau. C’est grâce à ce petit miracle, répété par des milliards de feuilles, que nous pouvons respirer.',
      '',
      'Vous voulez l’explication niveau collège, ou la version chimique complète ?',
    ].join('\n');
  } else if (p.includes('sport') || p.includes('santé') || p.includes('bienfait')) {
    body = [
      'Les bienfaits du sport, en 5 points :',
      '',
      '1. **Cœur plus fort** : meilleure circulation, tension régulée.',
      '2. **Esprit plus clair** : mémoire, concentration et humeur en hausse.',
      '3. **Sommeil profond** : on s’endort plus vite, on récupère mieux.',
      '4. **Corps plus solide** : muscles, os et articulations renforcés.',
      '5. **Énergie au quotidien** : moins de fatigue, plus d’endurance.',
      '',
      'Vous voulez un programme doux pour débuter, adapté à votre emploi du temps ?',
    ].join('\n');
  } else if (p.includes('organise') || p.includes('organiser') || p.includes('semaine') || p.includes('plan')) {
    body = [
      'Voici un plan simple et réaliste, en 4 temps :',
      '',
      '**1. Clarifier** — Listez tout ce qui vous trotte dans la tête, sans trier.',
      '**2. Prioriser** — Choisissez 3 priorités maximum. Le reste est du bonus.',
      '**3. Bloquer** — Mettez chaque priorité dans un créneau précis de votre agenda.',
      '**4. Respirer** — Gardez 20 % de temps libre : c’est là que les imprévus se gèrent sans stress.',
      '',
      'Donnez-moi vos tâches de la semaine et je vous construis le planning jour par jour.',
    ].join('\n');
  } else if (p.includes('explique') || p.includes('c’est quoi') || p.includes("c'est quoi") || p.includes('pourquoi') || p.includes('comment')) {
    const topic = rawPrompt.replace(/^(explique(-moi)?|dis-moi)\s*/i, '').replace(/\?+$/, '').trim();
    body = [
      `Bonne question. Voici **${topic || 'le sujet'}** expliqué simplement :`,
      '',
      'Imaginez-le comme une mécanique en trois pièces : **ce qui entre**, **ce qui se transforme**, et **ce qui en sort**. La plupart des confusions viennent du fait qu’on mélange ces trois étapes.',
      '',
      '- D’abord, on identifie les éléments de départ.',
      '- Ensuite, on regarde comment ils interagissent.',
      '- Enfin, on observe le résultat — et ce qu’il change concrètement.',
      '',
      'Vous voulez que je descende dans le détail, avec un exemple concret, ou que je reste sur l’idée générale ?',
    ].join('\n');
  } else {
    const topic = makeTitle(rawPrompt).replace(/…$/, '');
    const contextLine = lastTopic && lastTopic.toLowerCase() !== topic.toLowerCase()
      ? `Je relie ça à votre message précédent sur **« ${lastTopic} »** : si ce n’est pas le même sujet, dites-le-moi et je repars de zéro.`
      : 'Je n’ai pas encore de contexte dans cette conversation : un détail de plus rendra la réponse bien plus juste.';
    body = pick([
      [
        `Intéressant — parlons de **« ${topic} »**.`,
        '',
        contextLine,
        '',
        'Je préfère être honnête : mes réponses sont simulées localement, je n’ai ni recherche web ni connaissances en direct sur ce sujet précis. Voici en revanche comment je l’aborderais avec vous :',
        '- **Comprendre** : qu’est-ce que vous cherchez exactement, et pour quand ?',
        '- **Explorer** : je peux vous proposer plusieurs angles, du plus simple au plus original.',
        '- **Concrétiser** : on transforme la meilleure idée en étapes claires.',
        '',
        'Donnez-moi un peu plus de contexte (votre objectif, vos contraintes, votre style) et je vous fais une réponse sur mesure.',
      ].join('\n'),
      [
        `Je vois. Pour **« ${topic} »**, je vous propose de commencer par l’essentiel, puis d’affiner ensemble.`,
        '',
        'Trois pistes possibles :',
        '1. La version **rapide** : l’essentiel en quelques lignes.',
        '2. La version **complète** : détaillée, avec exemples.',
        '3. La version **créative** : originale, quitte à sortir des sentiers battus.',
        '',
        'Laquelle vous préférez ? Ou précisez-moi votre besoin et je m’en occupe directement.',
      ].join('\n'),
    ]);
  }

  if (p.includes('compare') || p.includes('comparaison') || p.includes('tableau')) {
    body = [
      '## Comparaison',
      '',
      '| Critère | Option A | Option B |',
      '| --- | --- | --- |',
      '| Simplicité | Élevée | Moyenne |',
      '| Coût | Faible | Plus élevé |',
      '| Flexibilité | Limitée | Grande |',
      '| Idéal pour | Démarrer vite | Durée et évolutions |',
      '',
      'Dites-moi vos critères prioritaires et je tranche avec vous, chiffres à l’appui.',
    ].join('\n');
  }

  if (p.includes('pièce jointe mentionnée') || p.includes('à propos de la pièce jointe')) {
    body = 'Je n’ai pas lu le contenu du fichier mentionné : seul son nom m’a été indiqué, je ne peux donc pas l’analyser ni le résumer. Voici ce que je peux faire à partir de votre message :\n\n' + body;
  }
  if (mode === 'creatif' && model !== 'flash') {
    body += '\n\n*Mode Créatif :* je peux pousser cette idée plus loin — version audacieuse, poétique ou décalée, dites-moi la direction.';
  }
  if (mode === 'analyse') {
    body += '\n\n**Points de vigilance :** vérifiez les hypothèses de départ, les cas limites et ce qui changerait la conclusion.';
  }
  if (mode === 'construction') {
    body += '\n\n**Prochaine étape concrète :** choisissez le premier livrable, je vous écris le plan d’action détaillé (étapes, délais, critères de réussite).';
  }
  if (level === 'rapide' && body.length > 520) {
    const cut = body.slice(0, 480);
    body = cut.slice(0, cut.lastIndexOf('\n')) + '\n\n*Niveau Rapide : l’essentiel. Passez en Approfondi pour le détail.*';
  }
  if (level === 'approfondi' || level === 'expert') {
    body += level === 'expert'
      ? '\n\n**Nuances (niveau Expert) :** le contexte change souvent la bonne réponse ; précisez vos contraintes réelles et je pondère chaque option, avec ses limites.'
      : '\n\n**Pour aller plus loin :** je peux détailler chaque point avec un exemple concret adapté à votre situation.';
  }

  if (model === 'flash' && body.length > 700) {
    const cut = body.slice(0, 640);
    body = cut.slice(0, cut.lastIndexOf('\n')) + '\n\n*Mode Flash : version courte. Passez en Syva Pro pour le détail complet.*';
  }
  if ((model === 'pro' || model === 'auto') && body.length > 300 && !body.includes('En résumé')) {
    body += '\n\n**En résumé :** l’essentiel est ci-dessus — dites-moi quel point vous voulez que j’approfondisse.';
  }
  return body;
}

/* ---------- Rendu léger du texte ---------- */

function renderInline(text: string, keyBase: string) {
  const parts = text.split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    const k = `${keyBase}-${i}`;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) return <a key={k} href={link[2]} target="_blank" rel="noopener" title={link[2]} className="break-all text-[var(--accent)] underline underline-offset-2">{link[1]}</a>;
    if (/^https?:\/\//.test(part)) return <a key={k} href={part} target="_blank" rel="noopener" title={part} className="break-all text-[var(--accent)] underline underline-offset-2">{part}</a>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={k} className="font-semibold">{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={k}>{part.slice(1, -1)}</em>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={k} className="rounded bg-[var(--surface)] px-1 py-0.5 font-mono text-[0.85em]">{part.slice(1, -1)}</code>;
    return <span key={k}>{part}</span>;
  });
}

function copyPlain(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

/* Coloration syntaxique légère, 100 % locale */
function highlightCode(code: string, activeLine = -1, wrap = false) {
  const tokenRe = /(\/\/.*$|#.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:function|return|const|let|var|if|else|for|while|def|import|from|class|new|await|async|print|True|False|None|true|false|null|in|of)\b|\b\d+(?:\.\d+)?\b)/gm;
  return code.split('\n').map((line, li) => {
    const parts = line.split(tokenRe).filter((p) => p !== undefined && p !== '');
    return (
      <div
        key={li}
        className={`flex min-h-[1.45em] rounded-md px-2 ${wrap ? '' : 'w-max min-w-full'} ${li === activeLine ? 'code-chunk code-line-active' : ''}`}
      >
        <span aria-hidden="true" className="w-7 shrink-0 select-none pr-3 text-right text-[11px] leading-[1.9] text-[var(--faint)]">
          {li + 1}
        </span>
        <span className="min-w-0 flex-1">
        {parts.map((part, i) => {
          let cls = '';
          if (/^(\/\/|#)/.test(part)) cls = 'tok-comment';
          else if (/^["'`]/.test(part)) cls = 'tok-string';
          else if (/^\d/.test(part)) cls = 'tok-number';
          else if (/^[A-Za-z]+$/.test(part) && /^(function|return|const|let|var|if|else|for|while|def|import|from|class|new|await|async|print|True|False|None|true|false|null|in|of)$/.test(part)) cls = 'tok-keyword';
          return cls ? <span key={i} className={cls}>{part}</span> : <span key={i}>{part}</span>;
        })}
        {li === activeLine && <span aria-hidden="true" className="stream-caret" />}
        </span>
        {line === '' ? ' ' : null}
      </div>
    );
  });
}

function CodeBlock({ code, lang, streaming }: { code: string; lang?: string; streaming?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);
  const startedRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  /* Durée d’écriture mesurée seulement si le bloc a été vu en streaming */
  useEffect(() => {
    if (streaming && startedRef.current == null) startedRef.current = Date.now();
    if (!streaming && startedRef.current != null) {
      setDuration((Date.now() - startedRef.current) / 1000);
      startedRef.current = null;
    }
  }, [streaming]);
  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
  }, []);
  const [expanded, setExpanded] = useState(false);
  const [wrap, setWrap] = useState(false);
  const lines = code.split('\n');
  const isLong = lines.length > 12;
  const shown = isLong && !expanded ? lines.slice(0, 12).join('\n') : code;
  const label = lang ? lang.charAt(0).toUpperCase() + lang.slice(1) : 'Code';
  return (
    <div className={`group/code glass-soft relative my-4 overflow-hidden rounded-[24px] ${streaming ? 'code-card-in' : ''}`}>
      <div className="flex items-center gap-1 px-3.5 pb-1 pt-2.5">
        <span className="flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-[var(--muted)]">
          <Code size={13} /> {label}
          <span className="font-normal normal-case tracking-normal text-[var(--faint)]">
            · {lines.length} ligne{lines.length > 1 ? 's' : ''}
          </span>
        </span>
        <span className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            title={wrap ? 'Ne pas revenir à la ligne' : 'Revenir à la ligne'}
            aria-label={wrap ? 'Désactiver le retour à la ligne du code' : 'Activer le retour à la ligne du code'}
            aria-pressed={wrap}
            onClick={() => setWrap((w) => !w)}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium transition hover:bg-[var(--panel)] hover:text-[var(--text)] ${wrap ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}`}
          >
            <WrapText size={13} /> Lignes
          </button>
          <button
            type="button"
            title={streaming ? 'Copie disponible à la fin de l’écriture' : 'Copier le code'}
            aria-label="Copier le code"
            disabled={!!streaming}
            onClick={() => {
              const ok = copyPlain(code);
              setCopied(ok);
              setCopyFailed(!ok);
              if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
              copyTimerRef.current = window.setTimeout(() => { setCopied(false); setCopyFailed(false); }, 1800);
            }}
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium text-[var(--muted)] transition hover:bg-[var(--panel)] hover:text-[var(--text)] disabled:opacity-40"
          >
            <span key={copied ? 'check' : 'copy'} className="swap-in inline-flex">
              {copied ? <Check size={13} className="text-[var(--accent)]" /> : <Copy size={13} />}
            </span>
            {copied ? 'Copié !' : copyFailed ? 'Copie impossible' : 'Copier'}
          </button>
        </span>
      </div>
      <div className="relative">
        <pre className={`thin-scroll select-text px-2 pb-3.5 pt-1 font-mono text-[13px] leading-relaxed ${wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'overflow-x-auto'}`}>
          {highlightCode(shown, streaming ? shown.split('\n').length - 1 : -1, wrap)}
        </pre>
        {isLong && !expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[var(--surface)] to-transparent" />
        )}
      </div>
      {(streaming || duration != null) && (
        <p aria-live="polite" className="flex items-center gap-1.5 px-4 pb-2.5 text-[12px] text-[var(--faint)]">
          {streaming ? (
            <>
              <span className="petal-active h-1.5 w-1.5 rounded-full bg-[#7c5cff]" />
              Écriture du code… {lines.length} ligne{lines.length > 1 ? 's' : ''}
            </>
          ) : (
            <>
              <Check size={12} className="text-[#7c5cff]" />
              Terminé · {lines.length} ligne{lines.length > 1 ? 's' : ''}
              {duration != null ? ` · ${duration.toFixed(1).replace('.', ',')} s` : ''}
            </>
          )}
        </p>
      )}
      {isLong && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
          className="flex w-full items-center justify-center gap-1 border-t border-[var(--border)] py-2 text-[13px] font-medium text-[var(--muted)] transition hover:bg-[var(--panel)] hover:text-[var(--text)]"
        >
          {expanded ? 'Réduire le code' : `Développer le code (${lines.length} lignes)`}
          <ChevronDown size={14} className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </div>
  );
}

/* Liens réellement présents dans le texte (aucune source inventée) */
function extractLinks(text: string): { label: string; href: string }[] {
  const found: { label: string; href: string }[] = [];
  const seen = new Set<string>();
  const md = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = md.exec(text)) !== null) {
    if (!seen.has(m[2])) { seen.add(m[2]); found.push({ label: m[1], href: m[2] }); }
  }
  const bare = /(?<!\()https?:\/\/[^\s)]+/g;
  while ((m = bare.exec(text)) !== null) {
    const href = m[0].replace(/[.,;]+$/, '');
    if (!seen.has(href)) {
      seen.add(href);
      let host = href;
      try { host = new URL(href).hostname.replace(/^www\./, ''); } catch { /* URL brute */ }
      found.push({ label: host, href });
    }
  }
  return found.slice(0, 6);
}

function LinkRefs({ text }: { text: string }) {
  const links = extractLinks(text);
  if (links.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <span className="text-[12px] text-[var(--faint)]">Liens cités :</span>
      {links.map((l) => (
        <a
          key={l.href}
          href={l.href}
          target="_blank"
          rel="noopener"
          title={l.href}
          className="flex max-w-full items-center gap-1.5 rounded-full bg-[var(--surface)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--accent)]"
        >
          <Link2 size={12} className="shrink-0" />
          <span className="truncate">{l.label}</span>
        </a>
      ))}
    </div>
  );
}

function MessageBody({ text, streaming }: { text: string; streaming?: boolean }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let code: string[] | null = null;
  let codeLang = '';
  let table: string[][] = [];
  const flushTable = (key: string) => {
    if (table.length < 2) { table = []; return; }
    const [head, ...rows] = table;
    blocks.push(
      <div key={key} className="my-3 overflow-x-auto rounded-2xl border border-[var(--border)]">
        <table className="w-full min-w-[340px] border-collapse text-[14px]">
          <thead>
            <tr className="bg-[var(--surface)] text-left">
              {head.map((c, j) => <th key={j} className="px-3 py-2 font-semibold">{renderInline(c, `${key}-h${j}`)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-t border-[var(--border)]">
                {row.map((c, j) => <td key={j} className="px-3 py-2">{renderInline(c, `${key}-${r}-${j}`)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
    table = [];
  };
  lines.forEach((line, i) => {
    if (line.trim().startsWith('```')) {
      flushTable(`t${i}`);
      if (code) {
        blocks.push(<CodeBlock key={i} code={code.join('\n')} lang={codeLang} streaming={streaming} />);
        code = null;
        codeLang = '';
      } else {
        code = [];
        codeLang = line.trim().slice(3).trim().split(/\s+/)[0] || '';
      }
      return;
    }
    if (code) { code.push(line); return; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) table.push(cells);
      return;
    }
    flushTable(`t${i}`);
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const cls = heading[1].length === 1 ? 'text-[20px]' : heading[1].length === 2 ? 'text-[17px]' : 'text-[15px]';
      blocks.push(<p key={i} className={`pb-1 pt-3 font-semibold tracking-tight ${cls}`}>{renderInline(heading[2], `l${i}`)}</p>);
      return;
    }
    if (line.trim() === '---') { blocks.push(<hr key={i} className="my-3 border-[var(--border)]" />); return; }
    if (line.trim() === '') { blocks.push(<div key={i} className="h-2" />); return; }
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      blocks.push(
        <blockquote key={i} className="my-1.5 border-l-[3px] border-[#7c5cff]/50 py-0.5 pl-3.5 italic text-[var(--muted)]">
          {renderInline(quote[1], `l${i}`)}
        </blockquote>,
      );
      return;
    }
    const bullet = line.match(/^(\s*)- (.*)$/);
    if (bullet) {
      const indent = Math.min(Math.floor(bullet[1].length / 2), 3);
      blocks.push(
        <div key={i} className="flex gap-2.5 py-0.5" style={{ marginLeft: indent * 18 }}>
          <span className={`mt-[10px] shrink-0 rounded-full bg-[var(--faint)] ${indent > 0 ? 'h-1 w-1' : 'h-1.5 w-1.5'}`} />
          <span>{renderInline(bullet[2], `l${i}`)}</span>
        </div>,
      );
      return;
    }
    const num = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
    if (num) {
      const indent = Math.min(Math.floor(num[1].length / 2), 3);
      blocks.push(
        <div key={i} className="flex gap-2.5 py-0.5" style={{ marginLeft: indent * 18 }}>
          <span className="shrink-0 font-semibold">{num[2]}.</span>
          <span>{renderInline(num[3], `l${i}`)}</span>
        </div>,
      );
      return;
    }
    blocks.push(<p key={i} className="py-0.5">{renderInline(line, `l${i}`)}</p>);
  });
  flushTable('t-end');
  if (code) {
    blocks.push(<CodeBlock key="code-end" code={(code as string[]).join('\n')} lang={codeLang} streaming={streaming} />);
  }
  return <div className="select-text text-[16px] leading-[1.65] [overflow-wrap:anywhere]">{blocks}</div>;
}

/* ---------- Raisonnement & animations d’action ---------- */

const ACTION_META: Record<ActionKind, { steps: string[]; duration: number }> = {
  reflexion: { steps: ['Réflexion…', 'Organisation des idées…', 'Préparation de la réponse…'], duration: 2400 },
  analyse: { steps: ['Analyse en cours…', 'Lecture des éléments clés…', 'Croisement des informations…'], duration: 2800 },
  code: { steps: ['Écriture du code…', 'Structuration de la fonction…', 'Vérification de la syntaxe…'], duration: 3000 },
  extraction: { steps: ['Extraction…', 'Repérage des données…', 'Mise en forme des résultats…'], duration: 2800 },
  image: { steps: ['Création de l’image…', 'Composition de la scène…', 'Affinage des détails…'], duration: 3600 },
  video: { steps: ['Création de la vidéo…', 'Découpage des plans…', 'Montage de l’aperçu…'], duration: 3600 },
  recherche: { steps: ['Recherche…', 'Consultation des sources…', 'Tri des résultats…'], duration: 3000 },
  lecture: { steps: ['Lecture du fichier…', 'Parcours des pages…', 'Repérage des passages utiles…'], duration: 2800 },
};

function detectAction(rawPrompt: string): ActionKind {
  const p = rawPrompt.toLowerCase();
  if (/(vidéo|video|scénario|tournage|montage|clip)/.test(p)) return 'video';
  if (/(image|logo|dessin|illustration|fond d’écran|fond d'écran|wallpaper|photo|affiche)/.test(p)) return 'image';
  if (/(code|fonction|javascript|typescript|python|programme|bug|script|développe|developpe)/.test(p)) return 'code';
  if (/(extrai|extraction|récupère les|recupere les|liste les données|données de)/.test(p)) return 'extraction';
  if (/(fichier|pdf|document|lis ce|lis le|lecture de)/.test(p)) return 'lecture';
  if (/(recherche|cherche|trouve|près de chez moi|pres de chez moi|pépite|pepite|actualité|actualite|où trouver|ou trouver)/.test(p)) return 'recherche';
  if (/(analyse|analyser|compare|comparer|stockage|pourquoi|explique|diagnostic|évalue|evalue)/.test(p)) return 'analyse';
  return 'reflexion';
}

function makeReasoning(rawPrompt: string, action: ActionKind): string {
  const topic = makeTitle(rawPrompt).replace(/…$/, '');
  const middle: Record<ActionKind, string[]> = {
    reflexion: [
      'Je repère ce qui compte vraiment dans la demande, et ce qui peut rester simple.',
      'Je choisis un angle clair, puis j’ordonne les idées du plus important au plus détaillé.',
    ],
    analyse: [
      'Je décompose le sujet en éléments séparés pour les examiner un par un.',
      'Je croise ensuite ces éléments pour faire ressortir ce qui explique l’ensemble.',
    ],
    code: [
      'Je définis d’abord ce que le code doit recevoir et ce qu’il doit renvoyer.',
      'J’écris une version simple et lisible, puis je vérifie les cas limites.',
    ],
    extraction: [
      'Je parcours le contenu pour repérer les informations demandées.',
      'Je les trie et je les mets en forme pour qu’elles se lisent d’un coup d’œil.',
    ],
    image: [
      'Je compose la scène : sujet au centre, lumière douce, beaucoup d’espace autour.',
      'J’ajuste les couleurs dans l’esprit Syva, bleu pâle et violet léger.',
    ],
    video: [
      'Je découpe l’idée en plans courts, avec une accroche dès les premières secondes.',
      'Je place ensuite le moment fort, puis l’invitation finale.',
    ],
    recherche: [
      'Je lance la recherche avec les mots les plus précis de la demande.',
      'Je trie les résultats pour ne garder que ce qui répond vraiment à la question.',
    ],
    lecture: [
      'Je parcours le document page par page pour en saisir la structure.',
      'Je note les passages importants avant de préparer la synthèse.',
    ],
  };
  return [
    `Je commence par cerner la demande : « ${topic} ».`,
    ...middle[action],
    'Je vérifie enfin le ton et la clarté avant de répondre.',
  ].join('\n');
}

function formatSeconds(s: number): string {
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rest = Math.round(s - m * 60);
    return `${m} min ${rest} s`;
  }
  return `${s.toFixed(1).replace('.', ',')} s`;
}

function Expandable({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      className="expandable"
      style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}
      aria-hidden={!open}
    >
      <div>{children}</div>
    </div>
  );
}

/* Réponse longue : hauteur limitée, coupure à une fin de paragraphe ou de phrase */
function splitLong(text: string): [string, string] | null {
  if (text.length <= 1700 && text.split('\n').length <= 30) return null;
  let cut = -1;
  const para = text.lastIndexOf('\n\n', 1250);
  if (para > 450) cut = para;
  if (cut === -1) {
    const sentence = Math.max(
      text.lastIndexOf('. ', 1250), text.lastIndexOf('! ', 1250),
      text.lastIndexOf('? ', 1250), text.lastIndexOf('.\n', 1250),
    );
    if (sentence > 450) cut = sentence + 1;
  }
  if (cut === -1) {
    const nl = text.lastIndexOf('\n', 1250);
    cut = nl > 450 ? nl : 1100;
  }
  /* Ne jamais couper au milieu d’un bloc de code */
  const fences = (text.slice(0, cut).match(/```/g) || []).length;
  if (fences % 2 === 1) {
    const close = text.indexOf('```', cut);
    if (close !== -1) {
      const after = text.indexOf('\n', close);
      cut = after === -1 ? text.length : after;
    }
  }
  if (cut >= text.length - 80) return null;
  return [text.slice(0, cut).trimEnd(), text.slice(cut).trimStart()];
}

/* Mémoïsé : pendant le streaming, les anciens messages ne sont pas re-parsés */
const LongMessage = memo(function LongMessage({ text, streaming }: { text: string; streaming?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const parts = streaming ? null : splitLong(text);
  if (!parts) return <MessageBody text={text} streaming={streaming} />;
  const [head, rest] = parts;
  return (
    <div>
      <MessageBody text={head} />
      <div className="relative">
        <Expandable open={expanded}>
          <MessageBody text={rest} />
        </Expandable>
        {!expanded && (
          <div aria-hidden="true" className="pointer-events-none -mt-12 h-12 bg-gradient-to-t from-[var(--bg)] to-transparent" />
        )}
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        title={expanded ? 'Replier la réponse' : 'Afficher toute la réponse'}
        onClick={() => setExpanded((e) => !e)}
        className="mt-1.5 flex items-center gap-1 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium transition hover:bg-[var(--surface-hover)]"
      >
        {expanded ? 'Afficher moins' : 'Afficher plus'}
        <ChevronDown size={15} className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} />
      </button>
    </div>
  );
});

/* Pièces jointes visuelles (nom seulement : aucun fichier n’est envoyé ni lu) */
function AttachmentChips({ names, onRemove }: { names: string[]; onRemove?: (name: string) => void }) {
  if (names.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {names.map((name) => {
        const isImage = /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(name);
        return (
          <span
            key={name}
            title={`${name} — fichier simplement mentionné par son nom : contenu non lu, aucun fichier envoyé`}
            aria-label={`${name}, fichier simplement mentionné par son nom, contenu non lu`}
            className="msg-in glass-chip flex max-w-full items-center gap-2 rounded-2xl py-1.5 pl-2.5 pr-2 text-[13px] font-medium"
          >
            {isImage
              ? <ImageIcon size={15} className="shrink-0 text-[#7c5cff]" />
              : <FileText size={15} className="shrink-0 text-[var(--accent)]" />}
            <span className="max-w-[180px] truncate">{name}</span>
            <span className="shrink-0 rounded-md bg-[var(--warn-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--warn-text)]">
              Non lu
            </span>
            {name.includes('.') && (
              <span aria-hidden="true" className="shrink-0 rounded-md bg-[var(--panel)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {name.split('.').pop()}
              </span>
            )}
            {onRemove && (
              <button
                type="button"
                aria-label={`Retirer la pièce jointe ${name}`}
                title="Retirer avant l’envoi"
                onClick={() => onRemove(name)}
                className="shrink-0 rounded-full p-0.5 text-[var(--muted)] transition hover:bg-[var(--panel)] hover:text-[var(--danger)]"
              >
                <X size={14} />
              </button>
            )}
          </span>
        );
      })}
    </div>
  );
}

/* Message utilisateur : tronqué avec « Voir plus » si trop long (mémoïsé) */
const UserMessage = memo(function UserMessage({
  text, attachments, fresh, versionKey,
  editing, draft, onDraft, onCancel, onSave,
}: {
  text: string; attachments?: string[];
  fresh?: boolean; versionKey?: number;
  editing?: boolean; draft?: string;
  onDraft?: (value: string) => void; onCancel?: () => void; onSave?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  /* L’animation d’arrivée ne joue qu’au montage, jamais au re-rendu */
  const [freshMount] = useState(!!fresh);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const isLong = text.length > 420 || text.split('\n').length > 7;
  const canSave = !!draft && draft.trim().length > 0 && draft.trim() !== text;
  /* Éditeur : hauteur automatique, curseur en fin de texte à l’ouverture */
  useEffect(() => {
    const ta = editRef.current;
    if (!editing || !ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 260) + 'px';
  }, [editing, draft]);
  useEffect(() => {
    if (!editing) return;
    const ta = editRef.current;
    if (ta) {
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
  }, [editing]);
  /* Changement de version : fondu/flou sans démonter la bulle (morphing préservé) */
  const [swapped, setSwapped] = useState(false);
  const prevVersionRef = useRef(versionKey);
  useEffect(() => {
    if (prevVersionRef.current !== versionKey) {
      prevVersionRef.current = versionKey;
      setSwapped(true);
    }
  }, [versionKey]);
  return (
    <div
      className={`${freshMount ? 'bubble-in' : swapped ? 'swap-in' : 'msg-in'} flex flex-col items-end`}
    >
      {attachments && attachments.length > 0 && (
        <div className="mb-1.5 flex max-w-[85%] justify-end sm:max-w-[70%]">
          <AttachmentChips names={attachments} />
        </div>
      )}
      {(text || editing) && (
      <div
        className={`bubble-morph relative overflow-hidden bg-[var(--surface)] ${
          editing
            ? 'w-full max-w-full rounded-[20px] shadow-[0_2px_16px_rgba(60,90,140,0.12)] ring-1 ring-[var(--border)] sm:max-w-[88%]'
            : 'max-w-[85%] rounded-3xl sm:max-w-[70%]'
        }`}
      >
        {editing ? (
          <div className="px-4 pb-3 pt-3">
            <textarea
              ref={editRef}
              value={draft || ''}
              onChange={(e) => onDraft?.(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (canSave) onSave?.();
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancel?.();
                }
              }}
              rows={2}
              aria-label="Modifier le message"
              className="thin-scroll max-h-[260px] w-full resize-none bg-transparent text-[16px] leading-[1.55] [overflow-wrap:anywhere]"
            />
            <div className="edit-row-in mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full px-4 py-2 text-sm font-medium transition hover:bg-[var(--panel)]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!canSave}
                onClick={onSave}
                className="btn-solid rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-30"
              >
                Enregistrer et renvoyer
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              className="user-msg-body select-text overflow-hidden px-6 py-3.5 text-[16px] leading-[1.6] [overflow-wrap:anywhere]"
              style={{ maxHeight: !isLong || expanded ? '8000px' : '118px' }}
            >
              <span className="whitespace-pre-wrap">{text}</span>
            </div>
            {isLong && !expanded && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[var(--surface)] to-transparent" />
            )}
          </>
        )}
      </div>
      )}
      {isLong && !editing && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
          className="mt-1 flex items-center gap-0.5 rounded-full px-2 py-1 text-[13px] font-medium text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          {expanded ? 'Voir moins' : 'Voir plus'}
          <ChevronDown size={14} className={`transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </div>
  );
});

/* ---------- Thinking Timeline ----------
   Étapes honnêtes : la démo ne présente jamais une étape simulée comme une
   action réelle. Pastilles « sources » uniquement pour les pièces jointes
   réellement mentionnées par l’utilisateur (nom seulement). */
const TIMELINE_STEPS: Record<ActionKind, string[]> = {
  reflexion: ['Lecture de votre demande', 'Préparation de la réponse (démo)', 'Mise en forme de la réponse'],
  analyse: ['Lecture de votre demande', 'Analyse des éléments clés (démo)', 'Préparation de la réponse'],
  code: ['Lecture de votre demande', 'Écriture du code (démo)', 'Vérification de la syntaxe'],
  extraction: ['Lecture de votre demande', 'Repérage des informations (démo)', 'Mise en forme des résultats'],
  image: ['Lecture de votre demande', 'Préparation de la description d’image (démo)', 'Affinage des détails'],
  video: ['Lecture de votre demande', 'Découpage des plans (démo)', 'Préparation du scénario'],
  recherche: ['Lecture de votre demande', 'Recherche simulée (démo, aucune source consultée)', 'Tri des idées'],
  lecture: ['Lecture du nom de la pièce jointe', 'Préparation de la synthèse (démo)', 'Mise en forme de la réponse'],
};

function StepCheck() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <circle cx="8" cy="8" r="8" fill="#7c5cff" className="check-disc" />
      <path
        d="M4.8 8.2 7 10.3 11.2 5.9" fill="none" stroke="#fff" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" className="check-path"
      />
    </svg>
  );
}

function Ticker({ value }: { value: number }) {
  return (
    <span className="inline-flex h-[1.2em] items-start overflow-hidden align-bottom">
      <span key={value} className="tick-roll tabular-nums">{value}</span>
    </span>
  );
}

function SourceChips({ sources, resolved }: { sources: string[]; resolved: boolean }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? sources : sources.slice(0, 4);
  const chipCls =
    'flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium ring-1 ring-[var(--border)]';
  if (!resolved) {
    /* Skeletons à la géométrie des vraies pastilles : aucun saut de mise en page */
    return (
      <div className="flex flex-wrap gap-1.5" aria-hidden="true">
        {sources.slice(0, 4).map((name) => (
          <span key={name} className={`${chipCls} skel-shimmer`}>
            <span className="h-3 w-3 shrink-0 rounded-full bg-[var(--skel)]" />
            <span className="max-w-[160px] truncate text-transparent">{name}</span>
          </span>
        ))}
        {sources.length > 4 && (
          <span className={`${chipCls} skel-shimmer`}>
            <span className="text-transparent">Afficher plus ({sources.length - 4})</span>
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((name, i) => {
        const isImage = /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(name);
        return (
          <span
            key={name}
            title={`${name} (mentionné par son nom, aucun fichier lu)`}
            className={`${chipCls} step-in bg-[var(--surface)] text-[var(--muted)]`}
            style={{ animationDelay: `${i * 0.05}s` }}
          >
            {isImage
              ? <ImageIcon size={13} className="shrink-0 text-[#7c5cff]" />
              : <FileText size={13} className="shrink-0 text-[var(--accent)]" />}
            <span className="max-w-[160px] truncate">{name}</span>
            <span className="shrink-0 rounded-md bg-[var(--warn-bg)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--warn-text)]">
              Non lu
            </span>
          </span>
        );
      })}
      {sources.length > 4 && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((s) => !s)}
          className={`${chipCls} bg-[var(--surface)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)]`}
        >
          {showAll ? 'Afficher moins' : `Afficher plus (${sources.length - 4})`}
          <ChevronDown size={13} className={`transition-transform duration-300 ${showAll ? 'rotate-180' : ''}`} />
        </button>
      )}
    </div>
  );
}

const ThinkingTimeline = memo(function ThinkingTimeline({
  action, live, elapsed, durationMs, sources, reasoning, children,
}: {
  action: ActionKind; live: boolean; elapsed: number; durationMs?: number;
  sources?: string[]; reasoning?: string; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(live);
  const steps = TIMELINE_STEPS[action];
  const progress = live ? Math.min((elapsed * 1000) / (durationMs || 3000), 1) : 1;
  const activeStep = live ? Math.min(Math.floor(progress * steps.length), steps.length - 1) : -1;
  const visibleCount = live ? activeStep + 1 : steps.length;
  const sourcesResolved = !live || progress > 0.35;
  return (
    <div className="mb-2">
      <span className="sr-only" aria-live="polite">
        {live ? steps[activeStep] : `Réflexion terminée en ${formatSeconds(elapsed)}`}
      </span>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full py-1 pr-2 text-left text-[13.5px] text-[var(--muted)] transition hover:text-[var(--text)]"
      >
        {live ? (
          <>
            <span className="shimmer-text text-[15px] font-medium">Réflexion</span>
            <span className="text-[13px] text-[var(--faint)]">
              <Ticker value={Math.max(1, Math.ceil(elapsed))} /> s
            </span>
          </>
        ) : (
          <span>{elapsed > 0.05 ? `A réfléchi pendant ${formatSeconds(elapsed)}` : 'Réflexion terminée'}</span>
        )}
        <ChevronRight size={15} className={`transition-transform duration-300 ${open ? 'rotate-90' : ''}`} />
      </button>
      {/* Reste monté : replier/déplier ne rejoue jamais les animations */}
      <Expandable open={open}>
        <div className="pb-1 pt-1">
          <ol className="relative ml-[7px]">
            <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-px bg-[var(--border)]" />
            {steps.slice(0, visibleCount).map((label, i) => {
              const state = i === activeStep ? 'active' : 'done';
              return (
                <li key={label} className="step-in relative flex items-center gap-3 py-[5px] pl-0">
                  <span className="relative z-10 flex h-4 w-4 -translate-x-1/2 items-center justify-center">
                    {state === 'done' ? (
                      <StepCheck />
                    ) : (
                      <span className="petal-active h-2.5 w-2.5 rotate-45 rounded-[3px] bg-gradient-to-br from-[#3d8bff] to-[#7c5cff]" />
                    )}
                  </span>
                  <span className={`-ml-1 text-[14px] leading-snug [overflow-wrap:anywhere] ${
                    state === 'active' ? 'shimmer-text font-medium' : 'text-[var(--muted)]'
                  }`}>
                    {label}
                  </span>
                </li>
              );
            })}
            {live && visibleCount < steps.length && (
              <li aria-hidden="true" className="relative flex items-center gap-3 py-[5px]">
                <span className="relative z-10 flex h-4 w-4 -translate-x-1/2 items-center justify-center">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--faint)] opacity-50" />
                </span>
                <span className="skel-shimmer -ml-1 h-2.5 w-40 max-w-[60%] rounded-full" />
              </li>
            )}
          </ol>
          {sources && sources.length > 0 && (
            <div className="ml-6 mt-2">
              <p className="pb-1.5 text-[12px] text-[var(--faint)]">
                Pièces jointes mentionnées (nom seulement, aucun fichier lu)
              </p>
              <SourceChips sources={sources} resolved={sourcesResolved} />
            </div>
          )}
          {children && <div className="ml-6">{children}</div>}
          {!live && reasoning && (
            <div className="ml-6 mt-2.5 space-y-1 border-l-2 border-[var(--border)] py-0.5 pl-3.5 text-[13.5px] leading-relaxed text-[var(--muted)] [overflow-wrap:anywhere]">
              {reasoning.split('\n').map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}
        </div>
      </Expandable>
    </div>
  );
});

function SkelLines({ widths }: { widths: string[] }) {
  return (
    <div className="space-y-2">
      {widths.map((w, i) => (
        <div
          key={i}
          className="skel-line h-2 rounded-full bg-[var(--skel)]"
          style={{ width: w, animationDelay: `${i * 0.18}s` }}
        />
      ))}
    </div>
  );
}

/* Petite animation propre à chaque type d’action */
function ActionAnimation({ action }: { action: ActionKind }) {
  const card =
    'glass-soft relative mt-3 h-[104px] max-w-[440px] overflow-hidden rounded-[24px] p-4';
  if (action === 'analyse') {
    return (
      <div className={card} aria-hidden="true">
        <SkelLines widths={['82%', '64%', '74%', '48%']} />
        <div className="scan-y absolute left-3 right-3 h-6 rounded-lg bg-gradient-to-b from-transparent via-[#3d8bff]/20 to-transparent" />
        <Search size={22} className="scan-x absolute left-6 top-4 text-[var(--accent)]" />
      </div>
    );
  }
  if (action === 'code') {
    const lines = [
      <span key="a"><span className="text-[var(--violet)]">function</span> <span className="text-[var(--accent)]">trier</span>(nombres) {'{'}</span>,
      <span key="b">&nbsp;&nbsp;<span className="text-[var(--violet)]">return</span> [...nombres].sort((a, b) =&gt; a - b);</span>,
      <span key="c">{'}'} <span className="text-[var(--faint)]">// propre et fiable</span></span>,
    ];
    return (
      <div className={`${card} bg-[var(--code-bg)]`} aria-hidden="true">
        <div className="flex items-center gap-1.5 pb-2">
          <Code size={14} className="text-[var(--muted)]" />
          <span className="h-1.5 w-16 rounded-full bg-[var(--skel)]" />
        </div>
        <div className="space-y-1 font-mono text-[11.5px] leading-relaxed text-[var(--muted)]">
          {lines.map((line, i) => (
            <p key={i} className="code-line whitespace-nowrap" style={{ animationDelay: `${0.25 + i * 0.55}s` }}>
              {line}
              {i === lines.length - 1 && <span className="stream-caret" />}
            </p>
          ))}
        </div>
      </div>
    );
  }
  if (action === 'extraction') {
    return (
      <div className={card} aria-hidden="true">
        <div className="flex items-center gap-2.5">
          <FileText size={20} className="shrink-0 text-[var(--muted)]" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--skel)]">
            <div className="progress-fill h-full rounded-full bg-gradient-to-r from-[#3d8bff] to-[#7c5cff]" />
          </div>
          <Download size={17} className="shrink-0 text-[var(--accent)]" />
        </div>
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {['Titre', 'Date', 'Montant', 'Nom'].map((chip, i) => (
            <span
              key={chip}
              className="chip-pop rounded-full bg-[var(--panel)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--muted)] ring-1 ring-[var(--border)]"
              style={{ animationDelay: `${0.5 + i * 0.45}s` }}
            >
              {chip}
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (action === 'image') {
    return (
      <div className={`${card} flex items-center justify-center bg-[var(--panel)] p-0`} aria-hidden="true">
        <img src={logoUrl} alt="" className="syva-logo image-reveal h-[74px] w-[74px] object-contain" />
        <div className="shimmer-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
        <span className="absolute bottom-2 right-3 flex items-center gap-1 text-[11px] text-[var(--faint)]">
          <ImageIcon size={12} /> 1290 × 2796
        </span>
      </div>
    );
  }
  if (action === 'video') {
    return (
      <div className={`${card} bg-gradient-to-br from-[#2b3a67] via-[#4a3a8a] to-[#7c5cff] p-0`} aria-hidden="true">
        <div className="flex h-[62px] items-center justify-center">
          <span className="play-pulse flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#4a3a8a]">
            <Play size={17} fill="currentColor" className="ml-0.5" />
          </span>
        </div>
        <div className="px-3.5">
          <div className="h-1 overflow-hidden rounded-full bg-white/30">
            <div className="progress-fill h-full rounded-full bg-white" />
          </div>
          <div className="mt-2 flex gap-1">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span
                key={i}
                className="frame-light h-3 flex-1 rounded-[4px] bg-white/50"
                style={{ animationDelay: `${i * 0.28}s` }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (action === 'recherche') {
    return (
      <div className={card} aria-hidden="true">
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="source-in flex items-center gap-2.5" style={{ animationDelay: `${0.3 + i * 0.55}s` }}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--panel)] ring-1 ring-[var(--border)]">
                {i === 0 ? <Globe size={13} className="text-[var(--accent)]" /> : <Search size={13} className="text-[var(--muted)]" />}
              </span>
              <span className="h-2 rounded-full bg-[var(--skel)]" style={{ width: `${58 - i * 11}%` }} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (action === 'lecture') {
    return (
      <div className={card} aria-hidden="true">
        <div className="flex gap-3">
          <FileText size={26} className="mt-0.5 shrink-0 text-[var(--muted)]" />
          <div className="min-w-0 flex-1">
            <SkelLines widths={['70%', '92%', '85%', '55%']} />
          </div>
        </div>
        <div className="scan-y absolute left-3 right-3 h-[3px] rounded-full bg-[#3d8bff]/70 shadow-[0_0_10px_rgba(61,139,255,0.7)]" />
      </div>
    );
  }
  return (
    <div className={card} aria-hidden="true">
      <div className="flex items-start gap-3">
        <Sparkles size={20} className="sparkle-float mt-0.5 shrink-0 text-[#7c5cff]" fill="currentColor" />
        <div className="min-w-0 flex-1 pt-1">
          <SkelLines widths={['76%', '58%', '66%']} />
        </div>
      </div>
    </div>
  );
}

/* ---------- App ---------- */

export default function App() {
  const [conversations, setConversations] = useState<Conv[]>([]);
  const [folders, setFolders] = useState<ConvFolder[]>([]);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [folderMenuId, setFolderMenuId] = useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [folderRenameDraft, setFolderRenameDraft] = useState('');
  const [libFolderFilter, setLibFolderFilter] = useState<string>('all');
  const [searchFilter, setSearchFilter] = useState<'all' | 'recent' | 'fav' | 'archived'>('all');
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [inlineRenameId, setInlineRenameId] = useState<string | null>(null);
  const [inlineRenameDraft, setInlineRenameDraft] = useState('');
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [scheduled, setScheduled] = useState<Scheduled[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [section, setSection] = useState<Section>('chat');
  const [openNotebookId, setOpenNotebookId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  /* Conversation dans laquelle la réponse est en cours (peut différer de celle affichée) */
  const [busyConvId, setBusyConvId] = useState<string | null>(null);
  const [prefsSaved, setPrefsSaved] = useState<boolean | null>(null);
  const [processing, setProcessing] = useState<{
    convId: string; action: ActionKind; reasoning: string;
    shown: string; elapsed: number; duration: number; sources: string[];
  } | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [attachDrafts, setAttachDrafts] = useState<Record<string, string[]>>({});
  const [searchIndex, setSearchIndex] = useState(0);
  const [attachName, setAttachName] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ kind: 'prep' | 'streaming' | 'done' | 'stopped'; text: string } | null>(null);
  const [msgMenuKey, setMsgMenuKey] = useState<string | null>(null);
  const [activeActionsKey, setActiveActionsKey] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [model, setModel] = useState<ModelId>('auto');
  const [modelOpen, setModelOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [topMenu, setTopMenu] = useState<'app' | 'pro' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [historySaved, setHistorySaved] = useState<boolean | null>(null);
  /* Syva 11 : chargement distingué d’un historique réellement vide */
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadFailures, setLoadFailures] = useState<string[]>([]);
  const [loadNonce, setLoadNonce] = useState(0);
  const [importApplySettings, setImportApplySettings] = useState(false);
  const [attachText, setAttachText] = useState('');
  const [listening, setListening] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [firstName, setFirstName] = useState('Vous');
  const [nameDraft, setNameDraft] = useState('');
  const [schedText, setSchedText] = useState('');
  const [schedWhen, setSchedWhen] = useState('Demain, 9 h');
  const [nbTitle, setNbTitle] = useState('');
  const [nbNotes, setNbNotes] = useState('');
  const [nbSavedMsg, setNbSavedMsg] = useState<string | null>(null);
  /* Refonte Liquid Glass : clair blanc pur par défaut, sombre conservé en option */
  const [theme, setTheme] = useState<ThemeId>('light');
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [mode, setMode] = useState<ModeId>('chat');
  const [level, setLevel] = useState<LevelId>('standard');
  const [favModels, setFavModels] = useState<ModelId[]>([]);
  const [modelQuery, setModelQuery] = useState('');
  const [toasts, setToasts] = useState<{ id: string; text: string }[]>([]);
  const [confirmBox, setConfirmBox] = useState<{ title: string; body: string; label: string; run: () => void } | null>(null);
  const [convMenuId, setConvMenuId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<Conv | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [nbQuery, setNbQuery] = useState('');
  const [libQuery, setLibQuery] = useState('');
  const [libFilter, setLibFilter] = useState<'all' | 'recent' | 'pinned' | 'archived' | 'fav' | 'trash'>('all');
  const [libSort, setLibSort] = useState<'recent' | 'old' | 'title'>('recent');
  const [libGrid, setLibGrid] = useState(false);
  const [libSelectMode, setLibSelectMode] = useState(false);
  const [libSelected, setLibSelected] = useState<string[]>([]);
  const [animations, setAnimations] = useState(true);
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [enterToSend, setEnterToSend] = useState(true);
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [recentModels, setRecentModels] = useState<ModelId[]>([]);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [settingsReady, setSettingsReady] = useState(false);
  const [textSize, setTextSize] = useState<'normal' | 'large'>('normal');
  const [speechRate, setSpeechRate] = useState(1);
  const [voiceName, setVoiceName] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [libLimit, setLibLimit] = useState(20);
  const [importText, setImportText] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [schedRepeat, setSchedRepeat] = useState<RepeatId>('none');
  const [schedFilter, setSchedFilter] = useState<'all' | 'active' | 'late' | 'upcoming' | 'past' | 'pending' | 'done' | 'disabled'>('all');
  const [nbCategory, setNbCategory] = useState('');
  const [editingMsg, setEditingMsg] = useState<{ idx: number; draft: string } | null>(null);
  /* Retour d’une annulation d’édition : les actions reviennent sans cascade */
  const [noCascadeKey, setNoCascadeKey] = useState<string | null>(null);
  const [imgDesc, setImgDesc] = useState('');
  const [imgFormat, setImgFormat] = useState('Carré 1:1');
  const [vidDesc, setVidDesc] = useState('');
  const [vidFormat, setVidFormat] = useState('Vertical 9:16');
  const [vidDuration, setVidDuration] = useState('30 s');
  const [schedDesc, setSchedDesc] = useState('');
  const [schedDate, setSchedDate] = useState('');
  const [schedTime, setSchedTime] = useState('09:00');
  const [editingSchedId, setEditingSchedId] = useState<string | null>(null);
  const [nbSaveState, setNbSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const settingsRecordRef = useRef<string | null>(null);
  const settingsLoadedRef = useRef(false);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);

  function selectModel(id: ModelId) {
    setModel(id);
    setRecentModels((prev) => [id, ...prev.filter((m) => m !== id)].slice(0, 3));
  }

  function toast(text: string) {
    if (!mountedRef.current) return;
    const id = uid();
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      if (mountedRef.current) setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
    timersRef.current.add(timer);
  }

  const scrollRef = useRef<HTMLDivElement>(null);
  const conversationsRef = useRef<Conv[]>([]);
  useEffect(() => { conversationsRef.current = conversations; }, [conversations]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recordIdsRef = useRef<Map<string, string>>(new Map());
  /* Conversations supprimées : une sauvegarde déjà en file ne doit pas les recréer */
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const persistQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  /* Notebooks et tâches : écritures en file, identifiants d’enregistrement suivis */
  const auxQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const auxRecordIdsRef = useRef<Map<string, string>>(new Map());
  const settingsQueueRef = useRef<Promise<void>>(Promise.resolve());
  const streamRef = useRef<{
    convId: string; timer: number; shown: string; full: string; base: Conv;
    reasoning: string; thinkSeconds: number; action: ActionKind; sources: string[];
  } | null>(null);
  const processingTimerRef = useRef<{
    timer: number; base: Conv; reasoning: string; shown: string;
    action: ActionKind; startedAt: number; sources: string[];
  } | null>(null);
  const scrollPosRef = useRef<Map<string, number>>(new Map());
  const statusTimerRef = useRef<number | null>(null);
  const processingElRef = useRef<HTMLDivElement>(null);
  const lastAssistantElRef = useRef<HTMLDivElement>(null);
  const userAwayRef = useRef(false);
  const recognitionRef = useRef<any>(null);
  /* Aucune mise à jour d’état après démontage : tous les callbacks
     asynchrones (réseau, timers, voix) passent par ce garde */
  const mountedRef = useRef(true);
  const timersRef = useRef<Set<number>>(new Set());
  const openNotebookIdRef = useRef<string | null>(null);
  useEffect(() => { openNotebookIdRef.current = openNotebookId; }, [openNotebookId]);

  const active = conversations.find((c) => c.id === activeId) || null;
  const activeModel = MODELS.find((m) => m.id === model) || MODELS[0];
  const sorted = useMemo(
    () => conversations.filter((c) => !c.trashed).sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations],
  );
  const trashedConvs = useMemo(
    () => conversations.filter((c) => c.trashed).sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0)),
    [conversations],
  );
  const openNotebook = notebooks.find((n) => n.id === openNotebookId) || null;
  const isHome = section === 'chat' && !active;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const failures: string[] = [];
      const load = (collection: string, label: string) =>
        listAll(collection).catch(() => { failures.push(label); return null; });
      try {
        const [convData, nbData, schedData, settingsData, folderData] = await Promise.all([
          load('syva_conversations', 'conversations'),
          load('syva_notebooks', 'notebooks'),
          load('syva_scheduled', 'tâches'),
          load('syva_settings', 'paramètres'),
          load('syva_folders', 'dossiers'),
        ]);
        if (cancelled) return;
        const applySettings = !settingsLoadedRef.current;
        const settingsRecord = (settingsData?.records || [])[0];
        if (settingsRecord?.value && applySettings) {
          settingsRecordRef.current = settingsRecord.id;
          const v = settingsRecord.value;
          if (v.theme) setTheme(v.theme);
          if (v.mode) setMode(v.mode);
          if (v.level) setLevel(v.level);
          if (v.model) setModel(v.model);
          if (Array.isArray(v.favModels)) setFavModels(v.favModels);
          if (typeof v.animations === 'boolean') setAnimations(v.animations);
          if (v.density) setDensity(v.density);
          if (typeof v.enterToSend === 'boolean') setEnterToSend(v.enterToSend);
          if (typeof v.showTimestamps === 'boolean') setShowTimestamps(v.showTimestamps);
          if (v.firstName) setFirstName(v.firstName);
          if (Array.isArray(v.recentModels)) setRecentModels(v.recentModels.filter((m: string) => MODELS.some((x) => x.id === m)));
          if (v.textSize === 'large' || v.textSize === 'normal') setTextSize(v.textSize);
          if (typeof v.speechRate === 'number') setSpeechRate(Math.min(2, Math.max(0.5, v.speechRate)));
          if (typeof v.voiceName === 'string') setVoiceName(v.voiceName);
          setOnboarded(v.onboarded === true);
          if (v.onboarded !== true) setOnboardingOpen(true);
          if (v.drafts && typeof v.drafts === 'object') {
            setDrafts(v.drafts);
            /* Ne pas écraser ce qui a été tapé pendant le chargement */
            if (typeof v.drafts.home === 'string') setInput((prev) => prev || v.drafts.home);
          }
          if (v.attachDrafts && typeof v.attachDrafts === 'object') {
            setAttachDrafts(v.attachDrafts);
            if (Array.isArray(v.attachDrafts.home)) {
              setAttachments((prev) => (prev.length ? prev : v.attachDrafts.home));
            }
          }
        }
        /* Échec de lecture des paramètres ≠ premier lancement :
           pas d’onboarding, et les préférences ne sont pas écrasées. */
        if (settingsData && !settingsRecord?.value && applySettings) { setOnboarded(false); setOnboardingOpen(true); }
        if (settingsData) {
          settingsLoadedRef.current = true;
          setSettingsReady(true);
        }
        const loaded: Conv[] = ((convData && convData.records) || [])
          .map((r: any) => {
            const v = r.value || {};
            if (!Array.isArray(v.messages) || v.messages.length === 0) return null;
            /* Validation : un enregistrement abîmé ne casse jamais l’écran */
            const cleanMessages = v.messages.filter(
              (m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string',
            ).map((m: any) => ({
              ...m,
              ts: typeof m.ts === 'number' ? m.ts : Date.now(),
              attachments: Array.isArray(m.attachments) ? m.attachments.filter((a: any) => typeof a === 'string') : undefined,
            }));
            if (cleanMessages.length === 0) return null;
            recordIdsRef.current.set(r.id, r.id);
            if (v.clientId) recordIdsRef.current.set(v.clientId, r.id);
            return {
              /* clientId stable : les brouillons restent rattachés après rechargement */
              id: v.clientId || r.id, recordId: r.id,
              title: typeof v.title === 'string' && v.title ? v.title : 'Conversation',
              messages: cleanMessages,
              updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : Date.now(),
              pinned: !!v.pinned, archived: !!v.archived,
              trashed: !!v.trashed, deletedAt: typeof v.deletedAt === 'number' ? v.deletedAt : undefined,
              folderId: typeof v.folderId === 'string' && v.folderId ? v.folderId : null,
            } as Conv;
          })
          .filter(Boolean) as Conv[];
        setConversations((prev) => [...prev.filter((c) => !loaded.some((l) => l.id === c.id)), ...loaded]);
        const loadedFolders: ConvFolder[] = ((folderData && folderData.records) || [])
          .map((r: any) => {
            if (!r.value || typeof r.value.name !== 'string' || !r.value.name.trim()) return null;
            auxRecordIdsRef.current.set(r.id, r.id);
            if (r.value.clientId) auxRecordIdsRef.current.set(r.value.clientId, r.id);
            return {
              id: r.value.clientId || r.id, recordId: r.id,
              name: r.value.name.trim().slice(0, 80),
              createdAt: typeof r.value.createdAt === 'number' ? r.value.createdAt : Date.now(),
            } as ConvFolder;
          })
          .filter(Boolean) as ConvFolder[];
        setFolders((prev) => [...prev.filter((f) => !loadedFolders.some((l) => l.id === f.id)), ...loadedFolders]
          .sort((a, b) => a.createdAt - b.createdAt));
        /* Fusion : ce qui a été créé pendant le chargement n’est pas écrasé */
        const loadedNb: Notebook[] = ((nbData && nbData.records) || []).map((r: any) => {
          auxRecordIdsRef.current.set(r.id, r.id);
          if (r.value?.clientId) auxRecordIdsRef.current.set(r.value.clientId, r.id);
          return {
            id: r.value?.clientId || r.id, recordId: r.id,
            title: typeof r.value?.title === 'string' && r.value.title ? r.value.title : 'Notebook',
            notes: typeof r.value?.notes === 'string' ? r.value.notes : '',
            updatedAt: r.value?.updatedAt,
            fav: !!r.value?.fav,
            category: typeof r.value?.category === 'string' ? r.value.category : '',
          };
        });
        setNotebooks((prev) => [...prev.filter((n) => !loadedNb.some((l) => l.id === n.id)), ...loadedNb]);
        const loadedSched: Scheduled[] = ((schedData && schedData.records) || []).map((r: any) => {
          auxRecordIdsRef.current.set(r.id, r.id);
          if (r.value?.clientId) auxRecordIdsRef.current.set(r.value.clientId, r.id);
          return {
            id: r.value?.clientId || r.id, recordId: r.id,
            text: r.value?.text || '', when: r.value?.when || '',
            desc: r.value?.desc || '', date: r.value?.date || '',
            time: r.value?.time || '', enabled: r.value?.enabled !== false,
            repeat: ['daily', 'weekly', 'monthly'].includes(r.value?.repeat) ? r.value.repeat : 'none',
            status: ['pending', 'done', 'disabled'].includes(r.value?.status) ? r.value.status : undefined,
            tz: typeof r.value?.tz === 'string' ? r.value.tz : '',
            history: Array.isArray(r.value?.history) ? r.value.history.filter((h: any) => typeof h === 'string') : [],
          };
        });
        setScheduled((prev) => [...prev.filter((s) => !loadedSched.some((l) => l.id === s.id)), ...loadedSched]);
        setHistorySaved(!!convData && convData.complete);
        if (convData && !convData.complete) failures.push('historique partiel');
        setLoadFailures(failures);
        setLoadState(failures.length ? 'error' : 'ready');
      } catch {
        if (!cancelled) {
          setHistorySaved(false);
          setLoadFailures(['stockage']);
          setLoadState('error');
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadNonce]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(rm.matches);
    const onRm = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    rm.addEventListener('change', onRm);
    return () => {
      mq.removeEventListener('change', onChange);
      rm.removeEventListener('change', onRm);
    };
  }, []);

  /* Clavier virtuel (Android notamment) : la coque suit la hauteur
     réellement visible, le compositeur reste au-dessus du clavier
     au lieu d’être recouvert ou de sauter. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = () => {
      document.documentElement.style.setProperty('--app-height', `${Math.round(vv.height)}px`);
      if (!userAwayRef.current && scrollRef.current
        && document.activeElement === textareaRef.current) {
        const el = scrollRef.current;
        window.requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight - window.innerHeight * 0.34;
        });
      }
    };
    apply();
    vv.addEventListener('resize', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      document.documentElement.style.removeProperty('--app-height');
    };
  }, []);

  /* Nettoyage au démontage : aucun timer, dictée ni lecture vocale ne survit */
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (streamRef.current) window.clearInterval(streamRef.current.timer);
      if (processingTimerRef.current) window.clearInterval(processingTimerRef.current.timer);
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current.clear();
      try { window.speechSynthesis?.cancel(); } catch { /* synthèse indisponible */ }
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try { rec?.stop(); } catch { /* déjà arrêté */ }
    };
  }, []);

  /* Voix de synthèse réellement disponibles dans ce navigateur */
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const load = () => {
      if (mountedRef.current) {
        setVoices(window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fr')));
      }
    };
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
  }, []);

  /* Préférences persistées dans le stockage de la plateforme */
  useEffect(() => {
    if (!settingsLoadedRef.current) return;
    const t = window.setTimeout(() => {
      /* Brouillons bornés : seuls les plus récents non vides sont conservés */
      const keptDrafts = Object.fromEntries(
        Object.entries(drafts).filter(([, v]) => v && v.trim()).slice(-24),
      );
      const keptAttach = Object.fromEntries(
        Object.entries(attachDrafts).filter(([, v]) => v && v.length).slice(-24),
      );
      const value = {
        theme, mode, level, model, favModels, animations, density,
        enterToSend, showTimestamps, firstName, drafts: keptDrafts,
        attachDrafts: keptAttach, recentModels, onboarded, textSize,
        speechRate, voiceName,
      };
      /* En file : deux sauvegardes rapprochées ne créent pas deux enregistrements */
      settingsQueueRef.current = settingsQueueRef.current.then(async () => {
        try {
          if (settingsRecordRef.current) {
            await api('records.replace', { collection: 'syva_settings', id: settingsRecordRef.current, value });
          } else {
            const created = await api('records.create', { collection: 'syva_settings', value });
            if (created?.id) settingsRecordRef.current = created.id;
          }
          if (mountedRef.current) setPrefsSaved(true);
        } catch {
          /* Création réussie mais réponse perdue : adopter l’existant
             plutôt que d’empiler des enregistrements de réglages */
          try {
            const { records } = await listAll('syva_settings');
            if (records[0]?.id) {
              settingsRecordRef.current = records[0].id;
              await api('records.replace', { collection: 'syva_settings', id: records[0].id, value });
              if (mountedRef.current) setPrefsSaved(true);
            } else if (mountedRef.current) {
              setPrefsSaved(false);
            }
          } catch {
            /* Échec visible dans les paramètres, jamais silencieux */
            if (mountedRef.current) setPrefsSaved(false);
          }
        }
      });
    }, 600);
    return () => window.clearTimeout(t);
  }, [theme, mode, level, model, favModels, animations, density, enterToSend, showTimestamps, firstName, drafts, attachDrafts, recentModels, onboarded, textSize, speechRate, voiceName]);

  /* Brouillon conservé par conversation (et pour l’accueil) */
  useEffect(() => {
    const key = activeId || 'home';
    setDrafts((prev) => (prev[key] === input ? prev : { ...prev, [key]: input }));
  }, [input, activeId]);

  /* Pièces jointes du brouillon, conservées par conversation comme le texte */
  useEffect(() => {
    const key = activeId || 'home';
    setAttachDrafts((prev) =>
      JSON.stringify(prev[key] || []) === JSON.stringify(attachments)
        ? prev
        : { ...prev, [key]: attachments });
  }, [attachments, activeId]);

  /* Ferme tous les menus flottants (navigation, envoi, changement de vue) */
  function closeMenus() {
    setPlusOpen(false);
    setModelOpen(false);
    setTopMenu(null);
    setMsgMenuKey(null);
    setConvMenuId(null);
    setFolderMenuId(null);
  }

  /* Arrête dictée et lecture vocale quand on quitte le contexte.
     La référence est invalidée AVANT l’arrêt : un résultat de dictée
     déjà en vol ne peut plus écrire dans la nouvelle vue. */
  function stopVoice() {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    try { rec?.stop(); } catch { /* déjà arrêté */ }
    setListening(false);
    try { window.speechSynthesis?.cancel(); } catch { /* synthèse indisponible */ }
    setSpeakingKey(null);
  }

  /* Ouvrir une fenêtre modale quitte aussi le contexte vocal */
  useEffect(() => {
    if (searchOpen || settingsOpen || confirmBox || renameTarget) stopVoice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchOpen, settingsOpen, confirmBox, renameTarget]);

  function enqueueAux<T>(task: () => Promise<T>): Promise<T | undefined> {
    const run = auxQueueRef.current.then(task).catch(() => undefined);
    auxQueueRef.current = run;
    return run;
  }

  function showStatus(kind: 'prep' | 'streaming' | 'done' | 'stopped', text: string) {
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    setStatus({ kind, text });
    if (kind === 'done' || kind === 'stopped') {
      statusTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setStatus(null);
      }, 2600);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        newChat();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'c' && active) {
        e.preventDefault();
        copyConversation(active);
      }
      if (e.key === 'Escape') {
        /* Une couche à la fois, de la plus haute à la plus basse :
           Échap sur une confirmation ne ferme pas aussi les paramètres */
        if (confirmBox) { setConfirmBox(null); return; }
        if (onboardingOpen) { finishOnboarding(); return; }
        if (renameTarget) { setRenameTarget(null); return; }
        if (searchOpen) { setSearchOpen(false); return; }
        if (settingsOpen) { setSettingsOpen(false); return; }
        setConvMenuId(null);
        setMsgMenuKey(null);
        setModelOpen(false);
        setPlusOpen(false);
        setTopMenu(null);
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, active, confirmBox, renameTarget, searchOpen, settingsOpen, onboardingOpen]);

  /* Modales : Tab reste dans la fenêtre du dessus, le focus revient ensuite */
  useEffect(() => {
    if (!searchOpen && !settingsOpen && !confirmBox && !renameTarget && !onboardingOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
      const top = dialogs[dialogs.length - 1];
      if (!top) return;
      const focusables = Array.from(
        top.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href], [tabindex]'),
      ).filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onTab);
    return () => {
      window.removeEventListener('keydown', onTab);
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [searchOpen, settingsOpen, confirmBox, renameTarget, onboardingOpen]);

  /* Recherche : surlignage clavier toujours visible dans la liste */
  useEffect(() => { setSearchIndex(0); }, [searchQuery, searchOpen]);
  useEffect(() => {
    if (!searchOpen) return;
    document.getElementById(`search-item-${searchIndex}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [searchIndex, searchOpen]);

  /* Ouverture d’une conversation : position de lecture conservée, sinon en bas */
  useEffect(() => {
    if (section !== 'chat' || busy || !activeId) return;
    const el = scrollRef.current;
    if (!el) return;
    const saved = scrollPosRef.current.get(activeId);
    el.scrollTop = saved != null ? saved : el.scrollHeight - window.innerHeight * 0.34;
    const distance = el.scrollHeight - window.innerHeight * 0.34 - el.scrollTop - el.clientHeight;
    setShowScrollDown(distance > 320);
    userAwayRef.current = distance > 320;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, section]);

  /* À l’envoi : défilement doux vers le haut du bloc de réflexion / de la réponse */
  useEffect(() => {
    if (!processing) return;
    const t = window.setTimeout(() => {
      if (!userAwayRef.current && processingElRef.current) {
        scrollElToTop(processingElRef.current);
      }
    }, 90);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processing?.convId]);

  /* La flèche « retour en bas » suit la position de lecture */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || section !== 'chat') return;
    const raf = window.requestAnimationFrame(() => {
      const distance =
        el.scrollHeight - window.innerHeight * 0.34 - el.scrollTop - el.clientHeight;
      setShowScrollDown(distance > 320);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [active?.messages, processing?.shown, section]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const prev = ta.offsetHeight;
    ta.style.height = 'auto';
    const next = Math.min(ta.scrollHeight, 160);
    if (Math.abs(next - prev) < 2) {
      ta.style.height = next + 'px';
      return;
    }
    /* On repart de la hauteur actuelle pour que la transition soit visible */
    ta.style.height = prev + 'px';
    const raf = window.requestAnimationFrame(() => {
      ta.style.height = next + 'px';
    });
    return () => window.cancelAnimationFrame(raf);
  }, [input, isHome, section]);

  /* Renvoie true seulement quand le stockage a confirmé l’écriture :
     les messages de succès attendent cette confirmation */
  function persist(conv: Conv): Promise<boolean> {
    const snapshot: Conv = { ...conv, messages: [...conv.messages] };
    const task = persistQueueRef.current.then(async (): Promise<boolean> => {
      if (deletedIdsRef.current.has(snapshot.id)) return false;
      const value = {
        clientId: snapshot.id,
        title: snapshot.title, messages: snapshot.messages, updatedAt: snapshot.updatedAt,
        pinned: !!snapshot.pinned, archived: !!snapshot.archived,
        trashed: !!snapshot.trashed, deletedAt: snapshot.deletedAt || null,
        folderId: snapshot.folderId || null,
      };
      try {
        const existingId = recordIdsRef.current.get(snapshot.id) || snapshot.recordId;
        if (existingId) {
          await api('records.replace', { collection: 'syva_conversations', id: existingId, value });
        } else {
          const created = await api('records.create', {
            collection: 'syva_conversations', value,
            idempotency_key: `syva-${snapshot.id}`,
          });
          if (created && created.id) {
            recordIdsRef.current.set(snapshot.id, created.id);
            if (mountedRef.current) {
              setConversations((prev) => prev.map((c) => (c.id === snapshot.id ? { ...c, recordId: created.id } : c)));
            }
          }
        }
        if (mountedRef.current) setHistorySaved(true);
        return true;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/idempotency/i.test(message)) {
          const adopted = await adoptByClientId('syva_conversations', snapshot.id);
          if (adopted) {
            recordIdsRef.current.set(snapshot.id, adopted);
            try {
              await api('records.replace', { collection: 'syva_conversations', id: adopted, value });
              if (mountedRef.current) setHistorySaved(true);
              return true;
            } catch { /* échec ci-dessous */ }
          }
        }
        if (mountedRef.current) {
          setHistorySaved(false);
          setNotice(/limit/i.test(message)
            ? 'Cette conversation a atteint la limite d’enregistrement : les derniers messages risquent de ne pas être conservés. Commencez un nouveau chat pour continuer.'
            : 'La conversation n’a pas pu être enregistrée : elle reste visible dans cette session, mais risque de ne pas être retrouvée après rechargement.');
        }
        return false;
      }
    });
    persistQueueRef.current = task;
    return task;
  }

  function upsert(conv: Conv) {
    /* Une réponse qui se termine après suppression ne ressuscite pas la conversation */
    if (deletedIdsRef.current.has(conv.id)) return;
    setConversations((prev) => {
      const idx = prev.findIndex((c) => c.id === conv.id);
      if (idx === -1) return [conv, ...prev];
      const next = [...prev];
      next[idx] = conv;
      return next;
    });
  }

  /* Fusionne la réponse (complète, partielle ou interrompue) dans l’état
     COURANT de la conversation : renommage, épinglage, favori ou
     suppression d’un ancien message pendant le streaming ne sont jamais
     écrasés par l’instantané de départ. */
  function finalizeReply(base: Conv, assistant: Msg, replaceLast: boolean, fromBase = false) {
    if (deletedIdsRef.current.has(base.id)) return;
    /* fromBase : réponse instantanée (animations réduites), l’état
       synchrone de départ fait foi, aucun changement n’a pu s’intercaler */
    const current = fromBase
      ? base
      : conversationsRef.current.find((c) => c.id === base.id) || base;
    const messages = [...current.messages];
    if (replaceLast && messages.length && messages[messages.length - 1].role === 'assistant') {
      messages[messages.length - 1] = assistant;
    } else {
      messages.push(assistant);
    }
    const finalConv: Conv = { ...current, messages, updatedAt: Date.now() };
    upsert(finalConv);
    persist(finalConv);
  }

  function streamReply(base: Conv, fullText: string, promptText: string, sources: string[] = []) {
    const action = detectAction(promptText);
    const reasoning = makeReasoning(promptText, action);
    /* prefers-reduced-motion (ou animations désactivées) : pas de
       réflexion animée ni de texte qui défile mot à mot, la réponse
       complète s’affiche d’un coup et est enregistrée. */
    if (reducedMotion || !animations) {
      setProcessing(null);
      setBusy(false);
      setBusyConvId(null);
      showStatus('done', 'Réponse terminée');
      finalizeReply(base, {
        role: 'assistant', text: fullText, ts: Date.now(),
        reasoning, thinkSeconds: 0, action,
        ...(sources.length ? { sources } : {}),
      }, false, true);
      return;
    }
    const duration = model === 'flash' ? 1500 : ACTION_META[action].duration;
    const reasoningWords = reasoning.split(/(?<=\s)/);
    const startedAt = Date.now();
    showStatus('prep', 'Préparation de la réponse…');
    setBusyConvId(base.id);
    setProcessing({ convId: base.id, action, reasoning, shown: '', elapsed: 0, duration, sources });

    const thinkTimer = window.setInterval(() => {
      if (!mountedRef.current) { window.clearInterval(thinkTimer); return; }
      const elapsedMs = Date.now() - startedAt;
      const progress = Math.min(elapsedMs / duration, 1);
      const shown = reasoningWords.slice(0, Math.ceil(progress * reasoningWords.length)).join('');
      if (processingTimerRef.current) processingTimerRef.current.shown = shown;
      setProcessing((prev) =>
        prev && prev.convId === base.id ? { ...prev, shown, elapsed: elapsedMs / 1000 } : prev,
      );
      if (progress >= 1) {
        window.clearInterval(thinkTimer);
        processingTimerRef.current = null;
        const thinkSeconds = elapsedMs / 1000;
        showStatus('streaming', 'Réponse en cours…');
        setProcessing(null);
        const meta = { reasoning, thinkSeconds, action, ...(sources.length ? { sources } : {}) };
        upsert({
          ...base,
          messages: [...base.messages, { role: 'assistant', text: '', ts: Date.now(), ...meta }],
          updatedAt: Date.now(),
        });
        /* On ancre le haut de la réponse en vue, sans aller tout en bas */
        window.requestAnimationFrame(() => {
          window.setTimeout(() => {
            if (mountedRef.current && !userAwayRef.current && lastAssistantElRef.current) {
              scrollElToTop(lastAssistantElRef.current);
            }
          }, 40);
        });
        const words = fullText.split(/(?<=\s)/);
        let i = 0;
        let shownText = '';
        const timer = window.setInterval(() => {
          if (!mountedRef.current) { window.clearInterval(timer); return; }
          i = Math.min(i + 3, words.length);
          shownText = words.slice(0, i).join('');
          if (streamRef.current) streamRef.current.shown = shownText;
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== base.id) return c;
              const msgs = [...c.messages];
              msgs[msgs.length - 1] = { role: 'assistant', text: shownText, ts: Date.now(), ...meta };
              return { ...c, messages: msgs };
            }),
          );
          if (i >= words.length) {
            window.clearInterval(timer);
            streamRef.current = null;
            setBusy(false);
            setBusyConvId(null);
            showStatus('done', 'Réponse terminée');
            finalizeReply(base, { role: 'assistant', text: fullText, ts: Date.now(), ...meta }, true);
          }
        }, 26);
        streamRef.current = {
          convId: base.id, timer, shown: '', full: fullText, base,
          reasoning, thinkSeconds, action, sources,
        };
      }
    }, 90);
    processingTimerRef.current = {
      timer: thinkTimer, base, reasoning, shown: '', action, startedAt, sources,
    };
  }

  function send(rawText: string) {
    const text = rawText.trim();
    const atts = [...attachments];
    if (!text && atts.length === 0) return;
    if (busy) {
      setNotice('Une réponse est en cours : arrêtez-la ou attendez sa fin avant d’envoyer un autre message.');
      return;
    }
    setNotice(null);
    closeMenus();
    stopVoice();
    setSection('chat');
    setAttachments([]);
    const prevKey = activeId || 'home';
    setDrafts((prev) => ({ ...prev, [prevKey]: '' }));
    setAttachDrafts((prev) => ({ ...prev, [prevKey]: [] }));
    const userMsg: Msg = {
      role: 'user', text, ts: Date.now(),
      ...(atts.length ? { attachments: atts } : {}),
    };
    const promptText = text
      ? (atts.length ? `${text} (pièce jointe mentionnée par son nom : ${atts.join(', ')})` : text)
      : `À propos de la pièce jointe « ${atts[0]} »`;
    const base: Conv = active && section === 'chat'
      ? { ...active, messages: [...active.messages, userMsg], updatedAt: Date.now() }
      : { id: uid(), title: makeTitle(promptText), messages: [userMsg], updatedAt: Date.now() };
    setEditingMsg(null);
    upsert(base);
    setActiveId(base.id);
    setInput('');
    userAwayRef.current = false;
    setShowScrollDown(false);
    setBusy(true);
    persist(base);
    streamReply(base, generateReply(promptText, model, 0, mode, level, base.messages.slice(0, -1)), promptText, atts);
  }

  function stopStreaming() {
    const p = processingTimerRef.current;
    if (p) {
      window.clearInterval(p.timer);
      processingTimerRef.current = null;
      setProcessing(null);
      setBusy(false);
      setBusyConvId(null);
      showStatus('stopped', 'Réponse arrêtée');
      finalizeReply(p.base, {
        role: 'assistant', text: 'Réponse interrompue.', ts: Date.now(), interrupted: true,
        reasoning: p.shown.trim() || p.reasoning,
        thinkSeconds: (Date.now() - p.startedAt) / 1000,
        action: p.action,
        ...(p.sources.length ? { sources: p.sources } : {}),
      }, false);
      return;
    }
    const s = streamRef.current;
    if (!s) {
      setBusy(false);
      setBusyConvId(null);
      setProcessing(null);
      return;
    }
    window.clearInterval(s.timer);
    const partial = s.shown.trim() ? s.shown.trimEnd() + ' …' : '…';
    streamRef.current = null;
    setBusy(false);
    setBusyConvId(null);
    showStatus('stopped', 'Réponse arrêtée');
    finalizeReply(s.base, {
      role: 'assistant', text: partial, ts: Date.now(), interrupted: true,
      reasoning: s.reasoning, thinkSeconds: s.thinkSeconds, action: s.action,
      ...(s.sources.length ? { sources: s.sources } : {}),
    }, true);
  }

  /* Continuer / reprendre : nouvelle réponse simulée dans la même
     conversation, sans écraser la précédente (interrompue ou non) */
  function continueReply() {
    if (!active || busy) return;
    const base: Conv = { ...active, updatedAt: Date.now() };
    userAwayRef.current = false;
    setBusy(true);
    const prompt = 'Continue ta réponse précédente';
    streamReply(base, generateReply(prompt, model, active.messages.length, mode, level, active.messages), prompt);
  }

  function regenerate() {
    if (!active || busy) return;
    const msgs = [...active.messages];
    if (msgs.length && msgs[msgs.length - 1].role === 'assistant') msgs.pop();
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const variant = active.messages.filter((m) => m.role === 'assistant').length;
    const base: Conv = { ...active, messages: msgs, updatedAt: Date.now() };
    upsert(base);
    userAwayRef.current = false;
    setBusy(true);
    const atts = lastUser.attachments || [];
    const promptText = lastUser.text
      ? (atts.length ? `${lastUser.text} (pièce jointe mentionnée par son nom : ${atts.join(', ')})` : lastUser.text)
      : `À propos de la pièce jointe « ${atts[0]} »`;
    streamReply(base, generateReply(promptText, model, variant, mode, level, base.messages.slice(0, -1)), promptText, atts);
  }

  /* Édition en place : l’ancienne version (texte + suite) est conservée,
     la nouvelle devient la version active et reçoit une nouvelle réponse. */
  function saveEdit(idx: number, newText: string) {
    if (!active || busy) return;
    const original = active.messages[idx];
    if (!original || original.role !== 'user') return;
    const trimmed = newText.trim();
    if (!trimmed || trimmed === original.text) return;
    const tail = active.messages.slice(idx + 1);
    const versions: MsgVersion[] = original.versions && original.versions.length
      ? original.versions.map((v, i) =>
          i === (original.activeVersion ?? original.versions!.length - 1)
            ? { text: original.text, attachments: original.attachments, tail }
            : v)
      : [{ text: original.text, attachments: original.attachments, tail }];
    versions.push({ text: trimmed, attachments: original.attachments, tail: [] });
    const edited: Msg = {
      ...original, text: trimmed, ts: Date.now(),
      versions, activeVersion: versions.length - 1,
    };
    const base: Conv = {
      ...active,
      messages: [...active.messages.slice(0, idx), edited],
      updatedAt: Date.now(),
    };
    setEditingMsg(null);
    setNoCascadeKey(null);
    upsert(base);
    userAwayRef.current = false;
    setBusy(true);
    persist(base);
    const atts = original.attachments || [];
    const promptText = atts.length
      ? `${trimmed} (pièce jointe mentionnée par son nom : ${atts.join(', ')})`
      : trimmed;
    streamReply(base, generateReply(promptText, model, versions.length - 1, mode, level, active.messages.slice(0, idx)), promptText, atts);
  }

  /* Navigation entre versions : on synchronise d’abord la suite courante
     dans la version active, puis on restaure celle de la version visée. */
  function switchVersion(conv: Conv, idx: number, target: number) {
    if (busy) return;
    stopVoice();
    const msg = conv.messages[idx];
    if (!msg?.versions || target < 0 || target >= msg.versions.length) return;
    const current = msg.activeVersion ?? msg.versions.length - 1;
    if (target === current) return;
    const versions = msg.versions.map((v, i) =>
      i === current
        ? { text: msg.text, attachments: msg.attachments, tail: conv.messages.slice(idx + 1) }
        : v);
    const dest = versions[target];
    const updated: Conv = {
      ...conv,
      messages: [
        ...conv.messages.slice(0, idx),
        { ...msg, text: dest.text, attachments: dest.attachments, versions, activeVersion: target },
        ...dest.tail,
      ],
      updatedAt: Date.now(),
    };
    setEditingMsg(null);
    upsert(updated);
    persist(updated);
  }

  function newChat() {
    if (busy) stopStreaming();
    stopVoice();
    closeMenus();
    setEditingMsg(null);
    setShowScrollDown(false);
    setActiveId(null);
    setSection('chat');
    setInput(drafts.home || '');
    setAttachments(attachDrafts.home || []);
    setSidebarOpen(false);
    setNotice(null);
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  }

  function goSection(s: Section) {
    if (s !== 'notebook') flushNotebook();
    closeMenus();
    stopVoice();
    if (s === 'customize') setNameDraft(firstName === 'Vous' ? '' : firstName);
    setSection(s);
    setSidebarOpen(false);
    setNotice(null);
  }

  /* Ouvre une conversation en restaurant son brouillon */
  function openConversation(id: string) {
    closeMenus();
    stopVoice();
    setEditingMsg(null);
    setActiveId(id);
    setSection('chat');
    setInput(drafts[id] || '');
    setAttachments(attachDrafts[id] || []);
    setSidebarOpen(false);
  }

  function copyConversation(conv: Conv) {
    const text = [
      conv.title,
      '',
      ...conv.messages.map((m) => {
        const who = m.role === 'user' ? 'Vous' : 'Syva';
        const atts = m.attachments?.length ? `\n[Pièce jointe mentionnée : ${m.attachments.join(', ')}]` : '';
        return `${who} : ${m.text}${atts}`;
      }),
    ].join('\n\n');
    toast(copyPlain(text)
      ? 'Conversation copiée — collez-la où vous voulez la partager.'
      : 'Copie impossible dans ce navigateur.');
  }

  /* Syva 11 : réessai explicite après un échec de sauvegarde.
     On ré-enregistre l’état en mémoire (jamais les éléments supprimés). */
  async function retrySaves() {
    const results: boolean[] = [];
    for (const conv of conversationsRef.current) results.push(await persist(conv));
    for (const folder of folders) results.push(await persistFolder(folder));
    for (const nb of notebooks) results.push(await persistNotebookRecord(nb));
    for (const item of scheduled) results.push(await persistScheduled(item));
    if (!mountedRef.current) return;
    if (results.every(Boolean)) {
      setHistorySaved(true);
      setNotice(null);
      toast('Enregistrement confirmé par le stockage.');
    } else {
      setNotice('Le stockage refuse toujours une partie des enregistrements : vos données restent à l’écran, réessayez dans un moment ou exportez une sauvegarde JSON depuis la Bibliothèque.');
    }
  }

  function currentSettings() {
    return {
      theme, mode, level, model, favModels, animations, density,
      enterToSend, showTimestamps, firstName, recentModels, onboarded,
      textSize, speechRate, voiceName,
      drafts: Object.fromEntries(Object.entries(drafts).filter(([, v]) => v && v.trim()).slice(-24)),
      attachDrafts: Object.fromEntries(Object.entries(attachDrafts).filter(([, v]) => v && v.length).slice(-24)),
    };
  }

  /* Export complet Syva 11 : tout ce qui est réellement stocké.
     Les pièces jointes n’existent que par leur nom : leurs métadonnées
     sont exportées avec contentIncluded=false, jamais un faux contenu. */
  function buildBackup() {
    const attachmentMeta = conversations.flatMap((c) =>
      c.messages.flatMap((m) => (m.attachments || []).map((name) => ({
        name, conversationId: c.id, conversationTitle: c.title,
        contentIncluded: false,
        note: 'Nom seulement : le fichier n’a jamais été envoyé ni stocké, son contenu n’est pas dans cette sauvegarde.',
      }))));
    return {
      app: 'Syva', version: 11, exportedAt: new Date().toISOString(),
      settings: currentSettings(),
      folders: folders.map((f) => ({ id: f.id, name: f.name, createdAt: f.createdAt })),
      conversations: conversations.map((c) => ({
        id: c.id, title: c.title, messages: c.messages, updatedAt: c.updatedAt,
        pinned: !!c.pinned, archived: !!c.archived, trashed: !!c.trashed,
        deletedAt: c.deletedAt || null, folderId: c.folderId || null,
      })),
      notebooks: notebooks.map((n) => ({
        id: n.id, title: n.title, notes: n.notes, updatedAt: n.updatedAt || null,
        fav: !!n.fav, category: n.category || '',
      })),
      scheduled: scheduled.map((s) => ({
        id: s.id, text: s.text, when: s.when, desc: s.desc || '', date: s.date || '',
        time: s.time || '', enabled: s.enabled !== false, status: scheduledStatus(s),
        repeat: s.repeat || 'none', tz: s.tz || '', history: s.history || [],
      })),
      attachments: attachmentMeta,
    };
  }
  function exportBackup() {
    downloadText('syva-sauvegarde-v11.json', JSON.stringify(buildBackup(), null, 2), 'application/json');
    toast('Sauvegarde complète Syva 11 exportée (conversations, dossiers, notebooks, tâches, paramètres).');
  }

  /* Aperçu de validation avant import : aucun enregistrement n’est
     touché tant que l’utilisateur n’a pas confirmé. */
  function importPreview(text: string): { error: string } | {
    conversations: number; convDuplicates: number; folders: number; foldersReused: number;
    notebooks: number; nbDuplicates: number; scheduled: number; schedDuplicates: number;
    hasSettings: boolean; attachments: number;
  } {
    let parsed: any;
    try { parsed = JSON.parse(text); } catch { return { error: 'JSON invalide : vérifiez le texte collé.' }; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { error: 'La sauvegarde doit être un objet JSON Syva.' };
    if (parsed.app !== undefined && parsed.app !== 'Syva') return { error: `Sauvegarde de « ${String(parsed.app).slice(0, 40)} », pas de Syva.` };
    const convs = Array.isArray(parsed.conversations) ? parsed.conversations : parsed.conversation ? [parsed.conversation] : null;
    const nbs = Array.isArray(parsed.notebooks) ? parsed.notebooks : [];
    const scheds = Array.isArray(parsed.scheduled) ? parsed.scheduled : [];
    if (!convs && !nbs.length && !scheds.length) return { error: 'Aucune conversation, notebook ni tâche dans cette sauvegarde.' };
    const convKeys = new Set(conversations.map((c) => `${c.title}|${c.messages[0]?.text || ''}`));
    let convDuplicates = 0;
    for (const raw of convs || []) {
      const first = Array.isArray(raw?.messages) ? raw.messages.find((m: any) => m && typeof m.text === 'string') : null;
      const title = typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : first ? makeTitle(first.text) : '';
      if (!first || convKeys.has(`${title}|${first.text}`)) convDuplicates += 1;
      else convKeys.add(`${title}|${first.text}`);
    }
    const folderNames = new Set(folders.map((f) => f.name.trim().toLowerCase()));
    const rawFolders = Array.isArray(parsed.folders) ? parsed.folders : [];
    const foldersReused = rawFolders.filter((f: any) => typeof f?.name === 'string' && folderNames.has(f.name.trim().toLowerCase())).length;
    const nbKeys = new Set(notebooks.map((n) => `${n.title.trim().toLowerCase()}|${n.notes}`));
    const nbDuplicates = nbs.filter((n: any) => !n || typeof n.title !== 'string' || nbKeys.has(`${n.title.trim().toLowerCase()}|${typeof n.notes === 'string' ? n.notes : ''}`)).length;
    const schedKeys = new Set(scheduled.map((s) => `${s.text.trim().toLowerCase()}|${s.date || ''}|${s.time || ''}|${s.when}`));
    const schedDuplicates = scheds.filter((s: any) => !s || typeof s.text !== 'string' || !s.text.trim()
      || schedKeys.has(`${s.text.trim().toLowerCase()}|${s.date || ''}|${s.time || ''}|${typeof s.when === 'string' ? s.when : ''}`)).length;
    return {
      conversations: (convs || []).length, convDuplicates,
      folders: rawFolders.length, foldersReused,
      notebooks: nbs.length, nbDuplicates,
      scheduled: scheds.length, schedDuplicates,
      hasSettings: !!parsed.settings && typeof parsed.settings === 'object',
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments.length : 0,
    };
  }

  /* Import d’une sauvegarde collée : validation stricte, dossiers
     manquants recréés dans syva_folders, déduplication par
     titre+premier message, écritures séquentielles via les files.
     Rien d’existant n’est supprimé ni écrasé, et aucun succès n’est
     annoncé avant confirmation du stockage. */
  async function importBackup() {
    if (importBusy) return;
    let parsed: any;
    try { parsed = JSON.parse(importText); } catch {
      setNotice('Import impossible : le texte collé n’est pas du JSON valide.');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setNotice('Import refusé : la sauvegarde doit être un objet JSON Syva. Vos données existantes sont inchangées.');
      return;
    }
    if (parsed.app !== undefined && parsed.app !== 'Syva') {
      setNotice(`Import refusé : cette sauvegarde vient de « ${String(parsed.app).slice(0, 40)} », pas de Syva. Vos données existantes sont inchangées.`);
      return;
    }
    const rawList = Array.isArray(parsed?.conversations) ? parsed.conversations
      : parsed?.conversation ? [parsed.conversation] : [];
    const rawNotebooks: any[] = Array.isArray(parsed?.notebooks) ? parsed.notebooks : [];
    const rawScheduled: any[] = Array.isArray(parsed?.scheduled) ? parsed.scheduled : [];
    if (!rawList.length && !rawNotebooks.length && !rawScheduled.length) {
      setNotice('Import refusé : aucune conversation, notebook ni tâche dans cette sauvegarde. Vos données existantes sont inchangées.');
      return;
    }
    setImportBusy(true);
    try {
      /* --- Dossiers : recréer les manquants, réutiliser les existants
         (nom normalisé : trim + minuscules, casse ignorée), et
         construire la correspondance ancien identifiant -> nouvel
         identifiant. Un dossier n’apparaît à l’écran qu’après
         confirmation du stockage ; en cas d’échec, la correspondance
         vaut null et ses conversations iront hors dossier plutôt que
         de pointer vers un identifiant fantôme. */
      const normalizeFolderName = (name: string) => name.trim().toLowerCase();
      const folderIdMap = new Map<string, string | null>();
      const knownByName = new Map<string, ConvFolder>();
      for (const folder of folders) {
        const key = normalizeFolderName(folder.name);
        if (!knownByName.has(key)) knownByName.set(key, folder);
      }
      const failedNames = new Set<string>();
      let foldersCreated = 0;
      let foldersReused = 0;
      let foldersFailed = 0;
      let foldersIgnored = 0;
      const rawFolders: any[] = Array.isArray(parsed.folders) ? parsed.folders : [];
      foldersIgnored += Math.max(0, rawFolders.length - 100);
      for (const rawFolder of rawFolders.slice(0, 100)) {
        const oldId = typeof rawFolder?.id === 'string' && rawFolder.id ? rawFolder.id : null;
        const name = typeof rawFolder?.name === 'string' ? rawFolder.name.trim().slice(0, 80) : '';
        if (!oldId || !name) { foldersIgnored += 1; continue; }
        if (folderIdMap.has(oldId)) {
          if (folderIdMap.get(oldId)) foldersReused += 1; else foldersFailed += 1;
          continue;
        }
        const key = normalizeFolderName(name);
        const existing = knownByName.get(key);
        if (existing) {
          folderIdMap.set(oldId, existing.id);
          foldersReused += 1;
          continue;
        }
        if (failedNames.has(key)) {
          folderIdMap.set(oldId, null);
          foldersFailed += 1;
          continue;
        }
        const folder: ConvFolder = {
          id: uid(), name,
          createdAt: typeof rawFolder.createdAt === 'number' && Number.isFinite(rawFolder.createdAt)
            ? rawFolder.createdAt : Date.now(),
        };
        const ok = await persistFolder(folder);
        if (ok) {
          const confirmed: ConvFolder = { ...folder, recordId: auxRecordIdsRef.current.get(folder.id) };
          knownByName.set(key, confirmed);
          folderIdMap.set(oldId, folder.id);
          foldersCreated += 1;
          if (mountedRef.current) {
            setFolders((prev) => (prev.some((f) => f.id === folder.id)
              ? prev
              : [...prev, confirmed].sort((a, b) => a.createdAt - b.createdAt)));
          }
        } else {
          failedNames.add(key);
          folderIdMap.set(oldId, null);
          foldersFailed += 1;
        }
      }

      /* --- Conversations : validation stricte, messages conservés
         (pièces jointes mentionnées, favoris, feedback, versions),
         épingles et archivages conservés, folderId remappé via la
         correspondance ci-dessus (null si dossier absent, invalide
         ou non confirmé par le stockage). */
      const sanitizeNames = (value: unknown): string[] | undefined => {
        if (!Array.isArray(value)) return undefined;
        const names = value
          .filter((n): n is string => typeof n === 'string' && !!n.trim())
          .map((n) => n.slice(0, 200))
          .slice(0, 20);
        return names.length ? names : undefined;
      };
      const sanitizeMessage = (raw: any, depth: number): Msg | null => {
        if (!raw || (raw.role !== 'user' && raw.role !== 'assistant') || typeof raw.text !== 'string') return null;
        const attachments = sanitizeNames(raw.attachments);
        /* Un message peut ne contenir qu’une pièce jointe mentionnée */
        if (!raw.text.trim() && !attachments) return null;
        const msg: Msg = {
          role: raw.role,
          text: raw.text.slice(0, 8000),
          ts: typeof raw.ts === 'number' && Number.isFinite(raw.ts) ? raw.ts : Date.now(),
          fav: !!raw.fav,
          ...(attachments ? { attachments } : {}),
        };
        if (raw.feedback === 'up' || raw.feedback === 'down') msg.feedback = raw.feedback;
        if (raw.interrupted) msg.interrupted = true;
        if (typeof raw.reasoning === 'string' && raw.reasoning) msg.reasoning = raw.reasoning.slice(0, 4000);
        if (typeof raw.thinkSeconds === 'number' && Number.isFinite(raw.thinkSeconds) && raw.thinkSeconds >= 0) {
          msg.thinkSeconds = raw.thinkSeconds;
        }
        if (['reflexion', 'analyse', 'code', 'extraction', 'image', 'video', 'recherche', 'lecture'].includes(raw.action)) {
          msg.action = raw.action;
        }
        const sources = sanitizeNames(raw.sources);
        if (sources) msg.sources = sources;
        if (depth === 0 && Array.isArray(raw.versions) && raw.versions.length) {
          const versions: MsgVersion[] = [];
          for (const rawVersion of raw.versions.slice(0, 10)) {
            if (!rawVersion || typeof rawVersion.text !== 'string') continue;
            const versionAttachments = sanitizeNames(rawVersion.attachments);
            const tail = Array.isArray(rawVersion.tail)
              ? rawVersion.tail.slice(0, 200)
                  .map((m: any) => sanitizeMessage(m, depth + 1))
                  .filter(Boolean) as Msg[]
              : [];
            versions.push({
              text: rawVersion.text.slice(0, 8000),
              ...(versionAttachments ? { attachments: versionAttachments } : {}),
              tail,
            });
          }
          if (versions.length) {
            msg.versions = versions;
            msg.activeVersion = Number.isInteger(raw.activeVersion)
              ? Math.min(Math.max(raw.activeVersion, 0), versions.length - 1)
              : versions.length - 1;
          }
        }
        return msg;
      };
      const existingKeys = new Set(conversations.map((c) => `${c.title}|${c.messages[0]?.text || ''}`));
      const rows: Conv[] = [];
      for (const raw of rawList.slice(0, 100)) {
        if (!raw || !Array.isArray(raw.messages)) continue;
        const messages = raw.messages
          .slice(0, 200)
          .map((m: any) => sanitizeMessage(m, 0))
          .filter(Boolean) as Msg[];
        if (!messages.length) continue;
        const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 120) : makeTitle(messages[0].text);
        const key = `${title}|${messages[0].text}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        rows.push({
          id: uid(), title, messages,
          updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
          pinned: !!raw.pinned && !raw.trashed, archived: !!raw.archived,
          trashed: !!raw.trashed,
          deletedAt: typeof raw.deletedAt === 'number' && Number.isFinite(raw.deletedAt) ? raw.deletedAt : undefined,
          folderId: typeof raw.folderId === 'string' && folderIdMap.has(raw.folderId)
            ? folderIdMap.get(raw.folderId) || null
            : null,
        });
      }
      const conversationsIgnored = rawList.length - rows.length;

      /* Écritures séquentielles : au premier échec de stockage on
         s’arrête, le reste (ligne rejetée incluse) est compté comme
         non importé et reste réessayable — les doublons déjà
         importés seront ignorés au prochain essai. Une conversation
         n’apparaît à l’écran qu’après confirmation. */
      let conversationsImported = 0;
      for (const row of rows) {
        const ok = await persist(row);
        if (!ok) break;
        conversationsImported += 1;
        if (mountedRef.current) {
          upsert({ ...row, recordId: recordIdsRef.current.get(row.id) });
        }
      }
      const conversationsRemaining = rows.length - conversationsImported;

      /* Notebooks : nouveaux identifiants, doublons (titre+notes) ignorés,
         affichage seulement après confirmation du stockage. */
      const nbKeys = new Set(notebooks.map((n) => `${n.title.trim().toLowerCase()}|${n.notes}`));
      let notebooksImported = 0; let notebooksIgnored = 0; let notebooksFailed = 0;
      for (const raw of rawNotebooks.slice(0, 100)) {
        const title = typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 160) : '';
        const notes = typeof raw?.notes === 'string' ? raw.notes.slice(0, 12000) : '';
        const key = `${title.toLowerCase()}|${notes}`;
        if (!title || nbKeys.has(key)) { notebooksIgnored += 1; continue; }
        nbKeys.add(key);
        const nb: Notebook = {
          id: uid(), title, notes, fav: !!raw.fav,
          category: typeof raw.category === 'string' ? raw.category.slice(0, 60) : '',
          updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
        };
        if (await persistNotebookRecord(nb)) {
          notebooksImported += 1;
          if (mountedRef.current) setNotebooks((prev) => (prev.some((n) => n.id === nb.id) ? prev : [{ ...nb, recordId: auxRecordIdsRef.current.get(nb.id) }, ...prev]));
        } else { notebooksFailed += 1; break; }
      }
      notebooksIgnored += Math.max(0, rawNotebooks.length - 100);

      /* Tâches : même règle, état (en attente/terminée/désactivée) conservé. */
      const schedKeys = new Set(scheduled.map((s) => `${s.text.trim().toLowerCase()}|${s.date || ''}|${s.time || ''}|${s.when}`));
      let scheduledImported = 0; let scheduledIgnored = 0; let scheduledFailed = 0;
      for (const raw of rawScheduled.slice(0, 100)) {
        const text = typeof raw?.text === 'string' ? raw.text.trim().slice(0, 300) : '';
        const when = typeof raw?.when === 'string' && raw.when ? raw.when.slice(0, 80) : 'Demain, 9 h';
        const date = typeof raw?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : '';
        const time = typeof raw?.time === 'string' && /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : '';
        const key = `${text.toLowerCase()}|${date}|${time}|${when}`;
        if (!text || schedKeys.has(key)) { scheduledIgnored += 1; continue; }
        schedKeys.add(key);
        const status = ['pending', 'done', 'disabled'].includes(raw.status) ? raw.status : undefined;
        const item: Scheduled = {
          id: uid(), text, when, date, time, status,
          desc: typeof raw.desc === 'string' ? raw.desc.slice(0, 1000) : '',
          enabled: status === 'disabled' ? false : raw.enabled !== false,
          repeat: ['daily', 'weekly', 'monthly'].includes(raw.repeat) ? raw.repeat : 'none',
          tz: typeof raw.tz === 'string' ? raw.tz.slice(0, 60) : '',
          history: Array.isArray(raw.history) ? raw.history.filter((h: any) => typeof h === 'string').slice(-10) : [],
        };
        if (await persistScheduled(item)) {
          scheduledImported += 1;
          if (mountedRef.current) setScheduled((prev) => (prev.some((s) => s.id === item.id) ? prev : [{ ...item, recordId: auxRecordIdsRef.current.get(item.id) }, ...prev]));
        } else { scheduledFailed += 1; break; }
      }
      scheduledIgnored += Math.max(0, rawScheduled.length - 100);

      /* Paramètres : appliqués uniquement si l’utilisateur l’a coché,
         pour ne jamais écraser ses préférences en silence. */
      let settingsNote = '';
      if (parsed.settings && typeof parsed.settings === 'object') {
        if (importApplySettings) {
          const v = parsed.settings;
          if (['light', 'dark', 'system'].includes(v.theme)) setTheme(v.theme);
          if (['chat', 'creatif', 'analyse', 'construction'].includes(v.mode)) setMode(v.mode);
          if (['rapide', 'standard', 'approfondi', 'expert'].includes(v.level)) setLevel(v.level);
          if (MODELS.some((m) => m.id === v.model)) setModel(v.model);
          if (typeof v.firstName === 'string' && v.firstName.trim()) setFirstName(v.firstName.trim().slice(0, 60));
          if (typeof v.animations === 'boolean') setAnimations(v.animations);
          if (v.density === 'compact' || v.density === 'comfortable') setDensity(v.density);
          if (typeof v.enterToSend === 'boolean') setEnterToSend(v.enterToSend);
          if (typeof v.showTimestamps === 'boolean') setShowTimestamps(v.showTimestamps);
          settingsNote = ' Paramètres importés appliqués (à votre demande).';
        } else {
          settingsNote = ' Paramètres présents dans la sauvegarde mais non appliqués (case non cochée).';
        }
      }
      const attachmentsCount = Array.isArray(parsed.attachments) ? parsed.attachments.length : 0;
      if (!mountedRef.current) return;
      const summary =
        `Import : ${foldersCreated} dossier${foldersCreated > 1 ? 's' : ''} créé${foldersCreated > 1 ? 's' : ''}, ` +
        `${foldersReused} réutilisé${foldersReused > 1 ? 's' : ''}` +
        (foldersFailed ? `, ${foldersFailed} en échec de stockage` : '') +
        (foldersIgnored ? `, ${foldersIgnored} ignoré${foldersIgnored > 1 ? 's' : ''} (invalide)` : '') +
        ` ; ${conversationsImported} conversation${conversationsImported > 1 ? 's' : ''} importée${conversationsImported > 1 ? 's' : ''}, ` +
        `${conversationsIgnored} ignorée${conversationsIgnored > 1 ? 's' : ''} (doublon ou invalide)` +
        (conversationsRemaining
          ? `, ${conversationsRemaining} non importée${conversationsRemaining > 1 ? 's' : ''} après un échec de stockage`
          : '') +
        ` ; ${notebooksImported} notebook${notebooksImported > 1 ? 's' : ''} importé${notebooksImported > 1 ? 's' : ''}, ${notebooksIgnored} ignoré${notebooksIgnored > 1 ? 's' : ''}` +
        (notebooksFailed ? ', arrêt après un échec de stockage' : '') +
        ` ; ${scheduledImported} tâche${scheduledImported > 1 ? 's' : ''} importée${scheduledImported > 1 ? 's' : ''}, ${scheduledIgnored} ignorée${scheduledIgnored > 1 ? 's' : ''}` +
        (scheduledFailed ? ', arrêt après un échec de stockage' : '') +
        (attachmentsCount ? ` ; ${attachmentsCount} pièce${attachmentsCount > 1 ? 's' : ''} jointe${attachmentsCount > 1 ? 's' : ''} mentionnée${attachmentsCount > 1 ? 's' : ''} par nom seulement (contenu non inclus)` : '') +
        '.' + settingsNote;
      if (foldersFailed > 0 || conversationsRemaining > 0 || notebooksFailed > 0 || scheduledFailed > 0) {
        /* Échec partiel : le texte collé reste en place pour réessayer */
        setNotice(`${summary} Vos données existantes sont inchangées ; vous pouvez relancer l’import pour réessayer le reste.`);
      } else if (foldersCreated === 0 && conversationsImported === 0 && notebooksImported === 0 && scheduledImported === 0 && !importApplySettings) {
        setNotice(`${summary} Rien de nouveau à importer.`);
      } else {
        setImportText('');
        setImportOpen(false);
        toast(summary);
      }
    } finally {
      if (mountedRef.current) setImportBusy(false);
    }
  }

  /* Échec d’enregistrement : retour à l’état confirmé, sauf si la
     conversation a encore changé entre-temps (on ne clobbere rien) */
  function revertConv(updated: Conv, previous: Conv) {
    if (!mountedRef.current) return;
    const fingerprint = (c: Conv) => JSON.stringify({
      messages: c.messages, title: c.title, pinned: !!c.pinned, archived: !!c.archived,
      trashed: !!c.trashed, folderId: c.folderId || null,
    });
    setConversations((prev) => prev.map((c) =>
      c.id === updated.id && fingerprint(c) === fingerprint(updated) ? previous : c));
  }

  function toggleFeedback(conv: Conv, idx: number, value: 'up' | 'down') {
    const messages = conv.messages.map((m, i) =>
      i === idx ? { ...m, feedback: m.feedback === value ? undefined : value } : m);
    const updated = { ...conv, messages };
    upsert(updated);
    void persist(updated).then((ok) => {
      if (!ok) { revertConv(updated, conv); return; }
      toast(messages[idx].feedback === 'up' ? 'Merci pour votre retour !'
        : messages[idx].feedback === 'down' ? 'Retour noté, merci.' : 'Retour retiré.');
    });
  }

  function updateConv(conv: Conv, patch: Partial<Conv>, message?: string): Promise<boolean> {
    const updated = { ...conv, ...patch, updatedAt: Date.now() };
    upsert(updated);
    setConvMenuId(null);
    return persist(updated).then((ok) => {
      if (!ok) revertConv(updated, conv);
      else if (message) toast(message);
      return ok;
    });
  }

  /* ---------- Dossiers Syva 9 ---------- */
  function persistFolder(folder: ConvFolder): Promise<boolean> {
    return enqueueAux(async (): Promise<boolean> => {
      if (deletedIdsRef.current.has(folder.id)) return false;
      const value = { clientId: folder.id, name: folder.name, createdAt: folder.createdAt };
      try {
        const recordId = auxRecordIdsRef.current.get(folder.id) || folder.recordId;
        if (recordId) {
          await api('records.replace', { collection: 'syva_folders', id: recordId, value });
        } else {
          const created = await api('records.create', {
            collection: 'syva_folders', value, idempotency_key: `syva-folder-${folder.id}`,
          });
          if (created?.id) {
            auxRecordIdsRef.current.set(folder.id, created.id);
            if (deletedIdsRef.current.has(folder.id)) {
              await api('records.delete', { collection: 'syva_folders', id: created.id }).catch(() => {});
            } else if (mountedRef.current) {
              setFolders((prev) => prev.map((f) => (f.id === folder.id ? { ...f, recordId: created.id } : f)));
            }
          }
        }
        return true;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/idempotency/i.test(message)) {
          const adopted = await adoptByClientId('syva_folders', folder.id);
          if (adopted && !deletedIdsRef.current.has(folder.id)) {
            auxRecordIdsRef.current.set(folder.id, adopted);
            try {
              await api('records.replace', { collection: 'syva_folders', id: adopted, value });
              return true;
            } catch { /* échec ci-dessous */ }
          }
        }
        if (mountedRef.current) {
          setNotice('Le dossier n’a pas pu être enregistré : il reste visible dans cette session, mais risque de ne pas être retrouvé après rechargement.');
        }
        return false;
      }
    }).then((ok) => ok === true);
  }

  function createFolder(rawName: string) {
    const name = rawName.trim().slice(0, 80);
    if (!name) return;
    if (folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      toast('Un dossier porte déjà ce nom.');
      return;
    }
    const folder: ConvFolder = { id: uid(), name, createdAt: Date.now() };
    setFolders((prev) => [...prev, folder]);
    setOpenFolders((prev) => ({ ...prev, [folder.id]: true }));
    setCreatingFolder(false);
    setFolderDraft('');
    void persistFolder(folder).then((ok) => { if (ok) toast(`Dossier « ${name} » créé.`); });
  }

  function renameFolder(folder: ConvFolder, rawName: string) {
    const name = rawName.trim().slice(0, 80);
    setRenamingFolderId(null);
    if (!name || name === folder.name) return;
    if (folders.some((f) => f.id !== folder.id && f.name.toLowerCase() === name.toLowerCase())) {
      toast('Un dossier porte déjà ce nom.');
      return;
    }
    const updated = { ...folder, name };
    setFolders((prev) => prev.map((f) => (f.id === folder.id ? updated : f)));
    void persistFolder(updated).then((ok) => {
      if (ok) toast('Dossier renommé.');
      else if (mountedRef.current) {
        setFolders((prev) => prev.map((f) => (f.id === folder.id && f.name === name ? folder : f)));
      }
    });
  }

  /* Supprimer un dossier ne supprime jamais ses conversations :
     elles reviennent hors dossier (persisté une par une). */
  async function deleteFolder(folder: ConvFolder): Promise<boolean> {
    setFolderMenuId(null);
    const inside = conversationsRef.current.filter((c) => c.folderId === folder.id);
    const results = await Promise.all(
      inside.map((c) => updateConv(c, { folderId: null })),
    );
    if (results.some((ok) => !ok)) {
      if (mountedRef.current) setNotice('Certaines conversations n’ont pas pu sortir du dossier : le dossier est conservé.');
      return false;
    }
    deletedIdsRef.current.add(folder.id);
    setFolders((prev) => prev.filter((f) => f.id !== folder.id));
    if (libFolderFilter === folder.id) setLibFolderFilter('all');
    let ok = true;
    await enqueueAux(async () => {
      const recordId = auxRecordIdsRef.current.get(folder.id) || folder.recordId;
      if (recordId) {
        try {
          await api('records.delete', { collection: 'syva_folders', id: recordId });
          auxRecordIdsRef.current.delete(folder.id);
        } catch { ok = false; }
      }
    });
    if (!mountedRef.current) return ok;
    if (ok) {
      toast(inside.length
        ? `Dossier supprimé ; ${inside.length} conversation${inside.length > 1 ? 's revenues' : ' revenue'} hors dossier.`
        : 'Dossier supprimé.');
    } else {
      deletedIdsRef.current.delete(folder.id);
      setFolders((prev) => (prev.some((f) => f.id === folder.id) ? prev : [...prev, folder]));
      setNotice('La suppression du dossier n’a pas pu être confirmée par le stockage : il a été restauré (ses conversations sont hors dossier).');
    }
    return ok;
  }

  function moveConvToFolder(conv: Conv, folderId: string | null) {
    setConvMenuId(null);
    if ((conv.folderId || null) === folderId) return;
    const folder = folderId ? folders.find((f) => f.id === folderId) : null;
    if (folder) setOpenFolders((prev) => ({ ...prev, [folder.id]: true }));
    void updateConv(conv, { folderId },
      folder ? `Déplacée dans « ${folder.name} ».` : 'Retirée du dossier.');
  }

  function duplicateConv(conv: Conv) {
    setConvMenuId(null);
    const copy: Conv = {
      id: uid(),
      title: `${conv.title} (copie)`.slice(0, 140),
      /* Copie profonde : modifier la copie ne touche jamais l’originale */
      messages: JSON.parse(JSON.stringify(conv.messages)) as Msg[],
      updatedAt: Date.now(),
      pinned: false, archived: false, trashed: false,
      folderId: conv.folderId || null,
    };
    upsert(copy);
    void persist(copy).then((ok) => {
      if (ok) toast('Conversation dupliquée.');
    });
  }

  function toggleMsgFav(conv: Conv, idx: number) {
    const messages = conv.messages.map((m, i) => (i === idx ? { ...m, fav: !m.fav } : m));
    const updated = { ...conv, messages };
    upsert(updated);
    void persist(updated).then((ok) => {
      if (!ok) { revertConv(updated, conv); return; }
      toast(messages[idx].fav ? 'Ajouté aux favoris.' : 'Retiré des favoris.');
    });
  }

  function deleteMessage(conv: Conv, idx: number) {
    /* Le message en cours d’écriture ne peut pas être supprimé sous le flux */
    if (busy && conv.id === busyConvId && idx === conv.messages.length - 1) {
      setNotice('Arrêtez d’abord la réponse en cours pour supprimer ce message.');
      return;
    }
    stopVoice();
    const updated = { ...conv, messages: conv.messages.filter((_, i) => i !== idx), updatedAt: Date.now() };
    upsert(updated);
    void persist(updated).then((ok) => {
      if (!ok) { revertConv(updated, conv); return; }
      toast('Message supprimé.');
    });
  }

  /* Corbeille : « supprimer » déplace d’abord dans la corbeille (même
     enregistrement, champ trashed), restaurable depuis la Bibliothèque.
     La suppression définitive n’a lieu que depuis la corbeille. */
  async function deleteConv(conv: Conv, opts?: { silent?: boolean }): Promise<boolean> {
    if (busyConvId === conv.id) stopStreaming();
    stopVoice();
    if (activeId === conv.id) setActiveId(null);
    setConvMenuId(null);
    const ok = await updateConv(
      conv, { trashed: true, deletedAt: Date.now(), pinned: false },
      opts?.silent ? undefined : 'Conversation déplacée dans la corbeille (Bibliothèque).',
    );
    return ok;
  }

  /* Le succès n’est annoncé qu’après confirmation du stockage.
     Si la suppression définitive échoue, la conversation est restaurée
     à l’écran et l’erreur est affichée. */
  async function permanentlyDeleteConv(conv: Conv, opts?: { silent?: boolean }): Promise<boolean> {
    /* Supprimer la conversation en cours de réponse arrête d’abord le flux */
    if (busyConvId === conv.id) stopStreaming();
    stopVoice();
    deletedIdsRef.current.add(conv.id);
    setConversations((prev) => prev.filter((c) => c.id !== conv.id));
    if (activeId === conv.id) setActiveId(null);
    setConvMenuId(null);
    let ok = true;
    let hadRecord = false;
    /* En file après les sauvegardes : si la création est encore en cours,
       on attend son identifiant avant de supprimer, sinon elle réapparaîtrait. */
    const task = persistQueueRef.current.then(async () => {
      const recordId = recordIdsRef.current.get(conv.id) || conv.recordId;
      if (!recordId) return;
      hadRecord = true;
      try {
        await api('records.delete', { collection: 'syva_conversations', id: recordId });
        recordIdsRef.current.delete(conv.id);
      } catch {
        ok = false;
      }
    });
    persistQueueRef.current = task;
    await task;
    if (!mountedRef.current) return ok;
    if (ok) {
      if (!opts?.silent) {
        toast(hadRecord
          ? 'Conversation supprimée définitivement.'
          : 'Conversation supprimée de cette session (elle n’était pas encore enregistrée).');
      }
    } else {
      deletedIdsRef.current.delete(conv.id);
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      setNotice('La suppression n’a pas pu être confirmée par le stockage : la conversation a été restaurée.');
    }
    return ok;
  }

  async function clearHistory() {
    if (busy) stopStreaming();
    stopVoice();
    /* Tout effacer = tout mettre à la corbeille (restaurable), pas de
       destruction silencieuse des données existantes. */
    const visible = conversations.filter((c) => !c.trashed);
    setActiveId(null);
    setSettingsOpen(false);
    const results = await Promise.all(
      visible.map((c) => updateConv(c, { trashed: true, deletedAt: Date.now(), pinned: false })),
    );
    if (mountedRef.current && results.every(Boolean)) {
      toast('Historique déplacé dans la corbeille (Bibliothèque).');
    }
  }

  /* Vider la corbeille : suppressions définitives séquentielles,
     compte rendu honnête si le stockage refuse une partie. */
  async function emptyTrash() {
    const targets = conversations.filter((c) => c.trashed);
    if (targets.length === 0) return;
    let done = 0;
    for (const conv of targets) {
      const ok = await permanentlyDeleteConv(conv, { silent: true });
      if (ok) done += 1;
    }
    if (!mountedRef.current) return;
    if (done === targets.length) {
      toast(`Corbeille vidée : ${done} conversation${done > 1 ? 's supprimées' : ' supprimée'} définitivement.`);
    } else {
      setNotice(`Corbeille partiellement vidée : ${done} sur ${targets.length} supprimée(s) définitivement, le reste a été restauré.`);
    }
  }

  /* Suppression des données personnelles enregistrées par l’app :
     conversations (corbeille incluse), notebooks, rappels, prénom,
     brouillons et préférences reviennent aux valeurs par défaut. */
  async function deleteAllPersonalData() {
    if (busy) stopStreaming();
    stopVoice();
    setSettingsOpen(false);
    setPrivacyOpen(false);
    let done = 0;
    let total = 0;
    for (const conv of [...conversations]) {
      total += 1;
      if (await permanentlyDeleteConv(conv, { silent: true })) done += 1;
    }
    for (const nb of [...notebooks]) {
      total += 1;
      if (await deleteNotebook(nb)) done += 1;
    }
    for (const item of [...scheduled]) {
      total += 1;
      if (await deleteScheduled(item)) done += 1;
    }
    for (const folder of [...folders]) {
      total += 1;
      if (await deleteFolder(folder)) done += 1;
    }
    setFirstName('Vous');
    setNameDraft('');
    setDrafts({});
    setAttachDrafts({});
    setAttachments([]);
    setInput('');
    setActiveId(null);
    setOpenNotebookId(null);
    setSection('chat');
    if (!mountedRef.current) return;
    if (done === total) {
      toast('Données personnelles supprimées de Syva.');
    } else {
      setNotice(`Suppression partielle : ${done} élément(s) sur ${total} confirmé(s) par le stockage. Le reste a été restauré à l’écran.`);
    }
  }

  function finishOnboarding() {
    setOnboardingOpen(false);
    setOnboardingStep(0);
    setOnboarded(true);
  }

  async function createNotebook() {
    flushNotebook();
    const nb: Notebook = { id: uid(), title: 'Notebook sans titre', notes: '' };
    setNotebooks((prev) => [nb, ...prev]);
    setOpenNotebookId(nb.id);
    setNbTitle(nb.title);
    setNbNotes('');
    setNbSavedMsg(null);
    setNbSaveState('idle');
    goSection('notebook');
    enqueueAux(async () => {
      try {
        const created = await api('records.create', {
          collection: 'syva_notebooks',
          value: { clientId: nb.id, title: nb.title, notes: '' },
          idempotency_key: `syva-nb-${nb.id}`,
        });
        if (created?.id) {
          auxRecordIdsRef.current.set(nb.id, created.id);
          if (deletedIdsRef.current.has(nb.id)) {
            await api('records.delete', { collection: 'syva_notebooks', id: created.id }).catch(() => {});
          } else {
            if (mountedRef.current) {
              setNotebooks((prev) => prev.map((n) => (n.id === nb.id ? { ...n, recordId: created.id } : n)));
            }
          }
        }
      } catch {
        if (mountedRef.current) {
          setNotice('Notebook créé dans cette session, mais son enregistrement a échoué : il risque de ne pas être retrouvé après rechargement.');
        }
      }
    });
  }

  function openNb(nb: Notebook) {
    if (nb.id !== openNotebookId) flushNotebook();
    setOpenNotebookId(nb.id);
    setNbTitle(nb.title);
    setNbNotes(nb.notes);
    setNbCategory(nb.category || '');
    setNbSavedMsg(null);
    setNbSaveState('idle');
    goSection('notebook');
  }

  /* Enregistrement d’un notebook avec résultat confirmé (import, réessai) */
  function persistNotebookRecord(nb: Notebook): Promise<boolean> {
    return enqueueAux(async (): Promise<boolean> => {
      if (deletedIdsRef.current.has(nb.id)) return false;
      const value = {
        clientId: nb.id, title: nb.title, notes: nb.notes,
        updatedAt: nb.updatedAt || Date.now(), fav: !!nb.fav, category: nb.category || '',
      };
      try {
        const recordId = auxRecordIdsRef.current.get(nb.id) || nb.recordId;
        if (recordId) {
          await api('records.replace', { collection: 'syva_notebooks', id: recordId, value });
        } else {
          const created = await api('records.create', {
            collection: 'syva_notebooks', value, idempotency_key: `syva-nb-${nb.id}`,
          });
          if (created?.id) {
            auxRecordIdsRef.current.set(nb.id, created.id);
            if (deletedIdsRef.current.has(nb.id)) {
              await api('records.delete', { collection: 'syva_notebooks', id: created.id }).catch(() => {});
              return false;
            }
            if (mountedRef.current) {
              setNotebooks((prev) => prev.map((n) => (n.id === nb.id ? { ...n, recordId: created.id } : n)));
            }
          }
        }
        return true;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/idempotency/i.test(message)) {
          const adopted = await adoptByClientId('syva_notebooks', nb.id);
          if (adopted && !deletedIdsRef.current.has(nb.id)) {
            auxRecordIdsRef.current.set(nb.id, adopted);
            try {
              await api('records.replace', { collection: 'syva_notebooks', id: adopted, value });
              return true;
            } catch { /* échec ci-dessous */ }
          }
        }
        return false;
      }
    }).then((ok) => ok === true);
  }

  async function saveNotebook(silent = false, snapshot?: Notebook) {
    const source = snapshot || openNotebook;
    if (!source) return;
    const updated: Notebook = snapshot
      ? { ...snapshot, updatedAt: Date.now() }
      : {
          ...source, title: nbTitle.trim() || 'Notebook sans titre',
          notes: nbNotes, updatedAt: Date.now(),
        };
    setNotebooks((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    if (!snapshot) setNbSaveState('saving');
    /* En file : une sauvegarde lente n’écrase jamais une plus récente */
    await enqueueAux(async () => {
      if (deletedIdsRef.current.has(updated.id)) return;
      const value = {
        clientId: updated.id, title: updated.title,
        notes: updated.notes, updatedAt: updated.updatedAt,
        fav: !!updated.fav, category: updated.category || '',
      };
      try {
        const recordId = auxRecordIdsRef.current.get(updated.id) || updated.recordId;
        if (recordId) {
          await api('records.replace', { collection: 'syva_notebooks', id: recordId, value });
        } else {
          const created = await api('records.create', {
            collection: 'syva_notebooks', value,
            idempotency_key: `syva-nb-${updated.id}`,
          });
          if (created?.id) {
            auxRecordIdsRef.current.set(updated.id, created.id);
            if (mountedRef.current) {
              setNotebooks((prev) => prev.map((n) => (n.id === updated.id ? { ...n, recordId: created.id } : n)));
            }
          }
        }
        /* Le statut ne s’affiche que si ce notebook est toujours ouvert :
           une autosauvegarde lente ne doit pas marquer « Sauvegardé »
           le notebook suivant, pas encore enregistré */
        if (!snapshot && mountedRef.current && openNotebookIdRef.current === updated.id) {
          setNbSaveState('saved');
          setNbSavedMsg('Notebook enregistré.');
        }
        if (!silent) toast('Note enregistrée.');
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/idempotency/i.test(message)) {
          const adopted = await adoptByClientId('syva_notebooks', updated.id);
          if (adopted) {
            auxRecordIdsRef.current.set(updated.id, adopted);
            try {
              await api('records.replace', { collection: 'syva_notebooks', id: adopted, value });
              if (!snapshot && mountedRef.current && openNotebookIdRef.current === updated.id) {
                setNbSaveState('saved');
              }
              return;
            } catch { /* échec ci-dessous */ }
          }
        }
        if (!snapshot && mountedRef.current && openNotebookIdRef.current === updated.id) {
          setNbSaveState('error');
          setNbSavedMsg('Le notebook n’a pas pu être enregistré.');
        } else if (snapshot && mountedRef.current) {
          setNotice('Les dernières modifications du notebook n’ont pas pu être enregistrées.');
        }
      }
    });
  }

  /* Avant de quitter le notebook ouvert : ne pas perdre les dernières frappes
     si la sauvegarde automatique n’a pas encore eu lieu */
  function flushNotebook() {
    if (section !== 'notebook' || !openNotebook) return;
    if (nbTitle === openNotebook.title && nbNotes === openNotebook.notes) return;
    saveNotebook(true, {
      ...openNotebook, title: nbTitle.trim() || 'Notebook sans titre', notes: nbNotes,
    });
  }

  /* Sauvegarde automatique du notebook ouvert */
  useEffect(() => {
    if (section !== 'notebook' || !openNotebook) return;
    if (nbTitle === openNotebook.title && nbNotes === openNotebook.notes) return;
    setNbSaveState('saving');
    const t = window.setTimeout(() => { saveNotebook(true); }, 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nbTitle, nbNotes, section, openNotebookId]);

  /* Même règle que les conversations : succès après confirmation,
     restauration + erreur affichée si le stockage refuse */
  async function deleteNotebook(nb: Notebook): Promise<boolean> {
    deletedIdsRef.current.add(nb.id);
    setNotebooks((prev) => prev.filter((n) => n.id !== nb.id));
    if (openNotebookId === nb.id) { setOpenNotebookId(null); setSection('chat'); }
    let ok = true;
    let hadRecord = false;
    await enqueueAux(async () => {
      const recordId = auxRecordIdsRef.current.get(nb.id) || nb.recordId;
      if (recordId) {
        hadRecord = true;
        try {
          await api('records.delete', { collection: 'syva_notebooks', id: recordId });
          auxRecordIdsRef.current.delete(nb.id);
        } catch {
          ok = false;
        }
      }
    });
    if (!mountedRef.current) return ok;
    if (ok) {
      toast(hadRecord
        ? 'Notebook supprimé.'
        : 'Notebook supprimé de cette session (il n’était pas encore enregistré).');
    } else {
      deletedIdsRef.current.delete(nb.id);
      setNotebooks((prev) => (prev.some((n) => n.id === nb.id) ? prev : [nb, ...prev]));
      setNotice('La suppression du notebook n’a pas pu être confirmée par le stockage : il a été restauré.');
    }
    return ok;
  }

  function schedValue(item: Scheduled) {
    return {
      clientId: item.id,
      text: item.text, when: item.when, desc: item.desc || '',
      date: item.date || '', time: item.time || '', enabled: item.enabled !== false,
      repeat: item.repeat || 'none', tz: item.tz || '', history: (item.history || []).slice(-10),
      status: scheduledStatus(item),
    };
  }

  function persistScheduled(item: Scheduled): Promise<boolean> {
    return enqueueAux(async (): Promise<boolean> => {
      if (deletedIdsRef.current.has(item.id)) return false;
      try {
        const recordId = auxRecordIdsRef.current.get(item.id) || item.recordId;
        if (recordId) {
          await api('records.replace', { collection: 'syva_scheduled', id: recordId, value: schedValue(item) });
        } else {
          const created = await api('records.create', {
            collection: 'syva_scheduled', value: schedValue(item),
            idempotency_key: `syva-sched-${item.id}`,
          });
          if (created?.id) {
            auxRecordIdsRef.current.set(item.id, created.id);
            if (deletedIdsRef.current.has(item.id)) {
              await api('records.delete', { collection: 'syva_scheduled', id: created.id }).catch(() => {});
            } else if (mountedRef.current) {
              setScheduled((prev) => prev.map((s) => (s.id === item.id ? { ...s, recordId: created.id } : s)));
            }
          }
        }
        return true;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (/idempotency/i.test(message)) {
          const adopted = await adoptByClientId('syva_scheduled', item.id);
          if (adopted && !deletedIdsRef.current.has(item.id)) {
            auxRecordIdsRef.current.set(item.id, adopted);
            try {
              await api('records.replace', {
                collection: 'syva_scheduled', id: adopted, value: schedValue(item),
              });
              return true;
            } catch { /* échec ci-dessous */ }
          }
        }
        if (mountedRef.current) {
          setNotice('La tâche n’a pas pu être enregistrée : elle reste visible dans cette session, mais risque de ne pas être retrouvée après rechargement.');
        }
        return false;
      }
    }).then((ok) => ok === true);
  }

  async function addScheduled() {
    const text = schedText.trim();
    if (!text) return;
    if (schedDate && new Date(`${schedDate}T${schedTime || '09:00'}`).getTime() < Date.now() - 60000) {
      toast('Cette date est déjà passée : choisissez un moment à venir.');
      return;
    }
    const when = schedDate
      ? `${new Date(`${schedDate}T${schedTime || '09:00'}`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}, ${schedTime || '09:00'}`
      : schedWhen.trim() || 'Demain, 9 h';
    if (editingSchedId) {
      const existing = scheduled.find((s) => s.id === editingSchedId);
      if (existing) {
        const updated: Scheduled = {
          ...existing, text, when, desc: schedDesc.trim(),
          status: existing.enabled === false ? 'disabled' : 'pending',
          date: schedDate, time: schedTime, repeat: schedRepeat,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
          history: [...(existing.history || []), `Modifiée le ${new Date().toLocaleString('fr-FR')}`],
        };
        setScheduled((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        void persistScheduled(updated).then((ok) => { if (ok) toast('Tâche modifiée.'); });
      }
      setEditingSchedId(null);
    } else {
      const item: Scheduled = {
        id: uid(), text, when, desc: schedDesc.trim(),
        date: schedDate, time: schedTime, enabled: true, status: 'pending', repeat: schedRepeat,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
        history: [`Créée le ${new Date().toLocaleString('fr-FR')}`],
      };
      setScheduled((prev) => [item, ...prev]);
      void persistScheduled(item).then((ok) => {
        if (ok) toast('Tâche programmée (enregistrée, non exécutée automatiquement).');
      });
    }
    setSchedText('');
    setSchedDesc('');
  }

  function editScheduled(item: Scheduled) {
    setEditingSchedId(item.id);
    setSchedText(item.text);
    setSchedDesc(item.desc || '');
    setSchedDate(item.date || '');
    setSchedTime(item.time || '09:00');
    setSchedRepeat(item.repeat || 'none');
    setSchedWhen(item.when);
  }

  function toggleScheduled(item: Scheduled) {
    const enabling = item.enabled === false;
    const updated: Scheduled = {
      ...item, enabled: enabling,
      status: enabling ? (item.status === 'done' ? 'done' : 'pending') : 'disabled',
    };
    setScheduled((prev) => prev.map((s) => (s.id === item.id ? updated : s)));
    void persistScheduled(updated).then((ok) => {
      if (!ok) {
        if (mountedRef.current) {
          setScheduled((prev) => prev.map((s) => (s.id === item.id && s.enabled === updated.enabled ? item : s)));
        }
        return;
      }
      toast(updated.enabled ? 'Tâche activée (enregistrée, non exécutée automatiquement).' : 'Tâche désactivée.');
    });
  }

  /* « Terminée » est un marquage manuel : Syva n’exécute rien. */
  function toggleDoneScheduled(item: Scheduled) {
    const done = scheduledStatus(item) !== 'done';
    const updated: Scheduled = {
      ...item, enabled: true, status: done ? 'done' : 'pending',
      history: [...(item.history || []),
        done ? `Marquée terminée manuellement le ${new Date().toLocaleString('fr-FR')} (non exécutée par Syva)`
             : `Remise en attente le ${new Date().toLocaleString('fr-FR')}`],
    };
    setScheduled((prev) => prev.map((s) => (s.id === item.id ? updated : s)));
    void persistScheduled(updated).then((ok) => {
      if (!ok) {
        if (mountedRef.current) setScheduled((prev) => prev.map((s) => (s.id === item.id ? item : s)));
        return;
      }
      toast(done ? 'Tâche marquée terminée (manuellement).' : 'Tâche remise en attente.');
    });
  }

  async function deleteScheduled(item: Scheduled): Promise<boolean> {
    deletedIdsRef.current.add(item.id);
    setScheduled((prev) => prev.filter((s) => s.id !== item.id));
    let ok = true;
    let hadRecord = false;
    await enqueueAux(async () => {
      const recordId = auxRecordIdsRef.current.get(item.id) || item.recordId;
      if (recordId) {
        hadRecord = true;
        try {
          await api('records.delete', { collection: 'syva_scheduled', id: recordId });
          auxRecordIdsRef.current.delete(item.id);
        } catch {
          ok = false;
        }
      }
    });
    if (!mountedRef.current) return ok;
    if (ok) {
      toast(hadRecord
        ? 'Tâche supprimée.'
        : 'Tâche supprimée de cette session (elle n’était pas encore enregistrée).');
    } else {
      deletedIdsRef.current.delete(item.id);
      setScheduled((prev) => (prev.some((s) => s.id === item.id) ? prev : [item, ...prev]));
      setNotice('La suppression de la tâche n’a pas pu être confirmée par le stockage : elle a été restaurée.');
    }
    return ok;
  }

  function copyText(text: string, key: string) {
    if (!copyPlain(text)) {
      toast('Copie impossible dans ce navigateur.');
      return;
    }
    setCopiedKey(key);
    toast('Copié dans le presse-papiers.');
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      if (mountedRef.current) setCopiedKey((k) => (k === key ? null : k));
    }, 1800);
    timersRef.current.add(timer);
  }

  /* Défilement doux seulement si les animations sont acceptées */
  function scrollBehavior(): ScrollBehavior {
    return animations && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'smooth' : 'auto';
  }

  /* Amène le haut d’un élément en haut de la zone de chat */
  function scrollElToTop(target: HTMLElement) {
    const el = scrollRef.current;
    if (!el) return;
    const top = el.scrollTop + (target.getBoundingClientRect().top - el.getBoundingClientRect().top) - 14;
    el.scrollTo({ top: Math.max(top, 0), behavior: scrollBehavior() });
  }

  function handleChatScroll() {
    const el = scrollRef.current;
    if (!el) return;
    if (activeId) scrollPosRef.current.set(activeId, el.scrollTop);
    const distance =
      el.scrollHeight - window.innerHeight * 0.34 - el.scrollTop - el.clientHeight;
    setShowScrollDown(distance > 320);
    userAwayRef.current = distance > 320;
  }

  function scrollToBottomSmooth() {
    const el = scrollRef.current;
    if (!el) return;
    userAwayRef.current = false;
    el.scrollTo({
      top: el.scrollHeight - window.innerHeight * 0.34,
      behavior: scrollBehavior(),
    });
  }

  function toggleSpeak(text: string, key: string) {
    if (!('speechSynthesis' in window)) {
      setNotice('La lecture à voix haute n’est pas disponible dans ce navigateur.');
      return;
    }
    if (speakingKey === key) {
      window.speechSynthesis.cancel();
      setSpeakingKey(null);
      return;
    }
    window.speechSynthesis.cancel();
    const clean = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*`#>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const utterance = new SpeechSynthesisUtterance(clean.slice(0, 1200));
    utterance.lang = 'fr-FR';
    utterance.rate = speechRate;
    const chosenVoice = voices.find((v) => v.name === voiceName);
    if (chosenVoice) utterance.voice = chosenVoice;
    utterance.onend = () => { if (mountedRef.current) setSpeakingKey((k) => (k === key ? null : k)); };
    utterance.onerror = () => { if (mountedRef.current) setSpeakingKey((k) => (k === key ? null : k)); };
    setSpeakingKey(key);
    window.speechSynthesis.speak(utterance);
  }

  function toggleMic() {
    if (listening) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try { rec?.stop(); } catch { /* déjà arrêté */ }
      setListening(false);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setNotice('La dictée vocale n’est pas disponible dans ce navigateur. Vous pouvez écrire votre message ci-dessous.');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'fr-FR';
      rec.interimResults = false;
      /* Identité de session : après un changement de vue, stopVoice a
         invalidé la référence et ces callbacks deviennent inertes */
      rec.onresult = (event: any) => {
        if (recognitionRef.current !== rec || !mountedRef.current) return;
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) setInput((prev) => (prev ? prev.trimEnd() + ' ' + transcript : transcript));
      };
      rec.onend = () => {
        if (recognitionRef.current === rec && mountedRef.current) setListening(false);
      };
      rec.onerror = () => {
        if (recognitionRef.current !== rec || !mountedRef.current) return;
        recognitionRef.current = null;
        setListening(false);
        setNotice('La dictée vocale a été interrompue. Réessayez ou écrivez votre message.');
      };
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
      setNotice(null);
    } catch {
      setListening(false);
      setNotice('La dictée vocale n’est pas disponible dans ce navigateur.');
    }
  }

  const iconBtn =
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition duration-300 hover:bg-[var(--surface)] hover:text-[var(--text)] active:scale-95';

  const NAV: { id: Section | 'new'; label: string; icon: typeof SquarePen }[] = [
    { id: 'new', label: 'Nouveau chat', icon: SquarePen },
    { id: 'library', label: 'Bibliothèque', icon: LayoutGrid },
    { id: 'images', label: 'Images', icon: ImageIcon },
    { id: 'scheduled', label: 'Programmé', icon: Clock },
    { id: 'customize', label: 'Personnaliser', icon: SlidersHorizontal },
    { id: 'videos', label: 'Vidéos', icon: Video },
    { id: 'create', label: 'Créer', icon: Shapes },
  ];

  /* Menu contextuel d’une conversation, partagé sidebar + bibliothèque */
  function convContextMenu(conv: Conv) {
    const itemCls = 'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition hover:bg-[var(--surface)]';
    return (
      <>
        <button type="button" aria-label="Fermer le menu" onClick={() => setConvMenuId(null)} className="fixed inset-0 z-20 cursor-default" />
        <div role="menu" aria-label={`Actions pour ${conv.title}`} className="pop-in-down pop-shadow thin-scroll absolute right-1 top-[calc(100%+2px)] z-30 max-h-[70dvh] w-[224px] overflow-y-auto rounded-2xl bg-[var(--panel)] p-1.5">
          <button type="button" role="menuitem" onClick={() => { setConvMenuId(null); setInlineRenameId(conv.id); setInlineRenameDraft(conv.title); }} className={itemCls}>
            <Pencil size={14} className="text-[var(--muted)]" /> Renommer
          </button>
          <button type="button" role="menuitem" onClick={() => duplicateConv(conv)} className={itemCls}>
            <Copy size={14} className="text-[var(--muted)]" /> Dupliquer
          </button>
          <button type="button" role="menuitem" onClick={() => updateConv(conv, { pinned: !conv.pinned }, conv.pinned ? 'Conversation désépinglée.' : 'Conversation épinglée.')} className={itemCls}>
            <Pin size={14} className="text-[var(--muted)]" /> {conv.pinned ? 'Désépingler' : 'Épingler'}
          </button>
          <button type="button" role="menuitem" onClick={() => updateConv(conv, { archived: !conv.archived }, conv.archived ? 'Conversation désarchivée.' : 'Conversation archivée.')} className={itemCls}>
            {conv.archived ? <ArchiveRestore size={14} className="text-[var(--muted)]" /> : <Archive size={14} className="text-[var(--muted)]" />}
            {conv.archived ? 'Désarchiver' : 'Archiver'}
          </button>
          <p className="flex items-center gap-2 px-2.5 pb-1 pt-2.5 text-[11.5px] font-medium uppercase tracking-wide text-[var(--faint)]">
            <FolderInput size={13} /> Déplacer vers
          </p>
          <button type="button" role="menuitem" aria-current={!conv.folderId || undefined} onClick={() => moveConvToFolder(conv, null)} className={itemCls}>
            <span className="min-w-0 flex-1 truncate">Hors dossier</span>
            {!conv.folderId && <Check size={14} className="shrink-0 text-[var(--accent)]" />}
          </button>
          {folders.map((folder) => (
            <button key={folder.id} type="button" role="menuitem" aria-current={conv.folderId === folder.id || undefined}
              onClick={() => moveConvToFolder(conv, folder.id)} className={itemCls}>
              <Folder size={14} className="shrink-0 text-[#7c5cff]" />
              <span className="min-w-0 flex-1 truncate">{folder.name}</span>
              {conv.folderId === folder.id && <Check size={14} className="shrink-0 text-[var(--accent)]" />}
            </button>
          ))}
          {folders.length === 0 && (
            <p className="px-2.5 py-1.5 text-[12.5px] leading-snug text-[var(--faint)]">Aucun dossier : créez-en un dans le panneau latéral.</p>
          )}
          <div className="mt-1 border-t border-[var(--border)] pt-1">
            <button type="button" role="menuitem" onClick={() => { setConvMenuId(null); downloadText(`${safeFileName(conv.title)}.json`, JSON.stringify({ app: 'Syva', version: 11, exportedAt: new Date().toISOString(), folders: folders.filter((f) => f.id === conv.folderId).map((f) => ({ id: f.id, name: f.name })), conversation: { title: conv.title, pinned: !!conv.pinned, archived: !!conv.archived, folderId: conv.folderId || null, messages: conv.messages } }, null, 2), 'application/json'); toast('Conversation exportée en JSON.'); }} className={itemCls}>
              <Download size={14} className="text-[var(--muted)]" /> Exporter en JSON
            </button>
            <button
              type="button" role="menuitem"
              onClick={() => { setConvMenuId(null); setConfirmBox({ title: 'Mettre à la corbeille ?', body: `« ${conv.title} » ira dans la corbeille, restaurable depuis la Bibliothèque.`, label: 'Corbeille', run: () => { void deleteConv(conv); } }); }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] text-[var(--danger)] transition hover:bg-[var(--danger-soft)]"
            >
              <Trash2 size={14} /> Supprimer
            </button>
          </div>
        </div>
      </>
    );
  }

  function convRow(conv: Conv) {
    if (inlineRenameId === conv.id) {
      return (
        <div key={conv.id} className="px-1 py-0.5">
          <input
            autoFocus
            value={inlineRenameDraft}
            onChange={(e) => setInlineRenameDraft(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              const title = inlineRenameDraft.trim();
              setInlineRenameId(null);
              if (title && title !== conv.title) {
                void updateConv(conv, { title }, 'Conversation renommée.');
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') { setInlineRenameDraft(conv.title); setInlineRenameId(null); }
            }}
            aria-label={`Renommer ${conv.title}`}
            className="w-full rounded-xl bg-[var(--panel)] px-2.5 py-[7px] text-[13.5px] ring-1 ring-[#7c5cff]/50"
          />
        </div>
      );
    }
    return (
      <div key={conv.id} className="group relative">
        <button
          type="button"
          draggable
          title="Glisser vers un dossier, ou menu ⋯ pour déplacer"
          onDragStart={(e) => {
            e.dataTransfer.setData('text/syva-conv', conv.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => setDragOverKey(null)}
          onClick={() => openConversation(conv.id)}
          onDoubleClick={() => { setInlineRenameId(conv.id); setInlineRenameDraft(conv.title); }}
          className={`flex w-full cursor-grab items-center gap-2 rounded-xl py-[7px] pl-2.5 pr-8 text-left text-[13.5px] transition hover:bg-[var(--surface)] active:cursor-grabbing ${
            section === 'chat' && activeId === conv.id ? 'bg-[var(--surface)] font-medium' : ''
          }`}
        >
          {conv.pinned && <Pin size={12} className="shrink-0 text-[#7c5cff]" fill="currentColor" />}
          {conv.archived && <Archive size={12} className="shrink-0 text-[var(--faint)]" />}
          <span className="truncate">{conv.title}</span>
        </button>
        <button
          type="button"
          aria-label={`Options pour ${conv.title}`}
          aria-expanded={convMenuId === conv.id}
          onClick={() => setConvMenuId((id) => (id === conv.id ? null : conv.id))}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--faint)] opacity-0 transition hover:bg-[var(--panel)] hover:text-[var(--text)] focus:opacity-100 group-hover:opacity-100 max-md:opacity-60"
        >
          <MoreHorizontal size={15} />
        </button>
        {convMenuId === conv.id && convContextMenu(conv)}
      </div>
    );
  }

  function sidebarBody() {
    return (
      <div className="flex h-full flex-col px-4 pb-4 pt-5">
        <div className="flex items-center gap-3 px-2">
          <span className="glass-chip flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
            <img src={logoUrl} alt="" className="syva-logo h-7 w-7 shrink-0 object-contain" />
          </span>
          <span className="text-[19px] font-medium tracking-tight">Syva <span className="text-[12px] font-normal text-[var(--faint)]">11</span></span>
          <span className="ml-auto flex items-center">
            <button
              type="button" aria-label="Rechercher une conversation"
              onClick={() => { setSearchOpen(true); setSidebarOpen(false); }}
              className={iconBtn}
            >
              <Search size={17} />
            </button>
            <button
              type="button" aria-label="Replier le panneau"
              onClick={() => { setCollapsed(true); setSidebarOpen(false); }}
              className={`${iconBtn} transition-transform duration-300 hover:-rotate-12`}
            >
              <PanelLeft size={17} />
            </button>
          </span>
        </div>

        <nav className="mt-7 space-y-1" aria-label="Menu Syva">
          {NAV.map((item) => {
            const isActive =
              item.id === 'new' ? isHome : section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => (item.id === 'new' ? newChat() : goSection(item.id as Section))}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm transition-all duration-300 hover:translate-x-0.5 ${
                  isActive
                    ? 'bg-[var(--surface)] font-medium text-[var(--text)]'
                    : 'text-[var(--text)] hover:bg-[var(--surface)]'
                }`}
              >
                <item.icon size={16} className="shrink-0 text-[var(--muted)]" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="thin-scroll mt-6 min-h-0 flex-1 overflow-y-auto pb-2">
          {sorted.some((c) => c.pinned && !c.archived) && (
            <>
              <p className="px-2.5 text-[13px] text-[var(--faint)]">Épinglées</p>
              <div className="mt-1">{sorted.filter((c) => c.pinned && !c.archived).map(convRow)}</div>
            </>
          )}

          {/* Dossiers Syva 9 : créer, renommer, supprimer, glisser-déposer */}
          <div className="mt-5 flex items-center px-2.5">
            <p className="text-[13px] text-[var(--faint)]">Dossiers</p>
            <button
              type="button"
              aria-label="Créer un dossier"
              title="Créer un dossier"
              onClick={() => { setCreatingFolder(true); setFolderDraft(''); }}
              className="ml-auto rounded-full p-1 text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]"
            >
              <FolderPlus size={15} />
            </button>
          </div>
          {creatingFolder && (
            <div className="msg-in px-1 pt-1">
              <input
                autoFocus
                value={folderDraft}
                onChange={(e) => setFolderDraft(e.target.value)}
                onBlur={() => { if (folderDraft.trim()) createFolder(folderDraft); else setCreatingFolder(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') { setFolderDraft(''); setCreatingFolder(false); }
                }}
                placeholder="Nom du dossier"
                aria-label="Nom du nouveau dossier"
                className="w-full rounded-xl bg-[var(--panel)] px-2.5 py-[7px] text-[13.5px] ring-1 ring-[#7c5cff]/50 placeholder:text-[var(--muted)]"
              />
            </div>
          )}
          {folders.length === 0 && !creatingFolder && (
            <button
              type="button"
              onClick={() => { setCreatingFolder(true); setFolderDraft(''); }}
              className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-left text-[13.5px] text-[var(--muted)] transition hover:bg-[var(--surface)]"
            >
              <FolderPlus size={15} className="shrink-0" /> Nouveau dossier
            </button>
          )}
          {folders.map((folder) => {
            const inside = sorted.filter((c) => c.folderId === folder.id && !c.archived);
            const isOpen = !!openFolders[folder.id];
            return (
              <div key={folder.id} className="relative">
                {renamingFolderId === folder.id ? (
                  <div className="px-1 py-0.5">
                    <input
                      autoFocus
                      value={folderRenameDraft}
                      onChange={(e) => setFolderRenameDraft(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      onBlur={() => renameFolder(folder, folderRenameDraft)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
                        if (e.key === 'Escape') setRenamingFolderId(null);
                      }}
                      aria-label={`Renommer le dossier ${folder.name}`}
                      className="w-full rounded-xl bg-[var(--panel)] px-2.5 py-[7px] text-[13.5px] ring-1 ring-[#7c5cff]/50"
                    />
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOverKey(folder.id); }}
                    onDragLeave={() => setDragOverKey((k) => (k === folder.id ? null : k))}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverKey(null);
                      const convId = e.dataTransfer.getData('text/syva-conv');
                      const conv = conversationsRef.current.find((c) => c.id === convId);
                      if (conv) moveConvToFolder(conv, folder.id);
                    }}
                    className={`group/folder relative rounded-xl transition ${dragOverKey === folder.id ? 'bg-[var(--pro-bg)] ring-1 ring-[#7c5cff]/60' : ''}`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFolders((prev) => ({ ...prev, [folder.id]: !isOpen }))}
                      onDoubleClick={() => { setRenamingFolderId(folder.id); setFolderRenameDraft(folder.name); }}
                      className="flex w-full items-center gap-1.5 rounded-xl py-[7px] pl-1.5 pr-8 text-left text-[13.5px] font-medium transition hover:bg-[var(--surface)]"
                    >
                      <ChevronRight size={14} className={`shrink-0 text-[var(--faint)] transition-transform duration-300 ${isOpen ? 'rotate-90' : ''}`} />
                      {isOpen
                        ? <FolderOpen size={15} className="shrink-0 text-[#7c5cff]" />
                        : <Folder size={15} className="shrink-0 text-[#7c5cff]" />}
                      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                      <span className="shrink-0 text-[11.5px] font-normal text-[var(--faint)]">{inside.length}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Options du dossier ${folder.name}`}
                      aria-expanded={folderMenuId === folder.id}
                      onClick={() => setFolderMenuId((id) => (id === folder.id ? null : folder.id))}
                      className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--faint)] opacity-0 transition hover:bg-[var(--panel)] hover:text-[var(--text)] focus:opacity-100 group-hover/folder:opacity-100 max-md:opacity-60"
                    >
                      <MoreHorizontal size={15} />
                    </button>
                  </div>
                )}
                {folderMenuId === folder.id && (
                  <>
                    <button type="button" aria-label="Fermer le menu du dossier" onClick={() => setFolderMenuId(null)} className="fixed inset-0 z-20 cursor-default" />
                    <div role="menu" aria-label={`Actions du dossier ${folder.name}`} className="pop-in-down pop-shadow absolute right-1 top-[calc(100%+2px)] z-30 w-[216px] rounded-2xl bg-[var(--panel)] p-1.5">
                      <button type="button" role="menuitem" onClick={() => { setFolderMenuId(null); setRenamingFolderId(folder.id); setFolderRenameDraft(folder.name); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition hover:bg-[var(--surface)]">
                        <Pencil size={14} className="text-[var(--muted)]" /> Renommer
                      </button>
                      <button type="button" role="menuitem"
                        onClick={() => { setFolderMenuId(null); setLibFolderFilter(folder.id); setLibFilter('all'); goSection('library'); }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition hover:bg-[var(--surface)]">
                        <LayoutGrid size={14} className="text-[var(--muted)]" /> Ouvrir dans la Bibliothèque
                      </button>
                      <button type="button" role="menuitem"
                        onClick={() => {
                          setFolderMenuId(null);
                          setConfirmBox({
                            title: 'Supprimer ce dossier ?',
                            body: inside.length
                              ? `« ${folder.name} » sera supprimé. Ses ${inside.length} conversation${inside.length > 1 ? 's ne seront pas supprimées : elles reviendront' : ' ne sera pas supprimée : elle reviendra'} hors dossier.`
                              : `« ${folder.name} » (vide) sera supprimé.`,
                            label: 'Supprimer le dossier',
                            run: () => { void deleteFolder(folder); },
                          });
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] text-[var(--danger)] transition hover:bg-[var(--danger-soft)]">
                        <Trash2 size={14} /> Supprimer le dossier
                      </button>
                    </div>
                  </>
                )}
                {isOpen && (
                  <div className="msg-in ml-4 border-l border-[var(--border)] pl-1.5">
                    {inside.length === 0
                      ? <p className="px-2.5 py-1.5 text-[12.5px] text-[var(--faint)]">Vide — glissez une conversation ici.</p>
                      : inside.map(convRow)}
                  </div>
                )}
              </div>
            );
          })}

          <p
            onDragOver={(e) => { e.preventDefault(); setDragOverKey('none'); }}
            onDragLeave={() => setDragOverKey((k) => (k === 'none' ? null : k))}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverKey(null);
              const convId = e.dataTransfer.getData('text/syva-conv');
              const conv = conversationsRef.current.find((c) => c.id === convId);
              if (conv) moveConvToFolder(conv, null);
            }}
            className={`mt-4 rounded-xl px-2.5 py-1 text-[13px] text-[var(--faint)] transition ${dragOverKey === 'none' ? 'bg-[var(--pro-bg)] ring-1 ring-[#7c5cff]/60' : ''}`}
          >
            Récentes <span className="text-[11.5px]">(hors dossier)</span>
          </p>
          {sorted.filter((c) => !c.archived && !c.folderId).length === 0 ? (
            <p className="px-2.5 py-1.5 text-[13px] text-[var(--muted)]">
              {sorted.length === 0
                ? loadState === 'loading' ? 'Chargement de l’historique…'
                  : loadState === 'error' ? 'Historique non chargé (erreur de stockage, voir le message ci-dessus).'
                  : 'Aucune conversation.'
                : 'Tout est rangé dans des dossiers.'}
            </p>
          ) : (
            <div className="mt-1">{sorted.filter((c) => !c.archived && !c.pinned && !c.folderId).slice(0, 14).map(convRow)}</div>
          )}
          {sorted.some((c) => c.archived) && (
            <>
              <button
                type="button"
                aria-expanded={showArchived}
                onClick={() => setShowArchived((s) => !s)}
                className="mt-3 flex w-full items-center gap-1.5 rounded-full px-2.5 py-1.5 text-left text-[13px] text-[var(--faint)] transition hover:bg-[var(--surface)]"
              >
                <Archive size={13} /> Archivées ({sorted.filter((c) => c.archived).length})
                <ChevronDown size={13} className={`transition-transform ${showArchived ? 'rotate-180' : ''}`} />
              </button>
              {showArchived && <div className="mt-1">{sorted.filter((c) => c.archived).map(convRow)}</div>}
            </>
          )}

          <p className="mt-5 px-2.5 text-[13px] text-[var(--faint)]">Notebooks</p>
          {notebooks.length > 2 && (
            <input
              value={nbQuery}
              onChange={(e) => setNbQuery(e.target.value)}
              placeholder="Rechercher un notebook"
              aria-label="Rechercher un notebook"
              className="mx-1 mt-1.5 w-[calc(100%-8px)] rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] placeholder:text-[var(--muted)]"
            />
          )}
          <button
            type="button"
            onClick={createNotebook}
            className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-left text-[13.5px] transition hover:bg-[var(--surface)]"
          >
            <Plus size={16} className="shrink-0 text-[var(--muted)]" />
            Nouveau notebook
          </button>
          {notebooks
            .filter((nb) => !nbQuery.trim() || (nb.title + ' ' + nb.notes).toLowerCase().includes(nbQuery.trim().toLowerCase()))
            .map((nb) => (
            <div key={nb.id} className="group relative">
              <button
                type="button"
                onClick={() => openNb(nb)}
                className={`flex w-full items-center gap-2.5 truncate rounded-xl py-[7px] pl-2.5 pr-8 text-left text-[13.5px] transition hover:bg-[var(--surface)] ${
                  section === 'notebook' && openNotebookId === nb.id ? 'bg-[var(--surface)] font-medium' : ''
                }`}
              >
                <NotebookPen size={15} className="shrink-0 text-[var(--muted)]" />
                <span className="truncate">{nb.title}</span>
              </button>
              <button
                type="button"
                aria-label={`Supprimer le notebook ${nb.title}`}
                onClick={() => setConfirmBox({ title: 'Supprimer ce notebook ?', body: `« ${nb.title} » et ses notes seront définitivement supprimés.`, label: 'Supprimer', run: () => { void deleteNotebook(nb); } })}
                className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--faint)] opacity-0 transition hover:bg-[var(--panel)] hover:text-[var(--danger)] focus:opacity-100 group-hover:opacity-100 max-md:opacity-60"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2.5 px-2 pt-2">
          <button
            type="button"
            aria-label="Personnaliser mon prénom"
            onClick={() => { setNameDraft(firstName === 'Vous' ? '' : firstName); goSection('customize'); }}
            className="flex min-w-0 items-center gap-2.5 rounded-full pr-2 transition hover:bg-[var(--surface)]"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--surface)] ring-1 ring-[var(--border)]">
              <img src={logoUrl} alt="" className="syva-logo h-5 w-5 object-contain" />
            </span>
            <span className="truncate text-[13.5px] font-medium">{firstName}</span>
          </button>
          <button
            type="button" aria-label="Paramètres"
            onClick={() => { setSettingsOpen(true); setSidebarOpen(false); }}
            className={`${iconBtn} ml-auto`}
          >
            <Settings size={17} />
          </button>
        </div>
      </div>
    );
  }

  function composer() {
    const mq = modelQuery.trim().toLowerCase();
    const noModelResult = !!mq
      && !MODELS.some((m) => (m.name + ' ' + m.cat + ' ' + m.desc).toLowerCase().includes(mq))
      && !MODES.some((m) => m.name.toLowerCase().includes(mq))
      && !LEVELS.some((l) => l.name.toLowerCase().includes(mq));
    return (
      <div className="relative w-full">
        {plusOpen && (
          <>
            <button type="button" aria-label="Fermer les actions" onClick={() => setPlusOpen(false)} className="fixed inset-0 z-10 cursor-default" />
            <div className="pop-in pop-shadow absolute bottom-[calc(100%+8px)] left-0 z-20 w-[248px] max-w-[calc(100vw-24px)] rounded-3xl bg-[var(--panel)] p-2">
              {PLUS_ACTIONS.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  onClick={() => {
                    setInput(a.prefix);
                    setPlusOpen(false);
                    window.setTimeout(() => textareaRef.current?.focus(), 40);
                  }}
                  className="block w-full rounded-2xl px-3 py-2.5 text-left text-[15px] transition hover:bg-[var(--surface)]"
                >
                  {a.label}
                </button>
              ))}
              <div className="border-t border-[var(--border)] px-3 pb-1.5 pt-2.5">
                <p className="flex items-center gap-2 text-[13px] font-medium">
                  <Paperclip size={14} className="text-[var(--muted)]" /> Mentionner un fichier (nom seulement, contenu non lu)
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-[var(--faint)]">
                  L’envoi de fichiers (TXT, PDF, DOCX, CSV, JSON, images) n’est pas encore disponible :
                  aucun fichier n’est envoyé, lu ni aperçu. Seul son nom est mentionné, et Syva ne prétendra
                  pas l’avoir analysé. Pour travailler sur un texte, collez-le directement dans le message.
                </p>
                <div className="mt-2 flex gap-1.5">
                  <input
                    value={attachName}
                    onChange={(e) => setAttachName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && attachName.trim() && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        setAttachments((prev) => prev.includes(attachName.trim()) ? prev : [...prev, attachName.trim()]);
                        setAttachName('');
                        setPlusOpen(false);
                        window.setTimeout(() => textareaRef.current?.focus(), 40);
                      }
                    }}
                    placeholder="rapport.pdf, photo.png…"
                    aria-label="Nom de la pièce jointe"
                    className="min-w-0 flex-1 rounded-full bg-[var(--surface)] px-3 py-2 text-[13.5px] placeholder:text-[var(--muted)]"
                  />
                  <button
                    type="button"
                    disabled={!attachName.trim()}
                    onClick={() => {
                      setAttachments((prev) => prev.includes(attachName.trim()) ? prev : [...prev, attachName.trim()]);
                      setAttachName('');
                      setPlusOpen(false);
                      window.setTimeout(() => textareaRef.current?.focus(), 40);
                    }}
                    className="btn-solid shrink-0 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition disabled:opacity-30"
                  >
                    Ajouter
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
        {modelOpen && (
          <>
            <button type="button" aria-label="Fermer le choix du modèle" onClick={() => setModelOpen(false)} className="fixed inset-0 z-10 cursor-default" />
            <div className="pop-in-right pop-shadow thin-scroll absolute bottom-[calc(100%+8px)] right-0 z-20 max-h-[70dvh] w-[320px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-3xl bg-[var(--panel)] p-2">
              <p className="px-3 pb-1 pt-2 text-[12px] leading-snug text-[var(--faint)]">
                Options de démonstration : aucun modèle n’est connecté, les réponses sont simulées.
              </p>
              <div className="field-pill mx-1 mb-1 flex items-center gap-2 rounded-full bg-[var(--surface)] px-3 py-2">
                <Search size={15} className="shrink-0 text-[var(--muted)]" />
                <input
                  value={modelQuery}
                  onChange={(e) => setModelQuery(e.target.value)}
                  placeholder="Rechercher un modèle, un mode…"
                  aria-label="Rechercher un modèle ou un mode"
                  className="min-w-0 flex-1 bg-transparent text-[14px] placeholder:text-[var(--muted)]"
                />
              </div>
              {noModelResult && (
                <p className="px-3 py-3 text-[13.5px] text-[var(--muted)]">Aucun modèle, mode ou niveau ne correspond.</p>
              )}
              <p className="px-3 pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Mode</p>
              <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                {MODES.filter((m) => !modelQuery.trim() || m.name.toLowerCase().includes(modelQuery.trim().toLowerCase())).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    title={m.desc}
                    aria-pressed={mode === m.id}
                    onClick={() => { setMode(m.id); toast(`Mode ${m.name} activé.`); }}
                    className={`rounded-full px-3 py-1.5 text-[13.5px] font-medium transition ${mode === m.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
              <p className="px-3 pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Niveau</p>
              <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                {LEVELS.filter((l) => !modelQuery.trim() || l.name.toLowerCase().includes(modelQuery.trim().toLowerCase())).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    title={l.desc}
                    aria-pressed={level === l.id}
                    onClick={() => { setLevel(l.id); toast(`Niveau ${l.name} activé.`); }}
                    className={`rounded-full px-3 py-1.5 text-[13.5px] font-medium transition ${level === l.id ? 'bg-[var(--violet-solid)] text-white' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                  >
                    {l.name}
                  </button>
                ))}
              </div>
              {recentModels.length > 0 && !modelQuery.trim() && (
                <>
                  <p className="px-3 pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Récemment utilisés</p>
                  <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                    {recentModels.map((id) => {
                      const m = MODELS.find((x) => x.id === id);
                      if (!m) return null;
                      return (
                        <button key={id} type="button" aria-pressed={model === id}
                          onClick={() => { selectModel(id); setModelOpen(false); }}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition ${model === id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}>
                          <img src={logoUrl} alt="" className="syva-logo h-3.5 w-3.5 object-contain" /> {m.name}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <p className="px-3 pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Modèles (simulés)</p>
              {MODELS
                .filter((m) => !modelQuery.trim() || (m.name + ' ' + m.cat + ' ' + m.desc).toLowerCase().includes(modelQuery.trim().toLowerCase()))
                .sort((a, b) => Number(favModels.includes(b.id)) - Number(favModels.includes(a.id)))
                .map((m) => (
                <div key={m.id} className={`flex items-start rounded-2xl transition hover:bg-[var(--surface)] ${m.id === model ? 'bg-[var(--surface)]' : ''}`}>
                  <button
                    type="button"
                    onClick={() => { selectModel(m.id); setModelOpen(false); toast(`${m.name} sélectionné (démo).`); }}
                    className="flex min-w-0 flex-1 items-start gap-3 px-3 py-2.5 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">
                        {m.name} <span className="text-[12px] font-normal text-[var(--faint)]">· {m.cat}</span>
                      </span>
                      <span className="block text-[13px] leading-snug text-[var(--muted)]">{m.desc}</span>
                    </span>
                    {m.id === model && <Check size={17} className="mt-1 shrink-0 text-[var(--accent)]" />}
                  </button>
                  <button
                    type="button"
                    aria-label={favModels.includes(m.id) ? `Retirer ${m.name} des favoris` : `Ajouter ${m.name} aux favoris`}
                    aria-pressed={favModels.includes(m.id)}
                    onClick={() => setFavModels((prev) => prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id])}
                    className={`mr-1.5 mt-2 shrink-0 rounded-full p-1.5 transition hover:bg-[var(--panel)] ${favModels.includes(m.id) ? 'text-amber-500' : 'text-[var(--faint)]'}`}
                  >
                    <Star size={16} fill={favModels.includes(m.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="composer-shell field-pill rounded-[34px] bg-[var(--panel)] p-2.5">
        {attachments.length > 0 && (
          <div className="px-2 pb-1.5 pt-1">
            <AttachmentChips names={attachments} onRemove={(name) => setAttachments((prev) => prev.filter((a) => a !== name))} />
          </div>
        )}
        <div className="flex items-end gap-1">
          <button
            type="button"
            title="Plus d’actions"
            aria-label="Plus d’actions"
            aria-expanded={plusOpen}
            onClick={() => { setPlusOpen((o) => !o); setModelOpen(false); }}
            className={`${iconBtn} h-10 w-10 ${plusOpen ? 'rotate-45 bg-[var(--surface)] text-[var(--text)]' : ''} transition-transform`}
          >
            <Plus size={21} />
          </button>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              /* isComposing : Entrée valide le caractère IME, elle n’envoie pas */
              if (e.key === 'Enter' && !e.shiftKey && enterToSend && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            placeholder="Demandez à Syva"
            aria-label="Votre message pour Syva"
            className="composer-input thin-scroll max-h-40 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-[16px] leading-relaxed placeholder:text-[var(--muted)]"
          />
          <button
            type="button"
            aria-expanded={modelOpen}
            aria-label={`Modèle : ${activeModel.name}. Changer de modèle`}
            onClick={() => { setModelOpen((o) => !o); setPlusOpen(false); }}
            className="flex h-10 shrink-0 items-center gap-1 rounded-full px-2 text-[13.5px] text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]"
          >
            <span className="hidden min-[480px]:inline">Syva&nbsp;</span>{activeModel.short}
            <ChevronDown size={15} className={`transition-transform ${modelOpen ? 'rotate-180' : ''}`} />
          </button>
          <button
            type="button"
            aria-label={listening ? 'Arrêter la dictée vocale' : 'Dicter un message'}
            onClick={toggleMic}
            className={`${iconBtn} h-10 w-10 ${listening ? 'listening' : ''}`}
          >
            <Mic size={19} />
          </button>
          {busy ? (
            <button
              type="button"
              aria-label="Arrêter la réponse"
              onClick={stopStreaming}
              className="msg-in flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] transition hover:bg-[var(--surface-hover)]"
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              title="Envoyer (Entrée)"
              aria-label="Envoyer le message"
              aria-hidden={!input.trim() && attachments.length === 0}
              tabIndex={input.trim() || attachments.length ? 0 : -1}
              disabled={!input.trim() && attachments.length === 0}
              onClick={() => send(input)}
              className={`send-btn btn-solid flex h-10 shrink-0 items-center justify-center overflow-hidden rounded-full ${
                input.trim() || attachments.length
                  ? 'ml-0.5 w-10 scale-100 opacity-100'
                  : 'pointer-events-none ml-0 w-0 scale-50 opacity-0'
              }`}
            >
              <ArrowUp size={19} strokeWidth={2.4} className="shrink-0" />
            </button>
          )}
        </div>
        </div>
      </div>
    );
  }

  function noticeBar() {
    if (!notice && !listening) return null;
    return (
      <div className="w-full">
        {listening && (
          <p className="msg-in mb-2 flex items-center gap-2 px-2 text-sm text-[var(--muted)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--danger)]" />
            Je vous écoute… parlez, puis touchez le micro pour arrêter.
          </p>
        )}
        {notice && (
          <div className="msg-in mb-2 flex items-start gap-2 rounded-2xl bg-[var(--warn-bg)] px-4 py-3 text-sm leading-snug text-[var(--warn-text)]">
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{notice}</span>
            <button type="button" aria-label="Fermer le message" onClick={() => setNotice(null)} className="shrink-0 rounded-full p-0.5 hover:bg-black/5">
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    );
  }

  function promptRows(prompts: string[], icon: typeof Sparkles) {
    const Icon = icon;
    return (
      <div className="mt-4">
        {prompts.map((text) => (
          <button
            key={text}
            type="button"
            onClick={() => send(text)}
            className="flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left text-[15px] leading-snug transition hover:bg-[var(--surface)]"
          >
            <Icon size={17} className="mt-0.5 shrink-0 text-[var(--muted)]" />
            <span className="[overflow-wrap:anywhere]">{text}</span>
          </button>
        ))}
      </div>
    );
  }

  function sectionBody() {
    if (section === 'library') {
      const q = libQuery.trim().toLowerCase();
      let items = (libFilter === 'trash' ? trashedConvs : sorted).filter((c) => {
        if (libFilter === 'recent' && c.archived) return false;
        if (libFilter === 'pinned' && !c.pinned) return false;
        if (libFilter === 'archived' && !c.archived) return false;
        if (libFilter === 'fav' && !c.pinned && !c.messages.some((m) => m.fav)) return false;
        if (libFolderFilter === 'none' && c.folderId) return false;
        if (libFolderFilter !== 'all' && libFolderFilter !== 'none' && c.folderId !== libFolderFilter) return false;
        if (q && !(c.title + ' ' + c.messages.map((m) => m.text).join(' ')).toLowerCase().includes(q)) return false;
        return true;
      });
      items = [...items].sort((a, b) =>
        libSort === 'old' ? a.updatedAt - b.updatedAt
        : libSort === 'title' ? a.title.localeCompare(b.title, 'fr')
        : b.updatedAt - a.updatedAt);
      const favMsgs = sorted.flatMap((c) =>
        c.messages.map((m, i) => ({ conv: c, msg: m, idx: i })).filter((x) => x.msg.fav));
      const filters: { id: typeof libFilter; label: string }[] = [
        { id: 'all', label: 'Toutes' }, { id: 'recent', label: 'Récentes' },
        { id: 'fav', label: 'Favorites' }, { id: 'pinned', label: 'Épinglées' },
        { id: 'archived', label: 'Archivées' },
        { id: 'trash', label: `Corbeille (${trashedConvs.length})` },
      ];
      const shownItems = items.slice(0, libLimit);
      return (
        <div className="mx-auto w-full max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
          <h1 className="text-[clamp(1.7rem,5vw,2.2rem)] font-light tracking-tight">Bibliothèque</h1>
          <p className="mt-2 text-[14px] text-[var(--muted)]" aria-live="polite">
            {sorted.length} conversation{sorted.length > 1 ? 's' : ''} ·{' '}
            {sorted.reduce((n, c) => n + c.messages.length, 0)} messages ·{' '}
            {sorted.reduce((n, c) => n + c.messages.filter((m) => m.fav).length, 0)} favoris ·{' '}
            {folders.length} dossier{folders.length > 1 ? 's' : ''} ·{' '}
            {notebooks.length} notebooks · {scheduled.length} rappels · {trashedConvs.length} en corbeille
            {historySaved === false ? ' · stockage non confirmé (aperçu)' : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button type="button"
              onClick={exportBackup}
              className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium transition hover:bg-[var(--surface-hover)]">
              <Download size={14} /> Exporter tout (JSON Syva 11)
            </button>
            <button type="button" aria-expanded={importOpen} onClick={() => setImportOpen((o) => !o)}
              className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium transition hover:bg-[var(--surface-hover)]">
              Importer une sauvegarde
            </button>
            {trashedConvs.length > 0 && (
              <button type="button"
                onClick={() => setConfirmBox({ title: 'Vider la corbeille ?', body: `${trashedConvs.length} conversation${trashedConvs.length > 1 ? 's seront définitivement supprimées' : ' sera définitivement supprimée'}, sans restauration possible.`, label: 'Vider la corbeille', run: () => { void emptyTrash(); } })}
                className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)]">
                <Trash2 size={14} /> Vider la corbeille ({trashedConvs.length})
              </button>
            )}
          </div>
          {importOpen && (
            <div className="mt-3 rounded-3xl border border-[var(--border)] p-4">
              <label htmlFor="import-json" className="text-sm font-medium">Collez une sauvegarde JSON Syva</label>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
                Format accepté : l’export JSON de Syva (conversations, dossiers, notebooks, tâches, paramètres ;
                les anciennes sauvegardes restent acceptées). Les identifiants sont recréés, les associations
                (dossiers) remappées, les doublons ignorés, et rien d’existant n’est écrasé.
                L’aperçu ci-dessous valide le fichier avant tout enregistrement.
              </p>
              <textarea id="import-json" value={importText} onChange={(e) => setImportText(e.target.value)}
                rows={5} placeholder='{"app":"Syva","version":11,"conversations":[…]}'
                className="mt-2 w-full resize-y rounded-2xl bg-[var(--surface)] p-3 font-mono text-[12.5px]" />
              {importText.trim() && (() => {
                const preview = importPreview(importText);
                return 'error' in preview ? (
                  <p role="alert" className="mt-2 rounded-2xl bg-[var(--warn-bg)] px-3.5 py-2.5 text-[13px] text-[var(--warn-text)]">
                    Validation : {preview.error} Rien ne sera importé.
                  </p>
                ) : (
                  <div className="mt-2 rounded-2xl bg-[var(--surface)] px-3.5 py-2.5 text-[13px] leading-relaxed" aria-live="polite">
                    <p className="font-medium">Aperçu avant import</p>
                    <p className="text-[var(--muted)]">
                      {preview.conversations} conversation{preview.conversations > 1 ? 's' : ''} ({preview.convDuplicates} doublon{preview.convDuplicates > 1 ? 's' : ''}/invalide{preview.convDuplicates > 1 ? 's' : ''} ignoré{preview.convDuplicates > 1 ? 's' : ''}) ·{' '}
                      {preview.folders} dossier{preview.folders > 1 ? 's' : ''} ({preview.foldersReused} déjà présent{preview.foldersReused > 1 ? 's' : ''}, réutilisé{preview.foldersReused > 1 ? 's' : ''}) ·{' '}
                      {preview.notebooks} notebook{preview.notebooks > 1 ? 's' : ''} ({preview.nbDuplicates} ignoré{preview.nbDuplicates > 1 ? 's' : ''}) ·{' '}
                      {preview.scheduled} tâche{preview.scheduled > 1 ? 's' : ''} ({preview.schedDuplicates} ignorée{preview.schedDuplicates > 1 ? 's' : ''})
                      {preview.attachments ? ` · ${preview.attachments} pièce(s) jointe(s) par nom seulement, contenu non inclus` : ''}
                      {preview.hasSettings ? ' · paramètres présents' : ''}
                    </p>
                    {preview.hasSettings && (
                      <label className="mt-1.5 flex items-start gap-2">
                        <input type="checkbox" checked={importApplySettings} onChange={(e) => setImportApplySettings(e.target.checked)} className="mt-0.5" />
                        <span>Appliquer aussi les paramètres importés (remplace mes préférences actuelles)</span>
                      </label>
                    )}
                  </div>
                );
              })()}
              <button type="button" disabled={!importText.trim() || importBusy || 'error' in importPreview(importText)}
                onClick={() => { void importBackup(); }}
                className="btn-solid mt-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-30">
                {importBusy ? 'Import en cours…' : 'Importer (sans écraser l’existant)'}
              </button>
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <div className="field-pill flex min-w-[200px] flex-1 items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2.5">
              <Search size={16} className="shrink-0 text-[var(--muted)]" />
              <input
                value={libQuery}
                onChange={(e) => setLibQuery(e.target.value)}
                placeholder="Rechercher dans les conversations"
                aria-label="Rechercher dans la bibliothèque"
                className="min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-[var(--muted)]"
              />
            </div>
            <select
              value={libSort}
              onChange={(e) => setLibSort(e.target.value as typeof libSort)}
              aria-label="Trier les conversations"
              className="rounded-full border border-[var(--border)] bg-transparent px-3 py-2.5 text-[14px]"
            >
              <option value="recent">Plus récentes</option>
              <option value="old">Plus anciennes</option>
              <option value="title">Titre (A → Z)</option>
            </select>
            <button
              type="button"
              aria-label={libGrid ? 'Afficher en liste' : 'Afficher en grille'}
              aria-pressed={libGrid}
              onClick={() => setLibGrid((g) => !g)}
              className={iconBtn}
            >
              {libGrid ? <LayoutList size={18} /> : <LayoutGrid size={18} />}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={libFilter === f.id}
                onClick={() => setLibFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${libFilter === f.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {/* Filtre par dossier + création sans quitter la Bibliothèque */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Filtrer par dossier">
            <span className="flex items-center gap-1 px-1 text-[12.5px] text-[var(--faint)]">
              <Folder size={13} /> Dossier :
            </span>
            {[{ id: 'all', label: 'Tous' }, { id: 'none', label: 'Hors dossier' },
              ...folders.map((f) => ({ id: f.id, label: `${f.name} (${sorted.filter((c) => c.folderId === f.id).length})` })),
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                aria-pressed={libFolderFilter === chip.id}
                onClick={() => setLibFolderFilter(chip.id)}
                className={`max-w-full truncate rounded-full px-3 py-1.5 text-[13px] font-medium transition ${libFolderFilter === chip.id ? 'bg-[var(--violet-solid)] text-white' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
              >
                {chip.label}
              </button>
            ))}
            {creatingFolder ? (
              <input
                autoFocus
                value={folderDraft}
                onChange={(e) => setFolderDraft(e.target.value)}
                onBlur={() => { if (folderDraft.trim()) createFolder(folderDraft); else setCreatingFolder(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') { setFolderDraft(''); setCreatingFolder(false); }
                }}
                placeholder="Nom du dossier"
                aria-label="Nom du nouveau dossier"
                className="w-[170px] rounded-full bg-[var(--panel)] px-3.5 py-1.5 text-[13.5px] ring-1 ring-[#7c5cff]/50 placeholder:text-[var(--muted)]"
              />
            ) : (
              <button
                type="button"
                onClick={() => { setCreatingFolder(true); setFolderDraft(''); }}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]"
              >
                <FolderPlus size={14} /> Nouveau dossier
              </button>
            )}
          </div>
          {q && (
            <p aria-live="polite" className="mt-3 text-[13px] text-[var(--muted)]">
              {items.length} résultat{items.length > 1 ? 's' : ''} pour « {libQuery.trim()} » dans les titres et les messages.
            </p>
          )}
          {items.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={libSelectMode}
                onClick={() => { setLibSelectMode((m) => !m); setLibSelected([]); }}
                className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${libSelectMode ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
              >
                {libSelectMode ? 'Terminer' : 'Sélectionner'}
              </button>
              {libSelectMode && (
                <>
                  <button
                    type="button"
                    onClick={() => setLibSelected(items.map((c) => c.id))}
                    className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium transition hover:bg-[var(--surface-hover)]"
                  >
                    Tout sélectionner
                  </button>
                  <span aria-live="polite" className="px-1 text-[13px] text-[var(--muted)]">
                    {libSelected.length} sélectionnée{libSelected.length > 1 ? 's' : ''}
                  </span>
                  <button
                    type="button"
                    disabled={libSelected.length === 0}
                    onClick={() => {
                      const targets = libSelected
                        .map((id) => conversations.find((c) => c.id === id))
                        .filter(Boolean) as Conv[];
                      void Promise.all(targets.map((conv) => updateConv(conv, { archived: true })))
                        .then((results) => {
                          if (results.every(Boolean)) toast('Conversations archivées.');
                        });
                      setLibSelected([]);
                      setLibSelectMode(false);
                    }}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium transition hover:bg-[var(--surface-hover)] disabled:opacity-40"
                  >
                    <Archive size={14} /> Archiver
                  </button>
                  <button
                    type="button"
                    disabled={libSelected.length === 0}
                    onClick={() => setConfirmBox({
                      title: `Mettre ${libSelected.length} conversation${libSelected.length > 1 ? 's' : ''} à la corbeille ?`,
                      body: 'Les conversations sélectionnées iront dans la corbeille, restaurables depuis la Bibliothèque.',
                      label: 'Corbeille',
                      run: () => {
                        const targets = libSelected
                          .map((id) => conversations.find((c) => c.id === id))
                          .filter(Boolean) as Conv[];
                        void Promise.all(targets.map((conv) => deleteConv(conv, { silent: true })))
                          .then((results) => {
                            const done = results.filter(Boolean).length;
                            if (done > 0) {
                              toast(`${done} conversation${done > 1 ? 's déplacées' : ' déplacée'} dans la corbeille.`);
                            }
                          });
                        setLibSelected([]);
                        setLibSelectMode(false);
                      },
                    })}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-[13.5px] font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)] disabled:opacity-40"
                  >
                    <Trash2 size={14} /> Supprimer
                  </button>
                </>
              )}
            </div>
          )}
          {items.length === 0 ? (
            <p className="mt-8 text-[15px] text-[var(--muted)]">
              {sorted.length === 0
                ? loadState === 'loading' ? 'Chargement de l’historique…'
                  : loadState === 'error' ? 'Historique non chargé : le stockage n’a pas répondu. Ce n’est pas un historique vide confirmé — utilisez « Réessayer » ci-dessus.'
                  : 'Aucune conversation pour le moment.'
                : 'Rien ne correspond à ce filtre.'}
            </p>
          ) : (
            <ul className={libGrid ? 'mt-6 grid gap-3 sm:grid-cols-2' : 'mt-4'}>
              {shownItems.map((conv) => (
                <li
                  key={conv.id}
                  className={`group relative ${libGrid ? 'rounded-3xl border border-[var(--border)] p-2' : ''}`}
                >
                  {inlineRenameId === conv.id && (
                    <div className="px-2 pb-1 pt-2">
                      <input
                        autoFocus
                        value={inlineRenameDraft}
                        onChange={(e) => setInlineRenameDraft(e.target.value)}
                        onFocus={(e) => e.target.select()}
                        onBlur={() => {
                          const title = inlineRenameDraft.trim();
                          setInlineRenameId(null);
                          if (title && title !== conv.title) void updateConv(conv, { title }, 'Conversation renommée.');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur();
                          if (e.key === 'Escape') setInlineRenameId(null);
                        }}
                        aria-label={`Renommer ${conv.title}`}
                        className="w-full rounded-full bg-[var(--panel)] px-4 py-2 text-[14.5px] ring-1 ring-[#7c5cff]/50"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    aria-pressed={libSelectMode ? libSelected.includes(conv.id) : undefined}
                    onClick={() => {
                      if (libSelectMode) {
                        setLibSelected((prev) => prev.includes(conv.id) ? prev.filter((x) => x !== conv.id) : [...prev, conv.id]);
                      } else {
                        openConversation(conv.id);
                      }
                    }}
                    draggable={!libSelectMode}
                    onDragStart={(e) => { e.dataTransfer.setData('text/syva-conv', conv.id); e.dataTransfer.effectAllowed = 'move'; }}
                    onDragEnd={() => setDragOverKey(null)}
                    className={`flex w-full items-start gap-3 rounded-2xl py-3 pl-3 pr-[132px] text-left transition hover:bg-[var(--surface)] ${libSelectMode && libSelected.includes(conv.id) ? 'bg-[var(--surface)] ring-1 ring-[#7c5cff]/50' : ''}`}
                  >
                    {libSelectMode ? (
                      <span aria-hidden="true" className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full ring-1 ${libSelected.includes(conv.id) ? 'bg-[#7c5cff] text-white ring-[#7c5cff]' : 'text-transparent ring-[var(--faint)]'}`}>
                        <Check size={12} strokeWidth={3} />
                      </span>
                    ) : (
                      <BookOpen size={17} className="mt-0.5 shrink-0 text-[var(--muted)]" />
                    )}
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[15px] font-medium">
                        {conv.pinned && <Pin size={12} className="shrink-0 text-[#7c5cff]" fill="currentColor" />}
                        <span className="truncate">{conv.title}</span>
                        {conv.archived && <Archive size={13} className="shrink-0 text-[var(--faint)]" />}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-[var(--muted)] [overflow-wrap:anywhere]">
                        {q
                          ? highlightQuery(
                              (conv.messages.find((m) => m.text.toLowerCase().includes(q))?.text
                                || conv.messages[conv.messages.length - 1]?.text || '').replace(/[*#`>]/g, ''),
                              q,
                            )
                          : conv.messages[conv.messages.length - 1]?.text.replace(/[*#`>]/g, '').slice(0, 140)}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-[var(--faint)]">
                        <span>
                          {conv.messages.length} message{conv.messages.length > 1 ? 's' : ''} ·{' '}
                          {new Date(conv.updatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                        </span>
                        {conv.folderId && folders.some((f) => f.id === conv.folderId) && (
                          <span className="flex max-w-[180px] items-center gap-1 rounded-full bg-[var(--pro-bg)] px-2 py-0.5 font-medium text-[var(--pro-text)]">
                            <Folder size={11} className="shrink-0" />
                            <span className="truncate">{folders.find((f) => f.id === conv.folderId)?.name}</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                  <span className="absolute right-2 top-3 flex gap-0.5">
                    {conv.trashed && (
                      <button type="button" aria-label={`Restaurer ${conv.title}`}
                        onClick={() => updateConv(conv, { trashed: false, deletedAt: undefined }, 'Conversation restaurée.')}
                        className="rounded-full p-1.5 text-[var(--accent)] transition hover:bg-[var(--panel)]">
                        <ArchiveRestore size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={conv.pinned ? `Désépingler ${conv.title}` : `Épingler ${conv.title}`}
                      onClick={() => updateConv(conv, { pinned: !conv.pinned }, conv.pinned ? 'Conversation désépinglée.' : 'Conversation épinglée.')}
                      className={`rounded-full p-1.5 transition hover:bg-[var(--panel)] ${conv.pinned ? 'text-[var(--violet)]' : 'text-[var(--faint)] opacity-0 hover:text-[var(--text)] focus:opacity-100 group-hover:opacity-100 max-md:opacity-60'}`}
                    >
                      <Pin size={15} fill={conv.pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      aria-label={conv.archived ? `Désarchiver ${conv.title}` : `Archiver ${conv.title}`}
                      onClick={() => updateConv(conv, { archived: !conv.archived }, conv.archived ? 'Conversation désarchivée.' : 'Conversation archivée.')}
                      className="rounded-full p-1.5 text-[var(--faint)] opacity-0 transition hover:bg-[var(--panel)] hover:text-[var(--text)] focus:opacity-100 group-hover:opacity-100 max-md:opacity-60"
                    >
                      {conv.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    </button>
                    {!conv.trashed && (
                      <button
                        type="button"
                        aria-label={`Options pour ${conv.title} (renommer, dupliquer, déplacer…)`}
                        aria-expanded={convMenuId === conv.id}
                        onClick={() => setConvMenuId((id) => (id === conv.id ? null : conv.id))}
                        className="rounded-full p-1.5 text-[var(--faint)] transition hover:bg-[var(--panel)] hover:text-[var(--text)]"
                      >
                        <MoreHorizontal size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={conv.trashed ? `Supprimer définitivement ${conv.title}` : `Mettre ${conv.title} à la corbeille`}
                      onClick={() => conv.trashed
                        ? setConfirmBox({ title: 'Supprimer définitivement ?', body: `« ${conv.title} » sera définitivement supprimée, sans restauration possible.`, label: 'Supprimer définitivement', run: () => { void permanentlyDeleteConv(conv); } })
                        : setConfirmBox({ title: 'Mettre à la corbeille ?', body: `« ${conv.title} » ira dans la corbeille, restaurable depuis la Bibliothèque.`, label: 'Corbeille', run: () => { void deleteConv(conv); } })}
                      className="rounded-full p-1.5 text-[var(--faint)] opacity-0 transition hover:bg-[var(--panel)] hover:text-[var(--danger)] focus:opacity-100 group-hover:opacity-100 max-md:opacity-60"
                    >
                      <Trash2 size={15} />
                    </button>
                  </span>
                  {convMenuId === conv.id && !conv.trashed && convContextMenu(conv)}
                </li>
              ))}
            </ul>
          )}
          {items.length > libLimit && (
            <button type="button" onClick={() => setLibLimit((n) => n + 20)}
              className="mt-4 rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--surface-hover)]">
              Afficher plus ({items.length - libLimit} restantes)
            </button>
          )}
          {favMsgs.length > 0 && libFilter !== 'trash' && (
            <>
              <h2 className="mt-10 flex items-center gap-2 text-[17px] font-medium">
                <Star size={17} className="text-amber-500" fill="currentColor" /> Messages favoris
              </h2>
              <ul className="mt-3">
                {favMsgs.map(({ conv, msg, idx }) => (
                  <li key={`${conv.id}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => openConversation(conv.id)}
                      className="block w-full rounded-2xl px-3 py-3 text-left transition hover:bg-[var(--surface)]"
                    >
                      <span className="line-clamp-2 block text-[14.5px] leading-snug [overflow-wrap:anywhere]">
                        {msg.text.replace(/[*#`>]/g, '')}
                      </span>
                      <span className="mt-1 block text-[12.5px] text-[var(--faint)]">dans « {conv.title} »</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      );
    }
    if (section === 'images' || section === 'videos') {
      const isImg = section === 'images';
      const desc = isImg ? imgDesc : vidDesc;
      const setDesc = isImg ? setImgDesc : setVidDesc;
      const format = isImg ? imgFormat : vidFormat;
      const setFormat = isImg ? setImgFormat : setVidFormat;
      const formats = isImg
        ? ['Carré 1:1', 'Portrait 4:5', 'Paysage 16:9', 'Fond d’écran 9:19']
        : ['Vertical 9:16', 'Carré 1:1', 'Horizontal 16:9'];
      const history = sorted.flatMap((c) =>
        c.messages
          .filter((m) => m.role === 'user' && (isImg
            ? /(image|logo|dessin|illustration|fond d’écran|fond d'écran|affiche)/i.test(m.text)
            : /(vidéo|video|scénario|tournage)/i.test(m.text)))
          .map((m) => ({ conv: c, text: m.text }))).slice(0, 6);
      return (
        <div className="mx-auto w-full max-w-[720px] px-5 pb-16 pt-10 sm:px-8">
          <h1 className="text-[clamp(1.7rem,5vw,2.2rem)] font-light tracking-tight">{isImg ? 'Images' : 'Vidéos'}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--muted)]">
            {isImg
              ? 'Interface de démonstration : aucun générateur d’images n’est connecté. Syva prépare une description précise, prête à utiliser ailleurs.'
              : 'Interface de démonstration : aucun générateur vidéo n’est connecté. Syva prépare le scénario et le plan de tournage.'}
          </p>
          <div className="mt-6 rounded-[28px] border border-[var(--border)] p-4">
            <label className="text-sm font-medium" htmlFor="creative-desc">
              {isImg ? 'Décrivez l’image souhaitée' : 'Décrivez la vidéo souhaitée'}
            </label>
            <textarea
              id="creative-desc"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={3}
              placeholder={isImg ? 'Deux croissants de verre bleu-violet sur fond blanc…' : 'Présenter un café de quartier en 30 secondes…'}
              className="mt-2 w-full resize-y rounded-2xl bg-[var(--surface)] p-3.5 text-[15px] leading-relaxed placeholder:text-[var(--muted)]"
            />
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {formats.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={format === f}
                  onClick={() => setFormat(f)}
                  className={`rounded-full px-3 py-1.5 text-[13.5px] font-medium transition ${format === f ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                >
                  {f}
                </button>
              ))}
              {!isImg && ['15 s', '30 s', '60 s'].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={vidDuration === d}
                  onClick={() => setVidDuration(d)}
                  className={`rounded-full px-3 py-1.5 text-[13.5px] font-medium transition ${vidDuration === d ? 'bg-[#7c5cff] text-white' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                >
                  {d}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!desc.trim() || busy}
              onClick={() => send(isImg
                ? `Crée une image (description prête à générer, format ${format}) : ${desc.trim()}`
                : `Écris le scénario d’une vidéo de ${vidDuration}, format ${format} : ${desc.trim()}`)}
              className="btn-solid mt-4 rounded-full px-5 py-2.5 text-[15px] font-medium transition disabled:opacity-30"
            >
              {isImg ? 'Préparer la description' : 'Préparer le scénario'}
            </button>
          </div>

          <h2 className="mt-9 text-[17px] font-medium">Idées de départ</h2>
          {promptRows(isImg ? IMAGE_PROMPTS : VIDEO_PROMPTS, isImg ? ImageIcon : Video)}

          <h2 className="mt-9 text-[17px] font-medium">Résultats disponibles</h2>
          {isImg ? (
            <div className="mt-3 flex items-center gap-4 rounded-3xl border border-[var(--border)] p-4">
              <img src={logoUrl} alt="Logo Syva, deux croissants de verre bleu-violet" className="syva-logo ml-1.5 h-16 w-16 shrink-0 object-contain" />
              <div className="min-w-0">
                <p className="text-[15px] font-medium">Identité visuelle Syva</p>
                <p className="text-[13.5px] leading-relaxed text-[var(--muted)]">
                  La seule image réellement disponible ici. Aucune image générée n’est affichée tant qu’aucun service n’est connecté.
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[15px] text-[var(--muted)]">Aucune vidéo générée : seuls les scénarios préparés dans le chat existent.</p>
          )}

          {history.length > 0 && (
            <>
              <h2 className="mt-9 text-[17px] font-medium">Historique des demandes</h2>
              <ul className="mt-2">
                {history.map((h, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => openConversation(h.conv.id)}
                      className="block w-full truncate rounded-2xl px-3 py-2.5 text-left text-[14.5px] transition hover:bg-[var(--surface)]"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      );
    }
    if (section === 'create') {
      const templates: { icon: typeof FileText; name: string; desc: string; notes: string }[] = [
        { icon: FileText, name: 'Document', desc: 'Texte structuré avec titres et sections', notes: '# Titre du document\n\n## Introduction\n\n## Développement\n\n- Point 1\n- Point 2\n\n## Conclusion\n' },
        { icon: ClipboardList, name: 'Plan', desc: 'Objectif, étapes, délais, critères', notes: 'Objectif :\n\nÉtapes :\n1. \n2. \n3. \n\nDélais :\nCritères de réussite :\n' },
        { icon: Table, name: 'Tableau', desc: 'Comparaison en colonnes', notes: '| Critère | Option A | Option B |\n| --- | --- | --- |\n|  |  |  |\n' },
        { icon: Presentation, name: 'Présentation', desc: 'Plan de diapositives', notes: 'Diapositive 1 — Titre\nDiapositive 2 — Problème\nDiapositive 3 — Solution\nDiapositive 4 — Preuves\nDiapositive 5 — Appel à l’action\n' },
        { icon: FilePlus2, name: 'Fiche', desc: 'Résumé d’une page, points clés', notes: 'Sujet :\n\nPoints clés :\n- \n- \n- \n\nÀ retenir :\n' },
      ];
      return (
        <div className="mx-auto w-full max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
          <h1 className="text-[clamp(1.7rem,5vw,2.2rem)] font-light tracking-tight">Créer</h1>
          <p className="mt-2 text-[15px] text-[var(--muted)]">Chaque modèle crée un notebook modifiable, enregistré dans vos notebooks.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {templates.map((t) => (
              <button
                key={t.name}
                type="button"
                onClick={async () => {
                  flushNotebook();
                  const nb: Notebook = { id: uid(), title: `${t.name} sans titre`, notes: t.notes, updatedAt: Date.now() };
                  setNotebooks((prev) => [nb, ...prev]);
                  setOpenNotebookId(nb.id);
                  setNbTitle(nb.title);
                  setNbNotes(nb.notes);
                  setNbSavedMsg(null);
                  setNbSaveState('idle');
                  setSection('notebook');
                  enqueueAux(async () => {
                    try {
                      const created = await api('records.create', {
                        collection: 'syva_notebooks',
                        value: { clientId: nb.id, title: nb.title, notes: nb.notes, updatedAt: nb.updatedAt },
                        idempotency_key: `syva-nb-${nb.id}`,
                      });
                      if (created?.id) {
                        auxRecordIdsRef.current.set(nb.id, created.id);
                        if (deletedIdsRef.current.has(nb.id)) {
                          await api('records.delete', { collection: 'syva_notebooks', id: created.id }).catch(() => {});
                        } else if (mountedRef.current) {
                          setNotebooks((prev) => prev.map((n) => (n.id === nb.id ? { ...n, recordId: created.id } : n)));
                          toast(`${t.name} créé dans vos notebooks.`);
                        }
                      }
                    } catch {
                      if (mountedRef.current) {
                        setNotice('Création visible dans cette session, mais son enregistrement a échoué : elle risque de ne pas être retrouvée après rechargement.');
                      }
                    }
                  });
                }}
                className="flex items-start gap-3.5 rounded-3xl border border-[var(--border)] p-4 text-left transition hover:-translate-y-0.5 hover:bg-[var(--surface)]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface)]">
                  <t.icon size={18} className="text-[#7c5cff]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t.name}</span>
                  <span className="block text-[13.5px] leading-snug text-[var(--muted)]">{t.desc}</span>
                </span>
              </button>
            ))}
          </div>
          {notebooks.length > 0 && (
            <>
              <h2 className="mt-10 text-[17px] font-medium">Vos créations récentes</h2>
              <ul className="mt-2">
                {notebooks.slice(0, 6).map((nb) => (
                  <li key={nb.id}>
                    <button
                      type="button"
                      onClick={() => openNb(nb)}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] transition hover:bg-[var(--surface)]"
                    >
                      <NotebookPen size={16} className="shrink-0 text-[var(--muted)]" />
                      <span className="truncate">{nb.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      );
    }
    if (section === 'scheduled') {
      return (
        <div className="mx-auto w-full max-w-[720px] px-5 pb-16 pt-10 sm:px-8">
          <h1 className="text-[clamp(1.7rem,5vw,2.2rem)] font-light tracking-tight">Programmé</h1>
          <p role="note" className="mt-3 flex items-start gap-2.5 rounded-2xl bg-[var(--warn-bg)] px-4 py-3 text-[14.5px] font-medium leading-snug text-[var(--warn-text)]">
            <CalendarClock size={18} className="mt-0.5 shrink-0" />
            <span>
              Enregistrées uniquement : sans moteur d’exécution externe, ces tâches
              <strong> ne s’exécutent pas automatiquement</strong> en arrière-plan, même à l’heure indiquée.
              {'Notification' in window
                ? ' Les notifications du navigateur existent, mais Syva n’a aucun mécanisme pour les déclencher à l’heure dite : aucune ne sera envoyée.'
                : ' Ce navigateur ne propose pas de notifications.'}
              {' '}Une tâche dont la date est passée est marquée « En retard », jamais « exécutée ».
            </span>
          </p>
          <div className="mt-6 rounded-[28px] border border-[var(--border)] p-4">
            <input
              value={schedText}
              onChange={(e) => setSchedText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addScheduled(); }}
              placeholder="Nom de la tâche : que doit faire Syva ?"
              aria-label="Nom de la tâche programmée"
              className="w-full rounded-full border border-[var(--border)] bg-transparent px-4 py-2.5 text-[15px] placeholder:text-[var(--muted)]"
            />
            <textarea
              value={schedDesc}
              onChange={(e) => setSchedDesc(e.target.value)}
              rows={2}
              placeholder="Objectif (optionnel) : précisez le résultat attendu"
              aria-label="Objectif de la tâche"
              className="mt-2 w-full resize-y rounded-3xl border border-[var(--border)] bg-transparent px-4 py-2.5 text-[15px] placeholder:text-[var(--muted)]"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                aria-label="Date de la tâche"
                className="rounded-full border border-[var(--border)] bg-transparent px-3.5 py-2.5 text-[14.5px]"
              />
              <input
                type="time"
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                aria-label="Heure de la tâche"
                className="rounded-full border border-[var(--border)] bg-transparent px-3.5 py-2.5 text-[14.5px]"
              />
              <select value={schedRepeat} onChange={(e) => setSchedRepeat(e.target.value as RepeatId)}
                aria-label="Répétition du rappel"
                className="rounded-full border border-[var(--border)] bg-transparent px-3.5 py-2.5 text-[14.5px]">
                <option value="none">Sans répétition</option>
                <option value="daily">Chaque jour</option>
                <option value="weekly">Chaque semaine</option>
                <option value="monthly">Chaque mois</option>
              </select>
              {!schedDate && (
                <input
                  value={schedWhen}
                  onChange={(e) => setSchedWhen(e.target.value)}
                  aria-label="Quand, en texte libre"
                  className="w-[160px] rounded-full border border-[var(--border)] bg-transparent px-4 py-2.5 text-[14.5px]"
                />
              )}
              <span className="ml-auto flex gap-2">
                {editingSchedId && (
                  <button
                    type="button"
                    onClick={() => { setEditingSchedId(null); setSchedText(''); setSchedDesc(''); }}
                    className="rounded-full px-4 py-2.5 text-[14.5px] font-medium transition hover:bg-[var(--surface)]"
                  >
                    Annuler
                  </button>
                )}
                <button
                  type="button"
                  onClick={addScheduled}
                  disabled={!schedText.trim()}
                  className="btn-solid rounded-full px-5 py-2.5 text-[15px] font-medium transition disabled:opacity-30"
                >
                  {editingSchedId ? 'Enregistrer' : 'Programmer'}
                </button>
              </span>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-1.5">
            {([['all', 'Toutes'], ['pending', 'En attente'], ['done', 'Terminées'], ['disabled', 'Désactivées'], ['upcoming', 'À venir'], ['past', 'Date passée'], ['late', 'En retard']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={schedFilter === id}
                onClick={() => setSchedFilter(id)}
                className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${schedFilter === id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}>
                {label}
              </button>
            ))}
          </div>
          {scheduled.length === 0 ? (
            <p className="mt-8 text-[15px] text-[var(--muted)]">{loadState === 'error' ? 'Tâches non chargées (erreur de stockage) : ce n’est pas une liste vide confirmée.' : loadState === 'loading' ? 'Chargement des tâches…' : 'Rien de programmé pour le moment.'}</p>
          ) : (
            <ul className="mt-4">
              {[...scheduled]
                .filter((item) => {
                  const at = item.date ? new Date(`${item.date}T${item.time || '09:00'}`).getTime() : null;
                  const late = at !== null && scheduledStatus(item) === 'pending' && at < Date.now();
                  if (schedFilter === 'all') return true;
                  if (schedFilter === 'pending' || schedFilter === 'done' || schedFilter === 'disabled') return scheduledStatus(item) === schedFilter;
                  if (schedFilter === 'active') return item.enabled !== false;
                  if (schedFilter === 'upcoming') return at === null || at >= Date.now();
                  if (schedFilter === 'past') return at !== null && at < Date.now();
                  return late;
                })
                .sort((a, b) => `${a.date || '9999'}${a.time || ''}`.localeCompare(`${b.date || '9999'}${b.time || ''}`))
                .map((item) => (
                <li key={item.id} className={`group flex items-center gap-3 rounded-2xl px-3 py-3 transition hover:bg-[var(--surface)] ${scheduledStatus(item) !== 'pending' ? 'opacity-60' : ''}`}>
                  <CalendarClock size={17} className="shrink-0 text-[var(--muted)]" />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] [overflow-wrap:anywhere] ${scheduledStatus(item) === 'done' ? 'line-through' : ''}`}>{item.text}</span>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${scheduledStatus(item) === 'done' ? 'bg-[var(--pro-bg)] text-[var(--pro-text)]' : scheduledStatus(item) === 'disabled' ? 'bg-[var(--surface)] text-[var(--muted)]' : 'bg-[var(--warn-bg)] text-[var(--warn-text)]'}`}>
                      {scheduledStatus(item) === 'done' ? 'Terminée (marquée manuellement)' : scheduledStatus(item) === 'disabled' ? 'Désactivée' : 'En attente — enregistrée, non exécutée'}
                    </span>
                    {item.desc && <span className="block text-[13.5px] text-[var(--muted)] [overflow-wrap:anywhere]">{item.desc}</span>}
                    <span className="block text-[13px] text-[var(--muted)]">
                      {item.when}
                      {item.repeat && item.repeat !== 'none' ? ` · ${{ daily: 'chaque jour', weekly: 'chaque semaine', monthly: 'chaque mois' }[item.repeat]}` : ''}
                      {item.tz ? ` · ${item.tz}` : ''}
                      {item.date && scheduledStatus(item) === 'pending' && new Date(`${item.date}T${item.time || '09:00'}`).getTime() < Date.now()
                        ? ' · En retard (non exécutée)' : ''}
                    </span>
                    {item.history && item.history.length > 0 && (
                      <span className="block text-[12px] text-[var(--faint)]">{item.history[item.history.length - 1]}</span>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={scheduledStatus(item) === 'done' ? `Remettre en attente ${item.text}` : `Marquer terminée manuellement ${item.text}`}
                    title={scheduledStatus(item) === 'done' ? 'Remettre en attente' : 'Marquer terminée (manuel, Syva n’exécute rien)'}
                    onClick={() => toggleDoneScheduled(item)}
                    className={`shrink-0 rounded-full p-1.5 transition hover:bg-[var(--panel)] ${scheduledStatus(item) === 'done' ? 'text-[var(--accent)]' : 'text-[var(--faint)] hover:text-[var(--text)]'}`}
                  >
                    {scheduledStatus(item) === 'done' ? <RotateCcw size={15} /> : <Check size={15} />}
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.enabled !== false}
                    aria-label={item.enabled === false ? `Activer la tâche ${item.text}` : `Désactiver la tâche ${item.text}`}
                    onClick={() => toggleScheduled(item)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${item.enabled === false ? 'bg-[var(--surface-hover)]' : 'bg-[#7c5cff]'}`}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${item.enabled === false ? 'left-0.5' : 'left-[22px]'}`} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Modifier la tâche ${item.text}`}
                    onClick={() => editScheduled(item)}
                    className="shrink-0 rounded-full p-1.5 text-[var(--faint)] transition hover:bg-[var(--panel)] hover:text-[var(--text)]"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer la tâche ${item.text}`}
                    onClick={() => setConfirmBox({ title: 'Supprimer cette tâche ?', body: `« ${item.text} » sera définitivement supprimée.`, label: 'Supprimer', run: () => { void deleteScheduled(item); } })}
                    className="shrink-0 rounded-full p-1.5 text-[var(--faint)] transition hover:bg-[var(--panel)] hover:text-[var(--danger)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }
    if (section === 'customize') {
      return (
        <div className="mx-auto w-full max-w-[720px] px-5 pb-16 pt-10 sm:px-8">
          <h1 className="text-[clamp(1.7rem,5vw,2.2rem)] font-light tracking-tight">Personnaliser</h1>
          <p className="mt-8 text-sm font-medium">Votre prénom</p>
          <div className="mt-2 flex gap-2">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Votre prénom"
              aria-label="Votre prénom"
              className="min-w-0 flex-1 rounded-full border border-[var(--border)] px-4 py-2.5 text-[15px] placeholder:text-[var(--muted)]"
            />
            <button
              type="button"
              onClick={() => { setFirstName(nameDraft.trim() || 'Vous'); toast('Prénom enregistré.'); }}
              className="btn-solid shrink-0 rounded-full px-5 py-2.5 text-[15px] font-medium"
            >
              Enregistrer
            </button>
          </div>
          <p className="mt-8 text-sm font-medium">Apparence</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {([
              { id: 'light' as ThemeId, label: 'Clair', icon: Sun },
              { id: 'dark' as ThemeId, label: 'Sombre', icon: Moon },
              { id: 'system' as ThemeId, label: 'Système', icon: Monitor },
            ]).map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={theme === t.id}
                onClick={() => { setTheme(t.id); toast(`Thème ${t.label.toLowerCase()} appliqué.`); }}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition ${theme === t.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
              >
                <t.icon size={15} /> {t.label}
              </button>
            ))}
          </div>
          <p className="mt-8 text-sm font-medium">Mode et niveau par défaut</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.desc}
                aria-pressed={mode === m.id}
                onClick={() => setMode(m.id)}
                className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${mode === m.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
              >
                {m.name}
              </button>
            ))}
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                title={l.desc}
                aria-pressed={level === l.id}
                onClick={() => setLevel(l.id)}
                className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${level === l.id ? 'bg-[var(--violet-solid)] text-white' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
              >
                {l.name}
              </button>
            ))}
          </div>
          <p className="mt-8 text-sm font-medium">Modèle par défaut</p>
          <div className="mt-2">
            {MODELS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => selectModel(m.id)}
                className={`flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-[var(--surface)] ${m.id === model ? 'bg-[var(--surface)]' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium">{m.name}</span>
                  <span className="block text-[13px] text-[var(--muted)]">{m.desc}</span>
                </span>
                {m.id === model && <Check size={17} className="mt-1 shrink-0 text-[var(--accent)]" />}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (section === 'notebook') {
      return (
        <div className="mx-auto w-full max-w-[720px] px-5 pb-16 pt-10 sm:px-8">
          <h1 className="sr-only">{nbTitle || 'Notebook'}</h1>
          <input
            value={nbTitle}
            onChange={(e) => setNbTitle(e.target.value)}
            placeholder="Titre du notebook"
            aria-label="Titre du notebook"
            className="w-full bg-transparent text-[clamp(1.7rem,5vw,2.2rem)] font-light tracking-tight placeholder:text-[var(--faint)]"
          />
          <textarea
            value={nbNotes}
            onChange={(e) => setNbNotes(e.target.value)}
            placeholder="Écrivez vos notes ici…"
            aria-label="Notes du notebook"
            rows={12}
            className="mt-5 w-full resize-y rounded-3xl border border-[var(--border)] p-4 text-[15px] leading-relaxed placeholder:text-[var(--muted)]"
          />
          {nbNotes.length > 12000 && (
            <p role="status" className="mt-2 flex items-start gap-2 rounded-2xl bg-[var(--warn-bg)] px-4 py-3 text-sm leading-snug text-[var(--warn-text)]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              Notebook très long ({nbNotes.length.toLocaleString('fr-FR')} caractères) : il approche la limite d’un enregistrement et sa sauvegarde peut échouer. Pensez à le répartir en plusieurs notebooks.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => saveNotebook()}
              disabled={nbSaveState === 'saving'}
              className="btn-solid rounded-full px-5 py-2.5 text-[15px] font-medium transition disabled:opacity-40"
            >
              {nbSaveState === 'saving' ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <span aria-live="polite" className="text-sm text-[var(--muted)]">
              {nbSaveState === 'saving' ? 'Sauvegarde en cours…'
                : nbSaveState === 'saved' ? 'Sauvegardé'
                : nbSaveState === 'error' ? 'Erreur de sauvegarde (aperçu)'
                : 'Sauvegarde automatique activée'}
            </span>
            <button
              type="button"
              onClick={() => send(`Aide-moi à travailler sur mon notebook « ${nbTitle.trim() || 'Notebook sans titre'} »${nbNotes.trim() ? ` : ${nbNotes.trim().slice(0, 300)}` : ''}`)}
              className="rounded-full px-4 py-2.5 text-[15px] font-medium transition hover:bg-[var(--surface)]"
            >
              En parler avec Syva
            </button>
            {nbSavedMsg && <span className="text-sm text-[var(--muted)]">{nbSavedMsg}</span>}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input value={nbCategory} aria-label="Catégorie du notebook" placeholder="Catégorie (ex. Travail)"
              onChange={(e) => setNbCategory(e.target.value)}
              onBlur={() => { if (openNotebook && nbCategory !== (openNotebook.category || '')) void saveNotebook(true, { ...openNotebook, title: nbTitle.trim() || openNotebook.title, notes: nbNotes, category: nbCategory.trim() }); }}
              className="w-[190px] rounded-full border border-[var(--border)] bg-transparent px-3.5 py-2 text-[13.5px] placeholder:text-[var(--muted)]" />
            <button type="button" aria-pressed={!!openNotebook?.fav}
              onClick={() => { if (openNotebook) void saveNotebook(true, { ...openNotebook, title: nbTitle.trim() || openNotebook.title, notes: nbNotes, category: nbCategory.trim(), fav: !openNotebook.fav }); }}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition hover:bg-[var(--surface)] ${openNotebook?.fav ? 'text-amber-500' : ''}`}>
              <Star size={15} fill={openNotebook?.fav ? 'currentColor' : 'none'} /> Favori
            </button>
            <button type="button"
              onClick={() => {
                const copy: Notebook = { id: uid(), title: `${nbTitle.trim() || 'Notebook'} (copie)`, notes: nbNotes, category: nbCategory.trim(), updatedAt: Date.now() };
                setNotebooks((prev) => [copy, ...prev]);
                void saveNotebook(true, copy);
                toast('Notebook dupliqué.');
              }}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition hover:bg-[var(--surface)]">
              <Copy size={14} /> Dupliquer
            </button>
            {(['txt', 'md'] as const).map((fmt) => (
              <button key={fmt} type="button"
                onClick={() => { downloadText(`${safeFileName(nbTitle || 'notebook')}.${fmt}`, `${fmt === 'md' ? '# ' : ''}${nbTitle || 'Notebook'}\n\n${nbNotes}\n`, fmt === 'md' ? 'text/markdown' : 'text/plain'); toast(`Notebook exporté en ${fmt.toUpperCase()}.`); }}
                className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition hover:bg-[var(--surface)]">
                <Download size={14} /> {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      );
    }
    return null;
  }

  const sq = searchQuery.trim().toLowerCase();
  const searchPool = sorted.filter((c) =>
    searchFilter === 'recent' ? !c.archived
    : searchFilter === 'fav' ? (c.pinned || c.messages.some((m) => m.fav))
    : searchFilter === 'archived' ? c.archived
    : true);
  const searchResults = sq
    ? searchPool.filter((c) => (c.title + ' ' + c.messages.map((m) => m.text).join(' ')).toLowerCase().includes(sq))
    : searchPool;
  const searchNotebooks = sq
    ? notebooks.filter((n) => (n.title + ' ' + n.notes).toLowerCase().includes(sq))
    : notebooks.slice(0, 4);
  const searchMessages = sq
    ? searchPool.flatMap((c) => c.messages
        .filter((m) => m.text.toLowerCase().includes(sq))
        .map((m) => ({ conv: c, text: m.text }))).slice(0, 6)
    : [];
  const searchScheduled = sq
    ? scheduled.filter((s) => (s.text + ' ' + (s.desc || '') + ' ' + s.when).toLowerCase().includes(sq)).slice(0, 6)
    : [];
  /* Bibliothèque : éléments épinglés, archivés, favoris ou en corbeille */
  const searchLibrary = sq
    ? conversations
        .filter((c) => (c.pinned || c.archived || c.trashed || c.messages.some((m) => m.fav))
          && (c.title + ' ' + c.messages.map((m) => m.text).join(' ')).toLowerCase().includes(sq))
        .slice(0, 6)
    : [];
  const openLibraryItem = (conv: Conv) => {
    setLibFilter(conv.trashed ? 'trash' : conv.archived ? 'archived' : conv.pinned ? 'pinned' : 'fav');
    setLibQuery('');
    goSection('library');
    setSearchOpen(false);
    setSearchQuery('');
  };
  /* Liste plate dans l’ordre d’affichage, pour ↑ ↓ + Entrée */
  const searchItems: (() => void)[] = [
    ...searchResults.map((conv) => () => { openConversation(conv.id); setSearchOpen(false); setSearchQuery(''); }),
    ...searchMessages.map((r) => () => { openConversation(r.conv.id); setSearchOpen(false); setSearchQuery(''); }),
    ...searchNotebooks.map((nb) => () => { openNb(nb); setSearchOpen(false); setSearchQuery(''); }),
    ...searchScheduled.map(() => () => { goSection('scheduled'); setSearchOpen(false); setSearchQuery(''); }),
    ...searchLibrary.map((conv) => () => openLibraryItem(conv)),
  ];

  /* Extrait autour du passage trouvé, terme surligné (recherche intelligente) */
  function highlightQuery(text: string, query: string) {
    if (!query) return text.slice(0, 180);
    const idx = text.toLowerCase().indexOf(query);
    if (idx === -1) return text.slice(0, 180);
    const start = Math.max(0, idx - 45);
    const slice = text.slice(start, idx + query.length + 75);
    const rel = idx - start;
    return (
      <>
        {start > 0 ? '…' : ''}{slice.slice(0, rel)}
        <mark>{slice.slice(rel, rel + query.length)}</mark>
        {slice.slice(rel + query.length)}
      </>
    );
  }

  function highlight(text: string) {
    if (!sq) return text;
    const idx = text.toLowerCase().indexOf(sq);
    if (idx === -1) return text;
    const start = Math.max(0, idx - 40);
    const slice = text.slice(start, idx + sq.length + 60);
    const rel = idx - start;
    return (
      <>
        {start > 0 ? '…' : ''}{slice.slice(0, rel)}
        <mark>{slice.slice(rel, rel + sq.length)}</mark>
        {slice.slice(rel + sq.length)}
      </>
    );
  }

  const lastUserIdx = active
    ? active.messages.reduce((acc, m, i) => (m.role === 'user' ? i : acc), -1)
    : -1;

  return (
    <div
      data-safe-area-inset-root
      className={`flex w-full overflow-x-clip bg-[var(--bg)] text-[var(--text)] ${dark ? 'theme-dark' : ''} ${animations ? '' : 'no-anim'} ${density === 'compact' ? 'density-compact' : ''}`}
      style={{ boxSizing: 'border-box', paddingTop: 'var(--safe-area-inset-top)', height: 'var(--app-height, 100dvh)' }}
    >
      {/* Sidebar bureau : largeur animée, le contenu principal glisse avec */}
      <aside
        aria-hidden={collapsed}
        className="sidebar-shell hidden shrink-0 overflow-hidden border-r border-[var(--border)] bg-[var(--sidebar)] md:block"
        style={{ width: collapsed ? 0 : 276 }}
      >
        <div
          className={`sidebar-inner h-full w-[276px] ${
            collapsed ? 'invisible -translate-x-6 opacity-0' : 'open visible translate-x-0 opacity-100'
          }`}
        >
          {sidebarBody()}
        </div>
      </aside>

      {/* Sidebar mobile : tiroir qui glisse, fond qui s’assombrit en fondu */}
      <div
        aria-hidden={!sidebarOpen}
        className={`drawer-wrap fixed inset-0 z-50 overflow-y-auto pb-0 pt-[max(0rem,var(--safe-area-inset-top))] md:hidden ${
          sidebarOpen ? 'open' : ''
        }`}
      >
        <button
          type="button" aria-label="Fermer le menu"
          tabIndex={sidebarOpen ? 0 : -1}
          onClick={() => setSidebarOpen(false)}
          className={`drawer-backdrop absolute inset-0 h-full w-full cursor-default bg-black/40 ${
            sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        />
        <div className="pointer-events-none relative flex min-h-full items-stretch">
          <div
            className={`drawer-panel pointer-events-auto w-[84vw] max-w-[288px] border-r border-[var(--border)] bg-[var(--sidebar)] shadow-xl ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
            style={{ height: 'calc(var(--app-height, 100dvh) - var(--safe-area-inset-top))' }}
          >
            {sidebarBody()}
          </div>
        </div>
      </div>

      {/* Zone principale */}
      <main className={`relative flex min-h-0 min-w-0 flex-1 flex-col ${isHome ? 'halo' : 'halo-soft'}`}>
        <header className="relative z-30 flex shrink-0 items-center gap-1 px-3 py-2.5 sm:px-5">
          <button
            type="button" aria-label="Ouvrir le menu"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
            className={`${iconBtn} transition-transform duration-300 md:hidden ${sidebarOpen ? 'rotate-90' : 'rotate-0'}`}
          >
            <Menu size={20} />
          </button>
          {collapsed && (
            <button
              type="button" aria-label="Déployer le panneau"
              onClick={() => setCollapsed(false)}
              className={`${iconBtn} msg-in hidden transition-transform duration-300 hover:rotate-12 md:flex`}
            >
              <PanelLeft size={18} className="rotate-180" />
            </button>
          )}
          <span className="flex items-center gap-2.5 md:hidden">
            <img src={logoUrl} alt="" className="syva-logo h-6 w-6 object-contain" />
            <span className="text-[17px] font-medium tracking-tight">Syva <span className="text-[12px] font-normal text-[var(--faint)]">11</span></span>
          </span>

          <div className="relative ml-auto flex items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-expanded={topMenu === 'app'}
              onClick={() => setTopMenu((m) => (m === 'app' ? null : 'app'))}
              className="glass-chip flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px]"
            >
              <Download size={16} />
              <span className="hidden min-[520px]:inline">Obtenir l’app</span>
            </button>
            <button
              type="button"
              aria-label="Passer à Pro"
              aria-expanded={topMenu === 'pro'}
              onClick={() => setTopMenu((m) => (m === 'pro' ? null : 'pro'))}
              className="btn-solid flex items-center gap-1.5 rounded-full px-4 py-2 text-[13.5px] font-medium"
            >
              <Sparkles size={14} fill="currentColor" />
              <span className="hidden min-[420px]:inline">Passer à Pro</span>
              <span className="min-[420px]:hidden">Pro</span>
            </button>

            {topMenu && (
              <>
                <button type="button" aria-label="Fermer" onClick={() => setTopMenu(null)} className="fixed inset-0 z-10 cursor-default" />
                <div className="pop-in-down pop-shadow absolute right-0 top-[calc(100%+8px)] z-20 w-[290px] max-w-[calc(100vw-24px)] rounded-3xl bg-[var(--panel)] p-5">
                  {topMenu === 'app' ? (
                    <>
                      <img src={logoUrl} alt="Logo Syva" className="syva-logo ml-1 h-11 w-11 object-contain" />
                      <p className="mt-3 text-[15px] font-medium">Syva, partout avec vous</p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                        Ajoutez cette page à l’écran d’accueil de votre téléphone pour retrouver Syva comme une application.
                      </p>
                      <button
                        type="button"
                        onClick={() => { setTopMenu(null); newChat(); }}
                        className="btn-solid mt-4 w-full rounded-full px-4 py-2.5 text-sm font-medium"
                      >
                        Commencer un chat
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="flex items-center gap-2 text-[15px] font-medium">
                        <Sparkles size={16} className="text-[var(--pro-text)]" fill="currentColor" /> Syva Pro
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                        Des réponses plus détaillées et structurées, pour les sujets qui méritent qu’on s’y attarde.
                      </p>
                      <button
                        type="button"
                        onClick={() => { selectModel('pro'); setTopMenu(null); setNotice(model === 'pro' ? 'Syva Pro est déjà le modèle simulé actif.' : 'Syva Pro (simulation) est activé pour vos prochains messages.'); }}
                        className="mt-4 w-full rounded-full bg-[var(--pro-bg)] px-4 py-2.5 text-sm font-medium text-[var(--pro-text)] transition hover:bg-[var(--pro-bg-hover)]"
                      >
                        {model === 'pro' ? 'Syva Pro est déjà activé' : 'Activer Syva Pro'}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        {loadState !== 'ready' && (
          <div role={loadState === 'error' ? 'alert' : 'status'} className="mx-auto w-full max-w-[820px] shrink-0 px-4 pt-2 sm:px-8">
            <div className={`flex flex-wrap items-center gap-2 rounded-2xl px-4 py-3 text-sm leading-snug ${loadState === 'error' ? 'bg-[var(--warn-bg)] text-[var(--warn-text)]' : 'bg-[var(--surface)] text-[var(--muted)]'}`}>
              <AlertCircle size={17} className="shrink-0" />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {loadState === 'loading'
                  ? 'Chargement de vos données depuis le stockage de la plateforme…'
                  : `Le stockage n’a pas pu être lu (${loadFailures.join(', ')}) : ce qui s’affiche n’est pas forcément vide, vos données enregistrées ne sont pas supprimées. Ce que vous créez maintenant reste à l’écran.`}
              </span>
              {loadState === 'error' && (
                <button type="button" onClick={() => { setLoadState('loading'); setLoadNonce((n) => n + 1); }}
                  className="btn-solid shrink-0 rounded-full px-4 py-2 text-sm font-medium">
                  Réessayer
                </button>
              )}
            </div>
          </div>
        )}
        {loadState === 'ready' && historySaved === false && (
          <div role="alert" className="mx-auto w-full max-w-[820px] shrink-0 px-4 pt-2 sm:px-8">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--warn-bg)] px-4 py-3 text-sm leading-snug text-[var(--warn-text)]">
              <AlertCircle size={17} className="shrink-0" />
              <span className="min-w-0 flex-1">Dernière sauvegarde non confirmée par le stockage : vos données sont à l’écran mais risquent de ne pas être retrouvées après rechargement.</span>
              <button type="button" onClick={() => { void retrySaves(); }}
                className="btn-solid shrink-0 rounded-full px-4 py-2 text-sm font-medium">
                Réessayer l’enregistrement
              </button>
            </div>
          </div>
        )}

        {isHome ? (
          <div className="thin-scroll relative min-h-0 flex-1 overflow-y-auto">
            <span aria-hidden="true" className="ambient-orb glass-float left-[6%] top-[10%] h-44 w-44 max-md:h-28 max-md:w-28" />
            <span aria-hidden="true" className="ambient-orb right-[5%] top-[58%] h-56 w-56 max-md:h-32 max-md:w-32" />
            <div className="relative mx-auto flex min-h-full w-full max-w-[760px] flex-col items-center justify-center px-4 pb-24 pt-10 sm:px-8">
              <span className="glass glass-float fade-in mb-9 flex h-24 w-24 items-center justify-center rounded-full">
                <img src={logoUrl} alt="" className="syva-logo h-14 w-14 object-contain" />
              </span>
              <h1 className="fade-in text-center text-[clamp(2.4rem,6.5vw,3.6rem)] font-light leading-[1.08] tracking-[-0.032em]">
                Par où on commence&nbsp;?
              </h1>
              <div className="fade-in fade-in-1 mt-12 w-full max-w-[720px]">
                {noticeBar()}
                {composer()}
              </div>
              <div className="fade-in fade-in-2 mt-7 flex w-full max-w-[720px] flex-wrap justify-center gap-2.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.text}
                    type="button"
                    onClick={() => send(s.text)}
                    className="glass-chip flex max-w-full items-center gap-2.5 rounded-full px-5 py-3 text-left text-[14.5px] text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    <s.icon size={16} className="shrink-0 text-[var(--muted)]" />
                    <span className="[overflow-wrap:anywhere]">{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : section !== 'chat' ? (
          <div key={section} ref={scrollRef} className="fade-in thin-scroll min-h-0 flex-1 overflow-y-auto">
            {sectionBody()}
          </div>
        ) : (
          <>
            <div ref={scrollRef} onScroll={handleChatScroll} className="thin-scroll min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-[720px] px-5 pb-12 pt-10 sm:px-8">
                <h1 className="sr-only">{active?.title || 'Conversation'}</h1>
                <div className="msg-gap space-y-11">
                  {active?.messages.map((msg, idx) => {
                    const isLast = idx === active.messages.length - 1;
                    const streaming = busy && busyConvId === active.id && isLast && msg.role === 'assistant' && !processing;
                    const msgKey = `${active.id}-${idx}`;
                    if (msg.role === 'user') {
                      const isEditing = editingMsg?.idx === idx;
                      const versionTotal = msg.versions?.length || 1;
                      const versionActive = msg.activeVersion ?? versionTotal - 1;
                      const dimmed = !!editingMsg && idx > editingMsg.idx;
                      const showUserActions = !isEditing && !(busy && idx === lastUserIdx);
                      return (
                        <div
                          key={idx}
                          className="group/umsg dim-while-editing"
                          style={{ opacity: dimmed ? 0.32 : 1 }}
                        >
                          <UserMessage
                            text={msg.text}
                            attachments={msg.attachments}
                            fresh={idx === lastUserIdx && busy}
                            versionKey={versionActive}
                            editing={isEditing}
                            draft={isEditing ? editingMsg.draft : undefined}
                            onDraft={isEditing ? (value) => setEditingMsg({ idx, draft: value }) : undefined}
                            onCancel={isEditing ? () => {
                              setNoCascadeKey(msgKey);
                              setEditingMsg(null);
                              window.requestAnimationFrame(() =>
                                document.getElementById(`edit-btn-${idx}`)?.focus({ preventScroll: true }));
                            } : undefined}
                            onSave={isEditing ? () => saveEdit(idx, editingMsg?.draft || '') : undefined}
                          />
                          {showUserActions && (
                          <div className={`mt-1 flex items-center justify-end gap-0.5 transition focus-within:opacity-100 group-hover/umsg:opacity-100 ${
                            noCascadeKey === msgKey ? '' : 'actions-cascade'
                          } ${versionTotal > 1 ? 'opacity-100' : 'opacity-0 max-md:opacity-60'}`}>
                            {showTimestamps && (
                              <span className="mr-1 text-[12px] text-[var(--faint)]">
                                {new Date(msg.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                            {versionTotal > 1 && (
                              <span className="mr-1 flex items-center gap-0.5" role="group" aria-label="Historique des versions du message">
                                <button
                                  type="button"
                                  aria-label="Version précédente"
                                  title="Version précédente"
                                  disabled={busy || versionActive === 0}
                                  onClick={() => active && switchVersion(active, idx, versionActive - 1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30"
                                >
                                  <ChevronLeft size={15} />
                                </button>
                                <span
                                  aria-live="polite"
                                  aria-label={`Version ${versionActive + 1} sur ${versionTotal}`}
                                  className="min-w-[34px] text-center text-[12.5px] tabular-nums text-[var(--muted)]"
                                >
                                  {versionActive + 1}<span className="text-[var(--faint)]">/{versionTotal}</span>
                                </span>
                                <button
                                  type="button"
                                  aria-label="Version suivante"
                                  title="Version suivante"
                                  disabled={busy || versionActive === versionTotal - 1}
                                  onClick={() => active && switchVersion(active, idx, versionActive + 1)}
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30"
                                >
                                  <ChevronRight size={15} />
                                </button>
                              </span>
                            )}
                            <button type="button" aria-label="Copier mon message" title="Copier le message" onClick={() => copyText(msg.text, msgKey)} className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]">
                              <span key={copiedKey === msgKey ? 'check' : 'copy'} className="swap-in inline-flex">
                                {copiedKey === msgKey ? <Check size={15} className="text-[var(--accent)]" /> : <Copy size={15} />}
                              </span>
                            </button>
                            <button
                              type="button"
                              id={`edit-btn-${idx}`}
                              aria-label="Modifier mon message"
                              title="Modifier le message"
                              disabled={busy}
                              onClick={() => {
                                setNoCascadeKey(null);
                                setEditingMsg({ idx, draft: msg.text });
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              aria-label={msg.fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                              aria-pressed={!!msg.fav}
                              onClick={() => active && toggleMsgFav(active, idx)}
                              className={`flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-[var(--surface)] ${msg.fav ? 'text-amber-500' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}
                            >
                              <Star size={15} fill={msg.fav ? 'currentColor' : 'none'} />
                            </button>
                            <button
                              type="button"
                              aria-label="Supprimer mon message"
                              disabled={busy}
                              onClick={() => active && setConfirmBox({ title: 'Supprimer ce message ?', body: 'Le message sera retiré de la conversation.', label: 'Supprimer', run: () => deleteMessage(active, idx) })}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--danger)] disabled:opacity-30"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={idx}
                        ref={isLast ? lastAssistantElRef : undefined}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button, a')) return;
                          setActiveActionsKey((k) => (k === msgKey ? null : msgKey));
                        }}
                        className="group/msg msg-in dim-while-editing flex scroll-mt-4 gap-4"
                        style={{ opacity: editingMsg && idx > editingMsg.idx ? 0.32 : 1 }}
                      >
                        <img
                          src={logoUrl} alt=""
                          className={`syva-logo mt-1 h-7 w-7 shrink-0 object-contain ${streaming ? 'logo-thinking' : ''}`}
                        />
                        <div className="min-w-0 flex-1 pt-0.5">
                          {(msg.reasoning || msg.action) && (
                            <ThinkingTimeline
                              action={msg.action || 'reflexion'}
                              live={false}
                              elapsed={msg.thinkSeconds || 0}
                              sources={msg.sources}
                              reasoning={msg.reasoning}
                            />
                          )}
                          <div className={streaming ? 'stream-caret' : ''}>
                            <LongMessage text={msg.text || '…'} streaming={streaming} />
                          </div>
                          {!streaming && msg.interrupted && (
                            <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-[var(--warn-text)]">
                              <span className="rounded-full bg-[var(--warn-bg)] px-2.5 py-1 font-medium">Réponse interrompue</span>
                              {isLast && (
                                <button type="button" onClick={continueReply} disabled={busy}
                                  className="rounded-full bg-[var(--surface)] px-3 py-1 font-medium text-[var(--text)] transition hover:bg-[var(--surface-hover)] disabled:opacity-40">
                                  Reprendre la réponse
                                </button>
                              )}
                            </p>
                          )}
                          {!streaming && msg.text && <LinkRefs text={msg.text} />}
                          {!streaming && msg.text && (
                            <div className={`actions-in relative mt-2.5 flex flex-wrap items-center gap-0.5 transition-opacity duration-300 focus-within:opacity-100 group-hover/msg:opacity-100 ${isLast ? 'actions-cascade' : ''} ${isLast || activeActionsKey === msgKey || msgMenuKey === msgKey ? 'opacity-100' : 'opacity-0 max-md:opacity-60'}`}>
                              <button
                                type="button"
                                title="Copier"
                                aria-label="Copier la réponse"
                                onClick={() => copyText(msg.text, msgKey)}
                                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] active:scale-90"
                              >
                                {copiedKey === msgKey ? <Check size={17} className="text-[var(--accent)]" /> : <Copy size={17} />}
                              </button>
                              <button
                                type="button"
                                title="Bonne réponse"
                                aria-label={msg.feedback === 'up' ? 'Retirer le retour positif' : 'Bonne réponse'}
                                aria-pressed={msg.feedback === 'up'}
                                onClick={() => active && toggleFeedback(active, idx, 'up')}
                                className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[var(--surface)] active:scale-90 ${
                                  msg.feedback === 'up' ? 'text-[#7c5cff]' : 'text-[var(--muted)] hover:text-[var(--text)]'
                                }`}
                              >
                                <ThumbsUp size={17} fill={msg.feedback === 'up' ? 'currentColor' : 'none'} />
                              </button>
                              <button
                                type="button"
                                title="Mauvaise réponse"
                                aria-label={msg.feedback === 'down' ? 'Retirer le retour négatif' : 'Mauvaise réponse'}
                                aria-pressed={msg.feedback === 'down'}
                                onClick={() => active && toggleFeedback(active, idx, 'down')}
                                className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[var(--surface)] active:scale-90 ${
                                  msg.feedback === 'down' ? 'text-[var(--danger)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
                                }`}
                              >
                                <ThumbsDown size={17} fill={msg.feedback === 'down' ? 'currentColor' : 'none'} />
                              </button>
                              {isLast && !msg.interrupted && (
                                <button
                                  type="button"
                                  title="Continuer la réponse"
                                  aria-label="Continuer la réponse"
                                  onClick={continueReply}
                                  disabled={busy}
                                  className="flex h-9 items-center gap-1 rounded-full px-2.5 text-[13px] font-medium text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-40"
                                >
                                  <Play size={14} /> Continuer
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label={speakingKey === msgKey ? 'Arrêter la lecture' : 'Écouter la réponse'}
                                aria-pressed={speakingKey === msgKey}
                                onClick={() => toggleSpeak(msg.text, msgKey)}
                                className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[var(--surface)] active:scale-90 ${
                                  speakingKey === msgKey
                                    ? 'animate-pulse bg-[var(--surface)] text-[var(--accent)]'
                                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                                }`}
                              >
                                <Volume2 size={17} />
                              </button>
                              {isLast && (
                                <button
                                  type="button"
                                  aria-label="Régénérer la réponse"
                                  onClick={regenerate}
                                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] active:-rotate-180"
                                >
                                  <RotateCcw size={17} />
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label={msg.fav ? 'Retirer la réponse des favoris' : 'Ajouter la réponse aux favoris'}
                                aria-pressed={!!msg.fav}
                                onClick={() => active && toggleMsgFav(active, idx)}
                                className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-[var(--surface)] active:scale-90 ${msg.fav ? 'text-amber-500' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}
                              >
                                <Star size={17} fill={msg.fav ? 'currentColor' : 'none'} />
                              </button>
                              <button
                                type="button"
                                aria-label="Supprimer la réponse"
                                onClick={() => active && setConfirmBox({ title: 'Supprimer cette réponse ?', body: 'La réponse sera retirée de la conversation.', label: 'Supprimer', run: () => deleteMessage(active, idx) })}
                                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--danger)] active:scale-90"
                              >
                                <Trash2 size={17} />
                              </button>
                              {showTimestamps && (
                                <span className="ml-1 text-[12px] text-[var(--faint)]">
                                  {new Date(msg.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                              <span className="relative">
                                <button
                                  type="button"
                                  title="Plus d’actions"
                                  aria-label="Plus d’actions sur la réponse"
                                  aria-expanded={msgMenuKey === msgKey}
                                  onClick={() => setMsgMenuKey((k) => (k === msgKey ? null : msgKey))}
                                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)] active:scale-90"
                                >
                                  <MoreHorizontal size={17} />
                                </button>
                                {msgMenuKey === msgKey && (
                                  <>
                                    <button type="button" aria-label="Fermer le menu" onClick={() => setMsgMenuKey(null)} className="fixed inset-0 z-10 cursor-default" />
                                    <span className="pop-in-right pop-shadow absolute bottom-[calc(100%+4px)] right-0 z-20 block w-[230px] max-w-[calc(100vw-32px)] rounded-2xl bg-[var(--panel)] p-1.5">
                                      <button type="button" onClick={() => { setMsgMenuKey(null); if (active) copyConversation(active); }} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition hover:bg-[var(--surface)]">
                                        <Copy size={14} className="text-[var(--muted)]" /> Copier la conversation
                                        <span className="ml-auto text-[11px] text-[var(--faint)]">⌃⇧C</span>
                                      </button>
                                      <button type="button" onClick={() => { setMsgMenuKey(null); toggleSpeak(msg.text, msgKey); }} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition hover:bg-[var(--surface)]">
                                        <Volume2 size={14} className="text-[var(--muted)]" /> Écouter la réponse
                                      </button>
                                      {(['txt', 'md', 'json'] as const).map((fmt) => (
                                        <button key={fmt} type="button"
                                          onClick={() => {
                                            setMsgMenuKey(null);
                                            if (!active) return;
                                            if (fmt === 'json') downloadText(`${safeFileName(active.title)}.json`, JSON.stringify({ app: 'Syva', version: 11, conversation: { id: active.id, title: active.title, folderId: active.folderId || null, messages: active.messages } }, null, 2), 'application/json');
                                            else downloadText(`${safeFileName(active.title)}.${fmt}`, convToText(active, fmt === 'md'), fmt === 'md' ? 'text/markdown' : 'text/plain');
                                            toast(`Conversation exportée en ${fmt.toUpperCase()}.`);
                                          }}
                                          className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition hover:bg-[var(--surface)]">
                                          <Download size={14} className="text-[var(--muted)]" /> Exporter en {fmt.toUpperCase()}
                                        </button>
                                      ))}
                                      <span className="block px-2.5 py-1.5 text-[12px] text-[var(--faint)]">
                                        {new Date(msg.ts).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    </span>
                                  </>
                                )}
                              </span>
                              {copiedKey === msgKey && (
                                <span className="msg-in ml-1 text-[13px] text-[var(--muted)]">Copié</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {processing && processing.convId === active?.id && (
                    <div ref={processingElRef} className="msg-in flex scroll-mt-4 gap-3.5">
                      <img src={logoUrl} alt="" className="syva-logo logo-thinking mt-1 h-7 w-7 shrink-0 object-contain" />
                      <div className="min-w-0 flex-1 pt-0.5">
                        <ThinkingTimeline
                          action={processing.action}
                          live
                          elapsed={processing.elapsed}
                          durationMs={processing.duration}
                          sources={processing.sources}
                        >
                          <ActionAnimation action={processing.action} />
                            <div className="mt-3 space-y-1 border-l-2 border-[var(--border)] py-0.5 pl-3.5 text-[13.5px] leading-relaxed text-[var(--muted)] [overflow-wrap:anywhere]">
                              {processing.shown.split('\n').map((line, i, arr) => (
                                <p key={i} className={i === arr.length - 1 ? 'stream-caret' : ''}>
                                  {line || ' '}
                                </p>
                              ))}
                            </div>
                        </ThinkingTimeline>
                      </div>
                    </div>
                  )}
                </div>
                {/* Espace de respiration : permet d’amener le haut de la réponse en vue */}
                <div aria-hidden="true" className="h-[34vh]" />
              </div>
            </div>
            <div className="shrink-0 px-4 pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-2 sm:px-8">
              <div className="relative mx-auto w-full max-w-[720px]">
                <button
                  type="button"
                  aria-label="Aller en bas de la conversation"
                  aria-hidden={!showScrollDown}
                  tabIndex={showScrollDown ? 0 : -1}
                  onClick={scrollToBottomSmooth}
                  className={`scroll-down-btn pop-shadow absolute -top-16 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full bg-[var(--panel)] text-[var(--muted)] hover:text-[var(--text)] ${
                    showScrollDown
                      ? 'pointer-events-auto translate-y-0 opacity-100'
                      : 'pointer-events-none translate-y-2 opacity-0'
                  }`}
                >
                  <ArrowDown size={18} />
                </button>
                {status && (
                  <p aria-live="polite" className="msg-in mb-2 flex items-center justify-center gap-2 text-[12.5px] text-[var(--muted)]">
                    {status.kind === 'done'
                      ? <Check size={13} className="text-[#7c5cff]" />
                      : status.kind === 'stopped'
                        ? <Square size={11} fill="currentColor" />
                        : <span className="petal-active h-1.5 w-1.5 rounded-full bg-[#7c5cff]" />}
                    {status.text}
                  </p>
                )}
                {noticeBar()}
                {composer()}
                <p className="mt-2.5 text-center text-xs leading-snug text-[var(--muted)]">
                  Syva peut faire des erreurs. Ses réponses sont simulées, vérifiez les informations importantes.
                </p>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Recherche */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <button
            type="button" aria-label="Fermer la recherche"
            onClick={() => setSearchOpen(false)}
            className="backdrop-in absolute inset-0 h-full w-full cursor-default bg-black/40"
          />
          <div className="relative flex min-h-full items-start justify-center px-4 pt-[8dvh]">
            <div role="dialog" aria-modal="true" aria-label="Recherche" className="modal-in pop-shadow w-full max-w-[560px] rounded-[32px] bg-[var(--panel)] p-5 sm:p-6">
              <div className="field-pill flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2.5">
                <Search size={18} className="shrink-0 text-[var(--muted)]" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSearchIndex((i) => Math.min(i + 1, Math.max(searchItems.length - 1, 0)));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSearchIndex((i) => Math.max(i - 1, 0));
                    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      searchItems[searchIndex]?.();
                    }
                  }}
                  placeholder="Rechercher dans Syva : conversations, notebooks, rappels…"
                  aria-label="Recherche globale dans Syva"
                  className="min-w-0 flex-1 bg-transparent text-[15px] placeholder:text-[var(--muted)]"
                />
                <button type="button" aria-label="Fermer" onClick={() => setSearchOpen(false)} className="shrink-0 rounded-full p-1 hover:bg-[var(--panel)]">
                  <X size={17} />
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Filtrer la recherche">
                {([
                  { id: 'all' as const, label: 'Toutes' },
                  { id: 'recent' as const, label: 'Récentes' },
                  { id: 'fav' as const, label: 'Favorites' },
                  { id: 'archived' as const, label: 'Archivées' },
                ]).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={searchFilter === f.id}
                    onClick={() => setSearchFilter(f.id)}
                    className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${searchFilter === f.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="thin-scroll mt-2 max-h-[55dvh] overflow-y-auto">
                {searchResults.length === 0 && searchNotebooks.length === 0 && searchScheduled.length === 0 && searchLibrary.length === 0 ? (
                  <p className="px-3 py-4 text-sm text-[var(--muted)]">Aucun résultat dans Syva. (Recherche locale uniquement, pas de recherche web.)</p>
                ) : (
                  <>
                    {searchResults.length > 0 && <p className="px-3 pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Conversations</p>}
                    {searchResults.map((conv, i) => (
                      <button
                        key={conv.id}
                        id={`search-item-${i}`}
                        type="button"
                        onMouseEnter={() => setSearchIndex(i)}
                        onClick={() => { openConversation(conv.id); setSearchOpen(false); setSearchQuery(''); }}
                        className={`block w-full rounded-2xl px-3 py-2.5 text-left text-[15px] transition hover:bg-[var(--surface)] ${searchIndex === i ? 'bg-[var(--surface)]' : ''}`}
                      >
                        <span className="flex items-center gap-1.5">
                          {conv.pinned && <Pin size={12} className="shrink-0 text-[#7c5cff]" fill="currentColor" />}
                          <span className="truncate">{highlight(conv.title)}</span>
                          {conv.folderId && folders.some((f) => f.id === conv.folderId) && (
                            <span className="ml-auto flex max-w-[140px] shrink-0 items-center gap-1 rounded-full bg-[var(--pro-bg)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--pro-text)]">
                              <Folder size={11} className="shrink-0" />
                              <span className="truncate">{folders.find((f) => f.id === conv.folderId)?.name}</span>
                            </span>
                          )}
                        </span>
                        {sq && conv.messages.some((m) => m.text.toLowerCase().includes(sq)) && (
                          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-[var(--muted)] [overflow-wrap:anywhere]">
                            {highlightQuery(
                              conv.messages.find((m) => m.text.toLowerCase().includes(sq))!.text.replace(/[*#`>]/g, ''),
                              sq,
                            )}
                          </span>
                        )}
                      </button>
                    ))}
                    {searchMessages.length > 0 && <p className="px-3 pb-1 pt-3 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Messages</p>}
                    {searchMessages.map((r, i) => (
                      <button
                        key={i}
                        id={`search-item-${searchResults.length + i}`}
                        type="button"
                        onMouseEnter={() => setSearchIndex(searchResults.length + i)}
                        onClick={() => { openConversation(r.conv.id); setSearchOpen(false); setSearchQuery(''); }}
                        className={`block w-full rounded-2xl px-3 py-2.5 text-left text-[14px] leading-snug transition hover:bg-[var(--surface)] [overflow-wrap:anywhere] ${searchIndex === searchResults.length + i ? 'bg-[var(--surface)]' : ''}`}
                      >
                        {highlight(r.text.replace(/[*#`>]/g, ''))}
                        <span className="block text-[12px] text-[var(--faint)]">dans « {r.conv.title} »</span>
                      </button>
                    ))}
                    {searchNotebooks.length > 0 && <p className="px-3 pb-1 pt-3 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Notebooks</p>}
                    {searchNotebooks.map((nb, i) => (
                      <button
                        key={nb.id}
                        id={`search-item-${searchResults.length + searchMessages.length + i}`}
                        type="button"
                        onMouseEnter={() => setSearchIndex(searchResults.length + searchMessages.length + i)}
                        onClick={() => { openNb(nb); setSearchOpen(false); setSearchQuery(''); }}
                        className={`flex w-full items-center gap-2.5 truncate rounded-2xl px-3 py-2.5 text-left text-[15px] transition hover:bg-[var(--surface)] ${searchIndex === searchResults.length + searchMessages.length + i ? 'bg-[var(--surface)]' : ''}`}
                      >
                        <NotebookPen size={15} className="shrink-0 text-[var(--muted)]" />
                        <span className="truncate">{highlight(nb.title)}</span>
                      </button>
                    ))}
                    {searchScheduled.length > 0 && <p className="px-3 pb-1 pt-3 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Tâches et rappels</p>}
                    {searchScheduled.map((item, i) => {
                      const flat = searchResults.length + searchMessages.length + searchNotebooks.length + i;
                      return (
                        <button
                          key={item.id}
                          id={`search-item-${flat}`}
                          type="button"
                          onMouseEnter={() => setSearchIndex(flat)}
                          onClick={() => { goSection('scheduled'); setSearchOpen(false); setSearchQuery(''); }}
                          className={`block w-full rounded-2xl px-3 py-2.5 text-left text-[14.5px] leading-snug transition hover:bg-[var(--surface)] [overflow-wrap:anywhere] ${searchIndex === flat ? 'bg-[var(--surface)]' : ''}`}
                        >
                          {highlight(item.text)}
                          <span className="block text-[12px] text-[var(--faint)]">{item.when} · {item.enabled === false ? 'désactivée' : 'activée (non exécutée automatiquement)'}</span>
                        </button>
                      );
                    })}
                    {searchLibrary.length > 0 && <p className="px-3 pb-1 pt-3 text-[12px] font-medium uppercase tracking-wide text-[var(--faint)]">Bibliothèque</p>}
                    {searchLibrary.map((conv, i) => {
                      const flat = searchResults.length + searchMessages.length + searchNotebooks.length + searchScheduled.length + i;
                      const state = conv.trashed ? 'Corbeille' : conv.archived ? 'Archivée' : conv.pinned ? 'Épinglée' : 'Avec favoris';
                      return (
                        <button
                          key={conv.id}
                          id={`search-item-${flat}`}
                          type="button"
                          onMouseEnter={() => setSearchIndex(flat)}
                          onClick={() => openLibraryItem(conv)}
                          className={`block w-full rounded-2xl px-3 py-2.5 text-left text-[14.5px] leading-snug transition hover:bg-[var(--surface)] [overflow-wrap:anywhere] ${searchIndex === flat ? 'bg-[var(--surface)]' : ''}`}
                        >
                          {highlight(conv.title)}
                          <span className="block text-[12px] text-[var(--faint)]">{state} · ouvrir dans la Bibliothèque</span>
                        </button>
                      );
                    })}
                  </>
                )}
                <p className="px-3 pb-1 pt-3 text-[12px] text-[var(--faint)]">Astuce : Ctrl/⌘ + K pour rechercher, Ctrl/⌘ + Maj + O pour un nouveau chat.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Paramètres */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <button
            type="button" aria-label="Fermer les paramètres"
            onClick={() => setSettingsOpen(false)}
            className="backdrop-in absolute inset-0 h-full w-full cursor-default bg-black/40"
          />
          <div className="relative flex min-h-full items-center justify-center px-4">
            <div role="dialog" aria-modal="true" aria-label="Paramètres" className="modal-in pop-shadow w-full max-w-[440px] rounded-[28px] bg-[var(--panel)] p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-medium">Paramètres</h2>
                <button type="button" autoFocus aria-label="Fermer" onClick={() => setSettingsOpen(false)} className={iconBtn}>
                  <X size={20} />
                </button>
              </div>

              <p className="mt-5 text-sm font-medium">Apparence</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {([
                  { id: 'light' as ThemeId, label: 'Clair', icon: Sun },
                  { id: 'dark' as ThemeId, label: 'Sombre', icon: Moon },
                  { id: 'system' as ThemeId, label: 'Système', icon: Monitor },
                ]).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={theme === t.id}
                    onClick={() => { setTheme(t.id); toast(`Thème ${t.label.toLowerCase()} appliqué.`); }}
                    className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition ${theme === t.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                  >
                    <t.icon size={15} /> {t.label}
                  </button>
                ))}
              </div>
              {([
                { label: 'Animations', desc: reducedMotion ? 'Réduction demandée par le système : animations coupées' : 'Transitions et micro-interactions', value: animations, set: setAnimations },
                { label: 'Entrée pour envoyer', desc: 'Sinon, Entrée ajoute une ligne', value: enterToSend, set: setEnterToSend },
                { label: 'Horodatages', desc: 'Heure discrète sous les messages', value: showTimestamps, set: setShowTimestamps },
              ]).map((row) => (
                <div key={row.label} className="mt-3 flex items-center gap-3 px-1">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-medium">{row.label}</span>
                    <span className="block text-[12.5px] text-[var(--muted)]">{row.desc}</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={row.value}
                    aria-label={row.label}
                    onClick={() => { row.set(!row.value); toast('Paramètre modifié.'); }}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${row.value ? 'bg-[#7c5cff]' : 'bg-[var(--surface-hover)]'}`}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${row.value ? 'left-[22px]' : 'left-0.5'}`} />
                  </button>
                </div>
              ))}
              <div className="mt-3 flex items-center gap-3 px-1">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-medium">Densité</span>
                  <span className="block text-[12.5px] text-[var(--muted)]">Espacement des messages</span>
                </span>
                {(['comfortable', 'compact'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={density === d}
                    onClick={() => { setDensity(d); toast('Paramètre modifié.'); }}
                    className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${density === d ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}
                  >
                    {d === 'comfortable' ? 'Confort' : 'Compacte'}
                  </button>
                ))}
              </div>

              <p className="mt-6 text-sm font-medium">Modèle <span className="font-normal text-[var(--faint)]">(démo, aucun modèle connecté)</span></p>
              <div className="mt-2">
                {MODELS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => selectModel(m.id)}
                    className={`flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-[var(--surface)] ${m.id === model ? 'bg-[var(--surface)]' : ''}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{m.name}</span>
                      <span className="block text-[13px] leading-snug text-[var(--muted)]">{m.desc}</span>
                    </span>
                    {m.id === model && <Check size={17} className="mt-1 shrink-0 text-[var(--accent)]" />}
                  </button>
                ))}
              </div>

              <p className="mt-6 text-sm font-medium">Lecture vocale</p>
              {'speechSynthesis' in window ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] text-[var(--muted)]">Vitesse</span>
                    {[0.8, 1, 1.25, 1.5].map((r) => (
                      <button key={r} type="button" aria-pressed={speechRate === r}
                        onClick={() => setSpeechRate(r)}
                        className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${speechRate === r ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}>
                        {String(r).replace('.', ',')}×
                      </button>
                    ))}
                  </div>
                  {voices.length > 0 ? (
                    <select value={voiceName} onChange={(e) => setVoiceName(e.target.value)}
                      aria-label="Voix de lecture"
                      className="mt-2 w-full rounded-full border border-[var(--border)] bg-transparent px-3.5 py-2.5 text-[14px]">
                      <option value="">Voix française par défaut du navigateur</option>
                      {voices.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                    </select>
                  ) : (
                    <p className="mt-1 text-[13px] text-[var(--muted)]">Aucune voix française listée par ce navigateur : la voix par défaut sera utilisée.</p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-[13px] text-[var(--muted)]">La synthèse vocale n’est pas disponible dans ce navigateur.</p>
              )}

              <p className="mt-6 text-sm font-medium">Historique</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                {historySaved === false
                  ? 'Aperçu : l’historique n’est pas enregistré.'
                  : conversations.length === 0
                    ? 'Aucune conversation enregistrée.'
                    : `${conversations.length} conversation${conversations.length > 1 ? 's' : ''} dans l’historique.`}
              </p>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {notebooks.length} notebook{notebooks.length > 1 ? 's' : ''} · {scheduled.length} tâche{scheduled.length > 1 ? 's' : ''} programmée{scheduled.length > 1 ? 's' : ''}
              </p>
              {prefsSaved === false && (
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Les préférences n’ont pas pu être enregistrées : elles valent pour cette session.
                </p>
              )}
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmBox({ title: 'Tout mettre à la corbeille ?', body: 'Toutes les conversations iront dans la corbeille, restaurables depuis la Bibliothèque.', label: 'Corbeille', run: () => { void clearHistory(); } })}
                  className="mt-3 flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 size={16} /> Tout effacer
                </button>
              )}
              <p className="mt-6 text-sm font-medium">À propos — Syva 11</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                Syva 11 : chargement avec réessai en cas d’erreur de stockage, export/import JSON complet
                (conversations, dossiers, notebooks, tâches, paramètres) avec aperçu de validation et bilan,
                réponses simulées tenant compte du contexte, tâches en attente / terminées (manuellement) / désactivées.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                Simulé ou limité : réponses (aucune IA connectée), modèles/modes/niveaux, génération d’images et de vidéos
                (descriptions et scénarios seulement), recherche web (absente), tâches (jamais exécutées automatiquement),
                pièces jointes (nom seulement : l’envoi et le stockage de fichiers ne sont pas disponibles, aucun contenu
                n’est lu ni prévisualisé — collez le texte d’un document dans le message pour travailler dessus).
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button type="button" aria-expanded={privacyOpen} onClick={() => setPrivacyOpen((o) => !o)}
                  className="rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--surface-hover)]">
                  Confidentialité
                </button>
                <button type="button"
                  onClick={() => { setSettingsOpen(false); setNameDraft(firstName === 'Vous' ? '' : firstName); setOnboardingStep(0); setOnboardingOpen(true); }}
                  className="rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-medium transition hover:bg-[var(--surface-hover)]">
                  Revoir la présentation
                </button>
              </div>
              {privacyOpen && (
                <div className="mt-3 space-y-2.5 rounded-3xl border border-[var(--border)] p-4 text-sm leading-relaxed text-[var(--muted)]">
                  <p><strong className="text-[var(--text)]">Réponses simulées.</strong> Aucune IA, aucune recherche web et aucun générateur d’image ou de vidéo ne sont connectés. Les réponses sont produites localement par des règles simples : vérifiez toute information importante.</p>
                  <p><strong className="text-[var(--text)]">Stockage de la plateforme.</strong> Conversations, notebooks, rappels et préférences sont enregistrés via le stockage fourni par la plateforme (records.list / create / replace / delete). Toute personne ayant le lien de cette application peut lire et modifier ces enregistrements : n’y mettez rien de confidentiel. Syva ne promet ni chiffrement ni garantie de sécurité particulière.</p>
                  <p><strong className="text-[var(--text)]">Pièces jointes.</strong> L’envoi de fichiers n’est pas encore disponible : un fichier peut seulement être mentionné par son nom, son contenu n’est ni envoyé ni lu.</p>
                  <p><strong className="text-[var(--text)]">Rappels.</strong> Ils sont enregistrés mais ne s’exécutent pas automatiquement et n’envoient aucune notification.</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {conversations.some((c) => !c.trashed) && (
                      <button type="button"
                        onClick={() => setConfirmBox({ title: 'Supprimer l’historique ?', body: 'Toutes les conversations iront dans la corbeille, restaurables depuis la Bibliothèque.', label: 'Corbeille', run: () => { void clearHistory(); } })}
                        className="rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)]">
                        Supprimer l’historique
                      </button>
                    )}
                    <button type="button"
                      onClick={() => setConfirmBox({ title: 'Supprimer mes données personnelles ?', body: 'Conversations (corbeille incluse), notebooks et rappels seront définitivement supprimés ; prénom, brouillons et préférences seront réinitialisés. Sans restauration possible.', label: 'Tout supprimer', run: () => { void deleteAllPersonalData(); } })}
                      className="rounded-full bg-[var(--danger-soft)] px-4 py-2 text-sm font-medium text-[var(--danger)] transition hover:opacity-80">
                      Supprimer mes données personnelles
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Onboarding : première utilisation, revoyable depuis les paramètres.
          Le drapeau « onboarded » est persisté avec les préférences. */}
      {onboardingOpen && settingsReady && (
        <div className="fixed inset-0 z-[55] overflow-y-auto pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <div className="backdrop-in absolute inset-0 h-full w-full bg-black/40" aria-hidden="true" />
          <div className="relative flex min-h-full items-center justify-center px-4">
            <div role="dialog" aria-modal="true" aria-label="Présentation de Syva" className="modal-in pop-shadow w-full max-w-[460px] rounded-[28px] bg-[var(--panel)] p-6">
              <div className="flex items-start justify-between gap-3">
                <img src={logoUrl} alt="" className="syva-logo ml-1 h-12 w-12 object-contain" />
                <button type="button" onClick={finishOnboarding} className="rounded-full px-3 py-1.5 text-sm font-medium text-[var(--muted)] transition hover:bg-[var(--surface)] hover:text-[var(--text)]">
                  Passer
                </button>
              </div>
              {onboardingStep === 0 && (
                <>
                  <h2 className="mt-4 text-[22px] font-medium tracking-tight">Bienvenue dans Syva 11</h2>
                  <p className="mt-2 text-[15px] leading-relaxed text-[var(--muted)]">
                    Syva vous aide à écrire, comprendre, coder et imaginer, dans une interface simple.
                    Ses réponses sont <strong className="text-[var(--text)]">simulées localement</strong> :
                    aucune IA, aucune recherche web et aucun générateur n’est connecté.
                  </p>
                </>
              )}
              {onboardingStep === 1 && (
                <>
                  <h2 className="mt-4 text-[22px] font-medium tracking-tight">Ce que Syva sait faire</h2>
                  <ul className="mt-3 space-y-2.5 text-[14.5px] leading-relaxed text-[var(--muted)]">
                    <li><strong className="text-[var(--text)]">Discuter</strong> — modèles, modes et niveaux simulés, dictée et lecture vocale si le navigateur les propose.</li>
                    <li><strong className="text-[var(--text)]">Bibliothèque</strong> — épingler, archiver, corbeille restaurable, export et import JSON.</li>
                    <li><strong className="text-[var(--text)]">Notebooks et Créer</strong> — notes et modèles enregistrés, sauvegarde automatique.</li>
                    <li><strong className="text-[var(--text)]">Rappels</strong> — enregistrés, mais jamais exécutés automatiquement.</li>
                    <li><strong className="text-[var(--text)]">Recherche globale</strong> — conversations, messages, notebooks et rappels (Ctrl/⌘ + K).</li>
                    <li><strong className="text-[var(--text)]">Pièces jointes</strong> — l’envoi de fichiers n’est pas encore disponible ; seul le nom peut être mentionné, sans lecture du contenu.</li>
                  </ul>
                </>
              )}
              {onboardingStep === 2 && (
                <>
                  <h2 className="mt-4 text-[22px] font-medium tracking-tight">Vos préférences</h2>
                  <label htmlFor="onboard-name" className="mt-4 block text-sm font-medium">Votre prénom (optionnel)</label>
                  <input
                    id="onboard-name"
                    value={nameDraft}
                    onChange={(e) => { setNameDraft(e.target.value); setFirstName(e.target.value.trim() || 'Vous'); }}
                    placeholder="Votre prénom"
                    className="mt-1.5 w-full rounded-full border border-[var(--border)] bg-transparent px-4 py-2.5 text-[15px] placeholder:text-[var(--muted)]"
                  />
                  <p className="mt-4 text-sm font-medium">Apparence</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {([
                      { id: 'light' as ThemeId, label: 'Clair', icon: Sun },
                      { id: 'dark' as ThemeId, label: 'Sombre', icon: Moon },
                      { id: 'system' as ThemeId, label: 'Système', icon: Monitor },
                    ]).map((t) => (
                      <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}
                        className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition ${theme === t.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}>
                        <t.icon size={15} /> {t.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-4 text-sm font-medium">Mode par défaut</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {MODES.map((m) => (
                      <button key={m.id} type="button" title={m.desc} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                        className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${mode === m.id ? 'btn-solid' : 'bg-[var(--surface)] hover:bg-[var(--surface-hover)]'}`}>
                        {m.name}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-[13px] text-[var(--faint)]">Modifiables à tout moment dans Personnaliser et les paramètres.</p>
                </>
              )}
              <div className="mt-6 flex items-center gap-2">
                <span className="flex gap-1.5" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={`h-1.5 rounded-full transition-all ${i === onboardingStep ? 'w-6 bg-[#7c5cff]' : 'w-1.5 bg-[var(--surface-hover)]'}`} />
                  ))}
                </span>
                <span className="sr-only" aria-live="polite">Étape {onboardingStep + 1} sur 3</span>
                <span className="ml-auto flex gap-2">
                  {onboardingStep > 0 && (
                    <button type="button" onClick={() => setOnboardingStep((s) => s - 1)}
                      className="rounded-full px-4 py-2.5 text-sm font-medium transition hover:bg-[var(--surface)]">
                      Retour
                    </button>
                  )}
                  {onboardingStep < 2 ? (
                    <button type="button" autoFocus onClick={() => setOnboardingStep((s) => s + 1)}
                      className="btn-solid rounded-full px-5 py-2.5 text-sm font-medium">
                      Continuer
                    </button>
                  ) : (
                    <button type="button" autoFocus onClick={finishOnboarding}
                      className="btn-solid rounded-full px-5 py-2.5 text-sm font-medium">
                      Commencer
                    </button>
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation intégrée (actions destructives) */}
      {confirmBox && (
        <div className="fixed inset-0 z-[60] overflow-y-auto pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <button type="button" aria-label="Annuler" onClick={() => setConfirmBox(null)} className="backdrop-in absolute inset-0 h-full w-full cursor-default bg-black/40" />
          <div className="relative flex min-h-full items-center justify-center px-4">
            <div role="alertdialog" aria-modal="true" aria-label={confirmBox.title} aria-describedby="confirm-body" className="modal-in pop-shadow w-full max-w-[380px] rounded-[28px] bg-[var(--panel)] p-6">
              <h2 className="text-[17px] font-medium">{confirmBox.title}</h2>
              <p id="confirm-body" className="mt-1.5 text-sm leading-relaxed text-[var(--muted)] [overflow-wrap:anywhere]">{confirmBox.body}</p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" autoFocus onClick={() => setConfirmBox(null)} className="rounded-full px-4 py-2 text-sm font-medium transition hover:bg-[var(--surface)]">
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => { const run = confirmBox.run; setConfirmBox(null); run(); }}
                  className="rounded-full bg-[var(--danger-solid)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
                >
                  {confirmBox.label}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Renommer une conversation */}
      {renameTarget && (
        <div className="fixed inset-0 z-[60] overflow-y-auto pb-6 pt-[max(1rem,var(--safe-area-inset-top))]">
          <button type="button" aria-label="Annuler le renommage" onClick={() => setRenameTarget(null)} className="backdrop-in absolute inset-0 h-full w-full cursor-default bg-black/40" />
          <div className="relative flex min-h-full items-center justify-center px-4">
            <div role="dialog" aria-modal="true" aria-label="Renommer la conversation" className="modal-in pop-shadow w-full max-w-[380px] rounded-[28px] bg-[var(--panel)] p-6">
              <h2 className="text-[17px] font-medium">Renommer la conversation</h2>
              <input
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && renameDraft.trim() && !e.nativeEvent.isComposing) {
                    updateConv(renameTarget, { title: renameDraft.trim() }, 'Conversation renommée.');
                    setRenameTarget(null);
                  }
                }}
                aria-label="Nouveau titre"
                className="mt-4 w-full rounded-full border border-[var(--border)] bg-transparent px-4 py-2.5 text-[15px]"
              />
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setRenameTarget(null)} className="rounded-full px-4 py-2 text-sm font-medium transition hover:bg-[var(--surface)]">
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={!renameDraft.trim()}
                  onClick={() => { updateConv(renameTarget, { title: renameDraft.trim() }, 'Conversation renommée.'); setRenameTarget(null); }}
                  className="btn-solid rounded-full px-4 py-2 text-sm font-medium transition disabled:opacity-30"
                >
                  Renommer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Réponse en cours pendant la navigation ailleurs (autre section
          ou autre conversation) : on sait toujours où elle se joue */}
      {busy && (section !== 'chat' || (busyConvId !== null && activeId !== busyConvId)) && (
        <div className={`btn-solid toast-in fixed right-5 z-[65] flex items-center gap-2 rounded-full py-2 pl-4 pr-2 text-sm font-medium shadow-lg ${section === 'chat' ? 'bottom-[136px]' : 'bottom-[76px] sm:bottom-5'}`}>
          <span className="petal-active h-1.5 w-1.5 shrink-0 rounded-full bg-[#b79cff]" />
          Réponse en cours…
          <button
            type="button"
            onClick={() => { if (busyConvId) openConversation(busyConvId); else setSection('chat'); }}
            className="rounded-full bg-[var(--on-solid-soft)] px-3 py-1.5 text-[13px] transition hover:bg-[var(--on-solid-soft-hover)]"
          >
            Voir
          </button>
          <button
            type="button"
            onClick={stopStreaming}
            className="flex items-center gap-1 rounded-full bg-[var(--on-solid-soft)] px-3 py-1.5 text-[13px] transition hover:bg-[var(--on-solid-soft-hover)]"
          >
            <Square size={11} fill="currentColor" /> Arrêter
          </button>
        </div>
      )}

      {/* Toasts */}
      <div aria-live="polite" className="pointer-events-none fixed bottom-5 left-1/2 z-[70] flex w-full max-w-[420px] -translate-x-1/2 flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <p key={t.id} className="btn-solid toast-in flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium [overflow-wrap:anywhere]">
            <Check size={15} className="shrink-0" /> {t.text}
          </p>
        ))}
      </div>
    </div>
  );
}
