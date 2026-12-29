"""Foreground-only timer requests. No system policy or global settings changes."""
import ctypes
import sys
from PySide6.QtCore import Qt


class ForegroundClock:
    def __init__(self,app,api=None):
        self.api=api
        self.running=False
        if api is None:
            if sys.platform!='win32':return
            self.api=ctypes.windll.winmm
            # Windows 11 can ignore an application's own timer requests.
            # Only change the timer flag on our own process. Older systems
            # may lack this API or flag, in which case winmm still works.
            try:
                process_power_throttling=4
                ignore_timer_resolution=0x4
                state=(ctypes.c_ulong*3)(1,ignore_timer_resolution,0)
                ctypes.windll.kernel32.SetProcessInformation(
                    ctypes.c_void_p(-1),process_power_throttling,
                    ctypes.byref(state),ctypes.sizeof(state))
            except (AttributeError,OSError):
                pass
        app.applicationStateChanged.connect(self.change)
        app.aboutToQuit.connect(self.stop)
        self.change(app.applicationState())

    def change(self,state):
        if state!=Qt.ApplicationState.ApplicationActive:
            self.stop()
        elif not self.running:
            self.running=self.api.timeBeginPeriod(1)==0

    def stop(self):
        if self.running:
            self.api.timeEndPeriod(1)
            self.running=False
