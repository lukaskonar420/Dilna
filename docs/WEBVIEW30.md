# Dílna pro Windows · Volitelný modul WebView2

Okno, nabídky souborů a práce s daty zůstávají v aplikaci Qt. Na podporovaných počítačích používá editor nativní podřízené okno WebView2. Pro jeho spuštění postačí nainstalovaný Microsoft Edge WebView2 Evergreen Runtime. Dílna žádný prohlížeč nestahuje ani neinstaluje.

## Sestavení modulu x64

Na vývojovém počítači je potřeba Visual Studio 2022 nebo Build Tools s kompilátorem MSVC pro x64, Windows SDK a PowerShell. Z kořene zdrojových kódů spusťte tento příkaz.

```powershell
& .\tools\webview30.ps1
```

Skript při prvním spuštění získá [oficiální SDK Microsoft.Web.WebView2 1.0.4443.33](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33) z NuGetu. Ověří kontrolní součet SHA-256 uložený ve skriptu a rozbalí potřebné hlavičky, statický zavaděč a licenční soubory do adresáře projektu. Pro sestavení bez připojení připravte stejný soubor `deps/webview2-1.0.4443.33/Microsoft.Web.WebView2.1.0.4443.33.nupkg` a použijte následující příkaz.

```powershell
& .\tools\webview30.ps1 -Offline
```

Před novým sestavením zavřete instance spuštěné z téhož vývojového adresáře. Windows může používanou DLL zamknout. Kompilace nemění systémové nastavení ani globální cesty. Na konci skript pomocí `dumpbin` ověří osm exportů a zkontroluje statické přilinkování zavaděče a knihovny běhového prostředí C++.

Po sestavení načítá editor přímo `build/webview30/WebView30.dll`. Ve stejné složce najdete podmínky SDK v souborech `WebView2-LICENSE.txt` a `WebView2-NOTICE.txt`. Při spuštění s přepínačem `--qt` použijete místo tohoto modulu Qt WebEngine.

## Spuštění a ukončení

Volání probíhají na vlákně uživatelského rozhraní v režimu COM STA. Toto vlákno vlastní rodičovské HWND a zpracovává zprávy Windows. Zpětná volání nejprve předávají řetězce do fronty Qt. Teprve po jejich návratu může host otevřít modální dialog, přejít na náhradní zobrazení nebo zavřít okno. Tento postup vychází z [vláknového modelu WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/threading-model).

Všechny exporty používají `extern "C"` a `__stdcall`. V Pythonu používejte `ctypes.WinDLL`, pro ukazatele `ctypes.c_void_p`, pro UTF-16 `ctypes.c_wchar_p` a pro zpětné volání `ctypes.WINFUNCTYPE(None, c_wchar_p, c_wchar_p)`. Ukazatel na zpětné volání musí zůstat platný po celou dobu existence okna. Podpisy jsou následující.

```cpp
using Receive = void (__stdcall *)(const wchar_t* type, const wchar_t* value);
void* __stdcall CreateDilna(HWND parent, const wchar_t* webDirectory,
                            const wchar_t* profilePath, Receive receive);
void __stdcall ResizeDilna(void* instance);
void __stdcall FocusDilna(void* instance);
void __stdcall PostDilna(void* instance, const wchar_t* text);
void __stdcall DisposeDilna(void* instance);
void __stdcall TestDilna(void* instance, const wchar_t* javascript);
void __stdcall InputDilna(void* instance, const wchar_t* name, const wchar_t* jsonParams);
void __stdcall CaptureDilna(void* instance, const wchar_t* file);
```

1. Předejte platné HWND a dvě absolutní cesty na místním disku. Adresář statické aplikace musí obsahovat `index.html`. Profil WebView2 patří do samostatné zapisovatelné složky. Při chybě před zahájením asynchronní inicializace vrací `CreateDilna` nulový ukazatel.
2. Událost `ready` po dokončení přesné vstupní stránky přináší verzi runtime. První zpráva `message` od stránky může dorazit už během inicializace. Její hodnotou je původní řetězec. Host odpovídá pomocí `PostDilna`. Připravenost samotného 3D editoru potvrzuje samostatná zpráva aplikace `presented`.
3. Při změně rozměrů nebo polohy zavolejte `ResizeDilna`. Velikost se převezme z klientské plochy HWND. `FocusDilna` předá zaměření klávesnice editoru.
4. Při selhání inicializace přijde `error` s popisem chyby. Před dokončením spuštění může aplikace přejít na Qt WebEngine. Pokud se ukončí vykreslovací proces už otevřeného editoru, aplikace zachová poslední automatickou zálohu. Pro ruční volbu Qt je k dispozici parametr `--qt`.
5. Každý platný ukazatel uvolněte právě jednou pomocí `DisposeDilna` a vynulujte jej ještě na vlákně okna. Modul odpojí zpětné volání, zavře řadič a uvolní prostředky COM. Pozdní dokončení asynchronních požadavků drží jen slabý odkaz na okno.

## Hranice místního obsahu

- Jedinou povolenou hlavní stránkou je `https://dilna.invalid/index.html`. Virtuální hostitel odkazuje na složku aplikace na disku. Nevyžaduje místní HTTP server ani otevřený síťový port.
- Modul kontroluje zdroj zprávy i adresu hlavního dokumentu. Přijímá jen řetězce. Do JavaScriptu nevkládá objekt Pythonu ani nativní metody. Význam příkazů a jejich argumenty kontroluje host. Podrobnosti uvádějí [bezpečnostní doporučení Microsoftu](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security).
- [Filtr požadavků WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/webresourcerequested) povoluje zdroje mapovaného hostitele, jeho místní objekty `blob:` a vložená data `data:`. Ostatní zachycené požadavky obdrží stav 403. Navigace rámců, vyskakovací okna, externí protokoly, stahování a žádosti o oprávnění jsou blokované. Událost `blocked` uvádí druh zamítnutí bez přenosu URL nebo dat.
- Vypnuté jsou externí přetažení souborů, kontextová nabídka prohlížeče, vývojářské nástroje, automatické vyplňování, ukládání hesel a přibližování stránky. Přiblížení modelu obsluhuje editor.
- Počítadlo zachycuje rozhodnutí tohoto modulu. Další požadavky může zablokovat už politika obsahu HTML. Správa aktualizací systému a samostatného Evergreen Runtime zůstává na Windows.

## Místní kontrolní režim

Funkce `TestDilna`, `InputDilna` a `CaptureDilna` vyžadují přesný argument `--check` nebo `--batch` na příkazové řádce, dokončenou navigaci a shodu aktuální adresy. V běžném spuštění tyto příkazy nic neprovedou.

- `TestDilna` spustí zadaný kontrolní skript pouze z důvěryhodného nativního testu. Výsledek lze předat přes obvyklé zprávy stránky.
- `InputDilna` připouští jen `Input.dispatchMouseEvent` a `Input.dispatchKeyEvent` s parametry JSON. Komunikace probíhá uvnitř procesu přes API WebView2. Žádné vzdálené ladění se neotevírá.
- `CaptureDilna` zapíše PNG na určenou absolutní místní cestu. Po dokončení vrátí `capture` nebo `capture-error` a název souboru. Snímek zachycuje obsah webového okna. Pro kontrolu konečného skládání obrazu ve Windows je potřeba současně sledovat skutečné zobrazení na monitoru.
