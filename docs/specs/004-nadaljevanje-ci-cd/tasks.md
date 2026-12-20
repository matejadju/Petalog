# 004 – Naloge po fazah

[Specifikacija](spec.md) · [Tehnični načrt](plan.md)

Polje označimo šele po preverjanju rezultata. Dokaze zbiramo ob ustreznem kriteriju K1–K9.

## Faza 0 – Izhodišče in dovoljenja

- [ ] Primerjaj trenutno različico `ci-cd.yml`, skripte obeh paketov, migracije in obstoječe teste z načrtom. Zabeleži odstopanja in ohrani že delujoča preverjanja.
- [ ] Preveri veljavne ADR-je, poti strani, dostopne oznake in obvezna polja za E1–E5.
- [ ] Potrdi obseg prihodnjih sprememb workflowov, pravic, objav v drugem repozitoriju in pravil veje z odgovorno osebo. Zaščitenih poti ne spreminjaj brez dovoljenja.
- [ ] Določi pripete različice orodij, pragove ugotovitev in rok hrambe. Preveri omejitve organizacije za Actions in forke.

## Faza 1 – Pregled aplikacije druge ekipe (K7, neodvisno od faz 2–8)

- [ ] Pridobi ime in povezavi do aplikacije ter repozitorija. Potrdi, da je idejo prvotno predlagal študent in jo zdaj razvija druga ekipa.
- [ ] V dovoljenem okolju preizkusi glavne tokove in dokumentiraj opažanja. Izloči podvojene predloge glede na obstoječe issues.
- [ ] Izberi dve večji in tri manjše izboljšave ter utemelji velikost in korist vsake.
- [ ] Pripravi pet opisov z dokazi, predlogi in merili sprejema. Pridobi potrditev za objavo.
- [ ] Objavi samo v repozitoriju druge ekipe in preveri pet različnih povezav. V Petalogu ne odpiraj issues.

## Faza 2 – Okolje in scenariji Playwright (K1)

- [x] Vpiši `@playwright/test` 1.61.1 v razvojne odvisnosti in zaklepno datoteko. Preveri načrt namestitve z `npm ci --dry-run`.
- [x] Potrdi namestitev `@playwright/test` 1.61.1 z `npm ls @playwright/test` in preveri ujemanje vrednosti `integrity` v projektni in lokalni zaklepni datoteki npm.
- [x] Pripravi konfiguracijo, skripte in mapo E2E ter loči Vitest v `src/`. Preveri lint, build in obstoječe teste obeh delov.
- [x] Preveri nalaganje konfiguracije brez testov z začasnim predpomnjenim CLI Playwright 1.66.0-alpha-2026-11-18.
- [x] Ponovi izpis seznama s projektno različico Playwrighta. `npm run test:e2e:list` najde vseh pet testov E1–E5.
- [x] Potrdi zagon Chromiuma s projektno različico Playwrighta. Uporabnik je uspešno izvedel E1 v PowerShellu.
- [x] V CI uporabi isti `globalSetup` kot lokalno za začasen PostgreSQL, preverjanje cilja, obstoječe migracije in sintetične podatke. Workflow pred zagonom prenese `postgres:16`.
- [x] S simuliranim napačnim imenom baze dokaži prekinitev pred prvim pisanjem. Ne uporabi resnične zunanje povezave.
- [x] Preveri lokalni zagon Expressa in Vite, pripravljenost API in baze ter ustavitev po uspehu. Uporabnik je v PowerShellu potrdil uspešen `test:e2e:check`.
- [ ] Preveri čiščenje po prekinitvi.
- [x] E1 – implementiraj registracijo, odjavo, prijavo in preverjanje seje po osvežitvi v `frontend/e2e/e1-owner-session.spec.ts`. Preveri TypeScript in lint.
- [x] E1 – potrdi osebni pozdrav in poziv za prvo žival po osvežitvi. Uporabnik je v PowerShellu potrdil rezultat `1 passed (48.0s)`.
- [x] E2 – implementiraj dodajanje psičke z enoličnim imenom, preverjanje kartice po osvežitvi in odpiranje kartona v `frontend/e2e/e2-add-animal.spec.ts`. Preveri TypeScript, lint in odkrivanje testa.
- [x] E2 – preveri ime, vrsto, pasmo, spol in isti ID ob ponovnem odprtju kartona. Uporabnik je v PowerShellu potrdil rezultat `1 passed (11.7s)`.
- [x] E3 – implementiraj iskanje živali, stanje brez zadetkov, čiščenje polja in pregled Lunine alergije v `frontend/e2e/e3-search-allergies.spec.ts`. Preveri TypeScript, lint in odkrivanje testa.
- [x] E3 – preveri zadetke, alergijo »Cvetni prah«, omejitve lastnika in prikaz vseh treh živali po vrnitvi. Uporabnik je v PowerShellu potrdil rezultat `1 passed (10.2s)`.
- [x] E4 – implementiraj iskanje Reksa, ustvarjanje, urejanje in zaključek zapisa ter ponovno odpiranje s časovnice v `frontend/e2e/e4-medical-record.spec.ts`. Preveri TypeScript, lint, Prettier in odkrivanje testa.
- [x] E4 – preveri shranjeno spremembo diagnoze po osvežitvi in zaklep istega zapisa ob ponovnem odprtju s časovnice. Uporabnik je v PowerShellu potrdil rezultat `1 passed (14.5s)`.
- [x] E5 – implementiraj dodajanje cepljenja za Piko in preverjanje roka v koledarju ter na časovnici v `frontend/e2e/e5-vaccination.spec.ts`. Preveri TypeScript, lint, Prettier in odkrivanje testa.
- [x] E5 – v skupnem zagonu preveri cepljenje z dne 15. 3. 2025 in naslednji rok 15. 3. 2026 po osvežitvi.
- [x] Zaženi celoten nabor E1–E5 z enim delavcem. Uporabnik je v PowerShellu potrdil `5 passed (18.5s)`.
- [ ] Potrdi še samostojni E5 in drugi skupni zagon na sveži bazi. Shrani dokazili za K1.

## Faza 3 – E2E na PR (K2)

- [x] Dodaj `e2e` za PR in potiske v `main` z Node.js 22, PostgreSQL 16 in Chromiumom iz zaklenjene različice Playwrighta. Preveri sintakso YAML in odvisnost `deploy` od uspešnega `e2e`.
- [x] Lokalno preveri poročevalnik s kontrolnimi primeri. Pet uspehov vrne 0. Preskok, manjkajoč test, napaka, podvojen ali napačen ID in pričakovan neuspeh vrnejo 1. Napaka Dockerja pred testi ustvari poročilo `before-tests`.
- [x] Pripravi objavo povzetka JSON tudi ob napaki in videov WebM ob neuspehu. Preveri pogoje obeh korakov, ločena imena po zagonu in poskusu ter sedemdnevno hrambo v YAML.
- [x] Preveri zagon ob PR v `main`. Uporabnik je na PR #6 potrdil uspeh opravil `lint`, `build`, `test` in `e2e`.
- [ ] Na GitHub Actions preveri še potisk v `main`. Potrdi, da neuspeh E2E prepreči namestitev in PR nikoli ne sproži namestitve.
- [ ] Na GitHub Actions prenesi povzetek JSON po uspehu in po napaki ter preveri vsebino obeh poročil. Ob ponovitvi preveri ločeni imeni artefaktov.
- [x] Na začasnem PR #8 je uporabnik potrdil neuspeh E2E, shranjevanje videa in komentar bota.
- [ ] Preveri še predvajanje videa in pet uspehov brez videa po popravku.
- [ ] Na GitHub Actions preveri še nedosegljivo storitev, manjkajoč test in preskok. Vsak primer mora povzročiti neuspeh opravila.

## Faza 4 – MegaLinter in agentne napake (K3–K4)

- [ ] Preveri skupnega prednika in seznam sprememb na PR z več commiti, preimenovanjem in izbrisom.
- [x] Dodaj ločen PR workflow in konfiguracijo v10.2.0. Statično preveri sintakso YAML in JSON, devet identifikatorjev ter ujemanje obeh seznamov z `ENABLE_LINTERS`.
- [x] Nastavi prag JSCPD za prvo novo kopijo s 50 žetoni in 5 vrsticami ter celovit pregled s Semgrep in Trivy. Dokumentiraj tveganje zaklenjenih različic Vite v načrtu.
- [x] Po prvem zagonu na PR #6 popravi oblikovanje konfiguracije ESLint, zapis iskalnega niza E3 za MD038 in prazne vrstice YAML. Preveri enakost razčlenjenega workflowa pred spremembo in po njej.
- [x] Predelaj štiri nove klone iz poročila JSCPD. Nastavitev Node.js deli med opravili z uporabo sidra YAML, prijavo med E2–E5 s funkcijo `loginAs` ter odpiranje kartona med E4 in E5 s funkcijo `openPatient`.
- [ ] Ponovi MegaLinter na PR #6. Potrdi odpravo napak oblikovanja in vseh štirih novih klonov med prvotnimi 15. Ponovno izvedi E1–E5 po spremembi pomočnikov. Lokalno je potrjeno le odkrivanje vseh petih testov.
- [ ] Na PR #6 preveri obseg sprememb, izključitve, vse tri zaklepe npm, poročila in artefakt ob neuspehu. Potrdi dostop do registra pravil in baze Trivy.
- [ ] Ločeno odpravi ranljive odvisnosti, ponovi `npm audit` in primerjaj varnostna poročila osnove in glave za K3. Trenutno lahko tudi stara ugotovitev blokira preverjanje.
- [ ] Preizkusi oblikovanje TSX, kopijo iz nespremenjene datoteke in kontrolno ugotovitev Trivy. Primerjaj rezultate z osnovo brez sprememb projektnih odvisnosti za namen demonstracije.
- [x] A1 – dodaj pravilo za prazen `catch`. Preveri tudi komentar v praznem bloku in veljavno obravnavo napake.
- [x] A2 – dodaj pravilo za nedokončano funkcijo. Preveri razliko med nadomestkom in domensko napako.
- [x] A3 – pokrij preskoke, izključni izbor in oznake nedokončanih testov v Vitest in Playwright. Preveri tudi aktivne teste.
- [ ] Za vsako pravilo shrani pozitiven in negativen rezultat z oznako in lokacijo. Dokaži, da dokumentacija in stara nepovezana ugotovitev ne blokirata PR.
- [ ] Preveri neuspeh ob manjkajočem poročilu, napaki analizatorja in novi ugotovitvi nad pragom.

## Faza 5 – Varnost agenta (K5)

- [x] Izberi Cisco Skill Scanner 2.3.3 za statično analizo veščin in dokumentiraj omejitve ter uporabo brez LLM.
- [x] Dodaj filter poti, lokalno validacijo, izoliran zagon in strukturiran artefakt z blokado ob napaki.
- [x] Dodaj objavo Agent Security Scan v skupni workflow komentarjev in regresijske teste za filter, validacijo, neveljaven izvid in ponovitev.
- [ ] Na GitHubu preveri čist pregled z dejanskim Cisco skenerjem, blokado ob kontrolni kršitvi ali odpovedi, sprožitev ob premiku ter preskok pri spremembi UI. Preveri objavo in posodobitev komentarja po uvedbi na privzeti veji.

## Faza 6 – Skill za skladnost (K6)

- [x] Dodaj definicijo `spec-compliance.md` z analizo po združitvi,
  bralnimi orodji in omejeno objavo potrjenih odstopanj.
- [x] Vključi prevedeno definicijo. `spec-compliance.lock.yml` je v
  združitvi PR-ja #6. Zagon Copilota po uporabnikovih podatkih ni uspel.
- [ ] Po uvedbi na `main` preveri dejanski združeni PR brez odstopanj,
  kontrolno dokazljivo odstopanje, ponovno izvedbo brez podvajanja in
  zaprt PR brez združitve. Primerjaj objavljeni dokaz z združitvenim SHA-jem.
- [x] Dodaj lokalno veščino `spec-compliance` z izbiro revizij,
  relevantnih zahtev in sprejetih ADR-jev ter obravnavo manjkajočih dokazov.
- [x] Uporabi veščino na združenem PR-ju #6. V
  [poročilu](spec-compliance-report.md) shrani oba starša, združitev,
  dokazili za odstopanji in ročno preverjeno sled E5.
- [x] Codex je izvedel lokalno analizo, uporabnik pa je po pregledu
  rezultatov ročno objavil Issue-a za K3
  [#12](https://github.com/matejadju/Petalog/issues/12) in K9
  [#13](https://github.com/matejadju/Petalog/issues/13).

## Faza 7 – Povzetek in preprečevanje združitve (K8–K9)

- [ ] Uvedi zbirni status in preveri vse kombinacije uspeha, napake, preklica ter dovoljenega in nepričakovanega preskoka.
- [x] Pripravi ločeno objavo E2E ob zaključku `Petalog CI/CD` z `workflow_run`. Preveri sintakso, omejene pravice, povezavo s PR in obliko poročila `summary.json`.
- [x] Lokalno z nadomestnim GitHub API preveri izdelavo in posodobitev komentarja bota, uspeh in neuspeh, zastarel SHA, pozni zagon, PR iz forka in zavrnitev neveljavnih podatkov. Preveri prikaz vseh petih vrstic, trajanj in napake priprave.
- [ ] Po uvedbi objavljalnika na privzeti veji na odprtem PR #6 ponovi `Petalog CI/CD` z možnostjo `Re-run all jobs`. Preveri objavo enega komentarja, povezave na izvedbo in artefakte ter posodobitev istega komentarja ob ponovitvi. Če je PR #6 že zaprt, uporabi nov preizkusni PR v `main`.
- [ ] Na GitHubu preveri še neuspešen test, napako priprave, nov SHA in zapozneli zaključek starega zagona. Preveri rdeč status E2E in en sam aktualen komentar.
- [x] Dodaj ločen objavljalnik MegaLinter ob zaključku workflowa. Povzetek prikaže devet preverjanj, tri agentna pravila in števce Trivy. Skupni status izhaja iz GitHubovega zaključka izvornega workflowa.
- [x] Z nadomestnim GitHub API preveri uspeh, neuspeh, delni in celotni ponovni zagon, manjkajoč ali neveljaven artefakt ter varno oblikovanje povzetka.
- [ ] V ločenem PR-ju v `main` uvedi workflow `megalinter-comment.yml`, objavljalnik, deljeni modul in pripadajoče teste. Nato na še odprtem PR #6 ponovno zaženi opravilo MegaLinter na trenutnem SHA-ju. Preveri vseh dvanajst vrstic, števce, povezave in posodobitev istega komentarja ob ponovitvi. Na dovoljenem poskusnem PR potrdi, da objava po neuspehu ne spremeni izvornega statusa.
- [ ] Na dovoljenem poskusnem PR iz forka preveri ločitev pravic. Preizkusi zavrnitev neveljavnega poročila in vidnost napake pri objavi.
- [ ] Po potrditvi skrbnika nastavi zahtevane statuse za `main`. Na poskusnem PR dokumentiraj blokado in njeno odpravo po popravku brez dejanske združitve.
- [ ] Potrdi, da PR ne izvaja `deploy` in da pogoji obstoječega produkcijskega poteka ostanejo nespremenjeni.

## Faza 8 – Zaključni pregled

- [ ] V backendu izvedi `npx prisma generate`. V obeh delih izvedi `npm run lint`, `npm run build` in `npm run test:coverage`. Na Windows po potrebi uporabi ovoja `.cmd`.
- [ ] Ponovi E1–E5 in preizkuse pravil na končnem SHA. Odstrani namerne kršitve iz poskusnih sprememb.
- [ ] Preglej `git diff`, obseg dovoljenj, komentarje in artefakte. Preveri odsotnost občutljivih podatkov.
- [ ] Poveži K1–K9 z dokazili, zabeleži neuspešna ali neizvedena preverjanja ter pripravi PR za pregled brez samodejne združitve.
