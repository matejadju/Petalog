# Tehnični načrt za iskanje lastnikovih živali po imenu

Načrt sledi [potrjeni specifikaciji](spec.md), obstoječi nadzorni plošči lastnika iz US-08 in [ADR o ločenem frontendu in REST API-ju](../../adr/0001-locen-frontend-spa-in-backend-rest-api.md). Backend še naprej določa, katere živali pripadajo prijavljenemu lastniku. React filtrira prikaz že prejetih kartic.

## Potek in upravljanje stanja

1. `OwnerDashboardPage` ob odprtju in po uspešnem dodajanju, urejanju ali brisanju uporabi obstoječi učinek z odvisnostjo `[reloadCount]` in klic `api<{ animals: OwnedAnimal[] }>("/animals")`. V brskalniku je to `GET /api/animals`.
2. Stran hrani surovi vnos `searchQuery` v `useState("")`. Nad karticami uporabi obstoječi `Field` s `type="search"`, oznako »Išči po imenu«, vrednostjo `searchQuery` in dogodkom `onChange`, ki shrani `event.target.value`. Komponenta `Field` že povezuje oznako z vnosom.
3. Funkcija `filterAnimalsByName(animals: readonly OwnedAnimal[], query: string)` v `lib/animals.ts` obreže poizvedbo z `trim()` in jo pretvori v male črke z `toLowerCase()`. Pri prazni poizvedbi vrne vhodni seznam. Sicer uporabi `filter` in `animal.name.toLowerCase().includes(term)`. Ohrani vrstni red, ID-je, vse podvojene zadetke in vse podatke kartic.
4. Stran izračuna `visibleAnimals` iz naloženih živali in poizvedbe ob izrisu. Iskalni vnos vpliva samo na prikaz. Izpeljani seznam ne potrebuje lastnega stanja, učinka ali časovnika. Po osvežitvi podatkov se trenutna poizvedba uporabi na novem seznamu.

## Stanja prikaza in navigacija

| Stanje | Prikaz |
| --- | --- |
| Prvotno nalaganje, `animals === null` in brez napake | Obstoječe »Nalaganje ...«. |
| Napaka pri pridobivanju podatkov | Obstoječi `Note` z napako. Če ponovna naložitev spodleti, ostane na voljo predhodno naloženi seznam po trenutnem vzorcu. Sporočilo o manjkajočih zadetkih se ob napaki skrije. |
| Uspešno naložen prazen seznam | Obstoječi poziv »Dodajte svojo prvo žival« in gumb »Dodaj žival«. |
| Neprazen seznam z zadetki ali prazno poizvedbo | Iskalno polje in obstoječa mreža kartic iz `visibleAnimals`. |
| Neprazen seznam brez zadetkov | Iskalno polje ostane dostopno za spremembo vnosa. Ob uspešno naloženem seznamu se prikaže »Ni živali s tem imenom«, po možnosti v območju `role="status"` za obvestilo bralnikom zaslona. |

Pogoji za poziv k dodajanju prve živali, zgornji gumb »Dodaj žival« in razdelek »Prihodnji termini« temeljijo na celotnem seznamu `animals`. Kartice ostanejo vezane na `animal.id`, gumb »Karton« pa z obstoječim klicem `navigate` odpre pot `/animals/:id`. Obstoječi dogodki za urejanje in brisanje še naprej prejmejo žival s pripadajoče kartice.

## Datoteke za implementacijo

| Datoteka | Poseg |
| --- | --- |
| [frontend/src/pages/owner/OwnerDashboardPage.tsx](../../../frontend/src/pages/owner/OwnerDashboardPage.tsx) | Dodaj stanje vnosa, ponovno uporabi `Field`, izpelji seznam kartic in prikaži stanje brez zadetkov. |
| [frontend/src/lib/animals.ts](../../../frontend/src/lib/animals.ts) | Dodaj čisto funkcijo filtriranja poleg obstoječega tipa `OwnedAnimal`. |
| [frontend/src/lib/mvp.test.ts](../../../frontend/src/lib/mvp.test.ts) | Dodaj enotske teste filtriranja z obstoječim Vitestom. |

To so tri obstoječe datoteke za spremembo. Za implementacijo funkcionalnosti so zadostne obstoječe komponente, tipi, poti in odvisnosti. Iz obsega so izvzeti backend, migracije, avtentikacija, produkcijska konfiguracija in CI/CD.

## Avtomatizirani testi

Med implementacijo uporabi projektni skill [write-tests](../../../.agents/skills/write-tests/SKILL.md). Najprej dodaj enotske primere v obstoječi `mvp.test.ts`, zaženi ciljni test in nato preglej pokritost spremenjenih vej. Ker frontend nima nastavljenega testnega okolja DOM, naj Vitest preveri čisto funkcijo, skriptne trditve v Playwright MCP pa dejansko obnašanje uporabniškega vmesnika. Brskalniški scenarij se izvede v seji MCP brez nove testne datoteke ali odvisnosti v repozitoriju.

| Kriterij | Avtomatizirano preverjanje |
| --- | --- |
| 1. Začetni prikaz | Playwright odpre `/owner`, najde polje po vlogi `searchbox` in dostopni oznaki »Išči po imenu« ter preveri vrstni red kartic Bela, Luna, Lunko. |
| 2. Delno ujemanje | Vitest in Playwright preverita, da `  UN  ` vrne Luna in Lunko v tem vrstnem redu, `e` pa Belo. Playwright preveri spremembo takoj po vnosu, brez oddaje obrazca. |
| 3. Ponastavitev | Vitest in Playwright preverita, da brisanje vnosa in vnos samih presledkov vsak zase obnovita celotni prvotni vrstni red. |
| 4. Brez zadetkov | Vitest za `Rex` pričakuje prazen rezultat. Playwright preveri sporočilo »Ni živali s tem imenom«, nič gumbov »Karton« in odsotnost poziva za prvo žival. |
| 5. Odpiranje kartona | Playwright vnese `luna`, potrdi eno kartico in klikne njen »Karton«. Preveri pot `/animals/12` in ime Luna v prikazanem kartonu. |
| 6. Brez registriranih živali | Playwright za ločen odgovor `{ animals: [] }` preveri poziv za prvo žival in gumb za dodajanje ter odsotnost iskalnega polja in sporočila brez zadetkov. |
| 7. Lokalno filtriranje | Playwright po naložitvi kartic začne beležiti zahteve `fetch` in XHR. Med vnosom in brisanjem preveri posodobitev kartic in nič novih takih zahtev. Beleženje zaključi pred navigacijo na karton. |

Vitest naj dodatno preveri, da podvojena imena ohranijo oba različna ID-ja, da se `č` ujema s `Č`, da je `c` drugačen znak in da notranji presledki ostanejo del poizvedbe. Za regresijo prikaza naj Playwright z zadržanim oziroma neuspešnim odgovorom seznama preveri tudi nalaganje in napako.

## Izvedba preverjanja s Playwright MCP

Pred izvajanjem preveri, ali razpoložljiva orodja Playwright MCP omogočajo prestrezanje zahtev in vračanje testnih odgovorov. Če je prestrezanje podprto, uporabi lokalni Vite in svežo brskalniško stran. Pred navigacijo prestrezi obstoječe zahteve za `/api/auth/me` s fiktivnim uporabnikom v vlogi `OWNER` in `/api/animals` s podatki iz specifikacije, vključno z ID-jem 12 za Luno. Za prikaz kartona prestrezi tudi zahteve, ki jih sprožijo karton in njegove podkomponente, z odgovori po njihovih obstoječih pogodbah. Za prazen seznam in napake uporabi ločene scenarije z lastnimi odgovori.

Skriptne trditve izvedi z orodjem za izvajanje Playwright kode, če je na voljo. Za pregled dostopnega drevesa uporabi `browser_snapshot`, za pregled zahtev pa `browser_network_requests`, če je na voljo. Če prestrezanje ni podprto, uporabi lokalni frontend in backend z izolirano testno bazo ter dovoljenimi testnimi računi in podatki za neprazen in prazen seznam. Uporabi dejanski ID testne živali za preverjanje kartona. V poročilu izrecno navedi, katere primere in omrežna opažanja je bilo mogoče preveriti ter kateri so ostali nepreverjeni, na primer nadzorovan prikaz napake ali odsotnost dodatnih zahtev.

## Ukazi za preverjanje po implementaciji

V PowerShellu zaženi vsak sklop iz korena repozitorija. Najprej ciljni test in nato celotna preverjanja obeh delov projekta po `AGENTS.md`.

```powershell
Push-Location frontend -ErrorAction Stop
try {
    npm.cmd run test -- src/lib/mvp.test.ts
    npm.cmd run lint
    npm.cmd run build
    npm.cmd run test:coverage
} finally {
    Pop-Location
}
```

```powershell
Push-Location backend -ErrorAction Stop
try {
    npx.cmd prisma generate
    npm.cmd run lint
    npm.cmd run build
    npm.cmd run test:coverage
} finally {
    Pop-Location
}
```

Preglej `git diff` in poročaj o rezultatih ukazov, pokritosti spremenjene logike in rezultatih brskalniških scenarijev. `prisma generate` pripravi odjemalca za preverjanje gradnje.

## Tveganja in omejitve

- Ločena pogoja za prazen celotni seznam in prazen filtrirani seznam preprečita napačen poziv k dodajanju prve živali.
- Filtriranje pregleda seznam ob vsakem vnosu. Njegov obseg je omejen na že naloženi seznam enega lastnika. Opazovanje omrežja preveri, da spremembe vnosa ne sprožijo ponovnega klica API-ja.
- Pri podvojenih imenih je ID merodajen za navigacijo. Ujemanje ohrani diakritiko in notranje presledke v skladu s specifikacijo.
- Brskalniški preizkus s prestreženimi odgovori je odvisen od pravilnih testnih oblik podatkov. Za trditve o dejanskem vedenju backenda uporabimo obstoječe backend teste.
