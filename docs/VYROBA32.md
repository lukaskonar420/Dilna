# Dílna 3.2.0 · předání a první kus

## Vlastní skříň

- Stiskněte **B**, otevřete **Navrhnout v nárysu** a vyberte pole. Přidejte příčku nebo ji vytáhněte v ploše nárysu. Volná police počítá s vůlí 1 mm na každém konci. Přední a zadní kótu podpěrky zadáváte pro levý konec. Po změně rozměrů zkontrolujte světlosti.
- Pro jednu pevnou polici vyberte styk boku a příslušné police v **Konstrukci → Spoje**. Nastavte konkrétní opakování. Volba **Pevná police** může změnit šířku, aby dílec dosedl na oba boky. Návrh potvrďte až po kontrole obou konců a počtu otvorů. U korpusu na kolíky Ø8 × 30 jsou zkušební hloubky 12 a 20 mm. Vlastní vrták vyžaduje kontrolu hrotu, zbytku a uložení podle vzorku.
- Pro pant vyberte stojinu a křídlo. Zkontrolujte stranu, typ naložení, podložku, upevnění, mezeru a počet pantů. **J** přiblíží kování. U ukázky Blum je miska Ø35 mm na rubu, 23 mm od příslušné boční hrany a první 120 mm odspodu. U vestavěné skříně ve styku třetí stojiny a druhého křídla vychází s nulovou podložkou odstup asi 0,17 mm. Varianta 71B3590 s podložkou 173H7130 má odstup asi 3,17 mm. Před použitím ověřte konkrétní provedení, nosnost, těžké či široké čelo a otevření vedle zdi. Pohyb v modelu je orientační.
- Předlohy lze měnit a uložit do knihovny. Při zániku cíle ověřte výjimky a nákup. Původní zkušební projekty ve složce `samples/3.1` jsou historická testovací data. Vygenerujte si aktuální podklady novým exportem.

## Předat do výroby

Otevřete **Výroba → Předat do výroby**. Filtr tabulky ovlivňuje jen zobrazení. Rozsah předání určuje výběr nahoře. Při chybějícím protikusu doplňte celý projekt. Zkontrolujte kódy, tloušťky, skladové formáty, ořez po obvodu, řez, kresbu a všechny čtyři hrany. Materiál uvedený jen dekorem, neúplný kód pásky nebo chybějící spojovací materiál vyžaduje potvrzení dílny. Odhady spotřeby jsou samostatné. Kliknutím na hlášení přejdete na dílec nebo nastavení. Rozdíl proti poslednímu exportu je k dispozici během aktuální relace.

Referenční STEP a výkres používají hotový rozměr. U profilu CSV uveďte, která strana odečítá pásky. U obrábění zvolte skutečný stav. Upnutí před olepením může zakrýt vrt v hraně a je pak blokováno. Převody neověřených obrysů nepoužívejte. Při pochybnosti zvolte **NÁHLED – NEVYRÁBĚT**. Stav upnutí, původní stranu a osy obsahuje CSV/upnuti.csv. DXF má jednotky mm. Nulový roh je v minimu obou souřadnic. Při pohledu na rub zůstávají kóty od stejného fyzického počátku. Otočení po létech mění rovněž polohu vrtů. Polohu stolu, skříně nebo kamery v místnosti na obrábění nepřenášejte.

## Měřicí vzorek · Zkušební dvojice

1. V **Soubor → Ukázkové projekty** otevřete dvojici. Všechny pásky s kódy 0001 až 0004 jsou zkušební. Deska má po olepení 600 × 400 × 18 mm. Levá, pravá, zadní a přední páska má postupně 2 / 1 / 0,8 / 2 mm. Totéž pořadí přídavků je 3 / 5 / 4 / 6 mm.
2. Jádro má 597 × 397,2 a hrubý formát 605 × 407,2 mm. Na horní ploše hotové desky měřte 37 mm zleva a 64 mm zezadu. Zkušební vrt má Ø5 a hloubku 11 mm. Od stejného rohu vychází na jádře 35 a 63,2 mm, na hrubé desce 38 a 67,2 mm. Na spodní ploše měřte 511 mm zleva a 273 mm zezadu, Ø7 do 9 mm.
3. Pro kontrolu spojení vrtejte levou hranu až po olepení podle schválené technologie. Osa Ø8 je 109 mm zezadu a 9 mm odspodu, hloubka 22 mm. Protikus 18 × 80 × 96 mm začíná 69 mm od zadní hrany. Na jeho pravé ploše měřte 40 mm zezadu a 9 mm odspodu. Vrt má hloubku 10 mm. Vzorek ověřuje souosost. Jeden kolík neslouží jako nosný spoj skříně.
4. Zaznamenejte verzi příjemce, revizi dat, upnutí, nástroj, naměřené odchylky a výsledek sesazení. Při změně materiálu, profilu nebo revize ověření zopakujte.

## Rozsah ověření a podklady

Předání je lokální. Interní kontroly nepokrývají skutečnou montáž, toleranci nástroje, nosnost každé kombinace nebo průchod konkrétním CAM. Podklady pro pilu či DXF vyžadují mapování u příjemce. U MOVENTO ověřte i záchyty a přípravek pro šikmé vrtání. Rozlišení souřadnic při čtení dat je výpočetní kontrola, nikoli povolená montážní odchylka.

- Propojení parametrů s kováním a výběru dílce s modelem vychází z porovnání [konfigurátoru Blum](https://www.blum.com/cz/cs/services/planning-construction-product-selection/cabinet-configurator/) a [seznamu dílců OpenCutList](https://docs.opencutlist.org/features/parts/parts-list).
- Pro montážní rozsahy byly porovnávány samostatné listy [Blum 110°](https://d2.blum.com/services/BEC003/clp0001-td-032_td_dok_bau_%24sen_%24aof_%24v4.pdf#page=3), [Hettich](https://www.hettich.com/fileadmin/Media_Center/Catalogue/Sensys_and_Intermat_Hinge_Brochure_WEB.pdf) a [Häfele](https://www.hafele.com/us/en/product/wood-dowel-fluted/P-00861501/). Kódy a upevnění vždy ověřte pro skutečný nakoupený kus.
- [Dřevoobchod Doležal](https://drevoobchoddolezal.cz/navod-formular-narez/) zadává délku podle směru let. [intelliDivide](https://docs.homag.cloud/docs/en/intellidivide-tutorial-importing-data) vyžaduje přiřazení sloupců. [Pokyny HOMAG k DXF](https://www.homag.com/fileadmin/software/downloads/woodwop-dxf_import_basic.pdf) určují zápis vrstev pro konkrétní převod. Připravené profily jsou výchozí nastavení k místní zkoušce.
