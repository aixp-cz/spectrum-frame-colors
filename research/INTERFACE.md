# Lokální laboratoř — návrh rozhraní

Česká statická aplikace, bez knihoven, bez API, bez publikace. Pro UI použít lokální variantu workflow Sites. Běh přes localhost, ne očekávání funkčních ES modulů z file://. Numerické jádro a TAP generátor jsou nezávislé moduly.

## První obrazovka

Tmavý grafitový podklad, čitelné světlé písmo, jediný akcent tyrkysové a úzký spektrální proužek. Bez falešné konzole a bez dekorativních čísel panelů. Název „Barva mezi snímky“, podtitul „Sinclair ZX Spectrum · 48K · jedna bitmapa, dva atributy“. Hlavní sdělení: lépe aproximovaný časový průměr může být vykoupen výrazným rozdílem jednotlivých snímků.

Tři rovnocenné náhledy 256 × 192: vstup, optimální statický SCR, časový průměr řešení A/B. Každý skutečně přepočítaný výstup a jeho metriky. Během výpočtu viditelný stav/progress; staré výsledky nesmějí vypadat jako nové. Všechny canvas jsou pixelated a mají textové popisy. Mobilně se panely řadí pod sebe.

Ovládání: předvolba procedurálního motivu (západ slunce, barevné přechody, paletová past/šachovnice), fotografie Earthrise (NASA/Bill Anders) a nahrání lokálního obrázku. Sjednocené zpracování na 256 × 192 středovým ořezem 4:3, průhlednost na černém pozadí. Předvolby λ: 0, .005, .02, .08, .25; přístupný vlastní ovladač. Výchozí λ=.02.

Výpočet ve workeru, jeho chybový stav se musí zobrazit. Nová změna vstupu či λ ruší/nahrazuje předchozí worker, staré odpovědi nesmějí přepsat nové. Chybný obrázek musí dát čitelnou chybu a znovu umožnit práci. Žádné automatické rychlé blikání.

## Čtení výsledku

MSE a RMS chyby v lineárním RGB, RMS rozdílu A/B, procento zlepšení MSE oproti samostatně optimálnímu statickému SCR (při nulové statické chybě vysvětlit shodu, ne dělit nulou). Modelový průměr je zpět zakódován do sRGB, není to aritmetický průměr osmibitových kanálů. Ukázat samostatné A a B na vyžádání, případně pomalé ruční střídání; žádné tvrzení o přesné 50Hz simulaci v browseru.

Kliknutí na buňku ukáže zvětšení 8 × 8, hodnoty atributů A/B, bitmapové bajty a barvy koncových stavů. Tato inspekce musí mít i přístupné ovládání souřadnicemi buňky.

Exporty: SCR statický, SCR A, SCR B, TAP A/B programu pro48K. A/B SCR mají přesně shodnou bitmapu. TAP vychází z aktuálního výsledku; při přepočtu nesmí exportovat potichu zastaralý výstup.

## Doplněk: fáze buněk

Pokud zbude čas, přepínač prohození A/B v šachovnici buněk. MSE, průměr i pixelový RMS rozdíl se nezmění; změnit se může absolutní rozdíl celoplošného průměru lineárního jasu Y=.2126R+.7152G+.0722B. Je to demonstrace slepého místa metriky, nikoli příslib odstranění vnímaného blikání. Export musí respektovat zvolené fáze.

## Výklad a reprodukce

Krátce vysvětlit λ=.25 a dvě barvy na buňku, 102 možných modelových průměrů není102barevná buňka. Odkazy na primární zdroje, bez tvrzení o novém historickém režimu. Připomenout nominální paletu205/255 a to, že lidské vnímání/CRT se zde neměří. Přidat přesný příkaz k lokálnímu běhu a odkaz na strojově čitelný benchmark, bude-li dostupný.
