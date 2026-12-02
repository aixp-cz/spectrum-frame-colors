# Mapa závěrečného ověření

Ověřeno 1. prosince 2026 v pracovním okně 21:21–22:21 UTC. Rozlišujeme matematický model, binární formát, instrukční běh a skutečný fyzický výstup.

| Tvrzení | Podklad a výsledek |
| --- | --- |
| SCR používá správné prokládání řádků | ruční adresy, bijekce 6144 bajtů a dekódování v core.test.mjs |
| Úplná optimalizace buněk je správná pro deklarovaný model | nezávislá raw-attribute enumerace 18 buněk, max. odchylka 2.78e-17; samostatný přepočet bitmapy/atributů |
| λ ≥ 1/4 dovoluje statické optimum | bias/variance identita v MATHEMATICS.md, nezávislý statický oracle včetně velkýchλ |
| Model má 102 odlišných průměrných barev | kombinatorický rozklad i nezávislá enumerace27/64/27 a jejich sjednocení |
| A/B sdílí bitmapu a dodržují BRIGHT | dekódování SCR proti skutečným frame bufferům, nezávislý oracle |
| TAP má standardní strukturu a správná čísla | délky, XOR, BASIC tokeny, nezávislé dekódování skrytých integerů, hlavička CODE 8000h/8000h |
| Z80 zkopíruje atributy včas | publikovaný z80-emulator 2.3.0, šest po sobě jdoucích IRQ kopií, poslední zápisy T=12367–12369<14335 |
| Vstupy a váhaλse promítají do obrazu a workeru | Node integrační test skutečného worker handleru a structuredClone s transfery, platné i chybné RGB |
| Rozhraní správně propojuje výsledky a exporty | API smoke se skutečným app modulem a náhradními DOM/Canvas/Worker objekty; RGBA, inspektor, fáze, exporty, generace asynchronních odpovědí |
| HTTP moduly se posílají s platným MIME | skutečné HTTP požadavky na 11 cest, všechny 200, .mjs=text/javascript; Python server integrační test |
| Chování není specifické pro jeden obraz | čtyři obrazy, pět časových vah a statické základy; 24 měření, všechny invarianty prošly |
| Prohození fází zachová pixelový model | výpočet nad skutečnými A/B SCR, beze změny průměru/MSE/RMS; měřen jiný globálníΔY |

Aktuální základní testy: **16/16 Node testů**, **1/1 Python integrační test**. Příkazy:

```powershell
npm test
python tests/test_serve.py
node artifacts/core-audit-run.mjs
node artifacts/ui-contract-check.mjs
node tools/verify-player.mjs
```

Doklady: [core-audit.json](artifacts/core-audit.json), [CORE-AUDIT.md](research/CORE-AUDIT.md), [UI-AUDIT.md](research/UI-AUDIT.md), [player-verification.json](artifacts/player-verification.json), [http-checks-final.csv](artifacts/http-checks-final.csv), [benchmark](artifacts/benchmarks/README.md).

**Nepotvrzené úrovně:** skutečné vykreslení a ovládání browseru, jeho image dekodér a reálné plánování Web Workeru, úplný boot TAP přes ROM v plném Spectrum emulátoru, fyzické 48K/CRT a lidské vnímání blikání. Dostupné browser nástroje nefungovaly, resp. nativní povolení vypršelo. Náhradní API objekty nejsou důkazem vizuálního vzhledu. CPU verifier nemodeluje ULA contention; po ustálení končí všechny zkoumané atributové zápisy před jeho začátkem. Jednorázová inicializace může mít na fyzickém stroji jiné časování.

Zprávy implementátorů byly kontrolovány čtením souborů a spuštěním výše uvedených příkazů. První zelené TAP testy neopravňovaly k předání: obsahovaly stejnou chybnou číselnou reprezentaci jako serializer. Stejně tak první HTTP 200 neprokazovalo použitelné moduly při Content-Type:text/plain. Obě chyby jsou opravené a původní vadný HTTP záznam zůstal jako důkaz v http-checks.csv.

Dodatečné vyvažování fází: [PHASE-BALANCE.md](research/PHASE-BALANCE.md) a [phase-balance.json](artifacts/phase-balance.json). Greedy heuristika prohodila 58 buněk a snížila globální |ΔY| na 3.655e-6; přesně zachovala bitmapu, modelový průměr a pixelové metriky. Hlavní agent spustil verifier a zkontroloval jeho výstup. Ani tato kontrola není důkazem příjemnějšího blikání nebo optimálního rozdělení fází.

