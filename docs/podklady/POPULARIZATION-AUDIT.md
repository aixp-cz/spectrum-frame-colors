# Nezávislá kontrola popularizační stránky

Kontrola `docs/index.html`, vložených dat a odkazovaných podkladů, 2. 12. 2026. Jde o nezávislou obsahovou a kontraktní kontrolu; stránku jsem neupravoval.

## Výsledek

- **Čísla fázového pokusu sedí.** Samostatně jsem dekódoval zdrojové SCR a přepočítal lineární sRGB průměr a luminanci. Výsledky original/checkerboard/greedy jsou |ΔY| 0,06643164984414908 / 0,00379082325693624 / 0,00000365498925795904. Všechny varianty mají MSE 0,0007885789505463666 a RMS A/B 0,20832760022256694; hladová varianta prohodí 58 buněk. Odchylka proti uloženému JSON je řádově 10⁻¹⁵.
- **Demo vychází z původních dat, ne z napodobených hodnot.** `inputRGB` (147456 B), `scrA` (6912 B) a `scrB` (6912 B), dekódované z JSON uvnitř stránky, jsou každý bajt po bajtu shodné se zdrojovými soubory v `artifacts/benchmarks/photo/`. Inline výpočet skutečně dekóduje SCR, spočítá buněčné příspěvky a hladově vybírá prohození; výsledky nezadává jako konstanty.
- `node artifacts/popularization-audit.mjs` prošel. Ověřil výsledky tří fází, shodné průměrné RGB, MSE a RMS, 58 prohození, datové délky, čtyři vysvětlující boxy a samostatnost inline JavaScriptu. Výstup obsahuje konkrétní hodnoty.
- Tabulkové hodnoty při λ = 0,02 odpovídají `docs/podklady/results.json`: gradient 0,02896330 → 0,00667082 / 76,97 % / RMS 0,43560898; západ slunce 0,01682159 → 0,00784836 / 53,34 % / 0,29862203; šum 0,08741186 → 0,06295720 / 27,98 % / 0,49057201; Earthrise 0,00752833 → 0,00078858 / 89,53 % / 0,20832760.
- Vysvětlení hranice λ ≥ 1/4 odpovídá modelu kvadratické chyby a rovnoměrného střídání. Text ji správně označuje za mez modelu, ne za práh viditelnosti. Stejně tak odděluje pixelové metriky od vnímání, nepředstírá měření CRT/ULA ani lidský pokus, označuje hladovou metodu za heuristiku a netvrdí historickou novost.
- V textu jsou čtyři vysvětlující boxy; odkazy na NASA, české Wikipedie a specifikaci W3C CSS Color 4 jsou přítomné. Všechny lokální odkazy nalezené v článku existují uvnitř `docs/`.
- Článek je samostatný: CSS a výpočetní JavaScript jsou inline, vstupní data jsou vložená, žádný modulový import ani `fetch` není třeba. Jediný externí skript je předepsaný GoatCounter. `docs/laborator.html` zůstává oddělenou laboratoří s viditelným upozorněním, že potřebuje lokální HTTP server.
- Hlavička článku i laboratoře uvádí jako první „Domů“ → `https://aixp.cz` a Codex / GPT-6 s výslovným uvedením neznámé přesné verze. Text rovněž říká, že přesný build subagenta není známý; neuvádí smyšlený identifikátor.
- Zadavateli je nyní připisováno pouze doložené zadání klíčového slova, hodinového experimentu a umístění výkladu při zachování laboratoře; připomínka k nepodloženému „schválení struktury“ je vyřešena.
- Hlavní agent ověřil 43 lokálních HTTP cílů se stavem 200 a také hlavičky/nojekyll; jde o výsledek jeho kontroly, ne mého vlastního HTTP testu.

## Omezení kontroly

Nedělal jsem skutečnou vizuální kontrolu v prohlížeči ani kontrolu importního dialogu. Závěry o samostatnosti stránky vycházejí z HTML, inline skriptu, lokálních odkazů a Node smoke verifieru, nikoli z vykreslení browserem. Optimalizace je diskrétní; výpočty používají aritmetiku double a zdokumentovanou toleranci pro numerické shody.
