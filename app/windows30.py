"""Direct WebView2 child surface in the Qt shell. No network listener or Python object exposed."""
import ctypes
import json
from pathlib import Path
from PySide6.QtCore import QTimer, Qt, Signal, Slot
from PySide6.QtWidgets import QWidget


def library_path(root, frozen):
    return root / ('_internal' if frozen else 'build/webview30') / 'WebView30.dll'


class WindowsView(QWidget):
    packet = Signal(str, str)
    ready = Signal(str)
    failed = Signal(str)
    diagnostic = Signal(str)
    count = 0

    def __init__(self, window, dll, web, data):
        super().__init__(window)
        self.setAttribute(Qt.WidgetAttribute.WA_NativeWindow, True)
        self.setAttribute(Qt.WidgetAttribute.WA_OpaquePaintEvent, True)
        self.setFocusPolicy(Qt.FocusPolicy.StrongFocus)
        self.link = window.link
        self.handle = None
        self.captures = {}
        self.web, self.data = web, data
        self.version = ''
        self.started = False
        self.activated = False
        self.trace = False
        self.dll = ctypes.WinDLL(str(Path(dll).resolve()))
        ptr, string = ctypes.c_void_p, ctypes.c_wchar_p
        callback = ctypes.WINFUNCTYPE(None, string, string)
        for key, args in [('Create', [ptr, string, string, callback]), ('Resize', [ptr]), ('Focus', [ptr]),
                          ('Post', [ptr, string]), ('Dispose', [ptr]), ('Capture', [ptr, string]),
                          ('Test', [ptr, string]), ('Input', [ptr, string, string])]:
            method = getattr(self.dll, key+'Dilna')
            method.argtypes = args
            method.restype = ptr if key == 'Create' else None
        # The host must return from a WebView2 callback before Qt opens a
        # native modal dialog or starts a nested event loop.
        self.receive = callback(self.packet.emit)
        self.packet.connect(self._receive, Qt.ConnectionType.QueuedConnection)
        self.link.done.connect(self._reply, Qt.ConnectionType.QueuedConnection)
        self.link.event.connect(self._event, Qt.ConnectionType.QueuedConnection)

    def start(self):
        self.handle = self.dll.CreateDilna(int(self.winId()), str(self.web), str(self.data/'WebView2'), self.receive)
        if not self.handle:
            self.failed.emit('WebView2 Runtime není k dispozici.')
        else:
            QTimer.singleShot(20000, self._watchdog)

    def _watchdog(self):
        if self.handle and not self.started:
            self.failed.emit('Webové zobrazení se nespustilo včas.')

    @Slot(str, str)
    def _receive(self, kind, value):
        if not self.handle:
            return
        if kind == 'ready':
            self.version = value
            self.dll.ResizeDilna(self.handle)
            self.ready.emit(value)
        elif kind in ('error', 'crash'):
            self.failed.emit(value)
        elif kind in ('capture', 'capture-error'):
            done = self.captures.pop(value, None)
            if done:
                done(kind == 'capture')
        elif kind == 'blocked':
            self.count += 1
        elif kind == 'message':
            if self.trace and value.startswith('trace|'):
                self.diagnostic.emit(value[6:])
                return
            head, sep, payload = value.partition('\n')
            if not sep or len(head) > 4096:
                return
            try:
                fields = json.loads(head)
                if not isinstance(fields, list) or len(fields) != 2:
                    return
                ticket, command = fields
            except (TypeError, ValueError, RecursionError):
                return
            if not isinstance(ticket, str) or not ticket.isdecimal() or not isinstance(command, str):
                return
            if command == 'init':
                self.started = True
            if command == 'presented':
                self.activated = True
                self.link.done.emit(ticket, '{"data":true}')
                return
            if command == 'viewFailure' and not self.activated:
                self.failed.emit(payload[:500])
                return
            self.link.request(ticket, command, payload)

    @Slot(str, str)
    def _reply(self, ticket, raw):
        if self.handle:
            self.dll.PostDilna(self.handle, 'done|'+ticket+'|'+raw)

    @Slot(str, str)
    def _event(self, key, value):
        if self.handle:
            self.dll.PostDilna(self.handle, 'event|'+key+'|'+value)

    def capture(self, path, callback):
        name = str(path)
        self.captures[name] = callback
        self.dll.CaptureDilna(self.handle, name)

    def resizeEvent(self, event):
        super().resizeEvent(event)
        if self.handle:
            self.dll.ResizeDilna(self.handle)

    def focusInEvent(self, event):
        super().focusInEvent(event)
        if self.handle:
            self.dll.FocusDilna(self.handle)

    def dispose(self):
        if self.handle:
            self.dll.DisposeDilna(self.handle)
            self.handle = None
        self.captures.clear()
