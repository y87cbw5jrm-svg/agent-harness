/* What each project document says. Which one is made when is up to documents.js, and the facts in it come
   from document-facts.js. Nobody writes a document and no AI is asked: it is put together from the record,
   so from the plan the owner agreed to, what the team decided and wrote in its meetings, and the numbers
   from the owner's own sources. What isn't in the record isn't in a document either.

   Which document belongs to which phase, and the ten chapters of the project plan, follow Roel Grit,
   Projectmanagement. How a report is built, and the questions a proposal, a design, a plan of action, a
   piece of research and an evaluation answer, follow Rien Elling and others, Rapportagetechniek. Both are
   put in words of our own.

   Every sentence is written twice, in English and in Dutch, right next to each other. The owner is
   “de opdrachtgever” in Dutch, as in Grit. A document speaks about the owner and the team and never to
   “you”, so that it can be passed on. */
import { paper, part, section, p, quote, ul, facts, table, actions, sign, record, chapter, tableNo, say, quoted } from './paper.js';
import { Facts, lower } from './document-facts.js';
import { holdsName, partName, sameSteps, subjectWords, useName } from './document-words.js';
import { USE, partsOf } from './apart.js';
import { wishesOf, boundariesOf, risksOf, SECTIONS } from './pve.js';
import { ENDED } from './experiments.js';
import { PIT_STOP } from './pitstop.js';
import { savesOf } from './leverage.js';
import { sameBelief } from './edge.js';
import { cap, addDays, localDay, daysFrom } from './plain.js';
import { OWNER } from './util.js';

const round = x => Math.round(x * 100) / 100;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export class Writer extends Facts {
  /** One document as a paper (paper.js). about is what it is about: see each document. */
  write(kind, about) { return this[kind](about); }

  /* ================ 1. initiative ================ */

  /** The idea, for the owner to decide whether it becomes a plan. doc: the plan as far as it is. at: when that was. */
  proposal({ doc, steps, at }) {
    const { t, s } = this, sees = this.seesAt(at, doc);
    const wishes = wishesOf(doc), guesses = wishes.filter(w => w.known === 'guess').length, limit = this.budgetOf(doc), miss = this.missOf(doc);
    const missing = [
      doc.problem ? '' : t('which problem it solves', 'welk probleem het oplost'),
      wishes.length ? '' : t('what the people it is for want', 'wat de mensen willen voor wie het bedoeld is'),
      doc.deliver.deliverable ? '' : t('what is delivered', 'wat er geleverd wordt'),
      limit == null ? t('what it may cost', 'wat het mag kosten') : '',
    ].filter(Boolean);
    const early = !missing.length && sees && !sees.corner ? t('Find out early too whether most people are really wrong about the problem', 'Zoek ook vroeg uit of de meeste mensen het echt mis hebben over het probleem') : '';
    const advice = say(missing.length ? t(`Not yet. First it has to be clear ${s.and(missing)}.`, `Nog niet. Eerst moet duidelijk zijn ${s.and(missing)}.`)
      : guesses ? s.some(guesses, 'Yes: work it out into a plan, and find out early whether the wish that is still a guess is true.|Yes: work it out into a plan, and find out early whether the wishes that are still a guess are true.',
        'Ja: werk het uit tot een plan van aanpak, en zoek vroeg uit of de wens klopt die nog een aanname is.|Ja: werk het uit tot een plan van aanpak, en zoek vroeg uit of de wensen kloppen die nog een aanname zijn.')
        : t('Yes: work it out into a plan.', 'Ja: werk het uit tot een plan van aanpak.'), early);
    return paper({
      title: doc.title, question: this.question('proposal'),
      reader: t('The owner, who decides whether this becomes a plan', 'De opdrachtgever, die beslist of dit een plan van aanpak wordt'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          facts([...this.offer(doc), [t('What it may cost', 'Wat het mag kosten'), this.budget(limit)], [t('Advice', 'Advies'), advice]])),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(t('The owner asked for this:', 'De opdrachtgever vroeg om het volgende:')), quote(doc.request || doc.title),
          p(t('This proposal answers one question: is this worth working out into a plan?', 'Dit voorstel beantwoordt één vraag: is dit het waard om uit te werken tot een plan van aanpak?')),
          p(t(`Chapter ${chapter('problem')} describes the problem and what people want. Chapter ${chapter('solution')} gives the solution, and chapter ${chapter('asks')} what it takes. Chapter ${chapter('open')} says what isn’t certain yet. Chapter ${chapter('end')} gives the advice and asks for a decision.`,
            `Hoofdstuk ${chapter('problem')} beschrijft het probleem en wat mensen willen. Hoofdstuk ${chapter('solution')} geeft de oplossing, en hoofdstuk ${chapter('asks')} wat ervoor nodig is. Hoofdstuk ${chapter('open')} zegt wat nog niet zeker is. Hoofdstuk ${chapter('end')} geeft het advies en vraagt om een beslissing.`))),
        part('chapter', 'problem', t('The problem, and what people want', 'Het probleem, en wat mensen willen'),
          p(doc.problem || t('The idea doesn’t say yet which problem it solves.', 'Het idee zegt nog niet welk probleem het oplost.')),
          facts(this.unseen(sees)), this.wishes(wishes)),
        part('chapter', 'solution', t('The proposed solution', 'De voorgestelde oplossing'),
          facts(this.offer(doc)), this.goals(doc), this.settled(doc)),
        part('chapter', 'asks', t('What it takes', 'Wat ervoor nodig is'),
          facts([
            [t('Money', 'Geld'), this.budget(limit)],
            [t('To try things out', 'Om dingen uit te proberen'), miss && this.miss(miss)],
            ['Team', s.some(this.seats(limit), 'One AI agent|# AI agents, who decide everything together in meetings', 'Eén AI-agent|# AI-agents, die alles samen beslissen in vergaderingen')],
            [t('First steps', 'Eerste stappen'), cap(s.and(steps.order.slice(0, 4).map(x => lower(this.step(x).name))))],
            [this.owner, miss ? t('Makes sure real numbers come in, and decides on everything with which much can be lost', 'Zorgt dat er echte cijfers binnenkomen, en beslist over alles waar veel mee te verliezen valt') : t('Makes sure real numbers come in, says yes before anything starts, and decides when the team asks for it', 'Zorgt dat er echte cijfers binnenkomen, zegt ja voordat er iets begint, en beslist als het team daarom vraagt')],
          ])),
        part('chapter', 'open', t('What isn’t certain yet', 'Wat nog niet zeker is'),
          ul([...this.thin(doc), sees ? this.unknownOf(sees, true) : t('What most people get wrong about this problem. Without that, others can make the same.', 'Wat de meeste mensen verkeerd zien aan dit probleem. Zonder dat kunnen anderen hetzelfde maken.'), ...risksOf(doc).map(r => r.risk), t('Whether people will pay for it. Only a test with real people shows that.', 'Of mensen ervoor willen betalen. Dat blijkt pas uit een test met echte mensen.')])),
        part('conclusion', 'end', t('Advice and decision', 'Advies en beslissing'),
          p(advice),
          p(missing.length ? '' : t('It is clear which problem this solves, for whom, what is delivered and what it may cost. That is enough for a plan. It doesn’t say yet that the business will work: the first test does.', 'Het is duidelijk welk probleem dit oplost, voor wie, wat er geleverd wordt en wat het mag kosten. Dat is genoeg voor een plan van aanpak. Het zegt nog niet dat het bedrijf gaat werken: dat laat de eerste test zien.')),
          actions([
            missing.length ? [this.owner, t(`Makes clear ${s.and(missing)}`, `Maakt duidelijk ${s.and(missing)}`), t('Now', 'Nu')] : null,
            guesses ? [this.owner, s.some(guesses, 'Asks a few customers about the wish that is still a guess|Asks a few customers about the # wishes that are still a guess', 'Vraagt een paar klanten naar de wens die nog een aanname is|Vraagt een paar klanten naar de # wensen die nog een aanname zijn'), t('Before the first test', 'Voor de eerste test')] : null,
            ...this.edgeAsks(sees, t('Before the first test', 'Voor de eerste test')).filter(([who]) => who === this.owner),
            [this.owner, t('Decides: work it out, change it or stop here', 'Beslist: uitwerken, aanpassen of hier stoppen'), t('After reading this', 'Na het lezen')],
            [this.team, t('Starts to work from the plan', 'Gaat aan de slag volgens het plan'), t('As soon as the owner agrees to it', 'Zodra de opdrachtgever akkoord gaat')],
          ]),
          record('decision', { on: 'proposal' })),
      ],
    });
  }

  /* ================ 2. definition ================ */

  /** The project plan: Grit's ten chapters, after a summary and an introduction. at: when the owner agreed.
      before: the plan it replaces, as { doc, steps, at }. */
  plan({ doc, steps, at, before }) {
    const { t, s } = this;
    const limit = this.budgetOf(doc), sees = this.seesAt(at, doc), risks = this.risks(doc, steps, limit, sees), names = steps.order.map(x => lower(this.step(x).name));
    const tests = steps.steps.some(x => x.type === 'test'), stops = steps.steps.some(x => x.id === PIT_STOP), miss = this.missOf(doc);
    const gain = this.gain(at), earns = this.earns(this.modelAt(at)), learnt = this.learnt(this.takenAt(at)), first = this.firstAt(at), news = before ? this.changed(before, { doc, steps }) : [], translated = before && !news.length && before.lang !== s.lang;
    /* A summary has at most 150 words. When it also says what others don't see, it gives less of what the chapters say in
       full: first of the steps, then of what the owner decides, and then of the money. */
    const view = sees && ['', 'edge'].includes(sees.corner) ? quoted(sees.instead) : '', words = f => f.rows.flat().join(' ').split(/\s+/).length;
    const brief = less => facts([
      ...this.offer(doc),
      [t('What others don’t see', 'Wat anderen niet zien'), view],
      [t('Success means', 'Succes is'), doc.preferences.filter(x => x.metric).map(x => s.metric(x.metric, 'preferences')).join('\n')],
      [t('Approach', 'Aanpak'), names.length > (less ? 3 : 7) ? t(`${names.length} steps, from ${names[0]} to ${names.at(-1)}`, `${names.length} stappen, van ${names[0]} tot en met ${names.at(-1)}`)
        : s.some(names.length, 'One step: |# steps: ', 'Eén stap: |# stappen: ') + s.and(names)],
      [t('Costs', 'Kosten'), this.budget(limit, { short: less > 2 })],
      [t('To try things out', 'Om dingen uit te proberen'), miss && this.miss(miss, { short: less > 2 ? 'money' : true })],
      [t('The owner decides', 'De opdrachtgever beslist'), cap(s.and(this.decides(steps, doc, { short: less > 1 })))],
      [t('Largest risk', 'Grootste risico'), risks[0][0]],
    ]);
    return paper({
      title: doc.title, question: this.question('plan'),
      reader: t('The owner, and anyone who works with the team', 'De opdrachtgever, en iedereen die met het team werkt'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'), [0, 1, 2].map(brief).find(f => !view || words(f) <= 150) || brief(3)),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(translated ? t(`This is the plan of ${s.date(before.at)} in English. Only the language is different.`, `Dit is het plan van ${s.date(before.at)} in het Nederlands. Alleen de taal is anders.`)
            : before ? t(`The owner agreed to this plan on ${s.date(at)}. It takes the place of the plan of ${s.date(before.at)}.`, `De opdrachtgever ging op ${s.date(at)} akkoord met dit plan. Het komt in de plaats van het plan van ${s.date(before.at)}.`)
            : t(`The owner agreed to this plan on ${s.date(at)}. From then on the team works from it.`, `De opdrachtgever ging op ${s.date(at)} akkoord met dit plan. Vanaf dat moment werkt het team ermee.`)),
          news.length ? [p(t('This is different:', 'Dit is er anders:')), ul(news)] : null,
          p(t('The plan answers one question: what does this project deliver, how, and within which limits?', 'Het plan beantwoordt één vraag: wat levert dit project op, hoe, en binnen welke grenzen?')),
          p(t(`Chapters ${chapter('background')} and ${chapter('result')} say why and what. Chapters ${chapter('activities')} to ${chapter('organisation')} say how the work is done and by whom. Chapter ${chapter('planning')} gives the order and the moments to decide, chapter ${chapter('costs')} the money and chapter ${chapter('risks')} what can go wrong. Appendix ${chapter('pve')} holds the programme of requirements in full.`,
            `Hoofdstuk ${chapter('background')} en ${chapter('result')} zeggen waarom en wat. Hoofdstuk ${chapter('activities')} tot en met ${chapter('organisation')} zeggen hoe het werk gedaan wordt en door wie. Hoofdstuk ${chapter('planning')} geeft de volgorde en de momenten om te beslissen, hoofdstuk ${chapter('costs')} het geld en hoofdstuk ${chapter('risks')} wat er mis kan gaan. Bijlage ${chapter('pve')} bevat het volledige programma van eisen.`))),
        part('chapter', 'background', t('Background', 'Achtergronden'),
          p(t('The project starts from what the owner asked for:', 'Het project begint bij wat de opdrachtgever vroeg:')), quote(doc.request || doc.title),
          doc.problem ? [p(t('This is the problem behind it:', 'Dit is het probleem erachter:')), p(doc.problem)] : null,
          facts(this.unseen(sees)), this.wishes(wishesOf(doc)),
          facts(learnt)),
        part('chapter', 'result', t('Project result', 'Projectresultaat'),
          facts([...this.offer(doc), ...this.firstGroup(first)]), this.goals(doc),
          p(t('Only real numbers from the owner’s own sources count as progress. Profit comes first: a version that sells more but earns less doesn’t win.', 'Alleen echte cijfers uit de eigen bronnen van de opdrachtgever tellen als vooruitgang. Winst gaat voor: een versie die meer verkoopt maar minder oplevert, wint niet.'))),
        part('chapter', 'activities', t('Project activities', 'Projectactiviteiten'),
          p(say(t(`The team goes through the steps in table ${tableNo('steps')} from top to bottom`, `Het team doorloopt de stappen in tabel ${tableNo('steps')} van boven naar beneden`), tests ? t('After a test it starts again with what the test showed', 'Na een test begint het opnieuw, met wat de test liet zien') : '')),
          table('steps', t('The steps, and how often the team takes them', 'De stappen, en hoe vaak het team ze doet'), [t('Step', 'Stap'), t('What happens', 'Wat er gebeurt'), t('How often', 'Hoe vaak')],
            [...steps.order, ...steps.beside].map(x => { const w = this.step(x); return [w.name, w.what, this.often(x, tests)]; }))),
        part('chapter', 'limits', t('Boundaries and conditions', 'Projectgrenzen en randvoorwaarden'),
          doc.constraints.length ? section(t('Fixed limits', 'Vaste grenzen'), ul(doc.constraints.map(x => this.item(x, 'constraints')))) : null,
          section(t('What is not part of the project', 'Wat niet bij het project hoort'), boundariesOf(doc).length ? ul(boundariesOf(doc))
            : p(t('Nothing has been ruled out by name. What this plan doesn’t mention isn’t part of the project until the owner adds it.', 'Er is niets met zoveel woorden uitgesloten. Wat dit plan niet noemt, hoort pas bij het project als de opdrachtgever het toevoegt.')),
            first && first.stage !== 'won' ? p(t(`Other groups of people wait until ${quoted(first.name)} is won.`, `Andere groepen mensen wachten tot ${quoted(first.name)} gewonnen is.`)) : null),
          this.settled(doc) ? section(t('Already decided', 'Al besloten'), this.settled(doc)) : null,
          section(t('What the project depends on', 'Waar het project van afhangt'), ul([
            t('Real numbers: visits, sales and payments, from the owner’s own sources. Without them nothing can be decided.', 'Echte cijfers: bezoek, verkoop en betalingen, uit de eigen bronnen van de opdrachtgever. Zonder die cijfers is er niets te beslissen.'),
            tests && miss ? t('People who come by. What they do decides which version stays.', 'Mensen die langskomen. Wat zij doen, beslist welke versie blijft.') : tests ? t('Enough people who come by. A test decides only when the planned number of people has been counted.', 'Genoeg mensen die langskomen. Een test beslist pas als het geplande aantal mensen geteld is.') : '',
            this.hands === 'owner' ? t('Someone who puts the team’s texts and pages online: the owner, or someone who does it for the owner.', 'Iemand die de teksten en pagina’s van het team online zet: de opdrachtgever, of iemand die dat voor de opdrachtgever doet.') : '',
          ]))),
        part('chapter', 'products', t('Intermediate results', 'Tussenresultaten'),
          p(t(`Each step delivers something the next one builds on (table ${tableNo('products')}). At every milestone the system makes the document that belongs to it (table ${tableNo('documents')}).`, `Elke stap levert iets op waar de volgende op voortbouwt (tabel ${tableNo('products')}). Bij elke mijlpaal maakt het systeem het document dat erbij hoort (tabel ${tableNo('documents')}).`)),
          table('products', t('What each step delivers', 'Wat elke stap oplevert'), [t('Step', 'Stap'), t('Result', 'Resultaat'), t('Who says yes to it', 'Wie er ja op zegt')],
            [...steps.order, ...steps.beside].map(x => { const w = this.step(x); return [w.name, w.gives, this.agrees(x, doc)]; })),
          table('documents', t('The documents of the project', 'De documenten van het project'), [t('Phase', 'Fase'), 'Document', t('When it is made', 'Wanneer het gemaakt wordt')], this.papers(steps))),
        part('chapter', 'quality', t('Quality', 'Kwaliteit'),
          p(doc.requirements.length ? t(`Table ${tableNo('checks')} says for every requirement how anyone can check that it holds.`, `Tabel ${tableNo('checks')} zegt bij elke eis hoe iedereen kan nagaan of die klopt.`) : ''),
          table('checks', t('The requirements, and how they are checked', 'De eisen, en hoe ze gecontroleerd worden'), [t('Requirement', 'Eis'), t('Check', 'Controle')],
            doc.requirements.map(x => [x.text, [x.check, x.metric ? s.metric(x.metric) : ''].filter(Boolean).join('\n') || t('No check has been written down yet', 'Er is nog geen controle opgeschreven')])),
          doc.howToCheck ? [p(t('The owner added this about the checks:', 'De opdrachtgever voegde dit toe over de controle:')), quote(doc.howToCheck)] : null,
          p(t('The way the team works guards the quality too:', 'Ook de manier van werken bewaakt de kwaliteit:')),
          ul([
            ...(miss ? [
              t('Each agent first makes its own proposal without seeing the others, and says what can be lost with it. The others then look for a danger in it.', 'Elke agent maakt eerst een eigen voorstel zonder dat van de anderen te zien, en zegt wat ermee te verliezen valt. De anderen zoeken daarna naar een gevaar.'),
              t('When little can be lost, real people get to see the versions side by side, and what they do decides. The best one goes once more, because a good week can be luck.', 'Valt er weinig te verliezen, dan krijgen echte mensen de versies naast elkaar te zien, en beslist wat zij doen. De beste gaat nog een keer, want een goede week kan geluk zijn.'),
              t('When much can be lost, a meeting judges beforehand what happens when it goes wrong, and looks for something smaller to try first. The owner has the last word.', 'Valt er veel te verliezen, dan beoordeelt een vergadering vooraf wat er gebeurt als het misgaat, en zoekt die iets kleiners om eerst te proberen. De opdrachtgever heeft het laatste woord.'),
            ] : [t('A meeting decides on every piece of work. Each agent first makes its own proposal without seeing the others. The team then votes without names, and only after that they talk it over.', 'Over elk stuk werk beslist een vergadering. Elke agent maakt eerst een eigen voorstel zonder dat van de anderen te zien. Daarna stemt het team zonder namen, en pas dan praten ze het door.')]),
            tests ? t('Before a test starts, the system checks the texts for false urgency, hidden costs and boxes that are ticked in advance.', 'Voordat een test begint, controleert het systeem de teksten op valse haast, verborgen kosten en vooraf aangevinkte vakjes.') : t('The system checks every text for customers for false urgency.', 'Het systeem controleert elke tekst voor klanten op valse haast.'),
            tests ? t('While a test runs, the system holds every new number against the limits in this plan. It stops the test when a version breaks one.', 'Terwijl een test loopt, legt het systeem elk nieuw cijfer naast de grenzen in dit plan. Het stopt de test als een versie er een overschrijdt.') : '',
          ])),
        part('chapter', 'organisation', t('Project organisation', 'Projectorganisatie'),
          p(t(`Table ${tableNo('people')} shows who takes part and what each does.`, `Tabel ${tableNo('people')} laat zien wie er meedoet en wat ieder doet.`)),
          table('people', t('Who does what', 'Wie wat doet'), [t('Who', 'Wie'), t('What they do', 'Wat ze doen')], this.people(steps, doc)),
          p(this.room(doc)),
          p(t('The owner follows the project through the documents. The system itself shows from day to day what the team does and what it asks.', 'De opdrachtgever volgt het project via de documenten. Het systeem zelf laat van dag tot dag zien wat het team doet en vraagt.'))),
        part('chapter', 'planning', t('Planning', 'Planning'),
          p(say(t('The project has no fixed end date', 'Het project heeft geen vaste einddatum'),
            t(`Table ${tableNo('phases')} gives the order of the phases, and the moment to decide in each`, `Tabel ${tableNo('phases')} geeft de volgorde van de fasen, en in elke fase het moment om te beslissen`),
            tests ? t('Phases 3 to 5 come back with every new test', 'Fase 3 tot en met 5 komen terug bij elke nieuwe test') : '')),
          table('phases', t('The phases, with the moments to decide', 'De fasen, met de momenten om te beslissen'), [t('Phase', 'Fase'), t('What happens', 'Wat er gebeurt'), t('When it is done', 'Wanneer die klaar is')], this.phases(steps, tests, stops, doc)),
          p(tests && miss ? t('A test with which little can be lost takes at most two weeks, and the best version then goes once more. Any other test takes as long as it needs to be sure: the design report gives the number of days.', 'Een test waar weinig mee te verliezen valt, duurt hoogstens twee weken, en daarna gaat de beste versie nog een keer. Elke andere test duurt zo lang als nodig is voor zekerheid: het ontwerprapport geeft het aantal dagen.')
            : tests ? t('How long a test takes depends on how many people come by. The design report gives the number of days, and the launch plan the dates.', 'Hoe lang een test duurt, hangt af van hoeveel mensen er langskomen. Het ontwerprapport geeft het aantal dagen, en het draaiboek de datums.') : '')),
        part('chapter', 'costs', t('Costs and benefits', 'Kosten en baten'),
          section(t('Costs', 'Kosten'), p(sentenceOf(this.budget(limit))), miss ? facts([[t('To try things out', 'Om dingen uit te proberen'), this.miss(miss)]]) : null,
            p(t('What the AI agents themselves use isn’t in this amount: that depends on the service they run on.', 'Wat de AI-agents zelf verbruiken, zit niet in dit bedrag: dat hangt af van de dienst waarop ze draaien.'))),
          section(t('Benefits', 'Baten'), gain.length ? [p(t('People pay for what the change is worth to them. A good price is a part of that, and leaves them clearly better off.', 'Mensen betalen voor wat de verandering hun waard is. Een goede prijs is daar een deel van, zodat zij er zelf duidelijk beter van worden.')), facts(gain)] : null,
            earns.length ? [p(t('This is how the business should earn its money:', 'Zo moet het bedrijf zijn geld verdienen:')), facts(earns)] : null,
            p(t('The benefits are the profit of the business: all the money that comes in, less all the money that goes out. This plan doesn’t promise an amount. Every progress report and test report shows what really came in.', 'De baten zijn de winst van het bedrijf: al het geld dat binnenkomt, min al het geld dat eruit gaat. Dit plan belooft geen bedrag. Elk voortgangsrapport en testrapport laat zien wat er echt binnenkwam.')))),
        part('chapter', 'risks', t('Risks', 'Risico’s'),
          p(t(`Table ${tableNo('risks')} lists what can go wrong and what is done about it. The most important one comes first.`, `Tabel ${tableNo('risks')} noemt wat er mis kan gaan en wat eraan gedaan wordt. Het belangrijkste staat bovenaan.`)),
          table('risks', t('The risks, and what is done about them', 'De risico’s, en wat eraan gedaan wordt'), [t('What can go wrong', 'Wat er mis kan gaan'), t('What is done about it', 'Wat eraan gedaan wordt')], risks)),
        part('appendix', 'pve', t('Programme of requirements', 'Programma van eisen'), record('pve', { version: doc.version })),
      ],
    });
  }

  /** What is different from the plan before this one. */
  changed(before, now) {
    const { t, s } = this;
    const out = [
      before.doc.title !== now.doc.title ? t(`The project is called ${quoted(now.doc.title)} now`, `Het project heet nu ${quoted(now.doc.title)}`) : '',
      before.doc.request !== now.doc.request ? t('The owner’s request has been put into other words', 'De vraag van de opdrachtgever is anders verwoord') : '',
      before.doc.problem !== now.doc.problem ? t('The problem has been described differently', 'Het probleem is anders beschreven') : '',
      same(before.doc.belief, now.doc.belief) ? '' : !before.doc.belief ? t('New: what others don’t see', 'Nieuw: wat anderen niet zien') : !now.doc.belief ? t('Gone: what others don’t see', 'Vervallen: wat anderen niet zien') : t('What others don’t see has been described differently', 'Wat anderen niet zien is anders beschreven'),
      same(before.doc.deliver, now.doc.deliver) ? '' : t('What is delivered, for whom or why has changed', 'Wat er geleverd wordt, voor wie of waarom is veranderd'),
      same(before.doc.direction, now.doc.direction) ? '' : t('Other things have been decided in advance', 'Er liggen andere dingen van tevoren vast'),
    ];
    for (const key of ['wishes', ...SECTIONS]) {
      const was = before.doc[key] || [], is = now.doc[key] || [];
      for (const x of is) {
        const old = was.find(o => o.id === x.id), number = s.metric(x.metric, key);
        if (!old) out.push(t(`New: ${quoted(x.text)}`, `Nieuw: ${quoted(x.text)}`));
        else if (old.text !== x.text) out.push(t(`${quoted(old.text)} has become ${quoted(x.text)}`, `${quoted(old.text)} is geworden: ${quoted(x.text)}`));
        else if (!same(old.metric, x.metric)) out.push(number ? t(`Another number for ${quoted(x.text)}: ${lower(number)}`, `Een ander getal bij ${quoted(x.text)}: ${lower(number)}`) : t(`No number any more for ${quoted(x.text)}`, `Geen getal meer bij ${quoted(x.text)}`));
        else if (old.known === 'guess' && x.known !== 'guess') out.push(t(`Not a guess any more: ${quoted(x.text)}`, `Geen aanname meer: ${quoted(x.text)}`));
        else if (old.check !== x.check) out.push(t(`Another way to check ${quoted(x.text)}`, `Een andere controle bij ${quoted(x.text)}`));
      }
      for (const o of was) if (!is.some(x => x.id === o.id)) out.push(t(`Gone: ${quoted(o.text)}`, `Vervallen: ${quoted(o.text)}`));
    }
    if (before.doc.howToCheck !== now.doc.howToCheck) out.push(t('What the owner added about the checks has changed', 'Wat de opdrachtgever over de controle toevoegde is veranderd'));
    if (!same(boundariesOf(before.doc), boundariesOf(now.doc))) out.push(t('What is not part of the project has changed', 'Wat niet bij het project hoort is veranderd'));
    const line = x => x.steps.map(y => this.step(y).name);
    if (!same(line(before.steps), line(now.steps))) out.push(t(`The steps are now: ${s.and(line(now.steps).map(lower))}`, `De stappen zijn nu: ${s.and(line(now.steps).map(lower))}`));
    else if (!sameSteps({ steps: before.steps.steps }, { steps: now.steps.steps })) out.push(t('A step is done differently', 'Een stap wordt anders gedaan'));
    const all = out.filter(Boolean), more = all.length - 8;
    return more > 0 ? [...all.slice(0, 8), s.some(more, 'And one smaller change|And # smaller changes', 'En nog één kleinere wijziging|En nog # kleinere wijzigingen')] : all;
  }

  /* ================ 3. design ================ */

  /** The design of a test (exp), or what the team made where no test follows (made). */
  design({ exp, made }) { return exp ? this.designOfTest(exp) : this.designOfWork(made); }

  designOfTest(exp) {
    const { t, s, h } = this;
    const [a, b] = exp.variants, d = exp.design, m = exp.objective.metric, per = s.name(m.per || 'exposures'), days = this.days(d), total = d.perVariant * exp.variants.length;
    const met = this.meeting(exp), chance = met && met.chance != null ? met.chance : null, weak = exp.status === 'underpowered';
    const analysis = exp.analysis ? h.store.get('analysis', exp.analysis) : null, why = analysis && analysis.explanations.find(x => x.id === exp.explanation);
    const tasks = h.tasks.list().filter(x => x.experiment === exp.id), used = h.made.inUse().filter(x => (h.workflow.known(x.step) || {}).seen);
    const names = s.and(exp.variants.slice(1).map(v => quoted(v.name))), beyond = h.experiments.beyond(exp);
    const short = !!exp.quick, once = exp.variants.length === 2, high = !!exp.why, most = s.count(this.goDays(d), 'day|days', 'dag|dagen');
    const odds = chance == null ? '' : t(`The team gives ${quoted(b.name)} a ${chance}% chance of winning`, `Het team geeft ${quoted(b.name)} ${chance}% kans om te winnen`);
    return paper({
      title: weak ? t(`Not enough people to test ${names}`, `Te weinig mensen om ${names} te testen`) : t(`Testing ${names}`, `Een test met ${names}`), about: exp.title, question: this.question('design'),
      reader: t('The owner, who says yes before the test starts, and whoever builds it', 'De opdrachtgever, die ja zegt voordat de test begint, en wie hem bouwt'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          p(say(met ? t(`The team wants to compare ${names} with how it is now`, `Het team wil ${names} vergelijken met hoe het nu is`) : t(`The owner wants to compare ${names} with how it is now`, `De opdrachtgever wil ${names} vergelijken met hoe het nu is`), t(`The goal: ${lower(s.goal(m))}`, `Het doel: ${lower(s.goal(m))}`),
            short ? t(`Little can be lost with it, so what people do decides: at most ${most}, and then ${once ? 'once more' : 'the best one once more'} with other people`, `Er valt weinig mee te verliezen, dus beslist wat mensen doen: hoogstens ${most}, en dan ${once ? 'nog een keer' : 'de beste nog een keer'} bij andere mensen`)
              : weak ? t(`As it stands, the test can’t give an answer within ${s.count(d.maxDays, 'day|days', '')}`, `Zoals het er nu ligt, geeft de test binnen ${s.count(d.maxDays, '', 'dag|dagen')} geen antwoord`)
              : t(`It takes ${s.num(total)} ${per} and about ${s.count(d.days + (d.wait || 0), 'day|days', '')}`, `Daar zijn ${s.num(total)} ${per} en ongeveer ${s.count(d.days + (d.wait || 0), '', 'dag|dagen')} voor nodig`), odds, high ? t('Much can be lost with it, so the owner decides whether it starts', 'Er valt veel mee te verliezen, dus beslist de opdrachtgever of hij begint') : '',
            exp.sees ? t('The test can also show who is right about the problem: this business, or whoever thinks otherwise', 'De test kan ook laten zien wie er gelijk heeft over het probleem: dit bedrijf, of wie er anders over denkt') : ''))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(say(short ? t(`The team made this design on ${s.date(exp.createdAt)}${met && met.drafts > 1 ? `, out of ${s.num(met.drafts)} proposals` : ''}. Nobody voted on it, because little can be lost with it`, `Het team maakte dit ontwerp op ${s.date(exp.createdAt)}${met && met.drafts > 1 ? `, uit ${s.num(met.drafts)} voorstellen` : ''}. Niemand stemde erover, omdat er weinig mee te verliezen valt`)
            : met ? t(`On ${s.date(exp.createdAt)} the team chose this design in a meeting${met.drafts > 1 ? `, out of ${s.num(met.drafts)} proposals` : ''}`, `Op ${s.date(exp.createdAt)} koos het team dit ontwerp in een vergadering${met.drafts > 1 ? `, uit ${s.num(met.drafts)} voorstellen` : ''}`)
            : t(`The owner made this design on ${s.date(exp.createdAt)}`, `De opdrachtgever maakte dit ontwerp op ${s.date(exp.createdAt)}`),
          (exp.revision || 1) > 1 ? t('It has been rewritten since: this is the newest text', 'Het is daarna herschreven: dit is de nieuwste tekst') : '')),
          p(t('This report answers two questions: what do customers get to see, and why this?', 'Dit rapport beantwoordt twee vragen: wat krijgen klanten te zien, en waarom dit?')),
          p(t(`Chapter ${chapter('goal')} says what the test is for, and chapter ${chapter('demands')} what the design has to meet. Chapter ${chapter('look')} shows the versions and chapter ${chapter('means')} what they take. ${exp.stakes ? `Chapter ${chapter('stakes')} says what can be lost, and chapter ${chapter('worth')}` : `Chapter ${chapter('worth')} says`} what the test can and can’t show.`,
            `Hoofdstuk ${chapter('goal')} zegt waar de test voor is, en hoofdstuk ${chapter('demands')} waar het ontwerp aan moet voldoen. Hoofdstuk ${chapter('look')} laat de versies zien en hoofdstuk ${chapter('means')} wat ervoor nodig is. ${exp.stakes ? `Hoofdstuk ${chapter('stakes')} zegt wat er te verliezen valt, en hoofdstuk ${chapter('worth')}` : `Hoofdstuk ${chapter('worth')} zegt`} wat de test wel en niet kan laten zien.`))),
        part('chapter', 'goal', t('What the test is for', 'Waar de test voor is'),
          facts([
            [t('Goal', 'Doel'), `${exp.objective.text}\n${s.goal(m)}`],
            [t('How it is now', 'Hoe het nu is'), this.per100(round(d.baseline * 100), m)],
            [t('What the team found', 'Wat het team vond'), analysis && (analysis.conclusion || analysis.situation)],
            [t('The explanation it tests', 'De verklaring die getest wordt'), why && [why.title, why.claim].filter(Boolean).join('\n')],
            [met ? t('What the team expects', 'Wat het team verwacht') : t('What the owner expects', 'Wat de opdrachtgever verwacht'), exp.hypothesis],
            ...this.provesOf(exp), ...this.firstGroup(this.firstAt(exp.revisedAt || exp.createdAt)), ...this.gain(exp.revisedAt || exp.createdAt), ...this.learnt(this.takenAt(exp.revisedAt || exp.createdAt)),
          ])),
        part('chapter', 'demands', t('What the design has to meet', 'Waar het ontwerp aan moet voldoen'),
          ul([
            ...exp.guardrails.map(g => [g.text, s.metric(g.metric)].filter(Boolean).join('\n')),
            ...this.kits(exp),
            h.policy().requireProfit ? t('It earns no less per person than how it is now.', 'Het levert per persoon niet minder op dan hoe het nu is.') : '',
            t('The texts are honest: no false urgency, no hidden costs, no boxes ticked in advance.', 'De teksten zijn eerlijk: geen valse haast, geen verborgen kosten, geen vooraf aangevinkte vakjes.'),
          ])),
        part('chapter', 'look', t('What people get to see', 'Wat mensen te zien krijgen'),
          p(t(`Table ${tableNo('versions')} puts the versions next to each other. Version ${a.id} is how it is now.`, `Tabel ${tableNo('versions')} zet de versies naast elkaar. Versie ${a.id} is hoe het nu is.`)),
          table('versions', t('The versions', 'De versies'), [t('Version', 'Versie'), t('What it is', 'Wat het is'), t('What people read', 'Wat mensen lezen')],
            exp.variants.map(v => [`${v.id}. ${v.name}`, [v.description, v.price != null ? t(`Price: ${s.money(v.price, v.currency)}`, `Prijs: ${s.money(v.price, v.currency)}`) : ''].filter(Boolean).join('\n'), v.copy])),
          used.length ? [p(t('It builds on what customers see already:', 'Het bouwt voort op wat klanten al zien:')), ul(used.map(x => `${this.stepOf(x).name}: ${quoted(x.title)}`))] : null),
        part('chapter', 'means', t('What it takes', 'Wat ervoor nodig is'),
          facts([
            [t('People', 'Mensen'), short ? t(`Whoever comes by: about ${s.num(total)} ${per}, shared by ${s.num(exp.variants.length)} versions`, `Wie er langskomt: ongeveer ${s.num(total)} ${per}, verdeeld over ${s.num(exp.variants.length)} versies`) : t(`${s.num(d.perVariant)} ${per} for each version, ${s.num(total)} in all`, `${s.num(d.perVariant)} ${per} voor elke versie, ${s.num(total)} in totaal`)],
            [t('Time', 'Tijd'), short ? t(`At most ${most}, and as long again when a version does clearly better`, `Hoogstens ${most}, en nog eens zo lang als een versie het duidelijk beter doet`) : weak ? t(`${cap(days)}. At most ${s.count(d.maxDays, 'day|days', '')} was agreed`, `${cap(days)}. Er was hoogstens ${s.count(d.maxDays, '', 'dag|dagen')} afgesproken`) : t(`About ${days}, with ${s.num(d.dailyTraffic)} ${per} a day`, `Ongeveer ${days}, bij ${s.num(d.dailyTraffic)} ${per} per dag`)],
          ]),
          tasks.length ? [p(t('This has to be done before the start:', 'Dit moet voor de start gebeuren:')), ul(tasks.map(x => [x.title, x.plan].filter(Boolean).join('\n')))] : null),
        exp.stakes ? this.stakesPart(exp.stakes, high, t('it', 'de test')) : null,
        part('chapter', 'worth', t('What the test can and can’t show', 'Wat de test wel en niet kan laten zien'),
          short ? [
            p(t('With few people only a big difference shows. A small one stays unseen, and that is fine here: the team is looking for a version that does much better.', 'Met weinig mensen valt alleen een groot verschil op. Een klein verschil blijft onzichtbaar, en dat geeft hier niet: het team zoekt een versie die het veel beter doet.')),
            p(t('Most versions may fail. Each of them costs little, and one that works can bring a lot.', 'De meeste versies mogen mislukken. Elke versie kost weinig, en één die werkt kan veel opleveren.')),
            p(say(once ? t('A version that does best can be lucky. So it goes once more, with other people', 'Een versie die het beste doet, kan geluk hebben. Daarom gaat die nog een keer, bij andere mensen') : t('The best version can be lucky. So it goes once more, with other people', 'De beste versie kan geluk hebben. Daarom gaat die nog een keer, bij andere mensen'), t('It only stays when it does better again', 'Die blijft alleen als hij het opnieuw beter doet'))),
          ] : p(say(t(`The test shows a difference of ${s.num(round(d.mde * 100))} or more for every 100 ${per}`, `De test laat een verschil zien van ${s.num(round(d.mde * 100))} of meer op elke 100 ${per}`), t('A smaller difference stays unseen', 'Een kleiner verschil blijft onzichtbaar'))),
          beyond ? p(t(`The test needs about ${s.num(beyond.takes)} people, and there are about ${s.num(beyond.size)} in ${quoted(beyond.name)}. Most of the people in the test come from outside that group, so it says little about the group itself.`, `De test vraagt ongeveer ${s.num(beyond.takes)} mensen, en in ${quoted(beyond.name)} zitten er ongeveer ${s.num(beyond.size)}. De meeste mensen in de test komen van buiten die groep, dus hij zegt weinig over de groep zelf.`)) : null,
          p(short ? t('Nobody decides before the days are over. Early numbers often point to a winner that isn’t there.', 'Niemand beslist voordat de dagen om zijn. Vroege cijfers wijzen vaak een winnaar aan die er niet is.') : t('Nobody decides before the planned number has been counted. Early numbers often point to a winner that isn’t there.', 'Niemand beslist voordat het geplande aantal geteld is. Vroege cijfers wijzen vaak een winnaar aan die er niet is.')),
          p(odds ? say(odds, chance < 50 ? t('So the team itself thinks no win is more likely. That answer is useful too: it shows what doesn’t have to be built', 'Het team vindt zelf dus waarschijnlijker dat er niets wint. Ook dat is een nuttig antwoord: het laat zien wat er niet gebouwd hoeft te worden') : '') : '')),
        part('conclusion', 'end', t('Conclusion and next steps', 'Conclusie en vervolg'),
          p(weak ? t('Customers don’t get to see this yet: too few people come by for an answer in time.', 'Klanten krijgen dit nog niet te zien: er komen te weinig mensen langs voor een antwoord op tijd.')
            : say(t(`Some of the customers get to see ${names}, the others see what is there now`, `Een deel van de klanten krijgt ${names} te zien, de rest ziet hoe het nu is`), t(`That shows whether it brings ${lower(s.goal(m))}`, `Zo blijkt of het ${lower(s.goal(m))} oplevert`), why ? t(`It builds on this explanation: ${quoted(why.title)}`, `Het bouwt op deze verklaring: ${quoted(why.title)}`) : '')),
          actions(weak ? [
            [this.team, t('Makes a design that needs fewer people, or that only has to show a larger difference', 'Maakt een ontwerp dat minder mensen vraagt, of dat alleen een groter verschil hoeft te laten zien'), t('In its next meeting', 'In de volgende vergadering')],
            [this.owner, t('Can start it anyway, knowing that it may give no answer', 'Kan toch beginnen, in de wetenschap dat er misschien geen antwoord komt'), t('Whenever the owner wants', 'Wanneer de opdrachtgever dat wil')],
          ] : [
            tasks.length ? [this.builder(), s.some(tasks.length, `Does the task in chapter ${chapter('means')}|Does the # tasks in chapter ${chapter('means')}`, `Doet de taak uit hoofdstuk ${chapter('means')}|Doet de # taken uit hoofdstuk ${chapter('means')}`), t('Before the start', 'Voor de start')] : null,
            short ? (tasks.length ? [this.owner, t('Says yes as soon as people can see every version', 'Zegt ja zodra mensen elke versie kunnen zien'), t('As soon as everything is ready', 'Zodra alles klaar is')] : [this.team, t('Starts the test', 'Start de test'), t('Right away', 'Meteen')])
              : met ? [this.owner, t('Reads the launch plan and says yes or no', 'Leest het draaiboek en zegt ja of nee'), t('As soon as the team asks for it', 'Zodra het team erom vraagt')] : [this.owner, t('Starts the test', 'Start de test'), t('As soon as everything is ready', 'Zodra alles klaar is')],
          ])),
      ],
    });
  }

  /** The chapter on what can be lost with something (stakes.js). it: what that is called in a sentence. */
  stakesPart(stakes, high, it) {
    const { t } = this;
    return part('chapter', 'stakes', t('What can be lost', 'Wat er te verliezen valt'),
      p(high ? t(`Much can be lost with ${it}, so nobody just tries it. The team looked for something smaller first, and the owner decides.`, `Er valt met ${it} veel te verliezen, dus niemand probeert dit zomaar. Het team zocht eerst naar iets kleiners, en de opdrachtgever beslist.`)
        : t(`Little can be lost with ${it}, so nobody has to know beforehand what works.`, `Er valt met ${it} weinig te verliezen, dus hoeft niemand vooraf te weten wat werkt.`)),
      facts(this.atStake(stakes, high)));
  }

  /** What the team made, where the workflow has no test: that is the design customers get to see. */
  designOfWork(all) {
    if (all.every(m => m.apart)) return this.lesson(all);
    const made = all.slice(0, 26), first = chapter(made[0].id), last = chapter(made[made.length - 1].id); /* the letters there are */
    const { t, s } = this;
    const doc = this.h.pve.root(), shown = made.filter(m => (this.h.workflow.known(m.step) || {}).seen);
    /* A business model is for the owner: with nothing else to show, the report doesn't say it is for customers. */
    const inside = !shown.length && made.some(m => m.model || m.apart || m.beach);
    /* What was taken apart belongs to somebody else: it is there to learn from, and not to put into use. */
    const taken = made.filter(m => m.apart), about = m => subjectWords(m.apart.of, s.lang), tried = made.map(m => this.chosenBy(m)).filter(Boolean), chosen = shown.length > 0 && tried.length === shown.length;
    return paper({
      title: inside ? t('What the business is built on', 'Waar het bedrijf op gebouwd is') : t('Ready for customers', 'Klaar voor de klant'), about: cap(s.and([...new Set(made.map(m => lower(this.stepOf(m).name)))])),
      question: inside ? t('What did the team make, and why this?', 'Wat heeft het team gemaakt, en waarom dit?') : this.question('design'),
      reader: t('The owner, and whoever puts it into use', 'De opdrachtgever, en wie het in gebruik neemt'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          p(say(taken.length ? t(`To learn from how it works, the team first took ${s.and(taken.map(about))} apart`, `Om te leren van hoe het werkt, ontleedde het team eerst ${s.and(taken.map(about))}`) : '',
            t(`The team has made what the business starts with: ${s.and(made.filter(m => !m.apart).map(m => quoted(m.title)))}`, `Het team heeft gemaakt waar het bedrijf mee begint: ${s.and(made.filter(m => !m.apart).map(m => quoted(m.title)))}`), t('It is ready to use', 'Het is klaar voor gebruik'),
            chosen ? t('Real people chose what customers get to see, with what they did. The numbers will tell what it earns', 'Echte mensen kozen wat klanten te zien krijgen, met wat ze deden. Wat het oplevert, moeten de cijfers laten zien') : t('Nobody knows yet whether it works: the numbers will tell', 'Niemand weet nog of het werkt: dat moeten de cijfers laten zien')))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(t('The team has now done every step in which it makes something.', 'Het team heeft nu elke stap gedaan waarin het iets maakt.')),
          p(inside ? t('This report answers two questions: what did the team make, and why this?', 'Dit rapport beantwoordt twee vragen: wat heeft het team gemaakt, en waarom dit?')
            : t('This report answers two questions: what do customers get to see, and why this?', 'Dit rapport beantwoordt twee vragen: wat krijgen klanten te zien, en waarom dit?')),
          p(t(`Chapter ${chapter('goal')} says what it is for, and chapter ${chapter('look')} what was made.${made.length === 1 ? ` Appendix ${first} gives the full text.` : ` Appendices ${first} ${made.length === 2 ? 'and' : 'to'} ${last} give the full texts.`}`,
            `Hoofdstuk ${chapter('goal')} zegt waar het voor is, en hoofdstuk ${chapter('look')} wat er gemaakt is.${made.length === 1 ? ` Bijlage ${first} geeft de volledige tekst.` : ` Bijlage ${first} ${made.length === 2 ? 'en' : 'tot en met'} ${last} geven de volledige teksten.`}`))),
        part('chapter', 'goal', t('What it is for', 'Waar het voor is'), facts([...this.offer(doc), ...this.unseen(this.seesAt(this.h.now())), ...this.firstGroup(this.firstAt(this.h.now())), ...this.gain(this.h.now()), ...this.earns(this.modelAt(this.h.now())), ...this.learnt(taken)]), this.goals(doc), made.some(m => m.beach) ? this.askedPeople() : null),
        part('chapter', 'look', t('What was made', 'Wat er gemaakt is'),
          p(t(`Table ${tableNo('made')} lists what the team made, and which points of the plan it answers.`, `Tabel ${tableNo('made')} noemt wat het team maakte, en op welke punten van het plan dat antwoord geeft.`)),
          table('made', t('What the team made', 'Wat het team maakte'), [t('What', 'Wat'), t('Title', 'Titel'), t('Who sees it', 'Wie het ziet'), t('What it answers', 'Waar het antwoord op geeft')],
            made.map(m => [this.stepOf(m).name, m.apart ? `${m.title}\n${cap(about(m))}` : m.title, shown.includes(m) ? t('Customers', 'Klanten') : t('Only the team', 'Alleen het team'), (m.serves || []).map(ref => this.itemText(ref)).filter(Boolean).slice(0, 3).join('\n')])),
          tried.length ? [p(t('What real people did, decided on this:', 'Wat echte mensen deden, besliste hierover:')), ul(tried)] : null),
        part('conclusion', 'end', t('Conclusion and next steps', 'Conclusie en vervolg'),
          p(say(!shown.length ? t('Customers see none of this directly: it steers what the business does', 'Klanten zien hier niets rechtstreeks van: het stuurt wat het bedrijf doet')
            : shown.length === made.length ? t('Customers get to see all of this, because together it answers what the plan asks', 'Klanten krijgen dit allemaal te zien, omdat het samen antwoord geeft op wat het plan vraagt')
              : t(`Customers get to see ${s.and(shown.map(m => quoted(m.title)))}. The rest says for whom that is, and why`, `Klanten krijgen ${s.and(shown.map(m => quoted(m.title)))} te zien. De rest zegt voor wie dat is, en waarom`),
          t('Whether it works shows in the numbers', 'Of het werkt, blijkt uit de cijfers'))),
          actions([
            [this.builder(), t('Puts it into use', 'Neemt het in gebruik'), t('Now', 'Nu')],
            [this.owner, t('Hands in the numbers, so that everyone sees what it does', 'Levert de cijfers aan, zodat iedereen ziet wat het doet'), t('Every week', 'Elke week')],
          ])),
        ...made.map(m => part('appendix', m.id, `${m.apart ? this.takenName(m) : this.stepOf(m).name}: ${quoted(m.title)}`, record('made', { id: m.id }))),
      ],
    });
  }

  /** Boxful, taken apart: what the text about one of those is called. */
  takenName(m) { const name = cap(subjectWords(m.apart.of, this.s.lang)); return this.t(`${name}, taken apart`, `${name}, ontleed`); }

  /** What there is to learn from what was taken apart, while the team hasn't made anything of its own yet. One of them
      gets a chapter for its parts and one for the pieces, several get a chapter each. */
  lesson(all) {
    const { t, s } = this, made = all.slice(0, 26), name = m => subjectWords(m.apart.of, s.lang), names = s.and(made.map(name)), one = made.length === 1;
    const kinds = made.map(m => m.apart.of.kind), ours = kinds.every(k => k === 'ours'), first = chapter(made[0].id), last = chapter(made[made.length - 1].id);
    const rows = m => partsOf(m).filter(x => x.holds).map(x => [partName(m.step, x.name, s.lang), say(holdsName(x.holds, s.lang), cap(x.without)), this.sure(m.apart, x)]);
    const without = m => (rows(m).length ? [
      p(say(t(`Table ${tableNo(`parts-${m.id}`)} says what happens to ${name(m)} when a part is taken out`, `Tabel ${tableNo(`parts-${m.id}`)} zegt wat er met ${name(m)} gebeurt als een deel eruit gaat`), t('That is a judgment, however well the part itself is known', 'Dat is een oordeel, hoe goed het deel zelf ook bekend is'))),
      table(`parts-${m.id}`, t(`${cap(name(m))}, part by part`, `${cap(name(m))}, deel voor deel`), [t('Part', 'Deel'), t('Without it', 'Zonder dit deel'), t('How the part is known', 'Hoe het deel bekend is')], rows(m)),
    ] : one ? [] : [p(t('What happens when a part is taken out isn’t written down.', 'Wat er gebeurt als een deel eruit gaat, is niet opgeschreven.'))]);
    const pieces = m => [
      m.apart.use.length ? [one ? null : p(t('With the pieces, this business can do this:', 'Met de stukken kan dit bedrijf dit doen:')), facts(Object.keys(USE).map(k => [useName(k, s.lang), m.apart.use.filter(x => x.what === k).map(x => x.text).join('\n')]))]
        : p(t('What this business can do with the pieces isn’t written down.', 'Wat dit bedrijf met de stukken kan, is niet opgeschreven.')),
      m.apart.must.length ? [p(s.some(m.apart.must.length, 'It works as long as this is true:|It works as long as these things are true:', 'Het werkt zolang dit waar is:|Het werkt zolang deze dingen waar zijn:')), ul(m.apart.must.map(x => say(quoted(x.text), x.find)))]
        : p(t('What it rests on isn’t written down.', 'Waar het op rust, is niet opgeschreven.')),
    ];
    const says = m => say(m.apart.core ? t(`${cap(name(m))} comes down to this: ${quoted(m.apart.core)}`, `${cap(name(m))} komt hierop neer: ${quoted(m.apart.core)}`) : t(`The team took ${name(m)} apart`, `Het team ontleedde ${name(m)}`));
    const falls = one && this.partsThat(made[0].apart, 'falls'), loose = one && this.partsThat(made[0].apart, 'same');
    const title = t(`What there is to learn from ${names}`, `Wat er van ${names} te leren valt`), judged = rows(made[0]).length > 0;
    return paper({
      title: ours ? t('What holds this business up', 'Wat dit bedrijf overeind houdt') : title.length <= 90 ? title : t('What there is to learn', 'Wat er te leren valt'),
      about: cap(names), question: ours ? t('What holds this business up, and what can it do without?', 'Wat houdt dit bedrijf overeind, en wat kan het missen?') : t('What can this business learn from it?', 'Wat kan dit bedrijf ervan leren?'),
      reader: t('The owner, and whoever builds on it', 'De opdrachtgever, en wie erop voortbouwt'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          ...made.map(m => p(says(m))),
          p(say(falls ? t(`It falls over without ${falls}`, `Zonder ${falls} valt het om`) : '', loose ? t(`Nobody would miss ${loose}`, `Niemand zou ${loose} missen`) : '')),
          p(ours ? t('These are judgments: only real numbers show whether they are right.', 'Dit zijn oordelen: alleen echte cijfers laten zien of ze kloppen.')
            : t('Whether that works here too still has to show, with this business’s own customers.', 'Of dat hier ook werkt, moet nog blijken, bij de eigen klanten van dit bedrijf.'))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(t(`The team took ${names} apart, the way a mechanic takes a machine apart: to see what holds it up.`, `Het team ontleedde ${names}, zoals een monteur een machine uit elkaar haalt: om te zien wat het overeind houdt.`)),
          p(ours ? t('This report answers two questions: what holds this business up, and what can it do without?', 'Dit rapport beantwoordt twee vragen: wat houdt dit bedrijf overeind, en wat kan het missen?')
            : t('This report answers one question: what can this business learn from it?', 'Dit rapport beantwoordt één vraag: wat kan dit bedrijf ervan leren?')),
          p(one ? t(`${judged ? `Chapter ${chapter('look')} takes the parts out, one at a time. ` : ''}Chapter ${chapter('use')} says what to do with the pieces. Appendix ${first} describes the parts themselves.`,
            `${judged ? `Hoofdstuk ${chapter('look')} haalt de delen er één voor één uit. ` : ''}Hoofdstuk ${chapter('use')} zegt wat er met de stukken te doen is. Bijlage ${first} beschrijft de delen zelf.`)
            : t(`Chapter ${s.and(made.map(m => chapter(`one-${m.id}`)))} each take one of them: what happens without each part, and what to do with the pieces. Appendices ${first} ${made.length === 2 ? 'and' : 'to'} ${last} describe the parts themselves.`.replace('Chapter', 'Chapters'),
              `Hoofdstuk ${s.and(made.map(m => chapter(`one-${m.id}`)))} nemen er elk één: wat er zonder elk deel gebeurt, en wat er met de stukken te doen is. Bijlage ${first} ${made.length === 2 ? 'en' : 'tot en met'} ${last} beschrijven de delen zelf.`))),
        ...(one ? [
          judged ? part('chapter', 'look', t('What happens without each part', 'Wat er zonder elk deel gebeurt'), without(made[0])) : null,
          part('chapter', 'use', t('What to do with the pieces', 'Wat er met de stukken te doen is'), pieces(made[0])),
        ] : made.map(m => part('chapter', `one-${m.id}`, cap(name(m)), without(m), pieces(m)))),
        part('conclusion', 'end', t('Conclusion and next steps', 'Conclusie en vervolg'),
          p(say(kinds.includes('business') ? t('This is something to learn from, and not to copy: names, texts and pictures belong to whoever made them', 'Dit is om van te leren, en niet om na te maken: namen, teksten en beelden zijn van wie ze gemaakt heeft') : '',
            ours ? t('Nothing in the business has changed yet: that is up to the owner', 'Er is nog niets aan het bedrijf veranderd: dat is aan de opdrachtgever') : t('Nothing has been made or tried for this business yet', 'Voor dit bedrijf is nog niets gemaakt of geprobeerd'))),
          actions([
            made.some(m => m.apart.must.length) ? [this.owner, ours ? t('Finds out whether what the business rests on is still true', 'Zoekt uit of waar het bedrijf op rust nog klopt') : t('Finds out whether what it rests on is true for this business’s own customers', 'Zoekt uit of waar het op rust ook klopt voor de eigen klanten van dit bedrijf'), t('This week', 'Deze week')] : null,
            [this.owner, t('Chooses the next step, so that the team can build on it', 'Kiest de volgende stap, zodat het team erop kan voortbouwen'), t('After reading this', 'Na het lezen hiervan')],
          ])),
        ...made.map(m => part('appendix', m.id, `${this.takenName(m)}: ${quoted(m.title)}`, record('made', { id: m.id }))),
      ],
    });
  }

  /* ================ 4. preparation ================ */

  /** The plan for the start of a test. launch: what is asked for, or what it started with. at: the moment of
      the milestone. approval: the question the owner answers, if there is one. */
  launch({ exp, launch, at, approval }) {
    const { t, s, h } = this;
    const d = exp.design, m = exp.objective.metric, per = s.name(m.per || 'exposures'), days = this.days(d);
    const done = x => x.status !== 'open' && (!x.completedAt || x.completedAt <= at);
    const tasks = h.tasks.list().filter(x => x.experiment === exp.id), open = tasks.filter(x => !done(x));
    const numbers = this.numbersFor(exp), gaps = numbers.filter(x => !x.sources.length), todo = open.length + gaps.length;
    const spend = launch.dailySpend || 0, today = localDay(at), end = addDays(today, d.days + (d.wait || 0)), last = addDays(today, this.lastDay(d));
    const names = s.and(exp.variants.slice(1).map(v => quoted(v.name))), reasons = this.reasons(exp, launch);
    const all = (exp.stakes || {}).money || 0, short = !!exp.quick, until = addDays(today, this.goDays(d)), over = addDays(until, this.goDays(d)), once = exp.variants.length === 2;
    return paper({
      title: todo ? s.some(todo, 'One thing to do before the start|# things to do before the start', 'Nog één ding te doen voor de start|Nog # dingen te doen voor de start') : t('Ready to start', 'Klaar om te beginnen'),
      about: exp.title, question: this.question('launch'),
      reader: t('The owner, and whoever starts the test', 'De opdrachtgever, en wie de test start'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          p(say(todo ? s.some(todo, 'The test can start once one more thing is done|The test can start once # more things are done', 'De test kan beginnen zodra er nog één ding gedaan is|De test kan beginnen zodra er nog # dingen gedaan zijn') : t('Everything is ready: the test can start', 'Alles is klaar: de test kan beginnen'),
            short ? t(`If it starts on ${s.date(today)}, it runs until ${s.date(until)}. ${once ? 'A version that does clearly better' : 'The best version'} then goes once more, until ${s.date(over)}`, `Als hij op ${s.date(today)} begint, loopt hij tot ${s.date(until)}. ${once ? 'Een versie die het duidelijk beter doet' : 'De beste versie'} gaat daarna nog een keer, tot ${s.date(over)}`)
              : t(`If it starts on ${s.date(today)}, it is done around ${s.date(end)}`, `Als hij op ${s.date(today)} begint, is hij rond ${s.date(end)} klaar`),
            spend ? t(`It costs at most ${s.money(spend)} a day`, `Hij kost hoogstens ${s.money(spend)} per dag`) : all ? t(`It costs at most ${s.money(all)} in all`, `Hij kost hoogstens ${s.money(all)} in totaal`) : t('It costs nothing extra', 'Hij kost niets extra'),
            exp.why ? t('Much can be lost with it, so the owner decides', 'Er valt veel mee te verliezen, dus beslist de opdrachtgever') : ''))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(say(approval ? t(`The team wants to start the test ${quoted(exp.title)}`, `Het team wil de test ${quoted(exp.title)} starten`) : launch.by === OWNER ? t(`The owner starts the test ${quoted(exp.title)}`, `De opdrachtgever start de test ${quoted(exp.title)}`) : t(`The team starts the test ${quoted(exp.title)}`, `Het team start de test ${quoted(exp.title)}`), this.off.includes('design') ? '' : t('The design report says why', 'Het ontwerprapport zegt waarom'))),
          p(t('This plan answers two questions: can the test start, and who does what, and when?', 'Dit draaiboek beantwoordt twee vragen: kan de test beginnen, en wie doet wat wanneer?')),
          p(t(`Chapter ${chapter('ready')} goes through what has to be ready. Chapter ${chapter('script')} gives the script from the first day to the last. Chapter ${chapter('costs')} gives the costs, ${exp.stakes ? `chapter ${chapter('stakes')} says what can be lost, ` : ''}and chapter ${chapter('stop')} says when the test stops.`, `Hoofdstuk ${chapter('ready')} loopt na wat er klaar moet zijn. Hoofdstuk ${chapter('script')} geeft het draaiboek van de eerste dag tot de laatste. Hoofdstuk ${chapter('costs')} geeft de kosten, ${exp.stakes ? `hoofdstuk ${chapter('stakes')} zegt wat er te verliezen valt, ` : ''}en hoofdstuk ${chapter('stop')} zegt wanneer de test stopt.`))),
        part('chapter', 'ready', todo ? t('Not everything is ready yet', 'Nog niet alles is klaar') : t('Everything is ready', 'Alles is klaar'),
          p(t(`Table ${tableNo('ready')} lists what the test needs, and how far that is.`, `Tabel ${tableNo('ready')} noemt wat de test nodig heeft, en hoe ver dat is.`)),
          table('ready', t('What has to be ready', 'Wat er klaar moet zijn'), [t('What', 'Wat'), t('How far it is', 'Hoe ver het is')], [
            ...tasks.map(x => [x.title, done(x) ? t('Done', 'Klaar') : t('To do', 'Nog doen')]),
            ...numbers.map(x => [t(`The number of ${x.name}`, `Het aantal ${x.name}`), x.sources.length ? t(`Comes from ${s.and(x.sources)}`, `Komt uit ${s.and(x.sources)}`) : t('Nobody counts this yet', 'Niemand telt dit nog')]),
            [t('Honest texts', 'Eerlijke teksten'), t('The system checked them and found nothing wrong', 'Het systeem heeft ze nagelopen en niets gevonden')],
          ])),
        part('chapter', 'script', t('Who does what, and when', 'Wie wat wanneer doet'),
          p(t(`Table ${tableNo('script')} is the script. Everyone who comes by sees one version, chosen by chance, and keeps seeing that one.`, `Tabel ${tableNo('script')} is het draaiboek. Iedereen die langskomt ziet één versie, door het toeval gekozen, en blijft die zien.`)),
          table('script', t('The script', 'Het draaiboek'), [t('When', 'Wanneer'), t('Who', 'Wie'), t('What', 'Wat')], [
            ...open.map(x => [t('Before the start', 'Voor de start'), this.builder(), x.title]),
            [t('At the start', 'Bij de start'), ...(approval ? [this.owner, t('Says yes, and the test begins', 'Zegt ja, en de test begint')] : [launch.by === OWNER ? this.owner : this.team, t('Starts the test', 'Start de test')])],
            [t('Every day', 'Elke dag'), this.owner, t(`Makes sure the numbers of each version come in: how many ${per}, and what they did`, `Zorgt dat de cijfers van elke versie binnenkomen: hoeveel ${per}, en wat ze deden`)],
            [t('With every new number', 'Bij elk nieuw cijfer'), this.system, t('Checks the limits, and stops the test when a version breaks one', 'Controleert de grenzen, en stopt de test als een versie er een overschrijdt')],
            this.off.includes('progress') ? null : [t('Every week', 'Elke week'), this.system, t('Makes a progress report', 'Maakt een voortgangsrapport')],
            ...(short ? [
              [t(`By ${s.date(until)}`, `Uiterlijk ${s.date(until)}`), this.system, once ? t('Looks whether the new version did clearly better. If it did, it goes once more. If not, the test ends', 'Kijkt of de nieuwe versie het duidelijk beter deed. Zo ja, dan gaat die nog een keer. Zo nee, dan eindigt de test') : t('Looks which version did best. If it did clearly better than the current one, it goes once more. If not, the test ends', 'Kijkt welke versie het beste deed. Deed die het duidelijk beter dan de huidige, dan gaat die nog een keer. Zo niet, dan eindigt de test')],
              [t('Right after that', 'Meteen daarna'), this.builder(), t('Shows only that version and the current one, dealt out again', 'Laat alleen nog die versie en de huidige zien, opnieuw verdeeld')],
              [t(`By ${s.date(over)}`, `Uiterlijk ${s.date(over)}`), this.system, t('Looks whether it did better again, and makes the test report', 'Kijkt of die het opnieuw beter deed, en maakt het testrapport')],
            ] : [[t(`Around ${s.date(end)}, at the latest ${s.date(last)}`, `Rond ${s.date(end)}, uiterlijk ${s.date(last)}`), this.system, t('Decides by the numbers, and makes the test report', 'Beslist op basis van de cijfers, en maakt het testrapport')]]),
          ])),
        part('chapter', 'costs', t('What it costs and brings', 'Wat het kost en oplevert'),
          facts([
            [t('Costs', 'Kosten'), short && spend ? t(`At most ${s.money(spend)} a day, so at most ${s.money(spend * d.maxDays * 2)} when it goes twice`, `Hoogstens ${s.money(spend)} per dag, dus hoogstens ${s.money(spend * d.maxDays * 2)} als hij twee keer gaat`) : spend ? t(`At most ${s.money(spend)} a day, so about ${s.money(spend * d.days)} for the whole test`, `Hoogstens ${s.money(spend)} per dag, dus ongeveer ${s.money(spend * d.days)} voor de hele test`) : all ? t(`At most ${s.money(all)} in all`, `Hoogstens ${s.money(all)} in totaal`) : t('Nothing extra', 'Niets extra')],
            [t('Time', 'Tijd'), short ? t(`At most ${s.count(this.goDays(d), 'day|days', '')} each time`, `Hoogstens ${s.count(this.goDays(d), '', 'dag|dagen')} per keer`) : t(`About ${days}`, `Ongeveer ${days}`)],
            [t('What it brings', 'Wat het oplevert'), short ? t('The version that people choose with what they do. When none does clearly better, everything stays as it was.', 'De versie die mensen kiezen met wat ze doen. Als er geen het duidelijk beter doet, blijft alles zoals het was.') : t(`An answer to the question whether ${names} does better. If it does, everyone gets to see it.`, `Een antwoord op de vraag of ${names} het beter doet. Als dat zo is, krijgt iedereen het te zien.`)],
          ])),
        exp.stakes ? this.stakesPart(exp.stakes, !!exp.why, t('it', 'de test')) : null,
        part('chapter', 'stop', t('When the test stops', 'Wanneer de test stopt'),
          ul([
            short ? t('When its days are over and the numbers of the last day are in. What people did then decides.', 'Als de dagen om zijn en de cijfers van de laatste dag binnen zijn. Dan beslist wat mensen deden.') : t('When the planned number of people has been counted. The numbers then decide.', 'Als het geplande aantal mensen geteld is. Dan beslissen de cijfers.'),
            ...exp.guardrails.map(g => {
              const [what, most] = lower(s.metric(g.metric)).split(/: (.*)/s);
              return most ? t(`When a version clearly breaks the limit for ${what}: ${most}.`, `Als een versie duidelijk over de grens voor ${what} gaat: ${most}.`) : t(`When a version clearly breaks this limit: ${what}.`, `Als een versie duidelijk over deze grens gaat: ${what}.`);
            }),
            short ? t('When those numbers still aren’t there two weeks later. Then nothing wins, and everything stays as it was.', 'Als die cijfers er twee weken later nog niet zijn. Dan wint er niets, en blijft alles zoals het was.') : t(`On ${s.date(last)}, if too few people have come by. Then nothing wins, and everything stays as it was.`, `Op ${s.date(last)}, als er te weinig mensen langskwamen. Dan wint er niets, en blijft alles zoals het was.`),
            t('At any moment the owner wants.', 'Op elk moment dat de opdrachtgever dat wil.'),
          ])),
        part('conclusion', 'end', t('The decision', 'De beslissing'),
          p(todo ? t(`The test can start once everything in table ${tableNo('ready')} is ready.`, `De test kan beginnen zodra alles in tabel ${tableNo('ready')} klaar is.`) : t('The test can start.', 'De test kan beginnen.')),
          reasons.length ? [p(t('The owner decides on this start, because:', 'De opdrachtgever beslist over deze start, omdat:')), ul(reasons)] : null,
          actions([
            open.length ? [this.builder(), s.some(open.length, 'Does the open task|Does the # open tasks', 'Doet de open taak|Doet de # open taken'), t('Before the start', 'Voor de start')] : null,
            gaps.length ? [this.owner, t(`Makes sure someone counts the number of ${s.and(gaps.map(x => x.name))}`, `Zorgt dat iemand het aantal ${s.and(gaps.map(x => x.name))} telt`), t('Before the start', 'Voor de start')] : null,
            reasons.length ? [this.owner, t('Says yes or no to the start', 'Zegt ja of nee tegen de start'), t('After reading this', 'Na het lezen')]
              : [this.owner, t('Hands in the first numbers', 'Levert de eerste cijfers aan'), d.wait ? s.date(addDays(today, d.wait)) : t('The day after the start', 'De dag na de start')],
          ]),
          record('decision', { on: 'launch', id: exp.id, ...(approval ? { approval } : {}) })),
      ],
    });
  }

  /* ================ 5. realisation ================ */

  /** How a running test goes (exp), or the work of a workflow without one: the five things a project is
      steered on, each next to the plan. It never says which version is ahead. since: when that work began. */
  progress({ exp, week, since }) {
    const { t, s } = this;
    const rows = exp ? [this.timeRow(exp), this.moneyRow(exp), this.qualityRow(exp), this.numbersRow(exp), this.tasksRow(exp)] : [this.weekRow(week, since), this.moneyRow(null, since), this.planRow(), this.numbersRow(null), this.tasksRow(null)];
    const first = this.firstAt(this.h.now()), count = first && this.h.made.beachNow().again ? [this.owner, t(`Fills in what people in ${quoted(first.name)} do now`, `Vult in wat mensen in ${quoted(first.name)} nu doen`), t('This week', 'Deze week')] : null;
    const off = rows.filter(r => r.tone === 'bad'), slow = rows.filter(r => r.tone === 'watch'), asks = [...rows.map(r => r.ask), count].filter(Boolean), today = localDay(this.h.now());
    const track = slow.length ? t('mostly on track', 'grotendeels op schema') : t('on track', 'op schema');
    const it = exp ? t('The test', 'De test') : t('The work', 'Het werk');
    return paper({
      title: off.length ? t(`Week ${week}: needs attention`, `Week ${week}: vraagt aandacht`) : `Week ${week}: ${track}`, about: exp ? exp.title : '', question: this.question('progress'), reader: this.owner,
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          p(say(off.length ? t(`${it} needs attention`, `${it} vraagt aandacht`) : t(`${it} is ${track}`, `${it} ligt ${track}`), ...rows.map(r => r.core),
            asks.length ? s.some(asks.length, 'The owner has one thing to do|The owner has # things to do', 'De opdrachtgever heeft één ding te doen|De opdrachtgever heeft # dingen te doen') : t('The owner doesn’t have to do anything extra', 'De opdrachtgever hoeft niets extra’s te doen')))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(exp ? t(`This report covers the test ${quoted(exp.title)}, from the start on ${s.date(exp.startedAt)} up to and including ${s.date(today)}.`, `Dit rapport gaat over de test ${quoted(exp.title)}, van de start op ${s.date(exp.startedAt)} tot en met ${s.date(today)}.`)
            : t(`This report covers the work from ${s.date(since)} up to and including ${s.date(today)}.`, `Dit rapport gaat over het werk van ${s.date(since)} tot en met ${s.date(today)}.`)),
          p(t('It answers two questions: does it go as planned, and does the owner have to do something?', 'Het beantwoordt twee vragen: loopt het volgens plan, en moet de opdrachtgever iets doen?')),
          p(t(`Chapter ${chapter('state')} puts the plan and the facts next to each other. Chapter ${chapter('off')} says what deviates, and chapter ${chapter('end')} what happens next.`, `Hoofdstuk ${chapter('state')} zet het plan en de feiten naast elkaar. Hoofdstuk ${chapter('off')} zegt wat er afwijkt, en hoofdstuk ${chapter('end')} wat er nu gebeurt.`))),
        part('chapter', 'state', t('The plan next to the facts', 'Het plan naast de feiten'),
          p(t(`Table ${tableNo('state')} goes through the five things a project is steered on.`, `Tabel ${tableNo('state')} loopt de vijf punten na waarop een project gestuurd wordt.`)),
          table('state', t(`How it stands after week ${week}`, `De stand na week ${week}`), [t('Point', 'Punt'), t('Plan', 'Plan'), t('Now', 'Nu'), t('Verdict', 'Oordeel')], rows.map(r => [r.name, r.plan, r.now, r.verdict])),
          first ? [p(t('One small group of people comes first. This is how far that is:', 'Eén kleine groep mensen komt het eerst. Zo ver is het daarmee:')), facts(this.firstGroup(first))] : null,
          exp && exp.quick ? p(this.bestSoFar(exp)) : null,
          exp && exp.quick ? p(t('Which version is ahead now isn’t in this report. Whoever looks before the days are over sees winners that aren’t there.', 'Welke versie nu voorstaat, staat niet in dit rapport. Wie kijkt voordat de dagen om zijn, ziet winnaars die er niet zijn.'))
          : exp ? p(t('Which version is ahead isn’t in this report. Whoever looks before enough people have been counted sees winners that aren’t there.', 'Welke versie voorstaat, staat niet in dit rapport. Wie kijkt voordat er genoeg mensen geteld zijn, ziet winnaars die er niet zijn.')) : null),
        part('chapter', 'off', off.length || slow.length ? t('What deviates from the plan', 'Wat er afwijkt van het plan') : t('Nothing deviates from the plan', 'Niets wijkt af van het plan'),
          off.length || slow.length ? facts([...off, ...slow].map(r => [r.name, r.about])) : p(t('The team goes on as planned.', 'Het team gaat verder zoals gepland.'))),
        part('conclusion', 'end', t('Conclusion, and the coming week', 'Conclusie, en de komende week'),
          p(say(off.length ? t(`${it} needs attention`, `${it} vraagt aandacht`) : t(`${it} is ${track}`, `${it} ligt ${track}`), asks.length ? '' : t('The owner doesn’t have to do anything extra', 'De opdrachtgever hoeft niets extra’s te doen'))),
          actions([...asks, [this.system, exp ? t('Makes the next progress report, or the test report when the test is done', 'Maakt het volgende voortgangsrapport, of het testrapport als de test klaar is') : t('Makes the next progress report', 'Maakt het volgende voortgangsrapport'), s.date(addDays(today, 7))]])),
      ],
    });
  }

  /** The outcome of a test. */
  test({ exp }) {
    const { t, s } = this;
    const m = exp.objective.metric, per = s.name(m.per || 'exposures'), d = exp.design, out = this.outcome(exp), met = this.meeting(exp), a = exp.variants[0];
    const compared = (exp.result && exp.result.comparisons) || [], units = exp.result && exp.result.profit, seen = this.counted(exp), some = seen.some(x => x.units), days = Math.max(1, daysFrom(localDay(exp.startedAt), localDay(out.at)));
    const sure = s.num(round((1 - (d.alphaPerComparison || d.alpha)) * 100)), name = id => `${id}. ${exp.variants.find(v => v.id === id).name}`;
    const many = exp.quick && exp.variants.length > 2, goes = (exp.quick && exp.result && exp.result.goes) || [], took = (go, id) => { const x = go && go.rows.find(r => r.version === id); return x ? t(`${s.num(x.did)} of ${s.num(x.units)}`, `${s.num(x.did)} van ${s.num(x.units)}`) : '–'; };
    const verdict = each => (each.some(x => x.ok === false) ? t('Broken', 'Overschreden') : each.some(x => x.ok === null) ? t('Not measured', 'Niet gemeten') : t('Holds', 'Voldoet'));
    return paper({
      title: out.title, about: exp.title, question: many ? t('Does one of the new versions do better than the current one?', 'Doet een van de nieuwe versies het beter dan de huidige?') : this.question('test'),
      reader: t('The owner, and the team for its next test', 'De opdrachtgever, en het team voor de volgende test'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'), p(say(out.answer, ...out.why, out.next)), p(this.proved(exp, true))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(t(`The test ${quoted(exp.title)} ran from ${s.date(exp.startedAt)} to ${s.date(out.at)}.${exp.hypothesis ? ' The team expected this:' : ''}`, `De test ${quoted(exp.title)} liep van ${s.date(exp.startedAt)} tot ${s.date(out.at)}.${exp.hypothesis ? ' Het team verwachtte dit:' : ''}`)), quote(exp.hypothesis),
          p(many ? t('This report answers one question: does one of the new versions do better than how it was?', 'Dit rapport beantwoordt één vraag: doet een van de nieuwe versies het beter dan hoe het was?') : t('This report answers one question: does the new version do better than how it was?', 'Dit rapport beantwoordt één vraag: doet de nieuwe versie het beter dan hoe het was?')),
          p(t(`Chapter ${chapter('method')} says how that was tested and chapter ${chapter('results')} what came out. Chapter ${chapter('end')} says what follows from it.`, `Hoofdstuk ${chapter('method')} zegt hoe dat getest is en hoofdstuk ${chapter('results')} wat eruit kwam. Hoofdstuk ${chapter('end')} zegt wat daaruit volgt.`))),
        part('chapter', 'method', t('How it was tested', 'Hoe het getest is'),
          p(say(t(`Everyone who came by saw one version, chosen by chance. Table ${tableNo('versions')} gives the versions`, `Iedereen die langskwam zag één versie, door het toeval gekozen. Tabel ${tableNo('versions')} geeft de versies`),
            goes.length > 1 ? t(`Version ${goes[0].best} then went once more: other people saw either that one or version ${a.id}`, `Versie ${goes[0].best} ging daarna nog een keer: andere mensen zagen die, of versie ${a.id}`) : '')),
          table('versions', t('The versions', 'De versies'), [t('Version', 'Versie'), t('What it is', 'Wat het is')], exp.variants.map(v => [name(v.id), v.description || v.copy])),
          facts([
            [t('Goal', 'Doel'), s.goal(m)],
            [t('Planned', 'Gepland'), exp.quick ? t(`At most ${s.count(this.goDays(d), 'day|days', '')} each time, with whoever came by`, `Hoogstens ${s.count(this.goDays(d), '', 'dag|dagen')} per keer, met wie er langskwam`) : t(`${s.num(d.perVariant)} ${per} for each version, in about ${this.days(d)}`, `${s.num(d.perVariant)} ${per} per versie, in ongeveer ${this.days(d)}`)],
            [t('Counted', 'Geteld'), some && exp.quick ? s.and(seen.map(x => t(`${s.num(x.units)} for version ${x.version}`, `${s.num(x.units)} voor versie ${x.version}`))) : some ? t(`${s.and(seen.map(x => `${s.num(x.units)} for version ${x.version}`))}, in ${s.count(days, 'day|days', '')}`, `${s.and(seen.map(x => `${s.num(x.units)} voor versie ${x.version}`))}, in ${s.count(days, '', 'dag|dagen')}`) : t(`Nothing yet, after ${s.count(days, 'day|days', '')}`, `Nog niets, na ${s.count(days, '', 'dag|dagen')}`)],
            [t('Needed to win', 'Nodig om te winnen'), [
              exp.quick ? t('Clearly better than the current version, and better again with other people', 'Duidelijk beter dan de huidige versie, en opnieuw beter bij andere mensen') : t(`A difference that can hardly be chance (${sure}% sure)`, `Een verschil dat bijna geen toeval kan zijn (${sure}% zeker)`), exp.guardrails.length ? t('No limit of the plan broken', 'Geen grens van het plan overschreden') : '', t('No less profit', 'Niet minder winst'),
            ].filter(Boolean).join('\n')],
          ])),
        part('chapter', 'results', compared.length ? out.finding : some ? t('What was counted, without a verdict', 'Wat er geteld is, zonder oordeel') : t('Nothing was counted', 'Er is niets geteld'),
          compared.length ? [
            goes.length ? [p(t(`Table ${tableNo('rates')} gives how many ${per} there were in each version, and how many of them became ${s.name(m.name)}.`, `Tabel ${tableNo('rates')} geeft hoeveel ${per} er bij elke versie waren, en hoeveel daarvan ${s.name(m.name)} werden.`)),
              table('rates', cap(t(`${s.name(m.name)} out of ${per}`, `${s.name(m.name)} op ${per}`)), [t('Version', 'Versie'), ...(goes.length > 1 ? [t('The first time', 'De eerste keer'), t('With other people', 'Bij andere mensen')] : [t('What people did', 'Wat mensen deden')]), ...(units ? [t(`Profit for every 100 ${per}`, `Winst op elke 100 ${per}`)] : [])],
                exp.variants.map((v, i) => [name(v.id), ...goes.map(go => took(go, v.id)), ...(units ? [s.money(units[i].perUnit * 100)] : [])])),
              p(goes.length > 1 ? t(`Version ${goes[0].best} did clearly better than version ${a.id} the first time, so it went once more. ${compared.find(c => c.version === goes[0].best).again ? 'It did better again.' : 'It didn’t do better again.'}`, `Versie ${goes[0].best} deed het de eerste keer duidelijk beter dan versie ${a.id}, dus ging die nog een keer. ${compared.find(c => c.version === goes[0].best).again ? 'Die deed het opnieuw beter.' : 'Die deed het niet opnieuw beter.'}`)
                : t(`Clearly better means at least one and a half times as good as version ${a.id}, or a difference that can hardly be chance.`, `Duidelijk beter is minstens anderhalf keer zo goed als versie ${a.id}, of een verschil dat bijna geen toeval kan zijn.`)),
            ] : p(units ? t(`Table ${tableNo('rates')} gives what people did with each version, and what it brought in.`, `Tabel ${tableNo('rates')} geeft wat mensen bij elke versie deden, en wat dat opleverde.`) : t(`Table ${tableNo('rates')} gives what people did with each version.`, `Tabel ${tableNo('rates')} geeft wat mensen bij elke versie deden.`)),
            goes.length ? null : table('rates', t(`Result for every 100 ${per}`, `Uitkomst op elke 100 ${per}`), [t('Version', 'Versie'), cap(s.name(m.name)), ...(units ? [t('Profit', 'Winst')] : [])], [
              [name(a.id), s.num(compared[0].control), ...(units ? [s.money(units[0].perUnit * 100)] : [])], ...compared.map((c, i) => [name(c.version), s.num(c.rate), ...(units ? [s.money(units[i + 1].perUnit * 100)] : [])])]),
            ...(goes.length ? [] : compared).map(c => p(say(
              Math.abs(c.difference) < 0.005 ? t(`Versions ${a.id} and ${c.version} come out the same`, `Versie ${a.id} en versie ${c.version} komen op hetzelfde uit`)
                : t(`For every 100 ${per} version ${c.version} comes out ${s.num(Math.abs(c.difference))} ${c.difference < 0 ? 'lower' : 'higher'} than version ${a.id}`, `Op elke 100 ${per} komt versie ${c.version} ${s.num(Math.abs(c.difference))} ${c.difference < 0 ? 'lager' : 'hoger'} uit dan versie ${a.id}`),
              t(`With ${sure}% certainty the real difference lies between ${s.num(c.interval[0])} and ${s.num(c.interval[1])}`, `Met ${sure}% zekerheid ligt het echte verschil tussen ${s.num(c.interval[0])} en ${s.num(c.interval[1])}`),
              c.significant ? t('That can hardly be chance', 'Dat kan bijna geen toeval zijn') : t('So it may well be chance', 'Het kan dus goed toeval zijn')))),
            exp.guardrails.length ? [p(t(`Table ${tableNo('limits')} holds the versions against the limits of the plan.`, `Tabel ${tableNo('limits')} legt de versies naast de grenzen van het plan.`)),
              table('limits', t('The limits, for every 100', 'De grenzen, op elke 100'), [t('Limit', 'Grens'), ...exp.variants.map(v => t(`Version ${v.id}`, `Versie ${v.id}`)), t('Verdict', 'Oordeel')], exp.guardrails.map((g, i) => {
                const each = compared.map(c => c.guardrails[i]);
                return [s.metric(g.metric), ...[each[0].control, ...each.map(x => x.value)].map(v => (v == null ? '–' : s.num(v))), verdict(each)];
              }))] : null,
          ] : [p(say(...out.why)), some ? [
            p(t(`Table ${tableNo('counts')} gives what was counted until then. It shows no winner: the test ended before the numbers could decide.`, `Tabel ${tableNo('counts')} geeft wat er tot dat moment geteld is. Een winnaar is er niet uit af te lezen: de test eindigde voordat de cijfers konden beslissen.`)),
            table('counts', t('What was counted', 'Wat er geteld is'), [t('Version', 'Versie'), cap(per), cap(s.name(m.name))], seen.map(x => [name(x.version), s.num(x.units), s.num(x.events)])),
          ] : null]),
        part('conclusion', 'end', t('Conclusion and advice', 'Conclusie en advies'),
          p(say(out.answer, compared.length ? out.next : '')), p(this.proved(exp)),
          !compared.length ? null : p(say(t(`This holds for the people who came by between ${s.date(exp.startedAt)} and ${s.date(out.at)}`, `Dit geldt voor de mensen die tussen ${s.date(exp.startedAt)} en ${s.date(out.at)} langskwamen`), goes.length ? t('With this few people only a big difference shows, so a small one may have stayed unseen', 'Met zo weinig mensen valt alleen een groot verschil op, dus een klein verschil kan gemist zijn') : compared.some(c => !c.significant) ? t(`A difference smaller than about ${s.num(round(d.mde * 100))} for every 100 ${per} would not have shown`, `Een verschil kleiner dan ongeveer ${s.num(round(d.mde * 100))} op elke 100 ${per} zou niet te zien zijn geweest`) : '')),
          p(met && met.chance != null && !out.open ? t(`Beforehand the team had given the new version a ${met.chance}% chance of winning.`, `Vooraf had het team de nieuwe versie ${met.chance}% kans gegeven om te winnen.`) : ''),
          actions(out.actions)),
      ],
    });
  }

  /** What a pit stop found and advises, and what the owner decided. */
  evaluation({ stop }) {
    const { t, s, h } = this;
    const f = stop.facts, r = stop.review, doc = h.pve.at('business', f.version) || h.pve.root();
    const stands = f.numbers.map(x => ({ ...x, ...this.stand(x) })), of = (...states) => stands.filter(x => states.includes(x.state));
    const good = of('holds', 'better', 'guarded'), bad = of('broken', 'worse', 'close'), rest = of('same', 'first', 'unknown'), guesses = wishesOf(doc).filter(w => f.wishes.guess.includes(w.id)), rests = this.rests(f.model), first = f.beach, edged = !!f.edge && f.edge.corner === 'edge';
    const advice = { go_on: t('go on with the plan as it is', 'ga door met het plan zoals het is'), change: t('change the plan', 'wijzig het plan'), stop: t('stop', 'stop') }[r.advice];
    const head = [t('What the plan asks', 'Wat het plan vraagt'), t('How it stands', 'Hoe het staat'), t('What shows it', 'Waaruit dat blijkt')], row = x => [x.text, x.label, x.now];
    const says = t(`The team advises the owner: ${advice}.`, `Het team adviseert de opdrachtgever: ${advice}.`);
    return paper({
      title: t(`Advice: ${advice}`, `Advies: ${advice}`), about: stop.title, question: this.question('evaluation'),
      reader: t('The owner, who decides', 'De opdrachtgever, die beslist'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'), p(say(says, this.tally(good.length, bad.length, rest.length))), p(this.moneyText(f))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p(t('Before it goes on, the team holds the whole business against the plan.', 'Voordat het verdergaat, legt het team het hele bedrijf naast het plan.')),
          p(t('This evaluation answers one question: does the project go on, change or stop?', 'Deze evaluatie beantwoordt één vraag: gaat het project door, verandert het of stopt het?')),
          p(t(`Chapter ${chapter('criteria')} says what was looked at. Chapter ${chapter('good')} gives what goes well, and chapter ${chapter('bad')} what doesn’t, or isn’t known. Chapter ${chapter('team')} gives the team’s own view, and chapter ${chapter('end')} the advice.`,
            `Hoofdstuk ${chapter('criteria')} zegt waarnaar gekeken is. Hoofdstuk ${chapter('good')} geeft wat goed gaat, en hoofdstuk ${chapter('bad')} wat niet goed gaat of nog onbekend is. Hoofdstuk ${chapter('team')} geeft de kijk van het team zelf, en hoofdstuk ${chapter('end')} het advies.`))),
        part('chapter', 'criteria', t('What was looked at', 'Waarnaar gekeken is'),
          facts([
            [t('The plan', 'Het plan'), s.some(stands.length, `Version ${f.version}: one requirement, limit or goal|Version ${f.version}: # requirements, limits and goals`, `Versie ${f.version}: één eis, grens of doel|Versie ${f.version}: # eisen, grenzen en doelen`)],
            [t('Money', 'Geld'), this.moneyText(f)], ['Tests', this.testsText(f)], [t('Tried out', 'Uitgeprobeerd'), f.tries && this.triedText(f.tries)], [this.team, this.teamText(f)],
            ...this.unseen(f.edge), ...this.firstGroup(first), ...this.worth(f.idea && f.idea.saves), ...this.earns(f.model), ...this.learnt(f.taken),
          ])),
        part('chapter', 'good', t('What goes well', 'Wat goed gaat'),
          good.length ? [p(t(`Table ${tableNo('good')} lists what holds.`, `Tabel ${tableNo('good')} noemt wat klopt.`)), table('good', t('What holds', 'Wat klopt'), head, good.map(row))] : p(t('Nothing in the plan has been proven yet.', 'Nog niets in het plan is bewezen.')),
          edged ? p(this.turnedOut(f.edge)) : null,
          first && this.goesWell(first) ? p(this.groupText(first)) : null),
        part('chapter', 'bad', t('What doesn’t go well, or isn’t known', 'Wat niet goed gaat, of nog onbekend is'),
          bad.length ? [p(t(`Table ${tableNo('bad')} lists what doesn’t hold.`, `Tabel ${tableNo('bad')} noemt wat niet klopt.`)), table('bad', t('What doesn’t hold', 'Wat niet klopt'), head, bad.map(row))] : p(t('Nothing was found that doesn’t hold.', 'Er is niets gevonden dat niet klopt.')),
          rest.length ? [p(t(`Table ${tableNo('rest')} lists what can’t be told yet.`, `Tabel ${tableNo('rest')} noemt wat nog niet te beoordelen is.`)), table('rest', t('What can’t be told yet', 'Wat nog niet te beoordelen is'), head, rest.map(row))] : null,
          guesses.length ? [p(s.some(guesses.length, 'No customer has confirmed this wish yet:|No customer has confirmed these wishes yet:', 'Deze wens heeft nog geen klant bevestigd:|Deze wensen heeft nog geen klant bevestigd:')), ul(guesses.map(w => quoted(w.text)))] : null,
          p(this.unknownOf(f.edge) || (edged ? '' : this.turnedOut(f.edge))),
          first && !this.goesWell(first) ? p(this.groupText(first)) : null,
          p(this.unknownWorth(f.idea)),
          rests.length ? [p(s.some(rests.length, 'The business model rests on this, and nobody knows yet whether it is true:|The business model rests on these things, and nobody knows yet whether they are true:', 'Het bedrijfsmodel rust hierop, en niemand weet nog of het klopt:|Het bedrijfsmodel rust op deze dingen, en niemand weet nog of ze kloppen:')), ul(rests.map(quoted))] : null),
        part('chapter', 'team', t('What the team sees', 'Wat het team ziet'),
          p(t('The team wrote this together in its meeting.', 'Het team schreef dit samen in de vergadering.')), record('made', { id: stop.id, but: 1 })),
        part('conclusion', 'end', t('Advice and decision', 'Advies en beslissing'),
          p(`${says} ${t('It gives this reason:', 'Het geeft deze reden:')}`), quote(stop.parts[stop.parts.length - 1].text),
          r.changes.length ? [p(t(`Table ${tableNo('changes')} gives the changes the team proposes.`, `Tabel ${tableNo('changes')} geeft de wijzigingen die het team voorstelt.`)),
            table('changes', t('The proposed changes', 'De voorgestelde wijzigingen'), [t('Change', 'Wijziging'), t('Why', 'Waarom')], r.changes.map(c => [this.change(c.change, doc), c.why]))] : null,
          actions([
            [this.owner, t('Decides: go on, change the plan or stop', 'Beslist: doorgaan, het plan wijzigen of stoppen'), t('Before the team goes on', 'Voordat het team verdergaat')],
            guesses.length ? [this.owner, s.some(guesses.length, 'Asks a few customers whether the wish that is still a guess is true|Asks a few customers whether the # wishes that are still a guess are true', 'Vraagt een paar klanten of de wens klopt die nog een aanname is|Vraagt een paar klanten of de # wensen kloppen die nog een aanname zijn'), t('Before the next pit stop', 'Voor de volgende pitstop')] : null,
            rests.length ? [this.owner, t('Finds out whether what the business model rests on is true', 'Zoekt uit of klopt waar het bedrijfsmodel op rust'), t('Before the next pit stop', 'Voor de volgende pitstop')] : null,
            ...this.edgeAsks(f.edge, t('Before the next pit stop', 'Voor de volgende pitstop')),
            first ? this.firstAsk(first, t('Before the next pit stop', 'Voor de volgende pitstop')) : null,
            first ? this.needAsk(first, t('Before the next pit stop', 'Voor de volgende pitstop')) : null,
            [this.team, t('Goes on with what the owner decides', 'Gaat verder met wat de opdrachtgever beslist'), t('Right after that', 'Meteen daarna')],
          ]),
          record('decision', { on: 'evaluation', id: stop.id })),
      ],
    });
  }

  /* ================ 6. aftercare ================ */

  /** The end of the project: what it delivered next to the plan, what it cost and what is left to do. at: when
      the owner ended it, why: "pitstop" or "close", note: what the owner wrote about it. */
  final({ at, why, note }) {
    const { t, s, h } = this;
    const doc = h.pve.root(), start = h.pve.history(doc.id)[0].at, money = this.whole(start, at), days = Math.max(1, daysFrom(localDay(start), localDay(at))), limit = this.budgetOf(doc);
    const tests = h.store.all('experiment').filter(e => e.startedAt), tested = tests.length || h.workflow.get().steps.some(x => x.type === 'test'), ended = tests.filter(e => ENDED.includes(e.status)), open = tests.filter(e => !ENDED.includes(e.status)), won = ended.filter(e => e.result && e.result.winner);
    const stands = h.pitstop.numbers().map(x => ({ ...x, ...this.stand(x) })), of = (...states) => stands.filter(x => states.includes(x.state));
    const good = of('holds', 'better', 'guarded'), bad = of('broken', 'worse', 'close'), team = h.meeting.teamRecord();
    const tasks = h.tasks.list({ status: 'open' }), guesses = wishesOf(doc).filter(w => w.known === 'guess'), outside = h.activeAgents().filter(a => a.outside);
    const looks = h.made.list().filter(m => m.step === 'lookback' && m.status === 'in_use').pop(), idea = h.made.idea(), model = this.modelAt(at), first = this.firstAt(at), tries = h.tries.record(), sees = this.seesAt(at, doc), known = h.edge.all();
    const kept = [
      ...won.map(e => t(`${quoted(e.variants.find(v => v.id === e.result.winner).name)}, which won with real people`, `${quoted(e.variants.find(v => v.id === e.result.winner).name)}, die won bij echte mensen`)),
      ...h.made.inUse().filter(m => (h.workflow.known(m.step) || {}).seen).map(m => `${this.stepOf(m).name}: ${quoted(m.title)}`)];
    const profit = this.profit(money, t('over the whole project', 'over het hele project')), tally = this.tally(good.length, bad.length, stands.length - good.length - bad.length);
    const left = [
      ...open.map(e => t(`The test ${quoted(e.title)} was not finished.`, `De test ${quoted(e.title)} is niet afgerond.`)), ...tasks.map(x => t(`This task is still open: ${quoted(x.title)}.`, `Deze taak staat nog open: ${quoted(x.title)}.`)),
      ...bad.map(x => t(`This doesn’t hold: ${quoted(x.text)}.`, `Dit klopt niet: ${quoted(x.text)}.`)), ...guesses.map(w => t(`No customer has confirmed this wish: ${quoted(w.text)}.`, `Geen klant heeft deze wens bevestigd: ${quoted(w.text)}.`)), this.unknownOf(sees), this.unknownWorth(idea && { saves: savesOf(idea) }),
      ...this.rests(model).map(x => t(`The business model rests on this, and nobody knows yet whether it is true: ${quoted(x)}.`, `Het bedrijfsmodel rust hierop, en niemand weet nog of het klopt: ${quoted(x)}.`)),
      first && !['won', 'only'].includes(first.stage) ? this.groupText(first) : ''].filter(Boolean);
    return paper({
      title: money.measured ? (money.profit < 0 ? t(`A loss of ${s.money(-money.profit)} in ${s.count(days, 'day|days', '')}`, `${s.money(-money.profit)} verlies in ${s.count(days, '', 'dag|dagen')}`) : t(`${s.money(money.profit)} profit in ${s.count(days, 'day|days', '')}`, `${s.money(money.profit)} winst in ${s.count(days, '', 'dag|dagen')}`)) : t(`The project after ${s.count(days, 'day|days', '')}`, `Het project na ${s.count(days, '', 'dag|dagen')}`),
      about: doc.title, question: this.question('final'), reader: t('The owner, who closes the project with it', 'De opdrachtgever, die er het project mee afsluit'),
      parts: [
        part('summary', 'summary', t('Summary', 'Samenvatting'),
          p(say(profit, tally, tested ? this.ended(ended.length, won.length) : ''))),
        part('introduction', 'intro', t('Introduction', 'Inleiding'),
          p((why === 'pitstop' ? t(`At the pit stop of ${s.date(at)} the owner decided to stop.`, `Bij de pitstop van ${s.date(at)} besloot de opdrachtgever te stoppen.`) : t(`The owner ended the project on ${s.date(at)}.`, `De opdrachtgever beëindigde het project op ${s.date(at)}.`)) + (note ? t(' The reason:', ' De reden:') : '')), quote(note),
          p(t('This report answers two questions: what did the project deliver, and what did it cost?', 'Dit verslag beantwoordt twee vragen: wat heeft het project opgeleverd, en wat heeft het gekost?')),
          p(t(`Chapter ${chapter('result')} holds the result against the plan. Chapters ${chapter('tests')} and ${chapter('money')} give the tests, the time and the money. Chapter ${chapter('lessons')} says what was learned, and chapter ${chapter('left')} what is left to do. With chapter ${chapter('end')} the owner closes the project. Appendix ${chapter('archive')} lists all documents.`,
            `Hoofdstuk ${chapter('result')} legt het resultaat naast het plan. Hoofdstuk ${chapter('tests')} en ${chapter('money')} geven de tests, de tijd en het geld. Hoofdstuk ${chapter('lessons')} zegt wat er geleerd is, en hoofdstuk ${chapter('left')} wat er nog te doen is. Met hoofdstuk ${chapter('end')} sluit de opdrachtgever het project af. Bijlage ${chapter('archive')} noemt alle documenten.`))),
        part('chapter', 'result', t('The result next to the plan', 'Het resultaat naast het plan'),
          facts([...this.offer(doc, true), ...this.unseen(sees), ...this.firstGroup(first), ...this.gain(at), ...this.earns(model && { ...model, real: h.data.payers({ at }) })]),
          p(t(`Table ${tableNo('result')} shows how everything the plan asks stands at the end.`, `Tabel ${tableNo('result')} laat zien hoe alles wat het plan vraagt er aan het eind voor staat.`)),
          table('result', t('The plan, and how it stands', 'Het plan, en hoe het ervoor staat'), [t('What the plan asks', 'Wat het plan vraagt'), t('How it stands', 'Hoe het staat'), t('What shows it', 'Waaruit dat blijkt')], stands.map(x => [x.text, x.label, x.now])),
          kept.length ? [p(t('This is in use now:', 'Dit is nu in gebruik:')), ul(kept)] : null),
        part('chapter', 'tests', t('The tests', 'De tests'),
          tests.length ? [p(t(`Table ${tableNo('tests')} lists every test that ran.`, `Tabel ${tableNo('tests')} noemt elke test die liep.`)),
            table('tests', t('The tests and their outcome', 'De tests en hun uitkomst'), ['Test', t('Started', 'Begonnen'), t('Outcome', 'Uitkomst')], tests.map(e => [e.title, s.date(e.startedAt), ENDED.includes(e.status) ? this.outcome(e).title : t('Not finished', 'Niet afgerond')]))] : p(t('No test ran in this project.', 'In dit project heeft geen test gelopen.'))),
        part('chapter', 'money', t('Time and money', 'Tijd en geld'),
          facts([
            [t('Time', 'Tijd'), t(`${s.date(start)} to ${s.date(at)}: ${s.count(days, 'day|days', '')}`, `${s.date(start)} tot ${s.date(at)}: ${s.count(days, '', 'dag|dagen')}`)],
            [t('Budget', 'Budget'), limit == null ? t('No limit was agreed', 'Er was geen grens afgesproken') : limit === 0 ? t('Nothing: no money was to be spent', 'Niets: er zou geen geld uitgegeven worden') : t(`At most ${s.money(limit)} a day, so at most ${s.money(limit * days)} in all`, `Hoogstens ${s.money(limit)} per dag, dus hoogstens ${s.money(limit * days)} in totaal`)],
            [t('Money out', 'Geld eruit'), money.measured ? s.money(Math.abs(money.out)) : t('Not measured', 'Niet gemeten')], [t('Money in', 'Geld erin'), money.measured ? s.money(money.in) : t('Not measured', 'Niet gemeten')], [t('Profit', 'Winst'), money.measured ? s.money(money.profit) : t('Unknown', 'Onbekend')],
            [t('To try things out', 'Om dingen uit te proberen'), tries && tries.total != null && this.triedText(tries)],
          ])),
        part('chapter', 'lessons', t('What was learned', 'Wat er geleerd is'),
          ul([
            ...ended.map(e => `${quoted(e.title)}: ${this.outcome(e).answer.replace(/^\p{L}+: /u, '')}.`),
            team.resolved ? say(s.some(team.resolved, 'One of the team’s forecasts has been checked|# of the team’s forecasts have been checked', 'Eén voorspelling van het team is nagekeken|# voorspellingen van het team zijn nagekeken'), team.skill == null ? '' : team.skill > 0 ? t('They were better than a guess of fifty percent each time', 'Ze waren beter dan elke keer vijftig procent zeggen') : t('They were no better than a guess of fifty percent each time', 'Ze waren niet beter dan elke keer vijftig procent zeggen')) : '',
            ...h.tries.list({ open: false }).map(x => this.triedLesson(x)),
            ...known.filter(x => !sameBelief(x, sees)).map(x => this.turnedOut(x)),
            ended.length || tries || known.some(x => x.so) ? '' : t('No test was finished, so nothing has been shown with real people.', 'Er is geen test afgerond, dus er is niets aangetoond bij echte mensen.'),
            ...this.takenAt(at).map(({ apart: a }) => say(t(`${cap(subjectWords(a.of, s.lang))} was taken apart, to learn from`, `${cap(subjectWords(a.of, s.lang))} is ontleed, om van te leren`), a.core ? t(`It comes down to this: ${quoted(a.core)}`, `Het komt hierop neer: ${quoted(a.core)}`) : '',
              a.use.some(x => x.what === 'keep') ? t(`This business could use ${s.and(a.use.filter(x => x.what === 'keep').map(x => quoted(x.text)))}`, `Dit bedrijf kon ${s.and(a.use.filter(x => x.what === 'keep').map(x => quoted(x.text)))} gebruiken`) : '')),
          ]), this.askedPeople(),
          looks ? [p(t('The team wrote this when it last looked back:', 'Het team schreef dit toen het voor het laatst terugkeek:')), record('made', { id: looks.id })] : null),
        part('chapter', 'left', left.length ? t('What is left to do', 'Wat er nog te doen is') : t('Nothing is left open', 'Er staat niets meer open'), left.length ? ul(left) : p(t('Every task is done, and everything that could be checked holds.', 'Elke taak is gedaan, en alles wat te controleren was klopt.'))),
        part('conclusion', 'end', t('Conclusion and discharge', 'Conclusie en decharge'),
          p(say(profit, tally)),
          actions([
            kept.length ? [this.owner, t('Decides who looks after what is in use now', 'Beslist wie zorgt voor wat nu in gebruik is'), t('This week', 'Deze week')] : null,
            tests.length ? [this.owner, won.length === 1 ? t(`Checks that everyone sees ${quoted(won[0].variants.find(v => v.id === won[0].result.winner).name)} now`, `Controleert dat iedereen nu ${quoted(won[0].variants.find(v => v.id === won[0].result.winner).name)} ziet`)
              : won.length ? t('Checks that everyone sees the versions that won', 'Controleert dat iedereen de versies ziet die wonnen') : t('Checks that nobody sees a test version any more', 'Controleert dat niemand nog een testversie ziet'), t('Today', 'Vandaag')] : null,
            limit ? [this.owner, t('Stops the advertising that still runs', 'Stopt de advertenties die nog lopen'), t('Today', 'Vandaag')] : null,
            outside.length ? [this.owner, t(`Ends the access of ${s.and(outside.map(x => x.name || x.id))}`, `Sluit de toegang van ${s.and(outside.map(x => x.name || x.id))}`), t('Today', 'Vandaag')] : null,
            [this.owner, t('Keeps the documents of the project together', 'Bewaart de documenten van het project bij elkaar'), t('When the project is closed', 'Bij het afsluiten')],
          ]),
          p(t('By signing, the owner accepts this result and discharges the team.', 'Door te tekenen aanvaardt de opdrachtgever dit resultaat en verleent het team decharge.')),
          sign([t('Name', 'Naam'), t('Date', 'Datum'), t('Signature', 'Handtekening')])),
        part('appendix', 'archive', t('The documents of the project', 'De documenten van het project'), record('archive', { until: at })),
      ],
    });
  }
}

const sentenceOf = x => (/[.!?]$/.test(x) ? x : `${x}.`);
