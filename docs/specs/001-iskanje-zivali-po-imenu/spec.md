# Iskanje lastnikovih živali po imenu

## Opis problema

Lastnikova nadzorna plošča prikaže kartice vseh njegovih živali. Lastnik z več živalmi mora pregledati seznam, da najde pravo kartico in odpre zdravstveni karton. Zgodba US-08 opisuje prikaz lastnikovih živali, obstoječe iskanje pacientov iz US-07 pa je namenjeno veterinarski nadzorni plošči. [Uporabniške zgodbe](../../05-uporabniske-zgodbe.md)

## Uporabniška zgodba

Kot lastnik želim po delu imena poiskati svojo žival, da hitreje odprem njen zdravstveni karton.

## Funkcionalne zahteve

1. Ko ima lastnik vsaj eno naloženo žival, nad karticami vidi iskalno polje z dostopno oznako »Išči po imenu«.
2. Seznam kartic se osveži ob vsaki spremembi vnosa. Pri ujemanju se odstranijo začetni in končni presledki poizvedbe. Tudi en znak zadošča za iskanje. Prikažejo se vse živali, katerih ime vsebuje obrezani niz, neodvisno od velikosti črk.
3. Prazen niz po obrezu prikaže vse naložene živali v vrstnem redu, ki ga vrne API. Tudi zadetki ohranijo medsebojni vrstni red.
4. Ko seznam živali vsebuje vsaj eno žival, poizvedba pa nima zadetkov, se prikaže sporočilo »Ni živali s tem imenom«. Če lastnik nima registriranih živali, se prikažeta obstoječi poziv »Dodajte svojo prvo žival« in gumb »Dodaj žival«.
5. Gumb »Karton« na vsaki prikazani kartici odpre zdravstveni karton pripadajoče živali po obstoječi poti `/animals/:id`.

## Sprejemni kriteriji

Za kriterije 1–5 naj testni lastnik prek `GET /animals` prejme živali **Bela**, **Luna** in **Lunko** v tem vrstnem redu. **Luna** ima ID `12`. Za kriterij 6 naj testni lastnik prejme prazen seznam.

| Kriterij | Dejanje | Pričakovani rezultat |
| --- | --- | --- |
| 1. Začetni prikaz | Lastnik odpre nadzorno ploščo in počaka na naložen seznam. | Polje je dostopno pod oznako »Išči po imenu«. Kartice so prikazane v vrstnem redu Bela, Luna, Lunko. |
| 2. Delno ujemanje | Lastnik vpiše `  UN  `, nato vnos zamenja z `e`. | Pri prvem vnosu sta takoj prikazani samo Luna in Lunko, v tem vrstnem redu. Pri drugem vnosu je prikazana samo Bela. Oddaja obrazca ni potrebna. |
| 3. Ponastavitev | Po iskanju lastnik izbriše vnos, nato vpiše samo presledke. | Po vsakem dejanju so prikazane Bela, Luna in Lunko v prvotnem vrstnem redu. |
| 4. Brez zadetkov | Lastnik vpiše `Rex`. | Prikaže se »Ni živali s tem imenom«. Število kartic je nič, poziv za dodajanje prve živali je odsoten. |
| 5. Odpiranje kartona | Lastnik vpiše `luna` in klikne »Karton« na prikazani kartici. | Prikazana je samo kartica Luna. Klik odpre `/animals/12` in zdravstveni karton Lune. |
| 6. Brez registriranih živali | Lastnik odpre nadzorno ploščo in počaka na prazen odgovor API. | Prikažeta se »Dodajte svojo prvo žival« in gumb »Dodaj žival«. Iskalno polje in sporočilo o manjkajočih zadetkih sta odsotna. |
| 7. Lokalno filtriranje | Po končanem nalaganju lastnik spremeni in pobriše iskalni vnos. | Kartice se posodobijo brez dodatne omrežne zahteve, ki bi jo sprožila sprememba iskalnega vnosa. |

Avtomatizirani testi naj pokrijejo ujemanje, obrezovanje vnosa, vrstni red in prazne rezultate. S Playwright MCP se na testnih podatkih preverijo oznaka polja, vidne kartice in sporočila, odpiranje kartona ter omrežne zahteve med vnosom.

## Robni primeri in omejitve

- Če več živali deli isto ime, se prikažejo vse ujemajoče se kartice. Vsak gumb »Karton« odpre karton živali z ID-jem svoje kartice.
- Notranji presledki in diakritični znaki so del imena. Na primer, `č` se ujema s `Č`, `c` pa se ne ujema s `č`.
- Nalaganje in napake pri pridobivanju seznama uporabljajo obstoječi prikaz. Sporočilo o manjkajočih zadetkih velja samo za uspešno naložen seznam z vsaj eno živaljo.
- Vir podatkov je obstoječi `GET /animals`. Strežnik določi, katere živali pripadajo prijavljenemu lastniku, brskalnik pa filtrira prejete kartice.

## Zunaj obsega

- Iskanje po lastniku, vrsti, pasmi ali številki čipa, približno ujemanje in izbira vrstnega reda.
- Spremembe veterinarskega iskanja in vsebine zdravstvenega kartona.
- Nove končne točke API, spremembe pogodbe `GET /animals`, Prisma migracije ter spremembe avtentikacije, avtorizacije, produkcijske konfiguracije ali CI/CD.
