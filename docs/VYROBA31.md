# Dílna 3.1 · Kusovník a nákup

## Jak projít zakázku

1. Otevřete **Výroba** a nahoře zvolte rozsah. Celý projekt, vybrané objekty, sestava, jeden výrobek i jeho větev mají vlastní přepočet dílců a nářezu. Rozsah určuje i obsah exportu.
2. V **Nastavení** zadejte skutečné rozměry vstupní desky a šířku řezu. Při změně formátu se přepočítá nářez a počet objednávaných desek. Na menší obrazovce je panel při otevření skrytý.
3. V kartě **Dílce** vypněte **Sloučit shodné**, pokud potřebujete každý kus zvlášť. Sloučení bere v úvahu výrobek, větev, materiál, tvar, rozměry, vlákna, hrany, obrábění i kování. Počet operací a hran na sloučeném řádku platí pro jeden kus.
4. Pomocí **Ctrl+F** vyhledejte značku dílce, název, rozměr nebo kód. Hledání rozumí i zápisu bez diakritiky. Kartu lze upřesnit filtrem vedle vyhledávání. Kliknutím na záhlaví seřadíte hodnoty, dalším kliknutím pořadí obrátíte. Hledání, filtr, řazení a sloučení v náhledu ponechají export celého zvoleného rozsahu.
5. Kliknutím na řádek otevřete konkrétní dílec. U více kusů je nahoře volba dílce. Vyberte plochu nebo klikněte na operaci v tabulce. V nákresu se označí její poloha. Kliknutím na otvor v nákresu najdete řádek s přesnými údaji. Na druhou stranu spoje vede odkaz ve sloupci **Protilehlý dílec**.
6. **Ukázat ve 3D** zavře přehled a označí dílec v modelu. **Deska v nářezu** přejde na jeho vstupní desku a ztlumí ostatní kusy. Přímo v nářezu lze naopak kliknout na dílec a otevřít detail. Klávesou **Esc** se vrátíte z detailu do tabulky.
7. Projděte **Nákup**, zejména položky **Mimo nářez**, a zvolte **Exportovat ZIP**. Před předáním do výroby si přečtěte `PRECTETE.txt` v balíčku.

## Co se objednává

| Přehled | Jak číst množství |
| --- | --- |
| Materiály | Hrubá plocha obdélníkových polotovarů v m² nebo součet délek tyčí v m. Rozlišuje se dekor a tloušťka. |
| Hrany | Počet olepovaných hran a celková délka pásky včetně přídavků. V detailu dílce je i čistá délka. |
| Spojovací materiál a Kování | Množství fyzických komponent. Odlišný výrobce, kód, typ, název nebo jednotka vytvoří samostatný řádek. |
| Obrábění | Jedna položka na operaci, včetně otvorů protikusu. Počet otvorů se nepřičítá do nákupu. |
| Nářez | Hrubé obálky dílců a využití jednotlivých formátů. Výsledek závisí na zadaném rozměru desky a šířce řezu. Algoritmus nezaručuje nejmenší možný odpad. |
| Nákup | Celé desky z aktuálního plánu, tyče, pásky, spojovací materiál a kování. U položek mimo plán je uvedena příčina. Dodavatelská balení, prodejní délky a zásobu ověřte před objednáním. |

Například dno mezi dvěma boky se třemi kolíky na každé straně dává **6 kolíků a 12 vrtání**. Excentr s čepem má dvě samostatné součásti. Také pant a montážní podložka se evidují zvlášť. Pokud zvolíte pouze větev, do nákupu vstoupí součásti přiřazené jejím dílcům. Pro úplnou objednávku použijte celý výrobek.

Kruhová a oválná stolová deska vyžaduje samostatnou přípravu. Zobrazuje se jako kus mimo nářez. V běžných metrech se evidují dlouhé tyče kruhového průřezu. Zakázka používá jeden zadaný vstupní formát pro všechny deskové materiály. Zkontrolujte, zda jsou v daném formátu dostupné všechny vybrané dekory a tloušťky.

## Výrobní soubory

- **Nákup** v Excelu, `CSV/nakup.csv` a tisknutelný `PDF/nakup.pdf` představují stejný seznam. Zaškrtávací políčka v PDF slouží pro ruční kontrolu. U dlouhých údajů použijte pro přesný přepis kódu Excel nebo CSV.
- **Spoje** a `CSV/spoje.csv` vybírají spojovací materiál z úplné evidence přiřazení v **Kování** a `CSV/kovani.csv`. Výpisy nesčítejte. V souborech operací i přiřazení najdete ID spoje a značku protilehlého dílce, pokud patří do aktuálního výběru.
- **Profil CSV** určuje sloupce a základ rozměrů souboru `CSV/profil.csv`. Ostatní výrobní přehledy mají pevnou strukturu. Informace o osách, štítcích, DXF, STEP a přenosu do CAM jsou v [popisu výrobních podkladů](EXPORT30.md).
- **JSON** zachovává označení `dilna.production/1` a přidává seznam `purchases`. Položky obsahují i seznam značek dílců. Nákup se znovu odvozuje z projektu při každém otevření Výroby. Před zápisem se nezávisle kontroluje proti vstupním deskám, přiřazení dílců, délkám pásek, fyzickým součástem a vrtáním v dvojicích.

## Podklady pro návrh přehledu

[OpenCutList](https://docs.opencutlist.org/features/parts/parts-list) propojuje seznam dílců s výběrem v modelu a rozlišuje hrubé a hotové rozměry. V Dílně navíc vedeme samostatně rozměr jádra. [Mozaik Manufacturing](https://www.mozaiksoftware.com/mozaik-products/mozaik-manufacturing) rozlišuje podklady k dělení materiálu a objednávkové výpisy. Proto lze v Dílně procházet nářez, ověřit konkrétní polotovar a z téže zakázky vytisknout nákupní seznam.
