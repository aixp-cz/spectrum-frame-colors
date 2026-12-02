# Barva mezi snímky

Lokální laboratoř pro zkoumání časového míchání barev na ZX Spectrum 48K. Webová část je čistý HTML/CSS/JavaScript a nevyžaduje instalaci závislostí ani připojení k síti. Obrázky se zpracovávají v prohlížeči a z počítače se neodesílají.

## Spuštění laboratoře

V kořeni projektu spusťte:

```sh
python tools/serve.py
```

Otevřete adresu localhost vypsanou serverem. Server vybere volný lokální port a nastavuje správný MIME typ pro JavaScriptové moduly. Moduly a worker potřebují HTTP server; nepouštějte stránku přímo přes `file://`. Pro pevný port použijte například `python tools/serve.py --port 8765`.

## Ověření a reprodukce

Numerické a TAP testy:

```sh
node --test --test-isolation=none tests/*.test.mjs
python tests/test_serve.py
```

Reprodukovatelný benchmark vytvoří strojově čitelné výsledky v `artifacts/benchmarks/`:

```sh
python tools/render-results.py
node tools/benchmark.mjs
python tools/render-results.py
```

Ověření přehrávače vyžaduje lokální vývojový emulátor Z80. Závislost je uzamčená v `tools/emulator/package-lock.json`; runtime laboratoře ji nepoužívá:

```sh
npm ci --prefix tools/emulator --ignore-scripts --cache tools/emulator/.npm-cache
node tools/verify-player.mjs
```

Vstupní fotografie Earthrise je místní kopie zdrojového snímku Billa Anderse, NASA. Aplikace z ní při načtení udělá středový ořez 4:3 a zmenší jej pro náhled; benchmark používá samostatné převzorkování Pillow LANCZOS. Popis zdroje je v `artifacts/sources/README.md`.

Pro benchmark a render obrázků je navíc potřeba Pillow (zde ověřena verze 12.1.0); hotové obrázky a data jsou již přiložené. Testy byly spuštěny s Node 24.20.0 a Python 3.13. Laboratoř samotná tyto vývojové balíčky nepotřebuje, jen moderní prohlížeč a Python pro lokální HTTP server.

Závěry, naměřené hodnoty a rozsah ověření jsou v [REPORT.md](REPORT.md). Průběh rozhodování a opravy jsou v [JOURNAL.md](JOURNAL.md). Skutečná vizuální přejímka browserem ani test fyzického Spectra nejsou potvrzené; podrobnosti uvádí [VERIFICATION.md](research/VERIFICATION.md).

