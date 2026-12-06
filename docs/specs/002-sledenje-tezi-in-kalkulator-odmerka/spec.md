# US-18 – Sledenje teži in kalkulator odmerka

## Opis problema

Veterinar v kartonu živali potrebuje pregled nad spremembami teže in datumom zadnje meritve. Pri pisanju terapije želi iz te meritve in lastnega vnosa v mg/kg izračunati skupni odmerek v mg ter ga prenesti v besedilo terapije. [Izvirna uporabniška zgodba](../../05-uporabniske-zgodbe.md#us-18-sledenje-teži-in-kalkulator-odmerka)

## Uporabniška zgodba

Kot veterinar želim beležiti težo živali in na njeni podlagi izračunati odmerek zdravila, da je terapija pravilno odmerjena.

## Funkcionalne zahteve

1. Veterinar v kartonu vnese težo v kilogramih in datum meritve. Obe polji sta obvezni. Teža mora biti končno število, večje od 0, z največ dvema decimalnima mestoma. Vmesnik sprejme decimalno vejico. Datum mora biti veljaven koledarski datum in sme biti največ današnji dan po času ambulante (`Europe/Ljubljana`). Neveljaven vnos prikaže napako ob polju in se ne shrani. Pravila veljajo tudi pri neposrednem vnosu prek API-ja.
2. Graf prikazuje meritve izbrane živali po datumu meritve od najstarejše do najnovejše. Pri enakem datumu ima prednost pozneje shranjena meritev. To pravilo določi vrstni red točk istega dne in izbiro zadnje meritve. Karton ob grafu prikaže zadnjo težo v kg in njen datum. Pri eni meritvi prikaže samo to težo z datumom. Pri nič meritvah prikaže poziv k vnosu teže. Graf je prikazan od dveh meritev naprej.
3. Kalkulator uporabi zadnjo meritev izbrane živali po istem pravilu kot karton. Veterinar vnese številsko vrednost v mg/kg. Kalkulator jo pomnoži s težo v kg ter skupni odmerek prikaže v mg z dvema decimalnima mestoma. Zaokroži se samo končni zmnožek na najbližjo stotinko. Pri natančno polovici stotinke se pozitivna vrednost zaokroži navzgor.
4. Starost meritve je razlika med današnjim datumom ambulante in datumom meritve v koledarskih dneh. Pri več kot 30 dneh se ob kalkulatorju prikaže »Zadnja meritev teže je starejša od 30 dni«. Pri točno 30 dneh opozorila ni. Starejša meritev še vedno omogoča izračun. Brez meritve kalkulator ni na voljo in vmesnik pozove veterinarja k vnosu teže.
5. Gumb »Vstavi v terapijo« doda prikazani zaokroženi odmerek z enoto mg v urejevalno polje za terapijo. V prazno polje ga vpiše neposredno, obstoječemu besedilu pa ga doda v novo vrstico. Klik izpolni polje obrazca. Shranjevanje poteka prek obstoječega dejanja za shranjevanje zapisa.

## Sprejemni kriteriji

Za datumske primere je danes 15. 5. 2026 po času ambulante. Vsak primer uporablja svoj nabor meritev. Vrednosti mg/kg so testni vhodi za preverjanje aritmetike.

| Kriterij | Testni primer | Pričakovani rezultat |
| --- | --- | --- |
| 1. Veljavna meritev | Veterinar vnese `12,50` kg z datumom 15. 5. 2026. | Meritev se shrani pri izbrani živali in je po ponovnem odprtju kartona vidna z istim datumom in vrednostjo. |
| 1. Neveljaven vnos | Poskusi vnesiti prazno težo, `0`, `-1`, `12,345` ali `abc`. Z veljavno težo poskusi še s praznim datumom, 31. 4. 2026 in 16. 5. 2026. | Vsak neveljaven vnos je zavrnjen, v obrazcu je vidna napaka, število shranjenih meritev pa se ne spremeni. Isti neveljavni podatki so zavrnjeni tudi prek API-ja. |
| 2. Ena meritev in več meritev | Najprej je shranjena meritev 12,50 kg s 14. 5. 2026, nato še 12,00 kg z 10. 5. 2026. | Po prvem vnosu je prikazana teža z datumom brez grafa. Po drugem vnosu graf prikaže obe meritvi po datumih 10. in 14. maja. Kot zadnja je še vedno prikazana meritev s 14. maja. |
| 3. Izračun in zaokroževanje | Zadnja meritev je 12,50 kg. Veterinar vnese najprej `10` in nato `1,234` mg/kg. | Prikazana rezultata sta `125,00 mg` in `15,43 mg`. Drugi zmnožek je pred zaokrožitvijo 15,425 mg. |
| 4. Meja opozorila | V ločenih primerih je zadnja meritev s 15. 4. 2026 ali s 14. 4. 2026. | Pri 30 dneh opozorila ni. Pri 31 dneh se izpiše zahtevano opozorilo, kalkulator pa še vedno izračuna rezultat. |
| 4. Brez meritev | Veterinar odpre karton ali obrazec terapije za žival brez meritev. | Ni grafa ali zadnje teže. Kalkulator ni na voljo in prikazan je poziv k vnosu teže. |
| 5. Vstavljanje odmerka | Veterinar izračuna `125,00 mg` in klikne »Vstavi v terapijo« pri praznem polju ter v ločenem primeru pri polju z besedilom »Opomba«. | Prazno polje vsebuje `125,00 mg`. Pri izpolnjenem polju besedilo »Opomba« ostane, odmerek pa je v naslednji vrstici. Klik sam ne shrani zapisa. |

## Robni primeri

- Dve meritvi istega dne sta dovoljeni. Če veterinar za 14. maj zaporedoma shrani 12,50 kg in 12,60 kg, sta v grafu obe meritvi, zadnja prikazana teža in osnova izračuna pa sta 12,60 kg.
- Poznejši vnos meritve s starejšim datumom dopolni graf. Zadnja meritev se še vedno določi po datumu meritve.
- `0,01` kg je veljaven vnos. Teža z več kot dvema decimalnima mestoma se zavrne ob vnosu.
- Ob praznem ali neveljavnem številskem vnosu mg/kg ni rezultata in vstavljanje v terapijo ni na voljo.
- Pri izračunu in vstavljanju se uporabljajo meritve živali, ki ji pripada odprti karton oziroma obrazec terapije.

## Pravila dostopa

- Prijavljeni veterinar lahko v okviru svojega obstoječega dostopa do kartona bere in vnaša meritve ter uporablja kalkulator. API preveri vlogo in dostop do zahtevane živali. Neprijavljena zahteva prejme HTTP 401, zahteva prijavljenega uporabnika brez pravice pa HTTP 403.
- Vstavljanje odmerka je na voljo v obrazcu terapije, kadar sme veterinar urejati zapis po obstoječih pravilih. Zaključen zapis ostane samo za branje.

## Podatkovna struktura in odobritev

Prisma shrani težo kot PostgreSQL Decimal(12,2), kar omogoča do deset celih mest in dve decimalni mesti. Zgodovina je razvrščena naraščajoče po measuredOn, createdAt in id. Zadnja meritev je prvi zapis po istih ključih v padajočem vrstnem redu. Graf prikaže meritve istega dne pri istem datumu, dostopni seznam pa jih navede ločeno. Kalkulator zadnjo meritev pridobi prek API-ja.

## Funkcionalnosti zunaj obsega

- Izbira zdravil, priporočanje vrednosti mg/kg, klinične omejitve odmerjanja, pretvorba v volumen ali število tablet.
- Urejanje ali brisanje vnesenih meritev, uvoz in izvoz ter obveščanje o spremembah teže.
- Razširitev dostopa do meritev in kalkulatorja na druge vloge.
