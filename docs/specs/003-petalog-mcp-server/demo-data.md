# Demonstracijski podatki za Petalog MCP

Postopek uporabi iz korena repozitorija v PowerShellu, ko je potrjeno, da
lokalni projekt Docker Compose `petalog` uporablja razvojno bazo s
sintetičnimi podatki. Stanje preveri z `docker compose ps`. Skripta uporablja
`DATABASE_URL` iz vsebnika backenda in zahteva razvojno okolje ter naslov
`db:5432`.

| Zapis | Identifikator |
| --- | --- |
| Aktivni veterinarski račun | `mcp-demo-vet@petalog.test`, `VETERINARIAN` |
| Aktivni račun lastnika | `mcp-demo-owner@petalog.test`, `OWNER` |
| Žival demonstracijskega lastnika | Luna MCP Demo, pes, sintetični čip `999000000003008` |

Iz upravljalnika gesel vzemi dve različni, naključno ustvarjeni gesli. Uporabi
od 8 do 72 znakov ASCII brez prelomov vrstic. Maskirana vnosa spodaj nista
del zgodovine ukazov. Gesli se preneseta po standardnem vhodu in skripta ju
v vsebniku prejme prek okoljskih spremenljivk.

```powershell
function Invoke-PetalogDemoData([ValidateSet('--create', '--verify')][string]$Mode) {
    $vet = Read-Host 'Geslo demonstracijskega veterinarja' -AsSecureString
    $owner = Read-Host 'Geslo demonstracijskega lastnika' -AsSecureString
    try {
        @(
            [pscredential]::new('demo', $vet).GetNetworkCredential().Password
            [pscredential]::new('demo', $owner).GetNetworkCredential().Password
        ) | docker compose exec -T backend sh -c 'IFS= read -r PETALOG_DEMO_VET_PASSWORD && IFS= read -r PETALOG_DEMO_OWNER_PASSWORD && cr=$(printf "\r") && export PETALOG_DEMO_VET_PASSWORD=${PETALOG_DEMO_VET_PASSWORD%$cr} PETALOG_DEMO_OWNER_PASSWORD=${PETALOG_DEMO_OWNER_PASSWORD%$cr} && exec ./node_modules/.bin/tsx prisma/mcp-demo.ts $1' demo $Mode
    } finally {
        $vet.Dispose()
        $owner.Dispose()
    }
}
```

Po odobritvi zapisa zaženi `Invoke-PetalogDemoData --create`. Pri prvem
uspešnem zagonu skripta vrne stanje `ustvarjeno` ter `vetId`, `ownerId` in
`animalId`. Veterinarski naslov in `animalId` uporabi pri nastavitvi MCP pred
demonstracijo.

Z istima gesloma zaženi `Invoke-PetalogDemoData --verify`. Pričakuj stanje
`preverjeno` in iste tri ID-je. Enak rezultat da ponovni `--create` z istima
gesloma. Preverjanje primerja gesli z zgoščenima vrednostma bcrypt ter preveri
imena, aktivnost, vlogi in lastništvo. Izpis vsebuje samo stanje in ID-je.

Pri pregledu skripte preveri, da so edini zapisovalni klici dva `user.create`
in en `animal.create`. Izvedejo se v eni transakciji, ko sta oba naslova in
čip prosti. Delni komplet, neujemanje ali konflikt enoličnosti ustavi zagon.
Pri tem lahko PostgreSQL porabi zaporedne ID-je tudi ob razveljavitvi transakcije.
Za dodatno preverjanje v mirujoči lokalni bazi primerjaj število vrstic v
`User` in `Animal` pred in po zagonu. Pri prvem uspešnem zagonu je pričakovana
razlika +2 in +1, pri ponovitvi ali preverjanju pa 0 in 0. Za primerjavo tudi
po vsebini zaženi spodnji poizvedbi v lokalnem odjemalcu PostgreSQL pred prvim
zapisom in po njem. Po zapisu zamenjaj `0, 0` z vrnjenima ID-jema računov
in `0` z vrnjenim ID-jem živali. Število in prstni odtis preostalih vrstic
morata biti enaka. Poizvedbi vrneta samo število in skupni prstni odtis.

```sql
SELECT count(*), md5(coalesce(string_agg(md5(to_jsonb(u)::text), '' ORDER BY u.id), ''))
FROM "User" u WHERE u.id NOT IN (0, 0);

SELECT count(*), md5(coalesce(string_agg(md5(to_jsonb(a)::text), '' ORDER BY a.id), ''))
FROM "Animal" a WHERE a.id <> 0;
```

## Enkratna ponastavitev gesel za računa 8 in 9

V lokalnem PowerShellu iz korena repozitorija preveri, da `docker context show`
kaže na lokalni Docker in da `docker compose ps` prikaže delujoča vsebnika
`backend` in `db` za projekt `petalog`. Nato v isto sejo prilepi funkcijo
in zaženi `Reset-PetalogDemoPasswords`. Vnesi dve različni novi gesli z
8 do 72 natisljivimi znaki ASCII. Funkcija ju iz maskiranega vnosa pošlje
prek standardnega vhoda. Po uspešnem zapisu uporabi isti vnos za `--verify`.

```powershell
function Reset-PetalogDemoPasswords {
    $OutputEncoding = [System.Text.Encoding]::ASCII
    $vet = $null
    $owner = $null
    $passwords = $null
    try {
        $vet = Read-Host 'Novo geslo demonstracijskega veterinarja' -AsSecureString
        $owner = Read-Host 'Novo geslo demonstracijskega lastnika' -AsSecureString
        $passwords = @(
            [pscredential]::new('demo', $vet).GetNetworkCredential().Password
            [pscredential]::new('demo', $owner).GetNetworkCredential().Password
        )
        if ($passwords[0] -cnotmatch '^[\x20-\x7E]{8,72}\z' -or
            $passwords[1] -cnotmatch '^[\x20-\x7E]{8,72}\z' -or
            $passwords[0] -ceq $passwords[1]) {
            throw 'Vnesi dve razlicni gesli z 8 do 72 natisljivimi znaki ASCII.'
        }

        $run = 'IFS= read -r PETALOG_DEMO_VET_PASSWORD &&
            IFS= read -r PETALOG_DEMO_OWNER_PASSWORD &&
            cr=$(printf ''\r'') &&
            PETALOG_DEMO_VET_PASSWORD=${PETALOG_DEMO_VET_PASSWORD%$cr} &&
            PETALOG_DEMO_OWNER_PASSWORD=${PETALOG_DEMO_OWNER_PASSWORD%$cr} &&
            export PETALOG_DEMO_VET_PASSWORD PETALOG_DEMO_OWNER_PASSWORD &&
            exec ./node_modules/.bin/tsx $1 $2' -replace "`r", ''
        $passwords | docker compose exec -T backend sh -c $run demo prisma/mcp-demo-reset-passwords.ts
        if ($LASTEXITCODE -ne 0) { throw 'Ponastavitev ni uspela.' }

        $passwords | docker compose exec -T backend sh -c $run demo prisma/mcp-demo.ts --verify
        if ($LASTEXITCODE -ne 0) { throw 'Ponastavitev je uspela, preverjanje pa ni uspelo.' }
    } finally {
        if ($null -ne $passwords) { [Array]::Clear($passwords, 0, $passwords.Length) }
        if ($null -ne $vet) { $vet.Dispose() }
        if ($null -ne $owner) { $owner.Dispose() }
    }
}
```

Pričakuj izpisa `ponastavljeno` in `preverjeno`, oba z `vetId: 8`,
`ownerId: 9` in `animalId: 14`. Če odpove le preverjanje, lahko isti gesli
ponovno preveriš z `Invoke-PetalogDemoData --verify` iz zgornjega postopka.

## Povezava med demonstracijo

Projektna registracija Codex zažene `mcp-server/dist/index.js` po relativni
poti iz korena repozitorija brez nastavitve `cwd`. V privzeti seji sta
na voljo obe bralni orodji Petalog, zapisovalno orodje je onemogočeno,
Playwright pa ostane povezan.

Demonstracija z dejanskim lokalnim backendom je za zagon uporabila poseben
zaganjalnik. Prenos okoljskih spremenljivk prek `env_vars` ostaja predmet
[preizkusa s sintetičnim API-jem](codex-approval-check.md).

## Preverjena bralna klica v Codexu

Oba klica sta uspela prek povezave Codex MCP z dejanskim Petalog backendom.

### Iskanje živali

`petalog_search_animals({"query":"Luna MCP Demo"})`

```json
{
  "animals": [
    { "id": 14, "name": "Luna MCP Demo", "species": "DOG", "breed": null }
  ]
}
```

### Branje zadnje meritve pred zapisom

`petalog_get_latest_weight({"animalId":14})`

```json
{
  "measurement": null,
  "isOlderThan30Days": false
}
```

## Preverjen zapis meritve v Codexu

Codex je pred izvedbo klica za testno žival Luna MCP Demo v lokalni razvojni bazi prikazal zahtevo za odobritev. Uporabnik je operacijo odobril.

`petalog_record_weight({"animalId":14,"weightKg":"12.30","measuredOn":"2026-12-08"})`

```json
{
  "measurement": {
    "id": 6,
    "weightKg": "12.30",
    "measuredOn": "2026-12-08"
  }
}
```

Ponovni klic `petalog_get_latest_weight({"animalId":14})` je potrdil ID 6, težo 12.30 kg in datum 2026-12-08.

```json
{
  "measurement": {
    "id": 6,
    "weightKg": "12.30",
    "measuredOn": "2026-12-08"
  },
  "isOlderThan30Days": false
}
```
