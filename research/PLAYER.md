# Přehrávač atributů 48K — přejímací specifikace

Cíl: načitatelný TAP se zaváděčem BASIC a samostatným programem Z80. Bitmapa zůstává stejná, atributy A/B se vystřídají na každém přerušení ULA. Není zapotřebí bankování 128K ani vlastní ROM. Návrat do BASICu se neslibuje; ukončení resetem.

## Paměť

| Adresa | Obsah |
| --- | --- |
| 8000h | vstup programu a hlavní smyčka |
| 8100h..86FFh | 768 instrukcí ED A0 (LDI) |
| 8700h | RET z rozvinuté kopie |
| 8800h..8AFFh | atributy A |
| 8B00h..8DFFh | atributy B |
| 9000h..A7FFh | společná bitmapa |
| A800h..A900h | 257 bajtů AAh pro vektory IM 2 |
| AAAAh | EI; RET, obsluha přerušení |
| FF00h | počáteční SP, zásobník roste dolů |

Vstup: DI, bezpečný zásobník, černý border, první načtení bitmapy na 4000h a atributů na 5800h, I=A8h, IM 2. Běžné LDIR je při této jednorázové inicializaci v pořádku. Po zapnutí přerušení čekat HALT před každou rychlou kopií. A/B zdroje, instrukce, vektory a zásobník jsou v necontendované paměti 48K stroje. Nepoužívat ROM ISR.

## Časový rozpočet po ustálení

Konzervativní konec poslední LDI od začátku INT: až 3 T na zarovnání HALT + 19 T IM2 acknowledge + 4 T EI + 10 T RET + 30 T inicializace HL/DE/BC + 17 T CALL + 12 288 T kopie = 12 371 T. Poslední zápis do paměti proběhne uvnitř této poslední instrukce. Návrat z kopie trvá dalších 10 T. Všechny atributy jsou zapsané před prvním contention T=14 335, rezerva alespoň 1 964 T na konzervativní hranici instrukce. Trailing JP neovlivní poslední zápis.

Základní snímek: 69 888 T při 3,5 MHz, přibližně 50,08 snímků/s. A/B perioda trvá dva snímky. Netvrdit, že barevné blikání má frekvenci 50 Hz.

## TAP

Čtyři standardní bloky: BASIC hlavička a data, CODE hlavička a data. Každý blok má dvoubajtovou délku little-endian včetně flag/checksum, hlavička flag 00h, data FFh a XOR celého bloku nula. BASIC typ 0, autorun řádek 10; CODE typ 3, load adresa 8000h. BASIC řádek 10 odpovídá CLEAR 32767: LOAD "" CODE: RANDOMIZE USR 32768. Čísla obsahují ASCII číslice a skrytou pětibajtovou celočíselnou reprezentaci za 0Eh; každá programová řádka končí 0Dh. Pro prázdné proměnné stačí shodná délka programu a programu+proměnných; není třeba přilepovat sentinel 80h z živé paměti.

## Ověření

1. Nezávisle parsovat výsledný TAP, kontrolovat čtyři bloky, délky, XOR, BASIC čísla, adresu CODE a obsah všech tří datových oblastí.
2. Spustit skutečné výsledné bajty v nezávislém balíčku z80-emulator (publikovaná, připnutá verze), od vstupu 8000h. Žádný CPU napsaný podle našeho přehrávače jako jediný důkaz.
3. Ověřit inicializaci bitmapy, vektory IM 2, skutečné A/B kopie v alespoň šesti po sobě jdoucích IRQ a první/poslední zápisy i BC=0 po každé kopii. Pokud cizí emulátor počítá IRQ jinak, vysvětlit, nezamlčet rozdíl.
4. Zaznamenat rozsah ověření: CPU a struktura TAP, nebo i boot loaderu v celém Spectru. Netvrdit fyzický hardware bez jeho použití.

Zdroje jsou v SOURCES.md; nezávislý hardware audit zkontroloval mapu i součet taktů. Jeho první nesprávná tvrzení byla opravena před touto specifikací.
