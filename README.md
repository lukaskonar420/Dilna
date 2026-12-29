# Dílna 3.2.0

Český editor pro návrh nábytku a interiérů ve Windows x64. V jedné místnosti můžete poskládat kuchyň, navrhnout skříň na míru, zkontrolovat vrtání a připravit výkresy, kusovník i nářez. Po úvodním stažení závislostí pracuje editor offline.

**Pouze pro osobní nekomerční použití.** Zdrojový kód si můžete stáhnout a soukromě upravit pro vlastní potřebu. Komerční použití včetně práce pro zákazníky, interního použití ve firmě a výroby na prodej je zakázáno. Podrobnosti najdete v [licenci Dílny](LICENSE). [Samostatný skript pro Blender](integrations/blender/README.md) zůstává pod GPL-3.0-or-later. [Cizí součásti](docs/LICENCE.md) mají vlastní licence.

*Personal, non-commercial use and private modifications only. No commercial use of the editor. The standalone Blender script and third-party components have their own licenses.*

![Návrh kuchyně v Dílně s pohledem 3D, půdorysem a nárysem](samples/editor.png)

## Práva k obsahu a kontakt

Respektuji práva ostatních autorů a nechci zveřejněním Dílny porušit ničí práva. Pokud máte za to, že některý soubor, model, údaj nebo jiný obsah zasahuje do vašich práv, otevřete prosím v tomto repozitáři **Issues → New issue → Práva k obsahu**. Uveďte, o jakou položku jde a v čem vidíte problém. Pokud můžete, připojte veřejný odkaz na zdroj. Hlášení je veřejné, proto nevkládejte osobní údaje ani neveřejné dokumenty.

**Podnět prověřím, případné chyby opravím a v případě potřeby odstraním veškerý dotčený obsah z projektu, který spravuji.** [Podrobnosti a hlášení v angličtině](docs/LICENCE.md#upozornění-na-možné-porušení-práv)

## Spuštění ze zdrojů

Potřebujete Windows x64, Python 3.12 pro x64 a při první přípravě připojení k internetu. V PowerShellu otevřete kořen projektu, kde leží `requirements.txt`. Ověřte příkazem `python --version`, že používáte Python 3.12.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements.txt
.\.venv\Scripts\python.exe -X utf8 tools/prepare.py
.\.venv\Scripts\python.exe -X utf8 app/main.py
```

Přípravný skript získá Three.js, ikony Lucide a přibližně 475 MiB dat z [Poly Haven](https://polyhaven.com/). Každý soubor ověří podle SHA-256. Po přerušení spusťte skript znovu, ověřené soubory použije z disku. Při dalším spuštění editoru stačí poslední příkaz.

- Editor používá Qt WebEngine, případně [volitelný modul WebView2](docs/WEBVIEW30.md). Při potížích s obrazem přidejte za `app/main.py` přepínač `--safe-ui`.
- Pro práci ve 3D stačí editor. Pro [render v Cycles](samples/Kuchyně%20L%20–%20Cycles.png) nastavte [cestu k samostatnému Blenderu](integrations/blender/README.md).
- Knihovna, automatická obnova a předvolby jsou v `%LOCALAPPDATA%\DilnaStudio32`. Vlastní projekty ukládejte mimo repozitář.

## První návrh

1. Přes **Soubor → Ukázkové projekty** otevřete **Korpus na kolíky**. Pomocí **Ctrl+Shift+S** si uložte pracovní kopii.
2. Vyberte výrobek a zvolte **Upravit konstrukci**. Pro vlastní návrh stiskněte **B → Navrhnout v nárysu**, přidejte příčku a do vybraného pole vložte polici.
3. Na kartě **Spoje** zkontrolujte styky a otvory. Klávesou **J** přiblížíte kování. Ve **Výrobě** vyzkoušejte kusovník a nářez.
4. Pro kontrolní podklady zvolte **NÁHLED – NEVYRÁBĚT**. Před skutečnou výrobou ověřte rozměry, vůle, kování, upnutí a souřadnice na zkušebním kusu. Soubory DXF a STEP popisují geometrii. Pro řízení stroje potřebujete odpovídající CAM a postprocesor.

## Dokumentace

| Oblast | Kde začít |
| --- | --- |
| Ovládání | [Návod se 40 postupy](docs/Navod.html) otevřete po stažení v prohlížeči. [Ukázkové projekty](samples) obsahují také knihovny JSON. |
| Návrh | [Vzorce](docs/KONSTRUKCE.md), [3D konstrukce](docs/3D.md) a [šablony](docs/SABLONY.md) |
| Kování | [Výrobní knihovna](docs/KNIHOVNA31.md), [párové vrtání](docs/SPOJE31.md), [závěsy a vůle](docs/SPOJE32.md) a [obrábění](docs/OBRABENI.md) |
| Výstupy | [Kusovník](docs/VYROBA31.md), [nářez a formáty](docs/EXPORT30.md) a [kontrola prvního kusu](docs/VYROBA32.md) |
| Kód a podklady | [Architektura](docs/ARCHITEKTURA.md), [studijní zdroje](docs/REFERENCE.md) a [původ součástí](docs/LICENCE.md) |

## Ověření

Pro JavaScript použijte Node.js 24. Po přípravě prostředí spusťte z kořene projektu tyto příkazy.

```powershell
node --test tests/*.test.js
.\.venv\Scripts\python.exe -X utf8 -m unittest discover -s tests -p '*_test.py'
```

Pro samotné jednotkové testy stačí při přípravě `tools/prepare.py --web-only`. Pro běžnou práci v editoru spusťte přípravu bez tohoto přepínače. Historické srovnávací testy přeskočí nedostupná starší vydání.
