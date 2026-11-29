---
name: add-api-endpoint
description: Uporabi pri dodajanju ali razširjanju REST končne točke v Express backendu Petaloga.
---

# Dodaj API končno točko

1. Preberi `AGENTS.md`, ustrezno uporabniško zgodbo v `docs/05-uporabniske-zgodbe.md` in relevantne ADR-je v `docs/adr/`. Poišči sorodno pot v `backend/src/app.ts` in `backend/src/modules/`. Pri novi funkcionalnosti sledi zaporedju `spec.md` → `plan.md` → `tasks.md` → implementacija → testi iz `AGENTS.md`. Določi metodo, polno pot, vloge, vhod in odzive.
2. Pot dodaj v ustrezno datoteko `*.routes.ts`. Uporabi obstoječa `requireAuth` in `requireRole` iz `backend/src/middleware/auth.ts`, kadar je pot zaščitena. Za nov usmerjevalnik preveri predpono in vrstni red registracije v `backend/src/app.ts`. Usmerjevalniki pod `/api/animals/:id` so nameščeni pred širšim usmerjevalnikom za živali. Po vzoru cepljenj uporabi `Router({ mergeParams: true })`, kadar potrebuješ parameter nadrejene poti.
3. V `*.controller.ts` razčleni uporabljene parametre, poizvedbo ali telo z ustrezno shemo Zod iz `*.schemas.ts`. Za pozitivni celoštevilski `id` uporabi `idParamSchema` iz `backend/src/lib/validation.ts`. Krmilnik naj pokliče storitev in vrne dogovorjeni status in obliko JSON. Pri zaščiteni poti posreduj `req.user`, kadar ga storitev potrebuje za preverjanje dostopa.
4. Poslovna pravila in dostop do podatkov umesti v `*.service.ts`. Uporabi skupni odjemalec iz `backend/src/lib/prisma.ts` in obstoječe funkcije za preverjanje dostopa do zapisa, kjer ustrezajo. Za pričakovane domenske napake uporabi `AppError` iz `backend/src/lib/errors.ts`. Napake Zod in `AppError` prepusti skupnemu `backend/src/middleware/errorHandler.ts`, ki oblikuje odziv.
5. Po vzoru modula `backend/src/modules/vaccinations/` dodaj ali posodobi teste sheme in storitve ob spremenjeni kodi. Pokrij uspeh in napake, ki jih določa pogodba, denimo neveljaven vhod, manjkajoč zapis ali zavrnjen dostop. Za postopek testiranja uporabi `write-tests`. Pred oddajo preglej `git diff` in izvedi preverjanja obeh delov iz `AGENTS.md`.

Upoštevaj omejitve iz `AGENTS.md`, zlasti zahtevo po izrecnem dovoljenju za spremembe migracij, produkcijske sheme, konfiguracije dostopa, okolja in CI/CD.
