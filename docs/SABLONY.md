# Vlastní šablony v Dílně 1.5

## Uložení skříně nebo celé kuchyně

1. Označte výrobek. Další objekty přidejte pomocí **Ctrl + kliknutí**. U kuchyně zahrňte i pracovní desku a všechny skříňky, které ji podpírají.
2. V nabídce **Sestava** zvolte **Uložit šablonu**. Vyplňte jméno a vyberte kategorii nebo napište novou.
3. Po uložení se v knihovně otevře cílová kategorie. Náhled se vytvoří automaticky. Větší sestava může potřebovat několik sekund.
4. V dalším projektu otevřete **Katalog** klávesou **K**. Použijte filtr **Vlastní** nebo **Sestavy**, případně hledejte podle názvu, šířky nebo jména uvnitř sestavy. Diakritiku můžete vynechat.
5. Zvolte **Vložit do projektu**, dvojklik na kartu nebo **Enter**. Z levého panelu lze kartu také přetáhnout na vybrané místo. Vložení celé sestavy vrátíte jediným **Ctrl + Z**.

## Co se přenáší

Každá vložená kopie má vlastní dílce, parametry, vazby, materiály a skupiny. V sestavě zůstanou vnořené skupiny i jejich názvy. Zvětšíte-li například šířku dřezové skříňky z 800 na 950 mm, navázaná sousední skříňka se posune o 150 mm a propojená deska se prodlouží. Výřez zůstane nad dřezem. Aby to fungovalo, musí být vazby nastavené už při ukládání.

Vazby na stěny původní místnosti a na objekty mimo výběr se odpojí. Deska uložená bez některé podpory si ponechá tvar a výřezy, ale přestane sledovat skříňky. Při vložení zkontrolujte polohu, případnou šikminu a kolize. Pokud se sestava do místnosti nevejde, Dílna na to upozorní.

## Změny v katalogu

- **Upravit** mění jméno, kategorii a dostupné výchozí rozměry nebo parametry. U sestavy rozbalte název konkrétního výrobku. Hodnoty řízené vazbou se přepočítají.
- **Varianta** vytvoří novou šablonu s upravenými hodnotami. Funguje i pro vestavěný nábytek. **Duplikovat** rovnou uloží samostatnou kopii vlastní šablony.
- Chcete-li změnit konstrukci, vložte šablonu do projektu, proveďte změny a uložte celý výběr znovu. U objektů ze stejné původní šablony můžete vybrat **Aktualizovat původní** a potvrdit přepsání. Při změně složení je bezpečné vytvořit novou šablonu.
- Hvězdička přidá položku do **Oblíbených**. **Odebrat** smaže vlastní šablonu po potvrzení. Dříve vložené výrobky v projektech se úpravou ani smazáním šablony nezmění.

## Přenos na jiný počítač

V detailu vlastní šablony zvolte **Export JSON**. Pro zálohu celé knihovny zvolte u levého panelu ikonu složky **Vlastní knihovna a import** a **Exportovat knihovnu**. Na druhém počítači ve stejné nabídce použijte **Importovat knihovnu**. Opakovaný import přeskočí stejné identifikátory. Pokud chcete dvě odlišné verze vedle sebe, vytvořte před exportem variantu.

Použité uživatelské textury, připojené soubory modelů a zdroje STEP mohou soubor výrazně zvětšit. Vestavěné dekory a modely se načítají ze složky `app/assets`. U starších šablon z verze 1.0 bez obrázku vzniká náhled až při zobrazení karty. Při nedostupném 3D náhledu lze uložený výrobek nadále použít.
