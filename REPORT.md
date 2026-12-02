# Barva mezi snímky

Autonomní experiment s klíčovým slovem **Sinclair ZX Spectrum**, 1. prosince 2026. Pracovní okno podle KICKOFF.md: 21:21–22:21 UTC, tedy 22:21–23:21 v Praze.

Vybral jsem si otázku: **kolik chyby obrazu lze odstranit střídáním dvou sad atributů, když bitmapa zůstane jediná, a co za to zaplatíme rozdílem jednotlivých snímků?** Vznikla lokální interaktivní laboratoř, úplný optimalizátor zvoleného modelu, exporty SCR/TAP pro 48K a reprodukovatelné měření. Nejzajímavější výsledek není samotná širší paleta: prohozením fází lze zachovat všechny pixelové metriky a přitom výrazně změnit kolísání celoplošného jasu.

Spuštění z tohoto adresáře:

```powershell
python tools/serve.py
```

Otevřete URL vypsanou serverem. Vybere volný port, obsluhuje pouze localhost a nastavuje správné MIME typy pro moduly. Podrobnosti jsou v [README.md](README.md). Přímé otevření HTML přes file:// není podporovaný způsob běhu.

Tento směr jsem zvolil ze tří možností: rekonstrukce kazetového signálu, vizualizace časování ULA a optimalizace časového míchání barev. Poslední možnost umožnila spojit matematický důkaz, viditelný obraz a skutečný program Z80. Prošel jsem anotace předchozích experimentů v sousedním katalogu; stejné téma tam nebylo. Časové míchání barev na Spectru je známé a netvrdím, že jsem vynalezl nový historický režim. Vývoj prováděli subagenti s modelem gpt-6-luna; hlavní agent určoval model, ověřoval zdroje, četl výsledný kód a přebíral opravy.

Obraz má 256×192 pixelů, bitmapu 6144 bajtů a dvě atributové roviny po 768 bajtech. Každý snímek samostatně dodržuje dvě barvy a společný BRIGHT v každé buňce 8×8. FLASH se nepoužívá. Nominální úrovně palety jsou sRGB 205/255; po linearizaci se hledá minimum `MSE časového průměru + λ × MSE rozdílu A/B`. Jde o transparentní numerický model, nikoli kalibraci ULA/CRT nebo model lidského vnímání. Náhled průměru se teprve na konci kóduje zpět do sRGB.

Úplná ekvivalentní enumerace má 2836 dvojic časového inkoustu a papíru na buňku. Sdílená bitmapa se vybere pro každý pixel podle menší ceny. Model nabízí 102 různých průměrných RGB barev napříč obrazem, ale stále jen dvě v jedné buňce. Implementace používá double a toleranci 1e-14 pro numerické shody; slovo přesný označuje úplné prohledání modelu v této toleranci. Odvození je v [MATHEMATICS.md](research/MATHEMATICS.md).

Z identity `E(průměr) + D/4 = (E(A)+E(B))/2` plyne, že při λ ≥ 1/4 vždy existuje optimální statické řešení. Oba jednotlivé snímky totiž musejí být legálními statickými obrazy. Tento bod slouží jako matematická mez i kontrola implementace; při λ = 0,25 optimalizátor vrací nulový rozdíl snímků.

Pro čtyři vstupy bylo změřeno statické optimum a pět vah λ. Následující tabulka uvádí λ = 0,02; chyba i rozdíl jsou normalizované na kanál v lineárním RGB.

| Vstup | Statická MSE | MSE průměru A/B | Snížení MSE | RMS rozdílu A/B |
| --- | ---: | ---: | ---: | ---: |
| RGB gradient | 0,02896330 | 0,00667082 | 76,97 % | 0,4356 |
| Syntetický západ slunce | 0,01682159 | 0,00784836 | 53,34 % | 0,2986 |
| Šum s pevným seedem | 0,08741186 | 0,06295720 | 27,98 % | 0,4906 |
| Earthrise, NASA/Bill Anders | 0,00752833 | 0,00078858 | 89,53 % | 0,2083 |

**Snížení MSE o 89,53 % neznamená obraz o 89,53 % hezčí.** Jednotlivé snímky se mohou značně lišit, jemné textury mohou zaniknout a běžný monitor, CRT nebo adaptér nemusí ukázat náš idealizovaný průměr. Fotografický vstup je přesně popsaný středový ořez a Pillow LANCZOS zmenšení na 256×192. Procedurální benchmarkové motivy mají vlastní publikované formule; nejsou totožné s předvolbami aplikace. Browser také může fotografii převzorkovat jinak. V aplikaci proto vidíte aktuálně vypočtená čísla, zatímco tabulka patří uloženým benchmarkovým vstupům.

![Earthrise při lambda 0,02: vstup, statický SCR, modelový časový průměr, snímek A a snímek B.](docs/assets/comparison.png)

[Graf kompromisu](docs/assets/frontier.svg), [plná data JSON](artifacts/benchmarks/results.json), [CSV](artifacts/benchmarks/metrics.csv) a [reprodukční postup](artifacts/benchmarks/README.md) jsou součástí výsledku. Všech 24 konfigurací splnilo kontrolu monotónnosti: s rostoucí λ neklesá chyba a neroste rozdíl snímků. Při λ = 0 není chyba horší než statická a při λ = 0,25 je výsledek statický. Jednorázové časy pro λ = 0,02 byly přibližně 335 ms, 338 ms, 1188 ms a 567 ms na i7-11700F / Node 24; nejde o měření výkonu prohlížeče ani statistickou studii rychlosti.

Fázový doplněk prohodí A/B v každé druhé buňce. U Earthrise zůstal modelový průměr přesně stejný, MSE 0,00078857895 i pixelové RMS 0,2083276002 se nezměnily. Absolutní rozdíl celoplošného průměru lineárního jasu `Y = 0.2126 R + 0.7152 G + 0.0722 B` však klesl z 0,06643165 na 0,00379082, tedy asi o 94,3 %. Je to důkaz slepého místa aditivní pixelové metriky. Není to důkaz, že šachovnicová varianta nebliká nebo je pro člověka příjemná. Další rozbor je v [PHASE.md](research/PHASE.md).
V posledním navazujícím pokusu jsem nechal fáze rozdělit jednoduchou greedy heuristikou podle příspěvku jednotlivých buněk k celoplošnému jasu. Prohodila 58 z 768 buněk a absolutní globální rozdíl snížila až na **0,000003655**, opět beze změny bitmapy, časového průměru, MSE nebo pixelového RMS. Tato volba není dokázaným optimem a může zhoršit prostorové uspořádání změn či barevné kolísání. Podrobnosti jsou v [PHASE-BALANCE.md](research/PHASE-BALANCE.md), reprodukce v [phase-balance-run.mjs](artifacts/phase-balance-run.mjs) a výstup v [phase-balanced.tap](artifacts/phase-balanced.tap). To je samostatná experimentální varianta; aplikace nabízí jednoduché šachovnicové prohození.

Program pro 48K používá vlastní IM 2 obsluhu a 768 rozvinutých instrukcí LDI. Celá kopie stojí 12288 taktů plus režie; běžné LDIR by pro stejný úkol bylo příliš pomalé na zápis celé atributové roviny před aktivním obrazem. V nezávislém publikovaném `z80-emulator@2.3.0` proběhlo šest IRQ kopií A/B/A/B/A/B. Pokaždé se zapsalo 768 bajtů na 5800h–5AFFh, BC skončilo nulou a bitmapa zůstala zachována. Poslední zápisy vyšly na T = 12367–12369 proti první contention T = 14335. Teoretická konzervativní mez je 12371. [Záznam ověření](artifacts/player-verification.json) a [assemblerový výpis](research/player.asm) jsou přiloženy. Tato kontrola spouští skutečné výsledné bajty od 8000h, ale nezahrnuje boot přes Spectrum ROM ani fyzický stroj. Přehrávač končí resetem, ne návratem do BASICu.

Připravené soubory zahrnují [Earthrise TAP při λ = 0,02](artifacts/benchmarks/photo/player.tap), [stejný obraz se šachovnicovou fází](artifacts/benchmarks/photo/checkerboard-phase.tap) a [variantu bez penalizace](artifacts/benchmarks/photo/lambda-0-player.tap). TAP má 11017 bajtů a standardní BASIC/CODE bloky; SCR A/B mají 6912 bajtů a totožnou bitmapovou část. Runtime laboratoře nepotřebuje žádné knihovny ani síť. Cizí Z80 balíčky jsou připnuté pouze pro vývojové ověření; ROM se nepřibaluje.

Ověření proběhlo na několika úrovních: 16 Node testů pro numeriku, binární formáty, předvolby a přenos dat workerem; test skutečných HTTP MIME odpovědí; nezávislá raw-attribute enumerace 18 buněk včetně mezních případů; kontrola CPU a úplný obrazový benchmark. Maximum odchylky optimalizátoru od nezávislé enumerace bylo 2,78×10^-17. API smoke nad náhradními DOM/Canvas objekty kontroluje propojení rozhraní, nejde o vykreslení skutečným prohlížečem. Vizuální přejímka browserem zůstala nedostupná: browser host nefungoval a nativní přístup do Chrome skončil vypršením schvalovacího dialogu. Kontrola vzhledu a skutečného importního dialogu proto není potvrzena. Přesný rozsah je v [VERIFICATION.md](research/VERIFICATION.md).

Několik prvních postupů nefungovalo. Hrubá enumerace počítala obraz příliš dlouho; ekvivalentní redukce kandidátů ji zrychlila. Původní BASIC loader měl chybně zapsaná skrytá čísla a test opakoval stejnou chybu, takže pouhý zelený test nebyl důkazem; pomohlo nezávislé dekódování podle manuálu. Kontrola rozhraní následně odhalila RGB/RGBA záměnu, chybu na pravém okraji gradientu, závod načítaných obrázků a nesoulad inspektoru. Skutečné HTTP odpovědi zase odhalily nesprávný MIME typ i při statusu 200. Nálezy byly opravovány před předáním. Asi čtvrt hodiny spotřebovala nedostupnost nástrojů a jejich čekání. Rozhodnutí, selhání i opravy jsou průběžně zaznamenané v [JOURNAL.md](JOURNAL.md).

Další hodinu bych věnoval nejprve kompletnímu načtení TAP ve druhém plném emulátoru a pokud bude dostupný, také skutečnému 48K stroji. Potom bych nahradil jedinou pixelovou penalizaci prostorově a časově filtrovaným rozdílem, abych odlišil změnu velké plochy od střídání sousedních buněk. Kalibrace konkrétního video výstupu a displeje by měla větší hodnotu než přidávání dalších efektních předvoleb. Připravil jsem [konkrétní protokol následného ověření](research/FOLLOWUP-PROTOCOL.md); jeho kroky v této hodině provedené nebyly.

Práce zůstává v přiděleném adresáři. Nic nebylo zveřejněno, odesláno jiným lidem ani koupeno. Informace z ABOUT_ME.md sloužily jako kontext, nebyly zveřejněny v aplikaci. Použité primární zdroje a původ fotografie jsou shrnuté v [SOURCES.md](research/SOURCES.md). K této verzi výpočtů patří [SHA-256 manifest kódu a výsledků](artifacts/MANIFEST.sha256).

## Navazující popularizační výklad — 2. prosince 2026

Na výslovný pokyn uživatele vznikl samostatný [popularizační úvod](docs/index.html) s vypočítávanou ukázkou rozložení fází. Původní [laboratoř](docs/laborator.html) je zachována na nové adrese. Odkazované podklady a původní neměnný projektový archiv jsou uvnitř docs/podklady, takže zveřejnitelná složka nepotřebuje soubory nad svým kořenem.

Závěrečná kontrola navazující změny: 18 Node testů, 1 Python HTTP test, kontrola obou výpočetních rozhraní a 43 místních HTTP cílů prošly. Nezávislý audit potvrdil původní data i výsledky ukázky; podrobnosti obsahuje [audit popularizace](docs/podklady/POPULARIZATION-AUDIT.md). Skutečný vzhled na počítači a telefonu nebyl ověřen, protože povolený nástroj pro ovládání prohlížeče byl nedostupný. Článek uvádí Codex / GPT-6 s neznámou přesnou verzí a identifikátorem, subagenty gpt-6-luna a jejich role. Nic se nepublikovalo.
