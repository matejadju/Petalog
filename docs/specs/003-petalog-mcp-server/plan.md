# Petalog MCP – Tehnični načrt

Načrt izhaja iz [specifikacije](spec.md), [US-18](../002-sledenje-tezi-in-kalkulator-odmerka/spec.md) in [ADR o prijavnem piškotku](../../adr/0007-jwt-v-httponly-piskotku.md).

## Paketi in zagon

Začetna izbira je `@modelcontextprotocol/server@2.4.0`, Zod 4 in razvojni `@modelcontextprotocol/client@2.4.0`, TypeScript, tipi Node in Vitest. Pred pisanjem orodij z dejansko nameščenimi paketi preveri `npm ls`, metapodatke `engines`, odvisnosti, zaklenjene različice in ESM importe v Node.js. Preveri `McpServer`, `serveStdio` iz `@modelcontextprotocol/server/stdio`, `Client`, `StdioClientTransport` iz `@modelcontextprotocol/client/stdio` in Zod. Nato zgradi in zaženi minimalni stdio preizkus. [Uradni SDK v2](https://github.com/modelcontextprotocol/typescript-sdk) · [Vodnik za stdio](https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio)

`src/index.ts` zažene `serveStdio(() => createServer())`. `src/server.ts` ustvari `McpServer`, registrira orodja z `registerTool` in Zod shemami ter vir z `registerResource`. Uporabi privzeto pogajanje revizije protokola in preveri povezavo z dejanskim Codexom. V `src/config.ts` je validacija okolja. `src/petalog-client.ts` upravlja HTTP in sejo. `src/tools/` in `src/resources/` hranita pogodbe MCP. `test/` vsebuje avtomatizirana preverjanja. `README.md` dokumentira zagon, registracijo in demonstracijo.

## HTTP in stanje zapisa

- Dovoljeni izvor za demonstracijo določi pred priklopom, predvidoma `http://127.0.0.1:3000`. URL validiraj pred prijavo in zahtevaj ujemanje z izrecnim seznamom dovoljenih loopback izvorov. Zavrni uporabniško ime ali geslo v URL-ju, nepričakovano pot, poizvedbo in fragment. Poti sestavi iz fiksnih predlog, iskalni parameter prek `URLSearchParams`. Vsi zahtevki imajo rok in `redirect: "error"`. Pri lokalnem nadomestku dovoli dinamična vrata samo prek vbrizgane testne konfiguracije.
- `POST /api/auth/login` sprejme `email` in `password`. Preveri odgovor in vlogo ter iz glave `Set-Cookie` prevzemi samo piškotek `token`. Pošiljaj ga samo istemu izvoru. `GET /api/auth/me` preveri identiteto in vlogo pred demonstracijo. Po `401` zavrzi piškotek. Naslednji uporabniški klic lahko začne novo prijavo. Obdelava napak naj ne izpiše surovih glav, teles zahtevkov ali nastavitev okolja.
- Pred pošiljanjem `POST` sinhrono rezerviraj normalizirano kombinacijo ID-ja, datuma in teže, tako da tudi vzporedna klica vidita isto rezervacijo. Za potrjen zapis hrani rezultat v pomnilniku, pri ponovitvi vrni obstoječi rezultat. Pri negotovem izidu zadrži rezervacijo in vrni stanje neznanega izida. Sprosti jo samo pri zanesljivo zavrnjenem zahtevku. Zanesljivo zavrnitev in negotov izid loči tudi ob prekinitvi povezave ali nepričakovanem odzivu po oddaji.

## Registracija in potrditev zapisa

Rezervacija in preprečevanje podvojenega zapisa veljata le v pomnilniku posameznega procesa MCP. Ob ponovnem zagonu se rezervacije izgubijo, zato po negotovem izidu pred novim poskusom preveri dejansko stanje meritev.

Preverjena [shema izdaje Codex 0.172.0](https://raw.githubusercontent.com/openai/codex/rust-v0.172.0/codex-rs/core/config.schema.json) določa `McpServerToolConfig.approval_mode` prek `AppToolApproval`, katerega dovoljene vrednosti vključujejo `prompt`. Pri kasnejši registraciji dodaj `[mcp_servers.petalog]` z ukazom `node`, argumentom `mcp-server/dist/index.js` in `env_vars` z imeni štirih spremenljivk. V `[mcp_servers.petalog.tools.petalog_record_weight]` nastavi `approval_mode = "prompt"`. Projekt že določa `approvals_reviewer = "user"`. Ohraniti je treba trenutno lokalno tabelo Playwright. Bralni orodji označi z `readOnlyHint: true`, zapisovalno z `readOnlyHint: false`.

Podpora v shemi je preverjena, vedenje nameščenega gostitelja še čaka na poskus. V novi seji proti nadomestnemu API-ju preveri, da Codex pokaže konkretne argumente, da zavrnitev ne pošlje POST in da potrditev pošlje en POST. MCP ne sprejema potrditve kot parametra, ki ga nastavi agent. Če poziv v nameščenem gostitelju ni uveljavljen, naj bo zapisovalno orodje onemogočeno do potrjenega načina odobritve.

## Testiranje in demonstracija

Zapis v lokalno bazo dovoli šele po uspešnem preizkusu potrditve in zavrnitve v nameščeni različici Codexa proti nadomestnemu API-ju.

1. **Enotsko** preveri okolje, dovoljeni izvor, ID, decimalne meje in veljaven datum ob meji dneva ambulante.
2. **HTTP** z lokalnim nadomestkom preveri piškotek, kodiranje poizvedbe, statuse, omrežne napake, prekoračitev roka in preusmeritve. Štej POST pri uspehu, sočasnih ponovitvah, zavrnitvah in negotovem izidu.
3. **MCP** preveri imena, vhodne sheme, strukturirane rezultate, oznake orodij, filtriranje rezultata iskanja in statični vir brez HTTP klica.
4. **Stdio** z uradnim odjemalcem zaženi zgrajeni proces, preveri pogajanje, `tools/list`, `tools/call`, `resources/list` in `resources/read` ter protokolarno čist stdout.
5. **Codex** po potrditvi lokalnega API-ja in izolirane sintetične baze uporabi namenski veterinarski račun ter namensko žival, po možnosti brez meritev. Prek `/mcp` preveri Petalog in Playwright. Uporabi iskanje, pokaži ID, težo in datum za izrecno odobritev, zapiši eno meritev in preberi zadnjo. Primerjaj ID meritve, datum in težo obeh odgovorov. Dokaz shrani brez poverilnic in sejnih podatkov.
