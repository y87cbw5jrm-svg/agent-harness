/* Words the project documents use more than once, each in English and in Dutch: what a document is called and
   which question it answers, what every step of the workflow is and delivers, and the names of its parts. */
import { LIBRARY } from './workflow.js';
import { SHAPES } from './model.js';
import { HOLDS, SHORT, USE, startOf } from './apart.js';
import { SOURCES, low } from './leverage.js';
import { COURSE, PART_WAS, STAGES } from './beachhead.js';

/** The six phases of a project, the way Grit orders them in Projectmanagement. */
export const PHASES = [
  { n: 1, en: 'Initiative', nl: 'Initiatief' },
  { n: 2, en: 'Definition', nl: 'Definitie' },
  { n: 3, en: 'Design', nl: 'Ontwerp' },
  { n: 4, en: 'Preparation', nl: 'Voorbereiding' },
  { n: 5, en: 'Realisation', nl: 'Realisatie' },
  { n: 6, en: 'Aftercare', nl: 'Nazorg' },
];

/* What people did with a version they got to see, for the step it belongs to: one of them, or more. tries.js has the
   same in English for the team. */
const DID = {
  offer: { en: 'said yes|said yes', nl: 'zei ja|zeiden ja' },
  pages: { en: 'pressed the button|pressed the button', nl: 'drukte op de knop|drukten op de knop' },
  content: { en: 'came because of it|came because of it', nl: 'kwam daardoor|kwamen daardoor' },
  ads: { en: 'came because of it|came because of it', nl: 'kwam daardoor|kwamen daardoor' },
  service: { en: 'got an answer from it|got an answer from it', nl: 'kreeg er antwoord van|kregen er antwoord van' },
};
const ANY = { en: 'did what it asks|did what it asks', nl: 'deed wat het vraagt|deden wat het vraagt' };
export const didWords = (step, n, lang) => (DID[step] || ANY)[lang].split('|')[n === 1 ? 0 : 1];

/** The documents, in the order of the project. en and nl: what it is called, and which question it answers.
    when: the milestone it belongs to. */
export const KINDS = {
  proposal: { phase: 1, en: ['Project proposal', 'Is this idea worth working out into a plan?'], nl: ['Projectvoorstel', 'Is dit idee het waard om uit te werken tot een plan van aanpak?'],
    when: 'when the idea is clear enough to judge', whenNl: 'zodra het idee duidelijk genoeg is om te beoordelen' },
  plan: { phase: 2, en: ['Project plan', 'What does this project deliver, how, and within which limits?'], nl: ['Plan van aanpak', 'Wat levert dit project op, hoe, en binnen welke grenzen?'],
    when: 'when the owner agrees to the plan, and again when it changes', whenNl: 'zodra de opdrachtgever akkoord gaat, en opnieuw als het plan verandert' },
  design: { phase: 3, en: ['Design report', 'What do customers get to see, and why this?'], nl: ['Ontwerprapport', 'Wat krijgen klanten te zien, en waarom dit?'],
    when: 'when the team has picked a design', whenNl: 'zodra het team een ontwerp heeft gekozen' },
  launch: { phase: 4, en: ['Launch plan', 'Can the test start, and who does what, and when?'], nl: ['Draaiboek', 'Kan de test beginnen, en wie doet wat wanneer?'],
    when: 'when a test is ready to start', whenNl: 'zodra een test klaar is om te beginnen' },
  progress: { phase: 5, en: ['Progress report', 'Does it go as planned, and does the owner have to do something?'], nl: ['Voortgangsrapport', 'Loopt het volgens plan, en moet de opdrachtgever iets doen?'],
    when: 'every week while a test runs', whenNl: 'elke week zolang een test loopt' },
  test: { phase: 5, en: ['Test report', 'Does the new version do better than the current one?'], nl: ['Testrapport', 'Doet de nieuwe versie het beter dan de huidige?'],
    when: 'when a test has ended', whenNl: 'zodra een test is afgelopen' },
  evaluation: { phase: 5, en: ['Evaluation', 'Does the project go on, change or stop?'], nl: ['Evaluatie', 'Gaat het project door, verandert het of stopt het?'],
    when: 'at every pit stop', whenNl: 'bij elke pitstop' },
  final: { phase: 6, en: ['Final report', 'What did the project deliver, and what did it cost?'], nl: ['Eindverslag', 'Wat heeft het project opgeleverd, en wat heeft het gekost?'],
    when: 'when the owner ends the project', whenNl: 'zodra de opdrachtgever het project beëindigt' },
};

/** The words around a document: on its first page, above its tables and at the foot of a page. */
export const LABELS = {
  en: { project: 'Project', date: 'Date', version: 'Version', for: 'For', question: 'Question', contents: 'Contents', table: 'Table', appendix: 'Appendix', who: 'Who', what: 'What', when: 'When', page: 'Page', of: 'of' },
  nl: { project: 'Project', date: 'Datum', version: 'Versie', for: 'Voor', question: 'Vraag', contents: 'Inhoud', table: 'Tabel', appendix: 'Bijlage', who: 'Wie', what: 'Wat', when: 'Wanneer', page: 'Pagina', of: 'van' },
};

/** When a document is made. Without a test in the workflow, the weekly report is about the work itself. */
export const whenMade = (kind, lang, tests) => (kind === 'progress' && !tests ? (lang === 'nl' ? 'elke week, zodra het werk in gebruik is' : 'every week, once the work is in use') : lang === 'nl' ? KINDS[kind].whenNl : KINDS[kind].when);

/* The steps that come with the harness, told to anyone and not only to the owner: the name, what happens in
   it, and what it delivers. */
const STEPS = {
  leverage: {
    en: ['The leverage map', 'Finds a change people need that runs on what is there already, with a first test that costs nothing. The owner tries it once before the team builds on it.', 'An idea with a test that costs nothing'],
    nl: ['De hefboomkaart', 'Zoekt een verandering die mensen nodig hebben en die draait op wat er al is, met een eerste test die niets kost. De opdrachtgever probeert die één keer uit voordat het team erop voortbouwt.', 'Een idee met een test die niets kost'],
  },
  customers: {
    en: ['The customers', 'Finds out who they are, what they want to get done and what holds them back.', 'A description of the customers, with what is known and what is still a guess'],
    nl: ['De klanten', 'Zoekt uit wie ze zijn, wat ze gedaan willen krijgen en wat hen tegenhoudt.', 'Een beschrijving van de klanten, met wat bekend is en wat nog een aanname is'],
  },
  apart: {
    en: ['Taking a business apart', 'Takes a business, an idea or a way to earn apart to learn from it: what holds it up, what nobody would miss and what this business can use.', 'What it comes down to, its nine parts with how each of them is known, and what to keep, change and leave out'],
    nl: ['Een bedrijf ontleden', 'Haalt een bedrijf, een idee of een manier van verdienen uit elkaar om ervan te leren: wat het overeind houdt, wat niemand zou missen en wat dit bedrijf ervan kan gebruiken.', 'Waar het op neerkomt, de negen delen met hoe elk daarvan bekend is, en wat te houden, te veranderen en weg te laten'],
  },
  understand: {
    en: ['Understanding the problem', 'Finds out what is really going on before anything is tried, and which explanations are worth testing.', 'An analysis, with the explanations in the order to test them'],
    nl: ['Het probleem begrijpen', 'Zoekt uit wat er echt aan de hand is voordat er iets geprobeerd wordt, en welke verklaringen een test waard zijn.', 'Een analyse, met de verklaringen in de volgorde waarin ze getest worden'],
  },
  model: {
    en: ['The business model', 'Works out how the business makes something people need, gets it to them and has something left of what they pay.', 'A business model with its sums, and with what has to be true for it to work'],
    nl: ['Het bedrijfsmodel', 'Werkt uit hoe het bedrijf iets maakt wat mensen nodig hebben, dat bij hen brengt en iets overhoudt van wat zij betalen.', 'Een bedrijfsmodel met de sommen erbij, en met wat er waar moet zijn om het te laten werken'],
  },
  beachhead: {
    en: ['The lowest hanging fruit', 'Finds small groups of people who all need the same thing. The owner asks a few of each to take a small first step, and what they do decides which group comes first. The team captures that group completely, and then the one next to it.', 'A few groups next to each other, and the one to capture first'],
    nl: ['Het laaghangende fruit', 'Zoekt kleine groepen mensen die allemaal hetzelfde nodig hebben. De opdrachtgever vraagt een paar mensen uit elke groep om een kleine eerste stap te zetten, en wat zij doen bepaalt welke groep het eerst komt. Die groep verovert het team helemaal, en daarna de groep ernaast.', 'Een paar groepen naast elkaar, en de groep om eerst te veroveren'],
  },
  offer: {
    en: ['The offer', 'Writes down what people get, what it costs and why they would say yes.', 'The offer, the way a customer reads it'],
    nl: ['Het aanbod', 'Schrijft op wat mensen krijgen, wat het kost en waarom ze ja zouden zeggen.', 'Het aanbod, zoals een klant het leest'],
  },
  funnel: {
    en: ['The marketing and sales funnel', 'Draws the way from never having heard of the business to buying and coming back, with a number to watch at every stage.', 'A description of every stage, with the weakest one named'],
    nl: ['De weg naar een verkoop', 'Beschrijft de weg van nog nooit van het bedrijf gehoord hebben tot kopen en terugkomen, met bij elke stap een getal om te volgen.', 'Een beschrijving van elke stap, met de zwakste aangewezen'],
  },
  pages: {
    en: ['The page', 'Writes the page the business needs most now, ready to put online.', 'The text of the page'],
    nl: ['De pagina', 'Schrijft de pagina die het bedrijf nu het hardst nodig heeft, klaar om online te zetten.', 'De tekst van de pagina'],
  },
  content: {
    en: ['The content plan', 'Writes what to post that week, so that people find the business without ads.', 'The posts for the week, ready to use'],
    nl: ['Het contentplan', 'Schrijft wat er die week geplaatst wordt, zodat mensen het bedrijf zonder advertenties vinden.', 'De berichten voor de week, klaar voor gebruik'],
  },
  ads: {
    en: ['The advertising plan', 'Says where to advertise, for how much a day, and when to stop.', 'The ads, the amount a day and the number at which they stop'],
    nl: ['Het advertentieplan', 'Zegt waar er geadverteerd wordt, voor hoeveel per dag en wanneer het stopt.', 'De advertenties, het bedrag per dag en het getal waarbij ze stoppen'],
  },
  service: {
    en: ['Customer service', 'Writes the answers to what customers ask, and what happens when something goes wrong.', 'The answers to what customers ask most'],
    nl: ['De klantenservice', 'Schrijft de antwoorden op wat klanten vragen, en wat er gebeurt als er iets misgaat.', 'De antwoorden op wat klanten het vaakst vragen'],
  },
  test: {
    en: ['Testing with real people', 'Shows versions to real people. The real numbers of the business decide which one wins.', 'A design report, a launch plan and a test report'],
    nl: ['Testen met echte mensen', 'Laat versies aan echte mensen zien. De echte cijfers van het bedrijf bepalen welke wint.', 'Een ontwerprapport, een draaiboek en een testrapport'],
  },
  lookback: {
    en: ['Looking back', 'Says what worked in the last test, what didn’t, and what the team does differently.', 'The lessons of the last test'],
    nl: ['Terugkijken', 'Zegt wat er werkte in de laatste test, wat niet, en wat het team voortaan anders doet.', 'De lessen van de laatste test'],
  },
  pitstop: {
    en: ['The pit stop', 'Holds everything against the plan: what holds, what doesn’t, and what is still a guess. The team advises to go on, change the plan or stop.', 'An evaluation with advice'],
    nl: ['De pitstop', 'Legt alles naast het plan: wat klopt, wat niet, en wat nog een aanname is. Het team adviseert doorgaan, het plan wijzigen of stoppen.', 'Een evaluatie met een advies'],
  },
  growth: {
    en: ['Watching for growth', 'Notices when more people come by themselves, finds out why, and puts more money towards it.', 'An explanation of the growth, and money set aside for it'],
    nl: ['Letten op groei', 'Merkt het als er vanzelf meer mensen komen, zoekt uit hoe dat komt en geeft er meer geld aan.', 'Een verklaring van de groei, en geld dat ervoor opzijgezet is'],
  },
};

/** A step in the reader's language: { name, what, gives }. One of the owner's own says what the owner wrote. */
export function stepWords(step, lang) {
  if (Object.hasOwn(STEPS, step.id)) { const [name, what, gives] = STEPS[step.id][lang]; return { name, what, gives }; }
  return { name: step.name, what: step.what || step.task || '', gives: (step.parts || []).length > 1 ? step.parts.join(', ') : step.name };
}

/* Of a step that comes with the harness only what the owner chose about it, and all of one the owner made. */
const chosen = steps => (steps || []).map(x => (x.own ? x : { id: x.id, repeat: x.repeat, ask: x.ask, note: x.note || '' }));
/** Whether two plans take the same steps, in the same way. When the harness says better what one of its own steps has to
    do, that gives nobody another plan. */
export const sameSteps = (a, b) => ['steps', 'order', 'beside'].every(k => JSON.stringify(chosen(a[k])) === JSON.stringify(chosen(b[k])));

/* The parts of what the team makes have English names in the record. */
const PARTS = {
  leverage: ['Wat er nu gebeurt', 'Wat er mogelijk wordt', 'Wie het nodig heeft, en waar die vastloopt', 'Wat het werk al doet, voor niets', 'De eerste test, zonder kosten', 'Wiens toestemming of spullen het nodig heeft', 'Wie zou betalen om het te herhalen, en op welke voorwaarden'],
  customers: ['Wie ze zijn', 'Wat ze gedaan willen krijgen', 'Wat hen tegenhoudt', 'Waar ze te vinden zijn', 'De woorden die ze gebruiken', 'Wat nog een aanname is, en hoe dat uit te zoeken is'],
  model: ['Voor wie het is', 'Wat ze terugkrijgen', 'Hoe het bij hen komt', 'Hoe het contact blijft', 'Waar ze voor betalen, en hoe', 'Waar het op draait', 'Wat er gedaan moet worden', 'Wie er ook een deel van doet', 'Wat het kost om het te laten draaien'],
  beachhead: ['Waarom deze groep eerst', 'Hoe het gevraagd wordt, zonder kosten', 'Hoe het team de hele groep verovert', 'Waar het daarna naartoe gaat', 'Wat er tot dan wacht'],
  offer: ['Wat je krijgt', 'Voor wie het is', 'Wat het kost', 'Waarom dit', 'Als het niets voor je is'],
  funnel: ['Hoe mensen het bedrijf vinden', 'Wat ze als eerste zien', 'De eerste kleine stap', 'Hoe ze beslissen om te kopen', 'Na de aankoop', 'Hoe ze terugkomen en het verder vertellen', 'De zwakste stap, en wat daar te testen is'],
  pages: ['Kop', 'Eerste regels', 'Hoe het werkt', 'Wat het kost', 'Vragen die mensen stellen', 'De knop'],
  content: ['Waar deze week over gaat', 'De berichten, klaar voor gebruik', 'Waar en wanneer', 'Waaraan te zien is dat het werkt'],
  ads: ['Waar, en voor wie', 'De advertenties', 'Hoeveel per dag', 'Wat een nieuwe klant mag kosten', 'Wanneer het stopt'],
  service: ['Wat ze het vaakst vragen, met antwoorden', 'Klachten', 'Terugbetalen en opzeggen', 'Wanneer een mens het overneemt'],
  lookback: ['Wat we verwachtten', 'Wat de cijfers zeggen', 'Waar we ernaast zaten', 'Wat we nu anders doen', 'Wat we hierna proberen'],
  pitstop: ['Hoe het bedrijf ervoor staat', 'Wat we maakten, naast het plan', 'Hoe het team werkt', 'Wat we adviseren, en waarom'],
};
PARTS.apart = PARTS.model; /* a business has the same nine parts, whoever it belongs to */

/** How often an amount comes back, in the reader's language. */
export const oftenWord = (every, lang) => ({ once: ['once', 'één keer'], day: ['a day', 'per dag'], week: ['a week', 'per week'], month: ['a month', 'per maand'], year: ['a year', 'per jaar'] }[every] || ['', ''])[lang === 'nl' ? 1 : 0];

/* The ways a business can earn (model.js), in Dutch. */
const SHAPES_NL = {
  direct: 'Mensen betalen voor wat ze krijgen', focus: 'Eén ding, heel goed gedaan', niche: 'Van veel dingen een beetje',
  sides: 'Twee groepen die elkaar nodig hebben', free: 'Voor de meeste mensen gratis', open: 'Samen met anderen',
};
export const shapeName = (id, lang) => (!id ? '' : lang === 'nl' ? SHAPES_NL[id] : SHAPES[id].name);

/* What was taken apart (apart.js), in Dutch: what happens without a part, what to do with a piece, the nine parts in
   the middle of a sentence, and what does the work already (leverage.js). */
const HOLDS_NL = { falls: 'Zonder dit valt het om', worse: 'Zonder dit wordt het slechter', same: 'Niemand zou dit missen' };
const USE_NL = { keep: 'Houden', change: 'Veranderen', leave: 'Weglaten' };
const SHORT_NL = {
  people: 'de mensen voor wie het is', value: 'wat ze terugkrijgen', channels: 'de weg naar hen toe', contact: 'het contact achteraf', income: 'wat ze betalen',
  needs: 'waar het op draait', work: 'het werk zelf', partners: 'de anderen die een deel doen', costs: 'waar het zijn geld aan uitgeeft',
};
const SOURCES_NL = {
  gravity: 'Zwaartekracht', sunlight: 'Zonlicht', wind: 'Wind', temperature: 'Verschillen in temperatuur', waste: 'Reststromen', spare: 'Ruimte, machines en uren die over zijn', interest: 'Eigenbelang',
  attraction: 'Sociale aantrekkingskracht', reputation: 'Een goede naam', competition: 'Concurrentie', network: 'Netwerkeffecten', curiosity: 'Nieuwsgierigheid', knowledge: 'Kennis die er al is',
  information: 'Informatie die er al is', time: 'Tijd en herhaling',
};
export const holdsName = (id, lang) => (!id ? '' : lang === 'nl' ? HOLDS_NL[id] : HOLDS[id].name);
export const useName = (id, lang) => (lang === 'nl' ? USE_NL[id] : USE[id].name);
export const shortPart = (part, lang) => (lang === 'nl' ? SHORT_NL : SHORT)[part];
export const sourceName = (id, lang) => (lang === 'nl' ? SOURCES_NL[id] : SOURCES.find(s => s.id === id).name);
/* What makes a small group of people easy to capture (beachhead.js), as anyone can read it and not only the owner. */
const SIGNS = {
  need: ['They need it now', 'Ze hebben het nu nodig'], reach: ['They can be reached for nothing', 'Ze zijn te bereiken zonder kosten'], open: ['Nobody serves them well', 'Niemand helpt hen goed'],
  pay: ['They decide and pay themselves', 'Ze beslissen en betalen zelf'], ready: ['They can be helped this month', 'Ze zijn deze maand te helpen'], tell: ['They tell each other', 'Ze vertellen het elkaar'],
};
/* What people need, from every side (needs.js), and how anybody knows it. pain and gain: the one that counts most. */
const NEEDS = {
  job: ['What they want to get done', 'Wat ze gedaan willen krijgen'], pains: ['What bothers them', 'Waar ze last van hebben'], gains: ['What they hope for', 'Waar ze op hopen'],
  pain: ['What bothers them most', 'Waar ze het meest last van hebben'], gain: ['What they hope for most', 'Waar ze het meest op hopen'],
};
const GIVES = { pains: ['what takes it away', 'wat dat wegneemt'], gains: ['what brings it', 'wat daarvoor zorgt'] };
const NEED_SURE = { guess: ['still a guess', 'nog een aanname'], heard: ['they said so', 'dat zeiden ze zelf'], seen: ['the owner saw it', 'dat zag de opdrachtgever'] };
const MARKS = { yes: ['Yes', 'Ja'], partly: ['Partly', 'Deels'], no: ['No', 'Nee'] };
/* What became of a group whose people were asked. */
const ASKED = {
  won: ['This group is captured', 'Deze groep is veroverd'], now: ['This group comes first', 'Deze groep komt het eerst'], left: ['The owner gave up on this group', 'De opdrachtgever is met deze groep gestopt'],
  low: ['Enough', 'Genoeg'], high: ['Too few', 'Te weinig'], more: ['Not enough people were asked yet', 'Er zijn nog niet genoeg mensen gevraagd'],
};
/* What has to happen in a group before it is captured completely, in Dutch: as it is, and after "whether". */
const COURSE_NL = {
  same: ['Ze hebben allemaal hetzelfde nodig', 'ze allemaal hetzelfde nodig hebben'], pay: ['Ze betalen, en er blijft iets over', 'ze betalen en er iets overblijft'], back: ['Ze komen uit zichzelf terug', 'ze uit zichzelf terugkomen'],
  come: ['Nieuwe mensen komen uit zichzelf', 'nieuwe mensen uit zichzelf komen'], tell: ['De een brengt de ander mee', 'de een de ander meebrengt'], whole: ['Wie dit nodig heeft, komt bij dit bedrijf', 'iedereen die dit nodig heeft bij dit bedrijf komt'],
};
/* What comes first now in the group the team captures, in Dutch, and then who does what about it, in both languages.
   on, size, loss and all are from before December 2026, when it took a number of people. */
const STAGES_NL = {
  same: 'Ze hebben nog niet allemaal hetzelfde nodig', first: 'Nog niemand betaalt', money: 'Ze betalen, en niemand vulde nog in wat dat oplevert', costs: 'Het levert nog niet meer op dan het kost', back: 'Ze komen nog niet allemaal uit zichzelf terug',
  come: 'Nieuwe mensen komen nog niet uit zichzelf', tell: 'Ze brengen elkaar nog niet mee', whole: 'Een deel van hen gaat nog ergens anders heen', won: 'Deze groep is helemaal veroverd', only: 'Dit bedrijf is het enige',
  nobody: 'De helft is gevraagd, en niemand betaalt', still: 'Er kwam al vier weken niemand bij die betaalt', on: 'In de laatste vier weken kwam er iemand bij die betaalt',
  size: 'Niemand weet hoeveel mensen het er zijn', loss: 'Er betalen er genoeg, maar het levert nog geen geld op', all: 'Iedereen is gevraagd, en er betalen er te weinig',
};
const OTHERS = ['owner', 'Picks another group than #, or lets the team look for one', 'Kiest een andere groep dan #, of laat het team er een zoeken'];
const STAGE_ASKS = {
  same: ['owner', 'Asks the people in # what they need it for, and goes on with the ones who all need the same', 'Vraagt de mensen in # waarvoor ze het nodig hebben, en gaat door met wie hetzelfde nodig heeft'],
  back: ['owner', 'Is there when somebody in # uses it, and finds out what gets in the way', 'Is erbij als iemand uit # het gebruikt, en zoekt uit wat er in de weg zit'],
  come: ['team', 'Lets the others in # see it where they are together already', 'Laat het de anderen in # zien waar ze al bij elkaar zijn'],
  tell: ['owner', 'Asks the happiest one in # to bring along somebody else who needs it', 'Vraagt wie in # er het blijst mee is om iemand mee te brengen die het ook nodig heeft'],
  whole: ['owner', 'Goes to the ones in # who still go somewhere else, and finds out what keeps them there', 'Gaat langs bij wie in # nog ergens anders heen gaat, en zoekt uit wat hen daar houdt'],
  only: ['team', 'Keeps making it better for #, so that nobody comes close', 'Blijft het beter maken voor #, zodat niemand in de buurt komt'],
  first: ['owner', 'Wins the first customer in # by hand, and asks what nearly stopped them', 'Haalt de eerste klant uit # zelf binnen, en vraagt wat die bijna tegenhield'], nobody: OTHERS,
  on: ['team', 'Stays with # until enough of them pay', 'Blijft bij # tot er genoeg betalen'], costs: ['owner', 'Finds out what each customer in # costs, before there are more of them', 'Zoekt uit wat elke klant uit # kost, voordat er meer bij komen'],
  still: ['owner', 'Asks three people in # who said no what stops them', 'Vraagt drie mensen uit # die nee zeiden wat hen tegenhoudt'], size: ['owner', 'Finds out how many people there are in #', 'Zoekt uit hoeveel mensen er in # zitten'],
  money: ['owner', 'Fills in what came in and what went out for #', 'Vult in wat er bij # binnenkwam en wat eruit ging'], loss: ['team', 'Works out how # brings in more than it costs, before anybody else is asked', 'Werkt uit hoe # meer oplevert dan het kost, voordat er anderen gevraagd worden'],
  all: OTHERS, won: ['team', 'Goes on to the people next to #, with what worked there', 'Gaat door naar de mensen naast #, met wat daar werkte'],
};
const either = (words, lang) => words[lang === 'nl' ? 1 : 0];
export const signName = (id, lang) => either(SIGNS[id], lang);
export const needName = (side, lang) => either(NEEDS[side], lang);
export const givesName = (side, lang) => either(GIVES[side], lang);
export const needSure = (known, lang) => either(NEED_SURE[known], lang);
export const markName = (is, lang) => either(MARKS[is], lang);
export const askedName = (state, lang) => either(ASKED[state], lang);
/** What comes first now in the group the team captures. unseen: nobody looked at that yet. */
export const stageName = (stage, lang, unseen = false) => (unseen ? (lang === 'nl' ? `Niemand keek nog of ${COURSE_NL[stage][1]}` : `Nobody looked yet whether ${low(COURSE[stage].name)}`) : lang === 'nl' ? STAGES_NL[stage] : STAGES[stage][0]);
/** One of the things that have to happen there, as a sentence without its full stop. */
export const courseWords = (id, lang) => (lang === 'nl' ? COURSE_NL[id][0] : COURSE[id].name);
/** Who does something about it, the owner or the team, and what. group: what they are called in that sentence. */
export const stageAsk = (stage, group, lang) => { const [who, en, nl] = STAGE_ASKS[stage]; return { who, what: (lang === 'nl' ? nl : en).replace('#', () => group) }; };

/** What was taken apart, in a few words: a business by its name, and an idea or a model by how it starts. */
export function subjectWords(of, lang) {
  const nl = lang === 'nl';
  if (of.kind === 'ours') return nl ? 'dit bedrijf' : 'this business';
  if (of.kind === 'business') return of.text.length > 60 ? `${of.text.slice(0, 58).replace(/\s+\S*$/, '')}…` : of.text;
  return `${of.kind === 'idea' ? (nl ? 'het idee' : 'the idea') : nl ? 'het bedrijfsmodel' : 'the business model'} “${startOf(of)}”`;
}

/** The name of a part of what was made in a step, in the reader's language. */
export function partName(step, name, lang) {
  const names = lang === 'nl' && PARTS[step], i = names ? (LIBRARY.find(s => s.id === step).parts || []).indexOf(PART_WAS[name] || name) : -1;
  return i >= 0 ? names[i] : name;
}
