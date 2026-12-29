# Vykreslení v Blenderu

[`cycles.py`](cycles.py) je samostatný skript pro Blender pod licencí **GPL-3.0-or-later**. Podle svého výběru se můžete řídit [verzí 3](COPYING) nebo kteroukoli pozdější verzí GNU GPL. Omezení pro použití editoru Dílna se na tento skript nevztahují.

## Spuštění z editoru

Pro běžnou práci v editoru a pohled 3D Blender nepotřebujete. Pro výpočet v Cycles použijte [Blender 4.5 LTS](https://www.blender.org/download/lts/4-5/). V PowerShellu v kořeni projektu nastavte skutečnou cestu k programu a spusťte editor ve stejném okně.

```powershell
$env:DILNA_BLENDER = 'C:\Program Files\Blender Foundation\Blender 4.5\blender.exe'
.\.venv\Scripts\python.exe -X utf8 app/main.py
```

Otevřete **Vizualizace** a zvolte výstup PNG nebo JPEG. Bez nastavené proměnné editor hledá také `Blender/blender.exe` v kořeni projektu. Blender se do Gitu nepřidává.

## Rozhraní skriptu

Blender spouští skript ve vlastním procesu. Poslední argument je adresář úlohy se soubory `scene.glb` a `job.json`. Skript čte z JSON parametry kamery, světla, nastavení renderu a cesty k HDRI a výstupu. Používejte pouze úlohy z důvěryhodných zdrojů. Souřadnice scény jsou v milimetrech. Výstupní obrázek se zapíše do souboru podle pole `output`.

```powershell
& $env:DILNA_BLENDER -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 --python .\integrations\blender\cycles.py -- 'C:\cesta\k\uloze'
```
