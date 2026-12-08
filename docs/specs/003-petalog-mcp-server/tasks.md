# Petalog MCP – Naloge za implementacijo

Naloge sledijo [specifikaciji](spec.md) in [tehničnemu načrtu](plan.md). Pri demonstraciji sta pred prvim klicem dejanskega API-ja potrebna potrditev lokalnega okolja in izrecna odobritev testnega zapisa. Orodje med demonstracijo zahteva tudi potrditev konkretnega vnosa.

## Osnova in pogodbe

- [x] **1. Preveri izvajalno okolje.** Pripravi izoliran paket, namesti zaklenjene odvisnosti ter preveri Node, dejanske različice, ESM izvoze in minimalni zagon s `serveStdio`. SK-8.
  - Gradnja in `npm.cmd run test:stdio` sta uspela z Node.js 24.21.0. Uradni odjemalec SDK 2.4.0 je prek stdio inicializiral strežnik `petalog-mcp-server` 0.1.0, se dogovoril za MCP `2025-11-25` in izvedel `ping` brez napak pri razčlenjevanju stdout.
- [x] **2. Validiraj konfiguracijo in argumente.** Dodaj enotske teste za obvezne spremenljivke, dovoljeni URL, pozitivne ID-je, decimalne meje in datum v časovnem pasu ambulante. SK-1–SK-3, SK-5–SK-6.
  - TypeScript gradnja in vseh 10 testov MCP je uspelo. Testi vključujejo varna konfiguracijska sporočila, zavračanje dvoumnih URL-jev, omejitev na demonstracijski ID ter poletno in zimsko polnoč v Ljubljani.
- [x] **3. Implementiraj HTTP odjemalca.** Dodaj prijavo in pomnilniški piškotek, fiksne REST poti, roke, zavrnitev preusmeritev in ločene varne napake. Preveri pogodbe z nadomestnim lokalnim API-jem. SK-5–SK-7.
  - Uporabnik je potrdil uspešno gradnjo in celoten nabor 19 testov v običajnem PowerShellu. Devet HTTP testov uporablja lokalni sintetični nadomestek. Preverjajo prijavo, vlogo in piškotek, REST pogodbe, varne napake, zavrnitev preusmeritev in odsotnost samodejne ponovitve POST ob negotovem izidu.

## MCP in varovanje zapisa

- [x] **4. Registriraj bralni orodji in vir.** Preveri izbrane atribute rezultata iskanja, zadnjo meritev ali `null` ter vsebino vira brez klica API-ja. SK-1, SK-2, SK-4.
  - Uporabnik je potrdil uspešno TypeScript gradnjo in vseh 21 testov v običajnem PowerShellu. Uradni MCP odjemalec je preveril seznam orodij, bralne klice s sintetičnim lokalnim API-jem in dostop do statičnega vira brez HTTP klica.
- [x] **5. Registriraj zapis ene meritve.** Preveri dovoljeni ID, rezervacijo normalizirane meritve, sočasne klice in obravnavo negotovega rezultata. Test naj potrdi število POST zahtevkov. SK-3, SK-7.
  - Uporabnik je potrdil uspešno TypeScript gradnjo in vseh 25 testov v običajnem PowerShellu. Testi zapisovalnega orodja preverjajo zavrnitev neveljavnih argumentov brez POST, en POST pri sočasnih enakovrednih klicih, ponovno uporabo uspešnega rezultata ter ohranitev rezervacije ob negotovem izidu in njeno sprostitev ob zanesljivi zavrnitvi.
- [x] **6. Preveri protokol stdio.** Uporabi uradni odjemalec na zgrajenem procesu ter preveri odkrivanje orodij in vira, klice, pogajanje protokola in stdout. SK-8.
  - Potrjeni so uspešna gradnja, 27 uspešnih MCP testov in 2 uspešna testa v ločenem zagonu `test:stdio`. Preizkus stdio vključuje klice vseh treh orodij skozi zgrajeni strežnik in sintetični REST API.
- [ ] **7. Registriraj Petalog v Codexu.** Ohrani Playwright in preveri posredovanje imenovanih spremenljivk, povezavo z nadomestkom ter obnašanje poziva ob zavrnitvi in odobritvi. SK-3, SK-5, SK-8.
  - [x] Potrdi projektno registracijo v Codexu. Petalog se poveže z relativno potjo `mcp-server/dist/index.js` brez nastavitve `cwd`. Privzeto sta na voljo obe bralni orodji, zapis je onemogočen in Playwright ostane povezan.
  - [x] Potrdi delovanje povezave Codex MCP za obe bralni orodji z dejanskim Petalog backendom. [Rezultata klicev](demo-data.md#preverjena-bralna-klica-v-codexu).
  - [x] Potrdi, da Codex pred zapisom v lokalno razvojno bazo prikaže poziv in po uporabnikovi odobritvi izvede klic. [Dokaz demonstracije](demo-data.md#preverjen-zapis-meritve-v-codexu).
  - [ ] Po [postopku s sintetičnim API-jem](codex-approval-check.md) preveri prenos spremenljivk prek `env_vars`, povezavo z nadomestkom in odsotnost zahtevka POST ob zavrnitvi poziva. Dejanska demonstracija je uporabila poseben zaganjalnik.

## Demonstracija in oddaja

- [ ] **8. Potrdi demonstracijsko okolje.** Potrdi lokalni izvor, izolirano sintetično bazo, namenski aktivni veterinarski račun in namensko žival. Pripravo manjkajočih testnih podatkov izvedi šele po ločeni odobritvi. SK-3, SK-5.
  - [x] Potrdi uporabo lokalnega razvojnega backenda in namenske živali Luna MCP Demo (ID 14). [Rezultati demonstracije](demo-data.md#preverjena-bralna-klica-v-codexu).
  - [ ] Dokumentiraj potrditev izolacije sintetične baze in rezultat preverjanja namenskega aktivnega veterinarskega računa.
- [x] **9. Izvedi demonstracijo v Codexu.** Poišči žival, pridobi izrecno potrditev vnosa, zapiši eno meritev in jo preberi. Shrani dokaz z ujemajočim se ID-jem in brez skrivnosti. SK-1–SK-3, SK-8.
  - [x] Prek povezave Codex MCP z dejanskim Petalog backendom poišči demonstracijsko žival in preberi zadnjo meritev. Iskanje je vrnilo žival z ID 14, branje pa `measurement: null` in `isOlderThan30Days: false`. [Rezultata klicev](demo-data.md#preverjena-bralna-klica-v-codexu).
  - [x] Codex je pred klicem `petalog_record_weight` prikazal zahtevo za odobritev in uporabnik jo je odobril. Klic je za `animalId: 14`, `weightKg: "12.30"` in `measuredOn: "2026-12-08"` vrnil `measurement.id: 6`. Ponovni klic `petalog_get_latest_weight` je potrdil ID 6, težo 12.30 kg, datum 2026-12-08 in `isOlderThan30Days: false`. [Rezultata klicev](demo-data.md#preverjen-zapis-meritve-v-codexu).
- [ ] **10. Dokončaj README in preverjanja.** Dokumentiraj zagon, okoljske spremenljivke, potrjevanje, neznan izid in demonstracijo. Izvedi preverjanja MCP ter lint, gradnjo in teste frontenda in backenda po `AGENTS.md`. Preglej diff in pripravi spremembe za pregled. SK-1–SK-8.
  - [x] V [README](../../../mcp-server/README.md) dokumentiraj zagon, konfiguracijo, orodja, vir, odobritev zapisa, ravnanje ob neznanem izidu in rezultate demonstracije.
  - [x] Zabeleži 27 uspešnih MCP testov in uspešen ločen zagon 2 testov stdio.
  - [x] Potrdi lint, gradnjo in teste s pokritostjo frontenda in backenda. Vseh šest ukazov je uspelo.
  - [ ] Preglej celoten diff implementacije MCP in pripravi sklop sprememb za pregled.
