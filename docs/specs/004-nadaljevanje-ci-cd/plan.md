# 004 – Tehnični načrt

[Specifikacija](spec.md) · [Naloge](tasks.md) · [Pravila projekta](../../../AGENTS.md)

## 1. Vključitev v Petalog

V [ci-cd.yml](../../../.github/workflows/ci-cd.yml) se `e2e` izvaja ob PR v `main` in ob potisku v `main`. Opravilo `deploy` zahteva uspeh `lint`, `build`, `test` in `e2e` v istem zagonu ter ostaja omejeno na potisk v `main`. Druga načrtovana preverjanja omejimo na PR. Celotnega workflowa ne filtriramo po poteh, saj mora obvezni status nastati tudi za dokumentacijski PR.

- Vzporedno z obstoječimi opravili zaženemo `e2e`, `megalinter` in `changes`. Slednje določi, ali je potreben `agent-scan`.
- `pr-quality` z `if: always()` pregleda izide odvisnosti. Zahteva uspeh E2E, MegaLinterja in izračuna sprememb. Za pregled agenta sprejme samo uspeh ali preskok ob izrecnem negativnem rezultatu filtra. Neznan rezultat pomeni neuspeh.
- Po potrditvi skrbnika v pravilih za `main` zahtevamo `lint`, `build`, `test` in `pr-quality`. Najprej preverimo dejanska imena v GitHubu. Zgolj odvisnost `deploy.needs` ne preprečuje združitve. Če je vključena čakalna vrsta združevanja, pred vklopom pravil zagotovimo iste statuse tudi za `merge_group`.

## 2. Izolirano okolje E2E (K1–K2)

Upoštevamo ADR [0001](../../adr/0001-locen-frontend-spa-in-backend-rest-api.md), [0005](../../adr/0005-relacijska-baza-postgresql.md), [0006](../../adr/0006-prisma-orm.md) in [0007](../../adr/0007-jwt-v-httponly-piskotku.md). Test ne spreminja prijave, poslovnih pravil ali produkcijskega paketa.

1. Lokacija je `frontend/e2e/` z ločeno konfiguracijo Playwright Test, izven nabora Vitest. Na svežem izvajalcu z Node.js 22 izvedemo `npm ci` v obeh delih in namestimo Chromium s sistemskimi knjižnicami za zaklenjeno različico Playwrighta. Obstoječi `build` ostane samostojen.
2. Za vsak zagon uporabimo nov vsebnik Docker s sliko `postgres:16`, podatki v `tmpfs` in naključnimi vrati na `127.0.0.1`. Tudi prihodnje opravilo CI mora pred zagonom pripraviti sliko na lokalnem Dockerju. Ime baze vsebuje predpono `petalog_e2e_` in ID zagona. Začasni skrbnik PostgreSQL obstaja samo v novem vsebniku. Počakamo na `pg_isready`.
3. Povezavo sestavimo iz podatkov ustvarjene storitve. Pred pisanjem preverimo gostitelja, vrata, ime baze in identiteto trenutnega zagona. Ob neskladju prekinemo. V čistem delovnem imeniku brez lokalnih datotek okolja podamo samo testne procesne spremenljivke, sveže podpisno gradivo in sintetične podatke. Občutljive vrednosti maskiramo. Brez dostopa do Azure, produkcijskih skrivnosti ali zunanjega SMTP.
4. Iz `backend/` izvedemo `npx prisma generate` in `npx prisma migrate deploy` izključno nad preverjeno prazno bazo z obstoječimi migracijami. Namenska priprava s Prismo ustvari le potrebne vloge, živali in povezave. Splošnega seeda in ponastavitve računov MCP ne zaganjamo.
5. Zaženemo prevedeni Express na prostih vratih in Vite na 15173 s strogim preverjanjem vrat. Obstoječi posrednik `/api` usmerimo na ta Express. S časovno omejitvijo preverimo odziv strani, `/api/health` skozi Vite in poizvedbo v bazi. Ne prevzemamo že zagnanih strežnikov.
6. Vsak test dobi lasten kontekst, enolične podatke in prijavo po običajni poti. Začetno uporabimo enega delavca brez ponovitev. Uporabimo dostopne oznake, čakanje na vidne rezultate in preverjanje po osvežitvi. V E3 je filtriranje lokalno, začetni seznam mora priti iz API.
7. Pri `video: 'retain-on-failure'` po zaprtju kontekstov shranimo samo videe neuspelih testov. Vedno poskusimo objaviti očiščeno poročilo s števci in trajanjem, tudi če testni ukaz odpove. Preverimo identitete E1–E5 in izhodno kodo. Predlagana hramba je sedem dni. Brez piškotkov, datotek stanja prijave, izpisov okolja ali posnetkov resničnih uporabnikov. Ob zaključku tudi ob napaki ustavimo procesa in odstranimo le začasno okolje zagona.

### Izvedba v GitHub Actions

Izvajalec Ubuntu prenese `postgres:16` za obstoječi `globalSetup`, ki uporablja `--pull=never`. Dodatna storitev PostgreSQL ni potrebna. V CI lokalni Playwright CLI iz zaklenjenih odvisnosti namesti Chromium s sistemskimi knjižnicami. [Poročevalnik CI](../../../frontend/e2e/ci-reporter.ts) preveri datoteko, oznako in en uspešen poskus za vsak E1–E5. Namesto lokalnega HTML v CI objavimo omejen povzetek JSON z izidi in trajanjem ter ločeno videe neuspelih testov. Pred začetkom testov video ni na voljo. Če poročilo manjka, workflow ustvari obvestilo o napaki in opravilo ostane neuspešno.

### Lokalni zagon

1. Uporabi Node.js 22, lokalni Docker z Linux vsebniki in vnaprej pripravljeno sliko `postgres:16`. Priprava okolja ne prenaša slik. Uporablja privzeto lokalno vtičnico na Linuxu ali Windows.
2. V `backend/` izvedi `npm ci`, `npx prisma generate` in `npm run build`. Po spremembah backenda ponovi gradnjo, saj se naloži `dist/src/app.js`.
3. V `frontend/` izvedi `npm ci` in `npm run test:e2e:install`. Za pregled konfiguracije brez zagona storitev uporabi `npm run test:e2e:list`.
4. `npm run test:e2e:check -- --guards-only` preveri zavrnitev neveljavnih ciljev brez povezovanja. `npm run test:e2e:check` dodatno pripravi in ustavi celotno okolje brez brskalnika.
5. Po dodajanju prve datoteke `e2e/*.spec.ts` uporabi `npm run test:e2e`. Samo izpis seznama dopušča nič testov. Na Windows uporabi `npm.cmd` in `npx.cmd`.

Za E1 se registrira nov naslov. E2 uporablja `empty@example.test`, E3 `owner@example.test` z Belo, Luno in Lunkom ter alergijo na cvetni prah pri Luni. E4 in E5 uporabljata `vet@example.test` ter ločena pacienta Reks in Pika. Geslo za pripravljene račune je med zagonom v `process.env.PETALOG_E2E_PASSWORD`. Ne izpisuj ga. Poročila so v prezrti mapi `frontend/e2e/artifacts/`.

Ob običajnem koncu ali napaki priprave po pridobitvi ID skripta ustavi le svoj vsebnik. Ob prisilni prekinitvi procesa lahko ostane delujoč začasni vsebnik. Pred ročnim čiščenjem preveri njegov ID in pripadnost zagonu.

## 3. Analiza sprememb (K3–K4)

Ločen workflow `MegaLinter` za PR v `main` bere glavo PR in celotno zgodovino brez shranjenih poverilnic. Pred analizo zahteva skupnega prednika z `origin/main`. Žeton ima samo `contents: read`. Ni objave komentarjev ali popravkov. Za preprečitev združitve mora skrbnik nastaviti obvezen status `megalinter`. Odvisnosti Azure ostanejo enake.

Dva zagona [MegaLinter v10.2.0](https://github.com/oxsecurity/megalinter/releases/tag/v10.2.0) izbereta podmnožici `ENABLE_LINTERS` iz `.mega-linter.yml`. Poročila JSON in besedilna poročila hranimo sedem dni, tudi ob neuspehu. Artefakti lahko vsebujejo odlomke kode in so namenjeni pregledu v Actions.

| Analiza | Obseg in prag neuspeha |
| --- | --- |
| Spremenjene datoteke | `VALIDATE_ALL_CODEBASE=false` za JAVASCRIPT_PRETTIER, TYPESCRIPT_PRETTIER, JSON_JSONLINT, YAML_YAMLLINT, MARKDOWN_MARKDOWNLINT in ACTION_ACTIONLINT. Napaka blokira preverjanje. ESLint ostane v obstoječem opravilu. |
| COPYPASTE_JSCPD | Celoten projekt proti `origin/main`. Že ena nova kopija z vsaj 50 žetoni in 5 vrsticami povzroči neuspeh. Izločimo gradnje, odvisnosti, generirano kodo, poročila, zaklepne datoteke in prozo Markdown. |
| REPOSITORY_SEMGREP | Projektna analiza s pravili p/javascript, p/typescript, p/nodejs in p/owasp-top-ten. Ugotovitev ali napaka analize povzroči neuspeh. |
| Trivy | Ločena koraka workflowa primerjata ranljivosti in preverita napačne nastavitve po celotnem projektu, vključno z vsemi tremi zaklepi in razvojnimi odvisnostmi. Pregled zajema vse resnosti in ranljivosti brez popravka. |

Semgrep še vedno blokira tudi stare ugotovitve. Pri JSCPD preverimo zlasti skupne korake prijave v E4 in E5. Če analiza potrdi kopijo, v ločeni spremembi izločimo skupne korake v pomočnika.

Ločena sanacija odvisnosti po [GHSA-p4f5-76q4-ffq7](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7) naj posodobi frontend Vite 7.3.7 na popravljeno različico vsaj 7.3.8 in backend Vite 8.3.5 na vsaj 8.3.7 z Rolldown vsaj 1.2.17. Preverimo združljivost z Vitest, obnovimo zaklepe ter ponovimo teste, Trivy in `npm audit` v vseh treh projektih. Lokalni register npm je bil nedosegljiv, zato seznam ni popoln.

Tehnični dolg Prisma obsega dve preostali ranljivosti v točnih različicah v
`@prisma/config@6.19.3`:

- `deepmerge-ts@7.1.5` lahko pri združevanju cikličnih objektov izčrpa sklad.
  Popravek je v 8.0.0. Prisma dinamično uvozi `deepmerge` in ga preda
  nalagalniku konfiguracije `c12` kot funkcijo za združevanje.
  [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx)
- `effect@3.21.0` ima ranljivost ReDoS v `Schema.TemplateLiteral`. Popravek
  je v 3.22.1. Prisma uporablja CommonJS izvoza `effect` in
  `effect/Function` za validacijo konfiguracije in obdelavo rezultatov.
  [GHSA-7589-6fvf-x4pw](https://github.com/Effect-TS/effect/security/advisories/GHSA-7589-6fvf-x4pw)

Ciljna prepisovanja različic v `@prisma/config` zahtevajo preizkus izvozov
in nalaganja konfiguracije z Node.js 20 in 22 ter čisto namestitev,
`prisma generate`, `prisma validate` in migracije nad izolirano E2E bazo.
Dokler združljivost ni potrjena, ohranimo Prisma 6.19.3 in obe ugotovitvi v poročilu.

Workflow pregleda točen osnovni SHA iz dogodka PR na `main` in točen SHA
glave. Oba pregleda uporabita Trivy 0.77.0, en prenos zbirke ranljivosti
in ista pravila. Med pregledoma je posodabljanje zbirke onemogočeno.
Ugotovitve ujemamo po poti, paketu, nameščeni različici in ID-ju ranljivosti.
Artefakt MegaLinter v mapi `trivy/` vsebuje oba polna izvida JSON,
`comparison.json`, SHA-ja commitov, različico Trivyja in kontrolne vsote zbirke.

Preverjanje ne uspe ob novi ranljivosti, višji resnosti, neuspešnem ali
nepopolnem pregledu ali napačni nastavitvi v stanju PR. Primerjava ločeno
izpiše obstoječe in odpravljene ranljivosti. Uspešen status potrjuje
odsotnost novih ali poslabšanih ranljivosti po tej primerjavi. Obstoječi
ranljivosti Prisma ostaneta vidni, dokler ju ne odpravimo.

### Pravila A1–A3 z razčlenjevalnikom TypeScript

Iz korena zaženemo `node --test frontend/scripts/agent-checks.test.mjs` in `node frontend/scripts/agent-checks.mjs origin/main`. Drugi ukaz uporabi `git diff -M --name-only -z` od skupnega prednika do HEAD, izpusti izbrisane datoteke in pregleda trenutne poti JS/TS. Brez argumenta pregleda vse sledene izvorne datoteke. Izhod JSON vsebuje oznako, pot in vrstico, brez izvorne kode.

| ID | Zaznava | Kontrolni primer brez kršitve |
| --- | --- | --- |
| A1 | Prazen `catch` z vezavo ali brez nje, tudi samo s komentarjem. | Blok ponovno vrže napako ali jo obravnava. |
| A2 | Telo funkcije vsebuje le `throw new Error("Not implemented")` ali enakovreden dogovorjen nadomestek. | Funkcija vrne izračunan rezultat ali vrže konkretno domensko napako. |
| A3 | `test.skip`, `it.skip`, `describe.skip`, različice `.only`, `test.fixme`, `test.todo`, `xit` in `xdescribe`. | Običajen aktiven test in niz, ki le omenja vzorec. |

Pravila preverimo na ločenih pozitivnih in negativnih vzorcih. Namenske vzorce izločimo iz običajne analize, izvajamo jih v preizkusu pravil. Pravili A2 in A3 ne dokazujeta popolnosti vse možne kode.

## 4. Pregled agenta (K5)

Workflow `agent-security.yml` se sproži za PR v `main`, če diff zadeva
`AGENTS.md`, `.codex`, veščine, manifeste MCP, `mcp-server/**`,
`backend/prisma/mcp-*.ts` ali implementacijo pregleda in objave. Filter
uporablja spremenjene poti GitHuba, zato premaknjena ali izbrisana datoteka
še vedno sproži pregled. Pregleda se konfiguracija na glavi PR-ja.

Cisco Skill Scanner 2.3.3 je pripet z različico in kontrolno vsoto kolesa
Linux x86-64 iz PyPI. Uporablja se samo `StaticAnalyzer`. Orodje se
namesti med gradnjo slike. Med pregledom je omrežje odklopljeno, datoteke
repozitorija so priklopljene samo za branje, kontejner pa nima poverilnic.
MCP strežniki, hooki in vsebina veščin se ob pregledu ne izvajajo.

Lokalni pregled razčleni TOML in sintakso pravil ter preveri dovoljeni
profil, ukaze MCP in hookov, sklice na okolijske spremenljivke, oddaljene
povezave in znane vzorce nevarnih navodil. Sprememba obstoječega hooka
zahteva pregled kode in posodobitev njegove odobrene kontrolne vsote.
Politiko vzame iz osnovnega SHA-ja PR. Ob prvi uvedbi politika v osnovi
še manjka, zato se v istem izoliranem kontejnerju uporabi različica iz PR.
Vsaka lokalna kršitev, visoka ali kritična ugotovitev Cisco ter napaka
pregleda blokira CI. Nižje ugotovitve ostanejo v strukturiranem izvidu.

Izvid vsebuje izvor, pot, pravilo in resnost brez surovih odlomkov.
Skupni objavljalnik s privzete veje na PR zapiše samo števce, status in
povezave. Statični pregled nima vpogleda v dejanske okolijske vrednosti,
delovanje MCP ali dinamično vedenje hookov. Vzorci lahko zgrešijo
prikrita navodila ali označijo legitimna navodila. Uspešen izvid pomeni,
da pregled ni našel blokirajočih vzorcev.

## 5. Komentarji in dovoljenja (K8–K9)

Opravila s kodo PR imajo le branje vsebine, brez trajno shranjenih poverilnic. Predlagamo ločen objavljalnik na privzeti veji ob zaključku `workflow_run`. Preveri izvorni workflow, dogodek, repozitorij, ciljno vejo, številko PR, izvorni SHA in najnovejši poskus prek GitHub API. Če povezave ni mogoče zanesljivo določiti, ne komentira in zabeleži napako.

Objavljalnik potrebuje le branje rezultatov Actions in PR ter pravico za zapis komentarja. Ne prevzema in ne izvaja kode PR. Iz omejenega JSON sprejme le preverjene števce in dovoljena polja. Končne statuse bere iz GitHub API, povezave sestavi sam. Ne vstavi nepreverjenega Markdowna ali dnevnikov. Po oznaki `<!-- petalog-ci-summary -->` in avtorju poišče lastni komentar, ga posodobi ali ustvari. Objave za isti PR zaporedno obdela in tik pred zapisom znova preveri SHA. Tako obravnava tudi PR iz forkov brez pisalnega žetona v testih.

Napaka objave je vidna v opravilu objavljalnika in omogoča ponovitev. Komentar ni vir odločitve o združitvi. Zaščita temelji na statusih iz 1. razdelka.

## 6. Skill in pregled druge aplikacije (K6–K7)

`spec-compliance.md` določa ločeni GitHub Agentic Workflow za pregled po
združitvi v `main`. Dogodek `pull_request_target: closed` uporablja
definicijo iz ciljne veje, pogoj `merged == true` pa prepreči analizo
ob zaprtju brez združitve. Copilot uporablja obstoječi
`COPILOT_GITHUB_TOKEN`. Izvorni PR se ne prevzame v delovni imenik.
Agent nima lupine ali MCP strežnikov iz repozitorija. Bere prek
omejenega nabora GitHubovih orodij za trenutni repozitorij.

Pregled uporabi dejanski diff PR-ja, končno vsebino ob združitvenem SHA-ju
ter povezane specifikacije, sprejete ADR-je, arhitekturo in uporabniške
zgodbe na isti reviziji. Predloga ADR je izključena. Samo potrjena in
nepodvojena odstopanja lahko ustvarijo največ tri Issue-e v slovenščini
prek `safe-outputs.create-issue`. Agent preveri tudi zaprte Issue-e,
varovalka pri objavi pa zavrne podvojen stabilni naslov. Čist ali
nepreverljiv pregled se zabeleži z `noop`.

Datoteko `spec-compliance.lock.yml` ustvari gh-aw v1.5.2 z možnostjo
`--strict`. Za prevod v PowerShellu iz korena repozitorija uporabimo:

```powershell
$repo = (Get-Location).Path
$image = 'ghcr.io/github/gh-aw@sha256:d285e1cfa699596cdd027eea8723a6d37763c6efa1f6cb764ee64d840745a41b'
docker run --rm --mount "type=bind,source=$repo,target=/workspace" --workdir /workspace `
  --env GIT_CONFIG_COUNT=1 --env GIT_CONFIG_KEY_0=safe.directory --env GIT_CONFIG_VALUE_0=/workspace `
  --entrypoint gh $image aw compile spec-compliance --strict
```

Po prevodu pregledamo dogodke, pogoj združitve in dovoljenja v zaklepu
ter izvedemo YAMLLint, MegaLinter, JSCPD, Semgrep in preverjanje obsega
Agent Security Scan. Pred uvedbo avtoriziranega pisanja preverimo v
ločenem poskusnem repozitoriju s staged safe outputs. Po uvedbi na
`main` preverimo zaprtje brez združitve, združitev skladnega PR-ja,
potrjeno odstopanje in ponovitev iste izvedbe. Preverimo ujemanje SHA-ja
in dokaza ter odsotnost podvojenih Issue-ov. Nedostopen ali skrajšan
diff in nedostopna dokumentacija pustita oceno nepreverjeno.

### Izvedeni lokalni pregled

Agentic Workflow je bil preveden in vključen v združitev PR-ja #6.
Po uporabnikovih podatkih analiza na GitHubu zaradi napak usmerjanja
modela, HTTP 502 in nedostopnosti modela prek Copilot tokena ni uspela.
Za dokaz K6 smo zato uporabili lokalno veščino
`.agents/skills/spec-compliance/SKILL.md`.

Lokalni pregled je obravnaval dejanski diff PR-ja #6 do združitve
`e695f52` in dokumente na tej reviziji. Rezultati in ročno preverjena
sled E5 so v [poročilu](spec-compliance-report.md). Dve potrjeni
odstopanji je dokumentiral Codex, uporabnik pa je po pregledu rezultatov
ročno objavil oba Issue-a. K3 je zabeležen v
[#12](https://github.com/matejadju/Petalog/issues/12), K9 pa v
[#13](https://github.com/matejadju/Petalog/issues/13). Lokalni rezultat ne potrjuje
delovanja Copilota ali samodejne objave.

### Pregled ločene aplikacije

Identiteta aplikacije še ni znana. Počakamo na povezavo študenta in preverimo, da gre za njegovo prvotno idejo, ki jo razvija druga ekipa. K7 je neodvisen od izvedbe CI/CD v Petalogu. Ne ustvarjamo novega GitHub Projecta za Petalog.

V dovoljenem okolju pregledamo glavne tokove, dokumentacijo in odprte ter zaprte prijave druge ekipe. Opažanja zabeležimo s koraki in pričakovanim rezultatom brez osebnih podatkov. Večji izboljšavi naj zahtevata širšo spremembo toka ali več komponent, manjše tri pa naj imajo omejen, samostojno preverljiv obseg. Vsebine ne določamo pred pregledom. Pred objavo pridobimo potrditev za konkretni repozitorij in predloge ter upoštevamo predlogo ekipe.

## Odprte odločitve

Pred uvedbo potrdimo pragove analizatorjev in hrambo videov, lokalno podporo izbranega skenerja, pravice za komentarje iz forkov, pravila veje in povezavo do druge aplikacije in njenega repozitorija. Za spremembe workflowov, zaščite vej in zunanje objave je potrebna izrecna potrditev. Ne spreminjamo migracij, avtentikacije, okolijskih datotek ali nastavitev Azure.

## Preverjanje izvedbe CI/CD

Na pull requestu #6 so uspešno zaključila vsa zahtevana
preverjanja: lint, build, test, E2E in MegaLinter.
Uspešno se je zaključil tudi Agent Security Scan.

Agentic Workflow je bil preveden v strogem načinu brez
napak in opozoril. Ob prvi združitvi v vejo main se je
workflow sprožil, vendar aktivacija ni našla definicije
agenta na predhodnem osnovnem commitu.

Dejansko izvajanje agenta in objavljanje ugotovitev
bosta preverjena pri naslednji združitvi pull requesta.
