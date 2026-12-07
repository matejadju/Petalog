---
name: write-tests
description: Uporabi pri dodajanju ali posodabljanju Vitest testov za frontend ali backend Petaloga in pri preverjanju njihove pokritosti.
---

# Napiši in preveri teste

1. Preberi `AGENTS.md`, kodo in najbližje obstoječe teste. Na frontendu je `frontend/src/lib/mvp.test.ts` vzorec za testiranje shem in pomožnih funkcij. Na backendu so `*.test.ts` ob modulih, pomožnih funkcijah in vmesni programski opremi. Za validacijo in storitve poglej `vaccinations.schemas.test.ts` in `vaccinations.service.test.ts` v `backend/src/modules/vaccinations/`.
2. Uporabi obstoječi Vitest in po potrebi razširi sorodno datoteko `*.test.ts`. Na frontendu preverjaj rezultate funkcij in shem, kot to počne `mvp.test.ts`. Obstoječa nastavitev nima pripravljenega okolja DOM. Na backendu za sheme preveri rezultat `safeParse` in po potrebi poti polj z napakami. Pri storitvah, ki potrebujejo Prisma, uporabi vzorec `vi.mock` in `vi.mocked` za skupni odjemalec ter ponastavi mocke med primeri. Pri testih, odvisnih od časa, nastavi fiksen čas in po testu obnovi dejanske časovnike.
3. Iz pogodbe izpelji običajen primer in relevantne robne primere. Glede na spremembo preveri manjkajoč ali neveljaven vhod, mejne vrednosti, prazen rezultat, neobstoječ zapis ali dostop drugega lastnika. Pri regresiji preveri, da test zazna prvotno napako. Pri zavrnjenem zapisu po potrebi preveri tudi, da se zapisovanje ni izvedlo.
4. Za hiter pregled zaženi `npm run test -- <pot-do-testa>` iz `frontend/` ali `backend/`. Za zaključno preverjanje iz korena repozitorija zaženi vsak sklop ločeno.

**Frontend**

```powershell
cd frontend
npm run lint
npm run build
npm run test:coverage
```

**Backend**

```powershell
cd backend
npx prisma generate
npm run lint
npm run build
npm run test:coverage
```

Na frontendu pokritost zažene skripta v `frontend/package.json` ob obstoječi nastavitvi v `frontend/vite.config.ts`. Frontend poročilo V8 v trenutni nastavitvi zajame datoteke, ki jih naložijo testi. Odstotkov ne predstavljaj kot pokritost vseh komponent. Vedenje komponent, preverjeno s Playwrightom, zabeleži posebej. Na backendu `backend/vitest.config.ts` določa V8, vključuje `src/**/*.ts`, izključi teste in deklaracije ter pripravi besedilno, HTML in LCOV poročilo. Preglej nepokrite vrstice in veje v spremenjeni kodi ter dodaj primere za manjkajoče vedenje. Preglej `git diff` in poročaj o rezultatih lintanja, gradnje in testov za oba dela, izmerjeni pokritosti in morebitnih omejitvah. Upoštevaj omejitve iz `AGENTS.md`.

V Windows peskovniku Petaloga se lahko Node ali esbuild ustavi pri dostopu do korena pogona (EPERM pri lstat C:\ oziroma Access is denied ob nalaganju vite.config.ts). To je napaka zagona orodja. Pri odobrenem ponovnem zagonu uporabi iste skripte in poročaj o njihovem dejanskem izidu.
