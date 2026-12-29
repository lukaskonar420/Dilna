# Obrábění, hrany a kování

V editoru **Konstrukce** vyberte dílec ve stromu nebo ve 3D. Vpravo otevřete **Obrábění**, **Hrany** nebo **Kování**. U zásuvky vybíráte zvlášť čelo, dno, boky, předek a záda. Chcete-li vyzkoušet všech šest ploch, načtěte předlohu **Vzorek · šest stran**.

## Od kliknutí k otvoru

1. Na kartě **Obrábění** zvolte **Vrtání**. Klikněte na pracovní plochu ve 3D nebo na místo v malém výkresu. Pro vrtání do hrany vyberte úzkou boční plochu.
2. Zkontrolujte osu a směr vrtání nad výkresem. Upravte střed, průměr a hloubku. **Průchozí** automaticky použije celý rozměr ve směru vrtání.
3. Rozbalením **Řada a pole otvorů** nastavíte počty a rozteče v obou osách. Záporná rozteč obrátí směr.
4. Potvrďte tlačítkem **Přidat operaci** nebo klávesou Enter v textovém poli. Další samostatnou operaci začněte tlačítkem **+**. Kliknutím na existující operaci ji vyberete k úpravě. **Připravit kopii** otevře novou položku se stejnými hodnotami, které můžete před uložením změnit.
5. Změny celé konstrukce potvrďte nahoře v okně. Pouhý náhled rozpracované operace se do výrobních podkladů neukládá.

### Lokální osy v milimetrech

| Pracovní plocha | U | V | Směr vrtání | Průchozí hloubka |
|---|---|---|---|---|
| Levá X− | Y | Z | +X | w |
| Pravá X+ | Y | Z | −X | w |
| Zadní Y− | X | Z | +Y | d |
| Přední Y+ | X | Z | −Y | d |
| Dolní Z− | X | Y | +Z | h |
| Horní Z+ | X | Y | −Z | h |

Nula je u nejnižších souřadnic obou os hotového dílce. Ve výkresu roste Z nahoru a Y v půdorysu dolů. Protější plochy mají stejnou orientaci os U a V. Otočení dílce mění polohu v sestavě, lokální měření zůstává stejné.

U zrcadlené kopie se vstupní hodnoty vztahují k původnímu tvaru. Výkres a výrobní data ukazují již zrcadlený dílec. Levá a pravá plocha se prohodí. Na plochách Y a Z se u vrtání použije `w − U`, u obdélníku `w − U − délka U` a u polygonu se přepočte každý vrchol. Kliknutí do výkresu nebo na 3D plochu převede hodnotu zpět do zadávacího pole. Při zrcadlení celé sestavy se ve výrobě ještě jednou převrátí celý výrobek.

Čísla lze zadat s desetinnou čárkou. Malá písmena `w`, `d`, `h` znamenají skutečné rozměry jednotlivého dílce v osách X, Y, Z. Velká `W`, `D`, `H` patří výrobku. Uživatel může zadat vlastní parametry a výrazy jako `w/2`, `min(10;h/2)` nebo `Bok.w+5`. U opakované skupiny se postup aplikuje na všechny kusy. Pořadí `i` začíná nulou, `n` je počet opakování. U zásuvky se například `w/2` na dně počítá ze šířky dna.

### Další operace

- **Drážka** má počátek v rohu s nejnižšími U a V. Délka U a rozměr V určují obdélník. Pro drážku podél osy V zadejte větší hodnotu ve směru V.
- **Kapsa** a **Výřez** umožňují obdélník nebo vlastní uzavřený obrys. Výřez vždy prochází skrz. Při kreslení obrysu klikněte na alespoň tři body a zvolte **Dokončit kresbu**. První bod se na konci neopakuje. Klávesou Esc v rozpracované kresbě nebo tlačítkem **Zrušit** se vrátíte k předchozím vrcholům.
- **Frézování obrysu** odebírá v zadané hloubce materiál uvnitř nebo vně polygonu. Při volbě vně zůstane uvnitř ostrov. Vrcholy jsou souřadnice výsledné geometrie bez kompenzace poloměru nástroje.
- **Sražení hrany** vyžaduje šířku na vybrané ploše a úhel vůči této ploše. Hloubka je šířka krát tangens úhlu. **Zaoblení hrany** používá zadaný poloměr. Obě úpravy vedou po celé vybrané přímé hraně.

## Hranění

Na kartě **Hrany** zkontrolujte osu tloušťky. U běžné desky ji program předvolí podle nejmenšího rozměru. Vyberte jednu ze čtyř obvodových hran kliknutím ve výkresu nebo v prostoru. Zapněte **Olepit hranu** a zvolte ABS, PVC, dýhu nebo vlastní materiál. Zadejte materiál, dekor, barvu, kód, tloušťku a šířku pásky. Dekor lze převzít z katalogu. Zvolte **Použít na hranu** nebo **Použít na všechny čtyři hrany**. Druhá volba přepíše nastavení na celém obvodu.

- **Hotový dílec** má rozměry z konstrukce včetně pásek.
- **Jádro** vznikne odečtením tloušťky obou protilehlých pásek v příslušné ose.
- **Formátování** přičítá k jádru přídavky na ořez po jednotlivých stranách. Přídavek lze nastavit i na neolepené straně.
- **Délka pásky** vychází z celého hotového rozměru příslušné strany. Přičte se jeden celkový délkový přídavek na pásku. Tento způsob výpočtu počítá v rozích s překrytím. Spotřebu podle materiálu, kódu, dekoru, barvy a průřezu lze zkontrolovat ve **Výrobě**.

Například při hotové šířce 800 mm, dvou páscích tloušťky 2 mm a přídavku jádra 1 mm na každé straně je šířka jádra 796 mm a rozměr pro formátování 798 mm. U strany dlouhé 400 mm a délkového přídavku 20 mm je spotřeba jedné pásky 420 mm.

## Kování a vlastní šablony

Vyberte typ kování, název, kód a počet kusů na daný dílec. Rozměry otvorů vyplňte podle montážního podkladu konkrétního výrobku. V předlohách jsou pouze ukázková uživatelská data. Číslo v poli **Kusů na dílec** určuje nákupní množství. Geometrii určuje samostatný seznam řádků vrtání.

Na základní ploše jsou souřadnice řádků posuny od základu U, V. Vyberete-li jinou plochu pro jeden otvor, zadejte přímo jeho střed v osách nové plochy. Při použití **Jen kusovník** se řádky z rozpracovaného zadání odstraní. Volba **Vložit pouze vrtání** u nového kování naopak vytvoří samostatné operace bez nákupní položky.

Pro dvojici otvorů úchytky lze zadat parametr `roztec`, základ `w/2` a `h/2` na přední ploše, posun U `-roztec/2`, posun V `0`, počet U `2` a rozteč U `roztec`. U systému 32 je předvyplněna rozteč ve směru V. Zkontrolujte počty, průměr, počáteční odsazení, směr a hloubku podle vlastního návrhu.

**Uložit jako šablonu** zachová vzorce i parametry vrtání ve výrobku. Po načtení upravte základ nebo klikněte na plochu a potvrďte vložení. Uložením výrobku do knihovny přenesete i jeho šablony. Již vložené kování má samostatnou kopii nastavení.

## Rozsah kontrol

Všechny operace se ověřují proti rozměrům dílce. U atypických profilů je dostupné obrábění obou rovnoběžných hlavních ploch s kontrolou obrysu. Hranění a opracování celé hrany jsou určeny pro obdélníkové desky. Tyče plošné operace nepodporují. Na jeden skutečný dílec připadá nejvýše 1 024 operací po rozvinutí polí. Vlastní obrys má 3 až 128 vrcholů.

Editor upozorňuje na možné průniky obálek obrábění. Překrytí může být záměrné například u zahloubeného otvoru. Kontrola obálek neposuzuje dostupnost nástroje, pořadí obrábění, pevnost, minimální vzdálenost od hran ani obrobitelnost vnitřních rohů. U vnějších kontur a profilovaných hran ověřte skutečnou délku olepení. Před obráběním zkontrolujte upnutí, reference stroje, pořadí olepení, technologické přídavky a kompenzace v příslušném CAM systému.
