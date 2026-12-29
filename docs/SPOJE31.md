# Dílna 3.1 · Spoje mezi dílci

## Jak spojit police s boky skříně

1. Ve vlastní skříni označte levý bok. Na kartě **Spoje** vyberte jako druhý dílec **Police**. Vhodné dvojice poznáte podle ✓. Ve 3D je vybraný dílec oranžový a jeho protikus tyrkysový. Volba **Ukázat jen dvojici** odkryje i vnitřní plochy.
2. Vyberte kolík Häfele 8 × 30 mm. Ponechte dva kusy a oba odstupy 37 mm. V poli opakování zvolte **Vše ve styku**. Zkontrolujte náhled obou desek a rozbalte souřadnice otvorů.
3. Použijte **Vytvořit spoj**. U tří polic vznikne šest otvorů v boku a po dvou v hraně každé police. Nákup obsahuje šest kolíků.
4. Připravte kopii spoje pro pravý bok a stejné police. Po uložení má celá skříň 24 otvorů a 12 kolíků. Změníte-li počet polic na pět, hodnoty se přepočtou na 40 otvorů a 20 kolíků.
5. Uložený spoj otevřete z přehledu spojů nebo výběrem jeho vrtání na modelu. Po změně rozměrů znovu zkontrolujte polohu vůči hranám, drážkám a ostatnímu kování.

U jednoho kusu leží osa uprostřed mezi oběma odstupy. Při větším počtu se první a poslední osa umístí přímo na zadané odstupy a zbytek rovnoměrně mezi ně. Na běžném boku skříně se vzdálenost počítá od zadního konce společného styku směrem k čelu. U pantů se počítá od spodku dvířek vzhůru.

Pole rozměrů přijímají čísla v mm a vzorce. Například `max(2;ceil(d/250))` nastaví počet spojů podle hloubky připojené police. Malá písmena `w, d, h, i, n` označují rozměry, pořadí od nuly a počet připojovaných dílců. Program při opačném výběru rozpozná bok a polici nebo bok a dveře. K nulovému počtu polic se předpis uchová bez děr a nákupu. Po návratu polic se znovu uplatní. Pevně vybrané pořadí musí existovat.

## Co se vyrábí

| Spoj | Nosný dílec | Připojený dílec | Nákup na jedno místo |
|---|---|---|---|
| Kolík | Slepý otvor | Souosý slepý otvor z hrany | 1 kolík |
| Konfirmát nebo vrut | Průchod z vnější strany | Slepé předvrtání v hraně | 1 spojovací prvek |
| Minifix nebo Rastex | Předvrtání pro čep | Otvor v hraně a napojený otvor pro excentr | 1 čep a 1 excentr |
| Naložený pant | Dva otvory podložky | Miska a dva otvory křidélek | 1 pant a 1 podložka |
| Policová podpěrka | Slepý otvor pod spodkem police | Police dosedá na podpěrku bez vrtání | 1 podpěrka |

Montážní vruty pro šroubované panty a podložky doplňte podle konkrétní desky a obsahu balení. U konfirmátu je průchod modelovaný válcem. Zapuštění a tvar stupňovitého vrtáku ověřte v dílně.

## Kontrola montážních údajů

**Průměry, hloubky a vůle před výrobou porovnejte s aktuálním výkresem objednané varianty.** Kód zůstává při ruční změně rozměrů upravitelný. Předvolby označené jako dílenské volby je třeba přizpůsobit materiálu, nástroji a skutečnému spojovacímu prvku.

- [Häfele 267.83.230](https://www.hafele.com/us/en/product/wood-dowel-fluted/P-00861501/) má rozměr 8 × 30 mm. Hloubky 12 a 20 mm jsou dílenská volba s celkovou rezervou 2 mm. Hloubka druhého otvoru se počítá z délky kolíku po odečtení prvního otvoru a přičtení rezervy.
- [Häfele 264.43.160](https://www.hafele.com/us/en/product/confirmat-connector-self-countersinking-with-tapered-tip/P-00861444/) má rozměr 7 × 50 mm. Pro desku 18 mm vychází průchod Ø7 a předvrtání Ø5 do hloubky 34 mm. U [SPAX 1081010400405](https://www.demos-trade.cz/spax-vrut-4x40mm-zapustna-hlava-pz-w-4c-mh/) vychází průchod Ø4 a předvrtání Ø2,5 do hloubky 23 mm. Průměry a rezerva předvrtání jsou dílenské volby.
- [Häfele Minifix 15](https://files.hafele.co.uk/catalogfiles/www/14CFC294.pdf) v provedení 262.26.034 pro tloušťku od 18 mm používá pouzdro Ø15, hloubku 13,5 mm a osu 9 mm od zvolené plochy. Pro [čep 262.28.920](https://www.hafele.com/us/en/product/haefele-connecting-bolt-minifix-system/P-00861784/) leží osa pouzdra 34 mm od hrany. Vrtání v hraně Ø8 končí ve středu pouzdra. Hloubka 10 mm pro předvrtání Ø5 je dílenská volba.
- [Hettich Rastex 15](https://catalog.hettich.com/General/TA_2020/en_DE/catalogs/TA_2020_en_DE/pdf/print/bk_736.pdf) v provedení 13961 pro desku 18 mm má hloubku vrtání 13,4 mm. S [čepem Twister DU 232 T](https://catalog.hettich.com/General/TA_2025/en_DE/catalogs/TA_2025_en_DE/pdf/save/bk_754.pdf) je osa pouzdra 34 mm od hrany. Hloubka předvrtání 13 mm je dílenská volba.
- [Blum CLIP top BLUMOTION 110°](https://d2.blum.com/services/BEC003/clp0001-td-032_td_dok_bau_%24sen_%24aof_%24v4.pdf#page=3) v provedení INSERTA 71B3590 používá misku Ø35 × 13 mm a křidélka Ø8 v rozteči 45 mm. Jejich osa je posunutá 9,5 mm směrem do křídla. Pro [podložku 173H7100](https://d2.blum.com/services/BEC003/bro024_ep_dok_bsg_%24sen-my_%24aof_%24v1.pdf#page=23) výšky 0 mm je odstup okraje misky od hrany dvířek roven naložení po odečtení 11 mm. Předvrtání podložky Ø2,5 × 12 mm je dílenská volba.
- [Hettich Sensys 8645i TH52](https://www.hettich.com/fileadmin/Media_Center/Catalogue/Sensys_and_Intermat_Hinge_Brochure_WEB.pdf#page=15) v provedení 9073605 používá misku Ø35 × 12,8 mm a křidélka v rozteči 52 mm s odsazením 5,5 mm. U podložky výšky 0 mm se od naložení odečítá 12,5 mm. Hloubka 10 mm pro předvrtání křidélek Ø2,5 je dílenská volba. [Podložka 9075080](https://shop.hettich.com/gb_EN/Hinges/Intermat-hinge-series/Mounting-plates/Mounting-plates-for-Sensys-and-Intermat/Cross-mounting-plate-with-Direct-height-adjustment%2C-nickel-plated%2C-Hole-line-37-x-32-mm%2C-with-euro-screws-%28for-drilling-%C3%B8-5-x-12-mm%29%2C-distance-0-0-mm/p/9075080) používá Ø5 × 12 mm. U obou podložek je osová vzdálenost od čela boku 37 mm a svislá rozteč 32 mm.
- [Hettich 16181](https://catalog.hettich.com/General/TA_2025/de_DE/catalogs/TA_2025_de_DE/pdf/save/bk_828.pdf) vyžaduje osu 3,75 mm pod spodní plochou police. Hloubka otvoru Ø5 do 9 mm je dílenská volba.

## Rozsah a kontrola výsledků

- Automatický styk se řeší mezi dvěma obdélníkovými dílci. Oba mohou mít společné libovolné natočení a vzájemně pootočené osy o násobky 90°. Profily, tyče a vícedílné zásuvky používejte se samostatným obráběním. U policových podpěrek je povolená vůle k boku do 3 mm.
- Pant vyžaduje naložené křídlo s odpovídajícím směrem otevírání, mezeru před korpusem do 5 mm a vypočtený odstup misky od hrany 3–7 mm. Kontrola polohy nenahrazuje zkoušku otevření, kontrolu minimální spáry podle tabulky výrobce ani návrh počtu pantů podle hmotnosti dveří.
- Kontrola hlídá překročení hran a hloubky vrtání, rozteče, platnou tloušťku vybraných komponent a překryv rovnoběžných otvorů včetně protilehlých ploch. Křížení různých os může být funkční, například u excentru. Vždy ověřte i ostatní příčné zásahy, drážky, hrany a případné tvarové frézování.
- Jedna dvojice má nejvýše 256 pozic, výrobek 256 předpisů a 30 000 obráběcích operací. Jeden dílec má limit 1 024 operací. U velmi složitých vícenásobných průniků může náhled zobrazit jen obrysy. Samostatně se počítají všechna výrobní data.
- Souřadnice vycházejí ze zavřeného výrobku a hotových rozměrů včetně hran. Pokud vrtáte před olepením, kompenzujte polohu a hloubku podle skutečné tloušťky pásky. Při zrcadlení celé sestavy se přepočítají i protilehlé plochy. Ve výrobním přehledu se předpis sleduje podle ID spoje a protilehlého dílce. Výběr podskupiny zahrnuje jen dílce a součásti přiřazené této podskupině.

## Ověření jádra a vykreslení

Příkaz `node --test tests/joints31.test.js tests/joints31-scene.test.js` ověřuje mimo jiné prostorovou shodu vrtání v šesti směrech, otočení a zrcadlení, původní soubor po uložení šablony, změny počtu polic a převzetí všech párových předloh. Paprsky ve 3D kontrolují skutečný průnik otvorů excentru. Test porovnává síť editoru s vloženým modelem a ověřuje výběr správného spoje při sdílení geometrie.

Příkaz `node tests/profile-joints31.mjs` měří výpočet v JavaScriptu bez GPU. Jako volitelný argument přijímá cestu ke staršímu souboru `builder3d-shape.js` s dostupnými závislostmi. V systému Windows s Node 24.22.3 proběhlo pět zahřívacích a 40 měřených opakování. Pro srovnání stejných otvorů byl použit generátor sítě z revize `c237b03`.

| Scénář | Původní medián / 95. percentil | Dílna 3.1 medián / 95. percentil |
|---|---|---|
| Jedna police, 8 otvorů Minifix | 8,94 / 12,81 ms | 3,29 / 4,76 ms |
| Jedna police, 16 otvorů Minifix | 13,86 / 15,97 ms | 3,51 / 4,38 ms |
| Jedna police, 32 otvorů Minifix | Neúplný náhled | 5,02 / 6,07 ms |
| Jedna police, 64 otvorů Minifix | Neúplný náhled | 8,11 / 11,13 ms |
| Přepočet 106 dílců a 4 000 vrtání včetně kontrol | Funkce přidána v 3.1 | 4,35 / 5,67 ms |
| Náhled změny jednoho předpisu ve stejné sestavě | Funkce přidána v 3.1 | 2,51 / 3,30 ms |

V samostatném průchodu shodnou sestavou se 4 000 otvory jsme porovnali hledání dílců pod kurzorem se zapnutým a vypnutým prostorovým indexem. Při 100 pozicích v každém ze tří pohledů zůstal shodný celkový počet 11 662 zásahů včetně překrytých dílců. Samostatný test porovnává u 312 paprsků také přesné trojúhelníky, jejich pořadí, vzdálenosti a směry normál.

| Výběr pod kurzorem | Bez indexu, medián / 95. percentil | S indexem, medián / 95. percentil |
|---|---|---|
| Šikmý pohled | 9,390 / 9,653 ms | 0,110 / 0,181 ms |
| Shora | 15,292 / 15,475 ms | 0,247 / 0,282 ms |
| Zleva | 9,894 / 10,146 ms | 0,158 / 0,220 ms |

První vytvoření celé sítě a indexu takto husté sestavy trvalo 443 ms. Stejné geometrie sdílejí index i při změně natočení nebo otevření dvířek. Časy vyjadřují výpočet sítě, dat nebo výběru uvedeného scénáře. Celá odezva okna zahrnuje navíc práci rozhraní, ovladače a vykreslování na konkrétním počítači.
