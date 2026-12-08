# Petalog MCP – Specifikacija

## Namen in obseg

Agent v Codexu lahko poišče sintetično žival, prebere njeno zadnjo meritev teže in po potrditvi uporabnika zabeleži eno meritev. Samostojni strežnik v `mcp-server/` uporablja izključno obstoječi Petalog REST API. Obseg zajema tri orodja, en statični vir, registracijo ob Playwrightu in demonstracijo. Backend, Docker, shema baze in migracije ostanejo zunaj obsega.

## Sprejemni kriteriji

| ID | Funkcija in kriterij |
|---|---|
| SK-1 | `petalog_search_animals({ query })` obreže besedilo in zahteva najmanj dva znaka. Prek `GET /api/animals/search?q=…` vrne seznam `animals` s polji `id`, `name`, `species` in `breed`. Brez zadetkov vrne prazen seznam. REST dovoljuje receptorja in veterinarja. |
| SK-2 | `petalog_get_latest_weight({ animalId })` zahteva pozitivno celo število in kliče `GET /api/animals/:id/weight-measurements/latest` kot veterinar. Vrne `measurement` s polji `id`, `weightKg` in `measuredOn`, ali `null`, ter `isOlderThan30Days`. Za žival brez meritev je zastavica `false`. |
| SK-3 | `petalog_record_weight({ animalId, weightKg, measuredOn })` sprejme en objekt. ID je pozitivno celo število in se mora ujemati s `PETALOG_DEMO_ANIMAL_ID`. Teža je pozitiven decimalni niz z do desetimi mesti pred piko in dvema za njo. Datum je veljaven `YYYY-MM-DD` do vključno današnjega dne v `Europe/Ljubljana`. Po eksplicitni potrditvi konkretnega vnosa orodje pošlje največ en `POST /api/animals/:id/weight-measurements` z datumom in težo. Ob `201` vrne `{ measurement }`. Avtorja določi backend iz seje. Zavrnitev potrditve ali napačen ID pomeni nič zapisovalnih zahtevkov. |
| SK-4 | `petalog://model/weight-measurements` ima medijski tip `text/markdown`, se prikaže v `resources/list` in je berljiv prek `resources/read` brez HTTP klica. Opiše `Animal.ownerId → User.id`, `WeightMeasurement.animalId → Animal.id`, `recordedById → User.id`, tipe, vrstni red meritev in dovoljenja vlog. Vsebina vsebuje samo opis modela in pogodbe. |
| SK-5 | Orodja se prijavijo z namenskim aktivnim sintetičnim računom `VETERINARIAN`. Konfiguracija se bere iz `PETALOG_API_URL`, `PETALOG_MCP_EMAIL`, `PETALOG_MCP_PASSWORD` in `PETALOG_DEMO_ANIMAL_ID`. URL mora ustrezati izrecno dovoljenemu lokalnemu izvoru. Preusmeritve so zavrnjene. Sejni piškotek je samo v pomnilniku. Izvorna koda, Git, rezultati, viri in dnevniki so brez poverilnic in piškotkov. |
| SK-6 | Neveljavni vhodi se zavrnejo pred HTTP klicem. Orodja razlikujejo validacijo, neuspešno ali poteklo prijavo (`401`), manjkajoče dovoljenje (`403`), neobstoječo žival (`404`), nedosegljiv API in časovno prekoračitev. Napaka vsebuje kratko varno sporočilo. Nepričakovan odziv backenda je napaka pogodbe. |
| SK-7 | Noben `POST` se ne ponovi samodejno. Sočasna ali ponovljena zahteva za isto normalizirano meritev v istem procesu ne sproži drugega zapisa. Če po oddaji zahtevka ni zanesljivega odgovora, je rezultat neznan. Pred ponovnim poskusom je treba prek obstoječega lokalnega API-ja ali aplikacije preveriti stanje, nato za morebitni nov zapis pridobiti novo potrditev. |
| SK-8 | Strežnik uporablja TypeScript, ESM, Node.js 22 ali novejši in uradni MCP SDK v2. Stdout prenaša samo MCP. Diagnostika brez občutljivih vrednosti gre na stderr. Codex odkrije Petalog in Playwright. Demonstracija pokaže vsaj dva dejanska klica orodij v potrjenem lokalnem okolju in vključuje odobren zapis ter njegovo preverjanje. |

API za meritve nima trajnega ključa idempotentnosti. Jamstvo za ponovitev istega klica velja znotraj enega procesa MCP. Pri ponovnem zagonu ali drugem odjemalcu je po neznanem izidu obvezno preverjanje obstoječih meritev pred novim poskusom.
