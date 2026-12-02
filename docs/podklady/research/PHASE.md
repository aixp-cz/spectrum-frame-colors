# Slepé místo pixelové penalizace: fáze

Zvolená penalizace ||A−B||² se po výměně A/B nemění. Vyměnit lze i celé atributy jediné buňky; společná bitmapa i oba platné statické snímky zůstanou zachovány. Proto může existovat více obrazů se stejnou chybou průměru a stejným RMS rozdílem jednotlivých pixelů, ale s velmi odlišným rozdílem průměrného jasu celé obrazovky.

Pro jednoduchý příklad vezměme dvě stejně velké buňky s černým A a bílým B. Obě zároveň vytvoří bílý/černý záblesk celé plochy. Prohodíme-li fáze v jedné buňce, prostorový průměr obou snímků je stejný, přestože každý jednotlivý pixel bliká právě stejně silně jako předtím. Modelová časová střední barva každého pixelu je v obou případech totožná.

Z toho neplyne, že je druhá možnost pro lidské oko automaticky příjemná či neviditelná. Ukazuje to, že jediná aditivní pixelová metrika nepopisuje prostorové uspořádání změn. Dalším experimentem může být porovnání původního rozmístění fází, šachovnicového prohazování buněk a fáze optimalizované pro nízkofrekvenční prostorovou energii rozdílu.

Výhodou takového doplňku je přesný kontrolní invariant: náhled časového průměru, MSE i pixelové RMS blikání se musejí zachovat. Změnit se může například rozdíl celoplošného průměru snímků. Není zapotřebí předstírat nový barevný režim ani psychofyzické měření.
