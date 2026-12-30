/* The facts the project documents are filled with, each read from the record and said in the reader's
   language: what the plan asks, the risks, how a test goes and how it ended. document-write.js puts them in
   order. */
import { ul, p, facts, table, tableNo, say, quoted } from './paper.js';
import { wishesOf, thinSpots, risksOf, parseMetric } from './pve.js';
import { GUARDRAIL } from './experiments.js';
import { FRESH_DAYS } from './data.js';
import { checkLaunch } from './rules.js';
import { parseKit } from './ui.js';
import { PIT_STOP } from './pitstop.js';
import { low, savesOf } from './leverage.js';
import { MODEL, standing, sumsOf } from './model.js';
import { APART, hostOf } from './apart.js';
import { TO_LOSE, TRY_HOURS, HOURS, mostOf } from './stakes.js';
import { BEACH, wonBefore } from './beachhead.js';
import { KINDS, PHASES, askedName, courseWords, didWords, needName, needSure, oftenWord, shapeName, shortPart, stageAsk, stageName, stepWords, subjectWords, whenMade } from './document-words.js';
import { cap, addDays, localDay } from './plain.js';
import { OWNER } from './util.js';
import { byHand } from './edge.js';

const DAY = 86400000;
const CAPTURED = ['won', 'only'];
const sum = list => list.reduce((t, x) => t + x, 0);
const iso = t => new Date(t).toISOString();
const bare = text => text.replace(/[.!]+$/, '');
/** In the middle of a sentence: the first letter small, but not of a name or an abbreviation. */
export const lower = x => (/^(?:[A-Z][a-z’]|A )/.test(x) ? x[0].toLowerCase() + x.slice(1) : x);

export class Facts {
  /** s: speaks the reader's language (plain.js). hands: who builds what a test needs, the team itself, or the
      owner with the team's texts. off: the kinds of documents the owner doesn't want. */
  constructor(h, s, { hands = 'team', off = [] } = {}) {
    Object.assign(this, { h, s, t: s.t, hands, off });
    this.owner = s.t('The owner', 'De opdrachtgever');
    this.team = s.t('The team', 'Het team');
    this.system = s.t('The system', 'Het systeem');
  }

  question(kind) { return KINDS[kind][this.s.lang][1]; }

  builder() { return this.hands === 'owner' ? this.owner : this.team; }

  /* ---- the plan ---- */

  /** What the plan promises. over: the project has ended, and whether it was delivered is another matter. */
  offer(doc, over = false) {
    const { t } = this, { deliverable, audience, outcome } = doc.deliver;
    return [[over ? t('What it had to deliver', 'Wat het moest leveren') : t('What is delivered', 'Wat er geleverd wordt'), deliverable], [t('For whom', 'Voor wie'), audience],
      [over ? t('What it had to bring', 'Wat het moest opleveren') : t('What it should bring', 'Wat het moet opleveren'), outcome]];
  }

  /** What a change is worth to the people who need it, as a row of facts: the opportunity cost it saves
      (leverage.js). saves: what is known about it, or null. currency: what it is counted in, when that isn't the
      owner's own. */
  worth(saves, currency) {
    if (!saves) return [];
    const { t, s } = this, { what, use, amount, every, worth, known, source } = saves;
    const often = oftenWord(every, s.lang);
    return [[t('Opportunity cost saved', 'Bespaarde opportuniteitskosten'), [
      t('What people get back: ', 'Wat mensen terugkrijgen: ') + (amount == null ? low(what) : `${s.num(amount)} ${low(what)} ${often}`),
      worth === 0 ? t('They have no other use for it, so it saves them nothing yet', 'Ze hebben er geen andere bestemming voor, dus het bespaart hun nog niets') : t('The best other thing they would do with it: ', 'Wat ze er het liefst mee zouden doen: ') + low(use),
      worth ? t(`What that is worth to them: ${s.money(worth, currency)} ${often}`, `Wat dat hun waard is: ${s.money(worth, currency)} ${often}`) : worth === 0 ? '' : t('What that is worth to them isn’t known yet', 'Wat dat hun waard is, is nog niet bekend'),
      known === 'heard' ? t(`They said so themselves: ${source}`, `Dat zeiden ze zelf: ${source}`) : known === 'seen' ? t(`The numbers show it: ${source}`, `De cijfers laten het zien: ${source}`)
        : source ? t(`Still a guess, based on: ${source}`, `Nog een aanname, op basis van: ${source}`) : t('Still a guess', 'Nog een aanname'),
    ].filter(Boolean).join('\n')]];
  }

  /** The same for the change the team builds on, if it did so already at that moment. */
  gain(at) {
    const m = this.h.made.idea();
    return m && m.usedAt <= at ? this.worth(savesOf(m)) : [];
  }

  /** What is still to find out about it, or ''. idea: { saves } of the change the team builds on, if any. */
  unknownWorth(idea) {
    const { t } = this, saves = idea && idea.saves;
    return !idea ? '' : saves && saves.worth === 0 ? t('The people who need the change have no other use for what it gives them back.', 'De mensen die de verandering nodig hebben, hebben geen andere bestemming voor wat ze terugkrijgen.')
      : !saves || saves.known === 'guess' ? t('Nobody knows for sure yet what the change is worth to the people who need it.', 'Niemand weet nog zeker wat de verandering waard is voor de mensen die haar nodig hebben.') : '';
  }

  /** What is left of what one customer pays, what one costs at the start, and from how many it pays for itself, a line
      for each. model: income, each and fixed (model.js). currency: as with worth. */
  leaves(model, currency) {
    const { t, s } = this, x = sumsOf(model), often = x.again ? t('a month', 'per maand') : t('each time', 'per keer'), sales = !x.again;
    const count = n => s.num(n), money = n => s.money(n, currency);
    return [
      x.left === null ? t('Nobody knows yet what is left of what one customer pays', 'Niemand weet nog wat er overblijft van wat één klant betaalt')
        : x.ahead ? t(`One customer pays ${money(-x.first)} more at the start than they cost then, and costs ${money(-x.left)} a month after that`, `Eén klant betaalt aan het begin ${money(-x.first)} meer dan die dan kost, en kost daarna ${money(-x.left)} per maand`)
          : x.left > 0 ? t(`One customer pays ${money(x.in)} ${often} and costs ${money(x.out)}, so ${money(x.left)} is left`, `Eén klant betaalt ${money(x.in)} ${often} en kost ${money(x.out)}, dus er blijft ${money(x.left)} over`)
            : t(`One customer pays ${money(x.in)} ${often} and costs ${money(x.out)}, so nothing is left`, `Eén klant betaalt ${money(x.in)} ${often} en kost ${money(x.out)}, dus er blijft niets over`),
      x.left > 0 && x.first > 0 ? t(`At the start one customer costs ${money(x.first)} as well`, `Aan het begin kost één klant ook nog ${money(x.first)}`) : '',
      x.need === Infinity ? t('It never pays for itself this way', 'Zo verdient het zichzelf nooit terug')
        : x.need === null ? (x.left === null || x.ahead ? '' : t('Nobody knows yet from how many customers it pays for itself', 'Niemand weet nog vanaf hoeveel klanten het zichzelf terugverdient'))
          : sales ? (x.need <= 1 ? (x.need ? t('It pays for itself from one sale a month on', 'Het verdient zichzelf terug vanaf één verkoop per maand') : t('It pays for itself from the first sale on', 'Het verdient zichzelf terug vanaf de eerste verkoop')) : t(`It pays for itself from ${count(x.need)} sales a month on`, `Het verdient zichzelf terug vanaf ${count(x.need)} verkopen per maand`))
            : x.need <= 1 ? t('It pays for itself from the first paying customer on', 'Het verdient zichzelf terug vanaf de eerste betalende klant') : t(`It pays for itself from ${count(x.need)} paying customers on`, `Het verdient zichzelf terug vanaf ${count(x.need)} betalende klanten`),
    ].filter(Boolean);
  }

  /** How the business earns its money, as a row of facts: what one customer pays, costs and leaves, from how many
      it pays for itself, and how much of that is still a guess. m: { title, model, learned, real } of a business
      model (model.js), or nothing. real: what people really paid lately. */
  earns(m) {
    if (!m) return [];
    const { t, s } = this, guesses = this.rests(m).length;
    return [[t('Business model', 'Bedrijfsmodel'), [
      quoted(m.title), shapeName(m.model.shape, s.lang), ...this.leaves(m.model),
      m.real ? s.some(m.real.people, `In the last four weeks one person really paid: ${s.money(m.real.average)}|In the last four weeks # people really paid, ${s.money(m.real.average)} each on average`, `In de laatste vier weken betaalde één persoon echt: ${s.money(m.real.average)}|In de laatste vier weken betaalden # mensen echt, gemiddeld ${s.money(m.real.average)} per persoon`) : '',
      !m.model.must.length ? '' : !guesses ? t('Everything it rests on has been checked', 'Alles waar het op rust, is nagegaan') : s.some(guesses, 'One thing it rests on is still a guess|# things it rests on are still a guess', 'Eén ding waar het op rust, is nog een aanname|# dingen waar het op rust, zijn nog een aanname'),
    ].filter(Boolean).join('\n')]];
  }

  /** What a business model rests on while nobody knows whether it is true, in the words of whoever wrote it. */
  rests(m) { return m ? standing(m).filter(x => x.known === 'guess').map(x => x.text.replace(/\.$/, '')) : []; }

  /** The model the team works from, if it did so already at that moment, or null. */
  modelAt(at) {
    const m = this.h.made.model();
    return m && m.usedAt <= at ? m : null;
  }

  /** The group to capture first, as made.js keeps it (beachKept), if there was one already at that moment, or null. */
  firstAt(at) {
    const m = this.h.made.beach();
    return m && m.focus.at <= at ? this.h.made.beachKept() : null;
  }

  /** What that group is called in a document: once a group is captured, the next one isn't the first any more. */
  firstName(b) { return wonBefore(b) ? this.t('The group to capture now', 'De groep om nu te veroveren') : this.t('The group to capture first', 'De groep om eerst te veroveren'); }

  /** How many of that group pay. need: how many it took, in what a pit stop kept before December 2026. */
  far({ need, paid }) {
    const { t, s } = this;
    return `${paid ? s.some(paid, 'One of them pays|# of them pay', 'Eén van hen betaalt|# van hen betalen') : t('Nobody pays yet', 'Nog niemand betaalt')}${need == null || paid >= need ? '' : t(`, and it takes ${s.num(need)} to win this group`, `, en met ${s.num(need)} is deze groep gewonnen`)}`;
  }

  /** What has happened in that group already, on the way to all of it, as words to put between commas. */
  there(b) { return this.s.and((b.course || []).filter(x => x.is === 'yes').map(x => low(courseWords(x.id, this.s.lang)).replace(/, (?:and|en) .*$/, ''))); }

  /** What they need from every side, as a row of facts: what everything made for them rests on, and how anybody knows
      it. Nothing when nobody wrote it down. */
  needOf({ sides }) {
    const { lang } = this.s;
    return sides ? [[this.t('Their need, from every side', 'Hun behoefte, van alle kanten'), ['job', 'pain', 'gain'].filter(k => sides[k]).map(k => `${needName(k, lang)}: ${quoted(sides[k].what)} (${needSure(sides[k].known, lang)})`).join('\n')]] : [];
  }

  /** The group to capture first, as rows of facts: who they are and what they all need, what they did when they were
      asked, how many pay, what it earned, what has happened there and what comes first now, and where it goes. And what
      they need from every side. b: as firstAt gives it, or as a pit stop kept it. */
  firstGroup(b) {
    if (!b) return [];
    const { t, s } = this, { asked, yes } = b.counts, before = wonBefore(b), { profit } = b, there = CAPTURED.includes(b.stage) ? '' : this.there(b);
    return [[this.firstName(b), [
      `${quoted(b.name)}${b.size === null ? '' : `, ${s.some(b.size, 'one person|about # people', 'één persoon|ongeveer # mensen')}`}`,
      b.same ? t(`They all need this: ${quoted(b.same)}`, `Dit hebben ze allemaal nodig: ${quoted(b.same)}`) : '',
      asked ? t(`${s.num(yes)} of the ${s.num(asked)} who were asked took the small first step`, `${s.num(yes)} van de ${s.num(asked)} die gevraagd werden, ${yes === 1 ? 'zette' : 'zetten'} de kleine eerste stap`) : t('Nobody was asked yet', 'Er is nog niemand gevraagd'),
      this.far(b),
      profit === null ? (b.paid ? t('Nobody filled in yet what came in and what went out', 'Niemand vulde nog in wat er binnenkwam en wat eruit ging') : '')
        : profit > 0 ? t(`It made a profit of ${s.money(profit)} so far`, `Het leverde tot nu toe ${s.money(profit)} winst op`)
          : profit < 0 ? t(`It cost ${s.money(-profit)} more than it brought in`, `Het kostte ${s.money(-profit)} meer dan het opbracht`) : t('It earned nothing so far', 'Het leverde nog niets op'),
      there ? t(`By now ${there}`, `Tot nu toe geldt: ${there}`) : '',
      ['first', 'costs'].includes(b.stage) || (b.stage === 'only' && b.only) ? '' : stageName(b.stage, s.lang, b.unseen),
      before ? s.some(before, 'One group was captured before this one|# groups were captured before this one', 'Eén groep is hiervoor al veroverd|# groepen zijn hiervoor al veroverd') : '',
      !b.only ? '' : b.stage === 'only' ? t(`Nobody is left: this business is the only one in ${quoted(b.only)}`, `Er is niemand meer over: dit bedrijf is het enige in ${quoted(b.only)}`)
        : t(`Where it goes: group by group, until this business is the only one in ${quoted(b.only)}`, `Waar het naartoe gaat: groep voor groep, tot dit bedrijf het enige is in ${quoted(b.only)}`),
    ].filter(Boolean).join('\n')], ...this.needOf(b)];
  }

  /** Whether it goes the right way with that group: it is captured, or it fits them and now it has to grow. */
  goesWell({ stage }) { return [...CAPTURED, 'come', 'tell', 'whole', 'on'].includes(stage); }

  /** How it goes with that group, in a sentence or two. */
  groupText(b) {
    const { t } = this, says = stageName(b.stage, this.s.lang, b.unseen), name = quoted(b.name);
    return b.stage === 'only' ? t(`The group ${name} is captured completely, and nobody is left. This business is the only one.`, `De groep ${name} is helemaal veroverd, en er is niemand meer over. Dit bedrijf is het enige.`)
      : b.stage === 'won' ? t(`The group ${name} is captured completely.`, `De groep ${name} is helemaal veroverd.`)
        : ['come', 'tell', 'whole'].includes(b.stage) ? t(`It fits the group ${name}: they all need the same, they pay, and they come back by themselves. ${says}.`, `Het past bij de groep ${name}: ze hebben allemaal hetzelfde nodig, ze betalen, en ze komen uit zichzelf terug. ${says}.`)
          : t(`The group ${name} isn’t captured yet. ${says}.`, `De groep ${name} is nog niet veroverd. ${says}.`);
  }

  /** What to do about it, as a recommendation. when: by when. */
  firstAsk(b, when) {
    const { who, what } = stageAsk(b.stage, quoted(b.name), this.s.lang);
    return [this[who], what, when];
  }

  /** What to ask these people about what they need, as a recommendation, while that is still a guess. */
  needAsk({ name, stage, sides }, when) {
    const { t } = this;
    return sides && !CAPTURED.includes(stage) && Object.values(sides).some(x => x.known === 'guess') ? [this.owner, t(`Asks the people in ${quoted(name)} what they did the last time it came up, and what was the worst part of it`, `Vraagt de mensen in ${quoted(name)} wat ze de laatste keer deden, en wat daar het vervelendst aan was`), when] : null;
  }

  /** Every group whose people were asked, with what they did, as a table and the sentence that leads to it, or null. */
  askedPeople() {
    const { t, s } = this, all = this.h.made.groupsTried(), of = x => t(`${s.num(x.counts.yes)} of ${s.num(x.counts.asked)}`, `${s.num(x.counts.yes)} van de ${s.num(x.counts.asked)}`);
    return all.length ? [
      p(t(`Table ${tableNo('asked')} gives what people did when they were asked. Their numbers decide which group comes first, and not what the team expects.`, `Tabel ${tableNo('asked')} geeft wat mensen deden toen het hun gevraagd werd. Hun cijfers bepalen welke groep het eerst komt, en niet wat het team verwacht.`)),
      table('asked', t('The groups that were asked, and what they did', 'De groepen die gevraagd zijn, en wat ze deden'), [t('Group', 'Groep'), t('Took the first step', 'Zette de eerste stap'), t('Pays', 'Betaalt'), t('What that means', 'Wat dat betekent')],
        all.map(x => [x.name, of(x), s.num(x.counts.paid), askedName(x.state, s.lang)])),
    ] : null;
  }

  /** What was taken apart to learn from, as a row of facts: what each comes down to, what it would fall over without,
      and what this business can use of it. all: [{ apart }] (apart.js). */
  learnt(all = []) {
    const { t, s } = this;
    return all.length ? [[t('Taken apart, to learn from', 'Ontleed, om van te leren'), all.flatMap(({ apart: a }) => {
      const falls = this.partsThat(a, 'falls'), use = a.use.filter(x => x.what !== 'leave').map(x => quoted(x.text));
      return [
        `${cap(subjectWords(a.of, s.lang))}${a.core ? `: ${quoted(a.core)}` : ''}`,
        falls ? t(`It falls over without ${falls}`, `Zonder ${falls} valt het om`) : '',
        use.length ? t(`What this business can use of it: ${s.and(use)}`, `Wat dit bedrijf ervan kan gebruiken: ${s.and(use)}`) : '',
      ].filter(Boolean);
    }).join('\n')]] : [];
  }

  /** The parts of it for which the same happens when they are taken out, as you say them in a sentence, or ''. */
  partsThat(a, holds) { return this.s.and(a.about.filter(x => x.holds === holds).map(x => shortPart(x.part, this.s.lang))); }

  /** How anyone knows one of its parts. */
  sure(a, x) {
    const { t, s } = this, hosts = s.and([...new Set((x.facts || []).map(n => hostOf((a.facts.find(f => f.n === n) || {}).url)).filter(Boolean))]);
    return x.known === 'found' ? t(`Found on ${hosts}`, `Gevonden op ${hosts}`) : x.known === 'said' ? t('The owner said so', 'De opdrachtgever zei het')
      : x.known === 'seen' ? t(`The numbers show it: ${x.source}`, `De cijfers laten het zien: ${x.source}`) : t('A guess', 'Een aanname');
  }

  /** What was taken apart and in use already at that moment. */
  takenAt(at) { return this.h.made.apart().filter(m => m.usedAt <= at); }

  /** The most a plan allows of something, or null when it doesn't say. */
  most(doc, name) {
    const limits = ['requirements', 'constraints'].flatMap(k => doc[k]).map(x => x.metric).filter(m => m && m.name === name && !m.per && String(m.op).startsWith('<')).map(m => m.value);
    return limits.length ? Math.min(...limits) : null;
  }

  /** The most a plan lets the business spend in a day, or null. */
  budgetOf(doc) { return this.most(doc, 'daily_spend'); }

  /** What a plan says the owner can miss on trying things out, in all, and their own hours a week for it. Null for a plan
      that doesn't say: then a meeting decides on everything beforehand (stakes.js). */
  missOf(doc) {
    const total = this.most(doc, TO_LOSE), hours = this.most(doc, TRY_HOURS);
    return total == null ? null : { total, hours: hours == null ? HOURS : hours };
  }

  /** The same in words. short: without the most that one try may cost, for a summary; or only the money. */
  miss({ total, hours }, { short = false } = {}) {
    const { t, s } = this;
    if (short === 'money') return total ? t(`At most ${s.money(total)} in all`, `Hoogstens ${s.money(total)} in totaal`) : t('No money', 'Geen geld');
    return total ? t(`At most ${s.money(total)} in all, and ${this.time(hours)} of the owner’s time a week`, `Hoogstens ${s.money(total)} in totaal, en ${this.time(hours)} per week van de opdrachtgever`)
      + (short ? '' : t(`. One try may cost at most ${s.money(mostOf(total))}`, `. Eén poging mag hoogstens ${s.money(mostOf(total))} kosten`))
      : t(`No money, only ${this.time(hours)} of the owner’s time a week`, `Geen geld, alleen ${this.time(hours)} per week van de opdrachtgever`);
  }

  /** How long somebody works on something: 45 minutes, or 2.5 hours. */
  time(hours) {
    const { t, s } = this, minutes = Math.round(hours * 60), half = s.num(Math.round(minutes / 30) / 2);
    return minutes < 90 ? s.count(minutes, 'minute|minutes', 'minuut|minuten') : t(`${half} hours`, `${half} uur`);
  }

  /** What the business may spend. short: only for a day, for a summary. */
  budget(limit, { short = false } = {}) {
    const { t, s } = this;
    return limit == null ? t('No limit has been agreed yet', 'Er is nog geen grens afgesproken')
      : limit === 0 ? t('Nothing: the business starts without spending money', 'Niets: het bedrijf begint zonder geld uit te geven')
        : short ? t(`At most ${s.money(limit)} a day`, `Hoogstens ${s.money(limit)} per dag`)
        : t(`At most ${s.money(limit)} a day, so at most ${s.money(limit * 7)} a week`, `Hoogstens ${s.money(limit)} per dag, dus hoogstens ${s.money(limit * 7)} per week`);
  }

  /** How many agents that budget pays for. */
  seats(limit) {
    const { perAgent, min, max } = this.h.policy().team;
    return limit == null ? min : Math.min(max, Math.max(min, Math.floor(limit / perAgent + 1e-9)));
  }

  wishes(list) {
    const { t } = this;
    const weight = { high: t('Matters most', 'Weegt het zwaarst'), normal: t('Matters', 'Telt mee'), low: t('Nice to have', 'Mooi meegenomen') };
    const known = w => (w.known === 'heard' ? t(`Customers said so: ${w.source}`, `Klanten zeiden het: ${w.source}`) : w.known === 'seen' ? t(`The numbers show it: ${w.source}`, `De cijfers laten het zien: ${w.source}`) : t('Still a guess', 'Nog een aanname'));
    return list.length ? [
      p(t(`Table ${tableNo('wishes')} gives what these people want, how much it matters to them and how that is known.`, `Tabel ${tableNo('wishes')} geeft wat deze mensen willen, hoe zwaar dat voor hen weegt en hoe dat bekend is.`)),
      table('wishes', t('What people want', 'Wat mensen willen'), [t('Wish', 'Wens'), t('Weight', 'Gewicht'), t('How it is known', 'Hoe dat bekend is')], list.map(w => [w.who ? `${w.text}\n(${w.who})` : w.text, weight[w.importance], known(w)])),
    ] : p(t('What these people want, in their own words, hasn’t been written down yet.', 'Wat deze mensen willen, in hun eigen woorden, is nog niet opgeschreven.'));
  }

  goals(doc) {
    const { t } = this;
    return doc.preferences.length ? [p(t('The project succeeds when this improves:', 'Het project slaagt als dit beter wordt:')), ul(doc.preferences.map(x => this.item(x, 'preferences')))] : null;
  }

  settled(doc) { return facts(doc.direction.map(d => [d.label || this.t('Decided', 'Besloten'), d.value])); }

  /** An item of the plan with its number in words. */
  item(x, section) {
    const { s } = this;
    return [x.text, x.metric && s.metric(x.metric, section), x.ui && this.kit(x.ui)].filter(Boolean).join('\n');
  }

  itemText(ref) { const f = this.h.pve.resolve(ref); return f && f.item ? f.item.text : ''; }

  kit(ui) {
    const { t, s } = this;
    let k = null;
    try { k = parseKit(ui); } catch { return ''; }
    if (!k) return '';
    return t(`Built with ${s.and(k.libraries)}${k.effects.length ? `. Effects from ${s.and(k.effects)}, at most ${k.maxEffects} on a page` : ''}`, `Gebouwd met ${s.and(k.libraries)}${k.effects.length ? `. Effecten van ${s.and(k.effects)}, hoogstens ${k.maxEffects} per pagina` : ''}`);
  }

  /** Where the plan itself still says too little. */
  thin(doc) {
    const { t, s } = this;
    const text = ids => s.and(ids.map(id => wishesOf(doc).find(w => w.id === id)).filter(Boolean).map(w => quoted(w.text)));
    return thinSpots(doc).map(x => ({
      problem: () => t('Which problem it solves.', 'Welk probleem het oplost.'),
      wishes: () => t('What the people it is for want, in their own words.', 'Wat de mensen voor wie het bedoeld is willen, in hun eigen woorden.'),
      guess: () => t(`Whether people really want this: ${text(x.ids)}. No customer has said it, and no number shows it.`, `Of mensen dit echt willen: ${text(x.ids)}. Geen klant heeft het gezegd, en geen cijfer laat het zien.`),
      unanswered: () => t(`How the plan answers this wish: ${text(x.ids)}.`, `Hoe het plan deze wens beantwoordt: ${text(x.ids)}.`),
      no_origin: () => t(`Who asked for ${s.some(x.ids.length, 'one of the points|# of the points', '')} in the plan.`, `Wie om ${s.some(x.ids.length, '', 'een van de punten|# van de punten')} in het plan heeft gevraagd.`),
    }[x.kind] || (() => ''))()).filter(Boolean);
  }

  /** What can go wrong and what is done about it: what the plan names itself, and then what follows from it. sees: what
      this business sees that others don't, as seesAt gives it. */
  risks(doc, steps, limit, sees = null) {
    const { t, s } = this, edge = sees && sees.corner === 'edge';
    const guesses = wishesOf(doc).filter(w => w.known === 'guess'), tests = steps.steps.some(x => x.type === 'test'), stops = steps.steps.some(x => x.id === PIT_STOP);
    const loose = doc.requirements.filter(x => !x.metric), first = steps.steps.some(x => x.id === BEACH);
    return [
      ...risksOf(doc).map(r => [r.risk, r.measure || t('The team watches for it. The owner decides when it happens.', 'Het team let erop. De opdrachtgever beslist als het gebeurt.')]),
      sees && !sees.corner && !sees.so ? [t('Most people turn out to be right about the problem, and this business isn’t', 'De meeste mensen blijken gelijk te hebben over het probleem, en dit bedrijf niet'),
        t('The team looks for a test that shows who is right, before more is built on it. When most people turn out to be right, the team makes again what it made on that.', 'Het team zoekt een test die laat zien wie er gelijk heeft, voordat er meer op gebouwd wordt. Blijken de meeste mensen gelijk te hebben, dan maakt het team opnieuw wat het daarop maakte.')] : null,
      edge || (sees && sees.corner === 'shared') ? [edge ? t('Others come to see it too, and do the same', 'Anderen gaan het ook zien, en doen hetzelfde') : t('Others do the same, because most people see it too', 'Anderen doen hetzelfde, omdat de meeste mensen het ook zien'),
        t(`${edge && first ? 'The first group is captured completely before the business goes on to the next one. ' : ''}The team keeps looking for what most people get wrong.`, `${edge && first ? 'De eerste groep wordt helemaal veroverd voordat het bedrijf doorgaat naar de volgende. ' : ''}Het team blijft zoeken naar wat de meeste mensen verkeerd zien.`)] : null,
      guesses.length ? [t(`People may not really want this: ${s.and(guesses.map(w => quoted(w.text)))}`, `Mensen willen dit misschien niet echt: ${s.and(guesses.map(w => quoted(w.text)))}`),
        tests ? t('Ask a few customers first. The first test shows it with real people, before more is built.', 'Vraag het eerst aan een paar klanten. De eerste test laat het bij echte mensen zien, voordat er meer gebouwd wordt.') : t('Ask a few customers before more is made.', 'Vraag het aan een paar klanten voordat er meer gemaakt wordt.')] : null,
      first ? [t('The people the business starts with don’t really need it, or don’t all need the same', 'De mensen waar het bedrijf mee begint, hebben het niet echt nodig, of niet allemaal hetzelfde'),
        t('The owner first asks a few people of more than one group to take a small step, for nothing. What they do decides which group comes first. That group gets smaller until everybody in it needs the same.', 'De opdrachtgever vraagt eerst een paar mensen uit meer dan één groep om een kleine stap te zetten, zonder kosten. Wat zij doen, bepaalt welke groep het eerst komt. Die groep wordt kleiner tot iedereen erin hetzelfde nodig heeft.')] : null,
      first ? [t('The business goes on to the next group too early', 'Het bedrijf gaat te vroeg door naar de volgende groep'),
        t('A group is captured when its people pay and come back, new ones come by themselves, and nobody there goes elsewhere. Until then the other groups wait.', 'Een groep is veroverd als de mensen betalen en terugkomen, nieuwe mensen uit zichzelf komen, en niemand er nog ergens anders heen gaat. Tot dat moment wachten de andere groepen.')] : null,
      limit === 0 ? [t('Too few people come by, because nothing is spent on advertising', 'Er komen te weinig mensen langs, omdat er niets aan reclame wordt uitgegeven'), t('Go where these people are already. The progress report shows every week how many came.', 'Ga naar waar deze mensen al zijn. Het voortgangsrapport laat elke week zien hoeveel er kwamen.')]
        : limit ? [t('More money goes out than comes in', 'Er gaat meer geld uit dan er binnenkomt'), t(`The team can’t go over ${s.money(limit)} a day. Every report shows what came in and what went out.`, `Het team kan niet boven ${s.money(limit)} per dag uitkomen. Elk rapport laat zien wat er binnenkwam en wat eruit ging.`)] : null,
      tests ? [t('A test ends without an answer, because too few people came by', 'Een test eindigt zonder antwoord, omdat er te weinig mensen langskwamen'), t('The design report says beforehand how many people are needed. Without enough people nobody wins, and everything stays as it was.', 'Het ontwerprapport zegt vooraf hoeveel mensen er nodig zijn. Zonder genoeg mensen wint er niemand, en blijft alles zoals het was.')] : null,
      ...(this.missOf(doc) ? [
        [t('What did best was luck', 'Wat het beste deed, had geluk'), t('The best one goes once more, with other people. It only stays when it does better again.', 'De beste gaat nog een keer, bij andere mensen. Die blijft alleen als hij het opnieuw beter doet.')],
        [t('Trying things out costs more than the owner can miss', 'Uitproberen kost meer dan de opdrachtgever kan missen'), t('What can be lost with something is written down before anybody sees it. As soon as that is much, the owner decides.', 'Wat er met iets te verliezen valt, staat op papier voordat iemand het ziet. Zodra dat veel is, beslist de opdrachtgever.')],
      ] : []),
      [t('The numbers don’t come in, or don’t add up', 'De cijfers komen niet binnen, of kloppen niet'), t('Nothing is decided on old or missing numbers. The progress report names the source that is late.', 'Er wordt niets beslist op oude of ontbrekende cijfers. Het voortgangsrapport noemt de bron die achterloopt.')],
      loose.length ? [t(`No number shows it when this goes wrong: ${s.and(loose.slice(0, 3).map(x => quoted(x.text)))}`, `Geen cijfer laat het zien als dit misgaat: ${s.and(loose.slice(0, 3).map(x => quoted(x.text)))}`),
        stops ? t('Someone checks it on every task, and again at the pit stop.', 'Iemand controleert het bij elke taak, en opnieuw bij de pitstop.') : t('Someone checks it on every task.', 'Iemand controleert het bij elke taak.')] : null,
    ].filter(Boolean);
  }

  /* ---- the steps, the phases and the people ---- */

  step(x) { return stepWords(x, this.s.lang); }

  /** The step something was made in, also when the owner has unplugged it since. */
  stepOf(made) { return this.step(this.h.workflow.known(made.step) || { id: made.step, name: made.name }); }

  often(x, tests) {
    const { t } = this;
    if (x.type === 'growth') return t('All the time', 'Doorlopend');
    if (x.id === BEACH) return t('Again once a group is captured', 'Opnieuw zodra een groep veroverd is');
    if (x.type !== 'make') return tests ? t('In every round', 'In elke ronde') : t('Once', 'Eén keer');
    return { once: t('Once', 'Eén keer'), round: t('After every test', 'Na elke test'), week: t('Every week', 'Elke week') }[x.repeat] || t('Once', 'Eén keer');
  }

  /** Where the owner decides, in this workflow. doc: the plan says whether what can be lost makes the difference. short:
      what is chosen at the start in a few words, for a summary. */
  decides(steps, doc, { short = false } = {}) {
    const { t } = this, miss = this.missOf(doc);
    const first = [
      steps.steps.some(x => x.ask && x.id === APART) ? t('on what the team learns from a business it takes apart', 'over wat het team leert van een bedrijf dat het ontleedt') : '',
      steps.steps.some(x => x.ask && x.id === MODEL) ? t('on the business model', 'over het bedrijfsmodel') : '',
      steps.steps.some(x => x.id === BEACH) ? t('on the small groups that are asked first', 'over de kleine groepen die het eerst gevraagd worden') : '',
    ].filter(Boolean);
    return [
      ...(short && first.join(' ').length > 30 ? [t('on the first choices', 'over de eerste keuzes')] : first),
      miss ? t('on everything with which much can be lost', 'over alles waar veel mee te verliezen valt') : '',
      !miss && steps.steps.some(x => x.ask && ![PIT_STOP, MODEL, APART, BEACH].includes(x.id)) ? t('on what customers will read', 'over wat klanten te lezen krijgen') : '',
      !miss && steps.steps.some(x => x.type === 'test') ? t('before a test starts', 'voordat een test begint') : '',
      steps.steps.some(x => x.id === PIT_STOP) ? t('at every pit stop', 'bij elke pitstop') : '',
      t('on every change to this plan', 'over elke wijziging in dit plan'),
    ].filter(Boolean);
  }

  /** The kinds of documents this project gets. */
  kinds(steps) {
    const tests = steps.steps.some(x => x.type === 'test'), stops = steps.steps.some(x => x.id === PIT_STOP);
    return Object.keys(KINDS).filter(k => !this.off.includes(k) && (tests || !['launch', 'test'].includes(k)) && (stops || k !== 'evaluation'));
  }

  phase(n) { return `${n}. ${PHASES[n - 1][this.s.lang]}`; }

  papers(steps) {
    const tests = steps.steps.some(x => x.type === 'test');
    return this.kinds(steps).map(k => [this.phase(KINDS[k].phase), KINDS[k][this.s.lang][0], cap(whenMade(k, this.s.lang, tests))]);
  }

  /** Who says yes to what a step delivers. */
  agrees(x, doc) {
    const { t } = this;
    if (this.missOf(doc) && (x.type === 'test' || (this.h.workflow.known(x.id) || x).seen)) return t('Real people, or the owner when much can be lost', 'Echte mensen, of de opdrachtgever als er veel te verliezen valt');
    return x.ask || x.type === 'test' ? this.owner : this.team;
  }

  phases(steps, tests, stops, doc) {
    const { t, s } = this, miss = this.missOf(doc);
    const before = steps.order.filter(x => x.type !== 'test' && x.repeat !== 'round').map(x => lower(this.step(x).name));
    const first = before.length ? t(`First: ${s.and(before)}.`, `Eerst: ${s.and(before)}.`) : '';
    return [
      [t('The idea becomes a proposal', 'Het idee wordt een voorstel'), t('The owner decides to work it out', 'De opdrachtgever besluit het uit te werken')],
      [t('The proposal becomes this plan', 'Het voorstel wordt dit plan'), t('The owner agrees to the plan', 'De opdrachtgever gaat akkoord met het plan')],
      tests ? [first ? `${first} ${t('Then the team designs a test', 'Daarna ontwerpt het team een test')}` : t('The team designs a test', 'Het team ontwerpt een test'), miss ? t('The team has put its versions side by side, or picked one', 'Het team heeft zijn versies naast elkaar gezet, of er één gekozen') : t('The team has picked a design in a meeting', 'Het team heeft in een vergadering een ontwerp gekozen')] : [first || t('The team does its steps', 'Het team doet zijn stappen'), t('Every step has been done once', 'Elke stap is één keer gedaan')],
      tests ? [t('What the test needs is made ready', 'Wat de test nodig heeft, wordt klaargezet'), miss ? t('People can see every version', 'Mensen kunnen elke versie zien') : t('The owner says yes to the start', 'De opdrachtgever zegt ja tegen de start')] : [t('What was made is put into use', 'Wat er gemaakt is, wordt in gebruik genomen'), t('Customers can see it', 'Klanten kunnen het zien')],
      [tests ? t('Real people see the versions, and the numbers come in', 'Echte mensen zien de versies, en de cijfers komen binnen') : t('The work repeats every week, and the numbers come in', 'Het werk herhaalt zich elke week, en de cijfers komen binnen'),
        stops ? t('The owner decides at the pit stop: go on, change the plan or stop', 'De opdrachtgever beslist bij de pitstop: doorgaan, het plan wijzigen of stoppen') : tests ? t('The numbers show which version stays', 'De cijfers laten zien welke versie blijft') : t('The owner ends the project', 'De opdrachtgever beëindigt het project')],
      [t('The result is held against this plan, and what is left is handed over', 'Het resultaat wordt naast dit plan gelegd, en wat er nog ligt wordt overgedragen'), t('The owner closes the project', 'De opdrachtgever sluit het project af')],
    ].map((row, i) => [this.phase(i + 1), ...row]);
  }

  people(steps, doc) {
    const { t, s, h } = this;
    const team = h.activeAgents(), outside = team.filter(a => a.outside), size = team.length || this.seats(this.budgetOf(h.pve.root()));
    const asks = steps.steps.some(x => x.id === BEACH) ? t(' Asks a few people of each group to take a small first step.', ' Vraagt een paar mensen uit elke groep om een kleine eerste stap te zetten.') : '';
    return [
      [this.owner, t(`Is the client: agrees to the plan, makes sure the real numbers come in, and decides ${s.and(this.decides(steps, doc))}.`, `Is de opdrachtgever: gaat akkoord met het plan, zorgt dat de echte cijfers binnenkomen, en beslist ${s.and(this.decides(steps, doc))}.`)
        .replace('Is de opdrachtgever: gaat', 'Gaat') + asks],
      [t(`The team, ${s.some(size, '# AI agent|# AI agents', '')}`, `Het team, ${s.some(size, '', '# AI-agent|# AI-agents')}`), t('Does the work and decides together. Nobody leads: the whole team is responsible for everything.', 'Doet het werk en beslist samen. Niemand heeft de leiding: het hele team is overal verantwoordelijk voor.')],
      outside.length ? [s.and(outside.map(a => a.name || a.id)), t('On the team, brought in by the owner from outside. Has the same vote as the others.', 'In het team, door de opdrachtgever van buiten ingebracht. Heeft dezelfde stem als de anderen.')] : null,
      [this.system, t('Guards the limits and the way of working, keeps the record, and makes these documents.', 'Bewaakt de grenzen en de manier van werken, houdt alles bij, en maakt deze documenten.')],
    ];
  }

  /** What the team may do without asking. */
  room(doc) {
    const { t, s } = this, miss = this.missOf(doc);
    const { limits } = this.h.autonomy.team();
    if (miss) {
      return say(t('The team tries things out by itself as long as little can be lost with them, and what people do decides', 'Het team probeert zelf dingen uit zolang er weinig mee te verliezen valt, en wat mensen doen, beslist'),
        t('As soon as much can be lost, it waits for the owner', 'Zodra er veel te verliezen valt, wacht het op de opdrachtgever'),
        limits.dailySpend > 0 ? t(`It may spend up to ${s.money(limits.dailySpend)} a day`, `Het mag tot ${s.money(limits.dailySpend)} per dag uitgeven`) : '');
    }
    const may = [limits.dailySpend > 0 ? t(`spend up to ${s.money(limits.dailySpend)} a day`, `tot ${s.money(limits.dailySpend)} per dag uitgeven`) : '', limits.launchAlone ? t('start a test', 'een test starten') : ''].filter(Boolean);
    return may.length ? t(`By itself the team may ${s.and(may)}. Everything else waits for the owner.`, `Het team mag zelf ${s.and(may)}. Al het andere wacht op de opdrachtgever.`)
      : t('The team has no room of its own yet: the owner says yes before money is spent or a test starts. It gets more room when its forecasts turn out right.', 'Het team heeft nog geen eigen ruimte: de opdrachtgever zegt ja voordat er geld wordt uitgegeven of een test begint. Het krijgt meer ruimte als zijn voorspellingen uitkomen.');
  }

  /* ---- what others don't see (edge.js) ---- */

  /** What this business sees that others don't, with what was found out about it by then, or null. doc: the plan of that
      moment. */
  seesAt(at, doc = this.h.pve.root()) { return this.h.edge.now({ at, plan: (doc && doc.belief) || null }); }

  /** The two sides of it, a line for each. */
  views({ most, instead }) {
    const { t } = this;
    return [t(`Most people think: ${quoted(most)}`, `De meeste mensen denken: ${quoted(most)}`), t(`This business sees it differently: ${quoted(instead)}`, `Dit bedrijf ziet het anders: ${quoted(instead)}`)];
  }

  /** It as a row of facts: both sides, where it comes from, and what was found out so far. x: as edge.js gives it, or as a
      pit stop kept it. */
  unseen(x) {
    if (!x) return [];
    const { t, s } = this, { others, so, corner, said = [] } = x, words = said.slice(-3).map(y => quoted(y.text));
    const seen = so && (so.test ? t(`the test ${quoted(so.title)}`, `de test ${quoted(so.title)}`) : so.title ? t(`the first test of ${quoted(so.title)}`, `de eerste test van ${quoted(so.title)}`) : bare(so.text));
    return [[t('What others don’t see', 'Wat anderen niet zien'), [
      ...this.views(x),
      x.saw ? t(`Why: ${bare(x.saw)}`, `Waarom: ${bare(x.saw)}`) : '',
      x.who ? t(`Who feels it already: ${x.who}`, `Wie het al voelt: ${x.who}`) : '',
      x.test && !so ? t(`What shows who is right: ${bare(x.test)}`, `Waaraan te zien is wie er gelijk heeft: ${bare(x.test)}`) : '',
      !others ? '' : others.is === 'yes' ? t(`Most people do think that: ${bare(others.text)}`, `De meeste mensen denken dat inderdaad: ${bare(others.text)}`) : t(`Most people see it the same way: ${bare(others.text)}`, `De meeste mensen zien het net zo: ${bare(others.text)}`),
      !so ? '' : so.is === 'yes' ? t(`What people did shows that it is so: ${seen}`, `Uit wat mensen deden, blijkt dat het zo is: ${seen}`) : t(`What people did shows that it isn’t so: ${seen}`, `Uit wat mensen deden, blijkt dat het niet zo is: ${seen}`),
      words.length ? t(`People who see it too say: ${s.and(words)}`, `Mensen die het ook zo zien, zeggen: ${s.and(words)}`) : '',
      corner === 'edge' ? (x.again ? t('That is its edge, but it was found out a while ago: others may see it by now', 'Dat is zijn voorsprong, maar het is een tijd geleden nagegaan: anderen zien het nu misschien ook') : t('That is its edge, for as long as others don’t see it', 'Dat is zijn voorsprong, zolang anderen het niet zien'))
        : corner === 'shared' ? t('So it is no edge: others can do the same', 'Het is dus geen voorsprong: anderen kunnen hetzelfde doen')
          : corner === 'nobody' ? t('So nobody had it right, and what is really going on can be the edge', 'Niemand had het dus goed, en wat er echt speelt, kan de voorsprong zijn')
            : corner ? t('So nothing is built on it', 'Er wordt dus niets op gebouwd')
              : others ? t('Nobody knows yet whether they are wrong', 'Niemand weet nog of ze ongelijk hebben')
                : so ? t('Nobody checked yet whether most people really think otherwise', 'Niemand ging nog na of de meeste mensen echt anders denken')
                  : t('Nobody checked yet whether most people think that, or whether they are wrong', 'Niemand ging nog na of de meeste mensen dat denken, en of ze ongelijk hebben'),
    ].filter(Boolean).join('\n')]];
  }

  /** What nobody knows yet about it, in a sentence or two, or ''. item: in a list of such things, which starts with “whether”. */
  unknownOf(x, item = false) {
    const { t } = this, start = item ? t('Whether', 'Of') : t('Nobody knows yet whether', 'Niemand weet nog of'), most = x && quoted(x.most);
    if (x && x.corner === 'edge' && byHand(x)) return t(`${start} this also holds for more people: ${quoted(x.instead)}. So far it held in what the owner tried, and luck can play a part in that.`, `${start} dit ook voor meer mensen geldt: ${quoted(x.instead)}. Tot nu toe klopte het bij wat de opdrachtgever zelf probeerde, en daar kan geluk bij zitten.`);
    if (!x || x.corner) return '';
    return x.so ? t(`${start} most people really think this: ${most}. If they see it the way this business does, others can do the same.`, `${start} de meeste mensen dit echt denken: ${most}. Zien zij het net als dit bedrijf, dan kunnen anderen hetzelfde doen.`)
      : x.others ? t(`${start} most people are wrong when they think this: ${most}. Only what people do shows that.`, `${start} de meeste mensen ongelijk hebben als ze dit denken: ${most}. Dat blijkt alleen uit wat mensen doen.`)
        : t(`${start} most people really think this, and whether they are wrong: ${most}. That somebody agrees with this business proves nothing: only what people do shows it.`, `${start} de meeste mensen dit echt denken, en of ze ongelijk hebben: ${most}. Dat iemand het met dit bedrijf eens is, bewijst niets: alleen wat mensen doen, laat het zien.`);
  }

  /** How it turned out, in a few sentences; '' while nobody saw whether it is so and nobody asked around. */
  turnedOut(x) {
    if (!x || !(x.corner || x.so)) return '';
    const { t } = this, most = quoted(x.most), ours = quoted(x.instead);
    return {
      edge: () => t(`Most people think this: ${most}. It turned out to be different: ${ours}. That is an edge, for as long as others don’t see it.`, `De meeste mensen denken dit: ${most}. Het bleek anders te zitten: ${ours}. Dat is een voorsprong, zolang anderen het niet zien.`),
      shared: () => t(`Most people see this too: ${ours}. So others can do the same, and it is no edge.`, `De meeste mensen zien dit ook: ${ours}. Anderen kunnen dus hetzelfde doen, en het is geen voorsprong.`),
      wrong: () => t(`This turned out not to be so: ${ours}.${x.others ? ' Most people were right.' : ''}`, `Dit bleek niet zo te zijn: ${ours}.${x.others ? ' De meeste mensen hadden gelijk.' : ''}`),
      nobody: () => t(`This turned out not to be so, and most people thought the same: ${ours}. What is really going on can be an edge.`, `Dit bleek niet zo te zijn, en de meeste mensen dachten hetzelfde: ${ours}. Wat er echt speelt, kan een voorsprong zijn.`),
    }[x.corner]?.() ?? t(`This turned out to be so: ${ours}. Nobody checked whether most people think otherwise.`, `Dit bleek zo te zijn: ${ours}. Niemand ging na of de meeste mensen er anders over denken.`);
  }

  /** What to do about it now, as recommendations: who finds out what is still open, and what follows when it is no edge. */
  edgeAsks(x, when) {
    if (!x) return [];
    const { t } = this, open = !x.corner;
    return [
      open && !x.others ? [this.owner, t('Asks five people who know this problem what they think about it, without saying first how this business sees it', 'Vraagt vijf mensen die dit probleem kennen wat zij ervan denken, zonder eerst te zeggen hoe dit bedrijf het ziet'), when] : null,
      x.again ? [this.owner, t('Asks around again whether most people still think otherwise', 'Vraagt opnieuw rond of de meeste mensen er nog steeds anders over denken'), when] : null,
      (open && !x.so) || (x.corner === 'edge' && byHand(x)) ? [this.team, t('Looks for a test that goes another way when most people are right', 'Zoekt een test die anders afloopt als de meeste mensen gelijk hebben'), when] : null,
      open || x.corner === 'edge' ? null : [this.team, t('Looks for what else most people get wrong about this problem', 'Zoekt wat de meeste mensen nog meer verkeerd zien aan dit probleem'), when],
    ].filter(Boolean);
  }

  /** What a test is going to show about it, as a row of facts. */
  provesOf({ sees, variants }) {
    if (!sees) return [];
    const { t } = this, a = variants[0].id, many = sees.versions.length > 1;
    return [[t('What others don’t see', 'Wat anderen niet zien'), [
      ...this.views(sees),
      t(`When version ${sees.versions.join(' or ')} wins, this business is right`, `Wint versie ${sees.versions.join(' of ')}, dan heeft dit bedrijf gelijk`),
      t(`When version ${a} does clearly better${many ? ' than each of them' : ''}, most people are right`, `Doet versie ${a} het duidelijk beter${many ? ' dan elk daarvan' : ''}, dan hebben de meeste mensen gelijk`),
      t('Anything else doesn’t show who is right', 'Bij een andere uitkomst blijft onbekend wie er gelijk heeft'),
    ].join('\n')]];
  }

  /** What a test showed about it. short: only what turned out, and not who was right. */
  proved(exp, short = false) {
    const x = this.h.experiments.about(exp), { t } = this;
    if (!x) return '';
    const most = quoted(x.most), ours = quoted(x.instead);
    return !x.shown ? t(`The test doesn’t show whether this is so: ${ours}.`, `Of dit zo is, laat de test niet zien: ${ours}.`)
      : x.shown === 'yes' ? t(`The test also shows that this is so: ${ours}.${short ? '' : ` So people who think this are wrong: ${most}. The team builds on that.`}`, `De test laat ook zien dat dit zo is: ${ours}.${short ? '' : ` Wie dit denkt, heeft dus ongelijk: ${most}. Daar bouwt het team op verder.`}`)
        : t(`The test also shows that this isn’t so: ${ours}.${short ? '' : ` So people who think this are right: ${most}. The team builds nothing more on it.`}`, `De test laat ook zien dat dit niet zo is: ${ours}.${short ? '' : ` Wie dit denkt, heeft dus gelijk: ${most}. Het team bouwt er niet op verder.`}`);
  }

  /* ---- what can be lost ---- */

  /** What can be lost with something, a row for each answer (stakes.js). high: it is much, so what there is against anything
      smaller is said too. */
  atStake(x, high) {
    const { t, s } = this;
    return [
      [t('Costs at most', 'Kost hoogstens'), s.and([x.money ? s.money(x.money) : t('no money', 'geen geld'), x.hours ? t(`${this.time(x.hours)} of the owner’s time`, `${this.time(x.hours)} van de opdrachtgever`) : ''].filter(Boolean)).replace(/^[a-z]/, c => c.toUpperCase())],
      [t('To undo it', 'Terugdraaien'), x.undo || t('That can’t be done', 'Dat kan niet')],
      [t('Who pays when it goes wrong', 'Wie betaalt als het misgaat'), { us: t('The business itself', 'Het bedrijf zelf'), customers: t('Its customers', 'De klanten') }[x.whose] || t('Other people', 'Andere mensen')],
      [t('It shows', 'Het blijkt'), t(`Within ${s.count(Math.max(1, Math.ceil(x.days)), 'day|days', '')}`, `Binnen ${s.count(Math.max(1, Math.ceil(x.days)), '', 'dag|dagen')}`)],
      [t('When it goes wrong', 'Als het misgaat'), x.worst],
      [t('Why nothing smaller would show it', 'Waarom niets kleiners het laat zien'), high && x.smaller],
    ];
  }

  /** What makes that much, a sentence each. What only the rules say about it (of: known) isn't among them. */
  because(why) {
    const { t, s } = this;
    return why.map(w => ({
      most: () => (w.most ? t(`It can cost ${s.money(w.money)}, and one try may cost at most ${s.money(w.most)}.`, `Het kan ${s.money(w.money)} kosten, en één poging mag hoogstens ${s.money(w.most)} kosten.`) : t(`It can cost ${s.money(w.money)}, and trying things out may cost no money.`, `Het kan ${s.money(w.money)} kosten, en uitproberen mag geen geld kosten.`)),
      left: () => t(`It can cost ${s.money(w.money)}, and ${w.left ? `${s.money(w.left)} is` : 'nothing is'} left of what the owner can miss.`, `Het kan ${s.money(w.money)} kosten, en van wat de opdrachtgever kan missen is ${w.left ? `nog ${s.money(w.left)}` : 'niets meer'} over.`),
      hours: () => t(`It takes ${this.time(w.hours)} of the owner’s time, and there is room for ${this.time(w.most)} a week.`, `Het kost de opdrachtgever ${this.time(w.hours)}, en er is ruimte voor ${this.time(w.most)} per week.`),
      undo: () => t('It can’t be undone.', 'Het is niet terug te draaien.'),
      whose: () => (w.whose === 'customers' ? t('When it goes wrong, customers pay for it.', 'Als het misgaat, betalen klanten ervoor.') : t('When it goes wrong, other people pay for it.', 'Als het misgaat, betalen andere mensen ervoor.')),
      soon: () => t(`It takes ${s.count(w.days, 'day|days', '')} before it shows what it did.`, `Het duurt ${s.count(w.days, '', 'dag|dagen')} voordat blijkt wat het deed.`),
      danger: () => t(`One of the team sees a danger: ${quoted(w.what)}.`, `Iemand in het team ziet een gevaar: ${quoted(w.what)}.`),
    }[w.of === 'lose' ? w.is : w.of] || (() => ''))()).filter(Boolean);
  }

  /** What was tried with real people, side by side, and what came of it: one or two sentences. r: as Tries.record keeps it. */
  triedText(r) {
    const { t, s } = this, n = r.worked.length, names = s.and(r.worked.slice(0, 3).map(quoted));
    return say(s.some(r.versions, 'One version went to real people|# versions went to real people, side by side', 'Eén versie ging naar echte mensen|# versies gingen naar echte mensen, naast elkaar'),
      !n ? t('None was good enough to keep', 'Geen enkele was goed genoeg om te houden') : n === 1 ? t(`One was good enough to keep: ${names}`, `Eén was goed genoeg om te houden: ${names}`) : t(`${s.num(n)} were good enough to keep: ${names}${n > 3 ? ' and more' : ''}`, `${s.num(n)} waren goed genoeg om te houden: ${names}${n > 3 ? ' en meer' : ''}`),
      r.total == null ? '' : r.total === 0 ? t('It cost no money', 'Het kostte geen geld') : t(`${r.lost ? s.money(r.lost) : 'Nothing'} is gone of the ${s.money(r.total)} that the owner can miss`, `Van de ${s.money(r.total)} die de opdrachtgever kan missen, is ${r.lost ? `${s.money(r.lost)} weg` : 'nog niets weg'}`));
  }

  /** What one try ended with (tries.js), as a sentence for what was learned. '' when nobody saw it. */
  triedLesson(x) {
    const { t, s, h } = this;
    if (!x.goes.some(g => Object.keys(g.did || {}).length)) return '';
    const name = x.kind === 'make' ? this.stepOf({ step: x.subject, name: x.name }).name : t('Money', 'Geld'), n = x.versions.length, kept = x.end.how === 'held' && quoted(h.tries.title(x, x.end.best));
    return `${name}: ${s.some(n, 'one version|# versions', 'één versie|# versies')} ${t('went to real people', n === 1 ? 'ging naar echte mensen' : 'gingen naar echte mensen')}, ${kept ? t(`and ${kept} stayed`, `en ${kept} bleef`) : n === 1 ? t('and it didn’t stay', 'en die bleef niet') : t('and none stayed', 'en geen enkele bleef')}.`;
  }

  /** What real people did with something the team made before it stayed: a sentence for each time. m: with m.tried (made.js). */
  chosenBy(m) {
    const { t, s } = this, one = m.tried && this.h.store.get('try', m.tried.try), id = one && m.tried.version;
    if (!one || one.how !== 'count') return '';
    const [first, again] = one.goes.map(g => g.did[id]).filter(x => x && x.shown);
    if (!first) return '';
    const did = didWords(one.subject, first.did, s.lang);
    return `${quoted(m.title)}: ${t(`${s.num(first.did)} of ${s.count(first.shown, 'person|people', '')} ${did}`, `${s.num(first.did)} van de ${s.count(first.shown, '', 'persoon|mensen')} ${did}`)}${again ? t(`, and with other people ${s.num(again.did)} of ${s.num(again.shown)}`, `, en bij andere mensen ${s.num(again.did)} van de ${s.num(again.shown)}`) : ''}`;
  }

  /* ---- a test ---- */

  /** The second go of a short test, when it has come that far: { leads, first } as in experiments.js, or null. */
  second(exp) { return this.h.experiments.second(exp); }

  /** How many did what a short test is about, in one version and one go: 36 paying customers out of 240 trials. */
  took(x, m, against) {
    const { t, s } = this, per = s.name(m.per || 'exposures');
    return t(`${s.num(x.did)} ${s.name(m.name)} out of ${s.num(x.units)} ${per}, against ${s.num(against.did)} out of ${s.num(against.units)} with the current version`, `${s.num(x.did)} ${s.name(m.name)} op ${s.num(x.units)} ${per}, tegen ${s.num(against.did)} op ${s.num(against.units)} bij de huidige versie`);
  }

  /** What the first go of a short test showed, now that the best one goes once more: one sentence, or ''. */
  bestSoFar(exp) {
    const { t } = this, q = this.second(exp);
    if (!q) return '';
    const row = id => q.first.rows.find(r => r.version === id), name = quoted(exp.variants.find(v => v.id === q.leads).name);
    return say(t(`The first time ${name} did best: ${this.took(row(q.leads), exp.objective.metric, row(exp.variants[0].id))}`, `De eerste keer deed ${name} het beste: ${this.took(row(q.leads), exp.objective.metric, row(exp.variants[0].id))}`),
      t('That can be luck, so it goes once more, with other people', 'Dat kan geluk zijn, dus gaat die nog een keer, bij andere mensen'));
  }

  /** What the meeting that chose a test design thought of it, or null when the owner made it. */
  meeting(exp) {
    const met = this.h.meeting.madeIt('experiment', exp.id);
    if (!met) return null;
    const drafts = this.h.meeting.view(OWNER, met.id).drafts || [];
    return { drafts: Math.max(1, drafts.length), chance: met.decision.chance == null ? null : Math.round(met.decision.chance * 100) };
  }

  /** 8.05 paying customers for every 100 trials. */
  per100(rate, m) {
    const { t, s } = this;
    return t(`${s.num(rate)} ${s.name(m.name)} for every 100 ${s.name(m.per || 'exposures')}`, `${s.num(rate)} ${s.name(m.name)} op elke 100 ${s.name(m.per || 'exposures')}`);
  }

  /** What was counted for every version of a test, also when it ended without an answer: [{ version, units, events }]. */
  counted(exp) {
    const goes = exp.quick && exp.result && exp.result.goes;
    if (goes) return exp.variants.map(v => { const each = goes.map(g => g.rows.find(r => r.version === v.id)).filter(Boolean); return { version: v.id, units: sum(each.map(r => r.units)), events: sum(each.map(r => r.did)) }; });
    const loaded = this.h.experiments.load(exp.id), all = { all: true };
    return exp.variants.map(v => ({ version: v.id, units: this.h.experiments.units(loaded, v.id, all), events: this.h.experiments.did(loaded, v.id, all) }));
  }

  /** How long a test takes: 18 days, or with the days people need before they count. */
  days(d) {
    const { t, s } = this;
    return d.wait ? t(`${s.count(d.days, 'day|days', '')} plus ${s.count(d.wait, 'day|days', '')} in which the last people can still decide`, `${s.count(d.days, '', 'dag|dagen')} plus ${s.count(d.wait, '', 'dag|dagen')} waarin de laatste mensen nog kunnen beslissen`) : s.count(d.days, 'day|days', 'dag|dagen');
  }

  /** After how many days a test ends in any case. */
  lastDay(d) { return Math.max(d.days, d.maxDays) + (d.wait || 0) + GUARDRAIL.graceDays; }

  /** The most days one go of a short test takes. It ends when these are over, whoever came by. */
  goDays(d) { return d.maxDays + (d.wait || 0); }

  kits(exp) {
    return this.h.pve.uiKits(exp.pve).map(k => [k.text, this.kit(k.kit)].filter(Boolean).join('\n'));
  }

  sourceName(x) {
    const { t } = this;
    return { payments: t('the payment records', 'de betaalgegevens'), analytics: t('the website numbers', 'de websitecijfers'), ads: t('the ad account', 'het advertentieaccount'), costs: t('the costs', 'de kosten') }[x.kind] || t(`the source ${x.id}`, `de bron ${x.id}`);
  }

  /** The numbers a test can't do without, each with the sources that give it. */
  numbersFor(exp) {
    const { t } = this;
    const active = this.h.data.sources().filter(x => x.status === 'active');
    const from = list => [...new Set(list.map(x => this.sourceName(x)))];
    return [
      ...this.h.experiments.metricsNeeded(exp).map(m => ({ name: this.s.name(m), sources: from(active.filter(x => x.provides.includes(m))) })),
      ...(this.h.policy().requireProfit ? [{ name: t('payments', 'betalingen'), sources: from(active.filter(x => x.kind === 'payments')) }] : []),
    ].filter((x, i, all) => all.findIndex(y => y.name === x.name) === i);
  }

  /** Why the owner decides on a start. */
  reasons(exp, launch) {
    const { t, s, h } = this;
    if (launch.by === OWNER) return [];
    const { approvals } = checkLaunch(launch.details || {}, { policy: h.policy(), kits: h.pve.uiKits(exp.pve) });
    const { limits } = h.autonomy.team();
    const has = code => approvals.some(a => a.code === code);
    const spend = launch.dailySpend || 0, twice = exp.quick && spend * exp.design.maxDays * (this.second(exp) ? 1 : 2), open = exp.quick && !exp.startedAt && h.tasks.list({ status: 'open' }).some(x => x.experiment === exp.id);
    return [
      exp.why ? t('Much can be lost with this test, so the team doesn’t decide on it alone.', 'Er valt veel te verliezen met deze test, dus beslist het team er niet alleen over.') : '', ...(exp.why ? this.because(exp.why) : []),
      twice > (exp.quick || {}).money + 1e-9 ? t(`It can cost ${s.money(twice)} in all, and the team counted on ${s.money(exp.quick.money)} at most.`, `Hij kan in totaal ${s.money(twice)} kosten, en het team rekende op hoogstens ${s.money(exp.quick.money)}.`) : '',
      open ? t('Little can be lost with it, so nobody has to judge it. The owner says yes as soon as people can see every version.', 'Er valt weinig mee te verliezen, dus hoeft niemand hem te beoordelen. De opdrachtgever zegt ja zodra mensen elke versie kunnen zien.') : '',
      limits.launchAlone || exp.quick || exp.why ? '' : t('The team doesn’t have the experience yet to start a test by itself.', 'Het team heeft nog niet de ervaring om zelf een test te starten.'),
      launch.dailySpend > limits.dailySpend ? t('It costs more a day than the team may spend by itself.', 'Hij kost meer per dag dan het team zelf mag uitgeven.') : '',
      has('urgency_claim') ? t('A text names a deadline or a limited stock. The owner confirms that it is true.', 'Een tekst noemt een einddatum of een beperkte voorraad. De opdrachtgever bevestigt dat het waar is.') : '',
      has('price_difference') ? t('The versions show different prices.', 'De versies laten verschillende prijzen zien.') : '',
      has('minors') ? t('Minors may get to see it.', 'Minderjarigen kunnen het te zien krijgen.') : '',
    ].filter(Boolean);
  }

  /** How a test ended: { title, answer, why, next, finding, actions, at }. The answer opens with yes, no or
      unknown, and a colon. */
  outcome(exp) {
    const { t, s } = this;
    const r = exp.result, m = exp.objective.metric, per = s.name(m.per || 'exposures');
    const name = id => quoted(exp.variants.find(v => v.id === id).name);
    const others = exp.variants.length > 2;
    const back = [this.builder(), t('Shows everyone the current version again', 'Laat iedereen weer de huidige versie zien'), t('Now', 'Nu')];
    const stays = t('Everything stays as it was', 'Alles blijft zoals het was');
    if (!r) {
      const safe = exp.stop && exp.stop.by !== OWNER, at = (exp.stop && exp.stop.at) || this.h.now();
      if (!safe) {
        const said = exp.stop && !/^(Stopped|Dropped) by the owner\.$/.test(exp.stop.reason) ? exp.stop.reason : '';
        return { at, open: true, title: t('Stopped by the owner', 'Gestopt door de opdrachtgever'), answer: t('Unknown: the owner stopped the test before it was done', 'Onbekend: de opdrachtgever stopte de test voordat hij klaar was'), why: [said ? t(`The reason: ${said}`, `De reden: ${said}`) : ''].filter(Boolean), next: stays, actions: [back, [this.team, t('Decides what to test next', 'Beslist wat het hierna test'), t('In its next meeting', 'In de volgende vergadering')]] };
      }
      const g = exp.guardrails.find(x => x.ref === exp.stop.guardrail), v = exp.stop.variant, seen = /: ([\d.]+)% measured.* against ([\d.]+|n\/a)/.exec(exp.stop.reason);
      return {
        at, title: t('Stopped: a limit was broken', 'Gestopt: een grens werd overschreden'), answer: t(`No: ${name(v)} broke a limit of the plan, so the system stopped the test`, `Nee: ${name(v)} overschreed een grens van het plan, dus stopte het systeem de test`),
        why: [g ? t(`The limit was ${quoted(s.metric(g.metric))}`, `De grens was ${quoted(s.metric(g.metric))}`) : '', seen ? t(`${name(v)} came to ${s.num(Number(seen[1]))} of every 100${Number(seen[2]) >= 0 ? `, the current version to ${s.num(Number(seen[2]))}` : ''}`, `${name(v)} kwam uit op ${s.num(Number(seen[1]))} van elke 100${Number(seen[2]) >= 0 ? `, de huidige versie op ${s.num(Number(seen[2]))}` : ''}`) : ''].filter(Boolean),
        next: stays, actions: [back, [this.team, t('Finds out how that came about', 'Zoekt uit hoe dat kwam'), t('Before the next test', 'Voor de volgende test')]],
      };
    }
    const at = r.decidedAt;
    const rates = c => t(`${this.per100(c.rate, m)}, against ${s.num(c.control)} now`, `${this.per100(c.rate, m)}, tegen ${s.num(c.control)} nu`);
    const money = r.profit ? new Map(r.profit.map(x => [x.version, x.perUnit * 100])) : null;
    if (r.undecided) {
      return {
        at, open: true, title: t('No answer', 'Geen antwoord'), answer: t('Unknown: the test gave no answer', 'Onbekend: de test gaf geen antwoord'), why: [this.noAnswer(exp, r.reason)], next: stays, finding: t('What was counted, without a verdict', 'Wat er geteld is, zonder oordeel'),
        actions: exp.quick ? [[this.owner, t('Makes sure that the numbers of every version come in from now on', 'Zorgt dat de cijfers van elke versie voortaan binnenkomen'), t('This week', 'Deze week')], [this.team, t('Puts versions side by side again', 'Zet opnieuw versies naast elkaar'), t('As soon as the numbers come in', 'Zodra de cijfers binnenkomen')]]
          : [[this.owner, t('Looks at why the numbers weren’t enough, together with the team', 'Kijkt samen met het team waarom de cijfers niet genoeg waren'), t('This week', 'Deze week')], [this.team, t('Designs a test that fits the number of people who come by', 'Ontwerpt een test die past bij het aantal mensen dat langskomt'), t('In its next meeting', 'In de volgende vergadering')]],
      };
    }
    if (exp.quick) return this.outcomeOfShort(exp);
    const top = r.comparisons.find(c => c.version === r.winner);
    if (top) {
      return {
        at, won: r.winner, title: t(`${name(r.winner)} wins`, `${name(r.winner)} wint`), answer: t(`Yes: ${name(r.winner)} does better than the current version`, `Ja: ${name(r.winner)} doet het beter dan de huidige versie`),
        why: [t(`${name(r.winner)} has ${rates(top)}`, `${name(r.winner)} heeft ${rates(top)}`), money ? t(`The profit is ${s.money(money.get(r.winner))} for every 100 ${per}, against ${s.money(money.get(exp.variants[0].id))}`, `De winst is ${s.money(money.get(r.winner))} per 100 ${per}, tegen ${s.money(money.get(exp.variants[0].id))}`) : ''].filter(Boolean),
        next: t(`The advice: show ${name(r.winner)} to everyone from now on`, `Het advies: laat ${name(r.winner)} voortaan aan iedereen zien`), finding: t(`${name(r.winner)} does better`, `${name(r.winner)} doet het beter`),
        actions: [[this.builder(), t(`Shows everyone ${name(r.winner)}`, `Laat iedereen ${name(r.winner)} zien`), t('Now', 'Nu')], [this.team, t('Builds on it, and designs the next test', 'Bouwt erop voort, en ontwerpt de volgende test'), t('In its next meeting', 'In de volgende vergadering')]],
      };
    }
    const why = r.comparisons.map(c => {
      const one = others ? name(c.version) : t('The new version', 'De nieuwe versie');
      if (c.significant && c.better && !c.guardrailsOk) return t(`${one} did better (${rates(c)}), but broke a limit of the plan`, `${one} deed het beter (${rates(c)}), maar overschreed een grens van het plan`);
      if (c.significant && c.better && c.profitOk === false) return t(`${one} did better (${rates(c)}), but earned less`, `${one} deed het beter (${rates(c)}), maar leverde minder op`);
      if (c.significant) return t(`${one} did worse: ${rates(c)}`, `${one} deed het slechter: ${rates(c)}`);
      return t(`${one} made no clear difference: ${rates(c)}`, `${one} maakte geen duidelijk verschil: ${rates(c)}`);
    });
    return {
      at, title: t('No version wins', 'Geen versie wint'), answer: others ? t('No: none of the new versions does better than the current one', 'Nee: geen van de nieuwe versies doet het beter dan de huidige') : t('No: the new version doesn’t do better than the current one', 'Nee: de nieuwe versie doet het niet beter dan de huidige'), why, next: stays,
      finding: r.comparisons.some(c => c.significant && c.better) ? t('Better numbers, but not within the plan', 'Betere cijfers, maar niet binnen het plan') : r.comparisons.every(c => c.significant) ? (others ? t('The new versions do worse', 'De nieuwe versies doen het slechter') : t('The new version does worse', 'De nieuwe versie doet het slechter')) : t('No clear difference', 'Geen duidelijk verschil'),
      actions: [back, [this.team, t('Tests another explanation', 'Test een andere verklaring'), t('In its next meeting', 'In de volgende vergadering')]],
    };
  }

  /** The same for a short test that reached a decision: what people did decides, once or twice. */
  outcomeOfShort(exp) {
    const { t, s } = this, r = exp.result, m = exp.objective.metric, per = s.name(m.per || 'exposures'), a = exp.variants[0].id, [first, again] = r.goes;
    const name = id => quoted(exp.variants.find(v => v.id === id).name), row = (go, id) => go.rows.find(x => x.version === id), at = r.decidedAt;
    const back = [this.builder(), t('Shows everyone the current version again', 'Laat iedereen weer de huidige versie zien'), t('Now', 'Nu')], stays = t('Everything stays as it was', 'Alles blijft zoals het was');
    const next = (en, nl) => [this.team, t(en, nl), t('In its next meeting', 'In de volgende vergadering')], other = next('Tries something quite different', 'Probeert iets heel anders'), within = next('Looks for a way that stays within the plan', 'Zoekt een manier die binnen het plan blijft');
    const money = r.profit ? new Map(r.profit.map(x => [x.version, x.perUnit * 100])) : null;
    /** The limits that versions went over, a sentence each. */
    const over = ids => exp.guardrails.filter((g, i) => r.comparisons.some(c => ids.includes(c.version) && c.guardrails[i].ok === false)).map(g => { const [what, most] = low(s.metric(g.metric)).split(': '); return most ? t(`That went over the limit for ${what}: ${most}`, `Dat ging over de grens voor ${what}: ${most}`) : t(`That went over this limit: ${what}`, `Dat ging over deze grens: ${what}`); });
    if (!again) {
      const news = first.rows.filter(x => x.version !== a), broke = first.broke || [], [one] = broke, many = broke.length > 1, of = x => `${s.num(x.did)} ${t('of', 'van')} ${s.num(x.units)}`;
      const counts = news.length === 1 ? `${name(news[0].version)}: ${this.took(news[0], m, row(first, a))}` : t(`${cap(s.name(m.name))} out of ${per}: ${s.and([...news.map(x => `${name(x.version)} ${of(x)}`), `the current version ${of(row(first, a))}`])}`, `${cap(s.name(m.name))} op ${per}: ${s.and([...news.map(x => `${name(x.version)} ${of(x)}`), `de huidige versie ${of(row(first, a))}`])}`);
      return {
        at, ...(one ? {
          title: many ? t('Better, but over a limit', 'Beter, maar over een grens') : t(`${name(one)} did better, but broke a limit`, `${name(one)} deed het beter, maar over een grens`),
          answer: t(`No: ${s.and(broke.map(name))} did clearly better, but can’t stay`, `Nee: ${s.and(broke.map(name))} ${many ? 'deden' : 'deed'} het duidelijk beter, maar ${many ? 'kunnen' : 'kan'} niet blijven`), finding: many ? t('More people, but over a limit', 'Meer mensen, maar over een grens') : t('Better, but over a limit', 'Beter, maar over een grens'),
        } : news.length > 1 ? { title: t('No version did clearly better', 'Geen versie deed het duidelijk beter'), answer: t('No: none of the new versions does clearly better than the current one', 'Nee: geen van de nieuwe versies doet het duidelijk beter dan de huidige'), finding: t('No clear difference', 'Geen duidelijk verschil') }
          : { title: t('The new version didn’t do clearly better', 'De nieuwe versie deed het niet duidelijk beter'), answer: t('No: the new version doesn’t do clearly better than the current one', 'Nee: de nieuwe versie doet het niet duidelijk beter dan de huidige'), finding: t('No clear difference', 'Geen duidelijk verschil') }),
        why: [...(one ? over(broke) : []), counts], next: stays, actions: [back, one ? within : other],
      };
    }
    const id = first.best, c = r.comparisons.find(x => x.version === id), twice = [t(`The first time: ${this.took(row(first, id), m, row(first, a))}`, `De eerste keer: ${this.took(row(first, id), m, row(first, a))}`), t(`With other people: ${this.took(row(again, id), m, row(again, a))}`, `Bij andere mensen: ${this.took(row(again, id), m, row(again, a))}`)];
    if (r.winner) {
      return {
        at, won: id, title: t(`${name(id)} wins`, `${name(id)} wint`), answer: t(`Yes: ${name(id)} does better than the current version, and did so twice`, `Ja: ${name(id)} doet het beter dan de huidige versie, en dat twee keer`),
        why: [...twice, money ? t(`The profit is ${s.money(money.get(id))} for every 100 ${per}, against ${s.money(money.get(a))}`, `De winst is ${s.money(money.get(id))} per 100 ${per}, tegen ${s.money(money.get(a))}`) : ''].filter(Boolean),
        next: t(`The advice: show ${name(id)} to everyone from now on`, `Het advies: laat ${name(id)} voortaan aan iedereen zien`), finding: t(`${name(id)} did better twice`, `${name(id)} deed het twee keer beter`),
        actions: [[this.builder(), t(`Shows everyone ${name(id)}`, `Laat iedereen ${name(id)} zien`), t('Now', 'Nu')], [this.team, t('Builds on it, and puts the next versions side by side', 'Bouwt erop voort, en zet de volgende versies naast elkaar'), t('In its next meeting', 'In de volgende vergadering')]],
      };
    }
    const why = !c.again ? [] : !c.guardrailsOk ? over([id]) : [t(`It earned less: ${s.money(money.get(id))} for every 100 ${per}, against ${s.money(money.get(a))}`, `Die leverde minder op: ${s.money(money.get(id))} per 100 ${per}, tegen ${s.money(money.get(a))}`)], twiceBetter = why.length > 0;
    return {
      at, title: twiceBetter ? t('No version wins', 'Geen versie wint') : t(`${name(id)} didn’t do it again`, `${name(id)} deed het niet nog eens`),
      answer: twiceBetter ? t(`No: ${name(id)} did better twice, but it can’t stay`, `Nee: ${name(id)} deed het twee keer beter, maar kan niet blijven`) : t(`No: ${name(id)} did best the first time, and not with other people`, `Nee: ${name(id)} deed het de eerste keer het beste, en bij andere mensen niet`),
      why: [...why, ...twice], next: stays, finding: !twiceBetter ? t('The first time was luck', 'De eerste keer was geluk') : !c.guardrailsOk ? t('Better twice, but over a limit', 'Twee keer beter, maar over een grens') : t('Better twice, but it earned less', 'Twee keer beter, maar het leverde minder op'),
      actions: [back, !twiceBetter ? other : !c.guardrailsOk ? within : next('Looks for a way that earns more', 'Zoekt een manier die meer oplevert')],
    };
  }

  /** Why a test gave no answer. The harness keeps the reason as a sentence in English. */
  noAnswer(exp, reason) {
    const { t, s } = this;
    const names = list => s.and(list.split(/, | and /).map(x => s.name(x.trim())));
    const m = re => re.exec(reason);
    let x;
    if ((x = m(/wasn’t reached within (\d+) days/))) return t(`Too few people came by within ${x[1]} days`, `Er kwamen binnen ${x[1]} dagen te weinig mensen langs`);
    if ((x = m(/^Up-to-date data from .+ within (\d+) days/))) return t(`The last numbers didn’t come in within ${x[1]} days`, `De laatste cijfers kwamen niet binnen in ${x[1]} dagen`);
    if (m(/^The data doesn’t add up/)) return t('The numbers don’t add up, so they can’t be trusted', 'De cijfers kloppen niet met elkaar, dus zijn ze niet te vertrouwen');
    if ((x = m(/^No active source measured (.+?) during the test/))) return t(`Nobody counted ${names(x[1])} during the test`, `Niemand telde ${names(x[1])} tijdens de test`);
    if (m(/^No money from units/)) return t('No money from the test came in, so nobody can say what it does to the profit', 'Er kwam geen geld uit de test binnen, dus niemand kan zeggen wat hij met de winst doet');
    if (m(/did better twice on .+wasn’t measured, so a binding limit/)) return t('A new version did better twice, but nobody measured whether it stayed within the limits of the plan', 'Een nieuwe versie deed het twee keer beter, maar niemand heeft gemeten of die binnen de grenzen van het plan bleef');
    if (m(/wasn’t measured, so a binding limit/)) return t('A new version did better, but nobody measured whether it stayed within the limits of the plan', 'Een nieuwe versie deed het beter, maar niemand heeft gemeten of die binnen de grenzen van het plan bleef');
    return t('The numbers weren’t enough for an answer', 'De cijfers waren niet genoeg voor een antwoord');
  }

  /* ---- how it goes: one row for each of the five things a project is steered on ---- */

  /** How long a running test has run, in days, without the days it was paused. */
  ran(exp) { return (Date.parse(this.h.now()) - Date.parse(exp.startedAt) - (exp.pausedMs || 0)) / DAY; }

  /** The time of a short test: it runs for so many days, whoever comes by, and the best version once more. */
  shortRow(exp) {
    const { t, s, h } = this, d = exp.design, q = this.second(exp), since = h.experiments.since(exp), begun = Date.parse(since.at) + since.pausedMs, ran = Math.floor((Date.parse(h.now()) - begun) / DAY);
    const start = localDay(iso(begun)), until = addDays(start, this.goDays(d)), last = addDays(until, GUARDRAIL.lateDays + GUARDRAIL.graceDays), per = s.name(exp.objective.metric.per || 'exposures');
    const got = h.experiments.progress(h.experiments.load(exp.id)), total = sum(got.map(x => x.units)), wait = d.wait || 0;
    const row = { name: t('Time', 'Tijd'), plan: q ? t(`The best version once more, until ${s.date(until)}`, `De beste versie nog een keer, tot ${s.date(until)}`) : t(`Until ${s.date(until)}, with whoever comes by`, `Tot ${s.date(until)}, met wie er langskomt`), now: t(`${s.num(total)} ${per} counted in ${s.count(ran, 'day|days', '')}`, `${s.num(total)} ${per} geteld in ${s.count(ran, '', 'dag|dagen')}`) };
    if (ran > wait && got.some(x => !x.units)) {
      return { ...row, verdict: t('No numbers', 'Geen cijfers'), tone: 'bad', core: t('Not every version has been counted yet', 'Nog niet elke versie is geteld'),
        about: t(`After ${s.count(ran, 'day|days', '')} there still isn’t a number for every version. Without numbers nothing can be decided, and the test ends on ${s.date(last)}.`, `Na ${s.count(ran, '', 'dag|dagen')} is er nog niet voor elke versie een cijfer. Zonder cijfers is er niets te beslissen, en eindigt de test op ${s.date(last)}.`),
        ask: [this.owner, t('Checks whether every version is online and is being counted', 'Controleert of elke versie online staat en geteld wordt'), t('Today', 'Vandaag')] };
    }
    if (ran >= this.goDays(d)) {
      return { ...row, verdict: t('Waits for the last numbers', 'Wacht op de laatste cijfers'), tone: 'watch', core: t('Its days are over, and the last numbers aren’t in yet', 'De dagen zijn om, en de laatste cijfers zijn er nog niet'),
        about: t(`What people did decides as soon as the numbers up to and including ${s.date(addDays(until, -1))} are in.`, `Wat mensen deden, beslist zodra de cijfers tot en met ${s.date(addDays(until, -1))} binnen zijn.`), ask: this.numbersRow(exp).tone !== 'bad' && [this.owner, t('Hands in the numbers of the last days', 'Levert de cijfers van de laatste dagen aan'), t('Today', 'Vandaag')] };
    }
    return { ...row, verdict: t('On track', 'Op schema'), tone: 'good', core: q ? t(`The best version goes once more, until ${s.date(until)}`, `De beste versie gaat nog een keer, tot ${s.date(until)}`) : t(`It runs until ${s.date(until)}, with whoever comes by`, `Hij loopt tot ${s.date(until)}, met wie er langskomt`) };
  }

  timeRow(exp) {
    if (exp.quick) return this.shortRow(exp);
    const { t, s } = this;
    const d = exp.design, wait = d.wait || 0, got = this.h.experiments.progress(this.h.experiments.load(exp.id));
    const total = sum(got.map(x => x.units)), all = d.perVariant * got.length, ran = this.ran(exp), counting = ran - wait;
    const start = localDay(iso(Date.parse(exp.startedAt) + (exp.pausedMs || 0)));
    const due = addDays(start, d.days + wait), last = addDays(start, this.lastDay(d)), per = s.name(exp.objective.metric.per || 'exposures');
    const slow = Math.min(...got.map(x => x.units)), end = slow > 0 && counting > 0 ? Math.ceil(d.perVariant / (slow / counting)) + wait : null;
    const row = { name: t('Time', 'Tijd'), plan: t(`${s.num(all)} ${per} by ${s.date(due)}`, `${s.num(all)} ${per} op ${s.date(due)}`) };
    const now = t(`${s.num(total)} counted, ${s.num(Math.floor((total / all) * 100))}% of the plan`, `${s.num(total)} geteld, ${s.num(Math.floor((total / all) * 100))}% van het plan`);
    if (slow >= d.perVariant) return { ...row, now, verdict: t('Enough people', 'Genoeg mensen'), tone: 'good', core: t('Enough people have been counted: the test ends as soon as the last numbers are in', 'Er zijn genoeg mensen geteld: de test eindigt zodra de laatste cijfers binnen zijn') };
    if (counting <= 0) return { ...row, now, verdict: t('Too early to tell', 'Nog te vroeg'), tone: 'good', core: wait ? t(`People get ${s.count(wait, 'day|days', '')} to decide, so the counting starts on ${s.date(addDays(start, wait))}`, `Mensen krijgen ${s.count(wait, '', 'dag|dagen')} om te beslissen, dus het tellen begint op ${s.date(addDays(start, wait))}`) : t('It is too early to say when the test is done', 'Het is te vroeg om te zeggen wanneer de test klaar is') };
    if (end == null) {
      return { ...row, now, verdict: t('No numbers', 'Geen cijfers'), tone: 'bad', core: t('Not every version has been counted yet', 'Nog niet elke versie is geteld'),
        about: t(`After ${s.count(Math.floor(ran), 'day|days', '')} there still isn’t a number for every version. Without numbers the test ends on ${s.date(last)} without an answer.`, `Na ${s.count(Math.floor(ran), '', 'dag|dagen')} is er nog niet voor elke versie een cijfer. Zonder cijfers eindigt de test op ${s.date(last)} zonder antwoord.`),
        ask: [this.owner, t('Checks whether every version is online and is being counted', 'Controleert of elke versie online staat en geteld wordt'), t('Today', 'Vandaag')] };
    }
    const done = addDays(start, end);
    if (done <= addDays(due, 1)) return { ...row, now, verdict: t('On track', 'Op schema'), tone: 'good', core: t(`At this pace it is done around ${s.date(done)}, as planned`, `In dit tempo is hij rond ${s.date(done)} klaar, zoals gepland`) };
    if (done <= last) return { ...row, now, verdict: t('Slower than planned', 'Langzamer dan gepland'), tone: 'watch', core: t(`Fewer people come by than expected: at this pace it is done around ${s.date(done)}`, `Er komen minder mensen langs dan verwacht: in dit tempo is hij rond ${s.date(done)} klaar`), about: t(`The test runs longer than planned, until about ${s.date(done)}. It may run until ${s.date(last)}, so nothing has to change.`, `De test loopt langer dan gepland, tot ongeveer ${s.date(done)}. Hij mag tot ${s.date(last)} lopen, dus er hoeft niets te veranderen.`) };
    return { ...row, now, verdict: t('Won’t make it in time', 'Haalt het niet op tijd'), tone: 'bad', core: t(`At this pace there aren’t enough people before ${s.date(last)}`, `In dit tempo zijn er voor ${s.date(last)} niet genoeg mensen`),
      about: t(`At this pace the test ends on ${s.date(last)} without an answer. More visitors help. Changing the test halfway doesn’t: then the numbers can’t be compared any more.`, `In dit tempo eindigt de test op ${s.date(last)} zonder antwoord. Meer bezoekers helpen. De test halverwege veranderen niet: dan zijn de cijfers niet meer te vergelijken.`),
      ask: [this.owner, t('Decides: bring in more people, or let the test run out', 'Beslist: meer mensen aantrekken, of de test laten aflopen'), t('This week', 'Deze week')] };
  }

  /** Whether a test is still in the days people get before they count: then nothing has to be in yet. */
  early(exp) { return !!exp && this.ran(exp) < (exp.design.wait || 0); }

  /** The time of a workflow without a test: week after week. */
  weekRow(week, since) {
    const { t, s } = this;
    return { name: t('Time', 'Tijd'), plan: t('Every week, without an end date', 'Elke week, zonder einddatum'), now: t(`Week ${week}, since ${s.date(since)}`, `Week ${week}, sinds ${s.date(since)}`), verdict: t('On track', 'Op schema'), tone: 'good' };
  }

  /** Money as agreed and as spent. What a launch agrees on is extra, for this test alone. Ads can only be held
      against it when the ad account marks them with the test, or when there were none before the test: the ads
      of the business itself fall under the limit of the plan. */
  moneyRow(exp, since) {
    const { t, s, h } = this;
    const from = exp ? exp.startedAt : since, all = this.budgetOf(h.pve.root()), own = exp ? (exp.launch && exp.launch.dailySpend) || 0 : null;
    const days = Math.max(1, Math.ceil((Date.parse(h.now()) - Date.parse(from)) / DAY));
    const rows = h.store.money(from, iso(Date.parse(h.now()) + 1)), came = sum(rows.filter(r => r.total > 0).map(r => r.total)), went = Math.abs(sum(rows.filter(r => r.total < 0).map(r => r.total)));
    const sources = h.data.sources().filter(x => x.status === 'active'), measured = sources.some(x => x.kind === 'payments' && x.lastImport);
    const ads = sources.filter(x => x.kind === 'ads' && x.dataTo), paid = ads.flatMap(x => h.store.observations(x.id)).filter(r => r.currency && r.value < 0), cost = list => sum(list.map(r => -r.value));
    const now = paid.filter(r => r.at >= from), marked = exp ? now.filter(r => r.experiment === exp.id) : [], spent = cost(now);
    const extra = marked.length ? cost(marked) : own && !paid.some(r => r.at < from && Date.parse(r.at) >= Date.parse(from) - 28 * DAY) ? spent : null;
    const most = limit => t(`at most ${s.money(limit)} a day, so ${s.money(limit * days)} by now`, `hoogstens ${s.money(limit)} per dag, dus tot nu toe ${s.money(limit * days)}`);
    const row = {
      name: t('Money', 'Geld'),
      plan: !exp ? (all == null ? t('No limit agreed', 'Geen grens afgesproken') : cap(most(all)))
        : [own ? t(`For this test ${most(own)}`, `Voor deze test ${most(own)}`) : t('Nothing extra for this test', 'Niets extra’s voor deze test'), all == null ? '' : t(`All ads together: ${most(all)}`, `Alle advertenties samen: ${most(all)}`)].filter(Boolean).join('\n'),
      now: measured ? t(`${s.money(came)} came in, ${s.money(went)} went out${!spent ? '' : spent > went - 0.005 ? ', all of it for ads' : `, ${s.money(spent)} of it for ads`}`, `${s.money(came)} erin, ${s.money(went)} eruit${!spent ? '' : spent > went - 0.005 ? ', alles aan advertenties' : `, waarvan ${s.money(spent)} aan advertenties`}`) : t('Not measured yet', 'Nog niet gemeten'),
    };
    if (!measured && this.early(exp)) return { ...row, verdict: t('Too early to tell', 'Nog te vroeg'), tone: 'good' };
    if (!measured) return { ...row, verdict: t('Unknown', 'Onbekend'), tone: 'watch', about: t('Nobody has handed in payments yet, so the profit is unknown. Without them the project can’t show whether it pays.', 'Niemand heeft nog betalingen aangeleverd, dus de winst is onbekend. Zonder die cijfers kan het project niet laten zien of het loont.'), ...(sources.some(x => x.kind === 'payments') ? {} : { ask: [this.owner, t('Hands in the payments', 'Levert de betalingen aan'), t('This week', 'Deze week')] }) };
    const over = all != null && spent > all * days + 0.005 ? t(`The ad account spent ${s.money(spent)}, and ${s.money(all * days)} was agreed.`, `Het advertentieaccount gaf ${s.money(spent)} uit, en ${s.money(all * days)} was afgesproken.`)
      : extra != null && extra > own * days + 0.005 ? t(`The ads for this test cost ${s.money(extra)}, and ${s.money(own * days)} was agreed.`, `De advertenties voor deze test kostten ${s.money(extra)}, en ${s.money(own * days)} was afgesproken.`) : '';
    if (over) return { ...row, verdict: t('Over the limit', 'Boven de grens'), tone: 'bad', core: t('More was spent than agreed', 'Er is meer uitgegeven dan afgesproken'), about: over, ask: [this.owner, t('Lowers the limit in the ad account', 'Verlaagt de grens in het advertentieaccount'), t('Today', 'Vandaag')] };
    if ((exp ? own : all) && !ads.length) return { ...row, verdict: t('Income known, spending not', 'Inkomsten bekend, uitgaven niet'), tone: 'watch', about: t('No ad account is connected, so nobody sees what is really spent.', 'Er is geen advertentieaccount gekoppeld, dus niemand ziet wat er echt wordt uitgegeven.') };
    return { ...row, verdict: t('Within the limit', 'Binnen de grens'), tone: 'good' };
  }

  /** The limits of a running test, over all versions together. */
  qualityRow(exp) {
    const { t, s, h } = this;
    const loaded = h.experiments.load(exp.id);
    const row = { name: t('Quality', 'Kwaliteit'), plan: exp.guardrails.map(g => s.metric(g.metric)).join('\n') || t('No limit for this test', 'Geen grens voor deze test') };
    if (!exp.guardrails.length) return { ...row, now: '–', verdict: '–', tone: 'good' };
    const seen = exp.guardrails.map(g => {
      const each = exp.variants.map(v => h.experiments.guardRate(loaded, v.id, g)), n = sum(each.map(x => x.n)), x = sum(each.map(y => y.x));
      const rate = n ? x / n : null, ok = rate == null ? null : { '<=': rate <= g.metric.value, '<': rate < g.metric.value, '>=': rate >= g.metric.value, '>': rate > g.metric.value, '=': rate === g.metric.value }[g.metric.op];
      return { g, n, rate, state: !each.every(y => y.measured) || rate == null ? 'unknown' : ok ? 'holds' : n < GUARDRAIL.min ? 'few' : 'over' };
    });
    const now = seen.map(x => (x.state === 'unknown' ? t('Not measured yet', 'Nog niet gemeten') : t(`${s.num(x.rate * 100)} of every 100`, `${s.num(x.rate * 100)} van elke 100`))).join('\n');
    const over = seen.filter(x => x.state === 'over'), dark = seen.filter(x => x.state === 'unknown'), few = seen.filter(x => x.state === 'few');
    if (over.length) return { ...row, now, verdict: t('Over the limit', 'Boven de grens'), tone: 'bad', core: t('A limit of the plan is broken, over all versions together', 'Een grens van het plan is overschreden, over alle versies samen'), about: t(`Over all versions together the numbers go over a limit (${over.map(x => lower(s.metric(x.g.metric))).join('; ')}). The system stops the test as soon as it is clear that a new version causes it.`, `Over alle versies samen gaan de cijfers over een grens heen (${over.map(x => lower(s.metric(x.g.metric))).join('; ')}). Het systeem stopt de test zodra duidelijk is dat een nieuwe versie het veroorzaakt.`), ask: [this.owner, t('Looks at whether customers are being hurt by it, and stops the test if they are', 'Kijkt of klanten er last van hebben, en stopt de test als dat zo is'), t('Today', 'Vandaag')] };
    if (dark.length && this.early(exp)) return { ...row, now, verdict: t('Too early to tell', 'Nog te vroeg'), tone: 'good' };
    if (dark.length) return { ...row, now, verdict: t('Not known yet', 'Nog onbekend'), tone: 'watch', about: t(`Nobody has counted yet whether the versions stay within the plan (${dark.map(x => lower(s.metric(x.g.metric))).join('; ')}).`, `Nog niemand heeft geteld of de versies binnen het plan blijven (${dark.map(x => lower(s.metric(x.g.metric))).join('; ')}).`) };
    return { ...row, now, verdict: few.length ? t('Too few people to tell', 'Te weinig mensen om het te zeggen') : t('Within the limit', 'Binnen de grens'), tone: 'good' };
  }

  /** The plan next to the numbers, where no test runs. */
  planRow() {
    const { t, s } = this;
    const all = this.h.pitstop.numbers(), bad = all.filter(x => ['broken', 'worse'].includes(x.state)), known = all.filter(x => x.state !== 'unknown');
    const row = { name: t('Quality', 'Kwaliteit'), plan: t(`${s.some(all.length, '# requirement, limit or goal|# requirements, limits and goals', '')}`, `${s.some(all.length, '', '# eis, grens of doel|# eisen, grenzen en doelen')}`), now: t(`${s.num(known.length)} known, ${s.num(bad.length)} not good`, `${s.num(known.length)} bekend, ${s.num(bad.length)} niet goed`) };
    return bad.length ? { ...row, verdict: t('Not everything holds', 'Niet alles klopt'), tone: 'bad', core: t('Not everything in the plan holds', 'Niet alles in het plan klopt'), about: t(`This doesn’t hold: ${s.and(bad.map(x => quoted(x.text)))}.`, `Dit klopt niet: ${s.and(bad.map(x => quoted(x.text)))}.`), ask: [this.owner, t('Decides with the team what to do about it', 'Beslist met het team wat eraan te doen is'), t('This week', 'Deze week')] }
      : { ...row, verdict: t('Nothing goes wrong', 'Er gaat niets mis'), tone: 'good' };
  }

  numbersRow(exp) {
    const { t, s, h } = this;
    const needed = exp ? new Set(h.experiments.metricsNeeded(exp)) : null;
    const sources = h.data.sources().filter(x => x.status === 'active' && (!needed || x.kind === 'payments' || x.provides.some(m => needed.has(m))));
    const row = { name: t('Information', 'Informatie'), plan: t(`New numbers at least every ${s.num(FRESH_DAYS)} days`, `Minstens elke ${s.num(FRESH_DAYS)} dagen nieuwe cijfers`) };
    if (!sources.length) return { ...row, now: t('No source yet', 'Nog geen bron'), verdict: t('Missing', 'Ontbreekt'), tone: 'bad', core: t('No real numbers come in yet', 'Er komen nog geen echte cijfers binnen'), about: t('No source of real numbers is connected yet. Nothing can be decided without one.', 'Er is nog geen bron van echte cijfers gekoppeld. Zonder bron is er niets te beslissen.'), ask: [this.owner, t('Hands in the first numbers', 'Levert de eerste cijfers aan'), t('This week', 'Deze week')] };
    const late = sources.filter(x => !x.fresh && (x.lastImport || !this.early(exp))), names = [...new Set(late.map(x => this.sourceName(x)))], many = names.length > 1 || late.some(x => ['payments', 'analytics', 'costs'].includes(x.kind));
    const now = sources.map(x => `${cap(this.sourceName(x))}: ${x.lastImport ? s.date(x.lastImport) : t('nothing yet', 'nog niets')}`).join('\n');
    return late.length ? { ...row, now, verdict: t('Too old', 'Te oud'), tone: 'bad', core: t('Not all numbers are up to date', 'Niet alle cijfers zijn bijgewerkt'), about: t(`${cap(s.and(names))} ${many ? 'are' : 'is'} behind. Nothing is decided on old numbers.`, `${cap(s.and(names))} ${many ? 'lopen' : 'loopt'} achter. Op oude cijfers wordt niets beslist.`), ask: [this.owner, t(`Brings ${s.and(names)} up to date`, `Werkt ${s.and(names)} bij`), t('Today', 'Vandaag')] }
      : { ...row, now, verdict: sources.every(x => x.fresh) ? t('Up to date', 'Bijgewerkt') : t('Too early to tell', 'Nog te vroeg'), tone: 'good' };
  }

  tasksRow(exp) {
    const { t, s, h } = this;
    const open = h.tasks.list({ status: 'open' }).filter(x => !exp || x.experiment === exp.id), waits = h.approvals.list({ status: 'pending' }).length;
    const row = { name: t('Organisation', 'Organisatie'), plan: exp ? t('Every task for this test done', 'Elke taak voor deze test gedaan') : t('Every task done', 'Elke taak gedaan'), now: open.length ? open.map(x => t(`Open: ${x.title}`, `Open: ${x.title}`)).join('\n') : t('Everything done', 'Alles gedaan') };
    if (waits) row.ask = [this.owner, s.some(waits, 'Answers the question that waits for a yes or no|Answers the # questions that wait for a yes or no', 'Beantwoordt de vraag die op een ja of nee wacht|Beantwoordt de # vragen die op een ja of nee wachten'), t('This week', 'Deze week')];
    return open.length ? { ...row, verdict: t('Something is open', 'Er staat nog iets open'), tone: 'watch', about: s.some(open.length, 'One task is still open. It doesn’t stop the work, but has to be reported as done.|# tasks are still open. They don’t stop the work, but have to be reported as done.', 'Eén taak staat nog open. Dat houdt het werk niet tegen, maar de taak moet wel worden afgemeld.|# taken staan nog open. Dat houdt het werk niet tegen, maar ze moeten wel worden afgemeld.') } : { ...row, verdict: t('Done', 'Gedaan'), tone: 'good' };
  }

  /* ---- how the plan stands ---- */

  /** One item of the plan next to the numbers: { label, now }. */
  stand(r) {
    const { t, s } = this;
    const label = {
      holds: t('Holds', 'Klopt'), better: t('Getting better', 'Gaat vooruit'), guarded: t('Guarded', 'Wordt bewaakt'), broken: t('Doesn’t hold', 'Klopt niet'), worse: t('Getting worse', 'Gaat achteruit'),
      close: t('Over the limit, but too few people to be sure', 'Boven de grens, maar te weinig mensen om het zeker te weten'), same: t('No clear change', 'Geen duidelijke verandering'), first: t('Measured', 'Gemeten'), unknown: t('Not known yet', 'Nog onbekend'),
    }[r.state];
    const m = r.metric ? parseMetric(r.metric, r.section) : null, what = m ? s.name(m.name) : '', per = m && r.n != null ? s.name(m.per || 'exposures') : '';
    const rate = v => s.num(Math.round(v * 1000) / 10), worth = v => (r.money ? s.money(v) : `${s.num(v)} ${what}`);
    const now = r.check ? t(`Checked on ${s.date(r.check.at)}: ${r.check.evidence}`, `Gecontroleerd op ${s.date(r.check.at)}: ${r.check.evidence}`)
      : r.by === 'lose' ? t(`${s.money(r.value)} is gone`, `${s.money(r.value)} is weg`)
      : r.state === 'guarded' ? (r.by === 'budget' ? `${t('The team can’t go over it', 'Het team kan er niet overheen')}${r.lost ? t(`. ${s.money(r.lost)} is gone so far`, `. Tot nu toe is ${s.money(r.lost)} weg`) : ''}` : t('Nothing that is built differently can start', 'Wat anders gebouwd is, kan niet beginnen'))
        : r.state === 'unknown' ? {
          unmeasured: t(`Nobody counts ${s.name(r.missing || '')} yet`, `Niemand telt nog ${s.name(r.missing || '')}`), empty: t(`No ${s.name(r.missing || '')} counted yet`, `Nog geen ${s.name(r.missing || '')} geteld`), old: r.last ? t(`The last numbers are from ${s.date(r.last)}`, `De laatste cijfers zijn van ${s.date(r.last)}`) : '',
          by_hand: t('The numbers can’t show this: someone has to look', 'De cijfers kunnen dit niet laten zien: iemand moet kijken'), unchecked: t('Nobody has checked it yet', 'Niemand heeft het nog gecontroleerd'), no_number: t('Nothing counts this', 'Niets telt dit'),
        }[r.why]
          : r.n != null ? `${t(`${rate(r.value)} ${what} for every 100 ${per}`, `${rate(r.value)} ${what} op elke 100 ${per}`)}${r.was != null ? t(`, against ${rate(r.was)} in the four weeks before`, `, tegen ${rate(r.was)} in de vier weken ervoor`) : ''}${r.few ? t(` (only ${s.num(r.n)} ${per} so far)`, ` (nog maar ${s.num(r.n)} ${per})`) : ''}`
            : r.day ? t(`${worth(r.value)} on the most expensive day, ${s.date(r.day)}`, `${worth(r.value)} op de duurste dag, ${s.date(r.day)}`)
              : `${t(`${worth(r.value)} in four weeks`, `${worth(r.value)} in vier weken`)}${r.was != null ? t(`, against ${worth(r.was)} in the four before`, `, tegen ${worth(r.was)} in de vier ervoor`) : ''}`;
    return { label, now: cap(now || '') };
  }

  /** How many of the things a plan asks hold, don't hold, or can't be told: one sentence. */
  tally(good, bad, rest) {
    const { t, s } = this;
    const all = good + bad + rest;
    return t(`Of the ${s.some(all, 'one thing|# things', '')} the plan asks, ${s.and([good ? s.some(good, '# holds|# hold', '') : '', bad ? s.some(bad, '# doesn’t|# don’t', '') : '', rest ? `${s.num(rest)} can’t be told yet` : ''].filter(Boolean))}`,
      `Van ${s.some(all, '', 'het ene punt|de # punten')} in het plan ${s.and([good ? s.some(good, '', 'klopt er #|kloppen er #') : '', bad ? s.some(bad, '', 'klopt er # niet|kloppen er # niet') : '', rest ? s.some(rest, '', 'is er # nog niet te beoordelen|zijn er # nog niet te beoordelen') : ''].filter(Boolean))}`);
  }

  /** All the money that came in and went out between two moments. */
  whole(from, to) {
    const rows = this.h.store.money(from, iso(Date.parse(to) + DAY)), came = sum(rows.filter(r => r.total > 0).map(r => r.total)), went = sum(rows.filter(r => r.total < 0).map(r => r.total));
    return { measured: this.h.data.sources().some(x => x.kind === 'payments' && x.lastImport), in: came, out: went, profit: came + went };
  }

  /** Money in, money out and what is left of it. when: "in the last 28 days". */
  profit(m, when) {
    const { t, s } = this;
    if (!m.measured) return t('Nobody measured the money, so the profit is unknown', 'Niemand heeft het geld gemeten, dus de winst is onbekend');
    const left = m.profit < 0 ? t(`a loss of ${s.money(-m.profit)}`, `${s.money(-m.profit)} verlies`) : t(`${s.money(m.profit)} profit`, `${s.money(m.profit)} winst`);
    return t(`${cap(when)} ${s.money(m.in)} came in and ${s.money(Math.abs(m.out))} went out: ${left}`, `${cap(when)} kwam er ${s.money(m.in)} binnen en ging er ${s.money(Math.abs(m.out))} uit: ${left}`);
  }

  /** The facts of a pit stop, a sentence each. */
  moneyText(f) {
    const { t, s } = this, m = f.money;
    return say(this.profit(m, t(`in the last ${s.num(f.days)} days`, `in de laatste ${s.num(f.days)} dagen`)), m.measured && m.was != null ? t(`The ${s.num(f.days)} days before that: ${s.money(m.was)}`, `De ${s.num(f.days)} dagen daarvoor: ${s.money(m.was)}`) : '');
  }

  /** How many tests ended, and how many of them with a winner: one sentence. */
  ended(all, won) {
    const { t, s } = this;
    if (!all) return t('No test has ended yet', 'Er is nog geen test afgelopen');
    const some = won && won < all ? `${s.num(won)} ` : '';
    return t(`${s.some(all, 'One test has|# tests have', '')} ended, ${some}${won ? 'with a winner' : 'without a winner'}`, `${s.some(all, '', 'Er is één test|Er zijn # tests')} afgelopen, ${some}${won ? 'met een winnaar' : 'zonder winnaar'}`);
  }

  testsText(f) {
    const { t } = this, x = f.tests;
    if (!x.ended) return this.ended(0);
    return say(this.ended(x.ended, x.won),
      t(`The last one, ${quoted(x.last.title)}: ${x.last.winner ? `${quoted(x.last.winner)} won` : 'nothing won'}`, `De laatste, ${quoted(x.last.title)}: ${x.last.winner ? `${quoted(x.last.winner)} won` : 'er won niets'}`));
  }

  teamText(f) {
    const { t, s } = this, x = f.team;
    return say(s.some(x.agents, '# AI agent|# AI agents', '# AI-agent|# AI-agents'),
      x.called ? t(
        x.called === 1 ? `Its only forecast so far was ${x.right ? 'right' : 'wrong'}` : `${x.right ? s.num(x.right) : 'None'} of its ${s.num(x.called)} forecasts so far ${x.right > 1 ? 'were' : 'was'} right`,
        x.called === 1 ? `Zijn enige voorspelling tot nu toe was ${x.right ? 'goed' : 'fout'}` : `${x.right ? s.num(x.right) : 'Geen'} van zijn ${s.num(x.called)} voorspellingen tot nu toe ${x.right > 1 ? 'waren' : 'was'} goed`,
      ) : t('None of its forecasts has been checked yet', 'Nog geen van zijn voorspellingen is nagekeken'),
      !x.asked ? '' : x.agreed === x.asked ? s.some(x.asked, 'The owner said yes to the one thing it asked for|The owner said yes to all # things it asked for', 'De opdrachtgever zei ja op de enige vraag die het stelde|De opdrachtgever zei ja op alle # vragen die het stelde')
        : t(`The owner said yes to ${s.num(x.agreed)} of the ${s.some(x.asked, '# thing|# things', '')} it asked for`, `De opdrachtgever zei ${x.agreed ? 'ja' : 'geen enkele keer ja'} op ${x.agreed ? `${s.num(x.agreed)} van ` : ''}de ${s.some(x.asked, '', '# vraag|# vragen')} die het stelde`),
      x.open ? s.some(x.open, '# task is open|# tasks are open', 'Er staat # taak open|Er staan # taken open') : '');
  }

  /** One change to the plan in words. */
  change({ op, section, id, item = {}, field, value }, doc) {
    const { t, s } = this;
    const old = section && (doc[section] || []).find(x => x.id === id);
    const number = m => (m ? ` (${s.metric(m, section)})` : '');
    if (op === 'add') return t(`Add: ${quoted(item.text)}${number(item.metric)}`, `Erbij: ${quoted(item.text)}${number(item.metric)}`);
    if (op === 'remove') return t(`Take out: ${quoted(old ? old.text : id)}`, `Eruit: ${quoted(old ? old.text : id)}`);
    if (op === 'set' && field === 'belief') return !value ? t('Take out what others don’t see', 'Eruit: wat anderen niet zien') : `${doc.belief ? t('Other words for what others don’t see', 'Andere woorden voor wat anderen niet zien') : t('Add what others don’t see', 'Erbij: wat anderen niet zien')}\n${this.views(value).join('\n')}`;
    if (op === 'set') return t(`Other words for ${{ title: 'the name', request: 'what the owner asks', problem: 'the problem', deliver: 'what is delivered', howToCheck: 'the checks' }[field] || 'the plan'}${typeof value === 'string' ? `: ${quoted(value)}` : ''}`, `Andere woorden voor ${{ title: 'de naam', request: 'wat de opdrachtgever vraagt', problem: 'het probleem', deliver: 'wat er geleverd wordt', howToCheck: 'de controle' }[field] || 'het plan'}${typeof value === 'string' ? `: ${quoted(value)}` : ''}`);
    if (item.text && old && item.text !== old.text) return t(`${quoted(old.text)} becomes ${quoted(item.text)}${number(item.metric)}`, `${quoted(old.text)} wordt ${quoted(item.text)}${number(item.metric)}`);
    if (item.metric) return t(`Another number for ${quoted(old ? old.text : id)}: ${s.metric(item.metric, section)}`, `Een ander getal bij ${quoted(old ? old.text : id)}: ${s.metric(item.metric, section)}`);
    if (item.known) return t(`${quoted(old ? old.text : id)} is known now: ${item.source || ''}`, `${quoted(old ? old.text : id)} is nu bekend: ${item.source || ''}`).replace(/: $/, '');
    return t(`Work out ${quoted(old ? old.text : id)} better`, `${quoted(old ? old.text : id)} beter uitwerken`);
  }

}
