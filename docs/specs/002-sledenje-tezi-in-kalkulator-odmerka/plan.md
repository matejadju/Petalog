# US-18 – Tehnični načrt

Načrt izhaja iz [potrjene specifikacije](spec.md). Backend dobi samostojen modul za meritve in aritmetiko odmerka po vzoru modulov za alergije in cepljenja. Izračun v storitveni plasti sledi [ADR 0009](../../adr/0009-poslovna-pravila-v-backendu.md).

## Podatkovni model in lokalna migracija

**Pred implementacijo je potrebna izrecna odobritev uporabnika za poseg v `backend/prisma/schema.prisma` in za načrt migracije, vključno z ustvarjanjem SQL migracije ter uporabo na lokalni razvojni bazi.** Odobritev specifikacije sama ne odobri teh posegov.

- Model `WeightMeasurement` ima `id Int @id @default(autoincrement())`, `animalId Int`, `recordedById Int`, `weightKg Decimal @db.Decimal(12, 2)`, `measuredOn DateTime @db.Date` in strežniški `createdAt DateTime @default(now()) @db.Timestamptz(3)`. Decimalni tip omogoča do deset celih mest. Omejitev je tehnična in se preveri pred zapisom.
- Dodati povratni relaciji na `Animal` in `User`. Avtor meritve izhaja iz prijavljene seje. Za žival in avtorja uporabiti `onDelete: Restrict`. V `backend/src/modules/animals/animals.service.ts` razširiti `withRecordCounts` in `hasRecords` s številom meritev teže. To ohrani enotno pravilo za `canDelete: false` v odzivu lastniku in HTTP 409 pri zahtevi za brisanje živali z meritvami. Če meritev nastane med preverjanjem in brisanjem, tuji ključ prepreči brisanje, obstoječa obravnava kršitve tujega ključa pa vrne HTTP 409. `OwnerDashboardPage.tsx` že onemogoči gumb glede na `canDelete`.
- Dodati indeks `@@index([animalId, measuredOn, createdAt, id])`. Zgodovino urediti naraščajoče po `measuredOn, createdAt, id`, zadnjo meritev pa po istih ključih padajoče z enim rezultatom. Datum meritve odloča pred časom vnosa. Pri enakem datumu in časovnem žigu določi prednost višji ID. Pri sočasnih transakcijah je ID stabilen razreševalnik izenačenja.
- Prisma schema engine je izračunal razliko med prejšnjim in novim datamodelom brez povezave z bazo. V dobljeni SQL je bila dodana omejitev CHECK ("weightKg" > 0). Pregledani SQL vključuje novo tabelo, tuja ključa in indeks. Obstoječe živali dobijo prazno zgodovino brez dopolnjevanja podatkov.
- Pregledano migracijo uporabiti z `npx.cmd prisma migrate dev` samo lokalno. Nato preveriti `npx.cmd prisma migrate status`, izvesti `npx.cmd prisma generate` in preizkusiti nadgradnjo baze s sintetičnimi obstoječimi živalmi ter prvi zapis meritve. Če Prisma predlaga ponastavitev zaradi odmika sheme, ustaviti zagon in ugotoviti vzrok. Obseg migracije zajema lokalni razvoj brez produkcijskega zagona ali sprememb nastavitev okolja in CI/CD.

## REST API in poslovna pravila

V `backend/src/modules/weight-measurements/` dodati datoteke `weight-measurements.routes.ts`, `.controller.ts`, `.schemas.ts` in `.service.ts`. Po skillu `add-api-endpoint` uporabiti `Router({ mergeParams: true })` in v `backend/src/app.ts` registrirati usmerjevalnik pod `/api/animals/:id` pred širšim `/api/animals`. Vse poti uporabljajo obstoječa `requireAuth` in `requireRole("VETERINARIAN")`. Krmilnik validira `id` z `idParamSchema`, storitev pa preveri žival s `findViewableAnimal` in uporabi skupni odjemalec Prisma.

| Pot | Vhod | Uspešen odziv |
| --- | --- | --- |
| `GET /api/animals/:id/weight-measurements` | ID živali | `200 { measurements: [...] }` v vrstnem redu za graf. Brez meritev vrne prazen seznam. |
| `GET /api/animals/:id/weight-measurements/latest` | ID živali | `200 { measurement, isOlderThan30Days }`. Brez meritev vrne `measurement: null` in `false`. |
| `POST /api/animals/:id/weight-measurements` | `{ weightKg: "12.50", measuredOn: "2026-05-14" }` | `201 { measurement }` |
| `POST /api/animals/:id/weight-measurements/dose` | `{ doseMgPerKg: "1.234" }` | `200 { totalMg: "15.43", measurement, isOlderThan30Days }`. Strežnik ob izračunu prebere zadnjo meritev. Klic nima zapisovalnih učinkov. |

DTO meritve vsebuje `id`, `weightKg` kot niz z dvema decimalkama in `measuredOn` kot `YYYY-MM-DD`. Lastništvo podatkov se določa iz poti in relacije do živali. Podatki o avtorju in čas shranjevanja ostanejo v bazi.

- Zod na strežniku preveri obvezni decimalni niz s piko, pozitivno težo, največ dve decimalni mesti in razpon `Decimal(12, 2)`. Preverjanje pred pretvorbo prepreči tiho zaokroževanje v bazi. Za `measuredOn` uporabiti `z.iso.date()` in primerjavo s `todayAtClinic()`. V nameščenem backend Zodu 4.6.7 je bilo potrjeno, da `z.iso.date()` sprejme `2026-05-15` in `2024-02-29` ter zavrne `2026-04-31`, `2026-02-29` in niz s časom. Validirani niz pretvoriti v `Date` z izrecnim `T00:00:00.000Z` za zapis v PostgreSQL `DATE` prek Prisma. Pri branju uporabiti `toIsoDate`, ki bere datum v UTC. Lokalna polnoč se ne uporablja za pretvorbo datuma meritve. Vmesnik decimalno vejico normalizira v piko.
- Za `doseMgPerKg` sprejeti decimalni niz brez eksponenta z vrednostjo strogo večjo od 0. Vmesnik normalizira vejico v piko. Vmesnik in Zod zavrneta ničelne, negativne, prazne in nepravilne vnose. Strogo pozitivnost preveriti na decimalnem zapisu brez pretvorbe v `Number`. Dozo predstavlja vhodna vrednost veterinarja. Kalkulator izvaja samo matematični izračun iz veterinarjevega vnosa.
- Za starost uporabiti primerjavo `todayAtClinic() > addDays(measuredOn, 30)`. `todayAtClinic()` določi današnji datum v `Europe/Ljubljana`, `addDays` pa prišteje koledarske dni v UTC izključno za delo z datumskim nizom. Meja tako ne uporablja pretečenih 24-urnih intervalov. Preverjeno je, da trenutek `2026-05-14T22:30:00Z` v ambulanti pripada 15. maju. Opozorilo ostane združljivo z izračunom.
- Decimalna niza uteži in mg/kg pretvoriti v celoštevilska koeficienta `BigInt` z ločenima skalama. Zmnožek izračunati natančno, nato pozitivni zmnožek zaokrožiti na stotinke z deljenjem in ostankom. Če je dvakratnik ostanka vsaj delitelj, povečati število stotink za eno. V API vrniti niz z dvema mestoma, ki ga vmesnik lokalizira brez pretvorbe v `Number`. Primera sta `10 × 12.50 = 125.00` in `1.234 × 12.50 = 15.425 → 15.43`.
- Obstoječi `errorHandler` oblikuje `400` za neveljaven ID ali telo in napake polj v `details`, `401` za manjkajočo veljavno sejo, `403` za neustrezno vlogo in `404` za neobstoječo žival. Storitev izračuna vrne `409` z jasnim pozivom k vnosu teže, če žival nima meritve. Prazna zgodovina je uspešen odziv bralnih poti.

## Karton in obrazec terapije

- V `frontend/src/pages/animals/AnimalRecordPage.tsx` prikazati `WeightMeasurementsCard.tsx` samo veterinarju. Kartica samostojno naloži meritve in prikaže stanje nalaganja, napako ali poziv za prvo meritev. Za vnos dodati `AddWeightMeasurementDialog.tsx` po vzoru `AddVaccinationDialog.tsx` in uporabiti obstoječe `Dialog`, `Field`, `Btn` ter `useForm`. Po uspešnem vnosu ponovno pridobiti razvrščeno zgodovino.
- `WeightHistoryChart.tsx` prikaže odziven črtni graf s koledarskim datumom na osi X in kilogrami na osi Y, brez dodatne odvisnosti, z dostopnim seznamom vrednosti. Meritve istega dne imajo isti položaj na časovni osi. Seznam ohrani ločeno dostopnost tudi pri prekritih točkah. Kartica pri eni meritvi izpiše zadnjo težo z datumom. Graf se prikaže od dveh meritev naprej.
- V `frontend/src/lib/weightMeasurements.ts` dodati tipe, klice prek obstoječega `api` in čiste funkcije za normalizacijo vnosa, prikaz decimalnih nizov ter sestavljanje besedila terapije.
- `NewMedicalRecordPage.tsx` posreduje `patient.animal.id`, `MedicalRecordPage.tsx` pa `record.animalId` v `RecordForm.tsx`. V obrazec dodati `DoseCalculator.tsx`. Ob odprtju za to žival prebere zadnjo meritev, prikaže opozorilo pri več kot 30 dneh ali poziv, če meritve ni. Veljaven vnos z zamikom sproži strežniški izračun. Žival in vhod sta vezana na zahtevo. Ob spremembi katerega koli od njiju počistiti rezultat in prezreti zastarele odzive.
- Z `type="button"` gumb »Vstavi v terapijo« spremeni nadzorovano polje prek tipizirane funkcije za nastavitev vrednosti, dodane v `frontend/src/lib/useForm.ts`. V prazno polje vpiše npr. `125,00 mg`, sicer doda isto besedilo v novo vrstico. Izračun se ne vstavi samodejno. Obstoječi POST oziroma PUT zdravstvenega zapisa ostane pot za shranjevanje. Obrazec za urejanje osnutka drugega avtorja in zaključen zapis ostaneta samo za branje, brez kalkulatorja za vstavljanje.

## Preverjanje sprejemnih kriterijev

Po skillu `write-tests` dodati teste Zod in storitve ob modulu po vzoru `vaccinations.schemas.test.ts` in `vaccinations.service.test.ts`. Uporabiti `safeParse`, preverjati polja napak in po vzoru `vi.mock` oziroma `vi.mocked` ponastaviti nadomestke Prisma med primeri. Pri datumskih primerih zamrzniti čas in po testu obnoviti časovnike. Frontend čiste funkcije preveriti z Vitestom po vzoru `frontend/src/lib/mvp.test.ts`. Za vedenje komponent uporabiti lokalni brskalnik, ker obstoječi Vitest nima nastavljenega okolja DOM.

| Kriterij | Preverjanje |
| --- | --- |
| **1. Vnos** | `12,50` in `0,01` kg ter današnji datum uspejo. Prazna polja, nič, negativna teža, tri decimalna mesta, neštevilski vnos, presežen razpon, 31. april in prihodnji datum vrnejo napako. Zavrnjen POST ne zapiše meritve. Preveriti osvežitev kartona in lokalno polnoč. Po odobritvi migracije na lokalni bazi zapisati in prebrati isti datum prek Prisma tudi z različnima časovnima pasovoma procesa ter potrditi enak `YYYY-MM-DD` v odzivu. |
| **2. Zgodovina** | Preveriti prazno stanje, eno meritev brez grafa in dve z grafom. Naknadni starejši vnos spremeni graf, zadnja teža ostane ista. Pri istem datumu preveriti prednost časa vnosa, pri istem času pa ID. Seznam in pot za zadnjo meritev morata izbrati isto zadnjo točko. |
| **3. Izračun** | Ob zadnji teži 12,50 kg sta rezultata `125,00 mg` in `15,43 mg` za vhod 10 in 1,234. Preveriti še zmnožek tik pod mejo polovice stotinke, prazen, neveljaven, ničelni (`0`, `0.00`) ali negativni (`-1`) vhod ter izbiro druge živali brez prenosa prejšnjega rezultata. |
| **4. Starost** | Na 15. 5. 2026 meritev s 15. 4. ne sproži opozorila, meritev s 14. 4. ga sproži in še omogoča izračun. Preveriti tudi prehod čez polnoč v Ljubljani in primer, kjer 30 koledarskih dni zajema premik ure. Brez meritve preveriti poziv, nedostopen kalkulator in odziv izračuna prek API-ja. |
| **5. Terapija** | Preveriti novi zapis in osnutek avtorja. Vstaviti rezultat v prazno polje in za »Opomba« v novo vrstico. Pred izrecnim shranjevanjem ni zahteve za zapis terapije. Po shranjevanju je besedilo prisotno tudi po ponovnem odprtju. |

Preveriti tudi HTTP 401 brez seje, 403 za lastnika, receptorja in administratorja, 404 za neobstoječo žival, zavrnjen zapis brez stranskega učinka ter v `backend/src/modules/animals/animals.service.test.ts` preveriti, da žival samo z meritvami dobi `canDelete: false` in da zahteva za brisanje vrne HTTP 409 brez klica Prisma `delete`. Dodati primer kršitve tujega ključa ob sočasnem vnosu in regresijski primer uspešnega brisanja živali brez evidenc. Lokalno potrditi, da zavrnjeno brisanje ohrani žival in meritve ter da je gumb lastniku onemogočen. Posebej preveriti, da zaključen zapis in osnutek drugega avtorja nimata dejanja za vstavljanje.

### Playwright MCP

Po odobritvi in lokalni implementaciji uporabiti sintetičnega veterinarja in dve testni živali. Z `browser_navigate`, `browser_snapshot`, `browser_fill_form` in `browser_click` preveriti karton, vnos po datumu, dostopne oznake grafa ter vstavljanje in shranjevanje v terapijo. Z `browser_resize` preveriti ozek prikaz grafa. Z `browser_network_requests` potrditi odsotnost zapisa ob kliku »Vstavi v terapijo« in z `browser_console_messages` pregledati nepričakovane napake. Datumske primere pripraviti z znanim referenčnim časom ali relativno na današnji dan ambulante. Brskalniški scenariji ciljajo izključno lokalni zagon.

### Ukazi po implementaciji

Za hiter zagon posameznega testa iz ustrezne mape uporabiti `npm.cmd run test -- <pot-do-testa>`. Pred oddajo izvesti naslednje sklope, pregledati pokritost spremenjenih vej in `git diff` ter poročati o rezultatih obeh delov.

| Mapa | Zaporedje ukazov |
| --- | --- |
| `backend/` | `npx.cmd prisma generate` → `npm.cmd run lint` → `npm.cmd run build` → `npm.cmd run test:coverage` |
| `frontend/` | `npm.cmd run lint` → `npm.cmd run build` → `npm.cmd run test:coverage` |

## Tveganja in odločitve za pregled

- Omejitev `Restrict` razširi obstoječe pravilo brisanja na živali z meritvami teže. Odobritev sheme in migracije zajema tudi tuji ključ in posledico, da bo taka žival ostala v evidenci.
- Zaokroževanje in preverjanje decimalnih mest potekata pred pretvorbo v obliko za prikaz oziroma pred zapisom v PostgreSQL. Testi morajo zaznati napake pri polovici stotinke in tihem skrajšanju vnosa.
- Pri menjavi kartona ali hitrem tipkanju lahko počasnejši odziv prispe pozneje od novejšega. Vmesnik sprejme samo odziv za trenutni ID živali in trenutni vhod.
- Datumi meritve in čas shranjevanja imajo različni vlogi. Koledarski dan določa vrstni red in starost, čas shranjevanja in ID pa razrešita več vnosov istega dne.
- Uporabnik je potrdil uporabo pregledane migracije na lokalni razvojni bazi. Ločen krožni preizkus datuma skozi Prisma in PostgreSQL pri dveh časovnih pasovih procesa ni dokumentiran.
