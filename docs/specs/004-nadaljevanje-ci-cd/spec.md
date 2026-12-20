# 004 – Nadaljevanje CI/CD

## Namen in obseg

Kot pregledovalec PR v `main` želim pred združitvijo videti rezultate preverjanj za trenutno spremembo, ponoviti neuspešen uporabniški tok in ugotoviti, katera zahteva ali arhitekturna odločitev je kršena.

[Obstoječi cevovod](../../../.github/workflows/ci-cd.yml) že izvaja `lint`, `build` in `test` s pokritostjo za oba dela, shranjuje artefakte in ob uspešnem potisku v `main` omogoča namestitev v Azure. Te korake ohranimo. Playwright MCP iz [003](../003-petalog-mcp-server/spec.md) služi interaktivnemu delu. Za ponovljive teste potrebujemo Playwright Test.

Trenutna izvedba zajema pet scenarijev E2E in njihovo vključitev v CI ob PR in potisku v `main`. Preverjanje na GitHub Actions in zunanje objave še sledijo. [Načrt](plan.md) in [naloge](tasks.md) uporabljajo spodnje oznake.

## Pet scenarijev E2E

Vsaka vrstica je samostojen test v Chromiumu. Izhodišče so [uporabniške zgodbe](../../05-uporabniske-zgodbe.md), [iskanje živali](../001-iskanje-zivali-po-imenu/spec.md) in obstoječi obrazci za zdravstvene zapise ter cepljenja.

| ID | Predpogoj in dejanje v uporabniškem vmesniku | Preverljiv rezultat |
| --- | --- | --- |
| E1 · US-01 | Nov lastnik se registrira, po potrebi odjavi in se prijavi z istim računom. | Odpre se lastnikova plošča. Po osvežitvi ostane prijavljen in vidi poziv za prvo žival. |
| E2 · US-03 | Lastnik brez živali doda psičko Belo, osveži ploščo in prek kartice odpre karton. | Vidi eno kartico in karton z istim ID, imenom ter vrsto živali. |
| E3 · US-08, US-06 | Lastnik z Belo, Luno in Lunkom išče `"  UN  "` (po dva presledka na obeh straneh, brez narekovajev), preveri dva zadetka in odpre Lunin karton z vnaprej vneseno alergijo. | Vidi Lunino alergijo in nima možnosti dodajanja zdravstvenega zapisa. Po vrnitvi in čiščenju iskanja vidi vse tri živali. |
| E4 · US-07, US-05 | Veterinar poišče pacienta, odpre »Nov zapis«, vnese anamnezo in diagnozo, shrani osnutek, ga dopolni, shrani in potrdi zaključek. | Ob ponovnem odprtju zapisa s časovnice vidi dopolnjeno diagnozo in zaklenjen zapis brez urejanja osnutka. |
| E5 · US-04 | Veterinar odpre karton psa, izbere Cepljenja, doda cepivo z intervalom 12 mesecev in datumom 15. 3. 2025 ter znova odpre zavihek. | Koledar prikazuje izbrano cepivo, datum 15. 3. 2025 in izračunani naslednji rok 15. 3. 2026. |

## Sprejemni kriteriji

| ID | Pogoj za sprejem in dokaz |
| --- | --- |
| K1 | Vsak od E1–E5 uspe samostojno in vseh pet skupaj v dveh zaporednih zagonih s svežo PostgreSQL. Brskalnik uporablja dejanski React, Express in Prismo brez prestrezanja ali nadomestnih odgovorov API. Po zagonu ni trajnih testnih podatkov. |
| K2 | Odprtje, ponovno odprtje in nov potisk na PR v `main` sprožijo E2E. Poročilo kaže pet izvedenih in pet uspešnih testov. Manjkajoč, preskočen ali neuspešen test prepreči uspeh. Pri namerno napačnem pričakovanju je na voljo predvajljiv video tega testa, pri uspehu ni videa. Napaka pred zagonom brskalnika je posebej označena. |
| K3 | MegaLinter z izrecnim `ENABLE_LINTERS` preveri kakovost kode, podvajanje (`COPYPASTE_JSCPD`), Semgrep in Trivy. Poročilo za vsak analizator navede obseg, rezultat in ugotovitve. Kontrolni PR z novo kršitvijo pade, nepovezana stara ugotovitev sama ne blokira PR. |
| K4 | Za vsako od treh pravil posebej pokažemo neuspeh na kršitvi in uspeh na popravku. Prazen `catch`, nedokončana funkcija in preskočen ali izključno izbran test imajo v poročilu oznako pravila, pot in vrstico. Omenjanje vzorca v dokumentaciji ne sproži kršitve. |
| K5 | Sprememba, preimenovanje ali izbris konfiguracije agenta, skilla ali MCP sproži varnostni pregled. PR samo s spremembo običajne komponente ga ne zažene in navede razlog. Pri ustrezni spremembi napaka orodja ali kontrolna nevarna nastavitev blokira združitev. |
| K6 | Nov skill primerja konkretni diff s kriteriji specifikacije in sprejetimi ADR-ji. Za en obstoječi PR so shranjeni številka, oba SHA, pregledani dokumenti, ocene z dokazi in ročna preverba vsaj ene ocene. Manjkajoč dokaz je označen kot nepreverjen. |
| K7 | Po identifikaciji ločene aplikacije, katere idejo je prvotno predlagal študent in jo razvija druga ekipa, pregledamo njeno trenutno delovanje in obstoječe prijave. V repozitoriju te ekipe odpremo pet različnih GitHub issues za opažene izboljšave, dve večji in tri manjše. Vsaka vsebuje opažanje, korake ali primer, vpliv, predlog, utemeljitev velikosti in preverljiv rezultat. Dokaz so povezava na pregledano aplikacijo oziroma repozitorij in pet URL-jev issues. V Petalogu ne odpremo nobene. |
| K8 | Bot pri uspehu in neuspehu samodejno posodobi en povzetek na PR. Vsebuje SHA, rezultate obstoječih in novih preverjanj, števce, razloge za neizvedbo ter povezave do zagona, poročil in razpoložljivih videov. Ponovitev ne podvoji komentarja in starejši zagon ne prepiše novejšega. |
| K9 | Pravila za `main` zahtevajo obstoječa preverjanja in zbirni status novih preverjanj. Na poskusnem PR neuspeh, odpoved ali manjkajoč obvezen rezultat onemogoči združitev. Po popravku vsa zahtevana preverjanja uspejo. Izvedba PR nikoli ne sproži namestitve. |

Ročni preizkus skilla in pregled druge aplikacije sta dokazili o zaključku naloge. Ne izvajata se ob vsakem PR.
