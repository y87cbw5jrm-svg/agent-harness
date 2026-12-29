/* How numbers, days, limits and goals are said in plain words, in English and in Dutch. The app and the
   project documents (documents.js) say them the same way, because both say them with this. */
import { money } from './util.js';
import { parseMetric } from './pve.js';

export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');

/** The calendar day of a moment, where the reader is: 2026-12-22. A day stays that day. */
export function localDay(iso) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const noon = day => new Date(`${day}T12:00:00`);
export const addDays = (day, n) => { const d = noon(day); d.setDate(d.getDate() + n); return localDay(d); };
/** Whole days from one day to another. */
export const daysFrom = (a, b) => Math.round((noon(b) - noon(a)) / 86400000);

const MONEY = /(^|_)(spend|spending|cost|costs|budget|price|revenue|profit|income|turnover|fees?|sales_value)$|^to_lose$/;

const EN = {
  digits: 'en-US', dates: 'en-GB', and: 'and',
  common: {
    visits: 'visits', visitors: 'visitors', exposures: 'people who saw it', trial: 'trials', signup: 'sign-ups', signups: 'sign-ups',
    paid: 'paying customers', order: 'orders', payment: 'payments', purchase: 'purchases', refund: 'money paid back', refunds: 'refunds',
    complaints: 'complaints', spend: 'spending', ad_spend: 'spending on ads', cost: 'costs', fee: 'fees', new_people: 'new people',
    to_lose: 'the cost of trying things out', try_hours: 'hours to try things out',
  },
  every: { daily: 'a day', weekly: 'a week', monthly: 'a month', to_lose: 'in all', try_hours: 'a week' },
  ops: { '<=': 'at most', '<': 'less than', '>=': 'at least', '>': 'more than', '=': 'exactly' },
  outOf: (x, n, per) => `${x} for every ${n} ${per}`,
  goal: (up, money, what, per) => `${up ? 'More' : money ? 'Less' : 'Fewer'} ${what}${per ? ` for every 100 ${per}` : ''}`,
};
const NL = {
  digits: 'nl-NL', dates: 'nl-NL', and: 'en',
  common: {
    visits: 'bezoeken', visitors: 'bezoekers', exposures: 'mensen die het zagen', trial: 'proefperiodes', signup: 'aanmeldingen', signups: 'aanmeldingen',
    paid: 'betalende klanten', order: 'bestellingen', payment: 'betalingen', purchase: 'aankopen', refund: 'terugbetaald geld', refunds: 'terugbetalingen',
    complaints: 'klachten', spend: 'uitgaven', ad_spend: 'uitgaven aan advertenties', cost: 'kosten', fee: 'transactiekosten', new_people: 'nieuwe mensen',
    to_lose: 'de kosten van uitproberen', try_hours: 'uren om dingen uit te proberen',
  },
  every: { daily: 'per dag', weekly: 'per week', monthly: 'per maand', to_lose: 'in totaal', try_hours: 'per week' },
  ops: { '<=': 'hoogstens', '<': 'minder dan', '>=': 'minstens', '>': 'meer dan', '=': 'precies' },
  outOf: (x, n, per) => `${x} op elke ${n} ${per}`,
  goal: (up, money, what, per) => `${up ? 'Meer' : 'Minder'} ${what}${per ? ` op elke 100 ${per}` : ''}`,
};

/** The name under which a metric has everyday words here, or nothing: visit and visits are the same. */
const known = metric => [metric, `${metric}s`, String(metric).replace(/s$/, '')].find(x => Object.hasOwn(EN.common, x));
/** Whether a metric has everyday words of its own here. */
export const common = metric => !!known(metric);

/** A rate as people count: 5% is 5 of every 100, 0.5% is 1 of every 200. */
function outOf(rate) {
  for (const n of [100, 200, 400, 1000, 10000]) {
    const x = rate * n;
    if (x >= 1 - 1e-9 && Math.abs(x - Math.round(x)) < 1e-6) return [Math.round(x), n];
  }
  return [+(rate * 100).toFixed(2), 100];
}

/** Everything that depends on the language and the currency. names: what the owner calls a metric; those
    words come first. */
export function speaker({ lang = 'en', currency = 'EUR', names = {} } = {}) {
  const w = lang === 'nl' ? NL : EN;
  const own = metric => (Object.hasOwn(names, metric) ? names[metric] : '');
  const num = (n, digits = 2) => Number(n).toLocaleString(w.digits, { maximumFractionDigits: digits });
  /** An amount the way people write it: €150, or €12.50. */
  const amount = (x, cur = currency) => money(x, cur, Math.round(x * 100) % 100 === 0 ? 0 : 2, w.digits);
  const name = metric => own(metric) || w.common[known(metric)] || String(metric).replace(/_/g, ' ');
  const limit = m => {
    const op = w.ops[m.op] || m.op;
    if (m.per) {
      const [x, n] = outOf(m.value);
      return `${cap(name(m.name))}: ${op} ${w.outOf(num(x), num(n), name(m.per))}`;
    }
    const every = /^(daily|weekly|monthly)_(.+)$/.exec(m.name);
    const value = m.percent ? `${num(m.value * 100)}%` : MONEY.test(m.name) ? amount(m.value) : num(m.value);
    return `${cap(own(m.name) || name(every ? every[2] : m.name))}: ${op} ${value}${every && !own(m.name) ? ` ${w.every[every[1]]}` : Object.hasOwn(w.every, m.name) ? ` ${w.every[m.name]}` : ''}`;
  };
  const one = (n, en, nl) => { const forms = (lang === 'nl' ? nl : en).split('|'); return forms[n === 1 ? 0 : forms.length - 1]; };
  const goal = m => w.goal(m.goal === 'increase', MONEY.test(m.name), name(m.name), m.per ? name(m.per) : '');
  return {
    lang: lang === 'nl' ? 'nl' : 'en', currency, num, money: amount, name, limit, goal,
    /** The sentence in the reader's language. */
    t: (en, nl) => (lang === 'nl' ? nl : en),
    /** A limit or a goal in words. Takes the harness's metric, or the way a draft writes it. */
    metric(metric, section = 'requirements') {
      if (!metric) return '';
      let m = metric;
      if (typeof metric === 'string') {
        try { m = parseMetric(metric, section); } catch { return metric; }
      }
      return m.goal ? goal(m) : limit(m);
    },
    /** A moment or a day as a date: 1 March 2027. */
    date: iso => noon(localDay(iso)).toLocaleDateString(w.dates, { day: 'numeric', month: 'long', year: 'numeric' }),
    /** 1 day, 3 days: the words are given as "day|days", in English and in Dutch. */
    count: (n, en, nl) => `${num(n)} ${one(n, en, nl)}`,
    /** The same for a whole sentence, with # for the number: "One task is open|# tasks are open". */
    some: (n, en, nl) => one(n, en, nl).replaceAll('#', num(n)),
    /** Names in a sentence: "a", "a and b", "a, b and c". */
    and: list => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} ${w.and} ${list[list.length - 1]}`),
  };
}

/** Which of the two languages a name or code of a language means: Dutch, or else English. */
export const languageOf = name => (/^(nl\b|nl-|dutch|nederlands|vlaams|flemish)/i.test(String(name || '').trim()) ? 'nl' : 'en');

const TELLS = { nl: /\b(?:de|het|een|en|van|voor|niet|dat|die|met|wordt|zijn|ze|hun|wat|naar|bij|geen|moet)\b/gi, en: /\b(?:the|and|of|to|for|not|that|with|is|are|they|their|what|from|by|no|must|an)\b/gi };
/** The language a text is written in, by its small words: Dutch, or else English. */
export const guessLanguage = text => ((String(text).match(TELLS.nl) || []).length > (String(text).match(TELLS.en) || []).length ? 'nl' : 'en');
