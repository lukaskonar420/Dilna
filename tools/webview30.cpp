// Native child of a Qt-owned HWND. All calls and callbacks run on its GUI STA.
// The WebView owns no Python objects or host methods. Its only bridge is a
// string channel, gated on both the top-level URL and the message sender.
#include <windows.h>
#include <shellapi.h>
#include <shlwapi.h>
#include <wrl.h>
#include <cwchar>
#include <memory>
#include <string>
#include <utility>
#include "WebView2.h"
#include "WebView2EnvironmentOptions.h"

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Make;
using Receive = void (__stdcall *)(const wchar_t*, const wchar_t*);
#define EXPORT extern "C" __declspec(dllexport)
#define REQUIRE(call) do { const HRESULT result_ = (call); if (FAILED(result_)) return result_; } while (0)

namespace {
constexpr wchar_t host[] = L"dilna.invalid";
constexpr wchar_t document[] = L"https://dilna.invalid/index.html";
constexpr COREWEBVIEW2_COLOR background{255, 0x19, 0x1c, 0x21};
struct StringResult {
    LPWSTR value = nullptr;
    ~StringResult() { CoTaskMemFree(value); }
    StringResult() = default;
    StringResult(const StringResult&) = delete;
    StringResult& operator=(const StringResult&) = delete;
};

bool exact(PCWSTR url) noexcept { return url && wcscmp(url, document) == 0; }
bool trusted(ICoreWebView2* web) noexcept {
    StringResult source;
    return web && SUCCEEDED(web->get_Source(&source.value)) && exact(source.value);
}
template<size_t N> bool prefix(PCWSTR url, const wchar_t (&text)[N]) noexcept {
    return url && wcsncmp(url, text, N-1) == 0;
}
bool localResource(PCWSTR url) noexcept {
    // Include the slash. No userinfo, ports, suffix domains or file:// URLs.
    return prefix(url, L"https://dilna.invalid/") || prefix(url, L"blob:https://dilna.invalid/")
        || prefix(url, L"data:");
}
bool localPath(PCWSTR path) noexcept {
    if (!path || !path[0] || path[1] != L':' || (path[2] != L'\\' && path[2] != L'/')) return false;
    const wchar_t root[] = {path[0], L':', L'\\', 0};
    const auto drive = GetDriveTypeW(root);
    return drive == DRIVE_FIXED || drive == DRIVE_REMOVABLE || drive == DRIVE_RAMDISK;
}
bool testing() noexcept {
    int count = 0;
    auto argv = CommandLineToArgvW(GetCommandLineW(), &count);
    bool result = false;
    if (argv) {
        for (int i = 1; i < count; ++i) {
            if (wcscmp(argv[i], L"--check") == 0 || wcscmp(argv[i], L"--batch") == 0) result = true;
        }
        LocalFree(argv);
    }
    return result;
}

// Keep late async completions safe after the parent has already been closed.
// Every COM callback holds either a weak_ptr or only a policy constant.
struct View final : std::enable_shared_from_this<View> {
    HWND parent;
    Receive receive;
    const bool test = testing();
    bool ready = false;
    bool failed = false;
    std::wstring directory;
    std::wstring version;
    ComPtr<ICoreWebView2Environment> environment;
    ComPtr<ICoreWebView2Controller> controller;
    ComPtr<ICoreWebView2_22> web;

    View(HWND window, Receive handler, PCWSTR path, PCWSTR runtime)
        : parent(window), receive(handler), directory(path), version(runtime) {}
    ~View() { close(); }
    void close() noexcept {
        receive = nullptr;
        if (controller) controller->Close();  // Detaches all registered events.
        web.Reset();
        controller.Reset();
        environment.Reset();
        parent = nullptr;
    }
    void notify(PCWSTR kind, PCWSTR value) const noexcept {
        if (receive) receive(kind, value);
    }
    void error(PCWSTR step, HRESULT result) noexcept {
        if (failed || !receive) return;
        failed = true;
        wchar_t text[196]{};
        swprintf_s(text, L"WebView2 · %ls (0x%08lX)", step, static_cast<unsigned long>(result));
        notify(L"error", text);
    }
    HRESULT size() const noexcept {
        if (!controller) return S_FALSE;
        RECT rect{};
        if (!GetClientRect(parent, &rect)) return E_HANDLE;
        REQUIRE(controller->put_Bounds(rect));
        return controller->NotifyParentWindowPositionChanged();
    }
    bool canTest() const noexcept { return test && ready && !failed && trusted(web.Get()); }

    HRESULT configure() {
        ComPtr<ICoreWebView2> base;
        REQUIRE(controller->get_CoreWebView2(&base));
        REQUIRE(base.As(&web));
        ComPtr<ICoreWebView2Controller4> child;
        REQUIRE(controller.As(&child));
        REQUIRE(child->put_DefaultBackgroundColor(background));
        REQUIRE(child->put_AllowExternalDrop(FALSE));
        ComPtr<ICoreWebView2Settings> settings;
        ComPtr<ICoreWebView2Settings6> options;
        REQUIRE(web->get_Settings(&settings));
        REQUIRE(settings.As(&options));
        REQUIRE(options->put_IsScriptEnabled(TRUE));
        REQUIRE(options->put_IsWebMessageEnabled(TRUE));
        REQUIRE(options->put_AreHostObjectsAllowed(FALSE));
        REQUIRE(options->put_AreDevToolsEnabled(FALSE));
        REQUIRE(options->put_AreDefaultContextMenusEnabled(FALSE));
        REQUIRE(options->put_AreDefaultScriptDialogsEnabled(FALSE));
        REQUIRE(options->put_IsStatusBarEnabled(FALSE));
        REQUIRE(options->put_IsBuiltInErrorPageEnabled(FALSE));
        REQUIRE(options->put_IsPasswordAutosaveEnabled(FALSE));
        REQUIRE(options->put_IsGeneralAutofillEnabled(FALSE));
        REQUIRE(options->put_IsZoomControlEnabled(FALSE));
        REQUIRE(options->put_IsPinchZoomEnabled(FALSE));
        REQUIRE(options->put_IsSwipeNavigationEnabled(FALSE));
        // This leaves text editing, clipboard keys and the app's keydown
        // handlers available. No keyboard hook is installed.
        REQUIRE(options->put_AreBrowserAcceleratorKeysEnabled(FALSE));
        REQUIRE(web->SetVirtualHostNameToFolderMapping(host, directory.c_str(), COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY));
        const auto weak = weak_from_this();
        const auto blocked = [weak](PCWSTR reason) noexcept {
            // Report the kind of refusal only. Never return untrusted URLs,
            // filesystem paths or page payloads to diagnostic logs.
            if (const auto self = weak.lock()) self->notify(L"blocked", reason);
        };
        EventRegistrationToken token{};
        REQUIRE(web->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
            [blocked](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
                StringResult uri;
                if (FAILED(args->get_Uri(&uri.value)) || !exact(uri.value)) {
                    blocked(L"navigation");
                    return args->put_Cancel(TRUE);
                }
                return S_OK;
            }).Get(), &token));
        REQUIRE(web->add_FrameNavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
            [blocked](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
                blocked(L"frame");
                return args->put_Cancel(TRUE);
            }).Get(), &token));
        REQUIRE(web->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
            [blocked](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
                blocked(L"popup");
                return args->put_Handled(TRUE);
            }).Get(), &token));
        REQUIRE(web->add_LaunchingExternalUriScheme(Callback<ICoreWebView2LaunchingExternalUriSchemeEventHandler>(
            [blocked](ICoreWebView2*, ICoreWebView2LaunchingExternalUriSchemeEventArgs* args) -> HRESULT {
                blocked(L"external-scheme");
                return args->put_Cancel(TRUE);
            }).Get(), &token));
        REQUIRE(web->add_DownloadStarting(Callback<ICoreWebView2DownloadStartingEventHandler>(
            [blocked](ICoreWebView2*, ICoreWebView2DownloadStartingEventArgs* args) -> HRESULT {
                blocked(L"download");
                REQUIRE(args->put_Cancel(TRUE));
                return args->put_Handled(TRUE);
            }).Get(), &token));
        REQUIRE(web->add_PermissionRequested(Callback<ICoreWebView2PermissionRequestedEventHandler>(
            [blocked](ICoreWebView2*, ICoreWebView2PermissionRequestedEventArgs* args) -> HRESULT {
                blocked(L"permission");
                return args->put_State(COREWEBVIEW2_PERMISSION_STATE_DENY);
            }).Get(), &token));
        ComPtr<ICoreWebView2WebResourceResponse> forbidden;
        REQUIRE(environment->CreateWebResourceResponse(nullptr, 403, L"Forbidden",
            L"Content-Type: text/plain\r\nCache-Control: no-store", &forbidden));
        REQUIRE(web->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
            [forbidden,blocked](ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT {
                ComPtr<ICoreWebView2WebResourceRequest> request;
                StringResult uri;
                if (SUCCEEDED(args->get_Request(&request)) && request &&
                    SUCCEEDED(request->get_Uri(&uri.value)) && localResource(uri.value)) return S_OK;
                blocked(L"resource");
                return args->put_Response(forbidden.Get());
            }).Get(), &token));
        REQUIRE(web->AddWebResourceRequestedFilterWithRequestSourceKinds(L"*",
            COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL, COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL));

        REQUIRE(web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
            [weak](ICoreWebView2* sender, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                const auto self = weak.lock();
                if (!self || !self->receive || self->failed || !trusted(sender)) return S_OK;
                StringResult source, message;
                if (SUCCEEDED(args->get_Source(&source.value)) && exact(source.value) &&
                    SUCCEEDED(args->TryGetWebMessageAsString(&message.value)) && message.value) {
                    self->notify(L"message", message.value);
                }
                return S_OK;
            }).Get(), &token));
        REQUIRE(web->add_ProcessFailed(Callback<ICoreWebView2ProcessFailedEventHandler>(
            [weak](ICoreWebView2*, ICoreWebView2ProcessFailedEventArgs* args) -> HRESULT {
                COREWEBVIEW2_PROCESS_FAILED_KIND kind{};
                if (SUCCEEDED(args->get_ProcessFailedKind(&kind)) &&
                    (kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED ||
                     kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED)) {
                    if (const auto self = weak.lock()) self->error(L"proces vykreslování", E_FAIL);
                }
                return S_OK;
            }).Get(), &token));
        REQUIRE(web->add_NavigationCompleted(Callback<ICoreWebView2NavigationCompletedEventHandler>(
            [weak](ICoreWebView2* sender, ICoreWebView2NavigationCompletedEventArgs* args) -> HRESULT {
                const auto self = weak.lock();
                if (!self || !self->receive || self->failed || self->ready) return S_OK;
                BOOL success = FALSE;
                if (FAILED(args->get_IsSuccess(&success)) || !success || !trusted(sender)) {
                    self->error(L"načtení index.html", E_FAIL);
                } else {
                    self->ready = true;
                    self->notify(L"ready", self->version.c_str());
                }
                return S_OK;
            }).Get(), &token));
        REQUIRE(size());
        REQUIRE(controller->put_IsVisible(TRUE));
        return web->Navigate(document);
    }

    HRESULT createController(ICoreWebView2Environment* env) {
        if (!IsWindow(parent)) return E_HANDLE;
        environment = env;
        StringResult runtime;
        if (SUCCEEDED(environment->get_BrowserVersionString(&runtime.value)) && runtime.value) version = runtime.value;
        ComPtr<ICoreWebView2Environment10> env10;
        ComPtr<ICoreWebView2ControllerOptions> creation;
        ComPtr<ICoreWebView2ControllerOptions3> appearance;
        REQUIRE(environment.As(&env10));
        REQUIRE(env10->CreateCoreWebView2ControllerOptions(&creation));
        REQUIRE(creation.As(&appearance));
        REQUIRE(appearance->put_DefaultBackgroundColor(background));
        return env10->CreateCoreWebView2ControllerWithOptions(parent, creation.Get(),
            Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
            [weak=weak_from_this()](HRESULT result, ICoreWebView2Controller* created) -> HRESULT {
                const auto self = weak.lock();
                if (!self || !self->receive) {
                    if (created) created->Close();
                    return S_OK;
                }
                if (SUCCEEDED(result) && !created) result = E_POINTER;
                if (SUCCEEDED(result)) {
                    self->controller = created;
                    try { result = self->configure(); } catch (...) { result = E_OUTOFMEMORY; }
                }
                if (FAILED(result)) self->error(L"nastavení okna", result);
                return S_OK;
            }).Get());
    }
    HRESULT start(PCWSTR profile) {
        const auto options = Make<CoreWebView2EnvironmentOptions>();
        if (!options) return E_OUTOFMEMORY;
        REQUIRE(options->put_TargetCompatibleBrowserVersion(L"124.0.2478.35"));
        REQUIRE(options->put_AllowSingleSignOnUsingOSPrimaryAccount(FALSE));
        REQUIRE(options->put_AreBrowserExtensionsEnabled(FALSE));
        REQUIRE(options->put_AdditionalBrowserArguments(
            L"--disable-background-networking --no-first-run --disable-sync --no-proxy-server "
            L"--host-resolver-rules=\"MAP * ~NOTFOUND\""));
        return CreateCoreWebView2EnvironmentWithOptions(nullptr, profile, options.Get(),
            Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [weak=weak_from_this()](HRESULT result, ICoreWebView2Environment* env) -> HRESULT {
                const auto self = weak.lock();
                if (!self || !self->receive) return S_OK;
                if (SUCCEEDED(result) && !env) result = E_POINTER;
                if (SUCCEEDED(result)) {
                    try { result = self->createController(env); } catch (...) { result = E_OUTOFMEMORY; }
                }
                if (FAILED(result)) self->error(L"prostředí", result);
                return S_OK;
            }).Get());
    }
};

using Handle = std::shared_ptr<View>;
View* view(void* instance) noexcept {
    return instance ? static_cast<Handle*>(instance)->get() : nullptr;
}
}  // namespace

EXPORT void* __stdcall CreateDilna(HWND parent, PCWSTR webDirectory, PCWSTR profilePath, Receive receive) noexcept {
    if (!receive || !IsWindow(parent) || GetWindowThreadProcessId(parent, nullptr) != GetCurrentThreadId()
        || !localPath(webDirectory) || !localPath(profilePath)) return nullptr;
    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return nullptr;
    try {
        StringResult version;
        if (SUCCEEDED(GetAvailableCoreWebView2BrowserVersionString(nullptr, &version.value)) && version.value) {
            auto handle = std::make_unique<Handle>(std::make_shared<View>(parent, receive, webDirectory, version.value));
            if (SUCCEEDED((*handle)->start(profilePath))) return handle.release();
        }
    } catch (...) {}
    CoUninitialize();
    return nullptr;
}
EXPORT void __stdcall ResizeDilna(void* instance) noexcept {
    if (const auto self = view(instance)) self->size();
}
EXPORT void __stdcall FocusDilna(void* instance) noexcept {
    const auto self = view(instance);
    if (self && self->controller) self->controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
}
EXPORT void __stdcall PostDilna(void* instance, PCWSTR text) noexcept {
    const auto self = view(instance);
    if (self && text && !self->failed && trusted(self->web.Get())) self->web->PostWebMessageAsString(text);
}
EXPORT void __stdcall DisposeDilna(void* instance) noexcept {
    if (!instance) return;
    const auto handle = static_cast<Handle*>(instance);
    (*handle)->close();
    delete handle;
    CoUninitialize();
}

// Native test entry points. No browser-facing handler can call any of them.
EXPORT void __stdcall TestDilna(void* instance, PCWSTR javascript) noexcept {
    const auto self = view(instance);
    if (self && javascript && self->canTest()) self->web->ExecuteScript(javascript, nullptr);
}
EXPORT void __stdcall InputDilna(void* instance, PCWSTR name, PCWSTR jsonParams) noexcept {
    const auto self = view(instance);
    if (!self || !name || !jsonParams || !self->canTest()) return;
    if (wcscmp(name, L"Input.dispatchMouseEvent") && wcscmp(name, L"Input.dispatchKeyEvent")) return;
    self->web->CallDevToolsProtocolMethod(name, jsonParams, nullptr);
}
EXPORT void __stdcall CaptureDilna(void* instance, PCWSTR path) noexcept {
    const auto self = view(instance);
    if (!self || !path || !self->canTest()) return;
    try {
        ComPtr<IStream> stream;
        if (localPath(path) && _wcsicmp(PathFindExtensionW(path), L".png") == 0 &&
            SUCCEEDED(SHCreateStreamOnFileEx(path, STGM_WRITE | STGM_CREATE | STGM_SHARE_EXCLUSIVE,
                FILE_ATTRIBUTE_NORMAL, TRUE, nullptr, &stream))) {
            const auto done = Callback<ICoreWebView2CapturePreviewCompletedHandler>(
                [weak=self->weak_from_this(), file=std::wstring(path), stream](HRESULT hr) mutable -> HRESULT {
                    if (SUCCEEDED(hr)) hr = stream->Commit(STGC_DEFAULT);
                    stream.Reset();
                    if (const auto current = weak.lock())
                        current->notify(SUCCEEDED(hr) ? L"capture" : L"capture-error", file.c_str());
                    return S_OK;
                });
            if (done && SUCCEEDED(self->web->CapturePreview(COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
                stream.Get(), done.Get()))) return;
        }
    } catch (...) {}
    self->notify(L"capture-error", path);
}
