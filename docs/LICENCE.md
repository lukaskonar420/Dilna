# Původ součástí a práva

[Licence Dílny](../LICENSE) dovoluje jednotlivcům osobní nekomerční používání a soukromé úpravy. **Zákaz komerčního použití se týká vlastních částí Dílny.** Každou níže uvedenou samostatnou součást lze používat podle jejích vlastních podmínek. Odkaz na cizí dílo ani jeho uvedení v tomto přehledu nemění práva autora.

## Obsah repozitáře

| Co | Původ a podmínky |
| --- | --- |
| Editor, jeho vlastní dokumentace a ukázky | [Osobní nekomerční licence](../LICENSE). Na podklady třetích stran uvnitř ukázek se vztahují jejich původní licence. |
| [Skript pro Blender](../integrations/blender/cycles.py) | **GPL-3.0-or-later**, viz [text GPL v3](../integrations/blender/COPYING). Spouští ho samostatný proces Blenderu. Smíte jej použít a šířit podle GPL včetně komerčního využití samotného skriptu. |
| [Katalog modelů, povrchů a osvětlení](../app/catalog.json) | U každé položky je identifikátor, autor, odkaz na zdroj a licence. Soubory modelů, textur a HDRI pocházejí z [Poly Haven](https://polyhaven.com/license) pod [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Do pracovního adresáře se stahují zvlášť. |
| Miniatury v `app/thumbs`, obrázky a ukázkové návrhy | Náhledy vytvořené z geometrie modelů, předloh a scén editoru. Použité modely a materiály Poly Haven zůstávají pod CC0. Tato informace se nevztahuje na obsah webu Poly Haven, například na jeho vlastní náhledy. |
| Technické údaje a značky | Odkazy na podklady výrobců jsou v [knihovně](KNIHOVNA31.md), [přehledu spojů](SPOJE31.md) a [podkladech k závěsům](SPOJE32.md). Objednací kódy a názvy označují konkrétní výrobky. Dílna je nezávislý projekt. Uvedení značky neznamená spolupráci s výrobcem ani jeho schválení. |

## Závislosti získávané samostatně

Tento repozitář neobsahuje binární distribuci aplikace ani následujících knihoven. Jejich stažení pro místní použití nemění licenci Dílny. V prostředí Pythonu najdete podmínky jednotlivých vydání také v metadatech nainstalovaných balíčků.

| Součást | Podmínky a podklady |
| --- | --- |
| [Python 3.12](https://docs.python.org/3.12/license.html) | Licence PSF a doprovodné licence. |
| [Qt for Python, PySide6 a Shiboken](https://doc.qt.io/qtforpython-6/licenses.html) | Podle modulu a způsobu licencování. Viz [LGPL v3](licence/LGPL-3.0-only.txt) a [oznámení Qt WebEngine včetně Chromia](https://doc.qt.io/qt-6/qtwebengine-licensing.html). |
| [Open CASCADE Technology](https://dev.opencascade.org/resources/licensing) | Dílna používá OCCT pod [LGPL 2.1](licence/OCCT_LGPL_21.txt) s [výjimkou OCCT](licence/OCCT_LGPL_EXCEPTION.txt). [OCP](https://github.com/CadQuery/OCP) používá [Apache 2.0](licence/OCP.txt). |
| [NumPy](https://numpy.org/doc/stable/license.html), [ezdxf](https://github.com/mozman/ezdxf) | BSD a MIT, včetně dalších podmínek přibalených závislostí. |
| [Three.js](https://github.com/mrdoob/three.js) | MIT, po přípravě viz `app/three/LICENSE`. Doplňkové moduly mohou uvádět další podmínky přímo v souborech. |
| [Lucide](https://lucide.dev/license) | ISC a pro část ikon MIT, viz `app/icons/LICENSE`. |
| [WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33) | Volitelný modul pro Windows. Při místním sestavení se do `build/webview30` uloží také `WebView2-LICENSE.txt` a `WebView2-NOTICE.txt`. |
| [Blender](https://www.blender.org/about/license/) | Volitelný samostatný program pod GNU GPL s dalšími licencemi obsaženými v konkrétní verzi. |

## Upozornění na možné porušení práv

Respektuji práva autorů i ostatních držitelů práv. Pokud jsem něco uvedl nesprávně nebo použil bez potřebného oprávnění, prosím upozorněte mě prostřednictvím **Issues → New issue → Práva k obsahu**. Uveďte cestu k souboru nebo název položky, stručný popis problému a pokud možno veřejný odkaz na původní dílo či licenci. Osobní údaje ani neveřejné dokumenty do hlášení nevkládejte.

Upozornění prověřím, opravím chybné údaje a v případě potřeby odstraním veškerý dotčený obsah ze zveřejněného projektu, který spravuji.

**Rights concerns.** I respect the rights of authors and other rights holders. If you believe this project infringes your rights, please open a *Rights concern* issue with the file path or item name, a brief explanation and, if available, a public source. Please omit private information. I will review the report, correct any errors and remove all affected material from the project I maintain where necessary.
