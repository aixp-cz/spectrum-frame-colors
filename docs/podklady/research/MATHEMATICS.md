# Proč při λ = 1/4 může obraz přestat blikat

Všechny veličiny zde jsou v lineárním RGB a normalizované stejně. Pro cílový pixel t, barvy a,b a m=(a+b)/2 platí přesná identita

    (||t-a||² + ||t-b||²) / 2 = ||t-m||² + ||a-b||² / 4.

Sečtením přes všechny pixely dostaneme

    Jλ(A,B) = (E(A)+E(B))/2 + (λ−1/4) D(A,B),

kde E(A), E(B) jsou chyby jednotlivých statických snímků a D je čtvercový rozdíl snímků. Každý snímek časového řešení je samostatně legálním statickým SCR. Jejich chyby proto nejsou menší než E*, chyba globálně nejlepšího statického SCR.

Pro λ ≥ 1/4 tedy Jλ ≥ E*. Statický optimální obraz zopakovaný v obou snímcích této meze dosahuje. Existuje tedy optimální neblikající řešení. Při λ > 1/4 musí mít každý přesně optimální výsledek D=0; při rovnosti mohou existovat i blikající řešení se stejnou cenou. Rozhodovací pravidlo proto v numerické shodě preferuje menší D.

Tento výsledek nezávisí na zvolené paletě ani na osmibajtové geometrii buňky. Potřebuje pouze kvadratickou chybu, rovnoměrné střídání a podmínku, že každý jednotlivý snímek je legální statický výstup. Není to tvrzení o tom, při jakém blikání člověk přestává vnímat rozdíl.

## Další kontrolovatelné důsledky

- Při λ=0 nemůže být optimální chyba časového průměru větší než optimální statická chyba, neboť statické obrazy jsou podmnožinou časových řešení.
- Se zvyšujícím se λ nemůže rozdíl D optimálních řešení růst. Jinak by se dvě optimální řešení navzájem popírala v obou příslušných nerovnostech optimality.
- Chyba průměru E nemůže při růstu λ klesat, pokud používáme shodná přesná optima a shodný model. Je to výměna kvality aproximace za menší rozdíl snímků.
- Optimální hodnota Jλ je minimum konečného počtu afinních funkcí λ: je spojitá, konkávní a po částech lineární. Zvolené konfigurace přeskakují mezi diskrétními režimy.

## Úplnost enumerace

V každé buňce je BRIGHT pro snímek A pevně bA a pro B pevně bB. Každý stav společného bitmapového bitu vybírá libovolnou dvojici z osmi barev A × osmi barev B. Dvojice těchto časových barev tedy reprezentuje inkoust i papír každého legálního atributového páru. Pro každý pixel se volí levnější z těchto dvou barev; tím je vyčerpáno všech 2^64 možných bitmap bez jejich explicitní enumerace.

Stačí kombinace BRIGHT 00,01,11: 10 je globální výměna rolí A/B uvnitř buňky, která nemění součet ani kvadratický rozdíl. To je platné pro lokální chybu bez prostorové fáze blikání. Model neposuzuje souvislé plochy blikající v protifázi; kanonizace může jejich fázi změnit. Při stejných BRIGHT lze dvojici koncových barev také prohodit samostatně pro inkoust a papír bez změny modelové ceny. Při exportu zůstává každý snímek legální.

Kanonizace fáze je tedy přesná pro zvolený aditivní model, nikoli pro libovolnou metriku prostorově vnímaného blikání. To je podstatné omezení výsledku.

## Kolik barev vůbec model nabízí

Pro nominální úrovně N=linearize(205) a H=1 mají průměry dvou normálních barev v každém kanálu hodnoty {0,N/2,N}: 27 vektorů. Dvě jasné barvy obdobně 27. Normální/jasná dvojice má čtyři hodnoty na kanál, {0,N/2,H/2,(N+H)/2}: 64 vektorů. Průniky mají 1,8,8 barev a trojitý průnik 1. Sjednocení tedy obsahuje 102 odlišných průměrných RGB barev. To platí pro tento konkrétní model úrovní, ještě před osmibitovým zaokrouhlením výstupu.

Uvnitř každé jasové skupiny určuje stejný průměr také stejný čtvercový rozdíl koncových barev. Lze tedy přesně sloučit ekvivalentní kandidáty. Počet dvojic časového inkoustu a papíru, včetně shodných barev, je 27×28/2 + 64×65/2 + 27×28/2 = 2 836. Skupiny musejí zůstat oddělené kvůli společnému BRIGHT. Bez slučování stejných průměrů by bylo 36×37/2 + 64×65/2 + 36×37/2 = 3 412 kandidátů. Počet 16 barevných kódů nelze považovat za 16 různých barev, protože obě černé jsou totožné.

102 barev je globální modelová paleta. Jedna buňka má i nadále nejvýše dvě průměrné barvy, sdílené přes jedinou bitmapu.

## Numerická přesnost

Algoritmus prochází úplnou ekvivalentní množinu možností; není to heuristika ani k-means. Implementace však používá IEEE-754 double a při porovnání výsledků toleranci 10^-14 v normalizované ceně. Slovem přesný rozumíme úplnou enumeraci deklarovaného diskrétního modelu v této numerické toleranci, nikoli výpočet v exaktní reálné aritmetice. Nezávislé oracle testy používají mez 10^-12.

## Proč záleží na rovnoměrném střídání

Mez1/4 je vlastností právě půl na půl míchaného kvadratického modelu. Pro jiný podíl p prvního snímku, 0≤p≤1, a m=p·a+(1−p)·b platí

    p||t−a||² + (1−p)||t−b||² = ||t−m||² + p(1−p)||a−b||².

Při stejně definovaném penalizačním členu λ||a−b||² je tedy dostatečná statická mez λ≥p(1−p). Pro p=1/2 dostaneme původní1/4. Je to algebraické zobecnění, nikoli nově měřená vlastnost displeje. Ukazuje další důvod, proč nelze modelový výsledek přenášet na zobrazovací řetězec s jinou časovou odezvou bez ověření. Náš Z80 přehrávač i výpočty používají rovnoměrné A/B.
