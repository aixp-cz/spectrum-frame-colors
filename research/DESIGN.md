# Barva mezi snímky — návrh a plán

Autonomní experiment, 1. prosince 2026. Klíčové slovo: Sinclair ZX Spectrum.
Časové okno: 21:21–22:21 UTC (22:21–23:21 Praha).

## Rozhodnutí

Zvažované směry: rekonstrukce kazetového signálu; vizualizace ULA contention; optimalizace časově míchané barevnosti. Volím třetí: má ověřitelný matematický model, viditelný výsledek a lze jej převést do programu pro skutečný 48K stroj. Podobné časové režimy již existují; nebudeme tvrdit vynález nového režimu. V seznamu předchozích experimentů není stejné téma.

Uživatel prostřednictvím KICKOFF.md výslovně delegoval volbu směru, zakázal vyjasňovací otázky a nařídil delegaci vývoje menším modelům. Tato autorizace má přednost před schvalovacími kroky obecných skillů. Práce zůstává v tomto prázdném vyhrazeném adresáři, bez publikace a bez zásahu do cizích projektů. Git zatím nemá žádný commit; worktree by nepřinesl izolaci již existujícího projektu.

## Hypotéza a model

Obraz 256 × 192, společná jednobitová bitmapa, dvě nezávislé sady 32 × 24 atributů bez FLASH. Každý snímek dodržuje sdílený BRIGHT pro inkoust a papír v každé buňce. Model palety: nominální sRGB úrovně 0, 205, 255; časový průměr počítaný v linearizovaném sRGB. To je deklarovaný model, nikoli kalibrace konkrétního CRT či ULA.

Pro pixel t a dvě barvy a,b minimalizovat ||t − (a+b)/2||² + λ ||a−b||² v lineárním RGB. Pro buňku vybrat dvě legální časové barvy a pro každý pixel lepší z nich; to určí sdílenou bitmapu. Úplná enumerace všech dvojic atributů dává globální optimum každé buňky pro tento aditivní model. Deduplicitní reprezentace může odstranit pouze matematicky ekvivalentní kandidáty.

Srovnávat se samostatně optimálním statickým SCR. Reportovat chybu časového průměru, RMS rozdíl snímků, objektivní funkci a čas výpočtu. Neoznačovat model za model lidského vnímání. Přepnutí 50,08 snímků/s znamená periodu A/B přibližně 25,04 Hz.

## Výsledky

- Lokální, bez závislostí běžící laboratoř v docs/, český text, výchozí statické zobrazení průměru, samostatné A/B, detail buňky, volba λ, procedurální vzory i nahrání obrázku, SCR A/B a TAP export.
- Čisté JS jádro použitelné v Node i browseru, worker pro výpočet.
- TAP se zaváděčem BASIC a vlastním Z80 programem, bez přibalené ROM. Jedna bitmapa a dva atributové bloky. Výpis assembleru a měření časování.
- Reprodukovatelný benchmark, strojově čitelné výsledky, testy a nezávislé ověření proti enumeraci atributů.
- JOURNAL.md a závěrečný REPORT.md včetně neúspěchů a omezení.

### Tok experimentu

```mermaid
graph LR
  I["Obrázek nebo generátor"] --> O["Přesný optimalizátor buněk"]
  O --> S["Bitmapa a atributy A/B"]
  S --> V["Náhled a měření"]
  S --> T["SCR a TAP export"]
  T --> Z["Z80 přehrávač a ověření"]
```

## Plán s ověřovacími body

- [x] Jádro: nejprve testy pro adresování SCR, legální BRIGHT, přesnou rekonstrukci, nezávislý brute force malé buňky a statický limit. Pak implementace a měření rychlosti.
- [x] Přehrávač: nejprve test TAP checksum a délky, BASIC čísel a instrukčních/timingových invariantů. Pak generátor a samostatný instrukční běh; doložit rezervu do prvního fetch ULA.
- [x] Laboratoř: integrovat hotové kontrakty, zkontrolovat ovládání, import, export, responzivitu a nepřesné časování animace browseru.
- [x] Reprodukovat benchmark na více procedurálních motivech i nepříznivých případech. Hledat, zda lze pomocí λ zaručit určité mezní chování.
- [x] Nezávislá specifikační a následná kódová kontrola. Opravit doložené problémy, spustit celou verifikaci a sepsat report.

Vývoj je delegován menším modelům; hlavní agent se věnuje zdrojům, matematickému ověření, koordinaci a přejímce. Žádné publikování, nákupy ani cizí soubory.


Přejímka: numerika, přehrávač i rozhraní prošly oddělenou specifikační a kvalitativní kontrolou. Vizuální browser přejímka nebyla dostupná; byla provedena HTTP/MIME a API-contract kontrola a omezení je výslovně uvedeno v REPORT.md a VERIFICATION.md. Benchmark i nezávislé oracle kontroly jsou uložené a reprodukovatelné.

