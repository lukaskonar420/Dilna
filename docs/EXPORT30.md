# Výrobní podklady Dílny 3.0

## Od návrhu k balíčku

1. Ve **Výrobě** vyberte výrobek, sestavu, označené objekty nebo celý projekt. Otevřená dvířka a vysunuté zásuvky se do výroby převádějí v zavřené poloze.
2. Zadejte formát materiálu a skutečnou šířku řezu. V náhledu projděte desky a seznam dílců mimo nářez. Tyče, čalounění a některé šikmé profily vyžadují vlastní postup. Nadrozměrné dílce mohou vyžadovat jiný rozměr vstupní desky.
3. Zvolte výstupní formáty a profil. U CSV rozhodněte, jestli chcete řádek na fyzický dílec, nebo sloučený počet shodných kusů. Zkontrolujte základ rozměrů, zejména u olepovaných hran.
4. Použijte **Exportovat ZIP**. Předchozí soubor se nahradí až po úspěšném zápisu celého balíčku. Při chybě zkontrolujte uvedený dílec nebo operaci.
5. Začněte souborem `PRECTETE.txt`. Obsahuje přiřazení sestav, výjimky, upozornění a velikosti souborů. Samostatné importované modely a nezávislá tělesa CAD bez výrobních dílců jsou vypsány zvlášť. Pro jejich geometrii použijte samostatný export CAD.

Značka jako `V003-D012` identifikuje dvanáctý fyzický dílec třetího výrobku v zakázce. Je stejná na štítku, ve výrobních tabulkách, na výkresu a v názvu souboru STEP. Při změně výběru nebo pořadí se může číslování změnit. Pracujte vždy s podklady z jednoho exportu.

## Rozměry a orientace

Všechny délky jsou v milimetrech, úhly ve stupních. Směr vláken je uložený v místních osách dílce. Osy X, Y, Z znamenají šířku, hloubku a výšku. Pro účely nářezu určují dvě osy v ploše délku a šířku desky a třetí osu tvoří tloušťka. Osa délky nemusí být nejdelší rozměr.

| Pracovní strany | Kladný směr U | Kladný směr V | Směr obrábění |
|---|---|---|---|
| X− levá, X+ pravá | Y | Z | zleva +X, zprava −X |
| Y− zadní, Y+ přední | X | Z | zezadu +Y, zepředu −Y |
| Z− spodní, Z+ horní | X | Y | zespodu +Z, shora −Z |

Pro obě protilehlé strany rostou hodnoty U a V stejným směrem. Počátek leží na příslušné straně při nulových hodnotách obou os. Zrcadlení se promítá do obrysu, hran a souřadnic operací už před exportem. V dílci STEP ani v pohledu DXF proto zrcadlení znovu neprovádějte. Natočení dílce v sestavě se uplatní v sestavovém STEP. Souřadnice výrobku v místnosti jsou v JSON.

- **Hotový dílec** má konečný rozměr včetně pásek. DXF a STEP používají tuto geometrii.
- **Jádro** má rozměr po odečtení tlouštěk pásek na obou koncích každé osy. Při obrábění před olepením převeďte nulový bod a hloubku vstupu podle konkrétních hran. Například otvor v X = 37 mm na dílci s páskou 2 mm u X− začíná na jádře v X = 35 mm, pokud už bylo jádro oříznuto.
- **Hrubý rozměr** přidává k jádru přídavky na formátování. Z něj vychází nářezový plán. Délkový přídavek pásky se samostatně připočítá k délce dané hrany.

U **šikmé půdy** katalogové skříně vychází rozměr pro tabulky, štítky a nářez z obdélníku v rovině desky. Jeho délka zahrnuje přesah koncových úkosů. Tloušťka se měří kolmo k ploše. Výkres DXF a těleso STEP zachovávají skutečný profil v rovině XZ, včetně případných záporných výšek. V JSON tuto situaci označuje `tilted`. Rozměry pro tabulky jsou v `final`, rozměry původní konstrukce v `w`, `d`, `h`.

Nářez pracuje s obdélníkovými polotovary, odděluje materiály, dekory a tloušťky a započítává spáru po řezu. Osa X vstupní desky určuje směr vláken. Pokud vlákna dílce směřují v ose V, nářez jej natočí o 90° pro zachování směru. U dílců bez směru rozhoduje povolení otáčení. Počátek grafického rozložení je vlevo nahoře. Využití je podíl plochy hrubých obdélníků na celé desce. Vnitřní výřezy se jako další využitelná plocha neuvažují. Jde o jednoduché pravoúhlé dělení bez záruky globálního minima odpadu.

## Soubory a importní profily

| Soubor | Obsah |
|---|---|
| `vyroba.json` | Úplný výrobní model `dilna.production/1` včetně použitých voleb, jednotlivých dílců, agregací a plánu. |
| `CSV/profil.csv` | Výměnná tabulka ve zvoleném pořadí a s názvy sloupců z profilu. |
| `CSV/kusovnik.csv`, `CSV/dilce.csv` | Seskupené a jednotlivé fyzické dílce. Vzor ve sloučeném řádku reprezentuje uvedené značky. |
| `CSV/operace.csv`, `CSV/vrcholy.csv` | Operace v pořadí na dílci, případně úplné vrcholy obrysů. Operace číslo 0 značí počáteční obrys. |
| `CSV/hrany.csv`, `CSV/pasky.csv` | Jednotlivé hrany a spotřeba pásek včetně přídavků podle materiálu. |
| `CSV/kovani.csv`, `CSV/nakup_kovani.csv` | Vazby kování na dílce a součet kusů podle názvu a kódu. |
| `CSV/materialy.csv`, `CSV/narez.csv`, `CSV/mimo_plan.csv` | Plochy a délky, rozmístění na deskách a případné důvody vyřazení z nářezu. |
| `vyroba.xlsx` | Přehledy s číselnými hodnotami, ukotvenou hlavičkou, prvním sloupcem a filtrem. |
| `PDF/prehled.pdf`, `PDF/stitky.pdf` | Souhrn a 12 štítků na stránku A4. |
| `PDF/dilce.pdf`, `PDF/narez.pdf` | Dílenské listy po stranách a nákresy obsazených desek. Nad 150 dílců se listy dělí do číslovaných souborů. |
| `DXF/V003-D012_Z+.dxf` | Příklad hlavní plochy. Další obráběné strany mají vlastní soubory. |
| `STEP/V003-D012.step`, `Sestavy/003.step` | Prostorové těleso dílce a výrobek složený z jednotlivých těles v místní poloze. |

Uvedené soubory vznikají podle zvolených formátů a podle dostupných dat. PDF je schéma bez pevného měřítka. Přesné údaje pro přenos použijte z tabulek nebo geometrie.

### Formátovací pila a intelliDivide Cutting

Soubor profilu CSV používá UTF-8 s označením BOM a zvolený oddělovač polí i desetinných míst. Změna základu rozměrů má vliv na sloupce délky, šířky a tloušťky tohoto souboru. Podrobné reporty zachovají všechny rozměry. Pro ochranu při otevření tabulek se k textům začínajícím znakem vzorce přidá apostrof. Původní text zůstane v JSON a XLSX.

Volba **Profil CSV bez tyčí a čalounění** je přednastavena pro intelliDivide a formátovací pilu. Týká se souboru `CSV/profil.csv`. Vynechané dílce zůstávají v úplném kusovníku a jsou vyjmenované v `PRECTETE.txt`. Dílce přesahující konkrétní zvolený formát materiálu v profilu zůstávají, protože cílový program může pracovat s jiným formátem desek.

V intelliDivide při prvním importu kusovníku vytvořte šablonu pro řezání, vyberte CSV s hlavičkou v prvním řádku a přiřaďte pole názvu, množství, kódu materiálu, rozměrů a směru vláken. V náhledu porovnejte alespoň jeden svislý a jeden vodorovný dílec s kusovníkem. Překlad hodnot směru do kódů cílového systému závisí na konkrétní šabloně. Postup importu a mapování popisuje [HOMAG v dokumentaci intelliDivide](https://docs.homag.cloud/docs/en/intellidivide-tutorial-importing-data).

| Hodnota v profilu | Význam |
|---|---|
| `grain`, `grainUV` | Osa vláken x/y/z nebo U/V na ploše. Prázdné pole znamená bez směru. |
| `axisU`, `axisV` | Převod U a V na osy X, Y, Z dílce. |
| `rotate` | Hodnota 1 povoluje volné otočení o 90°, hodnota 0 jej zakazuje. |
| `edgeU0`, `edgeU1`, `edgeV0`, `edgeV1` | Kód pásky na začátku a na konci osy U nebo V. Při chybějícím kódu se předá název materiálu. |

### DXF a woodWOP

Pohledy jsou v měřítku 1:1, v mm a ve formátu DXF R2010. Obrysy tvoří uzavřené křivky, vrtání skutečné kružnice. Drážka má obrys požadovaného úběru. Zaoblení a sražení celé hrany znázorňuje úsečka podél příslušné hrany. Zvolte vlastní jednoznačné předpony vrstev pro jednotlivé druhy operací. Název může mít až 60 písmen bez diakritiky, číslic, teček, pomlček či podtržítek.

- `DRILL_DEPTH_12.5` označuje slepé vrtání do hloubky 12,5 mm, `DRILL_THRU_18` průchozí vrtání 18 mm.
- `CONTOUR_OUTER` ponechá oblast uvnitř obrysu a odebere okolí v zadané hloubce. `INNER` odebírá jeho vnitřek.
- `ROUND_X-_R_3_DEPTH_3` určuje zaoblení R3 u hrany X−. U sražení W značí rozměr na pracovní ploše a A úhel od této plochy.

Vrtání má U a V ve středu, obdélníky a nepravidelné obrysy uvádějí minimum obálky. Přesnou geometrii polygonu určuje uspořádaný seznam vrcholů. Pro kontury se neprovádí korekce průměru nástroje.

Profil woodWOP připravuje geometrii pro import CAD. Výběr technologie, nástroje, korekce, bezpečných drah a polohy upnutí je úkolem konkrétního CAM a postprocesoru. [HOMAG popisuje rozpoznávání geometrie při importu DXF](https://www.homag.com/fileadmin/software/brochures/cnc/Software-CNC-en.pdf#page=4) a samostatně [pravidla vrstev a kontrolu po převodu v DXF-Postprozessor Basic](https://www.homag.com/fileadmin/software/downloads/woodwop-dxf_import_basic.pdf). Předpony v Dílně jsou vlastní a automatickou kompatibilitu s konkrétním převodníkem je nutné ověřit na místě. Přímé programy MPR/MPRX se negenerují. Import na skutečné pile ani v licencované instalaci woodWOP nebyl ověřen.

### STEP

Modul používá Open CASCADE, geometrické modely B-rep a výměnný soubor ISO 10303-21. V testované verzi jádra má STEP schéma AP214. Výchozí hranol nebo profil se obrábí objemovým odečtením nástrojů. Vrtání, oblouky a válcové plochy zůstávají analytické. Pásky jsou započítané v konečném rozměru, materiálová skladba a samostatné pásky jsou uvedené v tabulkách. Položka kování poskytuje kusovníkový údaj a případné vrtání. Sama o sobě nepřidává geometrický model zařízení.

## Reprodukce kontroly

V kořeni zdrojů s připraveným prostředím Pythonu a dostupným Node.js spusťte v PowerShellu

```powershell
deps/env/Scripts/python tests/production30_test.py
$env:DILNA_CATALOG = '1'
deps/env/Scripts/python tests/production30_catalog_test.py
```

První sada ověřuje mimo jiné šest stran, přesné objemy, zrcadlenou polohu, natočenou sestavu, přídavky, tisk v pracovním vlákně a zachování starého souboru při chybě. Druhá zahrnuje celý katalog a neprázdné předvolby editoru. Při jednom kontrolním běhu vzniklo z 211 výrobků celkem 4 055 dílců, 280 nářezových desek a 8 372 souborů. Zápis archivu o 50 546 143 bajtech trval 38,56 s. Celá zkouška trvala 85,13 s včetně načtení všech STEP, kontroly obálek dílců s tolerancí 0,0001 mm, porovnání objemů sestav, auditu DXF, čitelnosti XML a kontroly CRC. Výkon závisí na počítači, zátěži a konkrétních operacích. Tato zkouška ověřuje datový přenos, přesnost výroby na stroji se posuzuje odděleně.
