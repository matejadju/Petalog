# Poročilo o skladnosti PR-ja #6

## Podlaga in obseg

Codex je lokalno uporabil veščino `spec-compliance` na
[PR-ju #6 v matejadju/Petalog](https://github.com/matejadju/Petalog/pull/6).
Lokalni Git potrjuje združitveni commit v dosegljivi zgodovini `origin/main`.
Javni prikaz PR-ja je vrnil starejši posnetek, v katerem je PR še odprt.

| Revizija | SHA |
| --- | --- |
| Osnova na `main`, prvi starš | `1635f276e3f59dce8e442c30886481074bdb02c8` |
| Glava PR-ja, drugi starš | `2d7725f3405fa27e19f8f738eab552be4708953c` |
| Združitev in pregledano stanje | `e695f5297c69f8f96baae7c212a06ddd92a734d4` |

Diff od prvega starša do združitve obsega 53 datotek. Drevo združitve se
ujema z drevesom glave PR-ja. Izvorno kodo, konfiguracijo in dokumentacijo
sem bral iz Git objektov. Kode, testov in workflowov pregledanega PR-ja
nisem zagnal.

Podlaga je `docs/specs/004-nadaljevanje-ci-cd/spec.md` na združitvenem
commitu, skupaj s takratnim načrtom in seznamom nalog. Za E2E sem uporabil
tudi specifikacijo 001 ter US-01 in US-03 do US-08 iz
`docs/05-uporabniske-zgodbe.md`. Arhitekturo sem primerjal z
`docs/04-arhitektura-in-tehnoloski-sklad.md` ter sprejetimi ADR-ji
0001, 0003, 0005, 0006, 0007, 0009 in 0014. Specifikaciji 002 in 003
sem preveril glede posegov v težo in MCP. Diff ne spreminja teh
implementacij. Predloga ADR in odločitve o drugih domenah so zunaj
presojanih sprememb.

## Potrjeni neskladnosti

### 1. Semgrep blokira tudi nespremenjene ugotovitve

- **Mesto:** `.github/workflows/megalinter.yml:35–59`, koraka
  `Check repository for duplication and Semgrep findings` in
  `Require complete Semgrep results`.
- **Zahteva:** 004/K3 zahteva, da nepovezana stara ugotovitev sama ne
  blokira PR-ja.
- **Dokaz:** Semgrep pregleda celoten projekt, naknadna kontrola pa
  zahteva prazen seznam `results`. Nobeden od teh korakov ne primerja
  Semgrepa z osnovo. Že ena nespremenjena ugotovitev zato zadošča za
  neuspeh. Osnovni commit te kontrole še nima. Načrt v razdelku 3
  obstoječe blokiranje izrecno opisuje. Trivy uporablja ločeno primerjavo
  in ta ugotovitev zanj ne velja.
- **Predlog popravka:** primerjaj strukturirane Semgrep izvide osnove in
  PR-ja ob enakih pravilih. Obe poročili ohrani vidni. Še vedno blokiraj
  nove ugotovitve in napake ali nepopolnost analize.

### 2. Manjka zahtevani zbirni status PR-ja

- **Mesto:** `.github/workflows/ci-cd.yml:238–247` (`deploy`),
  `.github/workflows/megalinter.yml:8–9` in
  `.github/workflows/agent-security.yml` (`jobs.agent-security`).
- **Zahteva:** 004/K9 in načrt 004 na vrsticah 10–11 določata zbirni
  `pr-quality`, ki preveri tudi pričakovani preskok Agent Security.
- **Dokaz:** workflowi objavijo ločene izide. V drevesu združitve ni
  opravila `pr-quality` ali enakovredne zbirne kontrole, ki odloči
  glede na E2E, MegaLinter in izid filtra Agent Security.
  `deploy.needs` velja za namestitev in `deploy.if` zahteva potisk
  v `main`. Ta odvisnost zato ne zagotavlja zbirnega statusa pred
  združitvijo. Na osnovi zbirni status prav tako ni obstajal.
- **Predlog popravka:** uvedi zbirni status z izrecnim izidom filtra.
  Preskok Agent Security naj šteje le, ko je potrjeno, da sprememba
  ni relevantna. Po odobritvi skrbnika na poskusnem PR-ju preveri
  zahtevani status in obnašanje pri neuspehu, preklicu ter manjkajočem
  izidu. Dejanska nastavitev zaščite veje v tem pregledu ni potrjena.

## Statično potrjeno in nepreverjeno

| Zahteva | Ocena in dokaz |
| --- | --- |
| K1 | Delno potrjeno. `frontend/e2e/setup.mjs:49–72` določi novo bazo, `tmpfs`, loopback in čiščenje. `frontend/e2e/server.mjs:103–110` pred migracijo preveri identiteto baze. Samostojnih zagonov in čiščenja med dejansko izvedbo nisem ponovil. |
| K2 | Statično skladno. `ci-cd.yml` sproži E2E na PR v `main`, preveri poročilo in objavi video ob neuspehu testnega koraka. `frontend/e2e/ci-reporter.ts` preveri identitete in izide E1–E5. |
| K3 | Delno. JSCPD je konfiguriran glede na osnovo, Trivy uporablja isti skener in zbirko za oba SHA-ja ter primerja JSON. Semgrep odstopa, kot je opisano zgoraj. |
| K4 | Statično pokrito. `frontend/scripts/agent-checks.mjs` izpiše pravilo, pot in vrstico ter vrne neuspeh ob ugotovitvi. Kontrolnih primerov nisem izvajal. |
| K5 | Delno potrjeno. `agent-security.yml:4–22` omeji sprožitev po poteh, pregled pa teče brez omrežja. Ali GitHub pri običajni spremembi UI uporabniku prikaže zahtevani razlog za neizvedbo, ostaja nepreverjeno. |
| K6 | Lokalni pregled s tem poročilom dokazuje uporabo veščine. Generirani Agentic Workflow je prisoten na združitvi, vendar ni izdelal uspešnega poročila. |
| K7 | Zunaj obsega. Diff PR-ja ne dokazuje pregleda druge aplikacije ali objav v njenem repozitoriju. |
| K8 | Delno. `pr-report-comment.yml` uporablja skupni zaupanja vredni workflow, posamezni objavljalniki pa imajo ločene oznake. Besedilo K8 o enem povzetku in izvedba ločenih komentarjev zahtevata razjasnitev. |
| K9 | Zbirni status manjka. Pogoj za namestitev samo ob potisku v `main` je prisoten. Pravila zaščite veje in odziv GitHuba ostajajo nepreverjeni. |

**Ročno preverjena sled za E5.** Zgodba US-04 določa izračun roka glede na
interval cepiva. Test `frontend/e2e/e5-vaccination.spec.ts:15–41` izbere
cepivo z intervalom 12 mesecev, vnese 15. 3. 2025 in preveri rok
15. 3. 2026 v koledarju tudi po osvežitvi. `ci-reporter.ts` ta test
vključi med obvezne primere. To potrjuje zasnovo testa, uspeh izvajanja
pa v tem pregledu ni bil ponovno izmerjen.

Pri E1–E4 so prisotne statične kontrole za ohranitev seje, karton živali,
iskanje z alergijo in zaklep zdravstvenega zapisa. E3 uporablja iskani
niz, ki ga zahteva 004. Njegova preverjanja vidnosti in števila kartic
sama ne dokazujejo vrstnega reda ali odsotnosti dodatnega HTTP klica
iz specifikacije 001.

## Predhodne težave, omejitve in Issue-i

- Zaklepa osnove in združitve že vsebujeta `deepmerge-ts@7.1.5` in
  `effect@3.21.0` prek Prisma. To je obstoječi tehnični dolg in ni novo
  odstopanje tega PR-ja.
- Agentic Workflow je implementiran in preveden v
  `.github/workflows/spec-compliance.lock.yml`. Po uporabnikovih
  podatkih je zagon odpovedal zaradi usmerjanja modela, HTTP 502 in
  nedostopnosti modela prek Copilot tokena. To so navedene omejitve
  izvajanja. Lokalni pregled jih ne odpravlja ali neodvisno diagnosticira.
- Codex med analizo ni mogel pridobiti seznama odprtih in zaprtih
  Issue-ov, zato takrat ni mogel potrditi nepodvajanja.

## Ročno objavljena Issue-a

Codex je izvedel analizo, uporabnik pa je po pregledu rezultatov
ročno objavil oba Issue-a na GitHubu.

| Ugotovitev | Issue |
| --- | --- |
| K3 – Semgrep blokira nespremenjene varnostne ugotovitve | [#12](https://github.com/matejadju/Petalog/issues/12) |
| K9 – Manjka zbirni status preverjanj pull requesta | [#13](https://github.com/matejadju/Petalog/issues/13) |
