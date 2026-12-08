# Petalog MCP strežnik

Strežnik prek standardnega vhoda in izhoda (stdio) poveže odjemalca MCP z lokalnim Petalog API-jem.

## Zagon

Za lokalni zagon potrebuješ Node.js 22 ali novejši in delujoč razvojni Petalog backend na `http://127.0.0.1:3000`. Iz korena repozitorija namesti odvisnosti in zgradi strežnik.

```powershell
npm.cmd --prefix mcp-server ci
npm.cmd --prefix mcp-server run build
```

Codex zaženi iz korena zaupanja vrednega repozitorija. Projektna registracija
`mcp_servers.petalog` zažene `node mcp-server/dist/index.js` z relativno
potjo in brez nastavitve `cwd`. V `/mcp` preveri povezavi Petalog in Playwright.
Petalog privzeto ponuja obe bralni orodji, zapisovalno orodje pa je onemogočeno.

## Konfiguracija

Pred zagonom odjemalca nastavi štiri obvezne okoljske spremenljivke v okolju
namenske seje. Poverilnice razvojnega računa pridobi iz upravljalnika gesel
in jih vnesi prek maskiranega vnosa. Projektna registracija navaja imena
spremenljivk v `env_vars`. Demonstracija je uporabila poseben zaganjalnik.
Prenos prek `env_vars` preveri po [postopku s sintetičnim API-jem](../docs/specs/003-petalog-mcp-server/codex-approval-check.md).

| Spremenljivka | Namen |
| --- | --- |
| `PETALOG_API_URL` | Dovoljeni lokalni izvor `http://127.0.0.1:3000` |
| `PETALOG_MCP_EMAIL` | E-poštni naslov aktivnega demonstracijskega veterinarskega računa |
| `PETALOG_MCP_PASSWORD` | Geslo demonstracijskega veterinarskega računa |
| `PETALOG_DEMO_ANIMAL_ID` | Pozitivni celoštevilski ID živali, za katero je dovoljen zapis meritve |

## Orodja in vir

| Orodje | Argumenti in rezultat |
| --- | --- |
| `petalog_search_animals` | `query` z najmanj dvema znakoma po obrezovanju. Vrne `animals` z identifikatorjem, imenom, vrsto in pasmo vsakega zadetka. |
| `petalog_get_latest_weight` | Pozitivni celoštevilski `animalId`. Vrne zadnjo meritev ali `null` ter zastavico `isOlderThan30Days`. |
| `petalog_record_weight` | Demonstracijski `animalId`, pozitivna teža `weightKg` kot decimalni niz z največ dvema mestoma za piko in datum `measuredOn` v obliki `YYYY-MM-DD`. Ob uspehu vrne zapisano meritev. |

Pred preizkusom zapisa potrdi lokalno demonstracijsko okolje in pridobi
izrecno dovoljenje za testni zapis. Za ta preizkus omogoči `petalog_record_weight`
s preglasitvijo za eno sejo, opisano v postopku s sintetičnim API-jem.
Projektna registracija za to orodje določa `approval_mode = "prompt"`.
Pred odobritvijo klica preveri ID živali, težo in datum. Če izid zapisa ostane
neznan, pred morebitno ponovitvijo preveri stanje meritev v Petalogu.

Statični vir `petalog://model/weight-measurements` je na voljo prek `resources/list` in `resources/read`. V obliki `text/markdown` opisuje podatkovni model, vrstni red meritev in dovoljenja vlog.

## Preverjena primera klicev

Oba primera sta bila izvedena prek povezave Codex MCP z dejanskim Petalog backendom.

| Klic | Rezultat |
| --- | --- |
| `petalog_search_animals({"query":"Luna MCP Demo"})` | `{"animals":[{"id":14,"name":"Luna MCP Demo","species":"DOG","breed":null}]}` |
| `petalog_get_latest_weight({"animalId":14})` | `{"measurement":null,"isOlderThan30Days":false}` |

V isti demonstraciji je Codex pred klicem `petalog_record_weight` prikazal
poziv za odobritev. Odobreni klic je vrnil meritev ID 6 za žival ID 14,
ponovno branje pa je potrdilo isti ID meritve. [Rezultati demonstracije](../docs/specs/003-petalog-mcp-server/demo-data.md#preverjen-zapis-meritve-v-codexu).

Potrjenih je 27 uspešnih MCP testov (`npm.cmd --prefix mcp-server test`) in
2 uspešna testa v ločenem zagonu stdio
(`npm.cmd --prefix mcp-server run test:stdio`).
