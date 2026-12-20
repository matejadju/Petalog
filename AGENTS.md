
# Navodila za kodirnega agenta – Petalog

## Namen projekta

Petalog je spletna aplikacija za upravljanje podatkov o živalih in njihovih zdravstvenih kartonih. Projekt vsebuje ločena frontend in backend dela.

## Tehnološki sklad

- Frontend: React, TypeScript, Vite.
- Backend: Node.js 22, Express, TypeScript.
- Podatkovna baza: PostgreSQL.
- ORM: Prisma.
- Testiranje: Vitest.
- CI/CD: GitHub Actions.
- Produkcijsko okolje: Azure App Service in Azure Database for PostgreSQL.

## Struktura repozitorija

- `frontend/`: uporabniški vmesnik, komponente, strani in frontend testi.
- `backend/src/`: REST API, poslovna logika in dostop do podatkov.
- `backend/prisma/`: podatkovni model in migracije.
- `docs/`: projektna dokumentacija, uporabniške zgodbe in analize.
- `docs/adr/`: arhitekturne odločitve, če obstajajo.
- `docs/specs/`: specifikacije, načrti in naloge novih funkcionalnosti.
- `.github/workflows/`: obstoječi CI/CD cevovod.
- `.agents/skills/`: ponovljivi postopki za delo agenta.

## Namestitev odvisnosti

Ukaze izvajaj iz korena repozitorija.

Frontend:

```bash
cd frontend
npm ci
```

Backend:

```bash
cd backend
npm ci
npx prisma generate
```

## Lokalni zagon

Frontend:

```bash
cd frontend
npm run dev
```

Backend:

```bash
cd backend
npm run dev
```

## Posebnosti okolja Windows*

Pri izvajanju ukazov v PowerShellu uporabi `npm.cmd` namesto `npm` in `npx.cmd` namesto `npx`, če izvajanje skript blokira Execution Policy.

Ne spreminjaj sistemske politike izvajanja skript brez izrecnega dovoljenja uporabnika.

Pred zagonom preveri potrebne okoljske spremenljivke in razpoložljivost podatkovne baze. Ne ustvarjaj ali spreminjaj produkcijskih skrivnosti.

## Preverjanje kode

Frontend:

```bash
cd frontend
npm run lint
npm run build
npm run test:coverage
```

Backend:

```bash
cd backend
npx prisma generate
npm run lint
npm run build
npm run test:coverage
```

Pred oddajo sprememb mora agent izvesti lint, gradnjo in teste obeh delov. Če preverjanje ne uspe, odpravi napako ali jasno poročaj o razlogu. Nikoli ne trdi, da je preverjanje uspešno, če ga nisi izvedel.

## Dokumentacija in specifikacije

- Pred spremembami preberi ustrezne dele dokumentacije v `docs/`.
- Pri novih funkcionalnostih preveri obstoječe uporabniške zgodbe.
- Če obstaja ustrezen ADR, upoštevaj sprejeto arhitekturno odločitev.
- Novo funkcionalnost razvijaj po zaporedju `spec.md` → `plan.md` → `tasks.md` → implementacija → testi.
- Pred implementacijo preveri, ali podobna funkcionalnost že obstaja.

## Konvencije

- Uporabljaj TypeScript in obstoječe konvencije projekta.
- Za spremenljivke in funkcije uporabljaj `camelCase`.
- Za React komponente in tipe uporabljaj `PascalCase`.
- Ohrani obstoječo strukturo map, vzorce API in način obravnave napak.
- Ne dodajaj nepotrebnih odvisnosti.
- Ob spremembi funkcionalnosti dodaj ali posodobi ustrezne teste.
- Ne spreminjaj nepovezanih delov aplikacije.

## Varnost in omejitve

Brez izrecne potrditve uporabnika ne spreminjaj:

- `.github/workflows/` in pravil zaščite vej;
- `backend/prisma/migrations/` in produkcijske sheme baze;
- `.env` datotek ter konfiguracij produkcijskega okolja;
- nastavitev Azure, skrivnosti in dostopnih pravic;
- konfiguracij avtentikacije in avtorizacije.

Nikoli ne:

- odpiraj, izpisuj ali posreduj vsebine skrivnosti, zasebnih ključev ali produkcijskih povezovalnih nizov;
- zapisuj tokenov in gesel v repozitorij ali dnevnike;
- izvajaj `git push --force`, `git reset --hard` ali destruktivnih ukazov brez potrditve;
- izvajaj migracij ali seedanja produkcijske baze;
- spreminjaj podatkov produkcijske aplikacije brez dovoljenja.

Uporabljaj najmanjše potrebne pravice. Pred zunanjimi ali destruktivnimi dejanji zahtevaj potrditev uporabnika.

### Codex CLI 0.172.0 na Windows 11 (točka 2.3)

Projektni `.codex/config.toml` velja v novi seji Codex CLI, ko v korenu repozitorija zaženeš `codex.cmd` in označiš projekt kot zaupanja vreden. Pred začetkom dela uporabi `/status` in preveri aktivna dovoljenja. Dodatne korenine delovnega prostora razširijo območje pisanja. Za Petalog jih ne dodajaj.

**Tehnične omejitve v aktivnem profilu `petalog`**

- Peskovnik omogoča pisanje v korenine delovnega prostora in projektne `.git`, `.agents` ter `.codex` obravnava kot samo za branje. Omrežje za ukaze v peskovniku je izključeno. Za eskalacije, ki zahtevajo odobritev, se Codex obrne na uporabnika (`on-request`, `user`).
- Codex prednostno uporabi MXC, če ga sistem podpira. Rezervni način `elevated` zahteva skrbniško potrditev začetne nastavitve, sami ukazi pa tečejo z omejenimi pravicami. Način `unelevated` ne podpira zavrnitev branja.
- Profil zavrne branje določenih poti s poverilnicami in vzorcev za `.env`, ključe ter druge skrivnosti. Vzorci se na Windows razširijo ob zagonu vsakega procesa do nastavljene globine 6. Dolgo delujoči proces lahko vidi ujemajočo se datoteko, ustvarjeno po njegovem zagonu. Ukazi lupine podedujejo le izbrane sistemske spremenljivke. Zaščita velja v aktivnem peskovniku in ne zagotavlja zaščite skrivnosti pod poljubnimi imeni, pri odobrenem izvajanju zunaj peskovnika ali prek drugih orodij.
- `.codex/rules/git.rules` zavrne neposredna ujemanja z `git push --force` in `git reset --hard` ter zahteva odobritev za druga ujemanja s predpono `git push` ali `git reset`. Pravila preverjajo prepoznane predpone ukazov. Aliasi, ovojnice, drugačne poti do izvršne datoteke in sestavljeni ukazi lahko ostanejo zunaj njihovega dosega.
- Hook `PostToolUse` po uspešnem `apply_patch`, ki se dotakne izvorne datoteke v `frontend/src` ali `backend/src`, požene lokalni ESLint za prizadeti del projekta. Zaženi Codex iz korena repozitorija in preglej ter potrdi hook v `/hooks`. Linter teče prek `codex sandbox` v profilu `petalog`, z omejenim okoljem in brez zapisovanja ali samodejnih popravkov. Zagon ne odpira nove agentne seje, zato ne sproži istega hooka. Spremembe prek lupine in drugih orodij zahtevajo ročni lint.

### Navodila agentu

Prepoved branja in razkrivanja skrivnosti velja tudi za datoteke, ki jih
vzorci ne pokrijejo. Za destruktivna in zunanja dejanja zahtevaj izrecno potrditev, tudi če peskovnik ali pravilo Git ne sproži poziva. Če pravilo
ukaz zavrne, ga ne izvajaj prek drugega ukaza ali orodja. V PowerShellu uporabi `npm.cmd` in `npx.cmd`, kadar Execution Policy blokira njuna ovoja `.ps1`. Pri ročnem preverjanju uporabi `npm.cmd run lint` v prizadetem delu projekta.

## Zaključek naloge

Pred zaključkom:

1. Preglej `git diff`.
2. Izvedi ustrezne lint, build in test ukaze.
3. Poročaj o opravljenih spremembah in rezultatih preverjanj.
4. Navedi morebitne omejitve ali neuspešna preverjanja.
5. Spremembe pripravi za pregled v pull requestu.

## Agentic Workflows

- Spremembe definicij Agentic Workflows zahtevajo ponovno
  prevajanje v strogem načinu.
- Generiranih datotek `.lock.yml` ne spreminjamo ročno.
- Pri analizi ohranimo omejitve dovoljenj, orodij in
  dostopa do omrežja.

Ne združuj pull requesta v `main` brez potrditve uporabnika.
