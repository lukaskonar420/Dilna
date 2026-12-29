# Jak funguje Dílna 3.2.0

Pro spuštění použijte [návod a příkazy v README](../README.md#spuštění-ze-zdrojů). Hlavní proces je v `app/main.py`. Rozhraní z `app/index.html` potřebuje jeho lokální komunikační kanál a nelze je samostatně otevřít jako webovou stránku.

## Hranice modulů

1. Python 3.12 a PySide6 zajišťují proces, životní cyklus okna, systémové dialogy, lokální ZIP, vektorový tisk a spouštění výpočtů. Pro zobrazení používáme ve Windows nativní okno WebView2 s virtuální lokální adresou a omezením původu. Bez tohoto modulu se spouští Qt WebEngine z PySide6. Ani jeden způsob nepotřebuje webový server. Nepoužívá se účet ani vzdálené API.
2. app/native.js posílá přes zprávy WebView2 a app/windows30.py nebo přes QWebChannel očíslované požadavky do Bridge v main.py. Pouze nativní část vybírá cesty k souborům. Import glTF převádí lokální související soubory na vložená data. Importovaným projektům nepřidělujte právo spouštět skripty.
3. project.js vytváří verzi 1 a omezenou historii 80 změn. Transakce se nejprve ověří nad pracovní kopií. Vložená data modelů se sdílejí jako neměnná. storage.py zapisuje ZIP s projekt.json, komprimuje, synchronizuje, vytváří .bak a publikuje přes os.replace. Obnova zkouší aktuální soubor a následně jeho zálohu. Limit rozbaleného JSON je 384 MB.
4. furniture.js generuje komponenty v místních osách, jejich klíče, povrchy a parametry. geometry.js řeší transformace, směrované vazby, rozměry, kolize a otvory. catalog.js drží příklady a barvy. library.js spravuje uživatelský katalog. editor.js řídí výběr, vstup, historii, import, soubory a režimy. ui.js, inspector.js, sketch.js a style.css tvoří rozhraní.
5. cad.py vystaví uzavřený drát, plochu, objem, strom navazujících operací a zkontroluje BRepCheck. Do vykreslení přenáší vedle receptu síť a vzorkované hrany. Při změně parametrů přepočítá původní operace. Importovaný STEP uchovává i původní soubor. Nemá historii cizího CAD. solver.py vyhodnotí rezidua, tlumený krok nejmenších čtverců a numerickou hodnost. U jedné skici omezuje numerické řešení na 80 bodů a 160 vazeb. Vlastní B-rep jádro nevzniká.
6. drawing.js odvozuje SVG z modelu pro půdorys, nárys a PDF. meshes.js generuje prostorové skupiny a fyzické UV. viewport.js obsluhuje kameru, GPU, měření a export. Zachovává nezměněné skupiny a znovu používá modely, materiály a textury. Render Cycles se spouští v odděleném procesu na dočasném GLB. Prochází jen viditelné objekty. Po výpočtu se obraz přesune do cíle atomickým zápisem. Zastavení procesu zachovává původní soubor.

## Konstrukce, nářez a výroba

- `builder.js` upravuje pracovní kopii výrobku s historií 60 kroků. Změnu ověří postupně `solveProduct` v `builder-model.js`, `pieces` ve `furniture.js` a `builderFeatures` v `production30.js`. Neplatnou změnu vrátí. Potvrzený výrobek předá do historie projektu jako jednu změnu.
- `builder-groups30.js` používá pro vnořené sestavy cesty oddělené lomítkem. Kopie přesměruje vnitřní odkazy na nové identifikátory a zachová vazby ven ze sestavy. Rozmístění s rovnoměrnými mezerami a mřížka používají výrazy vyhodnocované v `builder-expr.js`. Panely a místní nabídky spravuje `builder-workspace30.js`.
- `builder3d.js` řídí vlastní plátno Three.js, kameru a překreslení při změně scény. `builder3d-scene.js` zajišťuje výběr paprskem a opakované použití sítí. Geometrii v `builder3d-shape.js` využívá i zobrazení místnosti. Kóty a popisky kreslí `builder3d-hud.js`, rovinné pohledy SVG vytváří `builder-view.js`. U složitých průniků může náhled zobrazit jen obrysy operace. Objem pro STEP se sestavuje samostatně.
- `machining30-panel.js` odděluje rozepsaný formulář od uloženého uzlu. `machining30-model.js` vyhodnotí rozměry, obrábění, hrany a kování pro každý fyzický dílec. U zásuvky určuje část přípona klíče. Souřadnice U a V leží v pracovní ploše, hloubka míří dovnitř. Zrcadlení uzlu zpracuje tento modul, zrcadlení celého výrobku až `production30.js`.
- `production30.js` připraví výrobní data `dilna.production/1` v milimetrech se zavřenými čely a společnými identifikátory dílců. `cutting30.js` sestaví obdélníkový nářez průběžnými řezy s ohledem na vlákna a prořez. Negarantuje optimální využití desky. Díly mimo plán se vykazují zvlášť. `make30.js` obsluhuje profily Dílna, Formátovací pila, intelliDivide a woodWOP. Přenos CSV a CAD vyžaduje kontrolu v cílovém programu. MPR ani MPRX se negenerují.
- Po výběru souboru v `main.py` běží `production30.write_package` v pracovním vlákně. Ověří identifikátory, geometrii a nářez. Limit balíčku je 12 000 dílců a 100 000 operací. Moduly `production30_*.py` připraví tabulky CSV a XLSX, dokumentaci PDF, výkresy DXF a tělesa STEP pomocí OCCT. Až po dokončení zapíše `storage.atomic` výsledný ZIP do cíle.

Podrobné postupy popisují návody [Práce ve 3D](3D.md), [Obrábění, hrany a kování](OBRABENI.md) a [Výrobní podklady](EXPORT30.md).

Katalog a vyhledávání jsou v `components31.js`. Společný styk obou dílců zpracuje `joints31.js`, navazující operace `features31.js`. Ověření výrobních dat, upnutí, revize a kontroly exportů jsou v modulech `production32_*.py`. Kontrolní vstupy v `tests/fixtures` pocházejí z vlastních ukázek korpusu a skříně s panty, konkrétně z jejich výrobních dat `vyroba.json`.

## Okno, náhledy a výpočet

- Na Windows modul timing.py žádá v popředí jemnější časování přes timeBeginPeriod(1). Při deaktivaci okna a při ukončení páruje požadavek s timeEndPeriod. Příznak pro respektování žádosti se nastavuje pouze vlastnímu procesu. Pokud operační systém změnu nepřijme, program funguje s dostupným časováním.
- Vstup a výstup dokumentů používá pracovní vlákno. Identitu dokumentu mění hlavní vlákno po ověření dat. Každé okno rezervuje vlastní soubor přes QLockFile. Nepoužívá časový limit, který by přebral zámek živého okna.
- Prostorový index a instancování zpracovávají vykreslovací kopie. Výběr a export pracují s původní geometrií. Při ztrátě WebGL se během přerušení uvolní vazby Three.js na předchozí kontext, zdroje pro opětovné nahrání zůstanou v paměti. Náhledy používají samostatné objekty GPU.

### Od ukazatele ke scéně

- `cameraMotion.js` doplňuje OrbitControls. Při změně perspektivní kamery dopočítá mez natočení z výšky cíle a vzdálenosti kamery. Při přiblížení k podlaze zkrátí posun podél paprsku. V pravoúhlých pohledech zachovává přesné směry os. `refreshWalls` při tažení odloží krátký přechod přes hranu stěny. Po ustálení kamery vyžádá poslední potřebné překreslení.
- `viewport.js` zachytí při stisku bod zásahu a směr pohledu. `dragMotion.js` z nich odvodí měřítko v mm na pixel. Při pohledu k horizontu omezí vliv dělení velmi malou svislou složkou paprsku. Při nové události vychází posun z původního bodu. Zpracuje se poslední událost před vykreslením a konečná poloha při uvolnění tlačítka.
- Při prvním pohybu si `dragMotion.js` připraví vazby, polohy pro přichycení a omezení půdorysu. U vypuklé místnosti stačí průměty obálek vůči stěnám. U výklenků kontroluje průchod přes jednotlivé úsečky stěn. V místě kontaktu odečte ze zbývajícího posunu složku kolmou na stěnu. Kontrola se týká přímého 3D tahu při zapnutém přichytávání, pokud výběr i pevně navázané objekty začínají uvnitř místnosti. `editor.js` předává průběžnou polohu do náhledu vazeb a potvrzený přesun do historie.

### Překreslování a rozhraní

- Při změně projektu `viewport.js` rozpozná sdílené neměnné záznamy. Pokud se nezměnily zdroje, povrchy ani režim zobrazení, může vynechat opakovanou serializaci parametrů. Stále ověří pozici skupiny kvůli návratu z náhledu přesunu. Rámeček prvního vybraného předmětu se používá opakovaně.
- `drawing.js` odděluje vnější skupinu SVG s náhledem od vnitřní skupiny s potvrzeným posunem. Zrušení tahu odstraní pouze vnější transformaci. Změny úhlu a tvaru vedou k novému výpočtu projekce. `navigation.js` zachovává původní rozsah pro obnovení výkresu.
- `panel.js` obsluhuje vlastnosti. Při změně polohy samostatného předmětu umí `dom.js` změnit pouze souřadnice a natočení. Při změně vazeb nebo editaci formuláře znovu porovná obsah panelu. `gallery.js` sdílí správu karet mezi katalogem a knihovnou. Viditelné vzorky textur vybírá přes IntersectionObserver. `panelDrag.js` zachytí ukazatel, kreslí název tažené karty uvnitř stránky a při uvolnění ověří cíl v pracovní ploše. Přerušení tahu zruší náhled.

Bez nativního modulu běží editor v Qt WebEngine. Postup kompilace volitelného modulu je v [WebView2](WEBVIEW30.md). Render přes [samostatný skript pro Blender](../integrations/blender/README.md) používá pracovní adresář s GLB a JSON. Editor skript neimportuje.

## Katalog a uživatelská data

`app/catalog.json` obsahuje metadata 152 položek z Poly Haven, včetně původních adres, autorů a kontrolních součtů. `tools/prepare.py` nejprve ověří balíky Three.js a Lucide a vybere potřebné soubory do `app/three` a `app/icons`. Poté podle katalogu doplní modely, textury a HDRI do `app/assets`. Přepínač `--offline` umožňuje opětovné rozbalení z místních balíků v `deps` a ověření dat bez připojení. Žádné původní studijní archivy nejsou potřeba.

Knihovna JSON obsahuje templates (pole šablon s id, name, category, item, assets, materials) a materials (slovník položek podle id). Klíč dekoru musí být jedinečný. Položka používá kind materials, id, name, family, dimensions_mm [šířka, výška], maps s vloženými URL data:image, případně rough, metal, opacity a ior. Mapy baseColor jsou sRGB, normalGL a arm lineární, ARM znamená R okolní stínění, G drsnost a B kovovost. Výrobce lze evidovat v owner, zdroj v source a licenci v license. Pro výchozí tvar si vyexportujte vlastní knihovnu. Vložené binární přílohy přenášejte pouze se souhlasem vlastníků.
