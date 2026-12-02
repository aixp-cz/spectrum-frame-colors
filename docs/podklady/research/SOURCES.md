# Zdroje, model a původ tvrzení

Ověřeno 1. prosince 2026. Načteno přes webové nástroje; nevycházím jen z paměti modelu.

## Technické zdroje

1. [48K ZX Spectrum Technical Information — comp.sys.sinclair FAQ](https://www.worldofspectrum.net/faq/reference/48kreference.htm). Původní technický referenční text: paměť obrazovky, contention, synchronizace přerušení a ULA. Pro standardní 48K model uvádí 69 888 T na snímek, hodinový kmitočet 3,5 MHz a první contention v T=14 335 vzhledem k přerušení. Zmiňuje i odchylku jednoho taktu mezi některými stroji. Tyto údaje používáme pro konzervativní porovnání s koncem zápisu atributů.
2. [Zilog Z80 CPU User Manual](https://www.zilog.com/docs/z80/z80cpu_um.pdf). Primární dokumentace CPU, zejména instrukce LDI, LDIR, HALT, EI a IM 2. LDI trvá 16 T; opakovaná iterace LDIR 21 T, poslední 16 T. Důsledek pro 768 bajtů: rozvinutá kopie 12 288 T, LDIR 16 123 T. Režie řízení programu a přerušení se počítá samostatně.
3. [Claus Jahn — TAP/BLK format](https://worldofspectrum.net/zx-modules/fileformats/tapformat.html). Autorská dokumentace nástroje ZX-Modules: délkové prefixy TAP, standardní hlavičky, typy BASIC/CODE a XOR checksum. Výstup porovnáváme s touto strukturou, nikoli jen vlastním serializátorem.
4. [zxsp assembler documentation — TAP sources](https://k1.spdns.de/Develop/Projects/zxsp/Documentation/z15.htm). Autorská dokumentace emulátoru/assembleru: příklad tokenizovaného BASIC loaderu a vložené binární reprezentace čísel. Doplňková kontrola zaváděče.

## Co je naše explicitní aproximace

- Barevná paleta používá nominální sRGB úrovně 0, 205 a 255. Není to měření analogového video výstupu konkrétní ULA.
- sRGB linearizace a aritmetický průměr lineárních hodnot slouží jako transparentní model průměrného světelného výkonu. Nejde o psychofyzický model blikání nebo kalibraci CRT.
- Chyba a rozdíl snímků jsou nevážené čtvercové vzdálenosti v lineárním RGB. Čísla proto nelze zaměňovat za subjektivní kvalitu či práh bezpečně neviditelného blikání.
- Browser zobrazuje statický průměr. Případná přepínaná ukázka má jen ilustrační časování, omezené obnovovací frekvencí monitoru a plánováním browseru.
- Výsledek časového míchání je vázán na fyzický displej, adaptér a pozorovatele; nevyvozujeme, že každý reálný výstup vypadá jako modelový průměr.

## Předchozí techniky

Časové míchání barev Spectra a režimy označované jako GigaScreen existují dlouho. Experiment si nenárokuje objev takové techniky. Zkoumá přesně definovanou omezenou podmnožinu: jediná bitmapa a střídání atributů na standardním 48K stroji. Označení jednotlivých historických variant nemá jednotnou definici, proto vlastní nástroj nazýváme popisně.
5. [Sinclair ZX Spectrum BASIC Programming, chapter 16](https://www.worldofspectrum.net/ZXBasicManual/zxmanchap16.html) a [appendix C](https://www.worldofspectrum.net/ZXBasicManual/zxmanappc.html). Primární dobový manuál potvrzuje inkoust, papír a společný jas atributové buňky. Původní worldofspectrum.org někdy vrací chybu; používáme zrcadlo worldofspectrum.net.
6. [W3C CSS Color 4 — color conversion code](https://www.w3.org/TR/css-color-4/#color-conversion-code). Primární specifikace pro deklarovaný převod mezi kódovanými sRGB hodnotami a lineárními hodnotami. Je zdrojem matematické konvence pro moderní obrázek, nikoli charakteristiky původního analogového Spectra.

## Nezávislé CPU jádro použité při ověření

7. [z80-emulator — autorův zdroj v TRS-80 monorepu](https://github.com/lkesteloot/trs80/tree/master/packages/z80-emulator) a [publikovaný balíček](https://www.npmjs.com/package/z80-emulator). Pro běh výsledných bajtů byl použit balíček z80-emulator 2.3.0 se z80-base 2.0.1, oba MIT. Verze, zdrojové registry a integrity hashe jsou připnuté v tools/emulator/package-lock.json. Jde o vývojovou kontrolu, nikoli závislost lokální webové laboratoře. Balíčky již nejsou dále publikovány na npm, ale vybraná verze zůstává reprodukovatelným nezávislým kontrolním jádrem.

Naměřené časy v player-verification.json pocházejí z tohoto běhu. HAL nerealizuje aktivní ULA contention; doložený konec atributových zápisů leží ještě před intervalem, v němž by contention začal. Inicializační kopie obrazovky nemusí mít v tomto zjednodušeném HAL stejné časování jako skutečný stroj; podstatné je následné ustálené čekání na IRQ a kopie před aktivním obrazem. CPU verifier nespouští ROM zaváděč BASICu.

## Webové moduly a lokální server

8. [HTML Standard — scripting](https://html.spec.whatwg.org/dev/scripting.html). ES moduly musejí přijít s JavaScript MIME typem; samotný HTTP200 nestačí. Při kontrole skutečných odpovědí zdejší stock Python server posílal .mjs jako text/plain. [Python http.server](https://docs.python.org/3/library/http.server.html) dovoluje explicitní přepsání přípon v extensions_map. V tools/serve.py proto používáme text/javascript a ověřujeme skutečné HTTP odpovědi včetně Content-Type. Není zapotřebí měnit systémový registr nebo instalovat jiný server.
