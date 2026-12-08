# Preverjanje odobritve zapisa v Codexu

Nameščeni `codex-cli 0.174.0` prebere projektno registracijo Petalog in Playwright. [Shema različice 0.174.0](https://raw.githubusercontent.com/openai/codex/rust-v0.174.0/codex-rs/core/config.schema.json) podpira `McpServerToolConfig.approval_mode` z vrednostjo `prompt`. Zagon strežnika v novi interaktivni seji in prikaz potrditvenega poziva zahtevata spodnji praktični preizkus. V projektni konfiguraciji `disabled_tools` privzeto izključi zapis.

## Priprava v običajnem PowerShellu

Uporabi sveže okno PowerShella v korenu zaupanja vrednega repozitorija. Pred zagonom sprosti vrata 3000, če na njih teče Petalog backend. Če nadomestek teh vrat ne more zasesti, prekini postopek pred zagonom Codexa.

```powershell
Push-Location mcp-server
npm.cmd run build
$buildStatus = $LASTEXITCODE
Pop-Location
if ($buildStatus -ne 0) { throw 'Gradnja MCP ni uspela.' }

codex.cmd --version
codex.cmd mcp get petalog
codex.cmd mcp get playwright

$env:PETALOG_API_URL = 'http://127.0.0.1:3000'
$env:PETALOG_MCP_EMAIL = 'approval-' + [guid]::NewGuid().ToString('N') + '@example.invalid'
$env:PETALOG_MCP_PASSWORD = [guid]::NewGuid().ToString('N')
$env:PETALOG_DEMO_ANIMAL_ID = '42'
$mockPath = (Resolve-Path .\mcp-server\scripts\approval-mock.mjs).Path
$nodePath = (Get-Command node.exe).Source
$mockJob = Start-Job -ArgumentList $nodePath, $mockPath -ScriptBlock {
    param($node, $script)
    & $node $script
}
```

Izvedi `Receive-Job $mockJob -Keep`. Nadaljuj šele, ko izpis vsebuje `APPROVAL_MOCK_READY POST_COUNT=0` in je stanje opravila `Running`. Nadomestek posluša izključno na `127.0.0.1:3000` ter hrani podatke samo v pomnilniku.

## Interaktivni preizkus

1. Zaženi `codex.cmd` iz korena projekta in odpri `/mcp`. Preveri, da sta dosegljiva Petalog in Playwright ter da Petalog ponuja obe bralni orodji in vir `petalog://model/weight-measurements`. Pisanje naj bo v tej seji skrito. Zahtevaj branje vira in klic `petalog_search_animals` z `query: "Sintetična žival"`. Brez dodatnega poziva pričakuj žival `id: 42`. Izstopi iz seje in preveri `Receive-Job $mockJob -Keep`. `SYNTHETIC_LOGIN=OK` potrdi, da je proces prejel sintetične prijavne podatke in zadel nadomestek.
2. Dokler isti nadomestek teče, zaženi `codex.cmd -c 'mcp_servers.petalog.disabled_tools=[]'`. To je preglasitev za eno sejo. V `/mcp` preveri še `petalog_record_weight`. Zahtevaj samo en klic tega orodja z argumenti `animalId: 42`, `weightKg: "12.30"` in `measuredOn: "2024-01-01"`.
3. Pred odobritvijo preveri, da Codex zahteva odobritev za konkretno orodje in pokaže vse tri argumente. Prvi poziv zavrni. Zapri sejo in z `Receive-Job $mockJob -Keep` potrdi, da še vedno obstaja samo začetni `POST_COUNT=0`. Če poziva ni ali zapis prispe ob zavrnitvi, preizkus ustavi.
4. Ponovno zaženi sejo z isto enkratno preglasitvijo in zahtevaj isti klic. Po pregledu argumentov odobri samo ta klic. Izstopi in preveri, da `Receive-Job $mockJob -Keep` pokaže natanko eno vrstico `POST_COUNT=1` in nobene višje vrednosti. MCP odgovor mora vsebovati meritev z ID-jem 71. V dokaz zabeleži različico Codexa, uporabljene argumente in število POST zahtevkov. Izpusti prijavne podatke in piškotek.

Ob koncu zapri preizkusno sejo, izvedi `Stop-Job $mockJob` in zapri namensko okno PowerShella. Projektna nastavitev zapisa ostane izključena, dokler rezultata obeh potrditvenih preizkusov nista pregledana.
